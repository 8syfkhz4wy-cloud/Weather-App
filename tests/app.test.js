"use strict";

// Browser-Tests: die App auf einem simulierten iPhone (und anderen Bildschirmgrössen),
// alle externen Dienste nachgebaut. Start: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const { chromium, devices } = require("playwright");
const { startServer, weather, mockNetwork, watchErrors, ttStamp, ROOT } = require("./helpers.js");

let browser;
let srv;
test.before(async () => {
  srv = await startServer();
  browser = await chromium.launch();
});
test.after(async () => {
  await browser?.close();
  srv?.server.close();
});

const BASEL = { latitude: 47.55, longitude: 7.55 };

// Neue App-Instanz. storage: Einträge, die vor dem Start im Speicher stehen (wie bei einem früheren Besuch)
async function openApp({ device = devices["iPhone 13"], viewport, storage, net, serviceWorkers = "block", wait = true, timezoneId = "Europe/Zurich", clock } = {}) {
  const ctx = await browser.newContext({ ...device, ...(viewport ? { viewport } : {}), geolocation: BASEL, permissions: ["geolocation"], serviceWorkers, locale: "de-CH", timezoneId });
  if (storage) {
    await ctx.addInitScript((entries) => {
      if (sessionStorage.getItem("__init")) return; // nur beim ersten Laden, nicht nach Reload
      sessionStorage.setItem("__init", "1");
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v));
    }, storage);
  }
  await ctx.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector(".intro")) window.__intro = true;
    }).observe(document, { childList: true, subtree: true });
  });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  const ctl = await mockNetwork(page, { clock, ...net });
  if (clock) await page.clock.setFixedTime(clock);
  await page.goto(srv.url);
  if (wait) await page.waitForFunction(() => document.querySelector("#temp").textContent !== "--°" && document.querySelectorAll("#daily li").length === 7);
  return { ctx, page, errors, ctl };
}

const text = async (page, sel) => (await page.locator(sel).first().textContent()).trim();

test("Startseite: Wetter, Kacheln, News und GTA-Tipp ohne Fehler", async () => {
  const { ctx, page, errors } = await openApp();
  assert.equal(await text(page, "#place"), "Allschwil");
  assert.match(await text(page, "#updated"), /LIVE/);
  assert.match(await text(page, "#temp"), /^-?\d+°$/);
  assert.ok((await text(page, "#summary")).length > 5);
  assert.equal(await page.locator("#hourly .hour").count(), 24);
  assert.equal(await page.locator("#nowcast .b").count(), 8);
  // Kacheln: Wind, Feuchte, Luftdruck, Sicht, UV, Mond, Sonne, Luftqualität, Pollen
  assert.equal(await page.locator("#tiles .tiles > .panel").count(), 9);
  const sun = await page.locator("#tiles .kv").first().textContent();
  assert.match(sun, /9 h 0 min/);
  assert.doesNotMatch(sun, /60 min/);
  assert.equal(await page.locator("#news-card").isVisible(), true);
  assert.equal(await page.locator("#gta-card").isVisible(), true);
  // Versionszeile ohne interne Vermerke der Commit-Nachricht
  assert.match(await text(page, "#version"), /^Version 9\.9\.9 · Stand .+ · Neu: Testversion$/);
  assert.match(await text(page, "#verse-ref"), /^PS \d+,\d+$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Diagramm, 7-Tage-Details und GTA-Themen reagieren auf Tippen", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click('.wxg[data-k="verlauf"] summary');
  await page.click('.wxg[data-k="tage"] summary');
  for (const m of ["rain", "wind", "temp"]) {
    await page.click(`#chart-seg [data-m=${m}]`);
    assert.ok(await page.locator("#chart svg polyline, #chart svg rect").count() > 0, m);
  }
  const row = page.locator("#daily .day-row").nth(1);
  await row.click();
  assert.equal(await row.getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator("#daily .day-detail").nth(1).isVisible(), true);
  // GTA: Illustration mit Sportwagen, Chips und Artikel in ihrer Themenfarbe
  assert.equal(await page.locator("#gta-art svg .ga-car").count(), 1);
  assert.equal(await page.locator('#gta-cats [data-k="geld"]').evaluate((b) => b.style.getPropertyValue("--c")), "#7dff8a");
  await page.click('#gta-cats [data-k="tipps"]');
  assert.match(await text(page, "#gta-kicker"), /TIPPS/);
  assert.equal(await page.locator("#gta-card").evaluate((c) => c.style.getPropertyValue("--gta-accent")), "#ffd34d");
  assert.match(await page.locator("#gta-art > svg").innerHTML(), /stop-color="#ffd34d"/); // Lack in der Themenfarbe (Hauptbild, ohne Schnee-Ebenen)
  assert.equal(await page.locator("#gta-more a").first().evaluate((a) => a.style.getPropertyValue("--c")), "#ffd34d");
  assert.equal(await page.locator("#gta-more li").count(), 1);
  await page.click('#gta-cats [data-k="orte"]'); // Thema ohne Artikel
  assert.match(await text(page, "#gta-title"), /keine Artikel/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Adventskalender: nur vom 1. bis 24. Dezember, Türen bis heute öffenbar", async () => {
  const { ctx, page } = await openApp({ wait: false, clock: new Date("2026-12-10T08:00:00+01:00") });
  await page.waitForSelector("#advent", { state: "visible" });
  // ganz oben im Wetter-Bereich, vor dem aktuellen Wetter
  const [adv, hero] = await page.evaluate(() => ["#advent", ".hero"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  assert.ok(adv < hero);
  assert.equal(await page.locator(".advent-door").count(), 24);
  assert.equal(await page.locator(".advent-door.locked").count(), 14);
  assert.equal(await page.locator(".advent-door.today").getAttribute("data-day"), "10");
  assert.match(await text(page, "#advent-sub"), /Noch 14 Tage/);
  // künftige Tür bleibt zu
  await page.click('.advent-door[data-day="20"]');
  assert.match(await text(page, "#advent-hint"), /Geduld, Timo! Türchen 20 geht in 10 Tagen auf/);
  assert.equal(await page.locator("#advent-dialog").isVisible(), false);
  // heutige Tür: Überraschung, danach als geöffnet markiert und gespeichert
  await page.click('.advent-door[data-day="10"]', { force: true }); // pulsiert
  assert.equal(await page.locator("#advent-dialog").isVisible(), true);
  assert.match(await text(page, "#advent-d-day"), /Türchen 10 · 10\. Dezember/);
  assert.ok((await text(page, "#advent-d-title")).length > 5);
  await page.click("#advent-d-close");
  assert.equal(await page.locator('.advent-door[data-day="10"]').getAttribute("class"), "advent-door opened");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("advent-2026"))), [10]);
  // verpasste Tür mit GTA-Mission startet das Mini-Game
  await page.click('.advent-door[data-day="5"]');
  await page.click("#advent-d-play");
  assert.equal(await page.locator("#game-dialog").isVisible(), true);
  await ctx.close();
});

// Zählt erzeugte Töne; blocked: Browser verweigert Ton bis zur ersten Berührung (wie auf dem iPhone)
const soundProbe = (blocked) => {
  window.__osc = 0;
  navigator.getAutoplayPolicy = () => (blocked ? "disallowed" : "allowed");
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor() {
      super();
      this.__ok = !window.__blocked;
      this.__calls = 0;
    }
    get state() { return this.__ok ? "running" : "suspended"; }
    resume() {
      this.__calls++;
      if (!this.__ok && this.__calls < 2) return new Promise(() => {}); // ohne Berührung: hängt
      this.__ok = true;
      return Promise.resolve();
    }
    createOscillator() { window.__osc++; return super.createOscillator(); }
  };
  window.__blocked = blocked;
};

test("Start-Sound: beim Öffnen ca. 2 Sekunden Synth, sonst beim ersten Antippen", async () => {
  // Browser darf sofort: Ton beim Öffnen
  let ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(soundProbe, false);
  let page = await ctx.newPage();
  await mockNetwork(page);
  await page.goto(srv.url);
  await page.waitForFunction(() => OpenSound.plays() === 1);
  assert.ok((await page.evaluate(() => window.__osc)) >= 10, "mehrere Stimmen");
  await ctx.close();

  // iPhone-Fall: blockiert bis zum ersten Antippen
  ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(soundProbe, true);
  page = await ctx.newPage();
  await mockNetwork(page);
  await page.goto(srv.url);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => OpenSound.plays()), 0);
  assert.equal(await page.evaluate(() => OpenSound.pending()), true);
  assert.match(await page.locator("#btn-sound").getAttribute("class"), /\bwait\b/); // Knopf pulsiert
  await page.mouse.click(5, 300);
  await page.waitForFunction(() => OpenSound.plays() === 1);
  await page.mouse.click(5, 300); // nur einmal pro Öffnen
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => OpenSound.plays()), 1);
  await ctx.close();

  // Lautsprecher-Knopf: während er wartet, spielt Antippen den Sound (und schaltet nicht aus)
  ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(soundProbe, true);
  page = await ctx.newPage();
  await mockNetwork(page);
  await page.goto(srv.url);
  await page.waitForFunction(() => !document.querySelector(".intro"));
  await page.click("#btn-sound", { force: true }); // pulsiert
  await page.waitForFunction(() => OpenSound.plays() === 1);
  assert.equal(await page.evaluate(() => OpenSound.enabled()), true);
  assert.doesNotMatch(await page.locator("#btn-sound").getAttribute("class"), /\bwait\b/);
  // danach schaltet er aus und wieder ein (mit Hörprobe), gemerkt im Browser
  await page.click("#btn-sound");
  assert.equal(await page.locator("#btn-sound").getAttribute("aria-pressed"), "false");
  assert.equal(await page.evaluate(() => localStorage.getItem("sound")), "off");
  await page.click("#btn-sound");
  await page.waitForFunction(() => OpenSound.plays() === 2);
  assert.equal(await page.locator("#btn-sound").getAttribute("aria-pressed"), "true");
  await ctx.close();

  // ausgeschaltet: still
  ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("sound", "off"));
  await ctx.addInitScript(soundProbe, false);
  page = await ctx.newPage();
  await mockNetwork(page);
  await page.goto(srv.url);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => OpenSound.plays()), 0);
  await ctx.close();
});

