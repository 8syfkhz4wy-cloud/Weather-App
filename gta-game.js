"use strict";

// Mini-Spiel im GTA-6-Bereich: «Neon Escape» – ein kleines Retro-Verfolgungsrennen von oben.
// Der eigene Wagen fährt automatisch, man lenkt nur nach links und rechts (Pfeiltasten/A-D
// oder mit dem Finger ziehen) und weicht dem Verkehr aus. Jeder Unfall bremst – dann holt
// die Polizei auf. Erreicht sie das Heck, ist das Spiel vorbei. Mit jedem Fahndungsstern wird
// es enger: ab 3 Sternen rasen Abfangwagen von hinten heran und versuchen zu rammen, ab
// 5 Sternen stehen Strassensperren auf der Fahrbahn, und hinten wächst der Polizeikonvoi.
// Alles in Pixelgrafik auf einem kleinen Canvas (192 × 320), das per CSS scharf vergrössert wird.
const GtaGame = (() => {
  const W = 192;
  const H = 320;
  const ROAD_L = 32;
  const ROAD_R = 160;
  const LANES = [48, 80, 112, 144];
  const LANE_SPEED = [104, 84, 64, 44]; // links überholt man, rechts schleicht der Verkehr
  const PY = 196; // Bildschirmzeile (Oberkante) des eigenen Wagens
  const CAR_W = 12;
  const CAR_H = 22;
  const GAP_MAX = 80;
  const BEST_KEY = "neonEscapeBest";
  const TRAFFIC_COLORS = ["#3ddcff", "#ffd34d", "#7dff8a", "#ff8a3d", "#b14dff", "#e8f1ff", "#ff5470"];

  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);

  let canvas, ctx, bg, ui;
  let s = null; // Spielzustand
  let raf = 0;
  let last = 0;
  const keys = { left: false, right: false };
  let touchX = null;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const motion = typeof window !== "undefined" && window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const calm = () => !!(motion && motion.matches);

  function loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }
  function saveBest(m) {
    try {
      if (typeof Arcade !== "undefined") Arcade.badge("gta", `${m} m`);
      localStorage.setItem(BEST_KEY, String(m));
    } catch {
      /* privat / gesperrt: dann eben nur für diese Runde */
    }
  }

  // ---------- Hintergrund: Strasse, Trottoir, Neon-Häuser und Palmen (einmal vorgezeichnet) ----------

  function buildBackground() {
    const BH = 640; // Kachelhöhe, ein Vielfaches der Spurmarkierung (32)
    const c = document.createElement("canvas");
    c.width = W;
    c.height = BH;
    const g = c.getContext("2d");
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    g.fillStyle = "#1a1030"; // Gelände
    g.fillRect(0, 0, W, BH);
    g.fillStyle = "#3a2458"; // Trottoir
    g.fillRect(ROAD_L - 8, 0, 8, BH);
    g.fillRect(ROAD_R, 0, 8, BH);
    g.fillStyle = "#4b3170";
    for (let y = 0; y < BH; y += 8) {
      g.fillRect(ROAD_L - 8, y, 8, 1);
      g.fillRect(ROAD_R, y, 8, 1);
    }
    g.fillStyle = "#241c38"; // Asphalt
    g.fillRect(ROAD_L, 0, ROAD_R - ROAD_L, BH);
    g.fillStyle = "#2a2142";
    for (let i = 0; i < 260; i++) g.fillRect(ROAD_L + Math.floor(r() * 128), Math.floor(r() * BH), 1, 1);
    g.fillStyle = "#ff3d8b"; // Randlinien
    g.fillRect(ROAD_L, 0, 2, BH);
    g.fillRect(ROAD_R - 2, 0, 2, BH);
    g.fillStyle = "#c9c0e0"; // Spurmarkierungen
    for (const x of [64, 96, 128]) for (let y = 0; y < BH; y += 32) g.fillRect(x - 1, y, 2, 16);

    // Häuserzeilen mit Leuchtfenstern und Palmen dazwischen
    const neon = ["#ff3d8b", "#3ddcff", "#b14dff", "#ffd34d", "#7dff8a"];
    for (const side of [0, 1]) {
      let y = 0;
      while (y < BH - 10) {
        if (r() < 0.55) {
          const h = 34 + Math.floor(r() * 40);
          const x0 = side ? ROAD_R + 9 : 1;
          const w = 22;
          if (y + h > BH) break;
          const col = neon[Math.floor(r() * neon.length)];
          g.fillStyle = "#0f0a1f";
          g.fillRect(x0, y, w, h);
          g.fillStyle = col;
          g.fillRect(x0, y, w, 1);
          g.fillRect(x0, y + h - 1, w, 1);
          g.fillRect(side ? x0 : x0 + w - 1, y, 1, h);
          for (let wy = y + 4; wy < y + h - 4; wy += 6) {
            for (let wx = x0 + 3; wx < x0 + w - 3; wx += 5) {
              g.fillStyle = r() < 0.6 ? col : "#2a2142";
              g.globalAlpha = 0.85;
              g.fillRect(wx, wy, 2, 3);
              g.globalAlpha = 1;
            }
          }
          y += h + 4;
        } else {
          const cx = side ? ROAD_R + 18 : 12;
          g.fillStyle = "#6b4a2a"; // Stamm
          g.fillRect(cx - 1, y + 6, 2, 10);
          g.fillStyle = "#1fbf7a"; // Wedel
          g.fillRect(cx - 6, y + 4, 12, 2);
          g.fillRect(cx - 1, y, 2, 10);
          g.fillRect(cx - 5, y + 1, 2, 2);
          g.fillRect(cx + 3, y + 1, 2, 2);
          g.fillRect(cx - 5, y + 7, 2, 2);
          g.fillRect(cx + 3, y + 7, 2, 2);
          g.fillStyle = "#7dff8a";
          g.fillRect(cx - 1, y + 4, 2, 2);
          y += 22;
        }
      }
    }
    return c;
  }

  // ---------- Fahrzeuge (Pixel für Pixel, Blick von oben, Fahrtrichtung nach oben) ----------

  function px(x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function drawCar(x, y, body, opt = {}) {
    // x = Mitte, y = Oberkante
    const l = x - CAR_W / 2;
    px(l - 1, y + 3, 2, 5, "#0a0612"); // Räder
    px(l + CAR_W - 1, y + 3, 2, 5, "#0a0612");
    px(l - 1, y + 14, 2, 5, "#0a0612");
    px(l + CAR_W - 1, y + 14, 2, 5, "#0a0612");
    px(l, y, CAR_W, CAR_H, body);
    px(l, y, 1, CAR_H, "rgba(0,0,0,0.35)");
    px(l + CAR_W - 1, y, 1, CAR_H, "rgba(0,0,0,0.35)");
    px(l + 1, y + 1, CAR_W - 2, 1, "rgba(255,255,255,0.35)");
    px(l + 1, y, 2, 1, "#fff6b0"); // Scheinwerfer
    px(l + CAR_W - 3, y, 2, 1, "#fff6b0");
    px(l + 2, y + 5, CAR_W - 4, 4, "#1d2b52"); // Frontscheibe
    px(l + 3, y + 5, 2, 1, "#5d7bc9");
    px(l + 2, y + 9, CAR_W - 4, 6, opt.roof || body); // Dach
    px(l + 2, y + 15, CAR_W - 4, 3, "#1d2b52"); // Heckscheibe
    px(l + 1, y + CAR_H - 1, 3, 1, "#ff2a4a"); // Rücklichter
    px(l + CAR_W - 4, y + CAR_H - 1, 3, 1, "#ff2a4a");
    if (opt.stripe) {
      px(x - 1, y, 2, 5, opt.stripe);
      px(x - 1, y + 18, 2, 4, opt.stripe);
    }
    if (opt.taxi) px(x - 2, y + 11, 4, 2, "#0a0612");
  }

  function drawTruck(x, y, body) {
    const w = 14;
    const l = x - w / 2;
    px(l - 1, y + 4, 2, 5, "#0a0612");
    px(l + w - 1, y + 4, 2, 5, "#0a0612");
    px(l - 1, y + 24, 2, 6, "#0a0612");
    px(l + w - 1, y + 24, 2, 6, "#0a0612");
    px(l + 1, y, w - 2, 9, body); // Kabine
    px(l + 2, y + 3, w - 4, 3, "#1d2b52");
    px(l + 2, y, 2, 1, "#fff6b0");
    px(l + w - 4, y, 2, 1, "#fff6b0");
    px(l, y + 10, w, 24, "#d8d0f0"); // Aufbau
    px(l, y + 10, w, 1, "#ffffff");
    px(l + 3, y + 14, w - 6, 16, body);
    px(l + 1, y + 33, 3, 1, "#ff2a4a");
    px(l + w - 4, y + 33, 3, 1, "#ff2a4a");
  }

  function drawPolice(x, y, t) {
    drawCar(x, y, "#f4f0ff", { roof: "#f4f0ff" });
    const l = x - CAR_W / 2;
    px(l, y + 1, CAR_W, 4, "#0f0a1f"); // dunkle Haube und Heck
    px(l, y + 18, CAR_W, 4, "#0f0a1f");
    px(l + 1, y, 2, 1, "#fff6b0");
    px(l + CAR_W - 3, y, 2, 1, "#fff6b0");
    const on = Math.floor(t * 8) % 2 === 0;
    px(l + 2, y + 11, 4, 2, on ? "#ff2a4a" : "#5a0f1c"); // Blaulicht
    px(l + 6, y + 11, 4, 2, on ? "#1c2f6a" : "#3d8bff");
  }

  function sirenGlow(x, y, t) {
    const on = Math.floor(t * 8) % 2 === 0;
    const g = ctx.createRadialGradient(x, y + 12, 0, x, y + 12, 34);
    g.addColorStop(0, on ? "rgba(255,42,74,0.45)" : "rgba(61,139,255,0.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = g;
    ctx.fillRect(x - 34, y - 22, 68, 68);
    ctx.restore();
  }

  function headlights(x, y) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "rgba(255,246,176,0.10)";
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + 16, y - 46);
    ctx.lineTo(x - 16, y - 46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- Spiel ----------

  function newState() {
    return {
      run: false,
      over: false,
      t: 0,
      x: LANES[2],
      v: 115,
      dist: 0,
      gap: GAP_MAX,
      traffic: [],
      cops: [], // Abfangwagen und Strassensperren
      copSpawn: 4,
      blockSpawn: 6,
      sparks: [],
      spawn: 0.6,
      inv: 0,
      shake: 0,
      scroll: 0,
      copX: LANES[2],
      best: loadBest(),
      stars: 1,
    };
  }

  const vMax = () => Math.min(215, 115 + s.t * 2);

  function spawnCar() {
    const free = LANES.map((_, i) => i).filter((i) => !s.traffic.some((c) => c.lane === i && c.y < 40));
    if (free.length < 2) return; // immer eine Lücke lassen
    const lane = pick(free);
    const truck = Math.random() < 0.18;
    const taxi = !truck && Math.random() < 0.15;
    s.traffic.push({
      lane,
      x: LANES[lane],
      y: truck ? -40 : -26,
      h: truck ? 34 : CAR_H,
      w: truck ? 14 : CAR_W,
      truck,
      taxi,
      col: taxi ? "#ffd34d" : pick(TRAFFIC_COLORS),
      sp: LANE_SPEED[lane],
      hit: false,
      vx: 0,
    });
  }

  function burst(x, y, n, cols) {
    for (let i = 0; i < n; i++) {
      s.sparks.push({ x, y, vx: rand(-90, 90), vy: rand(-90, 60), life: rand(0.25, 0.6), col: pick(cols) });
    }
  }

  const overlap = (a, b) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 4 && a.y < b.y + b.h - 5 && b.y < a.y + a.h - 5;

  // Abfangwagen: kommt von hinten, setzt sich neben dich und versucht zu rammen
  function spawnInterceptor() {
    const lane = pick([0, 1, 2, 3].filter((i) => Math.abs(LANES[i] - s.x) > 20));
    s.cops.push({ kind: "ram", x: LANES[lane], y: H + 30, w: CAR_W, h: CAR_H, phase: "rise", timer: 0, hit: false, vx: 0 });
  }

  // Strassensperre: Polizeiwagen quer über die Fahrbahn, zwei Spuren bleiben frei
  // (gibt false zurück, wenn gerade keine Spur frei von Verkehr ist – dann kurz später nochmal)
  function spawnRoadblock() {
    const open = [0, 1, 2, 3].filter((i) => !s.traffic.some((c) => c.lane === i && !c.hit && c.y < PY - 30));
    if (!open.length) return false;
    const free = pick(open);
    const blocked = [0, 1, 2, 3].filter((i) => i !== free).sort(() => Math.random() - 0.5).slice(0, 2);
    s.traffic = s.traffic.filter((c) => !(c.y < 30 && blocked.includes(c.lane)));
    for (const i of blocked) s.cops.push({ kind: "block", x: LANES[i], y: -34, w: CAR_W + 2, h: CAR_H, hit: false, vx: 0 });
    s.spawn = Math.max(s.spawn, 0.8);
    return true;
  }

  function fling(c, fromX, speed) {
    c.hit = true;
    c.vx = (c.x >= fromX ? 1 : -1) * speed;
    burst(c.x, c.y + c.h, 6, ["#ffd34d", "#ffffff"]);
  }

  function update(dt) {
    s.t += dt;
    const top = vMax();
    s.v = Math.min(top, s.v + top * 0.7 * dt); // nach einem Unfall wieder beschleunigen
    s.dist += s.v * dt;
    s.scroll = (s.scroll + s.v * dt) % 640;
    const stars = s.stars;
    s.stars = clamp(1 + Math.floor(s.dist / 8 / 450), 1, 5);
    if (s.stars > stars) sound("power");

    // Lenken: Tasten oder Finger
    let dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (touchX !== null && Math.abs(touchX - s.x) > 2) dir = Math.sign(touchX - s.x);
    s.x = clamp(s.x + dir * 175 * dt, ROAD_L + 8, ROAD_R - 8);

    // Verkehr
    s.spawn -= dt;
    if (s.spawn <= 0) {
      spawnCar();
      s.spawn = rand(0.7, 1.2) * (1.25 - s.stars * 0.08);
    }
    const me = { x: s.x, y: PY, w: CAR_W, h: CAR_H };
    const cop = { x: s.copX, y: PY + 30 + s.gap, w: CAR_W, h: CAR_H };

    // weitere Polizei je nach Fahndungsstufe
    s.copSpawn -= dt;
    const rams = s.cops.filter((c) => c.kind === "ram" && !c.hit).length;
    if (s.stars >= 3 && s.copSpawn <= 0 && rams < s.stars - 2) {
      spawnInterceptor();
      s.copSpawn = rand(7, 11) - s.stars * 0.6;
    }
    s.blockSpawn -= dt;
    if (s.stars >= 5 && s.blockSpawn <= 0) {
      s.blockSpawn = spawnRoadblock() ? rand(8, 12) : 0.5;
    }
    for (const c of s.cops) {
      if (c.hit) {
        c.x += c.vx * dt;
        c.vx *= 1 - 1.2 * dt;
        c.y += s.v * 0.5 * dt; // schleudert und bleibt zurück
      } else if (c.kind === "block") {
        c.y += s.v * dt; // steht still
      } else if (c.phase === "rise") {
        c.y -= (55 + s.stars * 12) * dt;
        c.x += clamp(s.x - c.x, -1, 1) * 20 * dt;
        if (c.y <= PY + 4) c.phase = "ram";
      } else if (c.phase === "ram") {
        c.timer += dt;
        c.y += clamp(PY - c.y, -1, 1) * 30 * dt;
        c.x += clamp(s.x - c.x, -1, 1) * (25 + s.stars * 6) * dt;
        if (c.timer > 2 + s.stars * 0.2) c.phase = "leave";
      } else {
        c.y += 70 * dt; // gibt auf und fällt zurück
      }
      if (!c.hit && s.inv <= 0 && overlap(me, c)) crash(c);
    }
    s.cops = s.cops.filter((c) => c.y < H + 60 && c.y > -60 && c.x > -20 && c.x < W + 20);

    // Konvoi hinter dem ersten Streifenwagen (wird mit den Sternen länger)
    const convoy = convoyCars();
    for (const c of s.traffic) {
      c.y += (s.v - c.sp) * dt;
      if (c.hit) {
        c.x += c.vx * dt;
        c.vx *= 1 - 1.5 * dt;
        continue;
      }
      if (s.inv <= 0 && overlap(me, c)) crash(c);
      else {
        // die Polizei räumt den Verkehr einfach zur Seite
        const p = [cop, ...convoy, ...s.cops.filter((k) => !k.hit)].find((k) => overlap(k, c));
        if (p) fling(c, p.x, 110);
      }
    }
    s.traffic = s.traffic.filter((c) => c.y < H + 50 && c.y > -90 && c.x > -20 && c.x < W + 20);

    // Polizei: hält Abstand, holt bei jedem Unfall auf
    const copV = top * 0.95;
    s.gap = clamp(s.gap + (s.v - copV) * 0.3 * dt, -1, GAP_MAX);
    s.copX += (s.x - s.copX) * Math.min(1, 2.2 * dt);
    if (s.gap <= 2) return busted();

    s.inv = Math.max(0, s.inv - dt);
    s.shake = Math.max(0, s.shake - dt);
    for (const p of s.sparks) {
      p.x += p.vx * dt;
      p.y += (p.vy + s.v * 0.4) * dt;
      p.life -= dt;
    }
    s.sparks = s.sparks.filter((p) => p.life > 0);
  }

  // Streifenwagen hinter dem ersten: je Stern ab dem zweiten einer mehr (höchstens 3)
  function convoyCars() {
    const n = Math.min(3, s.stars - 1);
    const y0 = PY + 30 + Math.max(0, s.gap);
    const out = [];
    for (let i = 1; i <= n; i++) {
      const side = i % 2 ? -1 : 1;
      out.push({ x: clamp(s.copX + side * 22 * Math.ceil(i / 2), ROAD_L + 8, ROAD_R - 8), y: y0 + 14 + i * 12, w: CAR_W, h: CAR_H });
    }
    return out;
  }

  function crash(c) {
    s.v *= 0.4;
    s.inv = 1;
    s.shake = 0.3;
    sound("hit");
    c.hit = true;
    c.vx = (c.x >= s.x ? 1 : -1) * 90;
    s.x = clamp(s.x + (c.x >= s.x ? -6 : 6), ROAD_L + 8, ROAD_R - 8);
    burst((s.x + c.x) / 2, Math.max(PY, c.y), 14, ["#ffd34d", "#ff8a3d", "#ffffff"]);
    if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* egal */ }
  }

  function busted() {
    s.run = false;
    s.over = true;
    s.gap = 0;
    const m = Math.floor(s.dist / 8);
    const record = m > s.best;
    if (record) {
      s.best = m;
      saveBest(m);
    }
    sound(record ? "win" : "lose");
    hud();
    ui.overTitle.textContent = "ERWISCHT!";
    ui.overText.textContent = record ? `Neuer Rekord: ${m} m` : `${m} m geflohen · Rekord ${s.best} m`;
    ui.over.hidden = false;
    ui.again.focus();
  }

  function draw() {
    ctx.save();
    if (s.shake > 0 && !calm()) ctx.translate(Math.round(rand(-2, 2)), Math.round(rand(-2, 2)));
    const off = Math.floor(s.scroll);
    ctx.drawImage(bg, 0, off - 640);
    ctx.drawImage(bg, 0, off);

    for (const c of s.traffic) {
      if (c.hit) ctx.globalAlpha = 0.75;
      if (c.truck) drawTruck(c.x, c.y, c.col);
      else drawCar(c.x, c.y, c.col, { taxi: c.taxi });
      ctx.globalAlpha = 1;
    }

    const copY = PY + 30 + Math.max(0, s.gap);
    for (const [i, c] of convoyCars().entries()) drawPolice(c.x, c.y, s.t + i * 0.07);
    sirenGlow(s.copX, copY, s.t);
    drawPolice(s.copX, copY, s.t);

    // Strassensperren mit Absperrband, Abfangwagen mit Blaulicht
    const blocks = s.cops.filter((c) => c.kind === "block" && !c.hit);
    for (const c of blocks) for (let x = c.x - 14; x < c.x + 14; x += 4) px(x, c.y + 10, 2, 2, (x / 4) % 2 < 1 ? "#ffd34d" : "#0a0612");
    for (const c of s.cops) {
      if (c.hit) ctx.globalAlpha = 0.75;
      else sirenGlow(c.x, c.y, s.t + 0.06);
      drawPolice(c.x, c.y, s.t + 0.06);
      ctx.globalAlpha = 1;
    }
    if (blocks.some((c) => c.y < 60) && Math.floor(s.t * 6) % 2) {
      ctx.fillStyle = "#ff2a4a";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText("! STRASSENSPERRE !", W / 2, 72);
    }

    headlights(s.x, PY);
    if (!(s.inv > 0 && Math.floor(s.t * 14) % 2)) {
      drawCar(s.x, PY, "#ff3d8b", { stripe: "#ffffff", roof: "#ff6fae" });
      if (festive) {
        // Weihnachtsmütze auf dem Dach (von oben gesehen)
        px(s.x - 3, PY + 10, 6, 3, "#e3122f");
        px(s.x - 4, PY + 13, 8, 2, "#ffffff");
        px(s.x + 2, PY + 8, 2, 2, "#ffffff");
      } else if (silvester) {
        // Goldener Partyhut
        px(s.x - 3, PY + 10, 6, 6, "#ffd34d");
        px(s.x - 3, PY + 12, 6, 1, "#ff3d8b");
        px(s.x - 1, PY + 12, 2, 2, "#3ddcff");
      }
    }

    for (const p of s.sparks) px(p.x, p.y, 2, 2, p.col);
    if (festive) snow();
    else if (silvester) fireworks();
    ctx.restore();
  }

  // Anzeige oben: nur schreiben, was sich seit dem letzten Bild geändert hat
  const shown = {};
  function put(key, node, value, apply) {
    if (shown[key] === value) return;
    shown[key] = value;
    apply(node, value);
  }
  const setText = (n, v) => (n.textContent = v);
  // 12. bis 25. Dezember: Schnee und Weihnachtsmütze (wie das GTA-Bild in gta-art.js)
  let festive = false;
  // 30. Dezember bis 1. Januar: Feuerwerk und Partyhut
  let silvester = false;
  // Raketen platzen nur neben der Fahrbahn, damit der Verkehr gut zu sehen bleibt
  function fireworks() {
    for (let i = 0; i < 6; i++) {
      const time = s.t * 0.8 + i * 0.37;
      const age = time % 1;
      const round = Math.floor(time);
      const cx = i % 2 ? 14 : W - 14;
      const cy = 30 + ((i * 47 + round * 61) % 220);
      const col = TRAFFIC_COLORS[(i + round) % TRAFFIC_COLORS.length];
      ctx.globalAlpha = 1 - age * age;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const r = 3 + age * (k % 2 ? 9 : 15);
        px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 3, k % 3 ? col : "#ffffff");
      }
    }
    ctx.globalAlpha = 1;
  }
  function snow() {
    for (let i = 0; i < 46; i++) {
      const speed = 26 + (i % 5) * 9;
      const x = (i * 53 + Math.sin(s.t * 1.3 + i) * 4 + W) % W;
      const y = (i * 97 + s.t * speed + s.dist * 0.12) % H; // fällt schneller, je schneller man fährt
      px(x, y, i % 4 ? 1 : 2, i % 4 ? 1 : 2, "rgba(255,255,255,0.85)");
    }
  }

  function hud() {
    const m = Math.floor(s.dist / 8);
    put("dist", ui.dist, `${m} m`, setText);
    put("best", ui.best, `Rekord ${Math.max(m, s.best)} m`, setText);
    put("stars", ui.stars, "★".repeat(s.stars) + "☆".repeat(5 - s.stars), setText);
    put("heat", ui.heat, `${Math.round(clamp(1 - s.gap / GAP_MAX, 0, 1) * 100)}%`, (n, v) => (n.style.width = v));
  }

  function frame(now) {
    raf = 0;
    if (!s || !s.run) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    draw();
    hud();
    if (s.run) raf = requestAnimationFrame(frame);
  }

  function start() {
    s = newState();
    s.run = true;
    ui.start.hidden = true;
    ui.over.hidden = true;
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    canvas.focus({ preventScroll: true });
  }

  function releaseKeys() {
    keys.left = keys.right = false;
    touchX = null;
  }

  function pause() {
    releaseKeys();
    if (s && s.run) {
      s.run = false;
      cancelAnimationFrame(raf);
      raf = 0;
      ui.overTitle.textContent = "PAUSE";
      ui.overText.textContent = `${Math.floor(s.dist / 8)} m bisher`;
      ui.again.textContent = "Weiter";
      ui.over.hidden = false;
    }
  }

  function resumeOrRestart() {
    if (s && !s.over && ui.again.textContent === "Weiter") {
      ui.again.textContent = "Nochmal";
      ui.over.hidden = true;
      s.run = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
      canvas.focus({ preventScroll: true }); // sonst landet der Fokus auf dem ausgeblendeten Knopf
      return;
    }
    ui.again.textContent = "Nochmal";
    start();
  }

  // ---------- Einbindung ----------

  // Spielfeld so gross wie möglich, ohne Verzerrung (3 : 5)
  function fit() {
    const stage = canvas.parentElement;
    const sw = stage.clientWidth - 4;
    const sh = stage.clientHeight - 4;
    if (sw <= 0 || sh <= 0) return;
    const scale = Math.min(sw / W, sh / H);
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
  }

  function open() {
    const dlg = document.getElementById("game-dialog");
    if (!dlg) return;
    festive = typeof GtaArt !== "undefined" && GtaArt.xmas();
    silvester = typeof GtaArt !== "undefined" && GtaArt.silvester();
    if (!dlg.open) dlg.showModal();
    fit();
    s = newState();
    ui.start.hidden = false;
    ui.over.hidden = true;
    ui.again.textContent = "Nochmal";
    draw();
    hud();
    ui.go.focus();
  }

  function close() {
    if (s) {
      s.run = false;
      // mitten im Spiel geschlossen: ein neuer Rekord zählt trotzdem
      const m = Math.floor(s.dist / 8);
      if (m > s.best) saveBest((s.best = m));
    }
    cancelAnimationFrame(raf);
    raf = 0;
    releaseKeys();
  }

  function init() {
    const dlg = document.getElementById("game-dialog");
    canvas = document.getElementById("game-canvas");
    if (!dlg || !canvas) return;
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    bg = buildBackground();
    const q = (id) => document.getElementById(id);
    ui = {
      dist: q("game-dist"),
      best: q("game-best"),
      stars: q("game-stars"),
      heat: q("game-heat"),
      start: q("game-start"),
      go: q("game-go"),
      over: q("game-over"),
      overTitle: q("game-over-title"),
      overText: q("game-over-text"),
      again: q("game-again"),
    };

    const play = q("gta-play");
    if (play) play.addEventListener("click", open);
    if (loadBest() && typeof Arcade !== "undefined") Arcade.badge("gta", `${loadBest()} m`);
    q("game-pause").addEventListener("click", pause);
    q("game-close").addEventListener("click", () => {
      close(); // sofort anhalten, das "close"-Ereignis des Dialogs kommt erst etwas später
      dlg.close();
    });
    dlg.addEventListener("close", close);
    ui.go.addEventListener("click", start);
    ui.again.addEventListener("click", resumeOrRestart);

    const keyMap = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
    dlg.addEventListener("keydown", (e) => {
      const k = keyMap[e.code];
      if (k) {
        keys[k] = true;
        e.preventDefault();
      } else if ((e.code === "KeyP" || e.code === "Space") && s && s.run) {
        pause();
        e.preventDefault();
      }
    });
    dlg.addEventListener("keyup", (e) => {
      const k = keyMap[e.code];
      if (k) keys[k] = false;
    });

    // Finger/Maus: der Wagen fährt dorthin, wo man hinzeigt – auch neben und unter dem Spielfeld
    const stage = canvas.parentElement;
    const toGame = (e) => {
      const r = canvas.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * W;
    };
    let finger = null;
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".game-screen")) return;
      touchX = toGame(e);
      finger = e.pointerId; // der zuletzt aufgesetzte Finger lenkt
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (touchX !== null && e.pointerId === finger) touchX = toGame(e);
    });
    const up = (e) => {
      if (e.pointerId === finger) touchX = null;
    };
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);

    window.addEventListener("resize", () => dlg.open && fit());
    // Fenster verlassen (z. B. Alt-Tab): losgelassene Tasten kommen nie an, darum anhalten
    window.addEventListener("blur", () => dlg.open && pause());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pause();
    });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { open, state: () => s };
})();

if (typeof module !== "undefined") module.exports = GtaGame;
