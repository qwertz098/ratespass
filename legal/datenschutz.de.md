# Impressum & Datenschutz
<!--
  Vorbereiteter Text für Ratespaß (Deutsch). Platzhalter {{NAME}} kommen aus den Umgebungsvariablen des Betreibers
  (siehe .env.example); Zeilen mit {{?NAME}} am Anfang erscheinen nur, wenn die Variable gesetzt ist, {{!NAME}} nur, wenn nicht.
  Jede Textänderung ändert die Prüfsumme (Version) – alle Spieler stimmen dann einmal erneut zu.
  Eigene Fassung: LEGAL_DIR auf ein Verzeichnis mit datenschutz.de.md / datenschutz.en.md setzen.
  Technische Vorlage, keine Rechtsberatung – vor dem öffentlichen Betrieb juristisch prüfen lassen.
-->

## Kurzfassung
- Du spielst mit einem anonymen Profil: Anzeigename, Spielstand und deine Antworten werden gespeichert. Kein Tracking, keine Werbung, keine Cookies.
- Mitspieler sehen deinen Anzeigenamen. Geburtsjahr und Bestenliste sind freiwillig und nur mit eigener Entscheidung aktiv.
- Du kannst die Zustimmung jederzeit widerrufen: „Profil löschen“ entfernt deine Daten.

## Verantwortlicher und Impressum (§ 5 DDG)
{{CONTROLLER_NAME}}
{{CONTROLLER_ADDRESS}}
E-Mail: {{CONTROLLER_EMAIL}}
{{?CONTROLLER_PHONE}}Telefon: {{CONTROLLER_PHONE}}
{{?CONTROLLER_REPRESENTATIVE}}Vertretungsberechtigt: {{CONTROLLER_REPRESENTATIVE}}
{{?CONTROLLER_REGISTER}}Registereintrag: {{CONTROLLER_REGISTER}}
{{?CONTROLLER_VAT_ID}}Umsatzsteuer-Identifikationsnummer: {{CONTROLLER_VAT_ID}}
{{?DPO_CONTACT}}Datenschutzbeauftragte/r: {{DPO_CONTACT}}

## Was diese App speichert
- Anonymes Profil: zufälliger Freundescode, frei gewählter Anzeigename, Sprache, Spielstufe und Kategorie-Auswahl, ein geheimer Zugangsschlüssel (im Browser, auf dem Server nur als Hash).
- Spielverlauf: Spiele, Runden, Antworten (richtig/falsch, Antwortzeit), Ergebnisse, Millionen-Leiter-Stände, Kontakte (Freundescodes), die du hinzufügst.
- Wordle: deine Versuche und Ergebnisse je Spiel (tägliches Wordle, Gruppen), Mitgliedschaften in Wordle-Gruppen (Gruppenname, Einladungscode) sowie – wenn du ein Ergebnis teilst – das geteilte Ergebnis (Ausgang, Zahl der Versuche und das Farbraster, nie das Wort) mit Empfänger, 14 Tage lang.
- Chat: Textnachrichten, die du an Freunde (gegenseitige Kontakte) schickst, mit Absender, Empfänger, Zeitpunkt und Lesestatus; sie werden 30 Tage gespeichert, beim Entfernen eines Freundes sofort gelöscht, ebenso beim Löschen deines Profils.
- Quiz-Pool: ob du im Quiz-Pool mitspielst (freiwilliger Schalter, jederzeit abschaltbar; wer einen Pool-Gegner anfragt, wird Mitglied).
- Optional: Benutzername und Passwort (als Hash), Geburtsjahr (nur das Jahr), Bestenlisten-Name, Push-Abo deines Browsers, bei aktivierter Wordle-Erinnerung die Zeitzone deines Geräts (nur für die Uhrzeit „9 Uhr“), Reviewer-Rolle.
- Technisch: IP-Adressen nur flüchtig im Arbeitsspeicher für Missbrauchsschutz (Rate-Limits); der Browser speichert Zugangsschlüssel und Einstellungen lokal (technisch notwendig, keine Tracking-Cookies).

## Zwecke und Rechtsgrundlagen
- Betrieb des Spiels und Matchmaking (Art. 6 Abs. 1 lit. b DSGVO).
- Missbrauchsschutz, Sicherheit und Fehleranalyse (Art. 6 Abs. 1 lit. f DSGVO).
- Deine Zustimmung (Art. 6 Abs. 1 lit. a DSGVO) für die Nutzung der App mit anonymem Profil, für das freiwillige Geburtsjahr und für die Teilnahme an der Bestenliste; sie ist jederzeit mit Wirkung für die Zukunft widerrufbar.
- Anonyme statistische Auswertung, wie schwer Fragen für Altersgruppen sind (nur mit freiwilligem Geburtsjahr; Gruppen unter 5 Antworten werden nicht ausgewertet).

