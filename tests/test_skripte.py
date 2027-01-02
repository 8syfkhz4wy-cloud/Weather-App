"""Tests für die Skripte, die Push-Nachrichten verschicken (ohne Internet).

    python3 -m unittest discover -s tests -p 'test_*.py'
"""
import importlib.util
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from unittest import mock

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
ORTE = str(SCRIPTS.parent / "warnungen" / "orte.json")


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def forecast(temp=10.0, code=2, gust=20.0, snow=0.0, rain=0.0, hours=48):
    """Open-Meteo-Antwort: konstante Werte, "jetzt" ist 10:15 am ersten Tag."""
    start = datetime(2026, 11, 23)
    times = [(start + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(hours)]
    n = len(times)
    return {
        "current": {"time": "2026-11-23T10:15"},
        "hourly": {"time": times, "temperature_2m": [temp] * n, "weather_code": [code] * n,
                   "wind_gusts_10m": [gust] * n, "snowfall": [snow] * n, "rain": [rain] * n, "showers": [0.0] * n},
    }


class ParisMeldungen(unittest.TestCase):
    """Paris-Special: nur Reise-Wichtiges, frisch, ohne Doppel; bei Totalausfall bleibt der alte Stand."""

    def setUp(self):
        self.p = load("paris_news")
        self.now = datetime(2026, 12, 28, 12, tzinfo=timezone.utc)

    def feed(self, *items):
        rows = "".join(
            f"<item><title>{t} - Blatt</title><link>{url}</link><source url='x'>Blatt</source>"
            f"<pubDate>{format_datetime(self.now - timedelta(hours=h))}</pubDate></item>" for t, h, url in items)
        return f"<rss><channel>{rows}</channel></rss>".encode()

    def test_psg(self):
        u = "https://news.google.com/x"
        rss = self.feed(
            ("PSG verlängert mit Vitinha", 2, u),
            ("PSG verlängert mit Vitinha bis 2031", 3, u),
            ("Paris Saint-Germain: Luis Enrique plant den Januar", 5, u),
            ("Kenan Yildiz: PSG könnte am Montag das erste Angebot abgeben", 6, u),
            ("PSG kennt die Bedingungen für Yıldız", 7, u),
            ("PSG – Lens: Wett-Tipps und Quoten", 1, u),
            ("PSG Handball gewinnt in Kielce", 1, u),
            ("PSG: sur quelle chaîne voir le match ?", 1, u),
            ("PSG-Frauen holen Stürmerin", 1, u),
            ("PSG x SNIPES jetzt erhältlich: Entdecke die neue Streetwear-Kollektion", 1, u),
            ("Marseille verpflichtet Verteidiger", 1, u),
            ("PSG: Rückblick auf 2020", 1, u),
            ("PSG trainiert wieder", 80, u))
        data = self.run_main(lambda url: rss)
        self.assertEqual([i["title"] for i in data["psg"]], [
            "PSG verlängert mit Vitinha", "Paris Saint-Germain: Luis Enrique plant den Januar",
            "Kenan Yildiz: PSG könnte am Montag das erste Angebot abgeben"])
        self.assertEqual(data["items"], [])

    def run_main(self, feed, now=None):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "paris.json")
            with mock.patch.object(self.p, "fetch", side_effect=feed):
                self.p.main(out, now or self.now)
            return json.load(open(out, encoding="utf-8")) if os.path.exists(out) else None

    def test_auswahl(self):
        u = "https://news.google.com/x"
        rss = self.feed(
            ("Streik bei der Metro in Paris angekündigt", 2, u),
            ("Streik bei der Metro in Paris angekündigt: das ist bekannt", 3, u),
            ("PSG gewinnt in Paris unter Polizeischutz", 1, u),
            ("Paris: Demonstration vor dem Louvre", 5, u),
            ("Brand bei der Pariser Metro fordert Verletzte", 7, u),
            ("Berlin: Demonstration am Abend", 1, u),
            ("Paris: Feuerwerk an Silvester 2023", 1, u),
            ("Paris: Silvester auf den Champs-Élysées mit Feuerwerk", 90, u),
            ("Paris: Neues Café im Marais", 1, u),
            ("Nouvel an 2027 à Paris : la soirée dansante du réveillon", 1, u),
            ("Paris. À l’Opéra, la grève éclaire les métiers de l’ombre", 1, u),
            ("Silvester in Paris: die schönsten Hotels", 1, u),
            ("Schnellere Bahn nach Paris: Städte drängen auf Ausbau im Pfälzerwald", 1, u),
            ("Mannheim fordert schnellere Bahnverbindung zwischen Paris und Frankfurt", 1, u),
            ("ÖPNV in der Île-de-France: 151 neue oder modernisierte Züge im Jahr 2027", 1, u),
            ("Transports en Île-de-France : 151 trains neufs ou rénovés en 2027, les lignes concernées", 1, u),
            ("Hitlergruß im Zug nach Paris – fünf Monate Haft mit Fußfessel", 1, u),
            ("Paris: Flughafen Orly gesperrt", 1, "javascript:x"))
        data = self.run_main(lambda url: rss)
        self.assertEqual([(i["title"], i["category"]) for i in data["items"]], [
            ("Streik bei der Metro in Paris angekündigt", "verkehr"), ("Paris: Demonstration vor dem Louvre", "sicherheit"),
            ("Brand bei der Pariser Metro fordert Verletzte", "verkehr")])
        self.assertEqual(data["updated"], "2026-12-28T12:00+00:00")

    def test_ausfall_und_ende(self):
        with self.assertRaises(SystemExit):
            self.run_main(OSError("kein Netz"))
        self.assertEqual(self.run_main(lambda url: self.feed())["items"], [])
        self.assertIsNone(self.run_main(OSError("nie gefragt"), datetime(2027, 1, 2, 1, tzinfo=timezone.utc)))