test("GTA 6 im Weihnachts-Look vom 12. bis 25. Dezember, danach wieder normal", async () => {
  for (const [day, xmas] of [["2026-12-12T15:00:00+01:00", true], ["2026-12-25T20:00:00+01:00", true], ["2026-12-26T09:00:00+01:00", false]]) {
    const { ctx, page, errors } = await openApp({ wait: false, clock: new Date(day) });
    await page.waitForSelector("#gta-card", { state: "visible" });
    assert.equal(await page.locator("#gta-card").evaluate((c) => c.classList.contains("xmas")), xmas, day);
    assert.equal(await page.locator("#gta-art .ga-hat").count(), xmas ? 1 : 0, day);
    assert.match(await text(page, "#gta-kicker"), xmas ? /X-MAS EDITION/ : /TIPP DES TAGES/);
    assert.match(await text(page, ".gta-play-txt small"), xmas ? /X-Mas-Edition/ : /^Häng die Polizei ab$/);
    // Themen-Chip: Titel ohne Weihnachtszusatz, Bild bleibt weihnachtlich
    await page.click('#gta-cats [data-k="tipps"]');
    assert.match(await text(page, "#gta-kicker"), /TIPPS/);
    assert.equal(await page.locator("#gta-art .ga-snowroll").count(), xmas ? 2 : 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("Silvester: Countdown mit Wetter, Feuerwerk um Mitternacht nur einmal, ab 2. Januar weg", async () => {
  const { ctx, page, errors } = await openApp({ clock: new Date("2026-12-31T23:58:30+01:00") });
  await page.waitForSelector("#gta-card", { state: "visible" });
  assert.equal(await text(page, "#silvester-title"), "Countdown 2027");
  assert.equal(await text(page, "#silvester-h") + (await text(page, "#silvester-m")) + (await text(page, "#silvester-s")), "000130");
  assert.match(await text(page, "#gta-kicker"), /SILVESTER/);
  assert.equal(await page.locator("#gta-art .ga-burst").count(), 6);
  await page.waitForFunction(() => !document.querySelector(".intro"));
  // Dauerfeuerwerk in der Karte und dezent hinter der App: beide Leinwände zeichnen wirklich
  await page.locator("#silvester").scrollIntoViewIfNeeded(); // ausserhalb des Bildschirms ruht die Karte
  for (const sel of [".silvester-stage", ".silvester-sky"]) {
    await page.waitForFunction((s) => {
      const c = document.querySelector(s);
      return c && c.getContext("2d").getImageData(0, 0, c.width, c.height >> 1).data.some((v, i) => i % 4 === 3 && v > 60);
    }, sel, { timeout: 15000 });
  }
  // Von Hand gezündet: ohne Neujahrsgruss, Berührungen gehen durch, danach wieder weg
  await page.click("#silvester-fire");
  assert.equal(await page.locator(".fireworks").count(), 1);
  assert.equal(await page.locator(".fireworks-text").count(), 0);
  await page.click(".tabbar [data-tab=psalm]");
  await page.waitForFunction(() => !document.querySelector(".fireworks"), null, { timeout: 15000 });
  // Die letzten zehn Sekunden: grosse Zahl über der App, um Mitternacht wieder weg
  await page.clock.setFixedTime(new Date("2026-12-31T23:59:53+01:00"));
  await page.waitForFunction(() => document.querySelector(".silvester-ten")?.textContent === "7");
  // Mitternacht, während die App offen ist: auch in einem anderen Bereich. Ein offenes Spiel geht vor
  await page.evaluate(() => GtaGame.open());
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:00+01:00"));
  await page.waitForFunction(() => !document.querySelector(".silvester-ten"));
  assert.equal(await page.locator(".fireworks").count(), 0);
  await page.evaluate(() => document.querySelector("dialog[open]").close());
  await page.waitForSelector(".fireworks-text", { state: "attached" });
  assert.match(await text(page, ".fireworks-text"), /Frohes neues Jahr\s*2027/);
  await page.click(".tabbar [data-tab=wetter]");
  assert.equal(await text(page, "#silvester-title"), "Frohes neues Jahr 2027!");
  assert.equal(await page.locator("#silvester-clock").isVisible(), false);
  assert.equal(await page.locator("#silvester-wx").isVisible(), false);
  // Neu geöffnet: Gruss bleibt, das Feuerwerk kommt nicht noch einmal
  await page.reload();
  await page.waitForFunction(() => window.__intro && !document.querySelector(".intro"));
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("#silvester").isVisible(), true);
  assert.equal(await page.locator(".fireworks").count(), 0);
  await page.clock.setFixedTime(new Date("2027-01-02T09:00:00+01:00"));
  await page.reload();
  await page.waitForSelector("#gta-card", { state: "visible" });
  assert.equal(await page.locator("#silvester").isVisible(), false);
  assert.equal(await page.locator(".silvester-sky").count(), 0);
  assert.match(await text(page, "#gta-kicker"), /TIPP DES TAGES/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Silvester: Wetter um Mitternacht, kein Feuerwerk bei «Bewegung reduzieren»", async () => {
  const net = { weather: { cold: -2 } };
  let { ctx, page, errors } = await openApp({ clock: new Date("2026-12-30T10:00:00+01:00"), net });
  assert.equal(await text(page, "#silvester-h"), "38");
  assert.match(await text(page, "#silvester-wx"), /^Wetter um Mitternacht: -\d+°, \S+/);
  assert.deepEqual(errors, []);
  await ctx.close();
  ({ ctx, page, errors } = await openApp({ device: { ...devices["iPhone 13"], reducedMotion: "reduce" }, clock: new Date("2027-01-01T10:00:00+01:00") }));
  await page.waitForFunction(() => !document.querySelector(".intro"));
  await page.waitForTimeout(1200);
  assert.equal(await text(page, "#silvester-title"), "Frohes neues Jahr 2027!");
  assert.equal(await page.locator("#silvester-fire").isVisible(), false);
  assert.equal(await page.locator(".fireworks, .silvester-stage, .silvester-sky").count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Segen zum Sonntag im Psalm-Bereich: nur sonntags, jede Woche ein anderer", async () => {
  // Sonntag, 6. Dezember 2026 (2. Advent): Aaronitischer Segen
  let { ctx, page, errors } = await openApp({ wait: false, clock: new Date("2026-12-06T10:00:00+01:00") });
  await page.waitForFunction(() => !document.querySelector(".intro"));
  await page.click(".tabbar [data-tab=psalm]");
  await page.waitForSelector("#segen", { state: "visible" });
  assert.equal(await text(page, "#segen-ref"), "4. Mose 6,24–26");
  assert.match(await text(page, "#segen-text"), /^Der HERR segne dich und behüte dich;/);
  assert.match(await text(page, "#segen .tag"), /SEGEN ZUM SONNTAG/);
  // Montag: kein Segen; eine Woche später ein anderer Segen
  await page.click("#psalm-next");
  assert.equal(await page.locator("#segen").isVisible(), false);
  for (let i = 0; i < 6; i++) await page.click("#psalm-next");
  await page.waitForSelector("#segen", { state: "visible" });
  assert.equal(await text(page, "#segen-ref"), "2. Korinther 13,13");
  assert.deepEqual(errors, []);
  await ctx.close();
  // Samstag: kein Segen, aber «Morgen» zeigt schon den Sonntagssegen
  ({ ctx, page } = await openApp({ wait: false, clock: new Date("2026-12-05T10:00:00+01:00") }));
  await page.waitForFunction(() => !document.querySelector(".intro"));
  await page.click(".tabbar [data-tab=psalm]");
  await page.waitForSelector("#psalm-text p");
  assert.equal(await page.locator("#segen").isVisible(), false);
  await page.click("#psalm-next");
  await page.waitForSelector("#segen", { state: "visible" });
  assert.equal(await text(page, "#segen-ref"), "4. Mose 6,24–26");
  await ctx.close();
});

test("Adventskalender: an Heiligabend lassen sich alle 24 Türchen öffnen, auch auf dem iPhone SE", async () => {
  const { ctx, page, errors } = await openApp({ device: devices["iPhone SE"], wait: false, clock: new Date("2026-12-24T09:00:00+01:00") });
  await page.waitForSelector("#advent", { state: "visible" });
  await page.waitForFunction(() => !document.querySelector(".intro")); // Startbildschirm weg
  assert.equal(await page.locator(".advent-door.locked").count(), 0);
  for (let d = 1; d <= 24; d++) {
    await page.locator(`.advent-door[data-day="${d}"]`).evaluate((b) => b.scrollIntoView({ block: "center" }));
    // Erst klicken, wenn die Seite ruhig steht und das Türchen wirklich unter dem Finger liegt
    await page.waitForFunction((n) => new Promise((done) => {
      const b = document.querySelector(`.advent-door[data-day="${n}"]`);
      const y = b.getBoundingClientRect().top;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const r = b.getBoundingClientRect();
        done(r.top === y && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
      }));
    }), d);
    await page.click(`.advent-door[data-day="${d}"]`, { force: true });
    const r = await page.evaluate(() => {
      const g = document.querySelector("#advent-dialog");
      const b = g.getBoundingClientRect();
      return { open: g.open, title: document.querySelector("#advent-d-title").textContent, wide: g.scrollWidth - g.clientWidth, top: b.top, bottom: b.bottom, h: innerHeight };
    });
    assert.ok(r.open && r.title.length > 5, `Tür ${d} öffnet mit Inhalt`);
    assert.ok(r.wide <= 1 && r.top >= 0 && r.bottom <= r.h + 1, `Tür ${d} passt aufs Display`);
    await page.click("#advent-d-close");
  }
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("advent-2026")).length), 24);
  assert.match(await text(page, "#advent-sub"), /Heiligabend/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Adventskalender: erscheint um Mitternacht auch in der offenen App", async () => {
  const { ctx, page } = await openApp({ wait: false, clock: new Date("2026-11-30T23:59:00+01:00") });
  await page.waitForLoadState("load");
  assert.equal(await page.locator("#advent").isVisible(), false);
  await page.clock.setFixedTime(new Date("2026-12-01T00:01:00+01:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // zurück in die App
  await page.waitForSelector("#advent", { state: "visible" });
  assert.equal(await page.locator(".advent-door.today").getAttribute("data-day"), "1");
  assert.equal(await page.locator(".advent-door.locked").count(), 23);
  await ctx.close();
});

test("Adventskalender: ausserhalb der Adventszeit unsichtbar", async () => {
  for (const day of ["2026-11-30T12:00:00+01:00", "2026-12-25T12:00:00+01:00"]) {
    const { ctx, page } = await openApp({ wait: false, clock: new Date(day) });
    await page.waitForLoadState("load");
    assert.equal(await page.locator("#advent").isVisible(), false, day);
    await ctx.close();
  }
});

test("GTA-Mini-Game: öffnen, fahren, lenken, schliessen", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click("#gta-play");
  assert.equal(await page.locator("#game-dialog").isVisible(), true);
  assert.equal(await page.locator("#game-start").isVisible(), true);
  await page.click("#game-go");
  // der Test fährt blind: die Polizei bleibt auf Abstand, damit er nicht zufällig erwischt wird
  await page.evaluate(() => (window.__keep = setInterval(() => GtaGame.state().run && (GtaGame.state().gap = Math.max(GtaGame.state().gap, 40)), 30)));
  const x0 = await page.evaluate(() => GtaGame.state().x);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(() => GtaGame.state().dist > 400);
  await page.keyboard.up("ArrowRight");
  assert.ok((await page.evaluate(() => GtaGame.state().x)) > x0, "Wagen lenkt nach rechts");
  assert.match(await text(page, "#game-dist"), /^\d+ m$/);
  // Pause und weiter: danach lenken die Pfeiltasten wieder (Fokus zurück aufs Spielfeld)
  await page.keyboard.press("KeyP");
  assert.equal(await text(page, "#game-over-title"), "PAUSE");
  await page.click("#game-again");
  const x1 = await page.evaluate(() => GtaGame.state().x);
  await page.keyboard.down("ArrowLeft");
  await page.waitForFunction((x) => GtaGame.state().x < x - 10, x1);
  await page.keyboard.up("ArrowLeft");
  // Fenster verlassen mit gedrückter Taste: Spiel hält an, die Taste klemmt nicht
  await page.keyboard.down("ArrowLeft");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await page.evaluate(() => GtaGame.state().run), false);
  await page.click("#game-again");
  const x2 = await page.evaluate(() => GtaGame.state().x);
  await page.waitForTimeout(300);
  // klemmende Taste wären ~45 px in 300 ms; ein Unfall schiebt den Wagen höchstens 6 px zur Seite
  assert.ok((await page.evaluate(() => GtaGame.state().x)) > x2 - 20, "Wagen fährt nicht mehr von allein nach links");
  await page.keyboard.up("ArrowLeft");
  // mehr Polizei mit mehr Sternen: Abfangwagen ab 3, Strassensperren ab 5 (immer mit zwei freien Spuren)
  await page.evaluate(() => (GtaGame.state().dist = 8 * 1850));
  await page.waitForFunction(() => {
    const c = GtaGame.state().cops;
    return c.some((k) => k.kind === "ram") && c.some((k) => k.kind === "block");
  }, null, { timeout: 20000 });
  const lanes = await page.evaluate(() => GtaGame.state().cops.filter((k) => k.kind === "block").length);
  assert.ok(lanes === 2, `Sperre mit ${lanes} Wagen`);
  await page.evaluate(() => clearInterval(window.__keep));
  // Geld bringt Bonusmeter, Nitro macht schneller und räumt den Verkehr weg
  await page.evaluate(() => {
    const s = GtaGame.state();
    Object.assign(s, { bonus: 0, traffic: [], cops: [], inv: 0, items: [{ kind: "cash", x: s.x, y: 190 }, { kind: "nitro", x: s.x, y: 185 }] });
  });
  await page.waitForFunction(() => GtaGame.state().bonus >= 5 && GtaGame.state().nitro > 0);
  await page.evaluate(() => {
    const s = GtaGame.state();
    s.nitro = 2;
    s.traffic = [{ lane: 1, x: s.x, y: 175, w: 12, h: 22, sp: 0, col: "#ffd34d", hit: false, vx: 0 }];
  });
  await page.waitForFunction(() => GtaGame.state().bonus >= 15);
  await page.click("#game-close");
  await page.waitForFunction(() => !document.querySelector("#game-dialog").open);
  assert.equal(await page.evaluate(() => GtaGame.state().run), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

const chessTurn = (page) => page.waitForFunction(() => ChessGame.state().s.turn === ChessGame.state().me);
const chessMove = async (page, from, to) => {
  await chessTurn(page);
  await page.click(`#chess-board [data-sq=${from}]`);
  await page.click(`#chess-board [data-sq=${to}]`);
};

test("Schach: ziehen, Gegner antwortet, zurücknehmen, Partie bleibt nach Neustart", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click("#chess-play");
  assert.equal(await page.locator("#chess-resume").isVisible(), false);
  await page.click("#chess-go");
  await chessMove(page, "e2", "e5"); // nicht erlaubt: nichts passiert
  assert.equal(await page.evaluate(() => ChessGame.state().moves.length), 0);
  await chessMove(page, "e2", "e4");
  await chessTurn(page);
  assert.equal(await page.evaluate(() => ChessGame.state().moves.length), 2);
  // Tipp: zeigt einen erlaubten Zug, zieht aber nicht selbst
  await page.click("#chess-hint");
  assert.equal(await page.locator("#chess-board .csq.hint").count(), 2);
  assert.match(await text(page, "#chess-status"), /^Tipp: \S+ [a-h]\d → [a-h]\d$/);
  assert.equal(await page.evaluate(() => ChessGame.state().moves.length), 2);
  await page.click("#chess-back");
  assert.equal(await page.locator("#chess-board .csq.hint").count(), 0);
  assert.equal(await page.evaluate(() => ChessGame.state().moves.length), 0);
  await chessMove(page, "d2", "d4");
  // sofort schliessen: der Computer zieht erst nach dem Weiterspielen
  await page.click("#chess-close");
  await page.reload();
  await page.click("#chess-play");
  await page.click("#chess-resume");
  await page.waitForFunction(() => ChessGame.state().moves.length === 2);
  assert.match(await text(page, "#chess-log"), /^1\. d4/);
  // Neue Partie mit Blau: Pink beginnt, das Brett ist gedreht
  await page.click("#chess-new");
  await page.click("[data-side='-1']");
  await page.click("#chess-go");
  await page.waitForFunction(() => ChessGame.state().moves.length === 1);
  assert.equal(await page.locator("#chess-board .csq").first().getAttribute("data-sq"), "h1");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Schach: Bauer umwandeln und mattsetzen, Sieg wird gezählt", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click("#chess-play");
  await page.click("#chess-go");
  await page.evaluate(() => {
    const g = ChessGame.state();
    g.s = ChessEngine.fromFen("7k/P7/6K1/8/8/8/8/8 w - - 0 1");
    g.legal = ChessEngine.moves(g.s);
  });
  await chessMove(page, "a7", "a8");
  assert.equal(await page.locator("#chess-promo-pick button").count(), 4);
  await page.click("#chess-promo-pick [aria-label=Dame]");
  assert.equal(await text(page, "#chess-end-title"), "MISSION ERFÜLLT");
  assert.match(await text(page, "#chess-end-stats"), /^Siege 1 /);
  await page.click("#chess-again");
  assert.equal(await page.locator("#chess-resume").isVisible(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Neon Heist: starten, steuern, Pause, Rekord", async () => {
  const { ctx, page, errors } = await openApp();
  const ui = (n) => `#heist-dialog [data-ui=${n}]`;
  await page.click("#heist-play");
  await page.click(ui("go"));
  await page.evaluate(() => Object.assign(HeistGame.state(), { wait: 0, cops: [] }));
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => HeistGame.state().score >= 30);
  // Wischen nach rechts dreht um
  const box = await page.locator(ui("canvas")).boundingBox();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 110, box.y + 62);
  await page.mouse.up();
  await page.waitForFunction(() => HeistGame.state().me.d === "right");
  await page.click(ui("pause"));
  assert.equal(await text(page, ui("title")), "PAUSE");
  assert.equal(await page.evaluate(() => HeistGame.running()), false);
  await page.click(ui("go"));
  // Verhaftung mit dem letzten Leben: Rekord wird gespeichert
  await page.evaluate(() => {
    const s = HeistGame.state();
    s.lives = 1;
    s.scare = 0;
    s.cops = [{ ...s.me, sleep: 0, col: "#fff" }]; // genau auf der Figur, auch zwischen zwei Feldern
  });
  await page.waitForFunction(() => HeistGame.state().done);
  assert.equal(await text(page, ui("title")), "ERWISCHT!");
  assert.ok(await page.evaluate(() => Number(localStorage.getItem("heistBest"))) >= 30);
  await page.click(ui("close"));
  assert.equal(await page.locator("#heist-dialog").isVisible(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Neon Jump: Daumen-Knöpfe und Tastatur, Pause beim Verlassen, Ziel", async () => {
  const { ctx, page, errors } = await openApp();
  const ui = (n) => `#jump-dialog [data-ui=${n}]`;
  await page.click("#jump-play");
  await page.click(ui("go"));
  await page.evaluate(() => (JumpGame.state().wait = 0));
  // rechte Hälfte des Lenkfelds gedrückt halten
  const box = await page.locator(ui("steer")).boundingBox();
  await page.mouse.move(box.x + box.width * 0.8, box.y + 40);
  await page.mouse.down();
  await page.waitForFunction(() => JumpGame.state().p.x > 60);
  await page.mouse.up();
  await page.waitForFunction(() => JumpGame.state().p.vx === 0);
  const jump = await page.locator(ui("jump")).boundingBox();
  await page.mouse.move(jump.x + 20, jump.y + 20);
  await page.mouse.down();
  await page.waitForFunction(() => JumpGame.state().p.vy < 0);
  await page.mouse.up();
  await page.waitForFunction(() => JumpGame.state().p.ground);
  // Fenster verlassen mit gedrückter Taste: Pause, danach klemmt nichts
  await page.keyboard.down("ArrowRight");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await text(page, ui("title")), "PAUSE");
  await page.click(ui("go"));
  await page.waitForFunction(() => JumpGame.state().p.vx === 0);
  await page.keyboard.up("ArrowRight");
  // letztes Level geschafft
  await page.evaluate(() => {
    const s = JumpGame.state();
    s.level = JumpGame.LEVELS.length - 1;
    s.p.x = s.m.goal + 1;
  });
  await page.waitForFunction(() => JumpGame.state().won);
  assert.equal(await text(page, ui("title")), "ENTKOMMEN!");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Neon Blocks: Knöpfe, Wischen, Tippen, Tastatur, Rekord auch beim Schliessen", async () => {
  const { ctx, page, errors } = await openApp();
  const ui = (n) => `#blocks-dialog [data-ui=${n}]`;
  const piece = () => page.evaluate(() => ({ ...BlocksGame.state().p }));
  await page.click("#blocks-play");
  await page.click(ui("go"));
  await page.evaluate(() => Object.assign(BlocksGame.state(), { wait: 0, p: { k: 2, rot: 0, x: 4, y: 3 } }));
  await page.click("#blocks-dialog [data-key=left]");
  await page.waitForFunction(() => BlocksGame.state().p.x === 3);
  await page.click("#blocks-dialog [data-key=up]");
  await page.waitForFunction(() => BlocksGame.state().p.rot === 1);
  // Wischen schiebt je Fingerbreite ein Feld, Tippen dreht
  const box = await page.locator(ui("canvas")).boundingBox();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 60 + 50, box.y + 60);
  await page.mouse.up();
  await page.waitForFunction(() => BlocksGame.state().p.x === 5);
  assert.equal((await piece()).rot, 1);
  await page.mouse.click(box.x + 60, box.y + 60);
  await page.waitForFunction(() => BlocksGame.state().p.rot === 2);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => BlocksGame.state().score > 5);
  await page.keyboard.press("p");
  assert.equal(await text(page, ui("title")), "PAUSE");
  await page.click(ui("go"));
  await page.evaluate(() => (BlocksGame.state().score = 777));
  await page.click(ui("close"));
  assert.ok(await page.evaluate(() => Number(localStorage.getItem("blocksBest"))) >= 777);
  assert.match(await text(page, "#blocks-play .gta-play-best"), /77\d \$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Warnungen: gleich wie das Push-Skript (scripts/warnungen.py)", async () => {
  const data = weather({ storm: true, hail: true, gust: 95, snow: 1 });
  const { ctx, page, errors } = await openApp({ net: { weather: { storm: true, hail: true, gust: 95, snow: 1 } } });
  await page.route(/api\.open-meteo\.com\/v1\/forecast/, (r) => r.fulfill({ json: data }));
  await page.click("#btn-refresh");
  await page.waitForFunction(() => !document.querySelector("#warn-banner").hidden);
  const appLabels = await page.$$eval("#warn-list li b", (bs) => bs.map((b) => b.firstChild.textContent.trim()));
  assert.equal(await text(page, "#warn-badge"), String(appLabels.length));
  assert.match(await page.locator("#warn-banner").getAttribute("class"), /danger/);

  const py = spawnSync("python3", ["-I", "-c", `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
print(json.dumps([x["label"] for x in w.find_warnings(json.load(sys.stdin))]))`, path.join(ROOT, "scripts/warnungen.py")], { input: JSON.stringify(data), encoding: "utf8" });
  assert.equal(py.status, 0, py.stderr);
  const pyLabels = JSON.parse(py.stdout);
  assert.deepEqual([...appLabels].sort(), [...pyLabels].sort());
  assert.ok(appLabels.includes("Gewitter mit Hagel") && appLabels.includes("Schwere Sturmböen") && appLabels.includes("Starker Schneefall"), appLabels.join());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Ortssuche: Enter sucht bzw. wählt den ersten Treffer, Dialog bleibt bis dahin offen", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click("#btn-search");
  await page.fill("#search-input", "Zürich");
  await page.press("#search-input", "Enter");
  await page.waitForSelector("#search-results li");
  assert.equal(await page.evaluate(() => document.querySelector("#search-dialog").open), true);
  await page.press("#search-input", "Enter");
  await page.waitForFunction(() => document.querySelector("#place").textContent === "Zürich");
  assert.equal(await page.evaluate(() => document.querySelector("#search-dialog").open), false);
  // gewählter Ort wird gespeichert und das Folgen des Standorts beendet
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("followGps"))), false);
  await page.click("#btn-search");
  assert.match(await text(page, "#saved-list"), /Zürich/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Ortswahl während einer laufenden Ortung bleibt bestehen", async () => {
  const { ctx, page, errors } = await openApp();
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (ok) => (window.gpsReply = () => ok({ coords: { latitude: 46.2, longitude: 6.1 } }));
  });
  await page.click("#btn-locate");
  await page.click("#btn-search");
  await page.fill("#search-input", "Zürich");
  await page.locator("#search-results li:not(.empty) .grow").first().click();
  await page.waitForFunction(() => document.querySelector("#place").textContent === "Zürich");
  await page.evaluate(() => window.gpsReply());
  await page.waitForTimeout(400);
  assert.equal(await text(page, "#place"), "Zürich");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("followGps"))), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Layout: Kopf, Reiter, Wettergruppen und Warnungen passen auf kleine und grosse iPhones", async () => {
  // auch mit einer breiteren Schrift, wie sie andere Geräte haben
  for (const [viewport, spacing] of [[{ width: 320, height: 568 }, "0"], [{ width: 390, height: 844 }, "0"], [{ width: 390, height: 844 }, "0.05em"], [{ width: 844, height: 390 }, "0"]]) {
    const { ctx, page, errors } = await openApp({ viewport, net: { weather: { storm: true, hail: true, gust: 95 } } });
    if (spacing !== "0") {
      await page.addStyleTag({ content: `.topbar .tabbar button { letter-spacing: ${spacing} !important; }` });
      await page.evaluate(() => renderAll());
    }
    for (const tab of ["wetter", "warn"]) {
      await page.click(`.tabbar [data-tab=${tab}]`);
      const wide = await page.evaluate(() =>
        [...document.querySelectorAll(".topbar *, .wxg, .wxg summary > *, .warn-banner *, .warn-list *, .thresholds td")]
          .filter((n) => !n.closest("svg") && n.getClientRects().length)
          .filter((n) => n.getBoundingClientRect().right > innerWidth - 8 || n.getBoundingClientRect().left < 8)
          .map((n) => `${n.tagName}.${n.className}`));
      assert.deepEqual(wide, [], `${viewport.width} ${tab}`);
    }
    for (const name of ["Allschwil", "Binningen"]) {
      const fits = await page.evaluate((n) => {
        setPlaceName(n);
        const text = document.createRange();
        text.selectNodeContents(document.querySelector("#place"));
        return text.getBoundingClientRect().width <= document.querySelector("#place").clientWidth - 6;
      }, name);
      assert.ok(fits, `${name} abgeschnitten bei ${viewport.width}`);
    }
    assert.ok(await page.$eval(".tabbar", (n) => n.scrollWidth <= n.clientWidth + 1), "Reiter abgeschnitten");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("Ortswechsel: neuer Ort zeigt alle Werte, auch nach einem Ausfall und mehrmals hintereinander", async () => {
  const { ctx, page, ctl, errors } = await openApp();
  const go = async (name, lat) => {
    ctl.geocode = [{ name, country: "Test", latitude: lat, longitude: 8 }];
    await page.click("#btn-search");
    await page.fill("#search-input", name);
    await page.waitForSelector("#search-results li:not(.empty)");
    await page.locator("#search-results li .grow").first().press("Enter"); // auch ohne Maus wählbar
    await page.waitForFunction((n) => document.querySelector("#place").textContent === n, name);
  };
  const complete = async () => {
    await page.waitForFunction(() => /LIVE/.test(document.querySelector("#updated").textContent));
    assert.match(await text(page, "#temp"), /^-?\d+°$/);
    assert.equal(await text(page, "#condition"), "Bewölkt");
    assert.equal(await page.locator("#tiles .wxg").count(), 6);
    assert.equal(await page.locator("#daily li").count(), 7);
    assert.equal(await page.locator("#tiles .tiles > .panel").count(), 9);
    assert.ok((await page.locator("#gstats-list .gstat").count()) >= 9);
    assert.equal(await page.locator("#status").isVisible(), false);
  };
  await go("Bern", 46.9);
  await complete();
  ctl.failForecast = true;
  await go("Chur", 46.8);
  await page.waitForFunction(() => document.querySelector("#condition").textContent === "Keine Verbindung");
  assert.equal(await page.locator("#tiles .tiles > .panel").count(), 0); // keine Werte von Bern
  ctl.failForecast = false;
  await go("Genf", 46.2);
  await complete();
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Standort: kleine GPS-Schwankung behält den Ort, die Werte bleiben beim Aktualisieren stehen", async () => {
  const { ctx, page, ctl, errors } = await openApp();
  await page.evaluate(() => {
    window.__blank = false;
    new MutationObserver(() => {
      if (document.querySelector("#temp").textContent === "--°") window.__blank = true;
    }).observe(document.querySelector("#temp"), { childList: true, characterData: true, subtree: true });
  });
  await ctx.setGeolocation({ latitude: 47.552, longitude: 7.551 });
  await page.clock.setFixedTime(new Date(Date.now() + 3 * 60000)); // Daten sind älter als eine Minute
  const calls = ctl.forecastCalls;
  await page.click("#btn-refresh");
  await page.waitForTimeout(1500);
  assert.ok(ctl.forecastCalls > calls);
  assert.equal(await page.evaluate(() => window.__blank), false);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("place")).lat), 47.55);
  assert.equal(await page.locator("#daily li").count(), 7);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Offline mit Daten von gestern: «Heute» steht beim richtigen Tag", async () => {
  const { ctx, page, ctl, errors } = await openApp();
  assert.equal(await text(page, "#daily li .n"), "Heute");
  ctl.failForecast = true;
  await page.clock.setFixedTime(new Date(Date.now() + 86400e3));
  await page.reload();
  await page.waitForFunction(() => /OFFLINE/.test(document.querySelector("#updated").textContent));
  assert.notEqual(await page.locator("#daily .n").nth(0).textContent(), "Heute");
  assert.equal(await page.locator("#daily .n").nth(1).textContent(), "Heute");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Ortswechsel ohne Netz zeigt nicht die Daten des vorigen Orts", async () => {
  const { ctx, page, ctl } = await openApp({ net: { geocode: [{ name: "Oslo", country: "Norwegen", latitude: 59.91, longitude: 10.75 }] } });
  ctl.failForecast = true;
  await page.click("#btn-search");
  await page.fill("#search-input", "Oslo");
  await page.waitForSelector("#search-results li");
  await page.click("#search-results li");
  await page.waitForFunction(() => document.querySelector("#condition").textContent === "Keine Verbindung");
  assert.equal(await text(page, "#place"), "Oslo");
  assert.equal(await text(page, "#temp"), "--°");
  assert.equal(await page.locator("#daily li").count(), 0);
  assert.match(await text(page, "#updated"), /OFFLINE/);
  await ctx.close();
});

