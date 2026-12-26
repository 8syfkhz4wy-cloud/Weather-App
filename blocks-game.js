"use strict";

// Fünftes Mini-Spiel im GTA-6-Bereich: «Neon Blocks» – fallende Kisten stapeln. Volle Reihen sind
// verladen und bringen Geld, alle zehn Reihen wird es etwas schneller. Läuft das Lager über, kostet
// das eines von drei Leben und die obere Hälfte wird geräumt. Dialog, Steuerung und Rekord: arcade.js
const BlocksGame = (() => {
  const COLS = 10;
  const ROWS = 20;
  const T = 14;
  const X0 = 4;
  const Y0 = 4;
  const SIDE = X0 + COLS * T + 6; // Spalte rechts mit den nächsten Kisten
  const W = SIDE + 48;
  const H = Y0 * 2 + ROWS * T;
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
    const s = { t: 0, board: Array.from({ length: ROWS }, emptyRow), bag: [], next: [], lines: 0, lives: LIVES, score: 0, done: false, wait: 0.6, msg: "LOS!", flash: null, repeat: 0, dir: "" };
    s.next = [draw7(s), draw7(s), draw7(s)];
    spawn(s);
    return s;
  }

  function spawn(s) {
    const k = s.next.shift();
    s.next.push(draw7(s));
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
    sound("hit");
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
    const full = s.board.map((row, y) => (row.every(Boolean) ? y : -1)).filter((y) => y >= 0);
    if (!full.length) {
      sound("drop");
      return spawn(s);
    }
    s.flash = { rows: full, t: 0.28 };
    sound(full.length === 4 ? "win" : "clear");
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
      } else if (k === "jump") {
        const q = landing(s);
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

  let backdrop = null;
  function scene() {
    if (backdrop) return backdrop;
    backdrop = document.createElement("canvas");
    backdrop.width = W;
    backdrop.height = H;
    const g = backdrop.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, H);
    ["#0d0626", "#2a0f4a", "#5a1a5e"].forEach((c, i) => sky.addColorStop(i / 2, c));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.save();
    g.beginPath();
    g.arc(W / 2 - 22, 190, 52, 0, 7);
    g.clip();
    g.fillStyle = "#a8406e";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#3a1450";
    for (let i = 0; i < 7; i++) g.fillRect(0, 186 + i * 9, W, 1 + i);
    g.restore();
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let x = 0; x < W; x += 20) {
      const y = 215 + Math.floor(r() * 40);
      g.fillStyle = "#12082a";
      g.fillRect(x, y, 18, H - y);
    }
    g.fillStyle = "rgba(8, 4, 20, 0.55)"; // Spielfeld ruhig genug für die Kisten
    g.fillRect(X0, Y0, COLS * T, ROWS * T);
    g.fillStyle = "rgba(255, 255, 255, 0.045)";
    for (let x = 1; x < COLS; x++) g.fillRect(X0 + x * T, Y0, 1, ROWS * T);
    for (let y = 1; y < ROWS; y++) g.fillRect(X0, Y0 + y * T, COLS * T, 1);
    g.strokeStyle = "#ff3d8b";
    g.strokeRect(X0 - 1.5, Y0 - 1.5, COLS * T + 3, ROWS * T + 3);
    return backdrop;
  }

  function draw(ctx, s, calm) {
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    const crate = (x, y, col, n = T) => {
      px(x, y, n - 1, n - 1, col);
      px(x, y, n - 1, 2, "rgba(255,255,255,0.55)");
      px(x, y, 2, n - 1, "rgba(255,255,255,0.25)");
      px(x, y + n - 3, n - 1, 2, "rgba(0,0,0,0.35)");
      px(x + n - 3, y, 2, n - 1, "rgba(0,0,0,0.25)");
    };
    ctx.drawImage(scene(), 0, 0);
    s.board.forEach((row, y) => row.forEach((v, x) => v && crate(X0 + x * T, Y0 + y * T, PIECES[v - 1][0])));
    if (s.flash) {
      const wide = calm ? COLS * T : Math.ceil((1 - s.flash.t / 0.28) * COLS * T);
      for (const y of s.flash.rows) px(X0 + Math.round((COLS * T - wide) / 2), Y0 + y * T, wide, T, "rgba(255,255,255,0.9)");
    } else if (!s.done) {
      const col = PIECES[s.p.k][0];
      // Schatten zeigt, wo die Kiste landet
      ctx.strokeStyle = col;
      for (const [x, y] of cellsOf(landing(s))) if (y >= 0) ctx.strokeRect(X0 + x * T + 1.5, Y0 + y * T + 1.5, T - 4, T - 4);
      for (const [x, y] of cellsOf(s.p)) if (y >= 0) crate(X0 + x * T, Y0 + y * T, col);
    }

    ctx.textAlign = "left";
    ctx.font = "bold 9px monospace";
    const label = (text, y, col = "#c9bfdc") => {
      ctx.fillStyle = col;
      ctx.fillText(text, SIDE, y);
    };
    label("NÄCHSTE", 14);
    s.next.forEach((k, i) => {
      const n = i ? 7 : 10;
      for (const [x, y] of SHAPES[k][0]) crate(SIDE + x * n, [22, 62, 92][i] + y * n, PIECES[k][0], n);
    });
    label("LEVEL", 136);
    label("REIHEN", 176);
    ctx.font = "bold 16px monospace";
    label(String(level(s)), 153, "#ffd34d");
    label(String(s.lines), 193, "#3ddcff");
    if (s.wait > 0) {
      px(X0, 100, COLS * T, 28, "rgba(10,6,18,0.88)");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(s.msg, X0 + (COLS * T) / 2, 120);
    }
  }

  const game = {
    id: "blocks", name: "Neon Blocks", w: W, h: H, accent: "#b14dff", presses: true,
    pad: [["left", "◀", "Links"], ["right", "▶", "Rechts"], ["up", "↻", "Drehen"], ["jump", "⤓", "Fallen lassen"]],
    intro: ["Stapel die Neon-Kisten! Volle Reihen sind verladen und bringen Geld, vier auf einmal am meisten.", "Läuft das Lager über, wird die obere Hälfte geräumt. Das geht zweimal gut."],
    keys: ["Wischen = schieben, Tippen = drehen, nach unten = schneller", "Tastatur: Pfeile / WASD, Leertaste = fallen lassen · P = Pause"],
    fresh, step, draw,
    hud: (s) => [`${"♥".repeat(Math.max(0, s.lives))}${"♡".repeat(LIVES - Math.max(0, s.lives))}`, `${s.score} $`],
    end: (s) => ["LAGER VOLL!", `${s.lines} ${s.lines === 1 ? "Reihe" : "Reihen"} verladen, Level ${level(s)}.`],
  };
  const ui = typeof document !== "undefined" ? Arcade.create(game) : null;
  return { ...(ui || {}), game, SHAPES, COLS, ROWS, fits, cellsOf };
})();

if (typeof module !== "undefined") module.exports = BlocksGame;