class Warnungen(unittest.TestCase):
    def setUp(self):
        self.w = load("warnungen")

    def labels(self, **kw):
        return sorted(x["label"] for x in self.w.find_warnings(forecast(**kw)))

    def test_ruhiges_wetter(self):
        self.assertEqual(self.labels(), [])

    def test_wind_stufen(self):
        self.assertEqual(self.labels(gust=49), [])
        self.assertEqual(self.labels(gust=50), ["Windböen"])
        self.assertEqual(self.labels(gust=60), ["Starke Windböen"])
        self.assertEqual(self.labels(gust=80), ["Sturmböen"])
        self.assertEqual(self.labels(gust=125), ["Orkanböen"])

    def test_gewitter_hitze_kaelte(self):
        self.assertEqual(self.labels(code=95), ["Gewitter"])
        self.assertEqual(self.labels(code=96), ["Gewitter mit Hagel"])
        self.assertEqual(self.labels(temp=36), ["Starke Hitze"])
        self.assertEqual(self.labels(temp=-12), ["Strenger Frost"])

    def test_schnee_und_glaette(self):
        # 0.5 cm pro Stunde = 12 cm in 24 Stunden, bei Frost auch Glättegefahr
        self.assertEqual(self.labels(temp=-1, code=73, snow=0.5), ["Glättegefahr", "Starker Schneefall"])
        self.assertEqual(self.labels(temp=0, code=67, rain=1), ["Glatteis"])

    def test_luecke_in_den_daten(self):
        # Ein fehlender Wert darf die anderen Warnungen nicht verhindern
        fc = forecast(gust=80)
        i = next(i for i, t in enumerate(fc["hourly"]["time"]) if t > fc["current"]["time"]) + 2
        fc["hourly"]["temperature_2m"][i] = fc["hourly"]["weather_code"][i + 1] = None
        self.assertEqual([w["label"] for w in self.w.find_warnings(fc)], ["Sturmböen"])

    def test_ueberfrierende_naesse(self):
        # Regen bis 13 Uhr bei +3 °C, danach Frost: nasse Strassen frieren um 14 Uhr
        fc = forecast(temp=3.0)
        h = fc["hourly"]
        for i in range(len(h["time"])):
            h["rain"][i] = 0.5 if 10 <= i <= 13 else 0.0
            h["temperature_2m"][i] = 3.0 if i <= 13 else -1.0
        w = self.w.find_warnings(fc)
        self.assertEqual([(x["label"], x["when"]) for x in w], [("Glättegefahr", "2026-11-23T14:00")])
        # trocken und kalt: keine Glätte
        self.assertEqual(self.labels(temp=-3), [])

    def test_zeitpunkt_ab_naechster_stunde(self):
        warnings = self.w.find_warnings(forecast(gust=70))
        self.assertEqual(warnings[0]["when"], "2026-11-23T11:00")
        self.assertEqual(self.w.when_text("2026-11-23T11:00"), "Mo 23.11. ab 11 Uhr")

    def run_main(self, fc, state_file):
        sent = []
        with mock.patch.object(self.w, "fetch_forecast", return_value=fc), \
             mock.patch.object(self.w, "send", side_effect=lambda topic, title, *a: sent.append(title)), \
             mock.patch("builtins.print"):
            self.w.main(ORTE, state_file)
        return sent

    def test_gleiche_warnung_nur_einmal_ausser_schlimmer(self):
        with tempfile.TemporaryDirectory() as tmp:
            state = os.path.join(tmp, "status.json")
            self.assertEqual(len(self.run_main(forecast(gust=65), state)), 1)
            self.assertEqual(self.run_main(forecast(gust=65), state), [])  # schon verschickt
            worse = self.run_main(forecast(gust=95), state)
            self.assertEqual(len(worse), 1)
            self.assertIn("Schwere Sturmböen", worse[0])
            with open(state, encoding="utf-8") as f:
                self.assertTrue(json.load(f))


