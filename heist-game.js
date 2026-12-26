"use strict";

// Drittes Mini-Spiel im GTA-6-Bereich: «Neon Heist» – Raubzug durch die Strassen von oben.
// Geldbündel einsammeln, den Streifen ausweichen und dann zum Fluchtauto: Es ist ab 70 % der Beute
// bereit, wer alles holt, bekommt einen Bonus. Mit einer Maske
// (Tarnung) flüchten die Polizisten kurz und lassen sich ausschalten. Mit jedem Coup kommt eine
// Streife dazu (höchstens vier) und ein Leben zurück. Dialog, Steuerung und Rekord: arcade.js
const HeistGame = (() => {
  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);
  const LIVES = 5;
  const QUOTA = 0.7; // Anteil der Beute, ab dem das Fluchtauto bereitsteht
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
  ];
  const THEMES = [
    { road: "#160c2c", wall: "#3a1a63", edge: "#ff3d8b", name: "Strandviertel" },
    { road: "#0b1530", wall: "#173a63", edge: "#3ddcff", name: "Hafen" },
    { road: "#1c0f1e", wall: "#5a2a3a", edge: "#ffb13d", name: "Altstadt" },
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
    const s = { t: 0, level: 0, lives: LIVES, score: 0, done: false, floats: [] };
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

  // Rückgabe true: Coup fertig, nicht weiterlaufen
  function collect(s, e) {
    const k = e.r * COLS + e.c;
    s.dist = distances(s.map, e.c, e.r);
    const before = ready(s);
    if (s.cash.delete(k)) {
      s.score += 10;
      sound("coin");
      if (!before && ready(s)) float(s, "AUTO BEREIT!", { x: 7, y: 10 }, "#5affc8");
    }
    if (s.masks.delete(k)) {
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
    for (const f of s.floats) f.life -= dt;
    s.floats = s.floats.filter((f) => f.life > 0);
    if (s.wait > 0) {
      s.wait -= dt;
      return;
    }
    s.scare = Math.max(0, s.scare - dt);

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
        Object.assign(cop, { c: DEPOT.c, r: DEPOT.r, d: "", p: 0, sleep: 4 });
        continue;
      }
      s.lives--;
      if (s.lives <= 0) s.done = true;
      else {
        sound("hit");
        line(s, "ERWISCHT!");
      }
      return;
    }
  }

  // ---------- Zeichnen ----------

  const drawn = {}; // vorgezeichnete Stadtpläne
  function city(level) {
    const n = level % MAPS.length;
    if (drawn[n]) return drawn[n];
    const cv = document.createElement("canvas");
    cv.width = COLS * T;
    cv.height = ROWS * T;
    const g = cv.getContext("2d");
    const map = MAPS[n];
    const th = THEMES[n];
    g.fillStyle = th.road;
    g.fillRect(0, 0, cv.width, cv.height);
    let seed = 5 + n;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    map.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== "#") return;
      const X = x * T;
      const Y = y * T;
      g.fillStyle = th.wall;
      g.fillRect(X, Y, T, T);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = r() > 0.55 ? "rgba(255,211,77,0.55)" : "rgba(10,6,18,0.45)";
        g.fillRect(X + 3 + (i % 2) * 5, Y + 3 + (i >> 1) * 5, 3, 3);
      }
      // Neonkante überall dort, wo eine Strasse angrenzt
      g.fillStyle = th.edge;
      if (y > 0 && map[y - 1][x] !== "#") g.fillRect(X, Y, T, 1);
      if (y < ROWS - 1 && map[y + 1][x] !== "#") g.fillRect(X, Y + T - 1, T, 1);
      if (x > 0 && row[x - 1] !== "#") g.fillRect(X, Y, 1, T);
      if (x < COLS - 1 && row[x + 1] !== "#") g.fillRect(X + T - 1, Y, 1, T);
    }));
    return (drawn[n] = cv);
  }

  function draw(ctx, s) {
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const blink = (hz) => Math.floor(s.t * hz) % 2 === 0;
    ctx.drawImage(city(s.level), 0, 0);

    // Fluchtauto (leuchtet, sobald alles eingesammelt ist)
    const hx = HOME.c * T;
    const hy = HOME.r * T;
    const car = ready(s);
    if (car && blink(4)) px(hx - 2, hy - 2, T + 4, T + 4, "rgba(90,255,200,0.5)");
    px(hx, hy + 3, T, 8, car ? "#5affc8" : "#5a4a72");
    px(hx + 4, hy + 4, 6, 6, "#0a0612");
    px(hx + T - 1, hy + 4, 1, 2, "#fff6b0");
    px(hx + T - 1, hy + 8, 1, 2, "#fff6b0");

    for (const k of s.cash) {
      const x = (k % COLS) * T;
      const y = Math.floor(k / COLS) * T;
      px(x + 5, y + 5, 5, 3, "#5aff8a");
      px(x + 7, y + 6, 1, 1, "#0c5a2a");
    }
    for (const k of s.masks) {
      const x = (k % COLS) * T;
      const y = Math.floor(k / COLS) * T + (blink(3) ? 0 : 1);
      px(x + 2, y + 4, 10, 5, "#ffd34d");
      px(x + 4, y + 9, 6, 2, "#ffd34d");
      px(x + 4, y + 6, 2, 2, "#0a0612");
      px(x + 8, y + 6, 2, 2, "#0a0612");
    }

    // Figuren: Kopf mit Mütze, dazu Beine im Laufschritt
    const person = (e, shirt, hat, skin) => {
      const at = place(e);
      const x = at.x * T;
      const y = at.y * T;
      const foot = e.d && blink(9) ? 1 : 0;
      px(x + 4, y + 11, 2, 2 - foot, "#0a0612");
      px(x + 8, y + 11, 2, 1 + foot, "#0a0612");
      px(x + 3, y + 7, 8, 4, shirt);
      px(x + 4, y + 2, 6, 5, skin);
      px(x + 3, y + 1, 8, 2, hat);
      return { x, y };
    };
    for (const c of s.cops) {
      const at = place(c);
      if (c.sleep > 0 && !blink(4)) continue; // noch im Revier: blinkt und ist harmlos
      const scared = s.scare > 0 && c.sleep <= 0;
      const pale = scared && (s.scare > 2 || blink(6));
      if (!scared) {
        ctx.fillStyle = blink(5) ? "rgba(255,42,74,0.28)" : "rgba(61,139,255,0.28)";
        ctx.beginPath();
        ctx.arc(at.x * T + 7, at.y * T + 7, 11, 0, 7);
        ctx.fill();
      }
      const { x, y } = person(c, pale ? "#e8f1ff" : c.col, pale ? "#9fb4d8" : "#16225a", "#f0c8a0");
      px(x + 6, y, 2, 2, blink(5) ? "#ff2a4a" : "#3d8bff");
    }
    if (!(s.wait > 0 && s.msg === "ERWISCHT!" && blink(6))) {
      const { x, y } = person(s.me, s.scare > 0 ? "#ffd34d" : "#ff3d8b", "#0a0612", "#e0a878");
      px(s.me.face === "left" ? x + 10 : x + 1, y + 7, 3, 4, "#5aff8a"); // Beutesack
      if (s.scare > 0) px(x + 4, y + 4, 6, 2, "#ffd34d");
    }

    ctx.textAlign = "center";
    ctx.font = "bold 9px monospace";
    for (const f of s.floats) {
      ctx.fillStyle = f.col;
      ctx.fillText(f.text, Math.max(26, Math.min(COLS * T - 26, f.x * T + 7)), f.y * T - (0.9 - f.life) * 14 + 6);
    }
    if (s.scare > 0) px(0, 0, Math.round((s.scare / 8) * COLS * T), 2, "#ffd34d");
    if (s.wait > 0) {
      px(0, 7.5 * T, COLS * T, 24, "rgba(10,6,18,0.85)");
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = s.msg === "ERWISCHT!" ? "#ff5470" : "#ffffff";
      ctx.fillText(s.msg, (COLS * T) / 2, 7.5 * T + 16);
    }
  }

  const game = {
    id: "heist", name: "Neon Heist", w: COLS * T, h: ROWS * T, accent: "#5affc8",
    intro: ["Schnapp dir die Geldbündel! Ab 70 % der Beute leuchtet das Fluchtauto unten: einsteigen oder für den Bonus alles holen.", "Mit einer Maske bist du getarnt: Dann kannst du die Polizei ausschalten."],
    keys: ["Wischen oder Pfeiltasten / WASD · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`${"♥".repeat(Math.max(0, s.lives))}${"♡".repeat(LIVES - Math.max(0, s.lives))}  BEUTE ${Math.floor(loot(s) * 100)}%`, `${s.score} $`],
    end: (s) => ["ERWISCHT!", s.level ? `${s.level} ${s.level === 1 ? "Coup" : "Coups"} geschafft.` : "Der erste Coup ging schief. Neuer Versuch?"],
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, MAPS, distances, COLS, ROWS, HOME };
})();

if (typeof module !== "undefined") module.exports = HeistGame;
