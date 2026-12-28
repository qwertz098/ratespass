import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// Echter Serverprozess mit Datenbankdatei: Die Wiederherstellung startet ihn neu.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ratespass-backup-'))
const batches = path.join(data, 'batches')
fs.mkdirSync(batches)
fs.copyFileSync(new URL('../batches/seed-000.json', import.meta.url), path.join(batches, 'seed-000.json'))
const PORT = 20_000 + (process.pid % 20_000)
const base = `http://127.0.0.1:${PORT}`
const TOKEN = 'test-admin-token'
const { DB_PATH: _db, VAPID_FILE: _vapid, NODE_TEST_CONTEXT: _ctx, ...env } = process.env
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', new URL('../server/main.ts', import.meta.url).pathname], {
  env: { ...env, DATA_DIR: data, BATCH_DIR: batches, PORT: String(PORT), ADMIN_TOKEN: TOKEN, CONSENT_REQUIRED: '0', BACKUP_UPLOAD_MAX_MB: '20' }, stdio: ['ignore', 'pipe', 'inherit'],
})
let log = ''
child.stdout.on('data', (d) => (log += d))
const starts = () => log.split('Quissel läuft').length - 1
const until = async (ok: () => boolean) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); assert.ok(ok(), `Zeitüberschreitung, Log:\n${log}`) }
test.after(() => { child.kill('SIGKILL'); fs.rmSync(data, { recursive: true, force: true }) })
await until(() => starts() === 1)

const call = async (method: string, url: string, { body, player, admin = true, raw }: { body?: unknown; player?: string; admin?: boolean; raw?: Uint8Array<ArrayBuffer> } = {}) => {
  const res = await fetch(base + url, { method, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    headers: { ...(player ? { authorization: `Bearer ${player}` } : {}), ...(admin ? { 'x-admin-token': TOKEN } : {}) } })
  const json: any = await res.json().catch(() => null)
  return { status: res.status, json }
}
const newPlayer = async (name: string) => (await call('POST', '/api/players', { body: { name, lang: 'de' } })).json as { token: string }
const alive = async (p: { token: string }) => (await call('GET', '/api/me', { player: p.token })).status === 200
const list = async () => (await call('GET', '/api/admin/backups')).json.backups as { name: string; kind: string }[]
const backupNow = async () => (await call('POST', '/api/admin/backups')).json.backup.name as string
const restore = async (name: string) => {
  const n = starts()
  const r = await call('POST', `/api/admin/backups/${name}/restore`)
  if (r.status === 200) await until(() => starts() === n + 1)
  return r
}
const upload = (raw: Uint8Array<ArrayBuffer>) => call('POST', '/api/admin/backups/upload', { raw })
const download = async (name: string) => new Uint8Array(await (await fetch(`${base}/api/admin/backups/${name}`, { headers: { 'x-admin-token': TOKEN } })).arrayBuffer())

test('nur für Admins, keine fremden Dateien erreichbar', async () => {
  const name = await backupNow()
  for (const [m, u] of [['GET', ''], ['POST', ''], ['POST', '/upload'], ['GET', `/${name}`], ['DELETE', `/${name}`], ['POST', `/${name}/restore`]])
    assert.equal((await call(m, '/api/admin/backups' + u, { admin: false })).status, 401, `${m} ${u}`)
  for (const bad of ['..%2Fratespass.db', 'ratespass.db', 'ratespass-x.db', 'ratespass-..%2F..%2Fratespass.db'])
    assert.equal((await call('GET', `/api/admin/backups/${bad}`)).status, 404, bad)
  assert.equal((await call('DELETE', `/api/admin/backups/${name}`)).status, 200)
  assert.deepEqual(await list(), [])
})

test('Wiederherstellen: alter Stand zurück, jetziger Stand gesichert, gelöschte Profile bleiben gelöscht, Push-Schlüssel dabei', async () => {
  const stays = await newPlayer('Bleibt'), leaves = await newPlayer('Geht')
  const key = (await call('GET', '/api/push/key')).json.key
  const name = await backupNow()
  const later = await newPlayer('Später')
  assert.equal((await call('DELETE', '/api/me', { player: leaves.token })).status, 200)
  const file = await download(name)
  fs.writeFileSync(path.join(data, 'vapid.json'), '{"kaputt":true}')

  const r = await restore(name)
  assert.equal(r.status, 200)
  assert.deepEqual([await alive(stays), await alive(leaves), await alive(later)], [true, false, false])
  assert.equal((await call('GET', '/api/push/key')).json.key, key, 'Push-Schlüssel aus der Sicherung')
  const d = new DatabaseSync(path.join(data, 'ratespass.db'), { readOnly: true })
  assert.equal((d.prepare("SELECT COUNT(*) n FROM players WHERE name='Geht'").get() as { n: number }).n, 0)
  assert.equal(d.prepare("SELECT 1 FROM sqlite_schema WHERE name='_backup_meta'").get(), undefined)
  d.close()

  const safety = (await list()).find((b) => b.kind === 'auto')!
  assert.equal(safety.name, r.json.safety)
  assert.equal((await restore(safety.name)).status, 200)
  assert.equal(await alive(later), true, 'die Wiederherstellung lässt sich rückgängig machen')

  const up = await upload(file)
  assert.equal(up.status, 200)
  assert.equal(up.json.backup.kind, 'upload')
  assert.equal(await alive(later), true, 'Hochladen allein ändert nichts')
  assert.equal((await restore(up.json.backup.name)).status, 200)
  assert.equal(await alive(later), false)
})

test('ungeeignete Dateien werden abgelehnt und nicht aufgehoben', async () => {
  const before = (await list()).length
  const variant = async (sql: string) => {
    const f = path.join(data, 'variant.db')
    fs.writeFileSync(f, await download((await list())[0].name))
    const d = new DatabaseSync(f); d.exec(sql); d.close()
    return new Uint8Array(fs.readFileSync(f))
  }
  const empty = path.join(data, 'empty.db'); { const d = new DatabaseSync(empty); d.exec('CREATE TABLE x(a); PRAGMA user_version = 20'); d.close() }
  const cases: [string, Uint8Array<ArrayBuffer>, string][] = [
    ['Text', new Uint8Array(Buffer.from('kein sqlite')), 'bad_backup'],
    ['andere SQLite-Datei', new Uint8Array(fs.readFileSync(empty)), 'bad_backup'],
    ['neuere Version', await variant('PRAGMA user_version = 9999'), 'backup_too_new'],
    ['Trigger', await variant('CREATE TRIGGER t AFTER INSERT ON players BEGIN SELECT 1; END'), 'bad_backup'],
    ['abgeschnitten', (await variant('SELECT 1')).slice(0, 40_000), 'bad_backup'],
  ]
  for (const [label, raw, code] of cases) { const r = await upload(raw); assert.equal(r.status, 400, label); assert.equal(r.json.error, code, label) }
  assert.equal((await list()).length, before)
  assert.deepEqual(fs.readdirSync(path.join(data, 'backup')).filter((f) => f.startsWith('.tmp')), [])
})
