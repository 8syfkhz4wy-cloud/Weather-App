"use strict";

// Mini-Spiel im GTA-6-Bereich: «Neon Escape» – ein kleines Neon-Verfolgungsrennen von oben.
// Der eigene Wagen fährt automatisch, man lenkt nur nach links und rechts (Pfeiltasten/A-D
// oder mit dem Finger ziehen) und weicht dem Verkehr aus. Jeder Unfall bremst – dann holt
// die Polizei auf. Erreicht sie das Heck, ist das Spiel vorbei. Mit jedem Fahndungsstern wird
// es enger: ab 3 Sternen rasen Abfangwagen von hinten heran und versuchen zu rammen, ab
// 5 Sternen stehen Strassensperren auf der Fahrbahn, und hinten wächst der Polizeikonvoi.
// Auf der Strasse liegen Geld (+5 m) und Nitro: kurz unverwundbar und viel schneller. Wer knapp an
// einem Auto vorbeifährt, bekommt ebenfalls Bonusmeter. Alle paar hundert Meter wechselt der Stadtteil.
// Spielfeld 192 × 320, gezeichnet in vierfacher Auflösung mit dem Grafik-Baukasten aus arcade.js.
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

  let canvas, ctx, ui;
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

  // ---------- Kulisse: drei Stadtteile von oben, je einmal vorgezeichnet ----------

  const FX = typeof Arcade !== "undefined" ? Arcade.fx : null;
  const TILE = 640; // Kachelhöhe, ein Vielfaches der Spurmarkierung (32)
  const PER_DISTRICT = 4; // so viele Kacheln lang bleibt ein Stadtteil
  const DISTRICTS = ["OCEAN DRIVE", "DOWNTOWN", "SEEBRÜCKE"];
  const districtAt = (tile) => Math.floor(Math.max(0, tile) / PER_DISTRICT) % DISTRICTS.length;
  const NEON = ["#ff3d8b", "#3ddcff", "#b14dff", "#ffd34d", "#7dff8a"];

  function palm(g, x, y, r) {
    FX.dot(g, x + 2, y + 3, r * 0.85, "rgba(0,0,0,0.35)");
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + x;
      g.strokeStyle = i % 2 ? "#17905c" : "#22c17c";
      g.lineWidth = 2;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 0.3) * r * 0.7, y + Math.sin(a + 0.3) * r * 0.7, x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.stroke();
    }
    FX.dot(g, x, y, 1.6, "#8a5a32");
  }

  function roof(g, r, x, y, w, h) {
    const col = NEON[Math.floor(r() * NEON.length)];
    FX.rr(g, x + 1.5, y + 2.5, w, h, 3, "rgba(0,0,0,0.5)");
    const fill = g.createLinearGradient(x, y, x + w, y + h);
    fill.addColorStop(0, "#2b1d4d");
    fill.addColorStop(1, "#140c2a");
    FX.rr(g, x, y, w, h, 3, fill);
    g.save();
    g.shadowColor = col;
    g.shadowBlur = 14;
    g.strokeStyle = col;
    g.lineWidth = 1;
    FX.rr(g, x + 0.7, y + 0.7, w - 1.4, h - 1.4, 2.5);
    g.stroke();
    g.restore();
    const kind = r();
    if (kind < 0.25 && h > 40) {
      // Pool mit Liegen
      const pool = g.createLinearGradient(0, y + 10, 0, y + h - 12);
      pool.addColorStop(0, "#7af4ff");
      pool.addColorStop(1, "#1592c9");
      FX.rr(g, x + 5, y + 9, w - 10, h - 24, 4, pool);
      for (let i = 0; i < 3; i++) FX.rr(g, x + 5 + i * 5, y + h - 10, 3, 5, 1, "#ffe9f4");
    } else if (kind < 0.42 && h > 36) {
      FX.dot(g, x + w / 2, y + h / 2, 8, "rgba(255,255,255,0.12)");
      g.strokeStyle = "#ffffff";
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(x + w / 2, y + h / 2, 7.5, 0, 7);
      g.stroke();
      g.font = "bold 10px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.fillText("H", x + w / 2, y + h / 2 + 3.6);
    } else {
      for (let wy = y + 5; wy < y + h - 6; wy += 6) for (let wx = x + 4; wx < x + w - 5; wx += 5) {
        g.globalAlpha = r() < 0.6 ? 0.85 : 0.12;
        FX.rr(g, wx, wy, 2.6, 3.2, 0.6, col);
      }
      g.globalAlpha = 1;
      if (h > 30) {
        FX.rr(g, x + w - 11, y + h - 12, 7, 7, 1, "#4a3a72");
        FX.dot(g, x + w - 7.5, y + h - 8.5, 2.4, "#1a1030");
      }
    }
  }

  function water(g, r, x, w) {
    const sea = g.createLinearGradient(x, 0, x + w, 0);
    sea.addColorStop(0, "#0b2f5c");
    sea.addColorStop(1, "#0f5f86");
    g.fillStyle = sea;
    g.fillRect(x, 0, w, TILE);
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = 0.15 + r() * 0.4;
      FX.rr(g, x + r() * (w - 6), r() * TILE, 3 + r() * 5, 0.7, 0.3, i % 4 ? "#7ce8ff" : "#ff8fc3");
    }
    g.globalAlpha = 1;
  }

  function district(n) {
    return FX.sprite(`escape${n}`, W, TILE, (g) => {
      let seed = 7 + n * 31;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      g.fillStyle = "#1a1030"; // Gelände
      g.fillRect(0, 0, W, TILE);
      if (n === 0) {
        water(g, r, 0, 14);
        const sand = g.createLinearGradient(10, 0, 24, 0);
        sand.addColorStop(0, "#7a5a78");
        sand.addColorStop(1, "#c08a7c");
        g.fillStyle = sand;
        g.fillRect(12, 0, 12, TILE);
        g.strokeStyle = "rgba(255,255,255,0.75)";
        g.lineWidth = 1.2;
        g.beginPath();
        for (let y = 0; y <= TILE; y += 4) g.lineTo(12.5 + Math.sin((y / TILE) * Math.PI * 24) * 1.6, y);
        g.stroke();
      } else if (n === 2) {
        water(g, r, 0, 24);
        water(g, r, ROAD_R + 8, 24);
      }
      // Trottoir
      const walk = n === 2 ? "#33406e" : "#3d2860";
      for (const x of [ROAD_L - 8, ROAD_R]) {
        g.fillStyle = walk;
        g.fillRect(x, 0, 8, TILE);
        g.fillStyle = "rgba(255,255,255,0.09)";
        for (let y = 0; y < TILE; y += 8) g.fillRect(x, y, 8, 0.6);
      }
      // Asphalt mit feuchtem Schimmer
      const road = g.createLinearGradient(ROAD_L, 0, ROAD_R, 0);
      ["#2d2148", "#1d1733", "#231b3c", "#1d1733", "#2d2148"].forEach((c, i) => road.addColorStop(i / 4, c));
      g.fillStyle = road;
      g.fillRect(ROAD_L, 0, ROAD_R - ROAD_L, TILE);
      for (let i = 0; i < 700; i++) {
        g.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.16)";
        g.fillRect(ROAD_L + r() * 127, r() * TILE, 0.8, 0.8 + r() * 1.6);
      }
      for (let i = 0; i < 26; i++) {
        const side = i % 2;
        FX.glow(g, side ? ROAD_R - 4 : ROAD_L + 4, 36 + r() * (TILE - 72), 22 + r() * 12, NEON[i % NEON.length], 0.13);
      }
      for (const x of [64, 96, 128]) for (let y = 0; y < TILE; y += 32) FX.rr(g, x - 0.9, y, 1.8, 15, 0.9, "#d9d0f2");
      // leuchtende Randlinien
      const edge = ["#ff3d8b", "#b14dff", "#3ddcff"][n];
      g.save();
      g.shadowColor = edge;
      g.shadowBlur = 18;
      for (const x of [ROAD_L, ROAD_R - 1.6]) for (let i = 0; i < 2; i++) {
        g.fillStyle = edge;
        g.fillRect(x, 0, 1.6, TILE);
      }
      g.restore();
      // Häuser, Palmen, Boote
      for (const side of [0, 1]) for (let y = 3; y < TILE - 14; ) {
        const h = 32 + Math.floor(r() * 44);
        if (n === 2) {
          if (r() < 0.2) {
            const bx = side ? 180 : 11;
            FX.rr(g, bx - 9, y + 16, 18, 10, 5, "rgba(255,255,255,0.16)");
            FX.rr(g, bx - 3, y, 6, 17, 3, "#f3ecff");
            FX.rr(g, bx - 1.8, y + 6, 3.6, 6, 1.2, "#ff3d8b");
          }
          y += 46;
        } else if (n === 0 && !side) {
          palm(g, 18 + r() * 2, y + 9, 7);
          if (r() < 0.5) {
            FX.dot(g, 17, y + 28, 4, NEON[Math.floor(r() * 5)]);
            FX.dot(g, 17, y + 28, 1.4, "#ffffff");
          }
          y += 42;
        } else if (r() < 0.72 && y + h < TILE - 2) {
          roof(g, r, side ? ROAD_R + 9.5 : 0.5, y, 22, h);
          y += h + 5;
        } else {
          palm(g, side ? ROAD_R + 20 : 12, y + 10, 8.5);
          y += 23;
        }
      }
      // Laternen mit Lichtkreis
      for (let y = 40; y < TILE; y += 80) for (const side of [0, 1]) {
        const x = side ? ROAD_R + 4 : ROAD_L - 4;
        FX.glow(g, x + (side ? -10 : 10), y, 26, "#ffd9a0", 0.3);
        FX.dot(g, x, y, 1.8, "#fff3d0");
      }
    }, 3);
  }

  // ---------- Fahrzeuge (Blick von oben, Fahrtrichtung nach oben) ----------

  function px(x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }

  function drawTruck(x, y, body) {
    const cv = FX.sprite(`truck${body}`, 20, 40, (c) => {
      c.translate(3, 2);
      FX.rr(c, -0.5, 2, 15.5, 34, 3, "rgba(0,0,0,0.4)");
      for (const [a, b] of [[-0.8, 4], [12.8, 4], [-0.8, 23], [12.8, 23], [-0.8, 28], [12.8, 28]]) FX.rr(c, a, b, 2, 4.4, 0.8, "#08050f");
      FX.rr(c, 0.8, 0, 12.4, 10, 3, FX.shade(body, -0.1));
      FX.rr(c, 2, 2.4, 10, 3.6, 1.4, "#2a4a8f");
      const box = c.createLinearGradient(0, 0, 14, 0);
      ["#a99cc9", "#f4efff", "#d6cdea", "#9a8cbd"].forEach((k, i) => box.addColorStop(i / 3, k));
      FX.rr(c, 0, 10, 14, 24, 1.6, box);
      FX.rr(c, 3, 14, 8, 15, 1.4, body);
      FX.rr(c, 4.2, 15.6, 5.6, 1.4, 0.7, "rgba(255,255,255,0.7)");
      for (const sx of [1.2, 10]) {
        FX.rr(c, sx + 0.4, 0, 2.4, 1.2, 0.5, "#fff9d0");
        FX.rr(c, sx, 32.6, 2.8, 1.2, 0.5, "#ff2a4a");
      }
    });
    FX.glow(ctx, x, y + 34, 9, "#ff2a4a", 0.35);
    ctx.drawImage(cv, x - 10, y - 2, 20, 40);
  }

  function drawPolice(x, y, t, angle = 0) {
    const on = Math.floor(t * 8) % 2 === 0;
    FX.glow(ctx, x, y + 11, 32, on ? "#ff2a4a" : "#3d8bff", 0.5);
    FX.car(ctx, x, y, "#f4f0ff", "police", angle);
    FX.rr(ctx, x - 4, y + 10.6, 4, 2.2, 0.9, on ? "#ff4a62" : "#5a0f1c"); // Blaulicht
    FX.rr(ctx, x, y + 10.6, 4, 2.2, 0.9, on ? "#1c2f6a" : "#62a4ff");
    FX.glow(ctx, x + (on ? -2 : 2), y + 11.6, 7, on ? "#ff2a4a" : "#3d8bff", 1);
  }

  function headlights(x, y, angle = 0, col = "#fff0b0") {
    ctx.save();
    ctx.translate(x, y + 1);
    if (angle) ctx.rotate(angle);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(FX.cone(col, 40, 62), -20, -62, 40, 62);
    ctx.restore();
  }

  function drawItem(it) {
    const y = it.y + Math.sin(s.t * 5 + it.x) * 1.2;
    if (it.kind === "nitro") {
      FX.glow(ctx, it.x, y, 17, "#3ddcff", 0.7);
      FX.rr(ctx, it.x - 4, y - 7, 8, 14, 3, "#1595d6");
      FX.rr(ctx, it.x - 4, y - 7, 3, 14, 2, "rgba(255,255,255,0.35)");
      FX.rr(ctx, it.x - 1.8, y - 9.5, 3.6, 3, 1, "#e8f6ff");
      FX.text(ctx, "N", it.x - 0.3, y + 2.6, 6.5, "#ffffff");
    } else {
      FX.glow(ctx, it.x, y, 11, "#5aff8a", 0.45);
      FX.rr(ctx, it.x - 5.5, y - 3.4, 11, 6.8, 1.4, "#1f9d55");
      FX.rr(ctx, it.x - 4.5, y - 2.5, 9, 5, 1, "#7dffa6");
      FX.dot(ctx, it.x, y, 1.6, "#1f9d55");
      FX.rr(ctx, it.x - 5.5, y - 0.8, 2, 1.6, 0.4, "#fff3b0");
    }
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
      floats: [],
      items: [], // Geld und Nitro auf der Strasse
      itemSpawn: 1.5,
      nitroIn: 7,
      nitro: 0, // Sekunden Nitro übrig
      bonus: 0, // Bonusmeter
      near: 0, // knappe Überholmanöver in Folge
      nearT: 0,
      tilt: 0,
      spawn: 0.6,
      inv: 0,
      shake: 0,
      scroll: 0,
      copX: LANES[2],
      best: loadBest(),
      stars: 1,
    };
  }

  const metres = () => Math.floor(s.dist / 8) + s.bonus;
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
    FX.burst(s, x, y, cols, n, 100);
  }

  function reward(m, label, x, y, col) {
    s.bonus += m;
    s.floats.push({ text: `${label}+${m} m`, x: clamp(x, 34, W - 34), y, life: 0.9, col });
  }

  // Geld liegt in Reihen auf einer freien Spur, ab und zu steht dort eine Nitro-Flasche
  function spawnItems() {
    const free = LANES.filter((x, i) => !s.traffic.some((c) => c.lane === i && c.y < 30) && !s.cops.some((c) => c.kind === "block" && c.y < 30 && Math.abs(c.x - x) < 10));
    if (!free.length) return false;
    const x = pick(free);
    if (s.nitroIn <= 0) {
      s.items.push({ kind: "nitro", x, y: -16 });
      s.nitroIn = rand(13, 18);
    } else for (let i = 0; i < 4; i++) s.items.push({ kind: "cash", x, y: -12 - i * 17 });
    return true;
  }

  function takeItem(it) {
    if (it.kind === "nitro") {
      s.nitro = 2.6;
      s.shake = 0.15;
      sound("nitro");
      s.floats.push({ text: "NITRO!", x: s.x, y: PY - 12, life: 0.9, col: "#3ddcff" });
      burst(it.x, it.y, 16, ["#3ddcff", "#ffffff"]);
    } else {
      sound("coin");
      reward(5, "", it.x, it.y, "#7dffa6");
      burst(it.x, it.y, 6, ["#7dffa6", "#ffffff"]);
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
    s.nitro = Math.max(0, s.nitro - dt);
    const goal = s.nitro > 0 ? top * 1.6 : top;
    // nach einem Unfall wieder beschleunigen, nach dem Nitro sanft ausrollen
    s.v = s.v > goal ? Math.max(goal, s.v - top * 0.8 * dt) : Math.min(goal, s.v + top * (s.nitro > 0 ? 2 : 0.7) * dt);
    s.dist += s.v * dt;
    s.scroll += s.v * dt;
    const stars = s.stars;
    s.stars = clamp(1 + Math.floor(s.dist / 8 / 450), 1, 5);
    if (s.stars > stars) sound("power");

    // Lenken: Tasten oder Finger
    let dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (touchX !== null && Math.abs(touchX - s.x) > 2) dir = Math.sign(touchX - s.x);
    s.x = clamp(s.x + dir * 175 * dt, ROAD_L + 8, ROAD_R - 8);
    s.tilt += (dir * 0.16 - s.tilt) * Math.min(1, 12 * dt);

    // Geld und Nitro
    s.itemSpawn -= dt;
    s.nitroIn -= dt;
    if (s.itemSpawn <= 0) s.itemSpawn = spawnItems() ? rand(2.4, 3.8) : 0.3;
    s.items = s.items.filter((it) => {
      it.y += s.v * dt;
      if (Math.abs(it.x - s.x) < 13 && Math.abs(it.y - PY - 11) < 17) {
        takeItem(it);
        return false;
      }
      return it.y < H + 20;
    });
    s.nearT = Math.max(0, s.nearT - dt);
    if (!s.nearT) s.near = 0;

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
        // Knapp vorbei: hinter dem eigenen Heck gibt es Bonusmeter, in Folge immer mehr
        const side = Math.abs(c.x - s.x) - (c.w + CAR_W) / 2;
        if (side < 7 && c.y < PY + CAR_H && c.y + c.h > PY) c.close = true;
        else if (c.close && c.y >= PY + CAR_H) {
          c.close = false;
          s.near = Math.min(5, s.near + 1);
          s.nearT = 3;
          sound("near");
          reward(5 * s.near, s.near > 1 ? `KNAPP ×${s.near} ` : "KNAPP! ", s.x, PY - 8, "#ffd34d");
        }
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
    for (const p of s.sparks) p.y += s.v * 0.4 * dt;
    FX.age(s, dt);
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
    if (s.nitro > 0) {
      // mit Nitro räumt der Wagen alles aus dem Weg
      fling(c, s.x, 170);
      s.shake = 0.15;
      sound("clear");
      reward(10, "BÄM! ", c.x, PY - 14, "#3ddcff");
      return;
    }
    s.near = 0;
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
    const m = metres();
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
    ctx.setTransform(FX.SCALE, 0, 0, FX.SCALE, 0, 0);
    ctx.save();
    if (s.shake > 0 && !calm()) ctx.translate(rand(-2, 2), rand(-2, 2));
    const off = s.scroll % TILE;
    const tile = Math.floor(s.scroll / TILE);
    ctx.drawImage(district(districtAt(tile + 1)), 0, off - TILE, W, TILE);
    if (off < H) ctx.drawImage(district(districtAt(tile)), 0, off, W, TILE);

    // Suchscheinwerfer des Helikopters ab vier Sternen
    const heli = s.stars >= 4 ? { x: W / 2 + Math.sin(s.t * 0.7) * 60, y: 92 + Math.sin(s.t * 1.1) * 26 } : null;
    if (heli) {
      FX.glow(ctx, heli.x, heli.y + 40, 46, "#dff4ff", 0.35);
      FX.glow(ctx, heli.x, heli.y + 40, 26, "#dff4ff", 0.3);
    }

    for (const it of s.items) drawItem(it);
    for (const c of s.traffic) {
      if (c.hit) ctx.globalAlpha = 0.8;
      else if (c.y > -30) headlights(c.x, c.y);
      if (c.truck) drawTruck(c.x, c.y, c.col);
      else FX.car(ctx, c.x, c.y, c.col, c.taxi ? "taxi" : "sedan", c.hit ? c.vx * 0.012 : 0);
      ctx.globalAlpha = 1;
    }

    const copY = PY + 30 + Math.max(0, s.gap);
    for (const [i, c] of convoyCars().entries()) if (c.y < H) drawPolice(c.x, c.y, s.t + i * 0.07);
    headlights(s.copX, copY, 0, "#cfe0ff");
    drawPolice(s.copX, copY, s.t);

    // Strassensperren mit Absperrband, Abfangwagen mit Blaulicht
    const blocks = s.cops.filter((c) => c.kind === "block" && !c.hit);
    for (const c of blocks) for (let i = 0; i < 7; i++) FX.rr(ctx, c.x - 15 + i * 4.3, c.y - 5, 3.6, 2.6, 0.8, i % 2 ? "#ffd34d" : "#1a1030");
    for (const c of s.cops) {
      if (c.hit) ctx.globalAlpha = 0.8;
      drawPolice(c.x, c.y, s.t + 0.06, c.hit ? c.vx * 0.012 : 0);
      ctx.globalAlpha = 1;
    }

    headlights(s.x, PY, s.tilt);
    if (s.nitro > 0) {
      const f = 14 + Math.sin(s.t * 60) * 4;
      for (const dx of [-3, 3]) {
        FX.glow(ctx, s.x + dx, PY + 24, 11, "#3ddcff", 0.9);
        FX.rr(ctx, s.x + dx - 1.4, PY + 21, 2.8, f, 1.4, "rgba(160,240,255,0.9)");
      }
      FX.glow(ctx, s.x, PY + 11, 26, "#3ddcff", 0.5);
      // Tempostreifen
      if (!calm()) for (let i = 0; i < 14; i++) {
        const x = (i * 67) % W;
        const y = (i * 91 + s.t * 900) % (H + 60) - 60;
        px(x, y, 0.8, 44, "rgba(200,245,255,0.28)");
      }
    }
    if (!(s.inv > 0 && Math.floor(s.t * 14) % 2)) {
      FX.glow(ctx, s.x, PY + 11, 20, "#ff3d8b", 0.45); // Unterbodenlicht
      FX.car(ctx, s.x, PY, "#ff3d8b", "sport", s.tilt);
      if (festive) {
        // Weihnachtsmütze auf dem Dach (von oben gesehen)
        FX.rr(ctx, s.x - 3, PY + 9, 6, 5, 2, "#e3122f");
        FX.rr(ctx, s.x - 4, PY + 13, 8, 2, 1, "#ffffff");
        FX.dot(ctx, s.x + 2.5, PY + 9, 1.4, "#ffffff");
      } else if (silvester) {
        // Goldener Partyhut
        FX.dot(ctx, s.x, PY + 12.5, 3.4, "#ffd34d");
        FX.dot(ctx, s.x, PY + 12.5, 2, "#ff3d8b");
        FX.dot(ctx, s.x, PY + 12.5, 0.9, "#ffffff");
      }
    }
    FX.sparks(ctx, s);

    // Schild über der Strasse, wo der nächste Stadtteil beginnt
    if (tile >= 0 && districtAt(tile + 1) !== districtAt(tile) && off < H + 10) {
      FX.rr(ctx, ROAD_L - 6, off - 9, ROAD_R - ROAD_L + 12, 18, 3, "rgba(12,7,26,0.88)");
      ctx.strokeStyle = "#3ddcff";
      ctx.lineWidth = 1;
      ctx.stroke();
      FX.text(ctx, DISTRICTS[districtAt(tile + 1)], W / 2, off + 4.5, 12, "#ffffff");
    }
    if (heli) {
      ctx.save();
      ctx.translate(heli.x, heli.y - 30);
      FX.rr(ctx, -4, -8, 8, 15, 4, "#1c2444");
      FX.rr(ctx, -1, 6, 2, 14, 1, "#1c2444");
      FX.rr(ctx, -4, 18, 8, 2, 1, "#1c2444");
      FX.dot(ctx, 0, -4, 2.4, "#7fb4ff");
      ctx.rotate(s.t * 22);
      px(-19, -0.7, 38, 1.4, "rgba(230,240,255,0.55)");
      px(-0.7, -19, 1.4, 38, "rgba(230,240,255,0.55)");
      ctx.restore();
      FX.glow(ctx, heli.x, heli.y - 12, 6, Math.floor(s.t * 6) % 2 ? "#ff2a4a" : "#3d8bff", 0.9);
    }
    if (festive) snow();
    else if (silvester) fireworks();
    for (const f of s.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 3);
      FX.text(ctx, f.text, f.x, f.y - (0.9 - f.life) * 26, 11, f.col);
      ctx.globalAlpha = 1;
    }
    if (blocks.some((c) => c.y < 60) && Math.floor(s.t * 6) % 2) FX.text(ctx, "! STRASSENSPERRE !", W / 2, 76, 13, "#ff5470");
    if (s.nitro > 0) {
      FX.rr(ctx, 56, H - 12, 80, 5, 2.5, "rgba(10,6,18,0.7)");
      FX.rr(ctx, 56, H - 12, Math.max(5, (80 * s.nitro) / 2.6), 5, 2.5, "#3ddcff");
    }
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
        FX.dot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.3, k % 3 ? col : "#ffffff");
      }
    }
    ctx.globalAlpha = 1;
  }
  function snow() {
    for (let i = 0; i < 46; i++) {
      const speed = 26 + (i % 5) * 9;
      const x = (i * 53 + Math.sin(s.t * 1.3 + i) * 4 + W) % W;
      const y = (i * 97 + s.t * speed + s.dist * 0.12) % H; // fällt schneller, je schneller man fährt
      FX.dot(ctx, x, y, i % 4 ? 0.7 : 1.2, "rgba(255,255,255,0.85)");
    }
  }

  function hud() {
    const m = metres();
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
      ui.overText.textContent = `${metres()} m bisher`;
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
      const m = metres();
      if (m > s.best) saveBest((s.best = m));
    }
    cancelAnimationFrame(raf);
    raf = 0;
    releaseKeys();
  }

  function init() {
    const dlg = document.getElementById("game-dialog");
    canvas = document.getElementById("game-canvas");
    if (!dlg || !canvas || !FX) return;
    canvas.width = W * FX.SCALE;
    canvas.height = H * FX.SCALE;
    ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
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
