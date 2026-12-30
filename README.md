# Wetter & Psalm

Eine Wetter-App für das iPhone mit einem Psalm für jeden Tag.

Design und Layout im Stil von GTA 6: Kopf wie ein HUD (Ort, Temperatur, Fahndungssterne als
Unwetterstufe) mit Reitern wie im Pausenmenü, Abendhimmel mit Retro-Sonne, Skyline, Palmen und
Neon-Gitterboden, violette Glasflächen mit Neonkanten, Neon-Wettersymbole und kräftige kursive
Schrift; Statistiken mit Segmentbalken, Vers als Handy-Nachricht, Radar als Kartenbildschirm,
Psalm als Briefing, Warnungen als Fahndung, Ladebildschirm beim Start. Eigene Gestaltung ohne
Logos oder Schriften aus dem Spiel. Der FCB-Bereich behält seinen Inhalt in Rot-Blau.
Im Hintergrund läuft eine Animation des aktuellen Wetters (Regen, Schnee, Gewitter
mit Blitzen, ziehende Wolken, Nebel, Sonnenstrahlen, Sterne und Windlinien), deren
Stärke sich nach Niederschlag, Wind und Bewölkung richtet. Bei aktivierter Einstellung
„Bewegung reduzieren“ auf dem iPhone bleibt sie ruhig stehen.
Fünf Bereiche über die Tab-Leiste (Wetter, Radar, Psalm, FCB, Warnungen):

- **Wetter:** aktuelle Werte, Warnbanner, Vers des Tages, Niederschlag der nächsten
  2 Stunden (15-Minuten-Raster), 24-Stunden-Diagramm (Temperatur / Regen / Wind),
  stündliche und 7-Tage-Vorhersage (Tippen öffnet Details), Kacheln für Wind mit
  Kompass und Beaufort, Feuchte und Taupunkt, Luftdruck mit Tendenz, Sichtweite,
  UV-Index, Mondphase, Sonnenbahn, Luftqualität (EU-Index, Feinstaub, Ozon, NO₂)
  und Pollenflug
- **Breaking News Fussball:** die wichtigste internationale Fussball-Meldung des Tages
  als illustrierte Karte mit Laufband. Mehrmals täglich sammelt
  `scripts/fussball_news.py` die Schlagzeilen von SRF, NZZ, Blick, Spiegel, kicker,
  Sportschau, tagesschau, 11FREUNDE, BBC Sport, The Guardian und Sky Sports und wählt das
  international wichtigste Thema, über das die meisten
  Redaktionen berichten (internationale Wettbewerbe und Weltstars zählen mehr, reine
  Bundesliga- und Super-League-Themen weniger, Liveticker und
  unterklassige Ligen werden aussortiert). Nur Männerfussball. Antippen öffnet den
  Artikel der Quelle.
- **GTA 6 – Tipp des Tages:** Banner auf der Startseite mit eigener Illustration (`gta-art.js`):
  Sportwagen in der Farbe des Themas vor einer Neon-Küstenstadt, Leuchtreklame je Thema, abends
  und nachts mit Mond. Dazu ein Artikel zu GTA 6, jeden Tag
  mit anderem Schwerpunkt (Tipps & Tricks, Cheats, versteckte Orte, Autos, Waffen, Geld),
  dazu je Schwerpunkt ein weiterer Artikel. Über die Themen-Chips (Heute, Tipps, Cheats, Orte,
  Autos, Waffen, Geld) lässt sich jedes Thema einzeln antippen, mit bis zu fünf Artikeln. `scripts/gta6_news.py` sammelt die Artikel aus
  GameStar, GamePro, PC Games, Mein-MMO, IGN, GamesRadar+, PC Gamer, TheGamer, Game Rant und
  Google News. Der Tipp bleibt den ganzen Tag gleich und wiederholt sich am nächsten Tag
  nicht; Deals, Vorbestellungen und Livestreams werden aussortiert.
- **Mini-Game «Neon Escape»** (`gta-game.js`): in der GTA-Karte startet ein Neon-Rennen von
  oben. Der Wagen fährt automatisch, gelenkt wird mit Pfeiltasten/A-D oder dem Finger. Unfälle
  bremsen, die Polizei holt auf; ab drei Fahndungssternen rammen Abfangwagen, bei fünf warten
  Strassensperren. Geld und knappes Überholen geben Bonusmeter, Nitro macht kurz unverwundbar, und
  alle 320 Meter wechselt der Stadtteil. Der Rekord bleibt im Browser gespeichert.
