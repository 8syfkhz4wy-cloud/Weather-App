"use strict";

// Viertes Mini-Spiel im GTA-6-Bereich: «Neon Jump» – Jump and Run in vier Leveln (Promenade,
// Dächer, Hafen, Casino). Laufen, springen (in der Luft noch ein zweites Mal), Münzen sammeln, Polizisten und Drohnen auf den Kopf springen,
// am Ende wartet der Helikopter. Fünf Leben, Kontrollpunkte unterwegs,
// alle 50 Münzen ein Zusatzleben.
// Dialog, Steuerung und Rekord: arcade.js
const JumpGame = (() => {
  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);
  const FX = typeof Arcade !== "undefined" ? Arcade.fx : null;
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
  // Position im Abschnitt: p Plattformen [x, Höhe, Länge, fährt so viele Felder hin und her], c Münzen [x, Höhe, Anzahl], b Kisten,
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
    {
      name: "CASINO", sky: ["#12041f", "#5a0f5a", "#ff8a3d"], sun: "#ffd34d", far: "#3a1050", near: "#1c0730", ground: "#4a1a52", top: "#c77dff", sea: "#3a0f5a",
      parts: [
        { w: 10, h: 3, c: [[5, 4, 4]] },
        { w: 6, h: 0, p: [[1.5, 4, 3, 1]], c: [[1, 6, 4]] },
        { w: 11, h: 4, e: [7], c: [[2, 5, 3]] },
        { w: 8, h: 4, b: [3], c: [[2, 7, 3]] },
        { w: 11, h: 0, p: [[1, 5, 3], [5.5, 5, 3, 1]], c: [[1, 6, 3], [5, 7, 4]] },
        { w: 10, h: 4, f: 1, d: [[7, 6]], c: [[3, 5, 3]] },
        { w: 8, h: 4, j: [5], c: [[1, 5, 3]] },
        { w: 9, h: 9, e: [5], c: [[2, 10, 3]], l: [7, 11] },
        { w: 3, h: 0, c: [[0, 11, 3]] },
        { w: 10, h: 6, s: [6], c: [[5, 9, 3]] },
        { w: 6, h: 0, p: [[1.5, 6, 3, 1]], c: [[1, 8, 4]] },
        { w: 11, h: 5, f: 1, e: [7], p: [[4, 9, 4]], c: [[4, 10, 4]] },
        { w: 2, h: 0 },
        { w: 16, h: 3, c: [[2, 4, 4], [7, 6, 3]] },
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
      for (const [x, h, len, way] of q.p || []) m.planks.push({ x: X(x), x0: X(x), y: topOf(h), w: len * T, way: (way || 0) * T });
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
    const s = { t: 0, level: 0, lives: 5, score: 0, coins: 0, done: false, won: false, sparks: [], floats: [], shake: 0 };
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
    s.p = { x: s.spawn.x, y: s.spawn.y, vx: 0, vy: 0, ground: true, face: 1, coyote: 0, want: 0, boost: false, air: 1, on: null, squash: 0, stride: 0 };
    s.inv = 1.5;
  }

  function burst(s, x, y, col, n = 8) {
    for (let i = 0; i < n; i++) s.sparks.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 140, life: 0.5, col });
  }

  function lose(s, fell) {
    s.lives--;
    burst(s, s.p.x + 5, Math.min(s.p.y + 8, H - 6), "#ff5470", 12);
    s.shake = 0.3;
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
    if (FX) FX.age(s, dt, 420);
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
      // Doppelsprung, ausser die Landung steht kurz bevor (dann gilt der Druck für den nächsten Sprung)
      const under = p.y + PH + 14;
      const landing = p.vy > 0 && (solidAt(m, p.x, under) || solidAt(m, p.x + PW, under) || m.planks.some((q) => q.y >= p.y + PH - 1 && q.y <= under && p.x + PW > q.x && p.x < q.x + q.w));
      if (!p.ground && p.coyote <= 0 && p.air > 0 && !landing) {
        p.air--;
        p.want = 0;
        p.vy = -JUMP * 0.86;
        p.boost = false;
        p.flip = 0.35;
        sound("jump");
        for (let i = 0; i < 8; i++) s.sparks.push({ x: p.x + i * 1.4, y: p.y + PH, vx: (i - 3.5) * 22, vy: 40, life: 0.3, col: "#8ff0ff" });
      }
    }
    p.flip = Math.max(0, (p.flip || 0) - dt);
    p.squash = Math.max(0, p.squash - dt);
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
    // Fahrende Plattformen nehmen mit, wer darauf steht
    for (const q of m.planks) if (q.way) {
      const x = q.x0 + Math.sin(s.t * 1.1) * q.way;
      if (p.on === q && !blocked(p.x + x - q.x, p.y - 0.5)) p.x += x - q.x;
      q.x = x;
    }
    p.on = null;
    const foot = p.y + PH;
    const fallen = p.vy;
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
        p.on = plank;
      }
    }
    p.y = ny;
    if (p.ground) {
      p.air = 1;
      p.stride += Math.abs(p.vx) * dt;
      if (fallen > 180) {
        p.squash = 0.14; // federt in die Knie, etwas Staub
        for (const k of [-1, 1]) s.sparks.push({ x: p.x + 5, y: p.y + PH - 1, vx: k * 45, vy: -20, life: 0.3, col: "#d9cdf2" });
      }
    }
    if (p.y > H + 10) return lose(s, true);

    const me = { x: p.x, y: p.y, w: PW, h: PH };
    m.coins = m.coins.filter((c) => {
      if (Math.abs(c.x - p.x - PW / 2) > 11 || Math.abs(c.y - p.y - PH / 2) > 15) return true;
      s.coins++;
      sound("coin");
      s.score += 10;
      burst(s, c.x, c.y, "#ffe48a", 4);
      if (s.coins % 50 === 0) {
        s.lives = Math.min(9, s.lives + 1);
        sound("power");
        s.floats.push({ text: "50 MÜNZEN: +1 ♥", x: c.x, y: c.y - 8, life: 1.4, col: "#ff8fc3" });
      }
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
        p.air = 1;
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
        s.floats.push({ text: "+100", x: f.x + 5, y: f.y - 4, life: 0.9, col: "#8ff0ff" });
        p.vy = -230;
        p.air = 1;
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

  // Himmel mit Sonne und zwei Häuserreihen, je einmal vorgezeichnet; die Reihen wiederholen sich alle 416 Punkte
  function scenery(n) {
    const def = LEVELS[n];
    let seed = 21 + n * 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sky = FX.backdrop("jump-sky", n, W, H, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, H * 0.85);
      def.sky.forEach((c, i) => grad.addColorStop(i / 2, c));
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 80; i++) FX.dot(g, r() * W, r() * 105, 0.25 + r() * 0.55, `rgba(255,255,255,${0.3 + r() * 0.7})`);
      const sx = W / 2 + 20;
      FX.glow(g, sx, 122, 105, def.sun, 0.55);
      g.save();
      g.beginPath();
      g.arc(sx, 122, 43, 0, 7);
      g.clip();
      const sun = g.createLinearGradient(0, 80, 0, 166);
      sun.addColorStop(0, FX.shade(def.sun, 0.45));
      sun.addColorStop(1, def.sky[2]);
      g.fillStyle = sun;
      g.fillRect(0, 0, W, H);
      g.fillStyle = def.sky[1];
      for (let i = 0; i < 6; i++) g.fillRect(0, 118 + i * 8, W, 1 + i * 0.9);
      g.restore();
      // Wolkenbänder
      for (let i = 0; i < 9; i++) {
        const y = 50 + r() * 100;
        const w = 40 + r() * 70;
        FX.rr(g, r() * W - 30, y, w, 1.6 + r() * 3, 2.4, i % 2 ? "rgba(255,255,255,0.09)" : "rgba(20,6,40,0.16)");
      }
    }, 4);
    const houses = (group, col, base, tall, light) => FX.backdrop(group, n, 416, H, (g) => {
      for (let x = 0; x < 416; ) {
        const w = Math.min(416 - x, 20 + r() * 24);
        const h = tall * (0.4 + r() * 0.6);
        const y = base - h;
        const body = g.createLinearGradient(0, y, 0, base);
        body.addColorStop(0, FX.shade(col, 0.1));
        body.addColorStop(1, FX.shade(col, -0.3));
        g.fillStyle = body;
        g.fillRect(x, y, w - 1.5, H - y);
        const style = r();
        if (style < 0.3) FX.rr(g, x + w * 0.2, y - 5, w * 0.6, 8, 1, FX.shade(col, 0.05));
        else if (style < 0.5) {
          g.fillRect(x + w / 2, y - 12, 0.9, 12);
          FX.glow(g, x + w / 2 + 0.4, y - 12, 4, "#ff2a4a", 1);
        } else if (style < 0.62 && tall > 85) {
          // Leuchtreklame an der Kante
          const neon = [def.top, def.sun, "#ff3d8b"][Math.floor(r() * 3)];
          g.save();
          g.shadowColor = neon;
          g.shadowBlur = 10;
          FX.rr(g, x + 1, y + 6, 1.4, Math.min(44, h - 10), 0.7, neon);
          g.restore();
        }
        for (let yy = y + 5; yy < H; yy += 7) for (let xx = x + 4; xx < x + w - 5; xx += 5) if (r() > 0.58) {
          g.fillStyle = `rgba(${r() > 0.2 ? "255,214,120" : "140,230,255"},${light * (0.4 + r() * 0.6)})`;
          g.fillRect(xx, yy, 2, 3);
        }
        x += w;
      }
      // Dunst über dem Boden
      const haze = g.createLinearGradient(0, base - 60, 0, H);
      haze.addColorStop(0, `${def.sky[1]}00`);
      haze.addColorStop(1, `${def.sky[1]}88`);
      g.fillStyle = haze;
      g.fillRect(0, base - 60, 416, H - base + 60);
    }, 3);
    return { sky, far: houses("jump-far", def.far, 190, 80, 0.5), near: houses("jump-near", def.near, 225, 90, 0.85) };
  }

  // Boden als fortlaufendes Muster, 64 Punkte breit
  const groundArt = (n) => FX.backdrop("jump-ground", n, 64, H, (g) => {
    const def = LEVELS[n];
    const body = g.createLinearGradient(0, 0, 0, 110);
    body.addColorStop(0, FX.shade(def.ground, 0.12));
    body.addColorStop(1, FX.shade(def.ground, -0.6));
    g.fillStyle = body;
    g.fillRect(0, 0, 64, H);
    for (let y = 8, k = 0; y < H; y += 8, k++) for (let x = (k % 2) * -8; x < 64; x += 16) {
      FX.rr(g, x + 0.5, y + 0.5, 15, 7, 1, (x + y) % 3 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.16)");
      g.fillStyle = "rgba(255,255,255,0.07)";
      g.fillRect(x + 1, y + 0.5, 14, 0.5);
    }
  }, 4);

  const palmArt = () => FX.sprite("jump-palm", 44, 52, (g) => {
    g.lineCap = "round";
    for (const [w, col] of [[3.4, "#3a2050"], [1.6, "#7a4a72"]]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(20, 52);
      g.quadraticCurveTo(19, 30, 23, 13);
      g.stroke();
    }
    for (const [dx, dy, col] of [[-18, 8, "#0f5a42"], [18, 9, "#0f5a42"], [-19, -2, "#1b8a5e"], [19, -1, "#1b8a5e"], [-12, -9, "#27b377"], [13, -9, "#27b377"], [-9, 14, "#146b4c"], [10, 15, "#146b4c"]]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(23, 12);
      g.quadraticCurveTo(23 + dx * 0.5, 12 + dy - 9, 23 + dx, 12 + dy);
      g.quadraticCurveTo(23 + dx * 0.45, 12 + dy - 3, 23, 14.5);
      g.fill();
    }
    FX.dot(g, 21.5, 14, 1.5, "#c98a3a");
    FX.dot(g, 24.6, 14.4, 1.5, "#a86a2a");
  });

  const coinArt = () => FX.sprite("jump-coin", 12, 12, (g) => {
    FX.dot(g, 6, 6, 5.4, "#7a4300");
    const gold = g.createLinearGradient(1, 1, 11, 11);
    gold.addColorStop(0, "#fff3b0");
    gold.addColorStop(0.5, "#ffcb3d");
    gold.addColorStop(1, "#e08a10");
    FX.dot(g, 6, 6, 4.7, gold);
    g.strokeStyle = "rgba(122,67,0,0.55)";
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(6, 6, 3.3, 0, 7);
    g.stroke();
    g.font = "900 5.6px sans-serif";
    g.textAlign = "center";
    g.fillStyle = "#8a4d00";
    g.fillText("$", 6, 8);
  });

  const heliArt = () => FX.sprite("jump-heli", 60, 36, (g) => {
    const body = g.createLinearGradient(0, 8, 0, 28);
    body.addColorStop(0, "#ff8fc3");
    body.addColorStop(0.5, "#ff3d8b");
    body.addColorStop(1, "#a31457");
    FX.rr(g, 3, 13.5, 26, 4.2, 2, body);
    FX.rr(g, 1.5, 7, 4, 11, 1.6, "#ffd34d");
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(37, 18, 15, 9, 0, 0, 7);
    g.fill();
    const glass = g.createLinearGradient(40, 10, 52, 24);
    glass.addColorStop(0, "#e4fbff");
    glass.addColorStop(1, "#3aa0d8");
    g.fillStyle = glass;
    g.beginPath();
    g.ellipse(43, 16.5, 8, 6, 0.1, 0, 7);
    g.fill();
    FX.rr(g, 28, 14, 7, 9, 1.6, "rgba(20,6,40,0.55)");
    FX.rr(g, 35.5, 5.4, 2.4, 5, 0.8, "#241a3d");
    FX.rr(g, 24, 31, 28, 1.6, 0.8, "#d9cdf2");
    FX.rr(g, 29, 26, 1.3, 5.4, 0.5, "#d9cdf2");
    FX.rr(g, 44, 26, 1.3, 5.4, 0.5, "#d9cdf2");
  });

  // Gelenkige Beine und Arme: zwei kurze Striche
  function limb(g, x, y, a, b, len, w, col) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x, y);
    const kx = x + Math.sin(a) * len;
    const ky = y + Math.cos(a) * len;
    g.lineTo(kx, ky);
    g.lineTo(kx + Math.sin(b) * len, ky + Math.cos(b) * len);
    g.stroke();
  }

  // Held und Polizisten: gleiche Figur, andere Kleidung. (x, y) = Mitte und Füsse, 20 hoch
  function figure(g, x, y, o) {
    g.save();
    g.translate(x, y);
    if (o.flip) {
      g.translate(0, -10);
      g.rotate((1 - o.flip / 0.35) * Math.PI * 2 * o.face);
      g.translate(0, 10);
    }
    g.scale(o.face * (1 + o.squash * 1.6), 1 - o.squash * 1.6);
    const run = o.run ? Math.sin(o.stride) : 0;
    const air = o.air;
    const A = air ? 0.9 : run * 0.95;
    const B = air ? -0.5 : -run * 0.95;
    const bend = (k) => (air ? k - 0.9 : k - Math.max(0, 0.5 + 0.7 * Math.cos(o.stride + (k === A ? 0 : Math.PI))) * (o.run ? 1 : 0));
    limb(g, -0.6, -8, B, bend(B), 3.5, 2.7, FX.shade(o.legs, -0.35));
    limb(g, -0.4, -13, -B * 0.9 + (air ? 1.6 : 0), -B * 0.9 + 0.7 + (air ? 0.6 : 0), 2.9, 2, FX.shade(o.shirt, -0.35));
    limb(g, 0.6, -8, A, bend(A), 3.5, 2.8, o.legs);
    const body = g.createLinearGradient(-4, 0, 4, 0);
    body.addColorStop(0, FX.shade(o.shirt, -0.3));
    body.addColorStop(0.6, o.shirt);
    body.addColorStop(1, FX.shade(o.shirt, 0.3));
    FX.rr(g, -3.6, -14.4, 7.4, 7.6, 2.4, body);
    if (o.badge) FX.dot(g, 1.8, -12, 0.9, "#ffd34d");
    else {
      FX.dot(g, -1.4, -10.4, 0.8, "#ffd34d");
      FX.dot(g, 1.6, -12, 0.8, "#8ff0ff");
      FX.dot(g, 1.4, -8.8, 0.7, "#ffffff");
    }
    limb(g, 0.4, -13, B * 0.9 + (air ? -1.9 : 0), B * 0.9 + 0.9, 2.9, 2.1, FX.shade(o.shirt, 0.1));
    FX.dot(g, 0.5, -17.2, 3.4, o.skin);
    FX.dot(g, 2.2, -17.3, 0.6, "#0a0612");
    FX.rr(g, 1.6, -15.7, 1.7, 0.5, 0.2, "rgba(90,30,30,0.8)");
    g.fillStyle = o.hat;
    g.beginPath();
    g.arc(0.4, -18, 3.7, Math.PI, 0);
    g.fill();
    FX.rr(g, o.badge ? -3.8 : 0.4, -18.5, o.badge ? 8.8 : 6, 1.2, 0.6, FX.shade(o.hat, -0.25));
    g.restore();
  }

  function draw(ctx, s, calm) {
    const def = LEVELS[s.level];
    const { m, p } = s;
    const cam = s.cam;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    const blink = (hz) => Math.floor(s.t * hz) % 2 === 0;
    const bg = scenery(s.level);
    ctx.drawImage(bg.sky, 0, 0, W, H);
    for (const [img, k] of [[bg.far, 0.2], [bg.near, 0.45]]) {
      const off = (calm ? 0 : cam * k) % 416;
      ctx.drawImage(img, -off, 0, 416, H);
      if (416 - off < W) ctx.drawImage(img, 416 - off - 0.2, 0, 416, H);
    }

    ctx.save();
    ctx.translate(-cam, 0);
    const earth = groundArt(s.level);
    const c0 = Math.max(0, Math.floor(cam / T) - 1);
    const c1 = Math.min(m.w, c0 + W / T + 4);
    // Wasser in den Abgründen
    for (let c = c0; c < c1; c++) if (!m.ground[c]) {
      const x = c * T;
      const y = H - 15;
      px(x, y, T + 0.3, 15, def.sea);
      px(x, y, T + 0.3, 1.2, "rgba(255,255,255,0.35)");
      for (let i = 0; i < 3; i++) FX.rr(ctx, x + ((s.t * (5 + i * 2) + c * 7 + i * 6) % 14), y + 3 + i * 3.6, 5, 0.8, 0.4, i % 2 ? "rgba(255,255,255,0.35)" : def.sun);
    }
    // Palmen und Laternen hinter dem Boden
    for (let c = c0 - 1; c < c1 + 1; c++) {
      const h = m.ground[c];
      if (!h || m.solid.has(c * 100 + ROWS - 1 - h)) continue;
      const x = c * T;
      const y = topOf(h);
      if (c % 7 === 3) ctx.drawImage(palmArt(), x - 12, y - 51, 44, 52);
      else if (c % 7 === 6) {
        FX.rr(ctx, x + 7, y - 34, 1.4, 34, 0.7, "#2a1a44");
        FX.rr(ctx, x + 3, y - 35, 9.4, 1.8, 0.9, "#2a1a44");
        FX.glow(ctx, x + 4.5, y - 32, 18, "#ffe0a0", 0.75);
        FX.dot(ctx, x + 4.5, y - 32.4, 1.7, "#fff6d8");
      }
    }
    for (let c = c0; c < c1; c++) {
      const h = m.ground[c];
      if (!h) continue;
      const x = c * T;
      const y = topOf(h);
      ctx.drawImage(earth, (c % 4) * T * 4, 0, T * 4, (H - y) * 4, x, y, T + 0.3, H - y);
      if (m.ground[c - 1] !== undefined && m.ground[c - 1] < h) px(x, y, 1.2, topOf(m.ground[c - 1]) - y, "rgba(255,255,255,0.22)");
      if (m.ground[c + 1] !== undefined && m.ground[c + 1] < h) px(x + T - 1.6, y, 1.6, topOf(m.ground[c + 1]) - y, "rgba(0,0,0,0.4)");
    }
    // Leuchtende Bodenkante, je zusammenhängendes Stück einmal
    for (let c = c0; c < c1; c++) {
      const h = m.ground[c];
      if (!h) continue;
      let end = c;
      while (end + 1 < c1 && m.ground[end + 1] === h) end++;
      const y = topOf(h);
      const w = (end - c + 1) * T;
      const shine = ctx.createLinearGradient(0, y - 9, 0, y + 11);
      shine.addColorStop(0, `${def.top}00`);
      shine.addColorStop(0.45, `${def.top}77`);
      shine.addColorStop(1, `${def.top}00`);
      ctx.globalCompositeOperation = "lighter";
      px(c * T, y - 9, w, 20, shine);
      ctx.globalCompositeOperation = "source-over";
      FX.rr(ctx, c * T, y, w, 3, 1.4, def.top);
      px(c * T + 1, y + 0.4, w - 2, 0.8, "rgba(255,255,255,0.7)");
      c = end;
    }
    // Kisten
    for (let c = c0; c < c1; c++) {
      const h = m.ground[c];
      if (!h || !m.solid.has(c * 100 + ROWS - 1 - h)) continue;
      const x = c * T;
      const y = topOf(h) - T;
      ctx.drawImage(FX.sprite("jump-crate", T, T, (g) => {
        const wood = g.createLinearGradient(0, 0, T, T);
        wood.addColorStop(0, "#f0b45a");
        wood.addColorStop(1, "#9a5a1e");
        FX.rr(g, 0, 0, T, T, 1.6, "#5a3010");
        FX.rr(g, 0.5, 0.5, T - 1, T - 1, 1.4, wood);
        FX.rr(g, 2.6, 2.6, T - 5.2, T - 5.2, 0.8, "#7a4518");
        for (let i = 0; i < 3; i++) FX.rr(g, 3, 3 + i * 3.5, T - 6, 2.9, 0.4, i % 2 ? "#b87530" : "#c9843a");
        g.strokeStyle = "#e8a850";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(3.4, 3.4);
        g.lineTo(T - 3.4, T - 3.4);
        g.stroke();
      }), x, y, T, T);
    }
    for (const q of m.planks) {
      if (q.x > cam + W + 10 || q.x + q.w < cam - 10) continue;
      FX.glow(ctx, q.x + q.w / 2, q.y + 5, q.w * 0.62, q.way ? "#5affc8" : def.top, 0.35);
      FX.rr(ctx, q.x, q.y + 1, q.w, 6.4, 2.6, "#1a1030");
      FX.rr(ctx, q.x, q.y, q.w, 4.2, 2, q.way ? "#5affc8" : def.top);
      FX.rr(ctx, q.x + 1.6, q.y + 0.6, q.w - 3.2, 1, 0.5, "rgba(255,255,255,0.8)");
      if (q.way) for (const d of [6, q.w - 6]) {
        FX.dot(ctx, q.x + d, q.y + 8, 2, "#1a1030");
        FX.glow(ctx, q.x + d, q.y + 11, 7, "#3ddcff", 0.8); // Schwebedüsen
      }
    }
    for (const q of m.spikes) {
      FX.glow(ctx, q.x + 8, q.y + 6, 12, "#ff2a4a", 0.45);
      for (let i = 0; i < 4; i++) {
        const steel = ctx.createLinearGradient(q.x + i * 4, 0, q.x + i * 4 + 4, 0);
        steel.addColorStop(0, "#ffffff");
        steel.addColorStop(0.5, "#ff8a9c");
        steel.addColorStop(1, "#a3122f");
        ctx.fillStyle = steel;
        ctx.beginPath();
        ctx.moveTo(q.x + i * 4, q.y + 8);
        ctx.lineTo(q.x + i * 4 + 2, q.y - 0.6);
        ctx.lineTo(q.x + i * 4 + 4, q.y + 8);
        ctx.fill();
      }
    }
    for (const j of m.springs) {
      const up = j.t > 0 ? 6 : 0;
      FX.glow(ctx, j.x + 8, j.y, 14, "#5affc8", 0.5);
      ctx.strokeStyle = "#c9d4f0";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) ctx.lineTo(j.x + (i % 2 ? 11.5 : 4.5), j.y + 8 - (i / 6) * (6 + up));
      ctx.stroke();
      FX.rr(ctx, j.x + 0.6, j.y - up, 14.8, 3, 1.5, "#5affc8");
      FX.rr(ctx, j.x + 2, j.y - up + 0.4, 12, 0.8, 0.4, "#ffffff");
    }
    for (const f of m.flags) {
      FX.rr(ctx, f.x, f.y - 31, 1.8, 31, 0.9, "#e8f1ff");
      FX.dot(ctx, f.x + 0.9, f.y - 31.5, 1.8, "#ffd34d");
      if (f.on) FX.glow(ctx, f.x + 8, f.y - 25, 20, "#5affc8", 0.8);
      ctx.fillStyle = f.on ? "#5affc8" : "#8794b5";
      ctx.beginPath();
      ctx.moveTo(f.x + 1.8, f.y - 30);
      for (let i = 0; i <= 8; i++) ctx.lineTo(f.x + 1.8 + i * 1.7, f.y - 30 + Math.sin(s.t * 6 - i * 0.7) * (i / 6));
      for (let i = 8; i >= 0; i--) ctx.lineTo(f.x + 1.8 + i * 1.7, f.y - 21 + Math.sin(s.t * 6 - i * 0.7) * (i / 6));
      ctx.fill();
    }
    const coin = coinArt();
    for (const c of m.coins) {
      if (c.x < cam - 12 || c.x > cam + W + 12) continue;
      const w = Math.max(0.16, Math.abs(Math.cos(s.t * 4 + c.x * 0.02)));
      FX.glow(ctx, c.x, c.y, 10, "#ffb13d", 0.45);
      ctx.drawImage(coin, c.x - 6 * w, c.y - 6, 12 * w, 12);
    }
    for (const h of m.hearts) {
      const y = h.y + Math.sin(s.t * 4) * 2;
      const k = 1 + Math.sin(s.t * 6) * 0.07;
      FX.glow(ctx, h.x, y, 16, "#ff3d8b", 0.8);
      ctx.save();
      ctx.translate(h.x, y);
      ctx.scale(k, k);
      ctx.fillStyle = "#ff3d8b";
      ctx.beginPath();
      ctx.moveTo(0, 5.6);
      ctx.bezierCurveTo(-9, -1, -5, -7, 0, -2.6);
      ctx.bezierCurveTo(5, -7, 9, -1, 0, 5.6);
      ctx.fill();
      FX.dot(ctx, -2.4, -2.4, 1.1, "rgba(255,255,255,0.8)");
      ctx.restore();
    }

    // Helikopter am Ziel
    const hx = m.goal - 8;
    const hy = topOf(m.ground[m.w - 3]) - 33 + Math.sin(s.t * 3) * 2;
    if (hx < cam + W + 20) {
      FX.glow(ctx, hx + 36, hy + 18, 44, "#ff3d8b", 0.45);
      ctx.drawImage(heliArt(), hx, hy, 60, 36);
      const spin = Math.abs(Math.cos(s.t * 26));
      FX.dot(ctx, hx + 36.7, hy + 4.6, 27, "rgba(230,240,255,0.16)", 1.8);
      FX.rr(ctx, hx + 36.7 - 27 * spin, hy + 3.9, 54 * spin, 1.3, 0.6, "rgba(240,246,255,0.85)");
      FX.glow(ctx, hx + 3, hy + 6, 6, blink(3) ? "#ff2a4a" : "#5affc8", 1);
    }

    for (const f of m.foes) {
      if (f.x < cam - 24 || f.x > cam + W + 24) continue;
      ctx.globalAlpha = f.dead ? Math.max(0, 1 - f.dead) : 1;
      if (f.kind === "drone") {
        const x = f.x + 8;
        const y = f.y + 4;
        if (!f.dead) {
          ctx.save();
          ctx.translate(x, y + 5);
          ctx.rotate(Math.PI);
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(FX.cone("#ff6a7a", 26, 30), -13, -30, 26, 30);
          ctx.restore();
          FX.glow(ctx, x, y + 2, 15, blink(5) ? "#ff2a4a" : "#3d8bff", 0.7);
        }
        FX.rr(ctx, x - 8, y - 0.8, 16, 1.6, 0.8, "#4a5a86");
        FX.rr(ctx, x - 4.6, y - 2.4, 9.2, 6.2, 2.8, "#26335c");
        FX.rr(ctx, x - 3.4, y - 1.8, 5, 1.4, 0.7, "rgba(255,255,255,0.35)");
        FX.dot(ctx, x, y + 2.2, 1.8, blink(5) ? "#ff4a62" : "#62a4ff");
        for (const d of [-7, 7]) FX.dot(ctx, x + d, y - 2.6, 4 * (blink(18) ? 1 : 0.6), "rgba(230,240,255,0.65)", 0.8);
      } else {
        if (!f.dead) FX.glow(ctx, f.x + 5, f.y + 8, 17, blink(5) ? "#ff2a4a" : "#3d8bff", 0.5);
        FX.dot(ctx, f.x + 5, f.y + f.h, 5, "rgba(0,0,0,0.35)", 1.1);
        figure(ctx, f.x + 5, f.y + f.h, { face: f.v > 0 ? 1 : -1, squash: f.dead ? 0.3 : 0, run: true, stride: s.t * 7, air: false, legs: "#1b2350", shirt: "#3d6bff", hat: "#16225a", skin: "#f0c8a0", badge: true });
      }
      ctx.globalAlpha = 1;
    }

    // Held
    if (!(s.inv > 0 && !(s.wait > 0) && blink(12))) {
      const x = p.x + PW / 2;
      const y = p.y + PH;
      FX.glow(ctx, x, y - 9, 20, "#ff3d8b", 0.4);
      if (p.ground) FX.dot(ctx, x, y, 5.4, "rgba(0,0,0,0.4)", 1.2);
      figure(ctx, x, y, { face: p.face, squash: p.squash, flip: p.flip, run: Math.abs(p.vx) > 14, stride: p.stride * 0.19, air: !p.ground, legs: "#2f56c8", shirt: "#ff3d8b", hat: "#ffffff", skin: "#e0a878" });
    }
    FX.sparks(ctx, s);
    for (const f of s.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 3);
      FX.text(ctx, f.text, Math.max(cam + 50, Math.min(cam + W - 50, f.x)), f.y - (0.9 - f.life) * 18, 10, f.col);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Fortschritt bis zum Helikopter
    const part = Math.min(1, p.x / m.goal);
    FX.rr(ctx, 10, 6, W - 20, 3, 1.5, "rgba(10,6,18,0.55)");
    FX.rr(ctx, 10, 6, Math.max(3, (W - 20) * part), 3, 1.5, "#5affc8");
    FX.glow(ctx, 10 + (W - 20) * part, 7.5, 8, "#5affc8", 0.9);
    FX.dot(ctx, 10 + (W - 20) * part, 7.5, 2.4, "#ffffff");
    if (s.wait > 0 && s.msg) {
      const band = ctx.createLinearGradient(0, 0, W, 0);
      ["rgba(10,6,18,0)", "rgba(10,6,18,0.92)", "rgba(10,6,18,0.92)", "rgba(10,6,18,0)"].forEach((c, i) => band.addColorStop([0, 0.2, 0.8, 1][i], c));
      px(0, 86, W, 30, band);
      FX.text(ctx, s.msg, W / 2, 106.5, 16, "#ffffff");
    }
  }

  const game = {
    id: "jump", name: "Neon Jump", w: W, h: H, accent: "#ffb13d", pad: true,
    intro: ["Lauf und spring bis zum Helikopter! Vier Level: Promenade, Dächer, Hafen, Casino.", "Polizisten und Drohnen schaltest du aus, indem du ihnen auf den Kopf springst."],
    keys: ["◀ ▶ laufen, ▲ springen (lang drücken = höher), in der Luft nochmal ▲ = Doppelsprung", "Tastatur: Pfeile / WASD, Leertaste · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`♥ ${Math.max(0, s.lives)}  LEVEL ${s.level + 1}`, `${s.score} $`],
    end: (s) => (s.won ? ["ENTKOMMEN!", `Alle ${LEVELS.length} Level geschafft, ${s.coins} Münzen gesammelt.`] : ["ERWISCHT!", `Level ${s.level + 1} (${LEVELS[s.level].name}), ${s.coins} Münzen gesammelt.`]),
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, LEVELS, solidAt };
})();

if (typeof module !== "undefined") module.exports = JumpGame;
