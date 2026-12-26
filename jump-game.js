"use strict";

// Viertes Mini-Spiel im GTA-6-Bereich: «Neon Jump» – Jump and Run in drei Leveln (Promenade,
// Dächer, Hafen). Laufen, springen, Münzen sammeln, Polizisten und Drohnen auf den Kopf springen,
// am Ende wartet der Helikopter. Fünf Leben, Kontrollpunkte unterwegs.
// Dialog, Steuerung und Rekord: arcade.js
const JumpGame = (() => {
  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);
  const T = 16;
  const ROWS = 17;
  const W = 208;
  const H = ROWS * T;
  const RUN = 98;
  const JUMP = 335;
  const GRAVITY = 900;
  const PW = 10;
  const PH = 20;

  // Ein Level besteht aus Abschnitten: w Breite, h Bodenhöhe in Feldern (0 = Abgrund), dazu mit
  // Position im Abschnitt: p Plattformen [x, Höhe, Länge], c Münzen [x, Höhe, Anzahl], b Kisten,
  // s Stacheln, j Sprungfedern, e Polizisten, d Drohnen [x, Höhe], f Kontrollpunkt, l Zusatzleben [x, Höhe]
  const LEVELS = [
    {
      name: "PROMENADE", sky: ["#2a0f56", "#b8327f", "#ff9a5a"], sun: "#ffe06a", far: "#3a1a63", near: "#1f0f3f", ground: "#5a2f7a", top: "#ff7ab8", sea: "#7a2a86",
      parts: [
        { w: 10, h: 3, c: [[6, 4, 3]] },
        { w: 8, h: 3, b: [3], c: [[2, 6, 3]] },
        { w: 2, h: 0, c: [[0, 6, 2]] },
        { w: 11, h: 3, e: [6], c: [[3, 4, 3]] },
        { w: 9, h: 4, p: [[3, 7, 4]], c: [[3, 8, 4]] },
        { w: 3, h: 0, c: [[0, 7, 3]] },
        { w: 10, h: 3, f: 1, b: [5], c: [[4, 6, 3]] },
        { w: 11, h: 3, e: [6], c: [[2, 4, 3]] },
        { w: 8, h: 3, j: [2], p: [[4, 9, 4]], c: [[4, 10, 4]], l: [6, 11] },
        { w: 3, h: 0, c: [[0, 6, 3]] },
        { w: 10, h: 4, s: [5], c: [[4, 7, 3]] },
        { w: 14, h: 3, c: [[2, 4, 6]] },
      ],
    },
    {
      name: "DÄCHER", sky: ["#0d0b33", "#4a1f8a", "#ff4f8b"], sun: "#ff7ab8", far: "#2a1a63", near: "#120a33", ground: "#2f2a5e", top: "#3ddcff", sea: "#1a1048",
      parts: [
        { w: 9, h: 5, c: [[5, 6, 3]] },
        { w: 2, h: 0 },
        { w: 9, h: 6, e: [5], c: [[2, 7, 3]] },
        { w: 3, h: 0, c: [[0, 9, 3]] },
        { w: 14, h: 5, b: [3], s: [8], c: [[2, 8, 3]] },
        { w: 10, h: 0, p: [[1, 5, 4], [6, 6, 3]], c: [[1, 6, 4], [6, 7, 3]] },
        { w: 10, h: 5, f: 1, d: [[7, 7]], c: [[4, 6, 3]] },
        { w: 2, h: 0 },
        { w: 9, h: 3, j: [7], e: [4], c: [[1, 4, 3]] },
        { w: 9, h: 8, c: [[2, 9, 5]], l: [7, 9] },
        { w: 3, h: 0, c: [[0, 11, 3]] },
        { w: 12, h: 6, e: [7], c: [[2, 7, 3]] },
        { w: 10, h: 0, p: [[1, 6, 4], [6, 5, 4]], c: [[1, 7, 4], [6, 6, 4]] },
        { w: 14, h: 5, b: [3], c: [[2, 8, 3], [6, 6, 4]] },
      ],
    },
    {
      name: "HAFEN", sky: ["#03121f", "#0d4a63", "#3ddcc8"], sun: "#e8fff6", far: "#0f3450", near: "#071d30", ground: "#1f4a5a", top: "#ffd34d", sea: "#0a5a6a",
      parts: [
        { w: 9, h: 3, c: [[5, 4, 3]] },
        { w: 9, h: 3, b: [2, 6], e: [4], c: [[1, 6, 3]] },
        { w: 3, h: 0, c: [[0, 6, 3]] },
        { w: 9, h: 4, d: [[5, 6]], c: [[2, 5, 3]] },
        { w: 15, h: 0, p: [[1, 4, 4], [6, 5, 4], [11, 4, 4]], c: [[1, 5, 4], [6, 6, 4], [11, 5, 4]] },
        { w: 10, h: 3, f: 1, s: [5, 6], c: [[4, 7, 4]] },
        { w: 10, h: 3, e: [3, 7], p: [[3, 6, 5]], c: [[3, 7, 5]], l: [5, 8] },
        { w: 2, h: 0 },
        { w: 12, h: 4, b: [3], d: [[9, 6]], c: [[3, 7, 3]] },
        { w: 7, h: 3, j: [5], c: [[1, 4, 3]] },
        { w: 8, h: 8, f: 1, e: [5], c: [[2, 9, 3]] },
        { w: 10, h: 0, p: [[1, 7, 4], [6, 6, 4]], c: [[1, 8, 4], [6, 7, 4]] },
        { w: 13, h: 4, s: [7], c: [[6, 7, 3]] },
        { w: 3, h: 0, c: [[0, 7, 3]] },
        { w: 17, h: 3, e: [8], c: [[3, 4, 3], [7, 7, 4]] },
      ],
    },
  ];

  const topOf = (height) => H - height * T; // Bildzeile der Oberkante bei dieser Höhe

  function build(n) {
    const def = LEVELS[n];
    const m = { w: 0, ground: [], solid: new Set(), planks: [], coins: [], spikes: [], springs: [], foes: [], flags: [], hearts: [] };
    for (const q of def.parts) {
      const x0 = m.w;
      const X = (x) => (x0 + x) * T;
      for (let i = 0; i < q.w; i++) {
        m.ground.push(q.h);
        for (let k = 0; k < q.h; k++) m.solid.add((x0 + i) * 100 + (ROWS - 1 - k));
      }
      for (const [x, h, len] of q.p || []) m.planks.push({ x: X(x), y: topOf(h), w: len * T });
      for (const [x, h, len] of q.c || []) for (let i = 0; i < len; i++) m.coins.push({ x: X(x + i) + 8, y: topOf(h) - 8 });
      for (const x of q.b || []) m.solid.add((x0 + x) * 100 + (ROWS - 1 - q.h));
      for (const x of q.s || []) m.spikes.push({ x: X(x), y: topOf(q.h) - 8 });
      for (const x of q.j || []) m.springs.push({ x: X(x), y: topOf(q.h) - 8, t: 0 });
      for (const x of q.e || []) m.foes.push({ kind: "cop", x0: X(x) + 3, x: X(x) + 3, y: topOf(q.h) - 18, w: 10, h: 18, v: -24, dead: 0 });
      for (const [x, h] of q.d || []) m.foes.push({ kind: "drone", x: X(x), y: topOf(h) - 12, y0: topOf(h) - 12, w: 16, h: 9, v: 0, dead: 0 });
      if (q.f !== undefined) m.flags.push({ x: X(q.f) + 6, y: topOf(q.h), on: false });
      if (q.l) m.hearts.push({ x: X(q.l[0]) + 8, y: topOf(q.l[1]) - 8 });
      m.w += q.w;
    }
    m.goal = (m.w - 5) * T; // hier wartet der Helikopter
    return m;
  }

  const solidAt = (m, x, y) => {
    const c = Math.floor(x / T);
    if (c < 0 || c >= m.w) return true; // Rand des Levels
    return y >= 0 && m.solid.has(c * 100 + Math.floor(y / T));
  };

  function fresh() {
    const s = { t: 0, level: 0, lives: 5, score: 0, coins: 0, done: false, won: false, sparks: [] };
    loadLevel(s);
    return s;
  }

  function loadLevel(s) {
    s.m = build(s.level);
    s.spawn = { x: 2 * T, y: topOf(s.m.ground[0]) - PH };
    s.msg = `LEVEL ${s.level + 1}: ${LEVELS[s.level].name}`;
    s.wait = 1.4;
    respawn(s);
    s.cam = 0;
  }

  function respawn(s) {
    s.p = { x: s.spawn.x, y: s.spawn.y, vx: 0, vy: 0, ground: true, face: 1, coyote: 0, want: 0, boost: false };
    s.inv = 1.5;
  }

  function burst(s, x, y, col, n = 8) {
    for (let i = 0; i < n; i++) s.sparks.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 140, life: 0.5, col });
  }

  function lose(s, fell) {
    s.lives--;
    burst(s, s.p.x + 5, Math.min(s.p.y + 8, H - 6), "#ff5470", 12);
    if (s.lives <= 0) {
      s.done = true;
      return;
    }
    sound("hit");
    if (fell) {
      respawn(s);
      s.wait = 0.5;
      s.msg = "";
    } else {
      s.inv = 1.8;
      s.p.vy = -170;
      s.p.vx = -s.p.face * 90;
    }
  }

  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  function step(s, dt, input) {
    s.t += dt;
    for (const q of s.sparks) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 420 * dt;
      q.life -= dt;
    }
    s.sparks = s.sparks.filter((q) => q.life > 0);
    if (s.wait > 0) {
      s.wait -= dt;
      input.jump = false;
      return;
    }
    // In kleinen Schritten rechnen, damit bei tiefer Bildrate niemand durch den Boden fällt
    for (let left = dt; left > 1e-6 && !s.done && !(s.wait > 0); left -= 1 / 120) tick(s, Math.min(left, 1 / 120), input);
    const ahead = Math.max(0, Math.min(s.m.w * T - W, s.p.x - W * 0.38));
    s.cam += (ahead - s.cam) * Math.min(1, 10 * dt);
  }

  function tick(s, dt, input) {
    const { p, m } = s;
    s.inv = Math.max(0, s.inv - dt);

    // Laufen
    const dir = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
    const change = (p.ground ? 900 : 620) * dt;
    p.vx += Math.max(-change, Math.min(change, dir * RUN - p.vx));
    if (dir) p.face = dir;

    // Springen: verzeiht etwas zu frühes und etwas zu spätes Drücken; kurz tippen = kleiner Sprung
    if (input.jump) {
      p.want = 0.13;
      input.jump = false;
    }
    p.want -= dt;
    p.coyote = p.ground ? 0.1 : p.coyote - dt;
    if (p.want > 0 && p.coyote > 0) {
      p.vy = -JUMP;
      p.want = p.coyote = 0;
      p.ground = false;
      p.boost = false;
      sound("jump");
    }
    if (p.vy < -130 && !p.boost && !input.held.jump && !input.held.up) p.vy = -130;
    p.vy = Math.min(330, p.vy + GRAVITY * dt);

    // Seitwärts, dann senkrecht bewegen und jeweils an festen Feldern anhalten
    const blocked = (x, y) => [0, PH / 2, PH - 0.01].some((o) => solidAt(m, x, y + o) || solidAt(m, x + PW - 0.01, y + o));
    const nx = p.x + p.vx * dt;
    if (blocked(nx, p.y)) p.vx = 0;
    else p.x = nx;
    const foot = p.y + PH;
    let ny = p.y + p.vy * dt;
    p.ground = false;
    if (blocked(p.x, ny)) {
      if (p.vy > 0) {
        ny = Math.floor((ny + PH) / T) * T - PH;
        p.ground = true;
      } else ny = p.y;
      p.vy = 0;
    } else if (p.vy >= 0) {
      // Plattformen tragen nur von oben
      const plank = m.planks.find((q) => foot <= q.y + 0.01 && ny + PH >= q.y && p.x + PW > q.x && p.x < q.x + q.w);
      if (plank) {
        ny = plank.y - PH;
        p.vy = 0;
        p.ground = true;
      }
    }
    p.y = ny;
    if (p.y > H + 10) return lose(s, true);

    const me = { x: p.x, y: p.y, w: PW, h: PH };
    m.coins = m.coins.filter((c) => {
      if (Math.abs(c.x - p.x - PW / 2) > 11 || Math.abs(c.y - p.y - PH / 2) > 15) return true;
      s.coins++;
      sound("coin");
      s.score += 10;
      return false;
    });
    m.hearts = m.hearts.filter((h) => {
      if (Math.abs(h.x - p.x - PW / 2) > 12 || Math.abs(h.y - p.y - PH / 2) > 16) return true;
      s.lives = Math.min(9, s.lives + 1);
      sound("power");
      burst(s, h.x, h.y, "#ff3d8b");
      return false;
    });
    for (const f of m.flags) if (!f.on && p.x >= f.x) {
      f.on = true;
      sound("power");
      s.spawn = { x: f.x, y: f.y - PH };
      burst(s, f.x, f.y - 24, "#5affc8");
    }
    for (const j of m.springs) {
      j.t = Math.max(0, j.t - dt);
      if (p.vy >= 0 && hit(me, { x: j.x + 1, y: j.y, w: 14, h: 8 })) {
        p.vy = -470;
        sound("jump");
        p.boost = true;
        j.t = 0.25;
      }
    }

    for (const f of m.foes) {
      if (f.dead) {
        f.dead += dt;
        f.y += 160 * dt;
        continue;
      }
      if (f.kind === "cop") {
        const x = f.x + f.v * dt;
        const edge = f.v > 0 ? x + f.w : x;
        // kehrt an Kisten und Abgründen um und bleibt in seinem Revier, damit Landestellen frei sind
        if (Math.abs(x - f.x0) > 26 || solidAt(m, edge, f.y + f.h - 4) || !solidAt(m, edge, f.y + f.h + 4)) f.v = -f.v;
        else f.x = x;
      } else f.y = f.y0 + Math.sin(s.t * 2) * 10;
      if (!hit(me, f)) continue;
      if (p.vy > 0 && p.y + PH < f.y + f.h * 0.7) {
        f.dead = 0.01;
        s.score += 100;
        sound("clear");
        p.vy = -230;
        p.boost = true;
        burst(s, f.x + 5, f.y, "#3ddcff");
      } else if (s.inv <= 0) return lose(s, false);
    }
    m.foes = m.foes.filter((f) => f.dead < 1);
    if (s.inv <= 0 && m.spikes.some((q) => hit(me, { x: q.x + 3, y: q.y + 2, w: 10, h: 6 }))) return lose(s, false);

    if (p.x > m.goal) {
      s.score += 300;
      if (s.level === LEVELS.length - 1) {
        s.score += s.lives * 100;
        s.won = s.done = true;
      } else {
        s.level++;
        sound("win");
        loadLevel(s);
      }
    }
  }

  // ---------- Zeichnen ----------

  const drawn = {};
  // Himmel mit Sonne und zwei Häuserreihen, je einmal vorgezeichnet; die Reihen wiederholen sich alle 416 Punkte
  function scenery(n) {
    if (drawn[n]) return drawn[n];
    const def = LEVELS[n];
    const layer = (w, paint) => {
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = H;
      paint(cv.getContext("2d"));
      return cv;
    };
    let seed = 21 + n * 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sky = layer(W, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, H * 0.85);
      def.sky.forEach((c, i) => grad.addColorStop(i / 2, c));
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(255,255,255,0.7)";
      for (let i = 0; i < 40; i++) g.fillRect(Math.floor(r() * W), Math.floor(r() * 90), 1, 1);
      g.save();
      g.beginPath();
      g.arc(W / 2 + 20, 122, 42, 0, 7);
      g.clip();
      g.fillStyle = def.sun;
      g.fillRect(0, 0, W, H);
      g.fillStyle = def.sky[1];
      for (let i = 0; i < 6; i++) g.fillRect(0, 118 + i * 8, W, 1 + i);
      g.restore();
    });
    const houses = (col, base, tall, light) => layer(416, (g) => {
      for (let x = 0; x < 416; ) {
        const w = Math.min(416 - x, 22 + Math.floor(r() * 24));
        const h = tall * (0.4 + r() * 0.6);
        const y = Math.round(base - h);
        g.fillStyle = col;
        g.fillRect(x, y, w - 2, H - y);
        g.fillStyle = light;
        for (let yy = y + 5; yy < H; yy += 8) for (let xx = x + 4; xx < x + w - 7; xx += 6) if (r() > 0.6) g.fillRect(xx, yy, 2, 3);
        x += w;
      }
    });
    return (drawn[n] = { sky, far: houses(def.far, 190, 80, "rgba(255,211,77,0.35)"), near: houses(def.near, 225, 90, "rgba(255,211,77,0.6)") });
  }

  function draw(ctx, s, calm) {
    const def = LEVELS[s.level];
    const { m, p } = s;
    const cam = Math.round(s.cam);
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const blink = (hz) => Math.floor(s.t * hz) % 2 === 0;
    const bg = scenery(s.level);
    ctx.drawImage(bg.sky, 0, 0);
    for (const [img, k] of [[bg.far, 0.2], [bg.near, 0.45]]) {
      const off = Math.round(calm ? 0 : cam * k) % 416;
      ctx.drawImage(img, -off, 0);
      ctx.drawImage(img, 416 - off, 0);
    }

    ctx.save();
    ctx.translate(-cam, 0);
    const c0 = Math.floor(cam / T);
    for (let c = c0; c <= c0 + W / T + 1 && c < m.w; c++) {
      const h = m.ground[c];
      const x = c * T;
      if (!h) {
        px(x, H - 14, T, 14, def.sea);
        px(x + ((Math.floor(s.t * 6) + c * 5) % 12), H - 12, 5, 1, "rgba(255,255,255,0.5)");
        continue;
      }
      const y = topOf(h);
      px(x, y, T, H - y, def.ground);
      for (let yy = y + 9; yy < H; yy += 12) px(x + ((yy + c * 5) % 9), yy, 5, 2, "rgba(0,0,0,0.25)");
      px(x, y, T, 3, def.top);
      px(x, y + 3, T, 1, "rgba(0,0,0,0.35)");
      if (c % 7 === 3 && m.solid.has(c * 100 + ROWS - 1 - h) === false) {
        // Palme im Hintergrund
        px(x + 7, y - 34, 2, 34, "#4a2a5e");
        for (const [dx, dy, w] of [[-7, -36, 9], [-10, -33, 6], [8, -36, 9], [14, -33, 6], [0, -39, 14]]) px(x + dx, y + dy, w, 3, "#1f7a52");
      }
      if (m.solid.has(c * 100 + ROWS - 1 - h)) {
        // Kiste
        px(x, y - T, T, T, "#c98a3a");
        px(x + 2, y - T + 2, T - 4, T - 4, "#8a5a22");
        for (let i = 0; i < 6; i++) px(x + 2 + i * 2, y - T + 2 + i * 2, 2, 2, "#c98a3a");
      }
    }
    for (const q of m.planks) {
      px(q.x, q.y, q.w, 5, def.top);
      px(q.x, q.y + 5, q.w, 2, "rgba(0,0,0,0.5)");
      for (let x = q.x + 4; x < q.x + q.w; x += 8) px(x, q.y + 2, 3, 1, "#ffffff");
    }
    for (const q of m.spikes) for (let i = 0; i < 4; i++) {
      px(q.x + i * 4 + 1, q.y, 1, 3, "#ffffff");
      px(q.x + i * 4, q.y + 3, 3, 5, "#ff5470");
    }
    for (const j of m.springs) {
      const up = j.t > 0 ? 5 : 0;
      px(j.x + 4, j.y + 3 - up, 8, 5 + up, "#8f9bb8");
      px(j.x + 1, j.y - up, 14, 3, "#5affc8");
    }
    for (const f of m.flags) {
      px(f.x, f.y - 30, 2, 30, "#e8f1ff");
      px(f.x + 2, f.y - 30, 11, 8, f.on ? "#5affc8" : "#7d8ca6");
    }
    for (const c of m.coins) {
      const w = [8, 6, 2, 6][Math.floor(s.t * 7 + c.x / T) % 4];
      px(c.x - w / 2 - 1, c.y - 5, w + 2, 10, "#1a0a24"); // Rand, damit sie sich von hellen Fenstern abhebt
      px(c.x - w / 2, c.y - 4, w, 8, "#ffd34d");
      if (w > 4) px(c.x - 1, c.y - 2, 2, 4, "#a86a00");
    }
    for (const h of m.hearts) {
      const y = h.y + Math.sin(s.t * 4) * 2;
      px(h.x - 5, y - 4, 4, 4, "#ff3d8b");
      px(h.x + 1, y - 4, 4, 4, "#ff3d8b");
      px(h.x - 5, y - 2, 10, 4, "#ff3d8b");
      px(h.x - 3, y + 2, 6, 2, "#ff3d8b");
      px(h.x - 1, y + 4, 2, 1, "#ff3d8b");
    }

    // Helikopter am Ziel
    const hx = m.goal + 14;
    const hy = topOf(m.ground[m.w - 3]) - 34 + Math.sin(s.t * 3) * 2;
    px(hx, hy + 8, 26, 14, "#ff3d8b");
    px(hx + 18, hy + 10, 7, 6, "#bff4ff");
    px(hx - 16, hy + 11, 16, 4, "#ff3d8b");
    px(hx - 18, hy + 5, 3, 10, "#ffd34d");
    px(hx + 11, hy + 3, 3, 5, "#0a0612");
    px(blink(12) ? hx - 10 : hx + 4, hy + 1, blink(12) ? 45 : 17, 2, "#e8f1ff");
    px(hx + 2, hy + 25, 24, 2, "#0a0612");

    for (const f of m.foes) {
      if (f.kind === "drone") {
        px(f.x + 3, f.y + 3, 10, 5, "#24304a");
        px(f.x + 6, f.y + 5, 4, 3, blink(5) ? "#ff2a4a" : "#3d8bff");
        px(f.x + (blink(14) ? 0 : 2), f.y, blink(14) ? 6 : 2, 1, "#e8f1ff");
        px(f.x + (blink(14) ? 10 : 12), f.y, blink(14) ? 6 : 2, 1, "#e8f1ff");
        continue;
      }
      const foot = blink(6) ? 1 : 0;
      px(f.x + 1, f.y + 14, 3, 4 - foot, "#0a0612");
      px(f.x + 6, f.y + 14, 3, 3 + foot, "#0a0612");
      px(f.x, f.y + 7, 10, 7, "#2f6bff");
      px(f.x + 4, f.y + 8, 2, 2, "#ffd34d");
      px(f.x + 2, f.y + 2, 6, 5, "#f0c8a0");
      px(f.x + (f.v > 0 ? 6 : 2), f.y + 4, 1, 1, "#0a0612");
      px(f.x + 1, f.y, 8, 2, "#16225a");
      px(f.x + 4, f.y - 2, 2, 2, blink(5) ? "#ff2a4a" : "#3d8bff");
    }

    // Held: pinkes Hemd, Kappe, Beine im Laufschritt
    if (!(s.inv > 0 && !(s.wait > 0) && blink(12))) {
      const { x, y } = p;
      const running = p.ground && Math.abs(p.vx) > 20;
      const k = running && blink(9) ? 2 : 0;
      px(x + 1, y + 15, 3, p.ground ? 5 - k : 3, "#2a4a9a");
      px(x + 6, y + 15, 3, p.ground ? 3 + k : 5, "#2a4a9a");
      px(x, y + 8, 10, 7, "#ff3d8b");
      px(x + 2, y + 9, 1, 5, "#ffd34d");
      px(x + 7, y + 9, 1, 5, "#ffd34d");
      px(x + 2, y + 2, 6, 6, "#e0a878");
      px(x + (p.face > 0 ? 5 : 3), y + 4, 2, 1, "#0a0612");
      px(x + 1, y, 8, 3, "#ffffff");
      px(p.face > 0 ? x + 8 : x - 2, y + 2, 4, 1, "#ffffff");
    }
    for (const q of s.sparks) px(q.x, q.y, 2, 2, q.col);
    ctx.restore();

    // Fortschritt bis zum Helikopter
    px(10, 6, W - 20, 2, "rgba(255,255,255,0.25)");
    px(10, 6, Math.round((W - 20) * Math.min(1, p.x / m.goal)), 2, "#5affc8");
    if (s.wait > 0 && s.msg) {
      px(0, 88, W, 26, "rgba(10,6,18,0.85)");
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(s.msg, W / 2, 105);
    }
  }

  const game = {
    id: "jump", name: "Neon Jump", w: W, h: H, accent: "#ffb13d", pad: true,
    intro: ["Lauf und spring bis zum Helikopter! Drei Level: Promenade, Dächer, Hafen.", "Polizisten und Drohnen schaltest du aus, indem du ihnen auf den Kopf springst."],
    keys: ["◀ ▶ laufen, ▲ springen (lang drücken = höher)", "Tastatur: Pfeile / WASD, Leertaste · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`♥ ${Math.max(0, s.lives)}  LEVEL ${s.level + 1}`, `${s.score} $`],
    end: (s) => (s.won ? ["ENTKOMMEN!", `Alle drei Level geschafft, ${s.coins} Münzen gesammelt.`] : ["ERWISCHT!", `Level ${s.level + 1} (${LEVELS[s.level].name}), ${s.coins} Münzen gesammelt.`]),
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, LEVELS, solidAt };
})();

if (typeof module !== "undefined") module.exports = JumpGame;