class FcbLive(unittest.TestCase):
    def setUp(self):
        self.f = load("fcb_live")

    def test_partie_mit_resultat(self):
        fx = self.f.fixture(["FUSSBALL 22.11.26 17:45 GC - Lugano 1:1 (0:0) Basel - YB 2:1 (1:0)"])
        self.assertEqual((fx["home"], fx["away"], fx["basel_home"], fx["score"]), ("Basel", "YB", True, (2, 1)))

    def test_anpfiff_aus_rundentitel(self):
        fx = self.f.fixture(["FUSSBALL 18.11.26 10:00 (21.-23.11.) Lugano - Basel SO 16.30 Uhr"])
        self.assertEqual(fx["kickoff"], datetime(2026, 11, 22, 16, 30, tzinfo=self.f.TZ))
        self.assertFalse(fx["basel_home"])

    def test_dezember_runde_auf_januar_seite(self):
        for day, want in [("MI", (2026, 12, 30)), ("SA", (2027, 1, 2))]:
            fx = self.f.fixture([f"FUSSBALL 01.01.27 10:00 (29.12.-2.1.) Basel - Sion {day} 18.00 Uhr"])
            self.assertEqual(fx["kickoff"], datetime(*want, 18, 0, tzinfo=self.f.TZ))

    def simulate(self, scored):
        """Spieltag ab 16:20 durchspielen, Anpfiff 16:30; optional 1:0 ab 17:00."""
        clock = [datetime(2026, 11, 22, 16, 20, tzinfo=self.f.TZ)]

        def page(n):
            if n != 202:
                return [""]
            if scored and clock[0] > datetime(2026, 11, 22, 17, 0, tzinfo=self.f.TZ):
                return ["FUSSBALL 22.11.26 17:00 Basel - YB 1:0 (1:0) "]
            return ["FUSSBALL 22.11.26 10:00 (21.-23.11.) Basel - YB SO 16.30 Uhr "]

        sent = []
        with mock.patch.object(self.f, "now", lambda: clock[0]), \
             mock.patch.object(self.f.time, "sleep", lambda s: clock.__setitem__(0, clock[0] + timedelta(seconds=s))), \
             mock.patch.object(self.f, "page", page), \
             mock.patch.object(self.f, "send", lambda topics, title, msg, tags, prio=4: sent.append(f"{title}: {msg}")), \
             mock.patch("builtins.print"):
            self.f.main(ORTE)
        return sent

    def test_bald(self):
        sched = ["FUSSBALL 22.11.26 10:00 (21.-23.11.) Basel - YB SO 16.30 Uhr "]
        for hh, mm, expect in [(12, 0, False), (13, 30, True), (16, 40, True), (17, 30, False)]:
            with mock.patch.object(self.f, "now", lambda: datetime(2026, 11, 22, hh, mm, tzinfo=self.f.TZ)), \
                 mock.patch.object(self.f, "page", lambda n: sched):
                self.assertEqual(self.f.soon(), expect, f"{hh}:{mm}")

    def test_tor_und_schlusspfiff(self):
        self.assertEqual(self.simulate(True), ["⚽ TOR für Basel!: FC Basel – Young Boys 1:0",
                                               "Schlusspfiff: FC Basel – Young Boys 1:0"])

    def test_verschobenes_spiel_ohne_meldung(self):
        self.assertEqual(self.simulate(False), [])


