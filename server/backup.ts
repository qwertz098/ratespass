// Backup und Wiederherstellung über den Admin-Bereich. Ein Backup ist EINE SQLite-Datei (inkl. Push-Schlüssel in `_backup_meta`) in DATA_DIR/backup.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { PlayerRow } from './auth.ts'
import { config } from './config.ts'
import { all, db, get, migrate, SCHEMA_VERSION } from './db.ts'
import { erasePlayer } from './erase.ts'
import { HttpError } from './http.ts'
import { pendingFile, vapidFile } from './restore.ts'

const dir = path.join(config.dataDir, 'backup')
const NAME_RE = /^ratespass-[\w-]+\.db$/
const quote = (s: string) => `'${s.replace(/'/g, "''")}'`
const ensureDir = () => fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
const newName = (suffix = '') => `ratespass-${new Date().toISOString().replace(/[:.]/g, '-')}${suffix}.db`
const tmpFile = () => path.join(dir, `.tmp-${crypto.randomUUID()}`)
const discard = (file: string) => { for (const ext of ['', '-wal', '-shm', '-journal']) fs.rmSync(file + ext, { force: true }) }

export function backupPath(name: string): string {
  const file = path.join(dir, name)
  if (!NAME_RE.test(name) || !fs.existsSync(file)) throw new HttpError(404, 'not_found')
  return file
}

const info = (name: string) => {
  const st = fs.statSync(path.join(dir, name))
  return { name, size: st.size, created_at: Math.round(st.mtimeMs), kind: /-(upload|auto)\.db$/.exec(name)?.[1] ?? 'manual' }
}
export function listBackups() {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((f) => NAME_RE.test(f)).map(info).sort((a, b) => b.created_at - a.created_at)
}

const META = 'CREATE TABLE IF NOT EXISTS _backup_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)'

/** Konsistente Kopie im laufenden Betrieb. Erst wenn sie vollständig ist, bekommt sie ihren endgültigen Namen. */
export function createBackup(suffix = '') {
  ensureDir()
  const tmp = tmpFile()
  try {
    db.exec(`VACUUM INTO ${quote(tmp)}`)
    fs.chmodSync(tmp, 0o600)
    const copy = new DatabaseSync(tmp)
    try {
      copy.exec(META)
      if (fs.existsSync(vapidFile())) copy.prepare("INSERT OR REPLACE INTO _backup_meta VALUES('vapid', ?)").run(fs.readFileSync(vapidFile(), 'utf8'))
    } finally { copy.close() }
    const name = newName(suffix)
    fs.renameSync(tmp, path.join(dir, name))
    return info(name)
  } finally { discard(tmp) }
}

export const deleteBackup = (name: string) => fs.rmSync(backupPath(name))

/** Alle Tabellen mit ihren Spalten, z. B. „players.name“. */
const columns = (d: DatabaseSync) => new Set((d.prepare(
  "SELECT m.name || '.' || c.name AS col FROM sqlite_schema m, pragma_table_info(m.name) c WHERE m.type='table'").all() as { col: string }[]).map((r) => r.col))

