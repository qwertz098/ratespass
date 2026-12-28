import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'
import { applyPendingRestore } from './restore.ts'

if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true })
applyPendingRestore()
export const db = new DatabaseSync(config.dbPath)
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')

const SCHEMA_V1 = `
CREATE TABLE players(
  id INTEGER PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'de',
  is_bot INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  username TEXT UNIQUE,
  pw_hash TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER
);
CREATE TABLE sessions(
  token_hash TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  label TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_player ON sessions(player_id);
CREATE TABLE transfer_codes(
  code TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE contacts(
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  contact_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(player_id, contact_id)
);
CREATE TABLE questions(
  id INTEGER PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  group_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  category TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  text TEXT NOT NULL,
  correct TEXT NOT NULL,
  wrong TEXT NOT NULL,
  explanation TEXT,
  source TEXT NOT NULL,
  license TEXT NOT NULL,
  attribution TEXT,
  source_ref TEXT,
  batch TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  submitted_by INTEGER REFERENCES players(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX questions_group_lang ON questions(group_id, lang);
CREATE INDEX questions_pick ON questions(lang, category, status);
CREATE TABLE batches(
  name TEXT PRIMARY KEY,
  source TEXT,
  license TEXT,
  inserted INTEGER NOT NULL,
  imported_at INTEGER NOT NULL
);
CREATE TABLE games(
  id INTEGER PRIMARY KEY,
  p1 INTEGER NOT NULL REFERENCES players(id),
  p2 INTEGER REFERENCES players(id),
  lang TEXT NOT NULL,
  status TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  turn INTEGER,
  phase TEXT,
  winner INTEGER,
  end_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX games_p1 ON games(p1);
CREATE INDEX games_p2 ON games(p2);
CREATE INDEX games_wait ON games(status, lang);
CREATE TABLE rounds(
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  picker INTEGER NOT NULL,
  options TEXT NOT NULL,
  category TEXT,
  PRIMARY KEY(game_id, n)
);
CREATE TABLE round_questions(
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  perm TEXT NOT NULL,
  PRIMARY KEY(game_id, round, idx)
);
CREATE TABLE answers(
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  served_at INTEGER NOT NULL,
  choice INTEGER,
  correct INTEGER,
  ms INTEGER,
  PRIMARY KEY(game_id, round, idx, player_id)
);
CREATE TABLE seen(
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL,
  PRIMARY KEY(player_id, group_id)
);
CREATE TABLE reports(
  id INTEGER PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reason TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(question_id, player_id)
);
`

const SCHEMA_V2 = `
CREATE TABLE push_subs(
  endpoint TEXT PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_ok INTEGER,
  fails INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX push_subs_player ON push_subs(player_id);
`

// v3: Reviewer-Rolle, Region je Frage, Überarbeitungs-Meldungen und Protokoll der Admin-Korrekturen
const SCHEMA_V3 = `
ALTER TABLE players ADD COLUMN reviewer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE questions ADD COLUMN region TEXT NOT NULL DEFAULT 'global';
CREATE TABLE reviews(
  id INTEGER PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  part TEXT NOT NULL,
  kind TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX reviews_status ON reviews(status, question_id);
CREATE TABLE edits(
  id INTEGER PRIMARY KEY,
  question_id INTEGER REFERENCES questions(id) ON DELETE SET NULL,
  group_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  batch TEXT,
  old TEXT NOT NULL,
  new TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`

// v4: freischaltbare Kategorie-Stufen (Nerd/Experte): Codes und pro Spieler freigeschaltete Stufen
const SCHEMA_V4 = `
CREATE TABLE unlock_codes(
  code TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  expires_at INTEGER
);
CREATE TABLE unlocks(
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  via TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(player_id, tier)
);
`

// v5: Spieler wählen Level und Extra-Kategorien selbst (ersetzt die Freischaltung aus v4); Spiele merken sich die wirksame Auswahl
const SCHEMA_V5 = `
ALTER TABLE players ADD COLUMN level TEXT NOT NULL DEFAULT 'basic';
ALTER TABLE players ADD COLUMN disabled_cats TEXT NOT NULL DEFAULT '[]';
ALTER TABLE games ADD COLUMN level TEXT;
ALTER TABLE games ADD COLUMN cats TEXT;
UPDATE players SET level='nerd' WHERE id IN (SELECT player_id FROM unlocks WHERE tier='nerd');
UPDATE players SET level='expert' WHERE id IN (SELECT player_id FROM unlocks WHERE tier='expert');
DROP TABLE unlock_codes;
DROP TABLE unlocks;
`