class DaniKommentar(unittest.TestCase):
    """News: emotional und manchmal wirr; Kurve und Chat: immer mit Quelle und Datum."""
    def setUp(self):
        self.f = load("fcb")
        self.news = [{"title": "FCB siegt 3:1 gegen Lugano", "source": "SRF", "published": "2026-11-23T19:00:00+00:00"}]
        self.kurve = [{"title": "Extrazug Uff Lugano", "text": "Extrazug Uff Lugano. Abfahrt Basel SBB 10:12.",
                       "source": "Telegram Muttenzerkurve", "published": "2026-11-24T10:00:00+00:00"}]

    def test_kurve_mit_fakten_und_manchmal_wirr(self):
        from datetime import date
        wirr = 0
        for d in range(30):
            day = date(2026, 11, 1) + timedelta(days=d)
            item = {**self.kurve[0], "published": f"{day.isoformat()}T10:00:00+00:00"}
            lines = self.f.expert_comment(self.news, day, [item], [])["lines"]
            kurve = [l for l in lines if l.startswith("📣")][0]
            self.assertIn(f"(Telegram Muttenzerkurve, {self.f.day_text(item['published'])})", kurve)
            self.assertIn("Abfahrt Basel SBB 10:12.", kurve)
            self.assertNotIn(kurve.split("– ", 1)[-1], self.f.KAFKA)
            wirr += any(l[2:] in self.f.KAFKA for l in lines if l.startswith("… "))
        self.assertTrue(3 <= wirr <= 20, wirr)

    def test_kurve_heimspiel_alt_und_anfuehrungszeichen(self):
        from datetime import date
        heim = {"title": "Luzärn Dehai", "text": "Am Sunntig träffe mir uns am 14:00 uff dr Plattform.",
                "source": "muttenzerkurve.ch", "published": "2026-11-17T08:00:00+00:00"}
        lines = self.f.expert_comment([], date(2026, 11, 18), [heim], [])["lines"]
        kurve = [l for l in lines if l.startswith("📣")][0]
        self.assertNotIn("Usswärts", kurve)  # "Dehai" im Titel zählt vor "uff" im Text
        self.assertFalse(any(l.startswith("📣") for l in self.f.expert_comment([], date(2026, 11, 24), [heim], [])["lines"]))
        self.assertEqual(self.f.quoted("«David Degen ist nicht das Problem»"), "«David Degen ist nicht das Problem»")
        self.assertEqual(self.f.quoted("«FORZA!»: FCB muss wechseln"), "««FORZA!»: FCB muss wechseln»")

    def test_zueri_sprueche(self):
        from datetime import date
        days = [self.f.expert_comment(self.news, date(2026, 11, 1) + timedelta(days=d), [], [])["lines"] for d in range(30)]
        zueri = sum(any(l.startswith("🙄 Apropos Züri:") for l in lines) for lines in days)
        self.assertTrue(8 <= zueri <= 25, zueri)
        fcz = self.f.expert_comment([{"title": "FCB empfängt den FC Zürich"}], date(2026, 11, 2), [], [])["lines"]
        self.assertTrue(any(l.startswith("🙄 Apropos Züri:") for l in fcz))

    def test_letztes_resultat(self):
        from datetime import date
        ticker = [{"title": "Basel verliert Krisenduell gegen Luzern", "source": "watson",
                   "published": "2026-11-22T18:31:19+00:00", "score": ""}]
        lines = self.f.expert_comment(self.news, date(2026, 11, 24), [], [], ticker)["lines"]
        self.assertTrue(lines[1].startswith("⚽ Letschts Resultat (watson, So 22.11.): «Basel verliert Krisenduell gegen Luzern» – "))

    def test_chat_mit_quelle_und_datum(self):
        from datetime import date
        topics = self.f.chat_topics([{"title": "Lugano - FCB: Schmid trifft", "source": "Blick",
                                      "published": "2026-11-24T08:00:00+00:00"}], [], {"groups": []}, date(2026, 11, 24))
        for answer in topics[0]["answers"]:
            self.assertIn("(Blick, Di 24.11.)", answer)
            self.assertFalse(any(k in answer for k in self.f.KAFKA))


