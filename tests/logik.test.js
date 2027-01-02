"use strict";

// Logik ohne Browser: Teletext-Auswertung (fcb-live.js) und Chat mit Dani (dani-chat.js)
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const FcbLive = require("../fcb-live.js");
const swiss = FcbLive.zurichParts;
const DaniChat = require("../dani-chat.js");
const GtaArt = require("../gta-art.js");

test("Teletext: Partie mit Resultat und Halbzeitstand", () => {
  const fx = FcbLive.parseFixture("FUSSBALL 22.11.26 17:45 Super League GC - Lugano 1:1 (0:0) Basel - YB 2:1 (1:0) Sion - Thun 0:0");
  assert.equal(fx.home, "Basel");
  assert.equal(fx.away, "YB");
  assert.equal(fx.baselHome, true);
  assert.deepEqual(fx.score, [2, 1]);
  assert.deepEqual(fx.half, [1, 0]);
  assert.equal(fx.updated.toISOString(), "2026-11-22T16:45:00.000Z"); // 17:45 Schweizer Winterzeit
});

test("Teletext: Auswärtsspiel mit Anpfiff im Titelbereich der Runde", () => {
  const fx = FcbLive.parseFixture("FUSSBALL 18.11.26 10:00 Super League (21.-23.11.) Lugano - Basel SO 16.30 Uhr Thun - GC SA 18.00 Uhr");
  assert.equal(fx.baselHome, false);
  assert.equal(fx.home, "Lugano");
  assert.deepEqual(swiss(fx.kickoff), { y: 2026, mo: 10, d: 22, h: 16, mi: 30 }); // 22.11.2026 ist ein Sonntag
});

test("Teletext: Runde im neuen Jahr (Seite noch vom Dezember)", () => {
  const fx = FcbLive.parseFixture("FUSSBALL 20.12.26 10:00 Super League (30.1.-1.2.) Basel - Sion SA 18.00 Uhr");
  assert.deepEqual(swiss(fx.kickoff), { y: 2027, mo: 0, d: 30, h: 18, mi: 0 }); // Samstag, 30.1.2027
});

test("Teletext: Runde vom Dezember, Seite schon vom Januar", () => {
  for (const [day, want] of [["MI", { y: 2026, mo: 11, d: 30, h: 18, mi: 0 }], ["SA", { y: 2027, mo: 0, d: 2, h: 18, mi: 0 }]]) {
    const fx = FcbLive.parseFixture(`FUSSBALL 01.01.27 10:00 Super League (29.12.-2.1.) Basel - Sion ${day} 18.00 Uhr`);
    assert.deepEqual(swiss(fx.kickoff), want);
  }
});

test("Teletext: Anpfiff am Tag der Umstellung auf Sommerzeit", () => {
  const fx = FcbLive.parseFixture("FUSSBALL 27.03.27 12:00 Super League Basel - GC SO 16.30 Uhr");
  assert.equal(fx.kickoff.toISOString(), "2027-03-28T14:30:00.000Z"); // 16:30 MESZ
});