// v6: Millionen-Leiter (Solo): 15 Stufen, Sicherheitsstufen, Aussteigen; Bestleistung je Spieler
const SCHEMA_V6 = `
ALTER TABLE players ADD COLUMN best_ladder INTEGER NOT NULL DEFAULT 0;
CREATE TABLE ladders(
  id INTEGER PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  level TEXT NOT NULL,
  cats TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  prize INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX ladders_player ON ladders(player_id, status);
CREATE TABLE ladder_steps(
  ladder_id INTEGER NOT NULL REFERENCES ladders(id) ON DELETE CASCADE,
  step INTEGER NOT NULL,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  perm TEXT NOT NULL,
  served_at INTEGER NOT NULL,
  choice INTEGER,
  correct INTEGER,
  ms INTEGER,
  PRIMARY KEY(ladder_id, step)
);
`

// v7: Mehrspieler-Räume (asynchron): alle Teilnehmer spielen dieselben Fragen, jeder in eigenem Tempo
const SCHEMA_V7 = `
CREATE TABLE rooms(
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL,
  lang TEXT NOT NULL,
  host INTEGER NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'lobby',
  level TEXT,
  cats TEXT,
  total INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deadline INTEGER
);
CREATE TABLE room_players(
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id),
  joined_at INTEGER NOT NULL,
  pos INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(room_id, player_id)
);
CREATE INDEX room_players_player ON room_players(player_id);
CREATE TABLE room_questions(
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  perm TEXT NOT NULL,
  PRIMARY KEY(room_id, idx)
);
CREATE TABLE room_answers(
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  served_at INTEGER NOT NULL,
  choice INTEGER,
  correct INTEGER,
  ms INTEGER,
  PRIMARY KEY(room_id, idx, player_id)
);
`

// v8: freiwilliges Geburtsjahr (nur das Jahr) für die anonyme Auswertung der Fragenschwierigkeit
const SCHEMA_V8 = `
ALTER TABLE players ADD COLUMN birth_year INTEGER;
`

// v9: KI-Schnittstelle: Schwierigkeits-Schätzung je Frage, Einstellungen (kv) und Protokoll der KI-Aufrufe
const SCHEMA_V9 = `
ALTER TABLE questions ADD COLUMN ai_difficulty INTEGER;
ALTER TABLE questions ADD COLUMN ai_confidence REAL;
ALTER TABLE questions ADD COLUMN ai_note TEXT;
CREATE TABLE kv(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE ai_log(
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  model TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  detail TEXT,
  created_at INTEGER NOT NULL
);
`

// v10: dokumentierte Zustimmung zur Datenschutzerklärung (Nachweis: Version = Prüfsumme des Textes + Textstand)
const SCHEMA_V10 = `
CREATE TABLE privacy_versions(
  version TEXT PRIMARY KEY,
  text_json TEXT NOT NULL,
  first_seen INTEGER NOT NULL
);
CREATE TABLE consents(
  id INTEGER PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  version TEXT NOT NULL REFERENCES privacy_versions(version),
  accepted_at INTEGER NOT NULL,
  age_ok INTEGER NOT NULL,
  lang TEXT
);
CREATE INDEX consents_player ON consents(player_id, id);
`

// v11: Bestenlisten (Opt-in): eigener Bestenlisten-Name, Sperre durch den Admin
const SCHEMA_V11 = `
ALTER TABLE players ADD COLUMN lb_name TEXT;
ALTER TABLE players ADD COLUMN lb_key TEXT;
ALTER TABLE players ADD COLUMN lb_optin_at INTEGER;
ALTER TABLE players ADD COLUMN lb_banned INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX players_lb_key ON players(lb_key) WHERE lb_key IS NOT NULL;
`