class DaniTakt(unittest.TestCase):
    """Dani macht keine Sprüche über Tod, Krankheit und Gewalt und deutet Schlagzeilen richtig."""
    def setUp(self):
        self.f = load("fcb")

    def test_schweigt_bei_schweren_themen(self):
        from datetime import date
        for t in ["Nach Suizidversuch: Ex-FCB-Chef geht es besser", "FCB trauert um Klublegende", "Früherer Basler Goalie gestorben",
                  "Ex-Basler an Krebs erkrankt", "Tödlicher Unfall: Fan stirbt"]:
            self.assertTrue(self.f.off_limits(t), t)
            item = {"title": t + " Shaqiri", "source": "Blick", "published": "2026-12-30T10:00:00+00:00"}
            lines = self.f.expert_comment([item], date(2026, 12, 30), [], [], [item])["lines"]
            self.assertFalse(any(t in l for l in lines), t)
            squad = {"groups": [{"players": [{"name": "Xherdan Shaqiri"}]}]}
            self.assertEqual(self.f.chat_topics([item], [item], squad, date(2026, 12, 30)), [])
        for t in ["FCB krebst im Tabellenkeller", "Trauerspiel in Thun", "Totomat: FCB siegt", "Shaqiri trifft doppelt"]:
            self.assertFalse(self.f.off_limits(t), t)

    def test_meldung_bleibt_in_den_news(self):
        items = [{"title": t, "url": f"https://a.example/{i}", "source": "Blick", "published": "2026-12-28T10:00:00+00:00"}
                 for i, t in enumerate(["FCB trauert um Klublegende", "Shaqiri trifft"])]
        with mock.patch.object(self.f, "fcb_items", return_value=items):
            self.assertEqual([(n["title"], n.get("serious", False)) for n in self.f.load_news()],
                             [("FCB trauert um Klublegende", True), ("Shaqiri trifft", False)])

    def test_stimmung_nach_ganzen_woertern(self):
        import re
        def first(title):
            return next((mood for pattern, mood, _ in self.f.REACTIONS if re.search(pattern, title, re.I)), "–")
        for t in ["Navarro beim FCB", "Brot und Spiele", "Der Höhepunkt der Hinrunde", "Zeitpunkt noch offen", "Deal besiegelt", "Eichner beeindruckt"]:
            self.assertEqual(first(t), "–", t)
        for t, mood in [("Heimsieg gegen Lugano", "gut"), ("Basel besiegt Sion", "gut"), ("FCB bleibt sieglos", "schlecht"),
                        ("Last-Minute-Punkt in Thun", "schlecht"), ("Gelb-Rot gegen Ajeti", "schlecht"), ("VAR-Ärger", "schlecht")]:
            self.assertEqual(first(t), mood, t)
        self.assertFalse(self.f.MATCH.search("Der Höhepunkt des Jahres"))
        self.assertTrue(self.f.MATCH.search("Nach 2:0-Führung nur ein Punkt"))

    def test_gegner_als_ganzes_wort(self):
        from datetime import date
        def words(title):
            topics = self.f.chat_topics([{"title": title, "source": "SRF", "published": "2026-12-30T10:00:00+00:00"}], [], {}, date(2026, 12, 30))
            return topics[0]["words"] if topics else []
        self.assertEqual(words("Diskussion um den FCB"), [])
        self.assertEqual(words("FCB reist nach Sion"), ["sion"])


