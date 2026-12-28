# Datenschutz: Konfiguration, Zustimmung, Nachweis

> Technische Umsetzung, **keine Rechtsberatung**. Vor dem öffentlichen Betrieb Text und Prozesse juristisch prüfen lassen (Impressum § 5 DDG, DSGVO, ggf. Auftragsverarbeitung mit dem Hoster, Verzeichnis von Verarbeitungstätigkeiten, Datenschutzbeauftragte/r).

## Aufbau: vorbereiteter Text + Betreiberangaben

Der Text der Datenschutzerklärung steht **vorbereitet** in `legal/datenschutz.de.md` und `legal/datenschutz.en.md` (Markdown-ähnlich: `## Abschnitt`, `- Punkt`, Absatz je Zeile). Aus der Umgebung kommen nur die **Angaben des Betreibers** (Verantwortlicher inkl. Anschrift, Kontakt, optional Register/USt-IdNr./Datenschutzbeauftragte/r/Aufsichtsbehörde), der Hoster und die Speicherdauer. Platzhalter `{{NAME}}`, Zeilen mit `{{?NAME}}` erscheinen nur bei gesetzter Variable, `{{!NAME}}` nur bei nicht gesetzter; `{{?ai}}`/`{{!ai}}` hängen am KI-Schlüssel. Eine **eigene (juristisch geprüfte) Fassung** lässt sich per `LEGAL_DIR` einbinden. Vorlage für die Werte: `.env.example`.

## Pflichtangaben (Umgebungsvariablen)

| Variable | Zweck |
|---|---|
| `CONTROLLER_NAME`, `CONTROLLER_ADDRESS`, `CONTROLLER_EMAIL` | Verantwortlicher / Impressum (Pflicht). Fehlen sie, erscheint „[nicht konfiguriert: …]“ im Text, `GET /api/admin/stats` meldet `privacy_missing`, der Server warnt beim Start. |
| `CONTROLLER_PHONE`, `CONTROLLER_REPRESENTATIVE`, `CONTROLLER_REGISTER`, `CONTROLLER_VAT_ID`, `DPO_CONTACT`, `SUPERVISORY_AUTHORITY` | optional (Impressum-Zusatzangaben) |
| `HOSTING_PROVIDER` | Hoster inkl. Standort (erscheint im Text; fehlt er, steht dort „[nicht konfiguriert: HOSTING_PROVIDER]“) |
| `PRIVACY_RETENTION_DAYS` | Speicherdauer anonymer Profile ohne Aktivität (Standard 730 Tage) |

## Wie die Zustimmung funktioniert

1. `server/privacy.ts` rendert die Vorlagen (de/en) mit den Betreiberangaben und den aktiven Funktionen (z. B. KI-Hinweis nur mit `ANTHROPIC_API_KEY`). `version` = SHA-256 des gesamten gerenderten Textes.
2. Erster Aufruf: Zustimmungsbildschirm (nicht vorangekreuzt, Altersbestätigung, Volltext lesbar, Ablehnen möglich). `POST /api/players` verlangt `consent: {version, age_ok: true}` mit der **aktuellen** Version.
3. Nachweis: Tabelle `consents` (Spieler, Version, Zeitpunkt, Altersbestätigung, Sprache) und `privacy_versions` (voller Wortlaut je Version, Zeitpunkt der ersten Auslieferung). Auswertung: `GET /api/admin/stats` → `consents` (Zahl je Version).
4. Ändert sich der Text (auch durch geänderte Env-Werte oder neue Funktionen), ändert sich die Version: Alle Spieler stimmen **einmal** erneut zu; bis dahin antwortet die API mit `403 consent_required` (Ausnahmen: Profil abrufen, Zustimmen, Export, Abmelden, Löschen).
5. Widerruf (Art. 7 Abs. 3): Profil → „Zustimmung widerrufen und Profil löschen“. Das entfernt Zugang, Kontakte, Konto, Geburtsjahr, Bestenlisten-Name und die Zustimmungszeilen des Profils.

## Speicherbegrenzung
Anonyme Profile ohne Konto werden nach `PRIVACY_RETENTION_DAYS` ohne Aktivität automatisch gelöscht (`server/erase.ts`, stündlicher Sweep). Wartende Spiele verfallen nach 24 h, Mehrspieler-Runden werden nach 48 h ausgewertet, inaktive Duelle nach `DUEL_FORFEIT_DAYS` (Standard 3) Tagen beendet; nach `DUEL_TAKEOVER_HOURS` kann der Wartende das Duell mit einem Bot fortsetzen (Verlauf des untätigen Spielers geht auf den Bot über).

## Auskunft / Löschung auf Anfrage
Spieler laden ihr Profil selbst herunter (Profil → „Profil & Verlauf herunterladen“). Für Anfragen per E-Mail: öffentliche ID aus dem Profil verlangen, Zeilen in `players`, `games`, `answers`, `ladders`, `room_*`, `consents` zuordnen; Löschen entspricht „Profil löschen“ (`erasePlayer`).

## Wordle
Siehe [`WORDLE.md`](WORDLE.md#datenschutz): Spiele/Versuche, Gruppen-Mitgliedschaften, geteilte Ergebnisse (14 Tage) und (nur bei eingeschalteter 9-Uhr-Erinnerung) die Zeitzone des Geräts; Löschung beim Verlassen der Gruppe bzw. beim Profil-Löschen.

## Quiz-Pool
`players.pool` (0/1) merkt, ob jemand im Quiz-Pool mitspielt (freiwillig; Anfragen eines Pool-Gegners tritt automatisch bei). Der Server wählt daraus zufällig ein teilnahmefähiges Mitglied (`server/pool.ts`: gleiche App-Sprache, in den letzten 7 Tagen aktiv, nicht in einem anderen Pool-Spiel); `games.pool=1` kennzeichnet Pool-Spiele. Pool-Duelle, in denen der Angefragte nicht binnen `POOL_EXPIRE_MIN` (30) Minuten spielt, verfallen. Nach außen sichtbar ist nur die Zahl der Mitglieder; das Spiel zeigt dem Gegner den Anzeigenamen. Beim Löschen des Profils wird das Flag zurückgesetzt.

## Chat mit Freunden
`chat_messages` (Absender, Empfänger, Text bis 500 Zeichen, Zeitpunkt, Lesestatus) nur zwischen gegenseitigen Kontakten (`server/chat.ts`). Aufbewahrung `CHAT_RETENTION_DAYS` (Standard 30), Löschung beim Entfernen des Freundes (Verlauf beider Seiten), beim Löschen des Profils und im Sweep. Wer einen Freund entfernt, sperrt ihn zugleich (`chat_blocks`): Die entfernte Person kann die Gegenrichtung nicht neu anlegen. Der Profil-Export (`/api/export`) enthält die eigenen Nachrichten (Auskunft). Push-Mitteilungen enthalten nie den Nachrichtentext.

## Backups
`/admin` → „Backup“ (`server/backup.ts`) legt vollständige Datenbankkopien in `DATA_DIR/backup` ab, inklusive Chats, Passwort- und Sitzungs-Hashes und Push-Schlüssel. Es gibt keine automatische Löschung: alte Kopien, auch heruntergeladene, löscht der Betreiber selbst. Gelöschte Profile stecken bis dahin noch in älteren Kopien. Beim Wiederherstellen werden alle Profile, die in der ersetzten Datenbank als gelöscht markiert sind, nach dem Neustart erneut gelöscht (`finishRestore`).
