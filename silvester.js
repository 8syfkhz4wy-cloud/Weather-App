"use strict";

// Silvester-Special: jedes Jahr vom 30. Dezember bis und mit 1. Januar ganz oben im Wetter-Bereich.
// Bis Mitternacht läuft ein Countdown (mit dem Wetter um Mitternacht), am 1. Januar steht dort der
// Neujahrsgruss. Um Punkt Mitternacht – oder beim ersten Öffnen am 1. Januar – startet einmal pro
// Jahr ein grosses Feuerwerk über der ganzen App. Per Knopf lässt es sich jederzeit zünden.
// In der Karte steigen laufend Raketen über einer Skyline, am 31. Dezember und 1. Januar dazu dezent
// hinter der ganzen App. Die letzten zehn Sekunden zählt eine grosse Zahl herunter.
const Silvester = (() => {
  const COLORS = ["#ff3d8b", "#3ddcff", "#ffd34d", "#b14dff", "#7dff8a", "#ff8a3d", "#ffffff"];

  const TZ = "Europe/Zurich";
  const zurichFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
  });

  function zurichParts(date) {
    const p = Object.fromEntries(zurichFmt.formatToParts(date).map((x) => [x.type, +x.value]));
    return { y: p.year, mo: p.month - 1, d: p.day, h: p.hour % 24, mi: p.minute };
  }

  // Schweizer Mitternacht, auch über die Zeitumstellung hinweg
  function zurichDate(y, mo, d, h, mi) {
    const wall = Date.UTC(y, mo, d, h, mi);
    const offset = (t) => {
      const p = zurichParts(new Date(t));
      return Date.UTC(p.y, p.mo, p.d, p.h, p.mi) - t;
    };
    let t = wall - offset(wall);
    t = wall - offset(t);
    return new Date(t);
  }

  // Phase: "count" (30./31. Dezember), "new" (1. Januar) oder "" – year ist das neue Jahr.
  // Massgeblich ist der Schweizer Kalendertag, nicht die Zeitzone des Handys.
  function phaseOf(now = new Date()) {
    const z = zurichParts(now);
    if (z.mo === 11 && z.d >= 30) return { phase: "count", year: z.y + 1 };
    if (z.mo === 0 && z.d === 1) return { phase: "new", year: z.y };
    return { phase: "", year: 0 };
  }

  // Zeit bis 00:00 Schweizer Zeit am 1. Januar; angebrochene Sekunden zählen noch
  function remaining(now, year) {
    const total = Math.max(0, Math.ceil((zurichDate(year, 0, 1, 0, 0) - now) / 1000));
    return { total, h: Math.floor(total / 3600), m: Math.floor(total / 60) % 60, s: total % 60 };
  }

  function subline(total) {
    if (total <= 10) return "Alle zusammen: runterzählen!";
    if (total <= 600) return "Gläser bereit, Timo – gleich knallt's!";
    if (total <= 6 * 3600) return "Letzte Mission des Jahres: Feiern!";
    if (total <= 24 * 3600) return "Heute Nacht wird gefeiert, Timo!";
    return "Schon was vor morgen Nacht, Timo?";
  }

  const $ = (sel) => document.querySelector(sel);
  const pad = (n) => String(n).padStart(2, "0");
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Das grosse Feuerwerk kommt nur einmal pro Jahr von selbst
  const KEY = "silvesterShow";
  let shown = 0;
  function wasShown(year) {
    try {
      return shown === year || localStorage.getItem(KEY) === String(year);
    } catch {
      return shown === year;
    }
  }
  function markShown(year) {
    shown = year;
    try {
      localStorage.setItem(KEY, String(year));
    } catch {
      /* privat / gesperrt: dann nur für diesen Besuch */
    }
  }

  // ---------- Feuerwerk über der ganzen App ----------

  let show = null;

  function endShow() {
    if (!show) return;
    cancelAnimationFrame(show.raf);
    show.node.remove();
    show = null;
  }

  // seconds: so lange steigen neue Raketen; year: Neujahrsgruss in der Mitte (optional).
  // Die Ebene lässt Berührungen durch, die App bleibt also bedienbar.
  function fire(seconds, year = 0) {
    if (calm()) return;
    if (show) {
      // Läuft schon: nur nachladen
      show.until = Math.max(show.until, show.t + seconds);
      return;
    }
    const node = document.createElement("div");
    node.className = year ? "fireworks big" : "fireworks";
    node.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    node.append(canvas);
    if (year) {
      const p = document.createElement("p");
      p.className = "fireworks-text";
      const b = document.createElement("b");
      b.textContent = year;
      p.append("Frohes neues Jahr", b);
      node.append(p);
    }
    document.body.append(node);
    const stage = makeStage(canvas, innerWidth, innerHeight, { size: Math.min(210, innerWidth * 0.36), high: [0.1, 0.48], max: 1300 });
    show = { node, stage, year, t: 0, until: seconds, next: 0, last: performance.now(), raf: 0 };
    show.raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    const sh = show;
    if (!sh) return;
    const dt = Math.min(0.05, Math.max(0, (now - sh.last) / 1000)); // nach einer Pause nicht springen
    sh.last = now;
    sh.t += dt;
    const st = sh.stage;
    if (sh.t < sh.until && sh.t >= sh.next) {
      launch(st);
      // Finale zum Neujahrsgruss: in den letzten Sekunden steigt alles auf einmal
      const finale = sh.year && sh.until - sh.t < 2.4;
      sh.next = sh.t + (finale ? 0.07 : 0.16) + Math.random() * (finale ? 0.06 : 0.24);
    }
    advance(st, dt);
    paint(st);
    if (sh.t >= sh.until && !st.rockets.length && !st.sparks.length) endShow();
    else sh.raf = requestAnimationFrame(frame);
  }

  // ---------- Bühne: Raketen und Funken auf einer Leinwand (Show, Karte und Himmel teilen sie sich) ----------

  const GOLD = "#ffc24d";
  const KINDS = ["ball", "ball", "double", "ring", "willow", "palm", "heart", "crackle"];
  const any = (list) => list[Math.floor(Math.random() * list.length)];

  // size: Halbmesser einer Explosion, high: [oben, unten] als Anteil der Höhe, max: höchstens so viele Funken
  function makeStage(canvas, w, h, { size, high, max, dpr = 2 }) {
    const scale = Math.min(devicePixelRatio || 1, dpr);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return { ctx, w, h, size, high, max, rockets: [], sparks: [], flashes: [], wait: 0.3 };
  }

  function launch(st, kind = any(KINDS)) {
    const y = st.h * (st.high[0] + Math.random() * (st.high[1] - st.high[0]));
    const way = st.h + 10 - y;
    st.rockets.push({ x: st.w * (0.1 + Math.random() * 0.8), y: st.h + 10, top: y, vx: (Math.random() - 0.5) * st.w * 0.08, vy: -way / 0.95, way, kind, col: any(COLORS) });
  }

  // DRAG bremst die Funken: eine Geschwindigkeit v trägt sie etwa v / DRAG weit
  const DRAG = 2.1;
  function burst(st, r) {
    const R = st.size * (0.75 + Math.random() * 0.5);
    const room = st.max - st.sparks.length;
    if (room < 12) return;
    const few = Math.min(1, room / 90) * (st.size < 60 ? 0.6 : 1);
    const add = (vx, vy, o = {}) => st.sparks.push({ x: r.x, y: r.y, vx: vx * R * DRAG, vy: vy * R * DRAG, life: 1, fade: 0.55 + Math.random() * 0.25, col: r.col, tail: 0.07, fall: R * 0.5, wide: 1, ...o });
    const ball = (n, k, o) => {
      for (let i = 0; i < n * few; i++) {
        // Punkte auf einer Kugel, flach gesehen: in der Mitte dichter, am Rand scharf
        const z = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const q = Math.sqrt(1 - z * z) * k * (0.94 + Math.random() * 0.1);
        add(Math.cos(a) * q, Math.sin(a) * q, o);
      }
    };
    const other = any(COLORS.filter((c) => c !== r.col));
    st.flashes.push({ x: r.x, y: r.y, r: R * 1.5, col: r.kind === "willow" ? GOLD : r.col, life: 1 });
    if (r.kind === "ring") {
      const tilt = Math.random() * Math.PI;
      for (let i = 0; i < 44 * few; i++) {
        const a = (i / (44 * few)) * Math.PI * 2;
        const [x, y] = [Math.cos(a), Math.sin(a) * 0.42];
        add(x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt));
      }
      ball(26, 0.4, { col: other });
    } else if (r.kind === "willow") ball(70, 1, { col: GOLD, fade: 0.32 + Math.random() * 0.08, tail: 0.2, fall: R * 0.85 });
    else if (r.kind === "palm") {
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI / 2 + ((i - 5) / 5) * 1.75;
        for (let k = 0; k < 4; k++) add(Math.cos(a) * (1 - k * 0.09), Math.sin(a) * (1 - k * 0.09) - 0.15, { col: k ? GOLD : "#ffffff", tail: 0.16, wide: 1.5, fade: 0.45, fall: R * 0.95 });
      }
    } else if (r.kind === "heart") {
      for (let i = 0; i < 52 * few; i++) {
        const a = (i / (52 * few)) * Math.PI * 2;
        add((16 * Math.sin(a) ** 3) / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17, { col: i % 5 ? "#ff3d8b" : "#ffffff", fade: 0.5, fall: R * 0.25 });
      }
    } else if (r.kind === "double") {
      ball(62, 1);
      ball(30, 0.5, { col: other });
    } else if (r.kind === "crackle") ball(74, 0.95, { crackle: true, fade: 0.45 + Math.random() * 0.1 });
    else ball(84, 1);
  }

  function advance(st, dt) {
    st.rockets = st.rockets.filter((r) => {
      r.x += r.vx * dt;
      r.y += r.vy * dt * (0.45 + 0.9 * Math.max(0, (r.y - r.top) / r.way)); // steigt schnell, wird oben langsamer
      if (r.y - r.top < 3) {
        burst(st, r);
        return false;
      }
      if (st.sparks.length < st.max && Math.random() < dt * 40) st.sparks.push({ x: r.x, y: r.y + 6, vx: (Math.random() - 0.5) * 16, vy: 30, life: 0.5, fade: 1.3, col: GOLD, tail: 0.04, fall: 30, wide: 0.7 });
      return true;
    });
    const drag = Math.exp(-DRAG * dt);
    st.sparks = st.sparks.filter((p) => {
      p.vx *= drag;
      p.vy = p.vy * drag + p.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return (p.life -= p.fade * dt) > 0;
    });
    st.flashes = st.flashes.filter((f) => (f.life -= dt * 2.6) > 0);
  }

  function paint(st) {
    const { ctx } = st;
    ctx.clearRect(0, 0, st.w, st.h);
    if (st.behind) st.behind(ctx);
    ctx.globalCompositeOperation = "lighter";
    for (const f of st.flashes) {
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, `${f.col}cc`);
      g.addColorStop(0.3, `${f.col}44`);
      g.addColorStop(1, `${f.col}00`);
      ctx.globalAlpha = f.life * 0.8;
      ctx.fillStyle = g;
      ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    const base = st.size < 60 ? 1.5 : 2.4;
    ctx.lineCap = "round";
    for (const r of st.rockets) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#ffe9b0";
      ctx.lineWidth = base;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.vx * 0.05, r.y + st.size * 0.16);
      ctx.stroke();
    }
    for (const p of st.sparks) {
      // Knistern: am Ende blitzen die Funken einzeln weiss auf
      const spark = p.crackle && p.life < 0.5;
      if (spark && Math.random() < 0.55) continue;
      const a = Math.min(1, p.life * 1.7);
      const x = p.x - p.vx * p.tail;
      const y = p.y - p.vy * p.tail;
      ctx.strokeStyle = spark ? "#ffffff" : p.col;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(x, y);
      // breiter Schein, darüber der helle Kern
      ctx.globalAlpha = a * 0.22;
      ctx.lineWidth = base * 2.8 * p.wide;
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = base * 0.75 * p.wide;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  // ---------- Dauerfeuerwerk: in der Karte und an Silvester/Neujahr dezent hinter der ganzen App ----------

  // Hinter der App nur am 31. Dezember und 1. Januar
  const skyOn = (now) => {
    const z = zurichParts(now);
    return (z.mo === 11 && z.d === 31) || (z.mo === 0 && z.d === 1);
  };

  // Pause zwischen zwei Raketen in Sekunden: rund um Mitternacht viel dichter
  function gapOf(now) {
    const z = zurichParts(now);
    const minutes = (z.mo ? 1440 : 0) - (z.h * 60 + z.mi); // bis (+) oder seit (−) Mitternacht, Schweizer Zeit
    if (skyOn(now) && minutes <= 10 && minutes >= -30) return 0.45;
    return skyOn(now) && minutes <= 360 && minutes >= -120 ? 1 : 1.7;
  }

  // Skyline am unteren Rand der Karte, einmal gezeichnet
  function skyline(w, h) {
    const cv = document.createElement("canvas");
    const k = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * k;
    cv.height = h * k;
    const g = cv.getContext("2d");
    g.scale(k, k);
    let seed = 31;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [tall, col, light] of [[0.44, "#35125c", 0.25], [0.3, "#150829", 0.6]]) for (let x = -6; x < w; ) {
      const bw = 16 + r() * 26;
      const y = h - h * tall * (0.45 + r() * 0.55);
      g.fillStyle = col;
      g.fillRect(x, y, bw, h - y);
      for (let wy = y + 5; wy < h; wy += 8) for (let wx = x + 4; wx < x + bw - 4; wx += 6) if (r() > 0.68) {
        g.fillStyle = `rgba(255,214,120,${light * (0.4 + r() * 0.6)})`;
        g.fillRect(wx, wy, 2, 3);
      }
      x += bw + 1.5;
    }
    return cv;
  }

  let card = null;
  let sky = null;
  let raf = 0;
  let last = 0;

  function fitCard() {
    const box = $("#silvester");
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || (card && card.w === w && Math.abs(card.h - h) < 2)) return;
    let canvas = box.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "silvester-stage";
      canvas.setAttribute("aria-hidden", "true");
      box.prepend(canvas);
    }
    card = makeStage(canvas, w, h, { size: 54, high: [0.1, 0.3], max: 420 });
    const city = skyline(w, h);
    card.behind = (ctx) => ctx.drawImage(city, 0, 0, w, h);
  }

  function fitSky() {
    if (sky && sky.w === innerWidth && sky.h === innerHeight) return;
    let canvas = $(".silvester-sky");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "silvester-sky";
      $(".bg").append(canvas);
    }
    sky = makeStage(canvas, innerWidth, innerHeight, { size: Math.min(130, innerWidth * 0.26), high: [0.08, 0.5], max: 520, dpr: 1.5 });
  }

  function dropSky() {
    $(".silvester-sky")?.remove();
    sky = null;
  }

  function ambient(now) {
    raf = requestAnimationFrame(ambient);
    if (now - last < 30) return; // höchstens rund 30 Bilder pro Sekunde, schont den Akku
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if ($("dialog.game[open]")) return;
    const date = new Date();
    const gap = gapOf(date);
    const run = (st, pause) => {
      if ((st.wait -= dt) <= 0) {
        launch(st);
        st.wait = pause * (0.5 + Math.random());
      }
      advance(st, dt);
      paint(st);
    };
    const box = $("#silvester");
    if (box.offsetParent && !box.classList.contains("offscreen")) {
      fitCard();
      if (card) run(card, gap * 0.8);
    }
    // Während der grossen Show ruht der Hintergrund
    if (skyOn(date) && !show) {
      fitSky();
      run(sky, gap * 1.2);
    }
  }

  function toggleAmbient(on) {
    const want = on && !document.hidden && !calm();
    if (want && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(ambient);
    } else if (!want && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (!on || !skyOn(new Date())) dropSky();
  }

  // Die letzten zehn Sekunden gross über der ganzen App
  function bigNumber(n) {
    $(".silvester-ten")?.remove();
    if (n < 1 || n > 10 || calm()) return;
    const b = document.createElement("b");
    b.className = "silvester-ten";
    b.setAttribute("aria-hidden", "true");
    b.textContent = n;
    document.body.append(b);
    if (card) launch(card);
  }

  // ---------- Karte im Wetter-Bereich ----------

  let current = "";
  let weather = "";
  let timer = 0;

  // Wetter um Mitternacht (aus app.js), z. B. "🌙 -2° · Klar"
  function setWeather(text) {
    weather = text || "";
    const node = $("#silvester-wx");
    if (!node) return;
    node.textContent = weather ? `Wetter um Mitternacht: ${weather}` : "";
    node.hidden = !weather || !current.startsWith("count");
  }

  function setText(sel, text) {
    const n = $(sel);
    if (n.textContent !== text) n.textContent = text;
  }

  function tick() {
    clearTimeout(timer);
    const now = new Date();
    const { phase, year } = phaseOf(now);
    if (current !== phase + year) {
      current = phase + year;
      $("#silvester").hidden = !phase;
      $("#silvester").classList.toggle("new", phase === "new");
      $("#silvester-clock").hidden = phase !== "count";
      setWeather(weather);
      if (phase === "new") {
        setText("#silvester-title", `Frohes neues Jahr ${year}!`);
        setText("#silvester-sub", "Mission erfüllt, Timo: Level geschafft, neues Jahr freigeschaltet. Auf Gesundheit, Glück und null Fahndungssterne!");
      } else if (phase) setText("#silvester-title", `Countdown ${year}`);
    }
    if (phase === "count") {
      const r = remaining(now, year);
      setText("#silvester-h", pad(r.h));
      setText("#silvester-m", pad(r.m));
      setText("#silvester-s", pad(r.s));
      setText("#silvester-sub", subline(r.total));
      $("#silvester").classList.toggle("final", r.total <= 10);
      bigNumber(document.hidden ? 0 : r.total);
    } else {
      $("#silvester").classList.remove("final");
      bigNumber(0);
    }
    toggleAmbient(!!phase);
    // Erst wenn die App zu sehen und der Ladebildschirm weg ist. Läuft gerade ein Spiel oder ist ein
    // Fenster offen, wartet das Feuerwerk, bis es zu ist.
    if (phase === "new" && !document.hidden && !wasShown(year) && !$(".intro") && !$("dialog[open]")) {
      markShown(year);
      fire(9, year);
    }
    // Im Hintergrund ruht die Uhr. Sonst jede Sekunde genau zum Sekundenwechsel, ausserhalb der Tage jede Minute.
    if (document.hidden) return;
    const everySecond = phase === "count" || (phase === "new" && !wasShown(year));
    timer = setTimeout(tick, everySecond ? 1005 - (now.getTime() % 1000) : 60 * 1000);
  }

  function init() {
    if (!$("#silvester")) return;
    $("#silvester-fire").hidden = calm();
    $("#silvester-fire").addEventListener("click", () => fire(3));
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", (e) => e.persisted && tick());
    window.addEventListener("resize", endShow); // z. B. iPhone gedreht: Leinwand passt nicht mehr
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { phaseOf, remaining, subline, gapOf, skyOn, setWeather, zurichParts };
})();

if (typeof module !== "undefined") module.exports = Silvester;
