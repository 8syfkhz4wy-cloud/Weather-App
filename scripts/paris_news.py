#!/usr/bin/env python3
"""Aktuelle Meldungen für das Paris-Special (paris.json).

Sammelt über Google News deutsch- und französischsprachige Schlagzeilen der letzten drei Tage, die für
eine Reise nach Paris wichtig sind: Verkehr und Streiks, Sicherheit, Silvester, Unwetter. Alles andere
(Sport, Mode, Börse …) wird aussortiert. Dazu eine eigene kurze Liste für das PSG-Special («psg»). Läuft bei jeder Veröffentlichung mit (etwa alle zwei Stunden),
aber nur bis und mit 1. Januar 2027.

    python3 scripts/paris_news.py _site/paris.json
"""
import html
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo

UNTIL = datetime(2027, 1, 2, tzinfo=ZoneInfo("Europe/Zurich"))  # danach ist das Special weg
MAX_AGE = timedelta(days=3)
MAX_ITEMS = 5
MAX_PER_CATEGORY = 2

REGION = {"de": "hl=de&gl=CH&ceid=CH:de", "fr": "hl=fr&gl=FR&ceid=FR:fr"}
QUERIES = [
    ("de", "Paris Streik OR Metro OR Flughafen OR TGV OR Bahn"),
    ("de", "Paris Polizei OR Demonstration OR Ausschreitungen OR Terror OR Sicherheit"),
    ("de", "Paris Silvester OR Feuerwerk OR Neujahr"),
    ("fr", "Paris grève OR métro OR RER OR RATP OR aéroport"),
    ("fr", "Paris réveillon OR \"nouvel an\" OR \"feu d'artifice\" OR Champs-Élysées"),
    ("fr", "Paris manifestation OR sécurité OR alerte OR vigilance"),
]

PLACE = re.compile(r"\bparis\b|\bpariser|parisien|île-de-france|ile-de-france|eiffel|champs[- ][ée]lys|"
                   r"\borly\b|\broissy\b|\blouvre\b|notre-dame|\bratp\b", re.I)
# (Schlüssel, Bezeichnung, Muster). Reihenfolge = Vorrang bei mehreren Treffern.
CATEGORIES = [
    ("silvester", "Silvester", r"silvester|neujahr|nouvel an|réveillon|feuerwerk|feux? d.artifice|31 décembre|saint-sylvestre"),
    ("sicherheit", "Sicherheit", r"\bdemos?\b|demonstration|protest|manifestation|ausschreitung|krawall|randale|émeute|"
                                 r"terror|anschlag|attentat|messer|taschendieb|pickpocket|polizei|\bpolice\b|sicherheit|"
                                 r"sécurité|évacu|evakuier|\balerte|ausgangssperre|couvre-feu|vigipirate"),
    ("verkehr", "Verkehr", r"streik|grève|m[ée]tro\b|\brer\b|sncf|ratp|\btgv\b|transilien|flughafen|aéroport|\borly\b|"
                           r"\broissy\b|\bbahn|\bzug\b|\bzüge|transports?\b|eurostar"),
    ("wetter", "Wetter", r"sturm|schnee|glatteis|hochwasser|unwetter|tempête|\bneige|verglas|\bcrue|vigilance (jaune|orange|rouge)"),
]
SKIP = re.compile(r"\bpsg\b|paris saint-germain|paris fc|ligue 1|champions league|fussball|fußball|football|rugby|tennis|"
                  r"handball|basket|\bmatch\b|\bmode\b|fashion|horoscope|horoskop|recette|rezept|\bbörse|\bbourse\b|cac 40|aktie|"
                  r"podcast|\bquiz\b|\bfilm\b|kino|cinéma|\bserie\b|\bsérie\b|paris hilton|texas|municipales|procès|prozess|"
                  r"soir[ée]e|dansant|clubbing|concert|konzert|spectacle|th[ée][âa]tre|l.op[ée]ra\b|\boper\b|restaurant|\bmenus?\b|"
                  r"\bausbau|pfälz|bahnverbindung|moderni[sz]|neue züge|neuen züge|trains? neufs?|nouveaux trains|nouvelles rames|rénovés|\bhaft\b|hitler|urteil|schnellbahn|neubaustrecke|liveticker|bildergalerie|promo\b|bon plan|jackpot|loto\b|"
                  r"\b(19\d\d|20[01]\d|202[0-5])\b", re.I)


# Silvester-Meldungen nur, wenn sie für den Abend draussen nützlich sind, keine Party-Werbung
USEFUL_NYE = re.compile(r"transport|m[ée]tro|\brer\b|station|gratuit|gratis|ferm[ée]|gesperrt|sperr|polizei|police|sicherheit|"
                        r"sécurité|verbot|interdi|feuerwerk|feux? d.artifice|champs|triumphbogen|arc de triomphe|"
                        r"schnee|neige|wetter|météo|streik|grève", re.I)


# PSG-Special: Meldungen zur Männer-Mannschaft, ohne Wetten, TV-Hinweise, Ticketwerbung und andere Sportarten
PSG_QUERIES = [("de", "PSG OR \"Paris Saint-Germain\""), ("fr", "PSG \"Luis Enrique\" OR \"Parc des Princes\" OR mercato")]
PSG = re.compile(r"\bpsg\b|paris saint[- ]germain|\bpariser\b.*\b(club|klub|team)|parc des princes", re.I)
PSG_SKIP = re.compile(r"wett|\bquoten?\b|\bcotes?\b|\bparis sportifs?|pronosti|prognose|\btipps?\b|liveticker|live[- ]?stream|"
                      r"übertragung|\btv\b|cha[iî]ne|diffusion|en direct|billet|tickets?\b|bon plan|promo\b|soldes|"
                      r"kollektion|\bcollection|streetwear|sneaker|jetzt erhältlich|fanshop|boutique|merchandising|"
                      r"handball|basket|\bjudo|e-?sports?\b|frauen|f[ée]minin|\bu ?\d\d\b|podcast|\bquiz|bildergalerie|"
                      r"horoskop|\b(19\d\d|20[01]\d|202[0-4])\b", re.I)