// Wie ein iPhone in einer anderen Zeitzone (Ferien, Auswärtsfahrt): gleicher Zeitpunkt überall
test("Teletext: Anpfiff stimmt in jeder Zeitzone des Geräts", () => {
  const code = `
    const F = require(${JSON.stringify(path.join(__dirname, "../fcb-live.js"))});
    const D = require(${JSON.stringify(path.join(__dirname, "../dani-chat.js"))});
    const a = F.parseFixture("FUSSBALL 18.11.26 10:00 Super League (21.-23.11.) Lugano - Basel SO 16.30 Uhr");
    const b = F.parseFixture("FUSSBALL 20.12.26 23:30 Super League (30.1.-1.2.) Basel - Sion SA 18.00 Uhr");
    const c = F.parseFixture("FUSSBALL 27.03.27 12:00 Super League Basel - GC SO 16.30 Uhr");
    const live = { fx: { home: "Basel", away: "YB", baselHome: true, kickoff: new Date(Date.now() + 3 * 86400e3) }, events: [], table: [] };
    const dani = D.reply("nächstes spiel", { live })[0];
    console.log(JSON.stringify([a.kickoff, a.updated, b.kickoff, c.kickoff, dani.match(/um \\d\\d:\\d\\d/)[0]]));`;
  const run = (tz) => {
    const r = spawnSync(process.execPath, ["-e", code], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const zurich = run("Europe/Zurich");
  for (const tz of ["UTC", "America/New_York", "Asia/Tokyo", "Pacific/Auckland"]) assert.equal(run(tz), zurich, tz);
  assert.match(zurich, /"2026-11-22T15:30:00.000Z","2026-11-18T09:00:00.000Z","2027-01-30T17:00:00.000Z","2027-03-28T14:30:00.000Z"/);
});

test("Teletext: ohne Basel-Spiel keine Partie", () => {
  assert.equal(FcbLive.parseFixture("FUSSBALL 22.11.26 17:45 GC - Lugano 1:1 (0:0)"), null);
});

test("Teletext: Tore und Platzverweise aus dem Telegramm", () => {
  const fx = FcbLive.parseFixture("FUSSBALL 22.11.26 17:45 Basel - YB 2:1 (1:0) St. Jakob-Park. 25000 Zuschauer. Tore: 12. Ajeti 1:0. 50. Monteiro 1:1. 88. Shaqiri 2:1. Bemerkungen: 75. Rote Karte gegen Muster.");
  const events = FcbLive.parseTelegram("", fx);
  const goals = events.filter((e) => e.type === "goal");
  assert.deepEqual(goals.map((g) => [g.min, g.who, g.score, g.basel]), [
    [12, "Ajeti", "1:0", true], [50, "Monteiro", "1:1", false], [88, "Shaqiri", "2:1", true],
  ]);
  const reds = events.filter((e) => e.type === "red");
  assert.equal(reds.length, 1);
  assert.equal(reds[0].min, 75);
});

test("Teletext: Tabelle", () => {
  const rows = FcbLive.parseTable("Tabelle 1. Basel 15 10 3 2 30:12 33 2. YB 15 9 3 3 28:15 30 10. St.Gallen 15 2 4 9 11:29 10");
  assert.deepEqual(rows[0], { rank: 1, team: "Basel", played: 15, goals: "30:12", points: 33 });
  assert.equal(rows.length, 3);
  assert.equal(rows[2].team, "St.Gallen");
  assert.equal(FcbLive.teamName("YB"), "Young Boys");
});

// Kontext wie in der App: Spiel des FCB zur angegebenen Zeit
const ctxWith = (kickoff, extra = {}) => ({ live: { fx: { home: "Basel", away: "YB", baselHome: true, kickoff }, events: [], table: [], ...extra } });
// Heute bzw. morgen (Schweizer Kalender) um hh:mm Schweizer Zeit
const swissDay = (add, hh, mm) => {
  const s = swiss(new Date());
  return FcbLive.zurichDate(s.y, s.mo, s.d + add, hh, mm);
};

test("GTA-Illustration: Sportwagen, Leuchtreklame je Thema, Tag und Nacht", () => {
  const day = new Date(2026, 10, 23, 15, 0);
  const night = new Date(2026, 10, 23, 23, 0);
  const motifs = ["heute", "tipps", "cheats", "orte", "autos", "waffen", "geld"];
  const svgs = motifs.map((m) => GtaArt.svg("#3ddcff", m, day));
  for (const [i, s] of svgs.entries()) {
    assert.match(s, /^<svg viewBox="0 0 640 300"/, motifs[i]);
    assert.match(s, /class="ga-car"/, motifs[i]);
    assert.equal((s.match(/class="ga-spin"/g) || []).length, 2, `${motifs[i]}: zwei Räder`);
    assert.doesNotMatch(s, /NaN|undefined|Infinity/, motifs[i]);
  }
  assert.equal(new Set(svgs).size, motifs.length, "jedes Thema hat eine eigene Leuchtreklame");
  assert.match(svgs[0], /class="ga-sun"/);
  const n = GtaArt.svg("#3ddcff", "heute", night);
  assert.doesNotMatch(n, /class="ga-sun"/);
  assert.match(n, /url\(#gaMoonGlow\)/);
  assert.doesNotMatch(n, /NaN|undefined/);
  // Lack in der Farbe des Themas, unbekanntes Thema fällt auf den Stern zurück
  assert.match(GtaArt.svg("#ff8a3d", "autos", day), /stop-color="#ff8a3d"/);
  assert.equal(GtaArt.svg("#3ddcff", "gibtsnicht", day), svgs[0]);
  assert.equal(GtaArt.shade("#808080", 0.5), "#c0c0c0");
  // Zweites Bild mit eigenen IDs (Ladebildschirm), Animationsklassen bleiben
  const intro = GtaArt.svg("#ff3d8b", "heute", day, "in");
  assert.doesNotMatch(intro, /id="ga|url\(#ga/);
  assert.match(intro, /id="inSky"/);
  assert.match(intro, /class="ga-car"/);
  // Symbole: Wetter, Warnungen und Themen im Sprite, Mondphasen gültig
  const sprite = GtaArt.sprite();
  for (const id of ["wi-sun", "wi-moon", "wi-cloudy", "wi-rain", "wi-snow", "wi-storm", "wi-hail", "wi-wind", "wi-ice", "wi-ok", "cat-heute", "cat-geld"]) {
    assert.match(sprite, new RegExp(`<symbol id="${id}"`), id);
  }
  assert.doesNotMatch(sprite, /NaN|undefined/);
  for (let p = 0; p < 1; p += 0.05) assert.doesNotMatch(GtaArt.moonPhase(p), /NaN/, `Phase ${p}`);
  // Hintergrund der App: Sonne mit Skyline und zwei Palmengruppen
  const bg = GtaArt.backdrop();
  assert.equal((bg.match(/<svg class="bg-sun"/g) || []).length, 1);
  assert.equal((bg.match(/<svg class="bg-palms (l|r)"/g) || []).length, 2);
  assert.doesNotMatch(bg, /NaN|undefined/);
  assert.equal(GtaArt.shade("#808080", -0.5), "#404040");
});

test("Dani: Spiel heute Abend heisst «HÜT», auch wenn es noch über 12 Stunden dauert", (t) => {
  if (swiss(new Date()).h >= 23) return t.skip("kurz vor Mitternacht nicht aussagekräftig");
  const tonight = swissDay(0, 23, 59);
  assert.match(DaniChat.reply("nächstes spiel", ctxWith(tonight))[0], /HÜT/);
  assert.match(DaniChat.greeting(ctxWith(tonight))[1], /^HÜT/);
});

test("Dani: Spiel morgen früh heisst «MORN»", () => {
  assert.match(DaniChat.reply("nächstes spiel", ctxWith(swissDay(1, 9, 0)))[0], /um 09:00\. Das isch scho MORN/);
});

test("Dani: Wetter zum Anpfiff aus der Stunde in Ortszeit des Wetterorts", () => {
  const kickoff = swissDay(1, 18, 30);
  // Wetterort in der Schweiz (UTC+1 im Winter, +2 im Sommer): Stundenwert der Ortszeit 18:00
  const off = (Date.UTC(...(() => { const s = swiss(kickoff); return [s.y, s.mo, s.d, s.h, s.mi]; })()) - kickoff.getTime()) / 1000;
  const s = swiss(kickoff);
  const pad = (n) => String(n).padStart(2, "0");
  const key = `${s.y}-${pad(s.mo + 1)}-${pad(s.d)}T18:00`;
  const w = { utc_offset_seconds: off, current: { temperature_2m: 5, weather_code: 0 }, hourly: { time: ["x", key], temperature_2m: [0, 12.4], weather_code: [0, 61], precipitation_probability: [0, 80] } };
  const out = DaniChat.reply("wetter fürs spiel", { ...ctxWith(kickoff), w, place: { name: "Basel" } })[0];
  assert.match(out, /12 Grad, es schifft, Rägerisiko 80 %/);
});

test("Dani: Tabelle, Spieler, Wetter und Schutzregeln", () => {
  const table = [{ rank: 2, team: "Basel", played: 15, goals: "30:12", points: 30 }, { rank: 1, team: "YB", played: 15, goals: "28:15", points: 33 }];
  const ctx = { ...ctxWith(null, { table: [table[1], table[0]] }) };
  assert.match(DaniChat.reply("Tabelle", ctx).join(" "), /Platz 2 mit 30 Pünkt/);
  assert.match(DaniChat.reply("wo steht yb in der tabelle", ctx).join(" "), /Platz 1/);
  assert.match(DaniChat.reply("Schlägerei nach dem Spiel?", ctx).join(" "), /(Nai|nit mit|Vergiss)/);
  const fcb = { squad: { groups: [{ group: "Sturm", players: [{ name: "Albian Ajeti", nr: "10", since: "2024" }] }] } };
  assert.match(DaniChat.reply("was hältst du von ajeti", { fcb }).join(" "), /Albian Ajeti/);
  const w = { current: { temperature_2m: 2.4, weather_code: 61 } };
  assert.match(DaniChat.reply("wie ist das wetter", { w, place: { name: "Basel" } })[0], /z Basel 2 Grad und es schifft/);
});

test("Dani: versteht, was gemeint ist, nicht nur Wortteile", () => {
  const fcb = { squad: { groups: [{ group: "Torhüter", players: [{ name: "Marwin Hitz" }] }, { group: "Stürmer", players: [{ name: "Albian Ajeti" }] }] } };
  // Zufällige Sprüche: jede Frage mehrmals stellen
  const ask = (q, pattern, not) => {
    for (let i = 0; i < 15; i++) {
      const out = DaniChat.reply(q, { fcb }).join(" ");
      if (not) assert.doesNotMatch(out, pattern, q);
      else assert.match(out, pattern, q);
    }
  };
  ask("Wer spielt im Sturm?", /Stürmer: Albian Ajeti/);
  ask("Wer ist Goalie?", /Torhüter: Marwin Hitz/);
  ask("Wie alt ist der FCB?", /1893/);
  ask("Wie alt bist du?", /Alt gnueg/);
  for (const q of ["Ich bin FCZ-Fan", "Ich bin YB Fan", "Ich bin Zürcher", "ych bi e Bärner", "Ich bin Fan von GC"]) ask(q, /Mi Byleid/);
  for (const q of ["Ich bin kein FCZ Fan", "Ich bin gegen den FCZ"]) ask(q, /Mi Byleid/, true);
  for (const q of ["Basel ist scheisse", "Du bist doof", "Bist du blöd?"]) ask(q, /Hösch, hösch|Jo spinnsch|Brüel du numme/);
  ask("Schade", /Mach s guet, Kolleeg/, true);
  ask("Das ist aufregend", /S Wätter lädt/, true);
  ask("Ich bin Mitglied", /Sälber dichtet/, true);
  ask("Wer übernimmt?", /Bärner|YB/, true);
  ask("Diese Diskussion", /nätti Vereinli/, true);
  ask("Hundert Prozent", /Dr Hund/, true);
  ask("Super League", /grad rot/, true);
  // Bisherige Antworten bleiben
  ask("Sing ein Lied", /🎶|Grammy/);
  ask("Was hältst du von Bern?", /YB|Bärn/);
  ask("Ade", /Mach s guet|Tschau zämme/);
});

test("Dani: Meldungen über Tod, Gewalt und schwere Krankheit lässt er weg", () => {
  const fcb = { news: [{ title: "FCB trauert um Trainer", source: "SRF", serious: true }, { title: "Shaqiri trifft", source: "SRF" }] };
  assert.match(DaniChat.reply("Was gibts Neues?", { fcb }).join(" "), /^S Neischte: «Shaqiri trifft»/);
  for (let i = 0; i < 12; i++) assert.doesNotMatch(DaniChat.reply("Wer ist Trainer?", { fcb }).join(" "), /trauert/);
});

test("Dani: Tippfehler und «Noch einen!»", () => {
  assert.notEqual(DaniChat.reply("tabele", {})[0], undefined);
  const first = DaniChat.reply("Erzähl einen Witz", {});
  const again = DaniChat.reply("Noch einen!", {});
  assert.match(first[0], /😄/);
  assert.match(again[0], /😄/);
});

test("Dani: jede Antwort ist nichtleerer Text", () => {
  for (const chip of DaniChat.CHIPS) {
    const out = DaniChat.reply(chip, {});
    assert.ok(out.length > 0, chip);
    for (const line of out) assert.ok(typeof line === "string" && line.trim().length > 5, `${chip}: ${line}`);
  }
});

test("Dani: bei Fragen zum Trainer steht die neueste Schlagzeile dabei", () => {
  const fcb = { news: [{ title: "Zuschauerrekord", source: "SRF" }, { title: "Der FCB hat einen neuen Trainer", source: "Blick" }] };
  for (let i = 0; i < 12; i++) assert.match(DaniChat.reply("Wer ist der neue Trainer?", { fcb })[0], /«Der FCB hat einen neuen Trainer» \(Blick\)/);
  assert.ok(DaniChat.reply("Wer ist der neue Trainer?", {})[0]);
  for (let i = 0; i < 12; i++) assert.doesNotMatch(DaniChat.reply("Was hältst du von der Taktik?", { fcb }).join(" "), /neuen Trainer/);
});

test("Chat: Kurve mit Quelle, Datum und Inhalt der aktuellen Ankündigung", () => {
  const ctx = { fcb: { kurve: [{ title: "Extrazug Uff Lugano", text: "Extrazug Uff Lugano. Abfahrt Basel SBB 10:12, Tickets im Fanlokal.", source: "Telegram Muttenzerkurve", published: "2026-11-24T10:00:00+00:00" }] } };
  const [first] = DaniChat.reply("Us dr Kurve", ctx);
  assert.match(first, /«Extrazug Uff Lugano» \(Telegram Muttenzerkurve, Di\.? 24\.11\.\) – Abfahrt Basel SBB 10:12/);
  assert.match(DaniChat.reply("muttenzerkurve", ctx)[0], /^Aktuell us dr Kurve: «Extrazug Uff Lugano»/);
});

test("Kurve: Dani zur Lage aus Teletext und Spielberichten", () => {
  const kickoff = new Date(Date.now() + 2 * 86400000);
  const ctx = {
    live: { live: false, fx: null, next: { home: "Basel", away: "Lugano", baselHome: true, kickoff }, score: null, events: [],
      table: [{ rank: 1, team: "Thun", played: 15, goals: "30:12", points: 35 }, { rank: 5, team: "Basel", played: 15, goals: "22:20", points: 22 }] },
    fcb: { ticker: [{ title: "Basel verliert Krisenduell gegen Luzern", source: "watson", score: "" }] },
  };
  const lines = DaniChat.lage(ctx);
  assert.match(lines[0], /^📺 Letschte Bricht: «Basel verliert Krisenduell gegen Luzern» \(watson\) – Schissdräck/);
  assert.match(lines[1], /^📅 Nögscht Spiel: Gege .*Lugano.*dehai im Joggeli/);
  assert.match(lines[2], /^📊 Tabälle: Mir sinn uf Platz 5 mit 22 Pünkt/);
  // Während des Spiels: Spielstand statt Bericht, kein "nächstes Spiel"
  const liveCtx = { live: { live: true, fx: { home: "Basel", away: "Lugano", baselHome: true, kickoff: new Date() }, score: [2, 1], events: [], table: [] } };
  const live = DaniChat.lage(liveCtx);
  assert.equal(live.length, 1);
  assert.match(live[0], /^🔴 LIVE: ES LAUFT! Mir füere 2:1/);
  assert.deepEqual(DaniChat.lage({}), []);
});

test("GTA-Weihnachts-Look: jedes Jahr vom 12. bis und mit 25. Dezember", () => {
  assert.equal(GtaArt.xmas(new Date(2026, 11, 11, 23, 59)), false);
  assert.equal(GtaArt.xmas(new Date(2026, 11, 12, 0, 0)), true);
  assert.equal(GtaArt.xmas(new Date(2026, 11, 25, 23, 59)), true);
  assert.equal(GtaArt.xmas(new Date(2026, 11, 26, 0, 0)), false);
  assert.equal(GtaArt.xmas(new Date(2027, 11, 18)), true);
  const xm = GtaArt.svg("#ff3d8b", "heute", new Date(2026, 11, 20, 15));
  assert.match(xm, /ga-hat/);
  assert.match(xm, /ga-xmas/); // Lichterkette
  // Schnee als eigene Ebene: zwei Schichten, jede Flocke doppelt (nahtloser Fall)
  const snow = GtaArt.snowLayer(new Date(2026, 11, 20, 15));
  assert.equal((snow.match(/class="ga-snowroll/g) || []).length, 2);
  assert.equal((snow.match(/class="ga-snow"/g) || []).length, 140);
  assert.equal(GtaArt.snowLayer(new Date(2026, 11, 26)), "");
  const normal = GtaArt.svg("#ff3d8b", "heute", new Date(2026, 6, 20, 15));
  assert.doesNotMatch(normal, /ga-hat|ga-snow|ga-xmas/);
});

test("Silvester: Feuerwerk hinter der App nur am 31. Dezember und 1. Januar, um Mitternacht am dichtesten", () => {
  const S = require("../silvester.js");
  const z = (iso) => new Date(iso);
  assert.deepEqual(["2026-12-30T12:00:00+01:00", "2026-12-31T12:00:00+01:00", "2027-01-01T12:00:00+01:00", "2027-01-02T12:00:00+01:00"].map((iso) => S.skyOn(z(iso))), [false, true, true, false]);
  const gap = (iso) => S.gapOf(z(iso));
  assert.ok(gap("2026-12-31T23:55:00+01:00") < gap("2026-12-31T20:00:00+01:00") && gap("2026-12-31T20:00:00+01:00") < gap("2026-12-31T09:00:00+01:00"));
  assert.equal(gap("2027-01-01T00:20:00+01:00"), gap("2026-12-31T23:55:00+01:00"));
  assert.equal(gap("2027-01-01T14:00:00+01:00"), gap("2026-12-30T23:55:00+01:00")); // tagsüber und am 30. ruhig
});

test("Silvester: Countdown vom 30. Dezember bis Mitternacht, Neujahr am 1. Januar", () => {
  const S = require("../silvester.js");
  const z = (iso) => new Date(iso);
  assert.equal(S.phaseOf(z("2026-12-29T23:59:00+01:00")).phase, "");
  assert.deepEqual(S.phaseOf(z("2026-12-30T00:00:00+01:00")), { phase: "count", year: 2027 });
  assert.deepEqual(S.phaseOf(z("2026-12-31T23:59:59+01:00")), { phase: "count", year: 2027 });
  assert.deepEqual(S.phaseOf(z("2027-01-01T00:00:00+01:00")), { phase: "new", year: 2027 });
  assert.equal(S.phaseOf(z("2027-01-02T00:00:00+01:00")).phase, "");
  assert.deepEqual(S.phaseOf(z("2027-12-31T12:00:00+01:00")), { phase: "count", year: 2028 }); // jedes Jahr
  // Handy in Tokio: in der Schweiz ist noch 31. Dezember, dort schon 1. Januar
  assert.equal(S.phaseOf(z("2026-12-31T16:30:00Z")).phase, "count");
  assert.equal(S.phaseOf(z("2026-12-31T23:30:00Z")).phase, "new");
  assert.deepEqual(S.remaining(z("2026-12-30T00:00:00+01:00"), 2027), { total: 172800, h: 48, m: 0, s: 0 });
  assert.deepEqual(S.remaining(z("2026-12-31T22:58:57+01:00"), 2027), { total: 3663, h: 1, m: 1, s: 3 });
  assert.equal(S.remaining(z("2026-12-31T23:59:59.400+01:00"), 2027).total, 1);
  assert.equal(S.remaining(z("2027-01-01T00:00:00+01:00"), 2027).total, 0);
  // GTA-Bild: gleiche Tage, nie zusammen mit Weihnachten
  for (const [d, on] of [[new Date(2026, 11, 29), false], [new Date(2026, 11, 30), true], [new Date(2027, 0, 1, 23, 59), true], [new Date(2027, 0, 2), false], [new Date(2026, 11, 20), false]]) {
    assert.equal(GtaArt.silvester(d), on, String(d));
    assert.equal(/ga-burst/.test(GtaArt.fireworksLayer(d)), on);
    assert.equal(/ga-partyhat/.test(GtaArt.svg("#ff3d8b", "heute", d)), on);
    if (on) assert.doesNotMatch(GtaArt.svg("#ff3d8b", "heute", d), /ga-hat|ga-xmas/);
  }
});

test("Geburtstag: Banner nur am 31. Dezember Schweizer Zeit, ohne Altersangabe", () => {
  const B = require("../geburtstag.js");
  assert.equal(B.CONFIG.name, "Emil");
  assert.equal(B.CONFIG.month, 12);
  assert.equal(B.CONFIG.day, 31);
  assert.equal(B.active(new Date("2026-12-30T23:59:00+01:00")), false);
  assert.equal(B.active(new Date("2026-12-31T00:00:00+01:00")), true);
  assert.equal(B.active(new Date("2026-12-31T23:59:00+01:00")), true);
  assert.equal(B.active(new Date("2027-01-01T00:00:00+01:00")), false);
  // In Tokio ist es schon 1. Januar, in der Schweiz noch der 31. Dezember
  assert.equal(B.active(new Date("2026-12-31T16:30:00Z")), true);
  assert.equal(B.active(new Date("2026-12-31T23:30:00Z")), false);
  assert.equal(B.active(new Date("2027-12-31T12:00:00+01:00")), true); // jedes Jahr
});

test("Paris-Special: nur 27. Dezember 2026 bis 1. Januar 2027, jeden Tag ein Tipp, Nummern stimmen mit den Links überein", () => {
  const P = require("../paris.js");
  for (const [d, on] of [[new Date(2026, 11, 26, 23, 59), false], [new Date(2026, 11, 27), true], [new Date(2027, 0, 1, 23, 59, 59), true], [new Date(2027, 0, 2), false], [new Date(2027, 11, 28), false]]) {
    assert.equal(P.active(d), on, String(d));
    assert.equal(P.tip(d).length > 20, on, String(d));
  }
  assert.equal(new Set([27, 28, 29, 30, 31, 32].map((n) => P.tip(new Date(2026, 11, n)))).size, 6);
  // Wochentage in den Tipps
  assert.match(P.tip(new Date(2026, 11, 28)), /^Montag/);
  assert.equal(new Date(2026, 11, 28).getDay(), 1);
  assert.match(P.tip(new Date(2026, 11, 29)), /^Dienstag/);
  for (const [number, href] of P.CALLS) assert.equal(href.replace(/^(tel|sms):/, ""), number.replace(/ /g, ""));
  assert.deepEqual(P.CHAPTERS.map((c) => c[1]), ["PSG-Special", "Notfall", "Sicherheit", "Unterwegs", "Zu zweit", "Silvester", "Wissenswertes"]);
  assert.doesNotMatch(JSON.stringify(P.CHAPTERS), /ß/);
  // PSG: Tage bis zum nächsten Spiel nach Kalender, nicht nach Stunden
  assert.deepEqual([[11, 28, 23], [0, 1, 0], [0, 2, 23], [0, 3, 9], [0, 4, 9]].map(([m, d, h]) => P.matchIn(new Date(m ? 2026 : 2027, m, d, h))), ["in 6 Tagen", "in 2 Tagen", "morgen", "heute", ""]);
});

test("Adventskalender: 24 Türen, alle Themen, gemischte Anordnung, nur 1.–24. Dezember", () => {
  const Advent = require("../advent.js");
  assert.equal(Advent.DOORS.length, 24);
  assert.deepEqual([...Advent.ORDER].sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i + 1));
  const topics = new Set(Advent.DOORS.map((d) => d.topic));
  for (const k of ["krypto", "boerse", "gta", "workout", "mental", "health", "cyber"]) assert.ok(topics.has(k), k);
  assert.equal(Advent.DOORS[0].title, "Was ist eigentlich eine Blockchain?"); // Türchen 1 ist schon offen: bleibt gleich
  assert.ok(Advent.DOORS.filter((d) => d.topic === "cyber").length >= 3, "Cybersecurity hin und wieder");
  for (const [i, d] of Advent.DOORS.entries()) {
    assert.ok(Advent.TOPICS[d.topic], `Tür ${i + 1}: Thema`);
    assert.ok(d.title && d.text.length && d.fact && d.challenge, `Tür ${i + 1}: Inhalt`);
    assert.doesNotMatch(JSON.stringify(d), /ß/, `Tür ${i + 1}: Schweizer Schreibweise`);
    if (d.topic === "krypto" || d.topic === "boerse") assert.match(d.note, /keine Anlageberatung/);
  }
  assert.equal(Advent.DOORS[23].topic, "special");
  assert.equal(Advent.dayOf(new Date(2026, 11, 1)), 1);
  assert.equal(Advent.dayOf(new Date(2027, 11, 24, 23, 59)), 24);
  assert.equal(Advent.dayOf(new Date(2026, 11, 25)), 0);
  assert.equal(Advent.dayOf(new Date(2026, 10, 30)), 0);
});

const Chess = require("../chess-game.js");
const chessPlay = (s, codes) => {
  for (const c of codes.split(" ")) {
    const m = Chess.moves(s).find((x) => Chess.code(x) === c);
    assert.ok(m, `Zug ${c} ist erlaubt`);
    Chess.make(s, m);
  }
  return s;
};

test("Schach: Zugerzeugung stimmt mit den bekannten Referenzzahlen (Perft) überein", () => {
  const perft = (s, d) => {
    const list = Chess.moves(s);
    if (d === 1) return list.length;
    return list.reduce((n, m) => {
      const old = Chess.make(s, m);
      n += perft(s, d - 1);
      Chess.undo(s, m, old);
      return n;
    }, 0);
  };
  for (const [fen, depth, want] of [
    [Chess.START, 3, 8902],
    ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
    ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 4, 43238],
    ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", 3, 9467],
  ]) {
    const s = Chess.fromFen(fen);
    const before = JSON.stringify(s);
    assert.equal(perft(s, depth), want, fen);
    assert.equal(JSON.stringify(s), before, "Zurücknehmen stellt alles wieder her");
  }
});

test("Schach: Matt, Patt, Remis und deutsche Notation", () => {
  assert.equal(Chess.result(chessPlay(Chess.fromFen(), "f2f3 e7e5 g2g4 d8h4")), "matt");
  assert.equal(Chess.result(Chess.fromFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")), "patt");
  assert.equal(Chess.result(Chess.fromFen("7k/8/6K1/8/8/8/8/6N1 b - - 0 1")), "material");
  assert.equal(Chess.result(Chess.fromFen("7k/8/6K1/8/8/8/8/6R1 b - - 100 90")), "50zuege");
  assert.equal(Chess.result(Chess.fromFen(), 3), "wiederholung");
  const say = (fen, code) => {
    const s = Chess.fromFen(fen);
    return Chess.notation(s, Chess.moves(s).find((m) => Chess.code(m) === code));
  };
  assert.equal(say("4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1"), "0-0");
  assert.equal(say("7k/P7/6K1/8/8/8/8/8 w - - 0 1", "a7a8q"), "a8D#");
  assert.equal(say("4k3/8/8/8/8/8/8/R3KN1R w - - 0 1", "f1d2"), "Sd2");
  assert.equal(say("4k3/8/8/8/N7/8/8/N3K3 w - - 0 1", "a1c2"), "Sc2");
  assert.equal(say("4k3/8/8/N7/8/8/8/N3K3 w - - 0 1", "a1b3"), "S1b3");
});

test("Schach: jede Stufe findet ein Matt in einem Zug und spielt nur erlaubte Züge", () => {
  for (const level of [0, 1, 2]) {
    const s = Chess.fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1");
    assert.equal(Chess.notation(s, Chess.think(s, level, new Map(), () => 0.5)), "Ta8#");
    const g = Chess.fromFen();
    for (let i = 0; i < 6; i++) {
      const m = Chess.think(g, level);
      assert.ok(Chess.moves(g).some((x) => Chess.code(x) === Chess.code(m)));
      Chess.make(g, m);
    }
  }
});

const Heist = require("../heist-game.js");
const Jump = require("../jump-game.js");
const { newInput } = require("../arcade.js");

test("Neon Heist: jede Strasse ist erreichbar, keine Sackgassen", () => {
  for (const map of Heist.MAPS) {
    assert.equal(map.length, Heist.ROWS);
    const d = Heist.distances(map, Heist.HOME.c, Heist.HOME.r);
    map.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === "#") return;
      assert.ok(Number.isFinite(d[r][c]), `Feld ${c}/${r} erreichbar`);
      const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => map[r + y] && map[r + y][(c + x + Heist.COLS) % Heist.COLS] !== "#");
      assert.ok(ways.length >= 2, `Feld ${c}/${r} ist keine Sackgasse`);
    }));
  }
});

test("Neon Heist: Beute, Fluchtauto ab 70 %, Maske und Verhaftung", () => {
  const s = Heist.game.fresh();
  const input = newInput();
  const run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) Heist.game.step(s, 1 / 60, input); };
  s.wait = 0;
  s.cops = [];
  input.dir = "left";
  run(0.5);
  assert.ok(s.score > 0 && s.cash.size < s.total);
  // zurück zum Auto, bevor genug Beute da ist: nichts passiert
  input.dir = "right";
  run(1);
  assert.equal(s.level, 0);
  for (const k of [...s.cash].slice(0, Math.ceil(s.total * 0.7))) s.cash.delete(k);
  s.lives = 3;
  Object.assign(s.me, { c: 6, r: 19, p: 0, d: "" });
  run(0.4);
  assert.equal(s.level, 1);
  assert.equal(s.lives, 4, "ein Leben zurück");
  // Polizist auf demselben Feld: mit Maske ausgeschaltet, ohne wird man erwischt
  const cop = { c: 7, r: 19, d: "", p: 0, sleep: 0, col: "#fff" };
  Object.assign(s, { wait: 0, cops: [cop], scare: 5 });
  input.dir = "";
  Heist.game.step(s, 1 / 60, input);
  assert.ok(cop.sleep > 0 && s.lives === 4);
  Object.assign(s, { scare: 0, cops: [{ ...cop, c: 7, r: 19, sleep: 0 }] });
  Heist.game.step(s, 1 / 60, input);
  assert.equal(s.lives, 3);
});

test("Neon Jump: alle Level sind schaffbar (einfacher Testspieler)", () => {
  const s = Jump.game.fresh();
  const input = newInput();
  input.held.right = true;
  while (!s.done && s.t < 200) {
    const { p, m } = s;
    const foot = p.y + 20;
    const carried = (x) => Jump.solidAt(m, x, foot + 1) || m.planks.some((q) => Math.abs(q.y - foot) < 1 && x > q.x && x < q.x + q.w);
    const jump = !carried(p.x + 12) || Jump.solidAt(m, p.x + 24, p.y + 10) || m.spikes.some((q) => q.x > p.x && q.x - p.x < 26)
      || m.foes.some((f) => !f.dead && f.x > p.x && f.x - p.x < 38 && Math.abs(f.y - p.y) < 34);
    if (p.ground && jump) input.jump = input.held.jump = true;
    else if (p.vy > 0) input.held.jump = false;
    Jump.game.step(s, 1 / 60, input);
  }
  assert.ok(s.won, `gescheitert in Level ${s.level + 1} bei Feld ${Math.floor(s.p.x / 16)}`);
});

test("Neon Jump: Abgrund kostet ein Leben, Kontrollpunkt gilt, nach dem letzten Leben ist Schluss", () => {
  const s = Jump.game.fresh();
  const input = newInput();
  s.wait = 0;
  const flag = s.m.flags[0];
  s.p.x = flag.x + 1;
  Jump.game.step(s, 1 / 60, input);
  s.p.y = 400;
  Jump.game.step(s, 1 / 60, input);
  assert.equal(s.lives, 4);
  assert.equal(s.p.x, flag.x);
  s.lives = 1;
  s.wait = 0;
  s.p.y = 400;
  Jump.game.step(s, 1 / 60, input);
  assert.ok(s.done && !s.won);
});

test("Neon Jump: Doppelsprung genau einmal je Flug, fahrende Plattform nimmt mit, 50 Münzen geben ein Leben", () => {
  const s = Jump.game.fresh();
  const input = newInput();
  const tick = () => Jump.game.step(s, 1 / 60, input);
  s.wait = 0;
  tick();
  input.jump = input.held.jump = true;
  tick();
  for (let i = 0; i < 14; i++) tick();
  for (const second of [true, false]) {
    input.jump = true;
    const before = s.p.vy;
    tick();
    assert.equal(s.p.vy < before - 50, second);
    for (let i = 0; i < 8; i++) tick();
  }
  const plank = { x: 160, x0: 160, y: 200, w: 48, way: 16 };
  s.m.planks = [plank];
  Object.assign(s.p, { x: 175, y: 180, vx: 0, vy: 0 });
  input.held.jump = false;
  tick();
  const off = s.p.x - plank.x;
  for (let i = 0; i < 60; i++) tick();
  assert.ok(Math.abs(plank.x - 160) > 3 && Math.abs(s.p.x - plank.x - off) < 1);
  Object.assign(s, { coins: 49, lives: 3 });
  s.m.coins = [{ x: s.p.x + 5, y: s.p.y + 10 }];
  tick();
  assert.equal(s.lives, 4);
});

test("Neon Heist: Diamant erscheint, zählt und verschwindet wieder", () => {
  const s = Heist.game.fresh();
  const input = newInput();
  Object.assign(s, { wait: 0, cops: [] });
  for (const k of [...s.cash].filter((k) => k !== 19 * 15 + 6).slice(0, Math.ceil(s.total * 0.3))) s.cash.delete(k);
  input.dir = "left";
  for (let i = 0; i < 15; i++) Heist.game.step(s, 1 / 60, input);
  assert.ok(s.gem && s.gems === 1);
  const score = s.score;
  s.cash.clear();
  s.total = 1000; // Auto noch nicht bereit
  for (let i = 0; i < 900; i++) s.cash.add(-1 - i);
  Object.assign(s.gem, { c: s.me.c - 1, r: s.me.r });
  for (let i = 0; i < 20; i++) Heist.game.step(s, 1 / 60, input);
  assert.equal(s.gem, null);
  assert.equal(s.score, score + 250);
  s.gem = { c: 1, r: 1, t: 0.05 };
  for (let i = 0; i < 6; i++) Heist.game.step(s, 1 / 60, newInput());
  assert.equal(s.gem, null);
});

const Blocks = require("../blocks-game.js");

test("Neon Blocks: ein einfacher Testspieler räumt viele Reihen, ohne ein Leben zu verlieren", () => {
  const s = Blocks.game.fresh();
  const input = newInput();
  s.wait = 0;
  // Bewertung wie ein Anfänger mit Übersicht: tief ablegen, keine Löcher, Reihen füllen
  const rate = (p) => {
    const b = s.board.map((r) => [...r]);
    for (const [x, y] of Blocks.cellsOf(p)) if (y >= 0) b[y][x] = 1;
    const left = b.filter((r) => !r.every(Boolean));
    let holes = 0;
    const tall = Array.from({ length: Blocks.COLS }, (_, x) => {
      const top = left.findIndex((r) => r[x]);
      if (top < 0) return 0;
      for (let y = top; y < left.length; y++) if (!left[y][x]) holes++;
      return left.length - top;
    });
    const bumps = tall.slice(1).reduce((n, h, i) => n + Math.abs(h - tall[i]), 0);
    return (Blocks.ROWS - left.length) * 0.76 - tall.reduce((a, h) => a + h, 0) * 0.51 - holes * 0.36 - bumps * 0.18;
  };
  for (let n = 0; n < 160 && !s.done; n++) {
    let best = null;
    for (let rot = 0; rot < 4; rot++) for (let x = -2; x < Blocks.COLS; x++) {
      const p = { ...s.p, rot, x };
      if (!Blocks.fits(s, p)) continue;
      while (Blocks.fits(s, { ...p, y: p.y + 1 })) p.y++;
      const v = rate(p);
      if (!best || v > best.v) best = { v, rot, x };
    }
    for (let i = 0; i < best.rot; i++) input.presses.push("up");
    Blocks.game.step(s, 1 / 60, input);
    for (let i = 0; i < Math.abs(best.x - s.p.x); i++) input.presses.push(best.x < s.p.x ? "left" : "right");
    input.presses.push("jump");
    Blocks.game.step(s, 1 / 60, input);
    while (s.flash) Blocks.game.step(s, 1 / 60, input);
  }
  assert.ok(s.lines >= 40, `nur ${s.lines} Reihen`);
  assert.equal(s.lives, 3);
  assert.ok(s.score > 4000);
});

test("Neon Blocks: Kiste zur Seite legen, einmal je Kiste, und Serien-Bonus", () => {
  const s = Blocks.game.fresh();
  const input = newInput();
  const press = (k) => { input.presses.push(k); Blocks.game.step(s, 1 / 60, input); };
  s.wait = 0;
  const [first, second] = [s.p.k, s.next[0]];
  press("hold");
  assert.deepEqual([s.hold, s.p.k], [first, second]);
  press("hold"); // sofort nochmal: gesperrt
  assert.deepEqual([s.hold, s.p.k], [first, second]);
  press("jump");
  press("hold");
  assert.equal(s.p.k, first);
  // zwei Reihen nacheinander: die zweite bringt 50 extra
  const row = () => {
    s.board = s.board.map(() => Array(10).fill(0));
    s.board[19] = [1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
    s.p = { k: 0, rot: 0, x: 3, y: 18 };
    const before = s.score;
    press("jump");
    while (s.flash) Blocks.game.step(s, 1 / 60, input);
    return s.score - before;
  };
  s.chain = 0;
  assert.equal(row(), 100);
  assert.equal(row(), 150);
});

test("Neon Blocks: Reihe räumen, Wand, gedrückte Taste, Überlauf und Ende", () => {
  const s = Blocks.game.fresh();
  const input = newInput();
  const run = (sec) => { for (let t = 0; t < sec; t += 1 / 60) Blocks.game.step(s, 1 / 60, input); };
  s.wait = 0;
  // liegende Vierer-Kiste füllt die letzte Lücke
  s.board[19] = [1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
  s.p = { k: 0, rot: 0, x: 3, y: 0 };
  input.presses.push("jump");
  run(0.4);
  assert.equal(s.lines, 1);
  assert.ok(s.score >= 100 && s.board[19].every((v) => !v));
  // an der Wand ist Schluss
  s.p = { k: 1, rot: 0, x: 4, y: 0 };
  input.held.left = true;
  run(0.8);
  input.held.left = false;
  assert.equal(s.p.x, 0);
  // Drehen an der Wand rückt die Kiste ins Feld
  s.p = { k: 0, rot: 1, x: -2, y: 5 };
  assert.ok(Blocks.fits(s, s.p));
  input.presses.push("up");
  run(1 / 60);
  assert.equal(s.p.rot, 2);
  assert.ok(Blocks.cellsOf(s.p).every(([x]) => x >= 0));
  // Überlauf: ein Leben weg und oben Platz, beim letzten ist Schluss
  const fill = () => { s.board = s.board.map((_, y) => Array(10).fill(0).map((_, x) => (x !== y % 10 ? 1 : 0))); };
  for (const lives of [2, 1, 0]) {
    fill();
    s.wait = 0;
    s.p = { k: 1, rot: 0, x: 4, y: -2 };
    input.presses.push("jump");
    run(0.1);
    assert.equal(s.lives, lives);
    if (lives) assert.ok(s.board[0].every((v) => !v));
  }
  assert.ok(s.done);
});