// v12: Live-Gesellschaftsspiel (Echtzeit, Beitritt per QR des Initiators)
const SCHEMA_V12 = `
CREATE TABLE live_games(
  id INTEGER PRIMARY KEY,
  host INTEGER NOT NULL REFERENCES players(id),
  token TEXT NOT NULL UNIQUE,
  token_expires INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby',
  mode TEXT NOT NULL DEFAULT 'tempo',
  screen INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL,
  level TEXT,
  cats TEXT,
  total INTEGER NOT NULL DEFAULT 0,
  idx INTEGER NOT NULL DEFAULT -1,
  phase_started INTEGER,
  phase_until INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE live_players(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id),
  score INTEGER NOT NULL DEFAULT 0,
  alive INTEGER NOT NULL DEFAULT 1,
  pos INTEGER NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY(game_id, player_id)
);
CREATE TABLE live_questions(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  perm TEXT NOT NULL,
  PRIMARY KEY(game_id, idx)
);
CREATE TABLE live_answers(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  choice INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY(game_id, idx, player_id)
);
`

// v13: Erinnerung an wartende Duelle (einmal je Zug)
const SCHEMA_V13 = `
ALTER TABLE games ADD COLUMN reminded_at INTEGER;
`

// v14: Bestenliste mit Anzeigenamen folgt Umbenennungen
const SCHEMA_V14 = `
ALTER TABLE players ADD COLUMN lb_follow INTEGER NOT NULL DEFAULT 0;
`

// v15: Live-Modi (Teams, Einsätze): Modus-Parameter, Teamzuordnung, Einsatz je Frage
const SCHEMA_V15 = `
ALTER TABLE live_games ADD COLUMN params TEXT NOT NULL DEFAULT '{}';
ALTER TABLE live_players ADD COLUMN team INTEGER NOT NULL DEFAULT 0;
CREATE TABLE live_bets(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  delta INTEGER,
  PRIMARY KEY(game_id, idx, player_id)
);
`

// v16: Wordle (tägliches Wort, Bonus, Gruppen), Zeitzone und Push-Optionen
const SCHEMA_V16 = `
CREATE TABLE wordle_words(
  lang TEXT NOT NULL,
  word TEXT NOT NULL,
  solution INTEGER NOT NULL DEFAULT 0,
  banned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(lang, word)
);
CREATE TABLE wordle_daily(
  lang TEXT NOT NULL,
  day TEXT NOT NULL,
  scope TEXT NOT NULL,
  word TEXT NOT NULL,
  forced INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(lang, day, scope)
);
CREATE TABLE wordle_groups(
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  lang TEXT NOT NULL,
  owner INTEGER NOT NULL REFERENCES players(id),
  code TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE wordle_members(
  group_id INTEGER NOT NULL REFERENCES wordle_groups(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY(group_id, player_id)
);
CREATE INDEX wordle_members_player ON wordle_members(player_id);
CREATE TABLE wordle_games(
  id INTEGER PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL,
  lang TEXT NOT NULL,
  day TEXT NOT NULL,
  group_id INTEGER NOT NULL DEFAULT 0,
  word TEXT NOT NULL,
  guesses TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'playing',
  points INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  finished_at INTEGER,
  UNIQUE(player_id, kind, lang, day, group_id)
);
CREATE INDEX wordle_games_day ON wordle_games(lang, kind, day);
CREATE INDEX wordle_games_group ON wordle_games(group_id, day);
ALTER TABLE players ADD COLUMN tz TEXT;
CREATE TABLE wordle_push(
  player_id INTEGER NOT NULL REFERENCES players(id),
  key TEXT NOT NULL,
  PRIMARY KEY(player_id, key)
);
CREATE TABLE wordle_push_log(
  player_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  day TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY(player_id, key, day)
);
`

// v17: Schätzfragen (Zahlenantworten) für den Live-Modus „Schätzrunde“
const SCHEMA_V17 = `
CREATE TABLE estimates(
  id INTEGER PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  group_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  category TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'global',
  text TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  answer REAL NOT NULL,
  explanation TEXT,
  source TEXT NOT NULL,
  license TEXT NOT NULL,
  attribution TEXT,
  batch TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  UNIQUE(group_id, lang)
);
CREATE INDEX estimates_pick ON estimates(lang, status, category);
CREATE TABLE live_estimates(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  estimate_id INTEGER NOT NULL REFERENCES estimates(id),
  PRIMARY KEY(game_id, idx)
);
CREATE TABLE live_guesses(
  game_id INTEGER NOT NULL REFERENCES live_games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  value REAL NOT NULL,
  ms INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY(game_id, idx, player_id)
);
`