- **Mini-Game «Neon Schach»** (`chess-game.js`): das zweite Spiel in der GTA-Karte. Vollständiges
  Schach (Rochade, En passant, Umwandlung, alle Remis-Regeln) gegen den Computer in drei Stärken:
  Streife, Detektiv, Spezialeinheit. Pink oder Blau wählbar, «Tipp» und «Zurück», die angefangene Partie
  bleibt im Browser gespeichert. Läuft ganz im Gerät, auch offline.
- **Mini-Game «Neon Heist»** (`heist-game.js`): Raubzug durch vier Stadtviertel von oben. Geldbündel
  einsammeln, Streifen ausweichen, ab 70 % der Beute mit dem Fluchtauto verschwinden (alles geholt =
  Bonus); Masken tarnen kurz, Diamanten liegen nur 12 Sekunden da.
- **Mini-Game «Neon Jump»** (`jump-game.js`): Jump and Run mit vier Leveln, Doppelsprung, Kontrollpunkten und fünf
  Leben. Daumen-Knöpfe auf dem iPhone, Tastatur am Computer. Dialog, Steuerung, Pause und Rekord
  teilen sich Heist, Jump und Blocks in `arcade.js`, von dort kommen auch die Töne aller Spiele
  (der Lautsprecher-Knopf oben schaltet sie aus) und der Grafik-Baukasten (`Arcade.fx`: vierfache
  Auflösung, Lichter, Funken, Autos, Figuren).
- **Mini-Game «Neon Blocks»** (`blocks-game.js`): fallende Kisten stapeln, volle Reihen bringen Geld.
  Wischen schiebt, Tippen dreht, dazu Knöpfe; eine Kiste lässt sich zur Seite legen, Serien geben Bonus; drei Leben, alle zehn Reihen etwas schneller.
- **Start-Sound** (`sound.js`): beim Öffnen 2 Sekunden technoider Sound, mit der Web-Audio-API
  erzeugt. Blockiert der Browser Ton ohne Berührung (iPhone), kommt er beim ersten Antippen in den
  ersten 30 Sekunden; der Lautsprecher-Knopf oben pulsiert so lange. Ebenso beim Zurückkehren nach
  mindestens einer Minute im Hintergrund. Der Knopf schaltet den Sound ein und aus. Auf dem iPhone
  bleibt der Ton bei eingeschaltetem Lautlos-Schalter stumm.
- **Adventskalender für Timo** (`advent.js`): nur vom 1. bis 24. Dezember ganz oben im
  Wetter-Bereich. 24 Türchen zu Krypto, Börse, GTA 6, Workout, mentaler Balance, Gesundheit und Cybersecurity;
  künftige Türchen bleiben zu, geöffnete merkt sich der Browser pro Jahr. GTA-Türchen starten
  Neon Escape mit einem Streckenziel.
- **Paris-Special** (`paris.js`): nur vom 27. Dezember 2026 bis 1. Januar 2027 ganz oben im
  Wetter-Bereich – Notrufnummern, Sicherheitstipps, Tickets, Romantisches zu zweit, Silvester und Wissenswertes für Timos Reise,
  dazu das PSG-Special (Spiel, Tabelle, Stars, Shop, Stadiontour, Meldungen),
  mit Tipp des Tages und Wetter in Paris; die Texte gehen auch offline. `scripts/paris_news.py` sammelt
  bei jeder Veröffentlichung aktuelle Meldungen (`paris.json`)
- **Geburtstag von Emil** (`geburtstag.js`): am 31. Dezember (Schweizer Zeit) ganz oben auf der
  Startseite, mit Glückwunsch, Ballonen und Konfetti. Ohne Altersangabe, geht auch offline.
- **Silvester-Special** (`silvester.js`): vom 30. Dezember bis 1. Januar im
  Wetter-Bereich, am 31. Dezember direkt unter dem Geburtstagsbanner. Countdown bis Mitternacht mit dem Wetter um Mitternacht, dann einmal pro Jahr ein
  Feuerwerk mit Neujahrsgruss über der ganzen App (bei «Bewegung reduzieren» nur der Gruss in der Karte).
  In der Karte steigen laufend Raketen, am 31. Dezember und 1. Januar auch dezent hinter der App;
  die letzten zehn Sekunden zählt eine grosse Zahl herunter.
  Dazu Feuerwerk und Partyhut im GTA-Bild und in Neon Escape.