MAX_PSG = 4
# Seiten, die Gerüchte nur maschinell weiterverbreiten
PSG_WEAK = re.compile(r"karlobag", re.I)


def is_psg(title):
    return ("psg", "") if PSG.search(title) and not PSG_SKIP.search(title) else None


def is_travel(title):
    cat = categorize(title)
    if not cat or not PLACE.search(title) or SKIP.search(title):
        return None
    return None if cat[0] == "silvester" and not USEFUL_NYE.search(title) else cat


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (wetter-psalm-news)"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return res.read()


def clean(text):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(text or ""))).strip()


def categorize(title):
    return next(((key, label) for key, label, pattern in CATEGORIES if re.search(pattern, title, re.I)), None)


def parse_feed(data, lang, now, judge=is_travel):
    out = []
    for it in ET.fromstring(data).findall(".//item")[:60]:
        title = clean(it.findtext("title"))
        source = clean(it.findtext("source")) or "Google News"
        if title.endswith(" - " + source):
            title = title[: -len(source) - 3]
        link = (it.findtext("link") or "").strip()
        try:
            published = parsedate_to_datetime(it.findtext("pubDate"))
            published = published if published.tzinfo else published.replace(tzinfo=timezone.utc)
        except Exception:
            continue
        if not title or not link.startswith("https://") or not timedelta(hours=-1) <= now - published <= MAX_AGE:
            continue
        cat = None if PSG_WEAK.search(source) else judge(title)
        if not cat:
            continue
        out.append({"title": title, "url": link, "source": source, "lang": lang, "published": published, "cat": cat})
    return out


def words(title):
    return {w for w in re.findall(r"\w{4,}", title.lower())}


# Wörter, die in fast jeder PSG-Meldung stehen und darum kein gemeinsames Thema bedeuten
PSG_COMMON = {"paris", "saint", "germain", "pariser", "saintgermain", "luis", "enrique", "gegen", "nach", "champions", "league", "ligue"}


def topic(title):
    """Namen und Stichwörter einer PSG-Meldung, ohne Akzente (Yıldız = Yildiz)."""
    plain = unicodedata.normalize("NFKD", title.replace("ı", "i")).encode("ascii", "ignore").decode()
    return {w.lower() for w in re.findall(r"\b[A-Z][A-Za-z]{3,}", plain)} - PSG_COMMON


def pick_psg(items, now):
    """Vier PSG-Meldungen zu verschiedenen Themen: kein Name kommt zweimal vor."""
    chosen, seen = [], set()
    for it in pick(items, now, len(items), len(items)):
        t = topic(it["title"])
        if t & seen:
            continue
        seen |= t
        chosen.append(it)
    return chosen[:MAX_PSG]


def pick(items, now, most=MAX_ITEMS, per_category=MAX_PER_CATEGORY):
    """Das Neueste zuerst, Deutsch bevorzugt, kein Thema doppelt und nur wenige pro Bereich."""
    def age(it):
        return (now - it["published"]).total_seconds() / 3600 + (0 if it["lang"] == "de" else 10)
    chosen, count = [], {}
    for it in sorted(items, key=age):
        w = words(it["title"])
        if any(len(w & words(c["title"])) >= max(2, 0.5 * min(len(w), len(words(c["title"])))) for c in chosen):
            continue
        key = it["cat"][0]
        if count.get(key, 0) >= per_category:
            continue
        count[key] = count.get(key, 0) + 1
        chosen.append(it)
        if len(chosen) == most:
            break
    return chosen


def collect(queries, now, judge=is_travel):
    """Alle Suchen abfragen; Rückgabe: Meldungen und Anzahl erreichter Suchen."""
    items, reached = [], 0
    for lang, query in queries:
        try:
            url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query + ' when:3d')}&{REGION[lang]}"
            found = parse_feed(fetch(url), lang, now, judge)
        except Exception as err:
            print(f"{query}: nicht erreichbar ({err})")
            continue
        reached += 1
        print(f"{query}: {len(found)} passende Meldungen")
        items.extend(found)
    return items, reached


def entry(it):
    return {"title": it["title"], "url": it["url"], "category": it["cat"][0], "label": it["cat"][1],
            "source": it["source"] + (" (Französisch)" if it["lang"] == "fr" else ""),
            "published": it["published"].isoformat()}


def main(out_file, now=None):
    now = now or datetime.now(timezone.utc)
    if now >= UNTIL:
        print("Reise vorbei: keine Paris-Meldungen mehr.")
        return
    items, reached = collect(QUERIES, now)
    if not reached:
        raise SystemExit("Keine Quelle erreichbar")
    chosen = pick(items, now)
    psg = pick_psg(collect(PSG_QUERIES, now, is_psg)[0], now)
    data = {
        "updated": now.isoformat(timespec="minutes"),
        "items": [entry(it) for it in chosen],
        "psg": [entry(it) for it in psg],
    }
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    for it in chosen + psg:
        print(f"  [{it['cat'][1] or 'PSG'}] {it['source']}: {it['title']}")


if __name__ == "__main__":
    main(sys.argv[1])