class FcbFeeds(unittest.TestCase):
    """Meldungen aus Feeds: keine fremdsprachigen Google-Quellen, kein Strich am Anfang."""
    def test_google_quellen_und_titel(self):
        f = load("fcb")
        rss = """<rss><channel>
          <item><title>FC Basel interessiert sich für N’Djoli - 懂球帝</title><link>https://a.example</link>
            <pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate><source url="x">懂球帝</source></item>
          <item><title>FCB holt Verteidiger - Blick</title><link>https://b.example</link>
            <pubDate>Sat, 12 Dec 2026 11:00:00 GMT</pubDate><source url="y">Blick</source></item>
        </channel></rss>"""
        with mock.patch.object(f, "fetch", return_value=rss.encode()):
            items = f.feed_items("https://news.google.com/rss/test", None)
        self.assertEqual([(i["title"], i["source"]) for i in items], [("FCB holt Verteidiger", "Blick")])
        rss2 = """<rss><channel><item><title>– Last-Minute-Punkt dank Celar-Penalty</title><link>https://c.example</link>
            <pubDate>Sat, 12 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>"""
        with mock.patch.object(f, "fetch", return_value=rss2.encode()):
            items = f.feed_items("https://watson.example/rss", "watson")
        self.assertEqual(items[0]["title"], "Last-Minute-Punkt dank Celar-Penalty")

    def test_leere_portale_und_quelle_als_adresse(self):
        f = load("fcb")
        rows = "".join(f"<item><title>{t} - {s}</title><link>https://a.example/{i}</link><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate>"
                       f"<source url='x'>{s}</source></item>" for i, (t, s) in enumerate([
                           ("Sport-News aus der Schweiz und der Welt – aktuell im Ticker", "Schweiz heute"),
                           ("Cyberangriff auf die Uni Basel", "Basler Zeitung"),
                           ("Nach Suizidversuch: Ex-FCB-Chef geht es besser", "Blick"),
                           ("Spielinfo | SV Elversberg - FC Basel", "Portal"),
                           ("SV Elversberg gegen FC Basel im Datenvergleich", "Portal"),
                           ("SV Elversberg - FC Basel | KW01 | Freundschaftsspiele 2026/27", "Portal"),
                           ("Okoroji erlief sich eine Bestmarke", "https://www.kicker.ch/")]))
        with mock.patch.object(f, "fetch", return_value=f"<rss><channel>{rows}</channel></rss>".encode()):
            items = f.feed_items("https://news.google.com/rss/test", None)
        self.assertEqual([(i["title"], i["source"]) for i in items], [("Okoroji erlief sich eine Bestmarke", "kicker.ch")])

    def test_news_ohne_einerlei_und_echte_geruechte(self):
        f = load("fcb")
        def item(title, url="https://a.example/x"):
            return {"title": title, "url": url + str(len(title)), "source": "Blick", "published": "2026-12-28T10:00:00+00:00"}
        # Google News liefert den ersten Artikel noch einmal mit eigener Adresse: nicht doppelt zeigen
        direct = [item("Ein Lehrer mit Bananen-Tick soll den FCB retten", "https://a.example/christian-eichner-lehrer"),
                  item("Christian Eichner ist da: Der FC Basel hat einen neuen Trainer"),
                  item("Nach Jokanovic-Aus: FC Basel setzt auf Eichner"),
                  item("Christian Eichner wird neuer Cheftrainer des FCB"),
                  item("Der FCB hat seinen neuen Trainer gefunden")]
        google = [item(direct[0]["title"], "https://news.google.com/rss/articles/abc"), item("Shaqiri im grossen Interview: So plant der FCB-Captain"), item("FCB vor Winterumbau auf dem Transfermarkt")]
        with mock.patch.object(f, "fcb_items", side_effect=lambda *a, minimum=3, **k: direct + (google if minimum > 10 else [])):
            news = f.load_news()
        titles = [n["title"] for n in news]
        self.assertEqual(titles, [d["title"] for d in direct[:3]] + [google[1]["title"]])
        # Gerüchteküche: nichts rund um den Trainer, auch wenn nur sein Name dasteht
        # (die angezeigten News enthalten den Namen vielleicht nur einmal, die Woche aber mehrmals)
        pool = direct + google + [item("Trainerwechsel beim FCB: Basel trennt sich von Jokanovic"),
                                  item("Hat er Platz für Shaqiri? So tickt der neue FCB-Trainer"),
                                  item("Exklusiv: KSC-Vertrag aufgelöst – Eichner mit FC Basel einig"),
                                  item("Shaqiri: Wechsel in die Türkei? Der FCB-Trainer schweigt"),
                                  item("Basel: Angebot für Shaqiri aus Istanbul")]
        squad = {"groups": [{"players": [{"name": "Xherdan Shaqiri"}]}]}
        with mock.patch.object(f, "fcb_items", side_effect=lambda *a, extra=None, **k: [i for i in pool if not extra or extra(i)]):
            rumors = [r["title"] for r in f.load_rumors(squad, news[:1])]
        self.assertEqual(rumors, [google[2]["title"], "Basel: Angebot für Shaqiri aus Istanbul"])

    def test_neuer_trainer_vor_frueheren(self):
        f = load("fcb")
        def item(hour, title):
            return {"title": title, "url": f"https://a.example/{hour}", "source": "Blick", "published": f"2026-12-28T{hour}:00:00+00:00"}
        # Stand vom 28.12.2026, als der watson-Feed ausfiel: Eichner stand nur bei Google News
        direct = [item(17, "FCB im absoluten Elend: Wer ist David Degens elfter Trainer?"),
                  item(16, "Ex-FCB-Trainer Heiko Vogel in Deutschland entlassen"),
                  item(12, "Der FCB hat einen Trainer gefunden"),
                  item(11, "Ein Lehrer mit Bananen-Tick soll den FCB retten: der Trainer im Porträt")]
        google = [item(15, "Hat er Platz für Shaqiri? So tickt der neue FCB-Trainer Christian Eichner"),
                  item(10, "Christian Eichner wird neuer Cheftrainer des FCB")]
        squad = {"groups": [{"players": [{"name": "Xherdan Shaqiri"}]}]}
        with mock.patch.object(f, "fcb_items", side_effect=lambda *a, minimum=3, **k: direct + (google if minimum > 10 else [])):
            titles = [n["title"] for n in f.load_news(squad)]
        self.assertEqual(titles, [direct[0]["title"], google[0]["title"], direct[2]["title"]])
        for t, old in [("Früherer FCB-Trainer Koller hört auf", True), ("Ex-Coach Sforza klagt", True),
                       ("Neuer Trainer beim FCB", False), ("Ex-Schalker wird FCB-Trainer", False)]:
            self.assertEqual(bool(f.FORMER_COACH.search(t)), old, t)

    def test_nur_fussball_ohne_werbung_und_bezahlhinweis(self):
        f = load("fcb")
        now = format_datetime(datetime.now(timezone.utc))
        rows = "".join(f"<item><title>{t} - Blatt</title><link>https://a.example/{i}</link><pubDate>{now}</pubDate><source url='x'>Blatt</source></item>"
                       for i, t in enumerate(["EHC Basel verliert in Thurgau", "Melde dich jetzt für die FCB-Kids Camps an",
                                              "Ein Lehrer soll den FCB retten (B+)", "Ein Lehrer soll den FCB retten"]))
        with mock.patch.object(f, "fetch", return_value=f"<rss><channel>{rows}</channel></rss>".encode()), mock.patch.object(f, "FEEDS", []):
            items = f.fcb_items(timedelta(days=5), google_query="x", minimum=99)
        self.assertEqual([i["title"] for i in items], ["Ein Lehrer soll den FCB retten"])

    def test_kurve_ohne_vergangene_termine(self):
        f = load("fcb")
        old = format_datetime(datetime.now(timezone.utc) - timedelta(days=12))
        rss = f"<rss><channel><item><title>SION USSWÄRTS</title><link>https://a.example</link><pubDate>{old}</pubDate><description>Alli mit!</description></item></channel></rss>"
        with mock.patch.object(f, "fetch", side_effect=[rss.encode(), b""]):
            self.assertEqual(f.load_kurve(), [])

    def test_kurve_ohne_anhang(self):
        f = load("fcb")
        now = format_datetime(datetime.now(timezone.utc))
        text = "Am Samschtig träffe mir uns uff dr Plattform. " * 6
        rss = f"""<rss><channel><item><title>SION USSWÄRTS</title><link>https://a.example</link><pubDate>{now}</pubDate>
            <description>Alli uff Sion! The post SION USSWÄRTS appeared first on Muttenzerkurve Basel.</description></item>
          <item><title>Heimspiel</title><link>https://b.example</link><pubDate>{now}</pubDate><description>{text}</description></item></channel></rss>"""
        with mock.patch.object(f, "fetch", side_effect=[rss.encode(), b""]):
            items = {i["title"]: i["text"] for i in f.load_kurve()}
        self.assertEqual(items["Sion Usswärts"], "Alli uff Sion!")
        self.assertLessEqual(len(items["Heimspiel"]), 222)
        self.assertRegex(items["Heimspiel"], r"\w …$")