- **FCB:** FC-Basel-Bereich (Männer) mit News (direkte Feeds von SRF, Blick, watson,
  20 Minuten), Kader aus Wikipedia und Live-Ticker: Spielstand, Tore (auch des Gegners) und
  Platzverweise direkt aus dem SRF-Teletext (`fcb-live.js`), während eines Spiels alle
  20 Sekunden neu, dazu nächstes Spiel, Tabelle und Spielberichte. Der Ablauf
  `.github/workflows/fcb-live.yml` (`scripts/fcb_live.py`) schickt bei Toren, Gegentoren,
  Platzverweisen und beim Schlusspfiff eine Push-Nachricht über ntfy. Dazu der fiktive
  Kurven-Experte «Dani Joggeli Meier», der die echten Schlagzeilen auf Baseldeutsch
  kommentiert (`scripts/fcb.py`). Unter „Chat“ kann man mit Dani schreiben (`dani-chat.js`): feste
  Antworten auf Baseldeutsch nach Stichworten, dazu Spielstand, nächstes Spiel, Tabelle, News,
  Kader, Neues aus der Kurve und Wetter (auch zum Anpfiff) aus den geladenen Daten sowie Reaktionen auf die Schlagzeilen des Tages
  (Spieler und Gegner, `chat_topics` in `scripts/fcb.py`). Läuft ganz im Gerät, ohne Server, ohne
  KI und ohne Kosten.
  Unter „Kurve“ zusätzlich „Us dr Kurve“ (Newsfeed von muttenzerkurve.ch und öffentliche
  Telegram-Webvorschau der Muttenzerkurve) und die „Gerüchteküche“ (Transfergerüchte zum FCB
  aus den Medien). Meldungen über Gewalt oder Krawalle werden nicht übernommen.
- **Radar:** animiertes Regenradar auf der Landeskarte von swisstopo (ausserhalb der Schweiz
  OpenStreetMap). In Deutschland und der Nordschweiz das amtliche Radar des Deutschen
  Wetterdienstes mit Vorhersage für die nächste Stunde, sonst RainViewer
- **Psalm:** Psalm des Tages aus der Lutherbibel 1912: alle 150 Psalmen der Reihe
  nach, Psalm 119 in seine 22 Abschnitte geteilt (171 Tageslesungen im Zyklus).
  Blättern, Schriftgröße, Kopieren und Teilen
- **Warnungen:** aktive Unwetterwarnungen für den gewählten Ort und Abo der
  Push-Nachrichten
- Folgt dem aktuellen Standort (bei jedem Öffnen und alle 15 Minuten neu bestimmt), bis
  über die Suche ein Ort gewählt wird; der Standort-Knopf schaltet das Folgen wieder ein.
  Gespeicherte Orte, funktioniert offline mit den
  zuletzt geladenen Daten

## Wetterwarnungen per Push-Nachricht