/** Prüft eine Kopie (wird dabei verändert) und hebt sie auf das aktuelle Schema, damit der Server damit sicher startet. */
function prepare(file: string) {
  const head = Buffer.alloc(16)
  const fd = fs.openSync(file, 'r')
  try { fs.readSync(fd, head, 0, 16, 0) } finally { fs.closeSync(fd) }
  if (head.toString('latin1') !== 'SQLite format 3\0') throw new HttpError(400, 'bad_backup', 'Das ist keine Ratespaß-Sicherung.')
  let d: DatabaseSync | undefined
  try {
    d = new DatabaseSync(file)
    d.exec('PRAGMA trusted_schema = OFF; PRAGMA journal_mode = DELETE;')
    if ((d.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check !== 'ok') throw new HttpError(400, 'bad_backup', 'Die Datei ist beschädigt.')
    const v = (d.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    if (v > SCHEMA_VERSION) throw new HttpError(400, 'backup_too_new', 'Die Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.')
    const foreign = d.prepare("SELECT 1 FROM sqlite_schema WHERE type IN ('trigger','view')").get()
    if (v < 1 || foreign) throw new HttpError(400, 'bad_backup', 'Das ist keine Ratespaß-Sicherung.')
    migrate(d)
    const have = columns(d)
    if ([...columns(db)].some((c) => !have.has(c))) throw new HttpError(400, 'bad_backup', 'Der Sicherung fehlen Tabellen oder Spalten.')
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(400, 'bad_backup', 'Die Datei ist keine lesbare Ratespaß-Sicherung.')
  } finally { d?.close() }
}

/** Hochgeladene Sicherung prüfen und in die Liste aufnehmen (spielt noch nichts ein). */
export async function uploadBackup(req: IncomingMessage) {
  const max = config.backupUploadMaxMb * 1024 * 1024
  const tooLarge = () => new HttpError(413, 'too_large', `Die Datei ist größer als ${config.backupUploadMaxMb} MB.`)
  if (Number(req.headers['content-length'] ?? 0) > max) throw tooLarge()
  ensureDir()
  const tmp = tmpFile(), check = tmpFile()
  try {
    let size = 0
    const limit = new Transform({ transform(chunk, _enc, cb) { size += chunk.length; cb(size > max ? tooLarge() : null, chunk) } })
    await pipeline(req, limit, fs.createWriteStream(tmp, { mode: 0o600 }))
    fs.copyFileSync(tmp, check)
    prepare(check)
    const name = newName('-upload')
    fs.renameSync(tmp, path.join(dir, name))
    return info(name)
  } finally { discard(tmp); discard(check) }
}

/**
 * Merkt eine Sicherung zum Einspielen vor; wirksam wird sie beim Neustart (server/restore.ts). Der jetzige Stand wird vorher automatisch gesichert.
 * Seit der Sicherung gelöschte Profile werden mitgegeben, damit sie nach dem Neustart erneut gelöscht werden.
 */
export function stageRestore(name: string) {
  const src = backupPath(name)
  if (config.dbPath === ':memory:') throw new HttpError(400, 'not_supported', 'Ohne Datenbankdatei nicht möglich.')
  const tmp = `${pendingFile}.tmp`
  try {
    discard(tmp)
    fs.copyFileSync(src, tmp)
    fs.chmodSync(tmp, 0o600)
    prepare(tmp)
    const d = new DatabaseSync(tmp)
    try {
      d.exec(META)
      const erased = all<{ public_id: string }>('SELECT public_id FROM players WHERE deleted=1').map((p) => p.public_id)
      d.prepare("INSERT OR REPLACE INTO _backup_meta VALUES('erased', ?)").run(JSON.stringify(erased))
    } finally { d.close() }
    const safety = createBackup('-auto')
    fs.renameSync(tmp, pendingFile)
    return safety
  } finally { discard(tmp) }
}

/** Nach dem Start mit einer eingespielten Sicherung: zwischenzeitlich gelöschte Profile erneut löschen, Hilfstabelle entfernen. */
export function finishRestore() {
  if (!get("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='_backup_meta'")) return
  const row = db.prepare("SELECT value FROM _backup_meta WHERE key='erased'").get() as { value: string } | undefined
  for (const id of JSON.parse(row?.value ?? '[]') as string[]) {
    const p = get<PlayerRow>('SELECT * FROM players WHERE public_id=? AND deleted=0', id)
    if (p) erasePlayer(p)
  }
  db.exec('DROP TABLE _backup_meta')
}

/** Server im selben Prozess neu starten (gleiche PID, läuft auch ohne Docker). Wo das nicht geht (Windows): beenden, die Neustart-Regel übernimmt. */
export function restart() {
  console.log('Neustart für die Wiederherstellung …')
  db.close()
  try { process.execve!(process.execPath, [process.execPath, ...process.execArgv, ...process.argv.slice(1)], process.env as Record<string, string>) } catch { process.exit(0) }
}
