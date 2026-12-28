// Vorgemerkte Wiederherstellung einspielen. Läuft beim Start, BEVOR server/db.ts die Datenbank öffnet (daher ohne Import von db.ts).
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import { config } from './config.ts'

/** Geprüfte Datenbank, die beim nächsten Start die aktuelle ersetzt (gleiches Verzeichnis, damit das Umbenennen atomar ist). */
export const pendingFile = `${config.dbPath}.restore`
export const vapidFile = () => process.env.VAPID_FILE ?? path.join(config.dataDir, 'vapid.json')

export function applyPendingRestore() {
  if (config.dbPath === ':memory:' || !fs.existsSync(pendingFile)) return
  const src = new DatabaseSync(pendingFile, { readOnly: true })
  let vapid: string | undefined
  try {
    if (src.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='_backup_meta'").get())
      vapid = (src.prepare("SELECT value FROM _backup_meta WHERE key='vapid'").get() as { value: string } | undefined)?.value
  } finally { src.close() }
  if (vapid) {
    try { fs.writeFileSync(vapidFile(), vapid, { mode: 0o600 }) } catch (e) { console.warn('Wiederherstellung: Push-Schlüssel nicht geschrieben:', (e as Error).message) }
  }
  // Das alte WAL darf nie auf die neue Datei angewendet werden. Bricht der Start hier ab, liegt die vorgemerkte Datei noch da und der nächste Start holt es nach.
  for (const ext of ['-wal', '-shm']) fs.rmSync(config.dbPath + ext, { force: true })
  fs.renameSync(pendingFile, config.dbPath)
  console.log('Wiederherstellung eingespielt.')
}