Ein GitHub-Actions-Ablauf (`.github/workflows/warnungen.yml`) prüft **mehrmals täglich** die
Vorhersage der nächsten 24 Stunden für die Orte in `warnungen/orte.json`. Bei Gefahr
schickt er über [ntfy.sh](https://ntfy.sh) eine Push-Nachricht, auch wenn die App geschlossen ist.
GitHub startet zeitgesteuerte Abläufe oft stundenlang verspätet. Deshalb läuft der Ablauf als
Wache gut 5 Stunden lang, prüft alle 30 Minuten und startet danach seinen Nachfolger. Dabei
übergibt er ein bevorstehendes FCB-Spiel rechtzeitig an den Live-Ticker (`fcb-live.yml`) und
aktualisiert alle 2 Stunden die Fussball-News.

| Warnung | Schwelle |
|---|---|
| Wind / Sturm | Böen ab 50 km/h (starke Böen ab 60, Sturm ab 75, Orkan ab 120 km/h) |
| Gewitter | Gewitter in der Vorhersage, mit Hagel höhere Stufe |
| Hitze | ab 30 °C (starke Hitze ab 35 °C) |
| Kälte | ab −10 °C (sehr strenger Frost ab −15 °C) |
| Schnee | ab 3 cm Neuschnee in 24 Stunden |
| Glätte / Eis | Glatteis (gefrierender Regen), Niederschlag bei höchstens 1 °C oder Nässe, die bei Frost überfriert |

Jede Warnung kommt pro Ort und Tag nur einmal, außer sie wird schlimmer.

**Abonnieren:** kostenlose App *ntfy* aus dem App Store laden, in der Wetter-App unten
bei „Wetterwarnungen“ den Namen des Orts kopieren und in ntfy über „+“ abonnieren.

**Ort hinzufügen:** einen Eintrag mit Name, Koordinaten und einem schwer zu erratenden
`topic` in `warnungen/orte.json` ergänzen.

**Update-Nachrichten:** Nach jeder Veröffentlichung, die die App selbst ändert, schickt
der Pages-Ablauf eine Push-Nachricht an dieselben ntfy-Themen. Titel ist die erste Zeile
der Commit-Nachricht, der Text kommt aus einer Zeile `Info: …` in der Commit-Nachricht.

**Test:** unter *Actions → Wetterwarnungen → Run workflow* die Option
„Testnachricht“ anhaken und starten.

## Neue Version veröffentlichen

Versionshinweise unter einer Überschrift `## vX.Y.Z` in `CHANGELOG.md` eintragen und
unter *Actions → Neue Version veröffentlichen → Run workflow* die Versionsnummer eingeben
(oder einen Tag hochladen). Der Ablauf
`.github/workflows/release.yml` erstellt das GitHub-Release, veröffentlicht die App mit
der neuen Versionsnummer und schickt eine Push-Nachricht.

## Auf dem iPhone installieren

Die App ist eine Web-App (PWA). Sie braucht keinen Mac, kein Xcode und keinen App Store.

1. **GitHub Pages einschalten (einmalig):** Im Repository auf GitHub unter
   *Settings → Pages → Build and deployment → Source* die Option **GitHub Actions** wählen.
   Danach den Workflow „Auf GitHub Pages veröffentlichen“ unter *Actions* starten
   (oder einen neuen Commit pushen).
2. Die Adresse der Seite öffnen, z. B. `https://<benutzername>.github.io/Weather-App/`, und zwar **in Safari**.
3. Auf **Teilen** (Quadrat mit Pfeil) tippen → **Zum Home-Bildschirm** → **Hinzufügen**.
4. Die App vom Home-Bildschirm aus starten und den Standortzugriff erlauben.

## Lokal ausprobieren

```sh
python3 -m http.server 8000
# dann http://localhost:8000 im Browser öffnen
```

## Tests

Bei jedem Pull Request und vor jeder Veröffentlichung prüft der Ablauf
`.github/workflows/tests.yml` die App automatisch. Schlägt ein Test fehl, bleibt die
bisherige Version online. Geprüft werden:

- **Browser** (`tests/app.test.js`): die App auf iPhone SE, iPhone 13, iPhone Pro Max, iPad
  und Desktop – Wetter, Kacheln, Diagramm, Ortssuche, Psalm, FCB-Ticker, Chat, Radar,
  Offline-Start und dass sich keine Seite seitlich verschieben lässt
- **Logik** (`tests/logik.test.js`): Teletext-Auswertung und Chat mit Dani
- **Daten** (`tests/daten.test.js`): Psalmen, Manifest, Offline-Liste, Veröffentlichung
- **Push-Skripte** (`tests/test_skripte.py`): Wetterwarnungen (gleiche Schwellen wie in der
  App), FCB-Live-Meldungen und Update-Nachrichten

Alle Wetter-, Teletext- und Newsdaten sind in den Tests nachgebaut, sie brauchen kein Internet.
Lokal ausführen:

```sh
npm ci
npx playwright install chromium
npm test
```

## Datenquellen

- Wetter, Luftqualität, Pollen: [Open-Meteo](https://open-meteo.com/) (kostenlos, ohne API-Schlüssel, CC BY 4.0)
- Radar: [Deutscher Wetterdienst](https://www.dwd.de/) (WMS, frei), sonst [RainViewer](https://www.rainviewer.com/); Karte © swisstopo, © OpenStreetMap
- Ortsname zum Standort: BigDataCloud Reverse Geocoding (kostenlos, ohne Schlüssel)
- Psalmen: Lutherbibel 1912 (gemeinfrei), aus dem npm-Paket `xmlbible-lut1912` (CC0).
  `psalms.json` wird mit `scripts/build_psalms.py` erzeugt.
