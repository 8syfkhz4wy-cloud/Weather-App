"use strict";

// Fünftes Mini-Spiel im GTA-6-Bereich: «Neon Blocks» – fallende Kisten stapeln. Volle Reihen sind
// verladen und bringen Geld, alle zehn Reihen wird es etwas schneller. Läuft das Lager über, kostet
// das eines von drei Leben und die obere Hälfte wird geräumt. Eine Kiste lässt sich zur Seite legen
// (HALTEN), volle Reihen in Folge bringen einen Serien-Bonus. Dialog, Steuerung und Rekord: arcade.js
const BlocksGame = (() => {
  const COLS = 10;
  const ROWS = 20;
  const T = 14;
  const X0 = 4;
  const Y0 = 4;
  const SIDE = X0 + COLS * T + 6; // Spalte rechts mit den nächsten Kisten
  const W = SIDE + 48;
  const H = Y0 * 2 + ROWS * T;
  const FX = typeof Arcade !== "undefined" ? Arcade.fx : null;
  const LIVES = 3;
  const LOCK = 0.5; // so lange lässt sich eine gelandete Kiste noch schieben
  const PAY = [0, 100, 300, 500, 800];
  // [Farbe, Kantenlänge des Drehfelds, Felder]
  const PIECES = [
    ["#3ddcff", 4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
    ["#ffd34d", 2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
    ["#b14dff", 3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
    ["#5aff8a", 3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
    ["#ff5470", 3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
    ["#4d8bff", 3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
    ["#ff9a3d", 3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
  ];
  // Alle vier Drehungen im Voraus
  const SHAPES = PIECES.map(([, n, cells]) => {
    const out = [cells];
    for (let i = 1; i < 4; i++) out.push(out[i - 1].map(([x, y]) => [n - 1 - y, x]));
    return out;
  });
  const sound = (name) => typeof Arcade !== "undefined" && Arcade.sfx(name);

  const cellsOf = (p) => SHAPES[p.k][p.rot].map(([x, y]) => [p.x + x, p.y + y]);
  const fits = (s, p) => cellsOf(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !s.board[y][x]));
  const emptyRow = () => Array(COLS).fill(0);
  const level = (s) => 1 + Math.floor(s.lines / 10);
  const pace = (s) => Math.max(0.12, 0.9 * 0.86 ** (level(s) - 1)); // Sekunden pro Reihe

  // Jede der sieben Formen kommt einmal, bevor sich eine wiederholt
  function draw7(s) {
    if (!s.bag.length) {
      s.bag = [0, 1, 2, 3, 4, 5, 6];
      for (let i = 6; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]];
      }
    }
    return s.bag.pop();
  }

  function fresh() {
    const s = { t: 0, board: Array.from({ length: ROWS }, emptyRow), bag: [], next: [], lines: 0, lives: LIVES, score: 0, done: false, wait: 0.6, msg: "LOS!", flash: null, repeat: 0, dir: "", hold: -1, held: false, chain: 0, floats: [], sparks: [], shake: 0, thud: [] };
    s.next = [draw7(s), draw7(s), draw7(s)];
    spawn(s);
    return s;
  }

  function spawn(s, swapped = -1) {
    const k = swapped >= 0 ? swapped : s.next.shift();
    if (swapped < 0) s.next.push(draw7(s));
    s.held = false;
    s.p = { k, rot: 0, x: Math.floor((COLS - PIECES[k][1]) / 2), y: k === 0 ? -1 : 0 };
    s.fall = 0;
    s.lock = 0;
    s.nudges = 0;
    if (fits(s, s.p)) return;
    s.lives--;
    if (s.lives <= 0) {
      s.done = true;
      return;
    }
    // Lager läuft über: obere Hälfte räumen
    for (let y = 0; y < ROWS / 2; y++) s.board[y] = emptyRow();
    s.wait = 1.2;
    s.msg = "GERÄUMT!";
    s.chain = 0;
    s.shake = 0.3;
    sound("hit");
  }

  // Kiste zur Seite legen oder mit der gelagerten tauschen, einmal je Kiste
  function hold(s) {
    if (s.held) return;
    const old = s.hold;
    s.hold = s.p.k;
    spawn(s, old);
    s.held = true;
    sound("move");
  }

  function move(s, dx, dy) {
    const q = { ...s.p, x: s.p.x + dx, y: s.p.y + dy };
    if (!fits(s, q)) return false;
    s.p = q;
    if (dx) nudge(s);
    return true;
  }

  // Schieben und Drehen am Boden gibt neue Zeit, aber nicht endlos
  function nudge(s) {
    if (s.nudges++ < 15) s.lock = 0;
  }

  function rotate(s) {
    // passt es am Platz nicht, seitlich oder eine Reihe höher versuchen
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -2]]) {
      const q = { ...s.p, rot: (s.p.rot + 1) % 4, x: s.p.x + dx, y: s.p.y + dy };
      if (!fits(s, q)) continue;
      s.p = q;
      nudge(s);
      sound("move");
      return;
    }
  }

  function settle(s) {
    for (const [x, y] of cellsOf(s.p)) if (y >= 0) s.board[y][x] = s.p.k + 1;
    // kurzes Aufleuchten der gelandeten Kiste
    s.thud = cellsOf(s.p).filter(([, y]) => y >= 0).map(([x, y]) => ({ x, y }));
    s.thudT = 0.16;
    const full = s.board.map((row, y) => (row.every(Boolean) ? y : -1)).filter((y) => y >= 0);
    if (!full.length) {
      s.chain = 0;
      sound("drop");
      return spawn(s);
    }
    s.flash = { rows: full, t: 0.28 };
    s.chain++;
    const extra = s.chain > 1 ? 50 * (s.chain - 1) * level(s) : 0;
    s.score += extra;
    const cy = Y0 + full[0] * T;
    s.floats.push({ text: ["", "", "DOPPEL!", "DREIFACH!", "VIERFACH!"][full.length] || `+${PAY[1] * level(s)}`, x: X0 + 5 * T, y: Math.max(24, cy), life: 0.9, col: "#ffd34d" });
    if (extra) s.floats.push({ text: `SERIE ×${s.chain}  +${extra}`, x: X0 + 5 * T, y: Math.max(40, cy + 16), life: 1.1, col: "#5affc8" });
    if (FX) for (const y of full) for (let x = 0; x < COLS; x++) FX.burst(s, X0 + x * T + 7, Y0 + y * T + 7, [PIECES[s.board[y][x] - 1][0], "#ffffff"], 3, 90);
    if (full.length > 2) s.shake = 0.25;
    sound(full.length === 4 ? "win" : s.chain > 1 ? "combo" : "clear");
  }

  function clearRows(s) {
    const n = s.flash.rows.length;
    const before = level(s);
    s.score += PAY[n] * before;
    s.lines += n;
    s.board = s.board.filter((_, y) => !s.flash.rows.includes(y));
    while (s.board.length < ROWS) s.board.unshift(emptyRow());
    s.flash = null;
    if (level(s) > before) sound("power");
    spawn(s);
  }

  function landing(s) {
    const q = { ...s.p };
    while (fits(s, { ...q, y: q.y + 1 })) q.y++;
    return q;
  }

  function step(s, dt, input) {
    s.t += dt;
    if (FX) FX.age(s, dt, 160);
    s.thudT = Math.max(0, (s.thudT || 0) - dt);
    if (s.wait > 0) {
      s.wait -= dt;
      input.presses.length = 0;
      return;
    }
    if (s.flash) {
      s.flash.t -= dt;
      // Schieben und Drehen bleibt für die nächste Kiste gemerkt, ein zweites «Fallen lassen» nicht
      input.presses = input.presses.filter((k) => k !== "jump");
      if (s.flash.t <= 0) clearRows(s);
      return;
    }
    while (input.presses.length) {
      const k = input.presses.shift();
      if (k === "left") move(s, -1, 0);
      else if (k === "right") move(s, 1, 0);
      else if (k === "up") rotate(s);
      else if (k === "down") {
        if (move(s, 0, 1)) s.score++;
      } else if (k === "hold") hold(s);
      else if (k === "jump") {
        const q = landing(s);
        if (FX && q.y - s.p.y > 2) {
          s.shake = 0.07;
          for (const [x, y] of cellsOf(q)) FX.burst(s, X0 + x * T + 7, Y0 + (y + 1) * T, [PIECES[q.k][0]], 2, 50);
        }
        s.score += (q.y - s.p.y) * 2;
        s.p = q;
        input.presses.length = 0;
        return settle(s);
      }
    }
    // Gedrückt halten: nach kurzer Pause schnell weiterschieben
    const dir = input.held.left === input.held.right ? "" : input.held.left ? "left" : "right";
    if (dir !== s.dir) {
      s.dir = dir;
      s.repeat = 0.2;
    } else if (dir) {
      for (s.repeat -= dt; s.repeat <= 0; s.repeat += 0.05) move(s, dir === "left" ? -1 : 1, 0);
    }
    if (!fits(s, { ...s.p, y: s.p.y + 1 })) {
      s.fall = 0;
      s.lock += dt;
      if (s.lock >= LOCK) settle(s);
      return;
    }
    const every = input.held.down ? Math.min(0.05, pace(s)) : pace(s);
    for (s.fall += dt; s.fall >= every; s.fall -= every) {
      if (!move(s, 0, 1)) break;
      s.lock = 0;
      if (input.held.down) s.score++;
    }
  }

  // ---------- Zeichnen ----------

  // Himmel und Leuchtfarbe wechseln mit dem Level
  const SKIES = [
    ["#0d0626", "#3a1260", "#a82a78", "#ff3d8b"],
    ["#04122c", "#0c3a6e", "#1a8fae", "#3ddcff"],
    ["#160a10", "#5a1a2a", "#d8642a", "#ffb13d"],
    ["#04180f", "#0c4a3a", "#2aa87a", "#5affc8"],
    ["#10052e", "#3a1a9a", "#8a4dff", "#b14dff"],
  ];

  function scene(n) {
    const [a, b, c, neon] = SKIES[n];
    return FX.backdrop("blocks", n, W, H, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, H);
      [a, b, c].forEach((k, i) => sky.addColorStop(i * 0.42, k));
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      let seed = 11 + n;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 70; i++) FX.dot(g, r() * W, r() * 150, 0.3 + r() * 0.5, `rgba(255,255,255,${0.3 + r() * 0.6})`);
      // Sonne mit Streifen
      const sx = W / 2 - 22;
      FX.glow(g, sx, 190, 110, neon, 0.55);
      g.save();
      g.beginPath();
      g.arc(sx, 190, 54, 0, 7);
      g.clip();
      const sun = g.createLinearGradient(0, 136, 0, 244);
      sun.addColorStop(0, "#ffe9a8");
      sun.addColorStop(1, neon);
      g.fillStyle = sun;
      g.fillRect(0, 130, W, 120);
      g.fillStyle = b;
      for (let i = 0; i < 7; i++) g.fillRect(0, 186 + i * 9, W, 1 + i);
      g.restore();
      for (const [base, col, light] of [[205, FX.shade(b, -0.35), 0.35], [232, "#0c0620", 0.8]]) for (let x = -4; x < W; ) {
        const w = 14 + r() * 14;
        const y = base + r() * 34;
        g.fillStyle = col;
        g.fillRect(x, y, w, H - y);
        for (let wy = y + 4; wy < H; wy += 6) for (let wx = x + 3; wx < x + w - 3; wx += 4.5) if (r() > 0.62) {
          g.fillStyle = `rgba(255,214,120,${light * r()})`;
          g.fillRect(wx, wy, 1.8, 2.6);
        }
        x += w + 1;
      }
      // Spielfeld ruhig genug für die Kisten
      FX.rr(g, X0, Y0, COLS * T, ROWS * T, 2, "rgba(8, 4, 20, 0.72)");
      g.fillStyle = "rgba(255, 255, 255, 0.05)";
      for (let x = 1; x < COLS; x++) g.fillRect(X0 + x * T - 0.25, Y0, 0.5, ROWS * T);
      for (let y = 1; y < ROWS; y++) g.fillRect(X0, Y0 + y * T - 0.25, COLS * T, 0.5);
      g.save();
      g.shadowColor = neon;
      g.shadowBlur = 16;
      g.strokeStyle = neon;
      g.lineWidth = 1.4;
      FX.rr(g, X0 - 1.2, Y0 - 1.2, COLS * T + 2.4, ROWS * T + 2.4, 3);
      g.stroke();
      g.stroke();
      g.restore();
      for (const [y, h] of [[Y0, 110], [120, 46]]) {
        FX.rr(g, SIDE - 2, y, W - SIDE, h, 5, "rgba(8, 4, 20, 0.66)");
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 0.7;
        g.stroke();
      }
    }, 4);
  }

  // Kiste wie geschliffenes Neonglas
  function crate(ctx, x, y, col, n = T) {
    const cv = FX.sprite(`crate${col}`, T, T, (g) => {
      const body = g.createLinearGradient(0, 0, T, T);
      [[0, 0.35], [0.45, 0], [1, -0.4]].forEach(([at, k]) => body.addColorStop(at, FX.shade(col, k)));
      FX.rr(g, 0.4, 0.4, T - 0.8, T - 0.8, 2.6, FX.shade(col, -0.55));
      FX.rr(g, 0.7, 0.5, T - 1.4, T - 1.9, 2.4, body);
      const inner = g.createLinearGradient(0, 3, 0, T - 3);
      inner.addColorStop(0, FX.shade(col, -0.22));
      inner.addColorStop(1, FX.shade(col, 0.22));
      FX.rr(g, 3, 2.8, T - 6, T - 6.4, 1.6, inner);
      FX.rr(g, 1.8, 1.3, T - 5, 1.3, 0.6, "rgba(255,255,255,0.75)");
      FX.dot(g, 2.6, 4.4, 0.6, "rgba(255,255,255,0.8)");
    });
    ctx.drawImage(cv, x, y, n, n);
  }

  function draw(ctx, s, calm) {
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    const neon = SKIES[(level(s) - 1) % SKIES.length][3];
    ctx.drawImage(scene((level(s) - 1) % SKIES.length), 0, 0, W, H);
    s.board.forEach((row, y) => row.forEach((v, x) => v && crate(ctx, X0 + x * T, Y0 + y * T, PIECES[v - 1][0])));
    if (s.thudT > 0) for (const c of s.thud) FX.rr(ctx, X0 + c.x * T + 0.5, Y0 + c.y * T + 0.5, T - 1, T - 1, 2.5, `rgba(255,255,255,${s.thudT * 3.6})`);

    // Warnung, wenn der Stapel fast oben ist
    if (s.board.slice(0, 5).some((row) => row.some(Boolean))) {
      const a = 0.25 + Math.sin(s.t * 6) * 0.15;
      const red = ctx.createLinearGradient(0, Y0, 0, Y0 + 60);
      red.addColorStop(0, `rgba(255,42,74,${a})`);
      red.addColorStop(1, "rgba(255,42,74,0)");
      px(X0, Y0, COLS * T, 60, red);
    }

    if (s.flash) {
      const part = 1 - s.flash.t / 0.28;
      const wide = calm ? COLS * T : part * COLS * T;
      for (const y of s.flash.rows) {
        FX.glow(ctx, X0 + 5 * T, Y0 + y * T + 7, 80, neon, 0.8);
        FX.rr(ctx, X0 + (COLS * T - wide) / 2, Y0 + y * T, wide, T, 3, "rgba(255,255,255,0.92)");
      }
    } else if (!s.done) {
      const col = PIECES[s.p.k][0];
      // Schatten zeigt, wo die Kiste landet
      const land = landing(s);
      ctx.save();
      ctx.beginPath();
      ctx.rect(X0, Y0, COLS * T, ROWS * T);
      ctx.clip();
      const mine = cellsOf(s.p);
      const goal = cellsOf(land);
      // Lichtspur von der Kiste bis zum Landeplatz
      for (const x of new Set(mine.map(([cx]) => cx))) {
        const from = Math.max(...mine.filter(([cx]) => cx === x).map(([, y]) => y)) + 1;
        const to = Math.min(...goal.filter(([cx]) => cx === x).map(([, y]) => y));
        if (to > from) {
          ctx.globalAlpha = 0.09;
          px(X0 + x * T, Y0 + from * T, T, (to - from) * T, col);
          ctx.globalAlpha = 1;
        }
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = col;
      for (const [x, y] of goal) {
        ctx.globalAlpha = 0.18;
        FX.rr(ctx, X0 + x * T + 1, Y0 + y * T + 1, T - 2, T - 2, 2.4, col);
        ctx.globalAlpha = 0.9;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // zwischen zwei Reihen weich weitergleiten
      const slip = land.y > s.p.y && !calm ? Math.min(1, s.fall / pace(s)) * T : 0;
      for (const [x, y] of mine) FX.glow(ctx, X0 + x * T + 7, Y0 + y * T + 7 + slip, 15, col, 0.45);
      for (const [x, y] of mine) crate(ctx, X0 + x * T, Y0 + y * T + slip, col);
      ctx.restore();
    }
    FX.sparks(ctx, s);

    const mid = SIDE - 2 + (W - SIDE) / 2;
    FX.text(ctx, "NÄCHSTE", mid, 15, 8.5, "#d9cdf2");
    const small = (k, y, n) => {
      const cells = SHAPES[k][0];
      const xs = cells.map(([x]) => x);
      const ys = cells.map(([, v]) => v);
      const left = mid - ((Math.max(...xs) + Math.min(...xs) + 1) * n) / 2;
      const up = y - ((Math.max(...ys) + Math.min(...ys) + 1) * n) / 2;
      for (const [x, v] of cells) crate(ctx, left + x * n, up + v * n, PIECES[k][0], n);
    };
    s.next.forEach((k, i) => small(k, [35, 67, 95][i], i ? 7 : 9.5));
    FX.text(ctx, "HALTEN", mid, 131, 8.5, "#d9cdf2");
    if (s.hold >= 0) {
      ctx.globalAlpha = s.held ? 0.4 : 1;
      small(s.hold, 149, 8);
      ctx.globalAlpha = 1;
    }
    FX.text(ctx, "LEVEL", mid, 184, 8.5, "#d9cdf2");
    FX.text(ctx, String(level(s)), mid, 203, 19, "#ffd34d");
    FX.text(ctx, "REIHEN", mid, 222, 8.5, "#d9cdf2");
    FX.text(ctx, String(s.lines), mid, 241, 19, "#3ddcff");
    // Fortschritt bis zum nächsten Level
    FX.rr(ctx, mid - 17, 247, 34, 3.4, 1.7, "rgba(255,255,255,0.18)");
    if (s.lines % 10) FX.rr(ctx, mid - 17, 247, 3.4 * (s.lines % 10), 3.4, 1.7, neon);

    for (const f of s.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 3);
      FX.text(ctx, f.text, f.x, f.y - (0.9 - f.life) * 20, 14, f.col);
      ctx.globalAlpha = 1;
    }
    if (s.wait > 0) {
      FX.rr(ctx, X0, 98, COLS * T, 32, 0, "rgba(10,6,18,0.88)");
      FX.text(ctx, s.msg, X0 + (COLS * T) / 2, 120.5, 19, "#ffffff");
    }
  }

  const game = {
    id: "blocks", name: "Neon Blocks", w: W, h: H, accent: "#b14dff", presses: true,
    pad: [["left", "◀", "Links"], ["right", "▶", "Rechts"], ["up", "↻", "Drehen"], ["jump", "⤓", "Fallen lassen"], ["hold", "⇄", "Zur Seite legen"]],
    intro: ["Stapel die Neon-Kisten! Volle Reihen sind verladen und bringen Geld, vier auf einmal am meisten.", "Mit ⇄ legst du eine Kiste für später zur Seite. Läuft das Lager über, wird die obere Hälfte geräumt. Das geht zweimal gut."],
    keys: ["Wischen = schieben, Tippen = drehen, nach unten = schneller", "Tastatur: Pfeile / WASD, Leertaste = fallen lassen, C = zur Seite legen · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`${"♥".repeat(Math.max(0, s.lives))}${"♡".repeat(LIVES - Math.max(0, s.lives))}`, `${s.score} $`],
    end: (s) => ["LAGER VOLL!", `${s.lines} ${s.lines === 1 ? "Reihe" : "Reihen"} verladen, Level ${level(s)}.`],
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, SHAPES, COLS, ROWS, fits, cellsOf };
})();

if (typeof module !== "undefined") module.exports = BlocksGame;
