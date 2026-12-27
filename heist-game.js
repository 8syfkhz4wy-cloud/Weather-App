"use strict";

// Drittes Mini-Spiel im GTA-6-Bereich: «Neon Heist» – Raubzug durch die Strassen von oben.
// Geldbündel einsammeln, den Streifen ausweichen und dann zum Fluchtauto: Es ist ab 70 % der Beute
// bereit, wer alles holt, bekommt einen Bonus. Mit einer Maske
// (Tarnung) flüchten die Polizisten kurz und lassen sich ausschalten. Mit jedem Coup kommt eine
// Streife dazu (höchstens vier) und ein Leben zurück. Zweimal je Coup taucht für kurze Zeit ein
// Diamant auf. Dialog, Steuerung und Rekord: arcade.js
const HeistGame = (() => {
  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);
  const LIVES = 5;
  const QUOTA = 0.7; // Anteil der Beute, ab dem das Fluchtauto bereitsteht
  const FX = typeof Arcade !== "undefined" ? Arcade.fx : null;
  const GEM_TIME = 12; // so lange bleibt ein Diamant liegen
  const T = 14;
  const COLS = 15;
  const ROWS = 21;
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const BACK = { left: "right", right: "left", up: "down", down: "up" };
  const HOME = { c: 7, r: 19 }; // Start und Fluchtauto
  const DEPOT = { c: 7, r: 10 }; // hier starten die Streifen
  const COP_COLORS = ["#3d8bff", "#3ddcff", "#8f7bff", "#5affc8"];

  // Nur das linke obere Viertel, der Rest wird gespiegelt. # Haus, . Geld, o Maske
  const QUARTERS = [
    ["########", "#.......", "#o##.#.#", "#.##.#.#", "#.......", "#.#.##.#", "#.#.....", "#.###.#.", "#.....#.", "#.##.##.", "........"],
    ["########", "#...#...", "#.#.#.#.", "#o#...#.", "#.###.#.", "#.......", "###.##.#", "#...#...", "#.#.#.#.", "#.#...#.", "..#.#..."],
    ["########", "#.......", "#.#.#.##", "#o#.#...", "#.#.###.", "#.......", "#.#.#.#.", "..#.#.#.", "###.....", "#...#.#.", "#.#....."],
    ["########", "#.......", "#.##.#.#", "#o#..#..", "#.#.##.#", "#.......", "#.##.#.#", "#..#.#..", "##.#...#", "#..#....", "......#."],
  ];
  const THEMES = [
    { road: "#160c2c", wall: "#3a1a63", edge: "#ff3d8b", name: "Strandviertel" },
    { road: "#0b1530", wall: "#173a63", edge: "#3ddcff", name: "Hafen" },
    { road: "#1c0f1e", wall: "#5a2a3a", edge: "#ffb13d", name: "Altstadt" },
    { road: "#0c1a22", wall: "#1d4a44", edge: "#7dff8a", name: "Casino-Meile" },
  ];
  const MAPS = QUARTERS.map((q) => {
    const top = q.map((row) => row + [...row.slice(0, 7)].reverse().join(""));
    return [...top, ...top.slice(0, 10).reverse()];
  });

  const wrap = (c) => (c + COLS) % COLS;
  const isOpen = (map, c, r) => r >= 0 && r < ROWS && map[r][wrap(c)] !== "#";
  const canGo = (s, e, d) => isOpen(s.map, e.c + DIRS[d][0], e.r + DIRS[d][1]);
  const place = (e) => ({ x: e.c + (e.d ? DIRS[e.d][0] * e.p : 0), y: e.r + (e.d ? DIRS[e.d][1] * e.p : 0) });

  // Weg vom Feld (c, r) zu allen anderen, für die Verfolgung
  function distances(map, c, r) {
    const out = Array.from({ length: ROWS }, () => Array(COLS).fill(Infinity));
    out[r][c] = 0;
    const queue = [[c, r]];
    for (const [x, y] of queue) for (const [dx, dy] of Object.values(DIRS)) {
      const nx = wrap(x + dx);
      if (isOpen(map, nx, y + dy) && out[y + dy][nx] === Infinity) {
        out[y + dy][nx] = out[y][x] + 1;
        queue.push([nx, y + dy]);
      }
    }
    return out;
  }

  function fresh() {
    const s = { t: 0, level: 0, lives: LIVES, score: 0, done: false, floats: [], sparks: [], shake: 0 };
    loadLevel(s);
    return s;
  }

  function loadLevel(s) {
    s.map = MAPS[s.level % MAPS.length];
    s.cash = new Set();
    s.masks = new Set();
    s.map.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === "o") s.masks.add(r * COLS + c);
      else if (ch === "." && !(c === HOME.c && r === HOME.r) && !(c === DEPOT.c && r === DEPOT.r)) s.cash.add(r * COLS + c);
    }));
    s.total = s.cash.size;
    s.gem = null;
    s.gems = 0; // so viele Diamanten gab es in diesem Coup schon
    line(s, `COUP ${s.level + 1}: ${THEMES[s.level % THEMES.length].name.toUpperCase()}`);
  }

  // Alle auf ihre Startplätze, kurze Verschnaufpause
  function line(s, msg) {
    s.me = { c: HOME.c, r: HOME.r, d: "", p: 0, face: "right" };
    s.cops = Array.from({ length: Math.min(4, 2 + s.level) }, (_, i) => ({ c: DEPOT.c, r: DEPOT.r, d: "", p: 0, sleep: 1 + i * 2.5, col: COP_COLORS[i] }));
    s.scare = 0;
    s.chain = 0;
    s.msg = msg;
    s.wait = 1.6;
    s.dist = distances(s.map, s.me.c, s.me.r);
  }

  // Bewegt e um way Felder; an jeder Kreuzung entscheidet choose(e) die Richtung
  function advance(s, e, way, choose, enter) {
    while (way > 1e-6) {
      if (e.p === 0) {
        e.d = choose(e);
        if (!e.d) return;
      }
      const part = Math.min(way, 1 - e.p);
      e.p += part;
      way -= part;
      if (e.p > 1 - 1e-6) {
        e.c = wrap(e.c + DIRS[e.d][0]);
        e.r += DIRS[e.d][1];
        e.p = 0;
        if (enter && enter(e)) return;
      }
    }
  }

  const loot = (s) => 1 - s.cash.size / s.total;
  const ready = (s) => loot(s) >= QUOTA;

  function float(s, text, at, col = "#ffd34d") {
    s.floats.push({ text, x: at.x, y: at.y, life: 0.9, col });
  }
  const spark = (s, c, r, cols, n) => FX && FX.burst(s, c * T + 7, r * T + 7, cols, n, 60);

  // Diamant auf einem freien Feld, gut erreichbar, aber nicht gleich nebenan
  function dropGem(s) {
    const list = [];
    s.dist.forEach((row, r) => row.forEach((d, c) => d >= 5 && d <= 12 && list.push({ c, r })));
    if (!list.length) return;
    s.gems++;
    s.gem = { ...list[Math.floor(Math.random() * list.length)], t: GEM_TIME };
    float(s, "DIAMANT!", s.gem, "#8ff0ff");
  }

  // Rückgabe true: Coup fertig, nicht weiterlaufen
  function collect(s, e) {
    const k = e.r * COLS + e.c;
    s.dist = distances(s.map, e.c, e.r);
    const before = ready(s);
    if (s.cash.delete(k)) {
      s.score += 10;
      sound("coin");
      spark(s, e.c, e.r, ["#7dffa6", "#ffffff"], 4);
      if (!s.gem && loot(s) > [0.25, 0.55, 2][s.gems]) dropGem(s);
      if (!before && ready(s)) float(s, "AUTO BEREIT!", { x: 7, y: 10 }, "#5affc8");
    }
    if (s.gem && s.gem.c === e.c && s.gem.r === e.r) {
      s.score += 250;
      sound("combo");
      float(s, "+250", s.gem, "#8ff0ff");
      spark(s, e.c, e.r, ["#8ff0ff", "#ffffff", "#ff8fc3"], 24);
      s.gem = null;
    }
    if (s.masks.delete(k)) {
      spark(s, e.c, e.r, ["#ffd34d", "#ffffff"], 18);
      s.score += 50;
      sound("power");
      s.scare = Math.max(4.5, 8 - s.level * 0.5);
      s.chain = 0;
    }
    if (ready(s) && e.c === HOME.c && e.r === HOME.r) {
      s.score += s.cash.size ? 300 : 800; // alles geholt: Bonus
      sound("win");
      s.level++;
      s.lives = Math.min(LIVES, s.lives + 1);
      loadLevel(s);
      return true;
    }
    return false;
  }

  function steerCop(s, cop) {
    const all = Object.keys(DIRS).filter((d) => canGo(s, cop, d));
    const ways = all.filter((d) => d !== BACK[cop.d]);
    const list = ways.length ? ways : all;
    const far = (d) => s.dist[cop.r + DIRS[d][1]][wrap(cop.c + DIRS[d][0])];
    const clever = Math.min(0.75, 0.2 + s.level * 0.1);
    if (s.scare > 0) return list.reduce((a, b) => (far(b) > far(a) ? b : a));
    if (Math.random() < clever) return list.reduce((a, b) => (far(b) < far(a) ? b : a));
    return list[Math.floor(Math.random() * list.length)];
  }

  function step(s, dt, input) {
    s.t += dt;
    if (FX) FX.age(s, dt);
    if (s.wait > 0) {
      s.wait -= dt;
      return;
    }
    s.scare = Math.max(0, s.scare - dt);
    if (s.gem && (s.gem.t -= dt) <= 0) s.gem = null;

    const me = s.me;
    const want = input.dir;
    // Umdrehen geht jederzeit, auch zwischen zwei Kreuzungen
    if (me.p > 0 && want && want === BACK[me.d]) {
      me.c = wrap(me.c + DIRS[me.d][0]);
      me.r += DIRS[me.d][1];
      me.d = want;
      me.p = 1 - me.p;
    }
    const level = s.level;
    advance(s, me, 5.8 * dt, (e) => {
      if (want && canGo(s, e, want)) return want;
      return e.d && canGo(s, e, e.d) ? e.d : "";
    }, (e) => collect(s, e));
    if (s.level !== level) return;
    if (me.d === "left" || me.d === "right") me.face = me.d;

    const speed = s.scare > 0 ? 2.4 : Math.min(4.6, 2.7 + s.level * 0.25);
    const a = place(me);
    for (const cop of s.cops) {
      if (cop.sleep > 0) {
        cop.sleep -= dt;
        continue;
      }
      advance(s, cop, speed * dt, (e) => steerCop(s, e));
      const b = place(cop);
      if (Math.hypot(a.x - b.x, a.y - b.y) > 0.55) continue;
      if (s.scare > 0) {
        s.chain++;
        s.score += 200 * s.chain;
        sound("clear");
        float(s, `+${200 * s.chain}`, b);
        spark(s, b.x, b.y, ["#3ddcff", "#ffffff", "#ff3d8b"], 20);
        s.shake = 0.15;
        Object.assign(cop, { c: DEPOT.c, r: DEPOT.r, d: "", p: 0, sleep: 4 });
        continue;
      }
      s.lives--;
      s.shake = 0.3;
      spark(s, a.x, a.y, ["#ff5470", "#ffffff"], 24);
      if (s.lives <= 0) s.done = true;
      else {
        sound("hit");
        line(s, "ERWISCHT!");
      }
      return;
    }
  }

  // ---------- Zeichnen ----------

  // Stadtplan von schräg oben, einmal je Viertel gezeichnet
  function city(level) {
    const n = level % MAPS.length;
    return FX.backdrop("heist", n, COLS * T, ROWS * T, (g) => {
      const map = MAPS[n];
      const th = THEMES[n];
      let seed = 5 + n;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const wall = (c, y) => y < 0 || y >= ROWS || c < 0 || c >= COLS || map[y][c] === "#";
      const cells = [];
      map.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && cells.push([x, y])));
      g.fillStyle = th.road;
      g.fillRect(0, 0, COLS * T, ROWS * T);
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.2)";
        g.fillRect(r() * COLS * T, r() * ROWS * T, 0.8, 0.8);
      }
      // Mittellinien und Laternen
      map.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === "#") return;
        g.fillStyle = "rgba(255,255,255,0.16)";
        if (!wall(x + 1, y)) g.fillRect(x * T + 11.5, y * T + 6.6, 5, 0.8);
        if (!wall(x, y + 1)) g.fillRect(x * T + 6.6, y * T + 11.5, 0.8, 5);
        if (r() < 0.2) FX.glow(g, x * T + 7, y * T + 7, 24, r() < 0.5 ? "#ffd9a0" : th.edge, 0.22);
      }));
      // Dächer: Ecke nur dort rund, wo auf beiden Seiten eine Strasse liegt
      const block = (x, y, dx, dy, grow) => {
        const X = x * T + dx;
        const Y = y * T + dy;
        const [N, S, W, E] = [wall(x, y - 1), wall(x, y + 1), wall(x - 1, y), wall(x + 1, y)];
        const l = X + (W ? -0.2 : 1 - grow);
        const u = Y + (N ? -0.2 : 1 - grow);
        const ri = X + T + (E ? 0.2 : grow - 1);
        const lo = Y + T + (S ? 0.2 : grow - 1);
        const q = 3.5;
        g.beginPath();
        g.moveTo(l + q, u);
        for (const [cx, cy, ex, ey, round] of [[ri, u, ri, lo, !N && !E], [ri, lo, l, lo, !S && !E], [l, lo, l, u, !S && !W], [l, u, ri, u, !N && !W]]) g.arcTo(cx, cy, ex, ey, round ? q : 0.01);
        g.closePath();
        return { X, Y, N, S, W, E, l, u, ri, lo, q };
      };
      const pass = (dx, dy, grow, col) => {
        g.fillStyle = col;
        for (const [x, y] of cells) {
          block(x, y, dx, dy, grow);
          g.fill();
        }
      };
      pass(1.6, 2.6, 0.4, "rgba(0,0,0,0.5)");
      pass(0, 0.6, 0, FX.shade(th.wall, -0.55));
      g.save();
      g.shadowColor = th.edge;
      g.shadowBlur = 12;
      for (const [x, y] of cells) {
        const b = block(x, y, 0, -1.4, 0);
        // Neonkante überall dort, wo eine Strasse angrenzt
        g.strokeStyle = th.edge;
        g.lineWidth = 1.1;
        g.beginPath();
        const { l, u, ri, lo, q } = b;
        // an Innenecken bis zur Kante des Nachbarn weiterziehen
        const far = (dx, dy) => (wall(x + dx, y + dy) ? 1 : 0);
        if (!b.N) { g.moveTo(b.W ? l - far(-1, -1) : l + q, u); g.lineTo(b.E ? ri + far(1, -1) : ri - q, u); }
        if (!b.S) { g.moveTo(b.W ? l - far(-1, 1) : l + q, lo); g.lineTo(b.E ? ri + far(1, 1) : ri - q, lo); }
        if (!b.W) { g.moveTo(l, b.N ? u - far(-1, -1) : u + q); g.lineTo(l, b.S ? lo + far(-1, 1) : lo - q); }
        if (!b.E) { g.moveTo(ri, b.N ? u - far(1, -1) : u + q); g.lineTo(ri, b.S ? lo + far(1, 1) : lo - q); }
        if (!b.N && !b.W) { g.moveTo(l, u + q); g.arcTo(l, u, l + q, u, q); }
        if (!b.N && !b.E) { g.moveTo(ri - q, u); g.arcTo(ri, u, ri, u + q, q); }
        if (!b.S && !b.W) { g.moveTo(l, lo - q); g.arcTo(l, lo, l + q, lo, q); }
        if (!b.S && !b.E) { g.moveTo(ri - q, lo); g.arcTo(ri, lo, ri, lo - q, q); }
        g.stroke();
      }
      g.restore();
      const top = g.createLinearGradient(0, 0, COLS * T, ROWS * T);
      top.addColorStop(0, FX.shade(th.wall, 0.12));
      top.addColorStop(1, FX.shade(th.wall, -0.25));
      pass(0, -1.4, -0.5, top);
      // Was auf den Dächern steht
      for (const [x, y] of cells) {
        const X = x * T;
        const Y = y * T - 1.4;
        const kind = r();
        if (kind < 0.55) for (let i = 0; i < 4; i++) {
          const on = r() > 0.45;
          FX.rr(g, X + 3 + (i % 2) * 5, Y + 3 + (i >> 1) * 5, 3, 3, 0.7, on ? "#ffdf8a" : "rgba(8,4,18,0.45)");
          if (on) FX.glow(g, X + 4.5 + (i % 2) * 5, Y + 4.5 + (i >> 1) * 5, 4, "#ffc04d", 0.35);
        } else if (kind < 0.68) {
          FX.rr(g, X + 3.2, Y + 3.2, 7.6, 7.6, 1.2, "rgba(255,255,255,0.18)");
          FX.dot(g, X + 7, Y + 7, 2.8, "rgba(8,4,18,0.6)");
          g.fillStyle = "rgba(255,255,255,0.4)";
          g.fillRect(X + 4.6, Y + 6.7, 4.8, 0.7);
          g.fillRect(X + 6.7, Y + 4.6, 0.7, 4.8);
        } else if (kind < 0.8) {
          FX.rr(g, X + 2.6, Y + 3.4, 8.8, 7.2, 2.4, "#e9f6ff");
          FX.rr(g, X + 3.4, Y + 4.2, 7.2, 5.6, 1.9, "#2ab6e0");
          FX.rr(g, X + 4.2, Y + 5, 3, 0.8, 0.4, "rgba(255,255,255,0.8)");
        } else {
          for (const [dx, dy, q] of [[4.6, 5, 2.6], [9, 5.6, 2.2], [6.8, 9.2, 2.7]]) {
            FX.dot(g, X + dx, Y + dy, q, "#157a52");
            FX.dot(g, X + dx - 0.6, Y + dy - 0.7, q * 0.55, "#33c986");
          }
        }
      }
    }, 4);
  }

  const moneyArt = () => FX.sprite("money", 12, 9, (g) => {
    FX.rr(g, 1.6, 2.6, 9, 5.4, 1.2, "rgba(0,0,0,0.45)");
    FX.rr(g, 1.4, 1.8, 9.2, 5.2, 1.1, "#147a41");
    FX.rr(g, 1.4, 1.2, 9.2, 4.9, 1.1, "#5dea8b");
    FX.rr(g, 2.2, 1.9, 7.6, 3.5, 0.7, "#9dffbd");
    FX.dot(g, 6, 3.6, 1.3, "#147a41");
    FX.rr(g, 3, 1.2, 1.1, 4.9, 0.2, "#fff3b0");
  });
  const maskArt = () => FX.sprite("mask", 14, 12, (g) => {
    const gold = g.createLinearGradient(0, 0, 0, 12);
    gold.addColorStop(0, "#fff0a8");
    gold.addColorStop(1, "#f09a1a");
    g.fillStyle = gold;
    g.beginPath();
    g.moveTo(1, 2.4);
    g.quadraticCurveTo(4, 1, 7, 2.6);
    g.quadraticCurveTo(10, 1, 13, 2.4);
    g.quadraticCurveTo(13.4, 9.4, 9, 9.8);
    g.quadraticCurveTo(7.4, 9.4, 7, 8);
    g.quadraticCurveTo(6.6, 9.4, 5, 9.8);
    g.quadraticCurveTo(0.6, 9.4, 1, 2.4);
    g.fill();
    FX.dot(g, 4.2, 5.2, 1.9, "#1a0a24", 1.3);
    FX.dot(g, 9.8, 5.2, 1.9, "#1a0a24", 1.3);
  });
  const gemArt = () => FX.sprite("gem", 14, 13, (g) => {
    const shape = (pts, col) => {
      g.fillStyle = col;
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x, y);
      g.fill();
    };
    shape([[3.4, 1], [10.6, 1], [13.4, 5], [7, 12.4], [0.6, 5]], "#49c8ff");
    shape([[3.4, 1], [5, 5], [0.6, 5]], "#c8f6ff");
    shape([[3.4, 1], [10.6, 1], [9, 5], [5, 5]], "#ffffff");
    shape([[10.6, 1], [13.4, 5], [9, 5]], "#9ae9ff");
    shape([[5, 5], [9, 5], [7, 12.4]], "#8fe6ff");
    shape([[9, 5], [13.4, 5], [7, 12.4]], "#2b9ae0");
  });

  function draw(ctx, s, calm) {
    const blink = (hz) => Math.floor(s.t * hz) % 2 === 0;
    ctx.drawImage(city(s.level), 0, 0, COLS * T, ROWS * T);

    // Fluchtauto (leuchtet, sobald genug eingesammelt ist)
    const hx = HOME.c * T + 7;
    const hy = HOME.r * T + 7;
    const car = ready(s);
    if (car) {
      const wave = (s.t * 1.2) % 1;
      FX.glow(ctx, hx, hy, 20 + Math.sin(s.t * 6) * 4, "#5affc8", 0.9);
      ctx.strokeStyle = `rgba(90,255,200,${1 - wave})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 6 + wave * 18, 0, 7);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(Math.PI / 2);
    ctx.scale(0.78, 0.78);
    ctx.globalAlpha = car ? 1 : 0.55;
    FX.car(ctx, 0, -11, car ? "#2fe0a8" : "#6a5a86", "sport");
    ctx.restore();

    const money = moneyArt();
    for (const k of s.cash) {
      const c = k % COLS;
      const r = Math.floor(k / COLS);
      const lift = calm ? 0 : Math.sin(s.t * 3 + c * 0.9 + r * 0.7) * 0.5;
      ctx.drawImage(money, c * T + 3, r * T + 3.8 + lift, 8, 6);
    }
    for (const k of s.masks) {
      const x = (k % COLS) * T + 7;
      const y = Math.floor(k / COLS) * T + 6.5 + Math.sin(s.t * 4) * 1;
      FX.glow(ctx, x, y, 14 + Math.sin(s.t * 5) * 2, "#ffb13d", 0.8);
      ctx.drawImage(maskArt(), x - 7, y - 5.5, 14, 12);
    }
    if (s.gem && (s.gem.t > 3 || blink(6))) {
      const x = s.gem.c * T + 7;
      const y = s.gem.r * T + 6 + Math.sin(s.t * 5) * 1.2;
      FX.glow(ctx, x, y, 20, "#3ddcff", 0.9);
      ctx.drawImage(gemArt(), x - 7, y - 6, 14, 13);
      if (blink(3)) FX.glow(ctx, x - 3, y - 4, 4, "#ffffff", 1);
    }

    // Figuren von hinten nach vorne
    const people = [];
    for (const c of s.cops) {
      if (c.sleep > 0 && !blink(4)) continue; // noch im Revier: blinkt und ist harmlos
      const at = place(c);
      people.push({ y: at.y, paint: () => {
        const x = at.x * T + 7;
        const y = at.y * T + 12.5;
        const scared = s.scare > 0 && c.sleep <= 0;
        const pale = scared && (s.scare > 2 || blink(6));
        const [dx] = c.d ? DIRS[c.d] : [0];
        if (!scared) {
          FX.glow(ctx, x, y - 6, 19, blink(5) ? "#ff2a4a" : "#3d8bff", 0.55);
          if (c.d) {
            // Taschenlampe in Laufrichtung
            ctx.save();
            ctx.translate(x, y - 6);
            ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[c.d]);
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(FX.cone("#fff0b0", 18, 24), -9, -26, 18, 24);
            ctx.restore();
          }
        }
        FX.person(ctx, x + (scared ? Math.sin(s.t * 40) * 0.5 : 0), y, { shirt: pale ? "#dfe9ff" : c.col, hat: pale ? "#9fb4d8" : "#1b2a72", skin: pale ? "#f7efe8" : "#f0c8a0", look: dx * 0.9, walk: !!c.d, t: s.t + c.sleep });
        FX.dot(ctx, x, y - 14.8, 1, "#ffd34d");
      } });
    }
    if (!(s.wait > 0 && s.msg === "ERWISCHT!" && blink(6))) {
      const at = place(s.me);
      people.push({ y: at.y + 0.01, paint: () => {
        const x = at.x * T + 7;
        const y = at.y * T + 12.5;
        const left = s.me.face === "left";
        FX.glow(ctx, x, y - 6, s.scare > 0 ? 24 : 18, s.scare > 0 ? "#ffd34d" : "#ff3d8b", 0.7);
        FX.person(ctx, x, y, { shirt: s.scare > 0 ? "#ffc83d" : "#ff3d8b", hat: "#241a3d", skin: "#e0a878", look: left ? -0.9 : 0.9, walk: !!s.me.d, t: s.t, mask: s.scare > 0 ? "#1a0a24" : "" });
        // Beutesack auf dem Rücken, wird mit der Beute grösser
        const big = 2 + loot(s) * 1.6;
        FX.dot(ctx, x + (left ? 4.4 : -4.4), y - 6, big, "#2fae63");
        FX.dot(ctx, x + (left ? 4 : -4.8), y - 6.7, big * 0.45, "#8fffb4");
      } });
    }
    for (const p of people.sort((a, b) => a.y - b.y)) p.paint();
    FX.sparks(ctx, s);

    for (const f of s.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 3);
      FX.text(ctx, f.text, Math.max(34, Math.min(COLS * T - 34, f.x * T + 7)), f.y * T - (0.9 - f.life) * 16 + 4, 11, f.col);
      ctx.globalAlpha = 1;
    }
    if (s.scare > 0) FX.rr(ctx, 0, 0, Math.max(3, (s.scare / 8) * COLS * T), 2.6, 1.3, "#ffd34d");
    if (s.wait > 0) {
      const y = 7.5 * T;
      const band = ctx.createLinearGradient(0, 0, COLS * T, 0);
      ["rgba(10,6,18,0)", "rgba(10,6,18,0.94)", "rgba(10,6,18,0.94)", "rgba(10,6,18,0)"].forEach((c, i) => band.addColorStop([0, 0.2, 0.8, 1][i], c));
      ctx.fillStyle = band;
      ctx.fillRect(0, y, COLS * T, 26);
      FX.text(ctx, s.msg, (COLS * T) / 2, y + 18.5, 16, s.msg === "ERWISCHT!" ? "#ff5470" : "#ffffff");
    }
  }

  const game = {
    id: "heist", name: "Neon Heist", w: COLS * T, h: ROWS * T, accent: "#5affc8",
    intro: ["Schnapp dir die Geldbündel! Ab 70 % der Beute leuchtet das Fluchtauto unten: einsteigen oder für den Bonus alles holen.", "Mit einer Maske kannst du die Polizei ausschalten. Diamanten bringen 250 $, sind aber schnell wieder weg."],
    keys: ["Wischen oder Pfeiltasten / WASD · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`${"♥".repeat(Math.max(0, s.lives))}${"♡".repeat(LIVES - Math.max(0, s.lives))}  BEUTE ${Math.floor(loot(s) * 100)}%`, `${s.score} $`],
    end: (s) => ["ERWISCHT!", s.level ? `${s.level} ${s.level === 1 ? "Coup" : "Coups"} geschafft.` : "Der erste Coup ging schief. Neuer Versuch?"],
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, MAPS, distances, COLS, ROWS, HOME };
})();

if (typeof module !== "undefined") module.exports = HeistGame;