class GtaTipp(unittest.TestCase):
    """Der Tipp des Tages bleibt gleich, ausser er passte nur als Ersatz nicht zum Schwerpunkt."""
    def run_day(self, prev_url):
        g = load("gta6_news")
        now = datetime.now(timezone.utc)
        today = now.astimezone(g.TZ).date()
        focus = g.ROTATION[today.toordinal() % len(g.ROTATION)]
        other = next(k for k in g.ROTATION if k != focus)
        def art(cat, n, strength=1.0):
            return {"title": f"GTA 6 {cat} {n}", "teaser": "", "url": f"https://a.example/{cat}{n}", "source": "Blatt", "lang": "de", "weight": 1.0,
                    "rank": n, "published": now, "cat": cat, "strength": strength, "guide": True}
        items = [art(other, 1), art(focus, 1), art(focus, 2, 0.9)]
        with tempfile.TemporaryDirectory() as d, mock.patch.object(g, "load_items", return_value=items):
            Path(d, "prev.json").write_text(json.dumps({"day": today.isoformat(), "top": {"url": prev_url.format(focus=focus, other=other)}}))
            g.main(f"{d}/out.json", f"{d}/prev.json")
            top = json.loads(Path(d, "out.json").read_text())["top"]["url"]
        return top.replace(focus, "FOKUS")

    def test_schwerpunkt(self):
        self.assertEqual(self.run_day("https://a.example/{other}1"), "https://a.example/FOKUS1")
        self.assertEqual(self.run_day("https://a.example/{focus}2"), "https://a.example/FOKUS2")