test("Start mit gespeichertem Standort: nur ein Wetterabruf, gespeicherter Tab bleibt", async () => {
  const storage = { place: { name: "Allschwil", region: "Aktueller Standort", lat: 47.55, lon: 7.55, gps: true }, tab: "psalm" };
  const { ctx, page, ctl, errors } = await openApp({ storage });
  await page.waitForTimeout(1500); // Standortbestimmung im Hintergrund abwarten
  assert.equal(ctl.forecastCalls, 1);
  assert.equal(await page.evaluate(() => document.body.dataset.tab), "psalm");
  assert.equal(await page.locator("#view-psalm").isVisible(), true);
  // Aktualisieren lädt neu, ebenfalls nur einmal
  await page.click("#btn-refresh");
  await page.waitForTimeout(1500);
  assert.equal(ctl.forecastCalls, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Antwort bleibt mitten im Inhalt hängen: Abbruch nach dem Zeitlimit", async () => {
  // Kopfzeilen und Anfang kommen an, der Rest nie (schlechter Empfang)
  const stuck = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.write('{"a":');
  });
  await new Promise((resolve) => stuck.listen(0, "127.0.0.1", resolve));
  const { ctx, page, errors } = await openApp();
  const load = page.evaluate((url) => fetchT(url, 500).then((r) => r.json()).then(() => "geladen", () => "abgebrochen"), `http://127.0.0.1:${stuck.address().port}/`);
  const result = await Promise.race([load, new Promise((resolve) => setTimeout(resolve, 8000, "hängt"))]);
  stuck.closeAllConnections();
  stuck.close();
  assert.equal(result, "abgebrochen");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Unbekannter gespeicherter Tab führt zur Wetterseite", async () => {
  const { ctx, page, errors } = await openApp({ storage: { tab: "gibtsnicht" } });
  assert.equal(await page.evaluate(() => document.body.dataset.tab), "wetter");
  assert.equal(await page.locator("#view-wetter").isVisible(), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Psalm: Blättern, Heute, Schriftgrösse und Vers des Tages", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click("#verse-card");
  assert.equal(await page.evaluate(() => document.body.dataset.tab), "psalm");
  assert.match(await text(page, "#psalm-date"), /^Heute · /);
  const today = await text(page, "#psalm-ref");
  const [n, total] = (await text(page, "#psalm-num")).split("/").map(Number);
  assert.equal(total, 171);
  assert.ok((await page.locator("#psalm-text p").count()) > 0);
  assert.equal(await page.locator("#psalm-today").isVisible(), false);
  await page.click("#psalm-next");
  assert.match(await text(page, "#psalm-date"), /^Morgen · /);
  assert.equal(Number((await text(page, "#psalm-num")).split("/")[0]), (n % 171) + 1);
  await page.click("#psalm-prev");
  await page.click("#psalm-prev");
  assert.match(await text(page, "#psalm-date"), /^Gestern · /);
  await page.click("#psalm-today");
  assert.equal(await text(page, "#psalm-ref"), today);
  const size = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--psalm-size").trim());
  await page.click("#font-up");
  assert.equal(await size(), "20px");
  for (let i = 0; i < 10; i++) await page.click("#font-up");
  assert.equal(await size(), "28px"); // Obergrenze
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("FCB: News, Kader, Live-Ticker mit Toren und Tabelle, Chat mit Dani", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click(".tabbar [data-tab=fcb]");
  assert.equal(await page.locator("#fcb-news-list li").count(), 2);
  await page.click("#fcb-seg [data-s=kader]");
  assert.match(await text(page, "#fcb-kader-list"), /Albian Ajeti/);
  await page.click("#fcb-seg [data-s=ticker]");
  await page.waitForFunction(() => document.querySelector("#sb-score").textContent === "2:1");
  assert.equal(await text(page, "#sb-home"), "FC Basel");
  assert.equal(await text(page, "#sb-away"), "Young Boys");
  assert.equal(await page.locator("#match-events li").count(), 4); // 3 Tore, 1 Platzverweis
  await page.waitForFunction(() => document.querySelectorAll("#sl-table tr").length === 10);
  assert.equal(await page.locator("#sl-table tr.fcb").count(), 1);
  await page.click("#fcb-seg [data-s=kurve]");
  assert.equal(await page.locator("#kurve-feed li").count(), 1);
  assert.equal(await page.locator("#rumor-feed li").count(), 1);
  await page.click("#fcb-seg [data-s=chat]");
  await page.waitForFunction(() => document.querySelectorAll("#chat-log p:not(.typing)").length >= 2); // Begrüssung
  const before = await page.locator("#chat-log p:not(.typing)").count();
  await page.fill("#chat-input", "Tabelle");
  await page.press("#chat-input", "Enter");
  await page.waitForFunction((n) => document.querySelectorAll("#chat-log p:not(.typing)").length >= n + 2, before);
  assert.match(await page.locator("#chat-log p:not(.typing)").last().innerText(), /Platz 1/);
  assert.equal(await page.inputValue("#chat-input"), "");
  // Chat bleibt nach dem Neuladen erhalten
  await page.reload();
  await page.waitForSelector("#chat-log p.me");
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Angesetztes Spiel am nächsten Samstag um 18:00 Schweizer Zeit, angezeigt auf iPhones in
// verschiedenen Zeitzonen. Erwartet: Ortszeit des Geräts, im Ausland mit Schweizer Zeit dahinter.
const FcbLive = require("../fcb-live.js");
function nextSaturdaySwiss() {
  const s = FcbLive.zurichParts(new Date());
  const wd = new Date(Date.UTC(s.y, s.mo, s.d)).getUTCDay();
  return FcbLive.zurichDate(s.y, s.mo, s.d + ((6 - wd + 7) % 7), 18, 0);
}
for (const tz of ["Europe/Zurich", "America/New_York", "Asia/Tokyo"]) {
  test(`FCB-Ticker: Anpfiff richtig auf einem iPhone mit Zeitzone ${tz}`, async (t) => {
    const kickoff = nextSaturdaySwiss();
    if (kickoff.getTime() < Date.now() + 3600e3) return t.skip("Samstagabend: Anpfiff schon vorbei oder zu nah");
    const local = kickoff.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit", timeZone: tz });
    const expected = tz === "Europe/Zurich" ? /, 18:00 Uhr · noch/ : new RegExp(`, ${local} Uhr \\(18:00 Uhr Schweizer Zeit\\)`);
    const net = { teletext: { 202: () => `FUSSBALL ${ttStamp()} Super League Basel - YB SA 18.00 Uhr GC - Thun SO 14.00 Uhr` } };
    const { ctx, page, errors } = await openApp({ timezoneId: tz, net });
    await page.click(".tabbar [data-tab=fcb]");
    await page.click("#fcb-seg [data-s=ticker]");
    await page.waitForFunction(() => /Uhr/.test(document.querySelector("#match-status").textContent));
    const status = await text(page, "#match-status");
    assert.match(status, expected, status);
    if (/Europe/.test(tz)) assert.doesNotMatch(status, /Schweizer Zeit/);
    // Dani nennt die Schweizer Zeit
    await page.click("#fcb-seg [data-s=chat]");
    await page.waitForFunction(() => document.querySelectorAll("#chat-log p:not(.typing)").length >= 2); // Begrüssung
    const n = await page.locator("#chat-log p:not(.typing)").count();
    await page.fill("#chat-input", "Nächstes Spiel?");
    await page.press("#chat-input", "Enter");
    await page.waitForFunction((k) => document.querySelectorAll("#chat-log p:not(.typing)").length >= k + 2, n);
    assert.match(await page.locator("#chat-log p:not(.typing)").nth(n + 1).innerText(), /am Samschtig, .*um 18:00/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("GTA-Look in allen Bereichen, der FCB-Inhalt bleibt rot-blau", async () => {
  const { ctx, page, errors } = await openApp();
  const look = () => page.evaluate(() => ({
    ortsname: getComputedStyle(document.querySelector("#place")).fontStyle,
    szene: getComputedStyle(document.querySelector("#bg-scene")).display,
    palmen: document.querySelectorAll("#bg-scene .bg-palms").length,
    sonne: document.querySelectorAll("#bg-scene .bg-sun").length,
  }));
  for (const tab of ["wetter", "radar", "psalm", "warn"]) {
    await page.click(`.tabbar [data-tab=${tab}]`);
    assert.deepEqual(await look(), { ortsname: "italic", szene: "block", palmen: 2, sonne: 1 }, tab);
  }
  // FCB: Rahmen (Kopf, Reiter) im GTA-Layout, Inhalt und Hintergrund wie bisher
  await page.click(".tabbar [data-tab=fcb]");
  assert.deepEqual(await look(), { ortsname: "italic", szene: "none", palmen: 2, sonne: 1 });
  const fcb = await page.evaluate(() => ({
    akzent: getComputedStyle(document.body).getPropertyValue("--accent").trim(),
    flaeche: getComputedStyle(document.body).getPropertyValue("--panel").trim(),
    panel: getComputedStyle(document.querySelector("#view-fcb .panel")).backgroundColor,
    rand: getComputedStyle(document.querySelector("#view-fcb .panel")).borderTopColor,
  }));
  assert.deepEqual(fcb, { akzent: "#ff3b4e", flaeche: "rgba(13, 20, 34, 0.66)", panel: "rgba(13, 20, 34, 0.66)", rand: "rgba(120, 200, 255, 0.14)" });
  // zurück: wieder GTA
  await page.click(".tabbar [data-tab=wetter]");
  assert.equal((await look()).szene, "block");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("GTA-Look: Neon-Symbole statt Emojis, Fahndungssterne, Ladebildschirm", async () => {
  const { ctx, page, errors } = await openApp({ net: { weather: { storm: true, hail: true, gust: 95 } } });
  // Ladebildschirm erscheint beim Start und verschwindet, sobald das Wetter steht
  assert.equal(await page.evaluate(() => window.__intro), true);
  await page.waitForFunction(() => !document.querySelector(".intro"), null, { timeout: 5000 });
  // Symbole aus dem Sprite statt Emojis
  assert.ok((await page.locator("body > svg symbol[id^='wi-']").count()) >= 20);
  assert.equal(await page.locator("#hero-icon svg.wi use").getAttribute("href"), "#wi-cloudy");
  assert.equal(await page.locator("#hourly svg.wi").count(), 24);
  assert.equal(await page.locator("#hourly .hour:not(.now) use").first().getAttribute("href"), "#wi-hail");
  assert.equal(await page.locator("#daily svg.wi").count(), 7);
  assert.equal(await page.locator("#nowcast-text svg.wi").count(), 1);
  assert.equal(await page.locator("#tiles .moonphase").count(), 1);
  // Die früheren Wetter-Emojis kommen in den Wetterbereichen nicht mehr vor
  const weatherText = await page.$$eval("#hero-icon, #hourly, #daily, #nowcast-text, #warn-banner, #warn-list, #tiles, .thresholds", (els) => els.map((e) => e.textContent).join(" "));
  assert.doesNotMatch(weatherText, /[☀🌤🌙⛅☁🌫🌦🌧🌨❄⛈🌡💨🥵🥶🧊✅☂🌑🌒🌓🌔🌕🌖🌗🌘]/u, "keine Wetter-Emojis mehr");
  // Fahndungssterne: Gewitter mit Hagel 5, Sturmböen 4, Banner zeigt die höchste Stufe
  const stars = await page.$$eval("#warn-list li", (lis) => lis.map((li) => [li.querySelector("b").firstChild.textContent, li.querySelector(".stars").dataset.n]));
  assert.deepEqual(Object.fromEntries(stars.filter(([l]) => /Hagel|Sturm/.test(l))), { "Gewitter mit Hagel": "5", "Schwere Sturmböen": "4" });
  assert.equal(await page.locator("#warn-banner .stars").getAttribute("data-n"), "5");
  // Überschriften ohne "//" (ausser im FCB-Bereich), Schrift im GTA-Look
  const tags = await page.$$eval(".view:not(#view-fcb) .tag", (t) => t.map((x) => x.textContent));
  assert.ok(tags.length >= 9 && tags.every((t) => !t.startsWith("//")), tags.join());
  assert.ok((await page.$$eval("#view-fcb .tag", (t) => t.map((x) => x.textContent))).every((t) => t.startsWith("//")));
  assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^"Avenir Next"/);
  await page.click(".tabbar [data-tab=fcb]");
  assert.doesNotMatch(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /Avenir Next/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("GTA-Layout: HUD-Kopf mit Reitern, Statistiken, Fahndung, Briefing", async () => {
  const { ctx, page, errors } = await openApp({ net: { weather: { storm: true, hail: true, gust: 95 } } });
  await page.waitForFunction(() => !document.querySelector(".intro"), null, { timeout: 5000 });
  // Reiter oben im Kopf, HUD mit Temperatur und Fahndungssternen
  assert.equal(await page.locator(".topbar .tabbar button").count(), 5);
  assert.equal(await text(page, "#hud-temp"), await text(page, "#temp"));
  assert.equal(await page.locator("#hud-stars").getAttribute("data-n"), "5");
  const top = await page.evaluate(() => document.querySelector(".tabbar").getBoundingClientRect().top);
  assert.ok(top < 150, `Reiterleiste oben (${top})`);
  // Startseite nach Wichtigkeit: jetzt, Warnung, Regen gleich, Verlauf, 7 Tage, Vers, GTA, Fussball, Details
  const ids = ["warn-banner", "tiles", "nowcast", "verlauf", "verse-card", "gta-card", "news-card"];
  const tops = await page.evaluate((list) => list.map((id) => document.getElementById(id).getBoundingClientRect().top), ids);
  assert.deepEqual([...tops].sort((x, y) => x - y), tops, "Reihenfolge der Startseite");
  // Statistiken mit Segmentbalken
  assert.equal(await page.locator("#gstats .gstat").count(), 10);
  assert.equal(await page.locator("#gstats .gstat").first().locator(".gbar i").count(), 10);
  assert.equal(await page.locator("#view-wetter .hero-stats").isVisible(), false);
  // Warnungen: grosse Fahndungsanzeige
  await page.click(".tabbar [data-tab=warn]");
  assert.equal(await page.locator("#wanted").isVisible(), true);
  assert.equal(await page.locator("#wanted-stars").getAttribute("data-n"), "5");
  assert.match(await text(page, "#wanted-sub"), /5 von 5/);
  // Psalm als Briefing: Menü über dem Text
  await page.click(".tabbar [data-tab=psalm]");
  const order = await page.evaluate(() => [document.querySelector("#psalm-prev").getBoundingClientRect().top, document.querySelector("#psalm-text").getBoundingClientRect().top]);
  assert.ok(order[0] < order[1], "Menü über dem Psalm");
  // Ortssuche als Schnellreise
  await page.click("#btn-search");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#search-dialog"), "::before").content), '"SCHNELLREISE"');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Wettergruppen unter dem Hauptwetter: aufklappen, Vorschau, Zustand gemerkt", async () => {
  const { ctx, page, errors } = await openApp();
  const groups = await page.$$eval(".wxg", (g) => g.map((x) => [x.dataset.k, x.open]));
  assert.deepEqual(groups, [["tage", false], ["stats", false], ["wind", false], ["feuchte", false], ["sonne", false], ["luft", false], ["verlauf", false]]);
  assert.match(await text(page, "#sum-tage"), /^-?\d+° bis -?\d+°$/);
  assert.match(await text(page, "#sum-verlauf"), /^-?\d+° bis -?\d+°/);
  // Verlauf aufgeklappt: Diagramm in voller Breite
  await page.click('.wxg[data-k="verlauf"] summary');
  await page.waitForFunction(() => document.querySelector("#chart svg").viewBox.baseVal.width === document.querySelector("#chart").clientWidth);
  assert.match(await text(page, "#sum-wind"), /km\/h · \d+ hPa/);
  assert.match(await text(page, "#sum-luft"), /^AQI \d+/);
  // direkt unter dem Hauptwetter (und der Warnung)
  const [hero, grp] = await page.evaluate(() => [document.querySelector(".hero").getBoundingClientRect().bottom, document.querySelector("#tiles").getBoundingClientRect().top]);
  assert.ok(grp > hero && grp - hero < 200, `Gruppen unter dem Hauptwetter (${grp - hero}px)`);
  // aufklappen zeigt die Kacheln, Zustand bleibt nach Neuladen
  await page.click('.wxg[data-k="wind"] summary');
  assert.equal(await page.locator("#grp-wind .panel").first().isVisible(), true);
  // das toggle-Ereignis kommt asynchron: warten, bis der Zustand gespeichert ist
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("wxOpen2") || "{}").wind) === true);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll("#daily li").length === 7);
  assert.equal(await page.evaluate(() => document.querySelector('.wxg[data-k="wind"]').open), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Beim Zurückkehren in die App wird alles neu geladen (Wetter, Luft, News, FCB, Teletext)", async () => {
  const { ctx, page, errors } = await openApp();
  const seen = [];
  page.on("request", (r) => seen.push(r.url()));
  const wait = (re) => page.waitForRequest(re, { timeout: 5000 });
  // erster Teletext-Abruf fertig (läuft er noch, wird beim Zurückkehren zu Recht nicht doppelt geladen)
  await page.waitForFunction(() => !live.busy && live.data);
  // App war eine Weile im Hintergrund: alle Daten älter als die Sperrzeit
  await page.evaluate(() => { state.fetchedAt = Date.now() - 10 * 60000; feedsAt = 0; });
  const reqs = [/api\.open-meteo\.com\/v1\/forecast/, /air-quality-api/, /news\.json/, /gta6\.json/, /fcb\.json/, /api\.teletext\.ch/].map(wait);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await Promise.all(reqs);
  // Gleich nochmals: nichts doppelt laden
  const before = seen.length;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(300);
  assert.equal(seen.slice(before).filter((u) => /open-meteo\.com\/v1\/forecast|news\.json/.test(u)).length, 0);
  // Wieder Netz nach Funkloch: sofort neu laden, auch wenn die Daten frisch sind
  const again = [/api\.open-meteo\.com\/v1\/forecast/, /fcb\.json/].map(wait);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await Promise.all(again);
  // Luftqualität kurz weg: letzte Werte bleiben stehen
  await page.route(/air-quality-api/, (r) => r.abort());
  await page.click("#btn-refresh");
  await page.waitForFunction(() => !document.querySelector("#btn-refresh").classList.contains("spin"));
  assert.match(await page.locator("#sum-luft").textContent(), /^AQI \d+/);
  assert.deepEqual(errors.filter((e) => !/air-quality|Failed to load resource/.test(e)), []);
  await ctx.close();
});

test("Kein Ladebildschirm, wenn die App im FCB-Bereich startet", async () => {
  const { ctx, page, errors } = await openApp({ storage: { tab: "fcb" } });
  assert.equal(await page.evaluate(() => window.__intro || false), false);
  assert.equal(await page.evaluate(() => document.body.dataset.tab), "fcb");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Radar-Tab: ohne Kartendienst eine verständliche Meldung statt eines Fehlers", async () => {
  const { ctx, page, errors } = await openApp();
  await page.click(".tabbar [data-tab=radar]");
  await page.waitForFunction(() => /nicht geladen/.test(document.querySelector("#radar-msg").textContent));
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Layout: auf keinem Gerät darf sich die Seite seitlich verschieben lassen
const SCREENS = [
  ["iPhone SE (1. Gen.)", { device: devices["iPhone SE"] }],
  ["iPhone 13", { device: devices["iPhone 13"] }],
  ["iPhone 15 Pro Max", { device: devices["iPhone 15 Pro Max"] || devices["iPhone 14 Pro Max"] }],
  ["iPad", { device: devices["iPad (gen 7)"] }],
  ["Desktop", { device: {}, viewport: { width: 1366, height: 900 } }],
];
for (const [name, opts] of SCREENS) {
  test(`Layout ${name}: kein seitliches Scrollen in allen Bereichen`, async () => {
    const { ctx, page, errors } = await openApp(opts);
    for (const tab of ["wetter", "radar", "psalm", "fcb", "warn"]) {
      await page.click(`.tabbar [data-tab=${tab}]`);
      const sections = tab === "fcb" ? ["news", "kader", "ticker", "kurve", "chat"] : [null];
      for (const s of sections) {
        if (s) await page.click(`#fcb-seg [data-s=${s}]`);
        await page.waitForTimeout(150);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        // nichts ragt aus Warnbanner, Radar-Steuerleiste oder HUD-Zeile heraus
        const cut = await page.evaluate(() => [...document.querySelectorAll(".warn-banner, .radar-ctl, .hud-row")]
          .filter((box) => box.offsetParent)
          .flatMap((box) => [...box.children].filter((c) => c.getBoundingClientRect().right > box.getBoundingClientRect().right + 1).map((c) => `${box.className}>${c.className || c.tagName}`)));
        assert.deepEqual(cut, [], `${tab}: abgeschnitten`);
        assert.ok(over <= 1, `${tab}${s ? `/${s}` : ""}: ${over}px zu breit`);
      }
    }
    assert.equal(await page.locator(".tabbar").isVisible(), true);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("Offline: die App startet aus dem Zwischenspeicher des Service Workers", async () => {
  const { ctx, page } = await openApp({ serviceWorkers: "allow", wait: false });
  await page.evaluate(() => navigator.serviceWorker.ready);
  // warten, bis der Service Worker die Seite steuert und die Dateien gespeichert hat
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length >= 10);
  await ctx.setOffline(true);
  await page.reload();
  await page.click(".tabbar [data-tab=psalm]");
  await page.waitForFunction(() => document.querySelectorAll("#psalm-text p").length > 0);
  assert.equal(await page.locator(".tabbar").isVisible(), true);
  await ctx.close();
});

test("Schlechter Empfang: die App startet sofort vom Gerät; neue Version lädt nicht mitten im Spiel", async () => {
  const slow = await startServer();
  const ctx = await browser.newContext({ ...devices["iPhone 13"], locale: "de-CH", timezoneId: "Europe/Zurich" });
  const page = await ctx.newPage();
  await mockNetwork(page);
  await page.goto(slow.url);
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready) && navigator.serviceWorker.controller !== null);
  slow.server.lost = true;
  const t = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof WeatherFx !== "undefined" && document.querySelector("#paris"));
  assert.ok(Date.now() - t < 4000, `Start nach ${Date.now() - t} ms`);
  slow.server.lost = false;
  // Neue Version: erst nach dem Spiel neu laden
  await page.waitForFunction(() => !document.querySelector(".intro"));
  await page.evaluate(() => {
    window.__same = true;
    GtaGame.open();
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
  });
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.__same), true);
  await page.evaluate(() => document.querySelector("dialog[open]").close());
  await page.waitForFunction(() => !window.__same);
  await ctx.close();
  slow.server.closeAllConnections();
  slow.server.close();
});

test("Paris-Special: Notruf, Tipp, Wetter, Kapitel und Ortswahl; danach verschwunden", async () => {
  const paris = {
    updated: "2026-12-31T08:23:00+00:00",
    items: [
      { title: "RATP: Metrolinie 1 nach Verkehrsunterbrechungen wieder in Betrieb", url: "https://example.org/a", category: "verkehr", label: "Verkehr", source: "Testblatt (Französisch)", published: "2026-12-31T07:00:00+00:00" },
      { title: "Zu alt", url: "https://example.org/b", category: "verkehr", label: "Verkehr", source: "Testblatt", published: "2026-12-25T07:00:00+00:00" },
      { title: "Kein Link", url: "javascript:alert(1)", category: "verkehr", label: "Verkehr", source: "Testblatt", published: "2026-12-31T07:00:00+00:00" },
    ],
    psg: [
      { title: "PSG startet nach der Winterpause in Lens", url: "https://example.org/p", category: "psg", label: "", source: "Testblatt", published: "2026-12-31T06:00:00+00:00" },
      { title: "PSG: zu alt", url: "https://example.org/q", category: "psg", label: "", source: "Testblatt", published: "2026-12-20T06:00:00+00:00" },
    ],
  };
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    const { ctx, page, errors } = await openApp({ viewport, net: { paris }, clock: new Date("2026-12-31T10:00:00+01:00") });
    await page.waitForFunction(() => !document.querySelector(".intro"));
    await page.waitForSelector("#paris-wx", { state: "visible" });
    assert.match(await text(page, "#paris-wx"), /^Heute in Paris: -?\d+° bis -?\d+° · \S+/);
    assert.match(await text(page, "#paris-tip"), /17 Uhr/);
    assert.equal(await page.getAttribute(".paris-sos a", "href"), "tel:112");
    // Am 31. Dezember: Geburtstag ganz oben, Countdown direkt darunter, Paris danach
    assert.equal(await page.locator("#geburtstag").isVisible(), true);
    assert.match(await text(page, "#geburtstag-title"), /Alles Gute zum Geburtstag, Emil!/);
    assert.doesNotMatch(await page.locator("#geburtstag").innerText(), /\d+\s*Jahr/);
    assert.ok(await page.evaluate(() => document.querySelector(".paris-top").offsetWidth <= document.querySelector("#paris").offsetWidth));
    assert.ok(await page.evaluate(() => {
      const b = document.querySelector("#geburtstag").getBoundingClientRect();
      const s = document.querySelector("#silvester").getBoundingClientRect();
      const p = document.querySelector("#paris").getBoundingClientRect();
      return b.bottom <= s.top + 1 && s.bottom <= p.top + 1;
    }));
    for (const name of ["PSG-Special", "Notfall", "Sicherheit", "Unterwegs", "Zu zweit", "Silvester", "Wissenswertes"]) {
      await page.click(`.paris-ch summary:has-text("${name}")`);
      await page.waitForFunction((n) => {
        const open = [...document.querySelectorAll(".paris-ch[open]")];
        return open.length === 1 && open[0].textContent.includes(n);
      }, name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
        && [...document.querySelectorAll(".paris-ch[open] .paris-body *:not(svg *)")].every((n) => n.getBoundingClientRect().right <= innerWidth - 16)), `${name} ragt hinaus bei ${viewport.width}`);
    }
    // PSG-Special: nächstes Spiel, Zahlen und nur frische Meldungen
    await page.click('.paris-ch summary:has-text("PSG-Special")');
    assert.equal(await text(page, ".psg-next"), "Nächstes Spiel in 3 Tagen");
    assert.equal(await page.locator(".psg-stats p").count(), 3);
    assert.equal(await page.locator(".psg-news a").count(), 1);
    assert.equal(await page.locator(".psg-news").isVisible(), true);
    // Nur frische Meldungen mit echtem Link, dazu der Zeitpunkt der letzten Suche
    assert.equal(await page.locator("#paris-news-list a").count(), 1);
    assert.match(await text(page, "#paris-news-list small"), /Testblatt \(Französisch\) · vor \d/);
    assert.equal(await text(page, "#paris-news-age"), "Zuletzt gesucht: 31. Dezember, 09:23 Uhr");
    await page.click("#paris-go");
    await page.waitForFunction(() => document.querySelector("#place").textContent === "Paris");
    assert.equal(await page.evaluate(() => localStorage.getItem("followGps")), "false");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // Ohne Netz: alles ausser dem Wetter ist da
  const off = await openApp({ clock: new Date("2026-12-28T10:00:00+01:00"), wait: false });
  off.ctl.failForecast = true;
  await off.page.reload();
  await off.page.waitForSelector("#paris", { state: "visible" });
  assert.equal(await off.page.locator(".paris-calls a").count(), 8);
  assert.equal(await off.page.locator("#paris-news").isVisible(), false);
  await off.ctx.close();
  for (const day of ["2026-12-26T23:00:00+01:00", "2027-01-02T00:01:00+01:00"]) {
    const { ctx, page, errors } = await openApp({ clock: new Date(day) });
    assert.equal(await page.locator("#paris").isVisible(), false, day);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("Spiele: Seite dahinter ruht und kommt zurück, zweiter Finger verreisst das Wischen nicht", async () => {
  const { ctx, page, errors } = await openApp();
  await page.waitForSelector("#gta-card", { state: "visible" });
  await page.waitForFunction(() => !document.querySelector(".intro"));
  const seen = () => page.evaluate(() => getComputedStyle(document.querySelector("#temp")).visibility);
  for (const [play, dialog, close] of [["#gta-play", "#game-dialog", "#game-close"], ["#chess-play", "#chess-dialog", ""], ["#blocks-play", "#blocks-dialog", "#blocks-dialog [data-ui=close]"]]) {
    await page.click(play);
    await page.waitForSelector(`${dialog}[open]`);
    assert.equal(await seen(), "hidden", dialog);
    if (close) await page.click(close);
    else await page.keyboard.press("Escape");
    await page.waitForFunction((d) => !document.querySelector(d).open, dialog);
    assert.equal(await seen(), "visible", dialog);
    // Tastatur und Screenreader landen wieder auf der Kachel
    assert.equal(await page.evaluate(() => `#${document.activeElement.id}`), play);
  }
  await page.click("#blocks-play");
  await page.click("#blocks-dialog [data-ui=go]");
  const x = await page.evaluate(async () => {
    const stage = document.querySelector("#blocks-dialog .game-stage");
    const r = stage.getBoundingClientRect();
    const send = (type, id, dx) => stage.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: r.left + 100 + dx, clientY: r.top + 200, bubbles: true }));
    stage.setPointerCapture = () => {}; // künstliche Finger lassen sich nicht festhalten
    const wait = () => new Promise((ok) => setTimeout(ok, 120));
    Object.assign(BlocksGame.state(), { wait: 0, p: { k: 2, rot: 0, x: 4, y: 3 } }); // Startpause überspringen
    const at = () => BlocksGame.state().p.x;
    const from = at();
    send("pointerdown", 11, 0);
    send("pointerdown", 12, 150); // Handballen
    send("pointermove", 12, 60);
    send("pointerup", 12, 60);
    send("pointermove", 11, 46);
    await wait();
    const moved = at() - from;
    send("pointerup", 11, 46);
    return moved;
  });
  assert.equal(x, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("News, GTA und FCB übernehmen keine javascript:-Links", async () => {
  const bad = "javascript:alert(1)";
  const { ctx, page, errors } = await openApp({
    net: {
      news: { title: "Hack", url: bad, topic: "WM", source: "X", published: new Date().toISOString() },
      gta: {
        focus: "tipps",
        top: { title: "Unsicher", url: bad, category: "tipps", label: "Tipps", source: "X", published: new Date().toISOString() },
        more: [{ title: "Auch unsicher", url: bad, category: "tipps", label: "Tipps", source: "X" }],
        cats: { tipps: [{ title: "Unsicher", url: bad, category: "tipps", label: "Tipps", source: "X" }] },
      },
      fcb: {
        news: [{ title: "FCB", url: bad, source: "X" }],
        squad: { url: bad, groups: [] },
        ticker: [{ title: "Spiel", url: bad, source: "X" }],
        kurve: [{ title: "Kurve", url: bad, source: "X" }],
        rumors: [{ title: "Gerücht", url: bad, source: "X" }],
      },
    },
  });
  await page.waitForSelector("#news-card", { state: "visible" });
  await page.waitForSelector("#gta-card", { state: "visible" });
  assert.equal(await page.locator("#news-card").getAttribute("href"), null);
  assert.equal(await page.locator("#gta-link").getAttribute("href"), null);
  assert.equal(await page.locator("#gta-more a").first().getAttribute("href"), null);
  await page.click(".tabbar [data-tab=fcb]");
  assert.equal(await page.locator("#fcb-news-list a").first().getAttribute("href"), null);
  await page.click("#fcb-seg [data-s=kader]");
  assert.equal(await page.locator("#fcb-kader-src").getAttribute("href"), null);
  await page.click("#fcb-seg [data-s=ticker]");
  assert.equal(await page.locator("#ticker-list a").first().getAttribute("href"), null);
  await page.click("#fcb-seg [data-s=kurve]");
  assert.equal(await page.locator("#kurve-feed a").first().getAttribute("href"), null);
  assert.equal(await page.locator("#rumor-feed a").first().getAttribute("href"), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Polarnacht und Mitternachtssonne zeigen keine Uhrzeit 00:00", async () => {
  for (const [polar, label] of [["night", "Polarnacht"], ["day", "Mitternachtssonne"]]) {
    const { ctx, page, errors } = await openApp({ net: { weather: { polar } } });
    assert.match(await text(page, "#sum-sonne"), new RegExp(label));
    await page.click('.wxg[data-k="sonne"] summary');
    assert.match(await page.locator("#grp-sonne").innerText(), new RegExp(label));
    assert.doesNotMatch(await page.locator("#grp-sonne").innerText(), /00:00/);
    await page.click('.wxg[data-k="tage"] summary');
    await page.locator("#daily .day-row").first().click();
    assert.match(await page.locator("#daily .day-detail").first().innerText(), new RegExp(label));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("GTA-Titel ohne Rubrik-Kürzel, Versionszeile ohne doppelte Nummer", async () => {
  const { ctx, page, errors } = await openApp({
    net: {
      gta: {
        focus: "tipps",
        top: { title: "[Guide] GTA 6: Meditation freischalten", url: "https://example.org/gta", category: "tipps", label: "Tipps", source: "Blatt", published: new Date().toISOString() },
        more: [{ title: "[Guide] Weiterer Tipp", url: "https://example.org/gta2", category: "tipps", label: "Tipps", source: "Blatt" }],
        cats: {},
      },
    },
  });
  await page.waitForSelector("#gta-card", { state: "visible" });
  assert.equal(await text(page, "#gta-title"), "GTA 6: Meditation freischalten");
  assert.equal(await text(page, "#gta-more .gta-more-title"), "Weiterer Tipp");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Paris-Wetter folgt dem Kalendertag in Paris, nicht der Geräte-Zeitzone", async () => {
  const { ctx, page, errors } = await openApp({
    timezoneId: "Pacific/Auckland",
    clock: new Date("2026-12-30T12:30:00+01:00"), // in Auckland schon 31. Dezember
    net: { weather: { varyDays: true } },
  });
  await page.waitForSelector("#paris-wx", { state: "visible" });
  const shown = await text(page, "#paris-wx");
  const expect = await page.evaluate(() => {
    const wx = JSON.parse(localStorage.getItem("parisWx"));
    const paris = new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" });
    const device = new Date().toLocaleDateString("sv");
    const i = wx.daily.time.indexOf(paris);
    return { paris, device, line: `${Math.round(wx.daily.temperature_2m_min[i])}° bis ${Math.round(wx.daily.temperature_2m_max[i])}°` };
  });
  assert.notEqual(expect.paris, expect.device);
  assert.match(shown, new RegExp(`^Heute in Paris: ${expect.line}`));
  assert.equal(await page.locator("#search-input").getAttribute("aria-label"), "Stadt oder Ort suchen");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Geburtstag und Countdown: nur am 31. Dezember, Countdown bis Mitternacht, danach Neujahrsgruss", async () => {
  let { ctx, page, errors } = await openApp({ clock: new Date("2026-12-30T18:00:00+01:00") });
  assert.equal(await page.locator("#geburtstag").isVisible(), false);
  assert.equal(await page.locator("#silvester").isVisible(), true);
  await ctx.close();

  ({ ctx, page, errors } = await openApp({
    timezoneId: "Asia/Tokyo",
    clock: new Date("2026-12-31T16:30:00Z"), // Tokio schon 1. Januar, Schweiz noch 31. Dezember 17:30
  }));
  await page.waitForSelector("#geburtstag", { state: "visible" });
  assert.match(await text(page, "#geburtstag-title"), /^Alles Gute zum Geburtstag, Emil!$/);
  assert.match(await text(page, "#geburtstag"), /Freude, Gesundheit/);
  assert.equal(await text(page, "#silvester-title"), "Countdown 2027");
  assert.ok(await page.evaluate(() => document.querySelector("#geburtstag").getBoundingClientRect().bottom <= document.querySelector("#silvester").getBoundingClientRect().top + 1));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  assert.deepEqual(errors, []);
  await ctx.close();

  ({ ctx, page, errors } = await openApp({ clock: new Date("2026-12-31T23:59:50+01:00") }));
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:00+01:00"));
  await page.waitForFunction(() => document.querySelector("#geburtstag").hidden);
  await page.waitForFunction(() => document.querySelector("#silvester-title").textContent === "Frohes neues Jahr 2027!");
  assert.equal(await text(page, "#silvester-title"), "Frohes neues Jahr 2027!");
  assert.deepEqual(errors, []);
  await ctx.close();

  ({ ctx, page, errors } = await openApp({
    device: { ...devices["iPhone SE"], reducedMotion: "reduce" },
    clock: new Date("2026-12-31T10:00:00+01:00"),
  }));
  await page.waitForSelector("#geburtstag", { state: "visible" });
  assert.equal(await page.locator("#geburtstag").evaluate((n) => n.classList.contains("calm")), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});