## Was andere sehen
- Gegner und Mitspieler in Duellen, Runden und Live-Spielen sehen deinen Anzeigenamen und das Spielergebnis.
- In der Bestenliste erscheint nur der eigene Bestenlisten-Name – oder, wenn du es bei der Anmeldung ausdrücklich wählst, dein Anzeigename (dann für alle Besucher der Bestenliste sichtbar) – und nur, wenn du aktiv teilnimmst. Du kannst die Teilnahme jederzeit beenden; der Name wird sofort entfernt.
- Chat-Nachrichten sehen nur du und der jeweilige Freund (in der App und über deinen Profil-Export); die Push-Mitteilung nennt nur den Namen des Absenders, nie den Text. Der Betreiber kann die Nachrichten technisch lesen (Datenbank), wertet sie aber nicht aus.
- Wer im Quiz-Pool mitspielt, kann vom Server zufällig als Gegner für ein Duell ausgewählt werden; der Gegner sieht deinen Anzeigenamen. Wer im Pool ist, sehen andere nicht, nur die Zahl der Mitglieder wird angezeigt. Pool-Duelle, in denen der Angefragte nicht innerhalb von 30 Minuten spielt, verfallen.
- Mitglieder einer Wordle-Gruppe sehen deinen Anzeigenamen sowie, ob du das Gruppen-Wordle des Tages gelöst hast und wie viele Versuche du brauchtest. Mitglieder einer Gruppe sehen außerdem das Farbraster deines Gruppen-Wordles des Tages, sobald sie selbst fertig sind. Ergebnisse, die du an einen Kontakt oder in eine Gruppe schickst, sieht dieser Empfänger mit deinem Anzeigennamen; das Raster wird erst gezeigt, wenn er dasselbe Wordle selbst beendet hat. Punkte einer Gruppe gehören nur dieser Gruppe: sie werden beim Beitritt nicht übernommen und beim Austritt gelöscht. In der Wordle-Bestenliste erscheint wie bei der Quiz-Bestenliste nur dein Bestenlisten-Name, und nur bei freiwilliger Teilnahme.
- Von dir eingereichte Community-Fragen werden mit deiner Zustimmung unter CC BY-SA 4.0 veröffentlicht; dein Name wird nicht genannt.

## Empfänger und Hosting
Hosting: {{HOSTING_PROVIDER}}. Der Hoster verarbeitet Daten in unserem Auftrag.
{{?ai}}KI-Funktionen: Fragen werden mit einem KI-Dienst erstellt und geprüft. Dabei werden keine Daten von Spielerinnen und Spielern übermittelt.
{{!ai}}Es werden keine Daten an KI-Dienste übermittelt.
Push-Nachrichten laufen über den Push-Dienst deines Browsers/Betriebssystems, sofern du sie aktivierst.

## Speicherdauer
- Anonyme Profile ohne Anmeldung werden nach {{PRIVACY_RETENTION_DAYS}} Tagen ohne Aktivität gelöscht.
- Wartende Spiele verfallen nach 24 Stunden, Mehrspieler-Runden werden spätestens nach 48 Stunden ausgewertet, inaktive Duelle nach {{DUEL_FORFEIT_DAYS}} Tagen beendet. Reagiert dein Gegner {{DUEL_TAKEOVER_HOURS}} Stunden nicht, kann das Duell mit einem Bot fortgesetzt werden; dein bisheriger Spielverlauf in diesem Duell geht dann auf den Bot über.
- Mit „Profil löschen“ werden Zugang, Kontakte, Konto, Geburtsjahr, Bestenlisten-Name, Wordle-Spiele und -Mitgliedschaften und deine Zustimmungsdokumentation sofort entfernt; verlässt du eine Wordle-Gruppe, werden deine Spiele darin und deine dorthin geteilten Ergebnisse gelöscht; geteilte Ergebnisse verfallen nach 14 Tagen; abgeschlossene Spiele bleiben für Gegner anonymisiert (Name „—“).
- Sicherungskopien: Der Betreiber kann Kopien der gesamten Datenbank anlegen, um sie nach einem Fehler oder Datenverlust wiederherzustellen (Art. 6 Abs. 1 lit. f DSGVO). Inzwischen gelöschte Daten können darin enthalten sein, bis der Betreiber die Kopie löscht. Profile, die in der ersetzten Datenbank als gelöscht vermerkt sind, werden nach einer Wiederherstellung erneut gelöscht.

## Deine Rechte
- Auskunft und Datenübertragbarkeit: Profil → „Profil & Verlauf herunterladen“; zusätzlich per E-Mail an den Verantwortlichen.
- Berichtigung (Anzeigename, Geburtsjahr im Profil), Löschung („Profil löschen“), Einschränkung und Widerspruch gegen Verarbeitungen nach Art. 6 Abs. 1 lit. f.
- Widerruf der Zustimmung jederzeit; die Rechtmäßigkeit der bisherigen Verarbeitung bleibt unberührt.
- Beschwerde bei einer Datenschutz-Aufsichtsbehörde.
{{?SUPERVISORY_AUTHORITY}}- Zuständige Aufsichtsbehörde: {{SUPERVISORY_AUTHORITY}}

## Alter und Zustimmung
Die Nutzung setzt voraus, dass du mindestens 16 Jahre alt bist oder die Zustimmung deiner Sorgeberechtigten hast (Art. 8 DSGVO). Deine Zustimmung wird mit Zeitpunkt und Version dieses Textes dokumentiert. Du wirst nur dann erneut gefragt, wenn sich dieser Text ändert.