class FussballTop(unittest.TestCase):
    def test_keine_sendungen_und_noten(self):
        n = load("fussball_news")
        for t in ("A point for Palace as Arsenal plod on | Football Weekly – video", "Palace v Arsenal ratings"):
            self.assertRegex(t, n.SKIP)
        self.assertNotRegex("Manchester United verlässt Tabellenende – Arsenal patzt", n.SKIP)


class PsalmenBauen(unittest.TestCase):
    def test_vers_mit_fussnote(self):
        b = load("build_psalms")
        vers = b.ET.fromstring('<VERS vnumber="1">von der Hinde <DIV><NOTE>Hirschkuh</NOTE></DIV>, die früh\n gejagt wird.</VERS>')
        self.assertEqual(b.verse_text(vers), "von der Hinde, die früh gejagt wird.")


class UpdateNachricht(unittest.TestCase):
    def test_titel_und_info_zeile(self):
        u = load("update_nachricht")
        bodies = []

        class Res:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                return b""

        def urlopen(req, timeout):
            bodies.append(json.loads(req.data))
            return Res()

        with mock.patch.object(u.urllib.request, "urlopen", urlopen), mock.patch("builtins.print"):
            u.main(ORTE, "Neue Funktion\n\nDetails\nInfo: Das ist neu.\n")
        self.assertEqual(bodies[0]["title"], "✨ Update: Neue Funktion")
        self.assertTrue(bodies[0]["message"].startswith("Das ist neu."))
        # Release im GTA-Stil: Titel unverändert, Highlights als Liste, höhere Priorität
        bodies.clear()
        with mock.patch.object(u.urllib.request, "urlopen", urlopen), mock.patch("builtins.print"):
            u.main(ORTE, "★★★★★ MISSION ERFÜLLT – Version 3.3.1\nInfo: Neue Ware im Laden:\n▶ Dani genauer\nRESPEKT +100", True)
        self.assertEqual(bodies[0]["title"], "★★★★★ MISSION ERFÜLLT – Version 3.3.1")
        self.assertTrue(bodies[0]["message"].startswith("Neue Ware im Laden:\n▶ Dani genauer\nRESPEKT +100"))
        self.assertEqual((bodies[0]["tags"], bodies[0]["priority"]), (["star", "palm_tree"], 4))


if __name__ == "__main__":
    unittest.main()