const SCHEMA_V18 = `
DELETE FROM wordle_games WHERE kind='bonus';
CREATE TABLE wordle_shares(
  id INTEGER PRIMARY KEY,
  from_pid INTEGER NOT NULL,
  to_pid INTEGER,
  group_id INTEGER,
  lang TEXT NOT NULL,
  day TEXT NOT NULL,
  status TEXT NOT NULL,
  guesses INTEGER NOT NULL,
  marks TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX wordle_shares_user ON wordle_shares(from_pid, to_pid, lang, day) WHERE to_pid IS NOT NULL;
CREATE UNIQUE INDEX wordle_shares_group ON wordle_shares(from_pid, group_id, lang, day) WHERE group_id IS NOT NULL;
CREATE INDEX wordle_shares_to ON wordle_shares(to_pid, created_at);
CREATE INDEX wordle_shares_grp ON wordle_shares(group_id, created_at);
`

const SCHEMA_V19 = `
ALTER TABLE players ADD COLUMN pool INTEGER NOT NULL DEFAULT 0;
ALTER TABLE games ADD COLUMN pool INTEGER NOT NULL DEFAULT 0;
CREATE INDEX games_pool ON games(pool, status);
`

const SCHEMA_V20 = `
CREATE TABLE chat_messages(
  id INTEGER PRIMARY KEY,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX chat_to ON chat_messages(to_id, read_at);
CREATE INDEX chat_pair ON chat_messages(from_id, to_id, id);
CREATE TABLE chat_blocks(
  player_id INTEGER NOT NULL,
  blocked_id INTEGER NOT NULL,
  PRIMARY KEY(player_id, blocked_id)
);
`

const MIGRATIONS = [[1, SCHEMA_V1], [2, SCHEMA_V2], [3, SCHEMA_V3], [4, SCHEMA_V4], [5, SCHEMA_V5], [6, SCHEMA_V6], [7, SCHEMA_V7], [8, SCHEMA_V8], [9, SCHEMA_V9], [10, SCHEMA_V10], [11, SCHEMA_V11], [12, SCHEMA_V12], [13, SCHEMA_V13], [14, SCHEMA_V14], [15, SCHEMA_V15], [16, SCHEMA_V16], [17, SCHEMA_V17], [18, SCHEMA_V18], [19, SCHEMA_V19], [20, SCHEMA_V20]] as const
export const SCHEMA_VERSION = MIGRATIONS.at(-1)![0]

/** Hebt eine Datenbank auf das aktuelle Schema (auch für Sicherungen aus älteren App-Versionen, siehe server/backup.ts). */
export function migrate(d: DatabaseSync) {
  const version = (d.prepare('PRAGMA user_version').get() as unknown as { user_version: number }).user_version
  for (const [v, sql] of MIGRATIONS) {
    if (version < v) {
      d.exec('BEGIN')
      d.exec(sql)
      d.exec(`PRAGMA user_version = ${v}`)
      d.exec('COMMIT')
    }
  }
}
migrate(db)

type P = null | number | bigint | string
const cache = new Map<string, ReturnType<typeof db.prepare>>()
const stmt = (sql: string) => {
  let s = cache.get(sql)
  if (!s) cache.set(sql, (s = db.prepare(sql)))
  return s
}
export const get = <T>(sql: string, ...p: P[]) => stmt(sql).get(...p) as unknown as T | undefined
export const all = <T>(sql: string, ...p: P[]) => stmt(sql).all(...p) as unknown as T[]
export const run = (sql: string, ...p: P[]) => stmt(sql).run(...p)

let depth = 0
const hooks: Array<() => void> = []
/** Führt fn nach erfolgreichem Commit der äußersten Transaktion aus (außerhalb einer Transaktion sofort). */
export function afterCommit(fn: () => void) {
  if (depth > 0) hooks.push(fn)
  else fn()
}

/** Transaktion; verschachtelte Aufrufe laufen in der äußeren mit. */
export function tx<T>(fn: () => T): T {
  if (depth > 0) return fn()
  let result: T
  db.exec('BEGIN IMMEDIATE')
  depth++
  try {
    result = fn()
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    hooks.length = 0
    throw e
  } finally {
    depth--
  }
  for (const h of hooks.splice(0)) {
    try { h() } catch (e) { console.error('afterCommit', e) }
  }
  return result
}

export const now = () => Date.now()
