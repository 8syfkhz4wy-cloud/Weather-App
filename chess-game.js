"use strict";

// Zweites Mini-Spiel im GTA-6-Bereich: «Neon Schach» – vollständiges Schach gegen den Computer.
// Pink (Weiss, die Crew) gegen Blau (Schwarz, die Polizei), drei Stärken. Alles läuft im Gerät,
// auch offline. Eine angefangene Partie bleibt im Browser gespeichert.
//
// ChessEngine: Regeln und Computergegner ohne Oberfläche (auch in tests/logik.test.js geprüft).
// Feld 0 = a8, Feld 63 = h1. Figuren: 1 Bauer, 2 Springer, 3 Läufer, 4 Turm, 5 Dame, 6 König;
// positiv = Weiss, negativ = Schwarz.
const ChessEngine = (() => {
  const LETTERS = ".pnbrqk";
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const ALL = [...DIAG, ...STRAIGHT];
  // Rochaderechte als Bits: 1 = K, 2 = Q, 4 = k, 8 = q; Zug von/auf diese Felder löscht sie
  const RIGHTS = { 60: 3, 63: 1, 56: 2, 4: 12, 7: 4, 0: 8 };

  // Für jedes Feld die Zielfelder bzw. Strahlen im Voraus berechnen
  const steps = (dirs) => Array.from({ length: 64 }, (_, i) => dirs
    .map(([r, c]) => [(i >> 3) + r, (i & 7) + c])
    .filter(([r, c]) => r >= 0 && r < 8 && c >= 0 && c < 8)
    .map(([r, c]) => r * 8 + c));
  const rays = (dirs) => Array.from({ length: 64 }, (_, i) => dirs.map(([dr, dc]) => {
    const out = [];
    for (let r = (i >> 3) + dr, c = (i & 7) + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) out.push(r * 8 + c);
    return out;
  }));
  const N_TO = steps(KNIGHT);
  const K_TO = steps(ALL);
  const D_RAYS = rays(DIAG);
  const S_RAYS = rays(STRAIGHT);
  const Q_RAYS = rays(ALL);

  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const name = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3));
  const index = (n) => (8 - Number(n[1])) * 8 + "abcdefgh".indexOf(n[0]);

  function fromFen(fen = START) {
    const [rows, turn, rights, ep, half] = fen.split(" ");
    const b = [];
    for (const ch of rows.replace(/\//g, "")) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) b.push(0);
      else {
        const p = LETTERS.indexOf(ch.toLowerCase());
        b.push(ch === ch.toLowerCase() ? -p : p);
      }
    }
    let castle = 0;
    for (const ch of rights) if (ch !== "-") castle |= 1 << "KQkq".indexOf(ch);
    return { b, turn: turn === "w" ? 1 : -1, castle, ep: ep && ep !== "-" ? index(ep) : -1, half: Number(half) || 0, kings: { 1: b.indexOf(6), "-1": b.indexOf(-6) } };
  }

  // Greift die Seite «by» das Feld sq an?
  function attacked(s, sq, by) {
    const b = s.b;
    for (const f of N_TO[sq]) if (b[f] === 2 * by) return true;
    for (const f of K_TO[sq]) if (b[f] === 6 * by) return true;
    const c = sq & 7;
    const pr = sq + 8 * by; // Bauern der Seite «by» stehen eine Reihe dahinter
    if (pr >= 0 && pr < 64 && ((c > 0 && b[pr - 1] === by) || (c < 7 && b[pr + 1] === by))) return true;
    for (const ray of D_RAYS[sq]) for (const f of ray) {
      if (!b[f]) continue;
      if (b[f] === 3 * by || b[f] === 5 * by) return true;
      break;
    }
    for (const ray of S_RAYS[sq]) for (const f of ray) {
      if (!b[f]) continue;
      if (b[f] === 4 * by || b[f] === 5 * by) return true;
      break;
    }
    return false;
  }
  const inCheck = (s) => attacked(s, s.kings[s.turn], -s.turn);

  // Zug: from, to, promo (0 oder Figur), cap (geschlagene Figur), kind ("", "ep", "double", "castle")
  function pseudo(s, capturesOnly) {
    const { b, turn } = s;
    const out = [];
    const add = (from, to, kind = "", promo = 0, cap = b[to]) => out.push({ from, to, promo, cap, kind });
    for (let i = 0; i < 64; i++) {
      const p = b[i] * turn;
      if (p <= 0) continue;
      if (p === 1) {
        const f = i - 8 * turn;
        const last = f < 8 || f >= 56;
        const pawn = (to) => {
          if (last) for (const q of [5, 4, 3, 2]) add(i, to, "", q);
          else add(i, to);
        };
        if (!b[f] && (!capturesOnly || last)) {
          pawn(f);
          if (!capturesOnly && (i >> 3) === (turn > 0 ? 6 : 1) && !b[f - 8 * turn]) add(i, f - 8 * turn, "double");
        }
        for (const d of [-1, 1]) {
          const c = (i & 7) + d;
          if (c < 0 || c > 7) continue;
          if (b[f + d] * turn < 0) pawn(f + d);
          else if (f + d === s.ep) add(i, f + d, "ep", 0, -turn);
        }
      } else if (p === 2 || p === 6) {
        for (const t of (p === 2 ? N_TO : K_TO)[i]) {
          if (b[t] * turn < 0 || (!b[t] && !capturesOnly)) add(i, t);
        }
        if (p === 6 && !capturesOnly) {
          const own = turn > 0 ? s.castle & 3 : s.castle >> 2;
          if (own && !attacked(s, i, -turn)) {
            if (own & 1 && !b[i + 1] && !b[i + 2] && !attacked(s, i + 1, -turn)) add(i, i + 2, "castle");
            if (own & 2 && !b[i - 1] && !b[i - 2] && !b[i - 3] && !attacked(s, i - 1, -turn)) add(i, i - 2, "castle");
          }
        }
      } else {
        for (const ray of (p === 3 ? D_RAYS : p === 4 ? S_RAYS : Q_RAYS)[i]) for (const t of ray) {
          if (b[t]) {
            if (b[t] * turn < 0) add(i, t);
            break;
          }
          if (!capturesOnly) add(i, t);
        }
      }
    }
    return out;
  }

  // Führt den Zug aus und gibt zurück, was undo() zum Zurücknehmen braucht
  function make(s, m) {
    const { b, turn } = s;
    const old = { castle: s.castle, ep: s.ep, half: s.half, piece: b[m.from] };
    const p = b[m.from] * turn;
    b[m.to] = m.promo ? m.promo * turn : b[m.from];
    b[m.from] = 0;
    if (m.kind === "ep") b[m.to + 8 * turn] = 0;
    if (m.kind === "castle") {
      const short = m.to > m.from;
      b[short ? m.to - 1 : m.to + 1] = 4 * turn;
      b[short ? m.to + 1 : m.to - 2] = 0;
    }
    if (p === 6) s.kings[turn] = m.to;
    s.castle &= ~((RIGHTS[m.from] || 0) | (RIGHTS[m.to] || 0));
    s.ep = m.kind === "double" ? m.from - 8 * turn : -1;
    s.half = p === 1 || m.cap ? 0 : s.half + 1;
    s.turn = -turn;
    return old;
  }
  function undo(s, m, old) {
    const { b } = s;
    const turn = -s.turn;
    s.turn = turn;
    b[m.from] = old.piece;
    b[m.to] = m.kind === "ep" ? 0 : m.cap;
    if (m.kind === "ep") b[m.to + 8 * turn] = m.cap;
    if (m.kind === "castle") {
      const short = m.to > m.from;
      b[short ? m.to - 1 : m.to + 1] = 0;
      b[short ? m.to + 1 : m.to - 2] = 4 * turn;
    }
    if (old.piece * turn === 6) s.kings[turn] = m.from;
    s.castle = old.castle;
    s.ep = old.ep;
    s.half = old.half;
  }

  function moves(s) {
    return pseudo(s, false).filter((m) => {
      const old = make(s, m);
      const ok = !attacked(s, s.kings[-s.turn], s.turn);
      undo(s, m, old);
      return ok;
    });
  }

  // Schlüssel für die Stellungswiederholung; das En-passant-Feld zählt nur, wenn wirklich geschlagen werden kann
  function key(s) {
    const ep = s.ep >= 0 && moves(s).some((m) => m.kind === "ep") ? s.ep : -1;
    return `${s.b.join("")}|${s.turn}|${s.castle}|${ep}`;
  }

  // Weder Seite kann noch matt setzen: König allein, mit einer Leichtfigur oder nur gleichfarbige Läufer
  function insufficient(s) {
    const minor = [];
    for (let i = 0; i < 64; i++) {
      const p = Math.abs(s.b[i]);
      if (p === 0 || p === 6) continue;
      if (p !== 2 && p !== 3) return false;
      minor.push({ p, col: ((i >> 3) + i) & 1 });
    }
    return minor.length < 2 || minor.every((x) => x.p === 3 && x.col === minor[0].col);
  }

  // Ende der Partie? "" = läuft noch. seen: wie oft die aktuelle Stellung schon auf dem Brett war
  function result(s, seen = 1) {
    if (!moves(s).length) return inCheck(s) ? "matt" : "patt";
    if (insufficient(s)) return "material";
    if (seen >= 3) return "wiederholung";
    if (s.half >= 100) return "50zuege";
    return "";
  }

  const code = (m) => name(m.from) + name(m.to) + (m.promo ? LETTERS[m.promo] : "");

  // Deutsche Kurznotation, z. B. Sf3, exd5, 0-0, e8D#
  function notation(s, m) {
    const DE = ["", "", "S", "L", "T", "D", "K"];
    const p = Math.abs(s.b[m.from]);
    let out;
    if (m.kind === "castle") out = m.to > m.from ? "0-0" : "0-0-0";
    else {
      out = DE[p];
      if (p === 1 && m.cap) out += name(m.from)[0];
      else if (p > 1 && p < 6) {
        const twins = moves(s).filter((o) => o.to === m.to && o.from !== m.from && s.b[o.from] === s.b[m.from]);
        if (twins.length) {
          const sameFile = twins.some((o) => (o.from & 7) === (m.from & 7));
          const sameRank = twins.some((o) => o.from >> 3 === m.from >> 3);
          out += !sameFile ? name(m.from)[0] : !sameRank ? name(m.from)[1] : name(m.from);
        }
      }
      out += (m.cap ? "x" : "") + name(m.to) + DE[m.promo];
    }
    const old = make(s, m);
    if (inCheck(s)) out += moves(s).length ? "+" : "#";
    undo(s, m, old);
    return out;
  }

  // ---------- Computergegner ----------

  const VALUE = [0, 100, 320, 330, 500, 900, 0];
  // Feldwerte aus Sicht von Weiss (Reihe 8 zuerst)
  const PST = [
    null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  ];
  const centerDist = (i) => Math.abs((i >> 3) - 3.5) + Math.abs((i & 7) - 3.5);

  // Bewertung aus Sicht der Seite am Zug
  function evaluate(s) {
    let score = 0;
    let heavy = 0; // Figuren ohne Bauern: entscheidet, ob das Endspiel erreicht ist
    for (let i = 0; i < 64; i++) {
      const p = s.b[i];
      if (!p) continue;
      const a = Math.abs(p);
      if (a > 1) heavy += VALUE[a];
      if (a < 6) score += p > 0 ? VALUE[a] + PST[a][i] : -VALUE[a] - PST[a][i ^ 56];
    }
    const wk = s.kings[1];
    const bk = s.kings[-1];
    if (heavy > 2600) score += PST[6][wk] - PST[6][bk ^ 56];
    else {
      score += 8 * (centerDist(bk) - centerDist(wk));
      // Mit klarem Vorteil den gegnerischen König an den Rand drängen
      if (Math.abs(score) > 300) {
        const near = 14 - Math.abs((wk >> 3) - (bk >> 3)) - Math.abs((wk & 7) - (bk & 7));
        score += Math.sign(score) * (12 * centerDist(score > 0 ? bk : wk) + 5 * near);
      }
    }
    return score * s.turn;
  }

  const MATE = 30000;
  const TIMEOUT = {};
  const order = (s, list) => {
    for (const m of list) m.sc = (m.cap ? 10 * VALUE[Math.abs(m.cap)] - VALUE[Math.abs(s.b[m.from])] / 10 + 1000 : 0) + VALUE[m.promo];
    return list.sort((a, b) => b.sc - a.sc);
  };

  // Schlagabtausch zu Ende rechnen, damit nicht mitten im Tausch bewertet wird
  function quiet(s, alpha, beta, clock) {
    if ((++clock.nodes & 255) === 0 && Date.now() > clock.end) throw TIMEOUT;
    const stand = evaluate(s);
    if (stand >= beta) return stand;
    let best = stand;
    alpha = Math.max(alpha, stand);
    for (const m of order(s, pseudo(s, true))) {
      const old = make(s, m);
      let v = null;
      if (!attacked(s, s.kings[-s.turn], s.turn)) v = -quiet(s, -beta, -alpha, clock);
      undo(s, m, old);
      if (v === null) continue;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function search(s, depth, alpha, beta, ply, clock) {
    const check = inCheck(s);
    if (check && ply < 12) depth++; // Schachgebote nicht am Horizont abschneiden
    if (depth <= 0) return quiet(s, alpha, beta, clock);
    if ((++clock.nodes & 255) === 0 && Date.now() > clock.end) throw TIMEOUT;
    if (s.half >= 100 || insufficient(s)) return 0;
    let best = -Infinity;
    for (const m of order(s, pseudo(s, false))) {
      const old = make(s, m);
      let v = null;
      if (!attacked(s, s.kings[-s.turn], s.turn)) v = -search(s, depth - 1, -beta, -alpha, ply + 1, clock);
      undo(s, m, old);
      if (v === null) continue;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    if (best === -Infinity) return check ? -MATE + ply : 0;
    return best;
  }

  // Stärken: noise = Ungenauigkeit in Hundertstel-Bauern, slip = Anteil zufälliger Züge
  const LEVELS = [
    { depth: 1, noise: 90, slip: 0.2, ms: 200 },
    { depth: 2, noise: 25, slip: 0, ms: 500 },
    { depth: 8, noise: 0, slip: 0, ms: 800 },
  ];

  // Bester Zug. counts: Map mit den bisherigen Stellungen (gegen ungewolltes Remis durch Wiederholung)
  function think(state, level, counts = new Map(), random = Math.random) {
    const opt = LEVELS[level];
    const s = { ...state, b: state.b.slice(), kings: { ...state.kings } };
    let list = order(s, moves(s));
    if (!list.length) return null;
    if (random() < opt.slip) return list[Math.floor(random() * list.length)];
    // gleich gute Züge abwechseln, damit nicht jede Partie gleich verläuft
    for (const m of list) {
      m.noise = (random() - 0.5) * 2 * opt.noise + random() * 4;
      const old = make(s, m);
      m.repeat = (counts.get(key(s)) || 0) >= 2;
      undo(s, m, old);
    }
    const clock = { nodes: 0, end: Date.now() + opt.ms };
    let best = list[0];
    for (let depth = 1; depth <= opt.depth; depth++) {
      let top = -Infinity;
      let cur = null;
      try {
        for (const m of list) {
          const old = make(s, m);
          // Fenster um den Zufallsanteil verschieben, sonst wären abgeschnittene Werte nicht vergleichbar
          const v = (m.repeat ? 0 : -search(s, depth - 1, -Infinity, -(top - m.noise), 1, clock)) + m.noise;
          undo(s, m, old);
          m.v = v;
          if (v > top) {
            top = v;
            cur = m;
          }
        }
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        // Der bisher beste Zug wird immer zuerst geprüft: ein Teilergebnis ist also mindestens so gut
        return cur || best;
      }
      best = cur;
      if (Math.abs(top) > MATE - 200) break;
      list = [best, ...list.filter((m) => m !== best)];
    }
    return best;
  }

  return { START, LEVELS, fromFen, moves, make, undo, key, result, inCheck, attacked, notation, code, name, index, think };
})();

const ChessGame = (() => {
  const E = ChessEngine;
  const SAVE_KEY = "neonChess";
  const PIECES = ["", "Bauer", "Springer", "Läufer", "Turm", "Dame", "König"];
  const RIVALS = [
    { name: "Streife", stars: 1, info: "Leicht – macht Fehler" },
    { name: "Detektiv", stars: 3, info: "Mittel – passt auf" },
    { name: "Spezialeinheit", stars: 5, info: "Schwer – rechnet weit voraus" },
  ];
  const BASE = '<path d="M11 40v-3.5c0-1.7 1.2-3 3-3h17c1.8 0 3 1.3 3 3V40z"/>';
  // Eigene Figuren-Silhouetten, 45 × 45
  const SHAPES = [
    "",
    '<path d="M18.5 19h8l-1 3c.8 5 2.7 8.5 5 11.5h-16c2.3-3 4.2-6.5 5-11.5z"/><circle cx="22.5" cy="14" r="5.8"/>',
    '<path d="M13.5 33.5c0-7 6.5-9 6.5-14.5l-5 3.5c-1.5 1-3.5.5-4.2-1l-.8-2c-.4-1 0-2 .7-2.7L17 10l1-5 4.5 3.5c8 .5 11.5 7 11.5 15.5 0 4-1 7-1 9.5z"/><circle class="cp-cut" cx="19" cy="14" r="1.3"/><path class="cp-line" d="M26 13c3 3 4 7 3.5 13"/>',
    '<path d="M22.5 8.5c5 4 7.5 8 7.5 12 0 3-1.5 5-3.7 6l2 7H16.7l2-7c-2.2-1-3.7-3-3.7-6 0-4 2.5-8 7.5-12z"/><circle cx="22.5" cy="6.5" r="2.5"/><path class="cp-line" d="M22.5 15v7M19 18.5h7"/>',
    '<path d="M12 8h5v3.5h3V8h5v3.5h3V8h5v9l-3 3v10.5l2.5 3h-20l2.5-3V20l-3-3z"/><path class="cp-line" d="M15.5 20h14M15.5 30h14"/>',
    '<path d="M8.5 14l6.5 8 1.5-13 6 11 6-11L30 22l6.5-8-4.5 19.5H13z"/><circle cx="8.5" cy="12.5" r="2.3"/><circle cx="16.5" cy="7.5" r="2.3"/><circle cx="28.5" cy="7.5" r="2.3"/><circle cx="36.5" cy="12.5" r="2.3"/><path class="cp-line" d="M14 29.5h17"/>',
    '<path d="M21 3.5h3v3h3v3h-3V14h-3V9.5h-3v-3h3z"/><path d="M22.5 15.5c3-4 12.5-3.5 12.5 3.5 0 5-5 8-6 14.5H16c-1-6.5-6-9.5-6-14.5 0-7 9.5-7.5 12.5-3.5z"/><path class="cp-line" d="M22.5 16v13M16 29.5h13"/>',
  ];
  const svg = (p) => `<svg class="cp ${p > 0 ? "cp-w" : "cp-b"}" viewBox="0 0 45 45" aria-hidden="true">${SHAPES[Math.abs(p)]}${BASE}</svg>`;
  const colour = (side) => (side > 0 ? "Pink" : "Blau");

  let ui;
  let g = null; // Partie: s, me, level, moves [{m, san}], counts, sel, legal, over
  let timer = 0;
  let cursor = 60; // Feld mit Tastaturfokus
  const setup = { level: 0, me: 1 };
  const motion = typeof window !== "undefined" && window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  // ---------- Speichern ----------

  const blank = () => ({ wins: 0, losses: 0, draws: 0, game: null });
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY));
      return v && typeof v === "object" ? { ...blank(), ...v } : blank();
    } catch {
      return blank();
    }
  }
  function save(change) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...load(), ...change }));
    } catch {
      /* privat / gesperrt: dann bleibt die Partie nur bis zum Schliessen der App */
    }
  }
  const saveGame = () => save({ game: g.over ? null : { level: g.level, me: g.me, moves: g.moves.map((x) => E.code(x.m)) } });

  // ---------- Partie ----------

  function create(level, me) {
    const s = E.fromFen();
    return { s, level, me, moves: [], counts: new Map([[E.key(s), 1]]), sel: -1, legal: E.moves(s), over: "" };
  }

  function apply(m) {
    const san = E.notation(g.s, m);
    E.make(g.s, m);
    const k = E.key(g.s);
    const seen = (g.counts.get(k) || 0) + 1;
    g.counts.set(k, seen);
    g.moves.push({ m, san });
    g.sel = -1;
    g.hint = null;
    g.legal = E.moves(g.s);
    g.over = E.result(g.s, seen);
  }

  function replay(level, me, codes) {
    const before = g;
    g = create(level, me);
    for (const c of codes) {
      const m = g.legal.find((x) => E.code(x) === c);
      if (!m || g.over) {
        g = before;
        return false;
      }
      apply(m);
    }
    return true;
  }

  function restore() {
    const v = load().game;
    if (!v || !RIVALS[v.level] || (v.me !== 1 && v.me !== -1) || !Array.isArray(v.moves)) return false;
    return replay(v.level, v.me, v.moves) && !g.over;
  }

  const myTurn = () => !!g && !g.over && g.s.turn === g.me;

  function play(m) {
    const taken = !!m.cap;
    apply(m);
    if (!g.over && typeof Arcade !== "undefined") Arcade.sfx(taken ? "clear" : "drop");
    saveGame();
    render(m);
    if (g.over) finish();
    else rival();
  }

  // Zug des Computers: kurz warten, damit der eigene Zug zuerst zu sehen ist
  function rival() {
    clearTimeout(timer);
    timer = 0;
    if (!g || g.over || g.s.turn === g.me) return;
    timer = setTimeout(() => {
      timer = 0;
      const m = E.think(g.s, g.level, g.counts);
      if (m) play(m);
    }, 450);
  }

  function takeBack() {
    if (!myTurn()) return;
    const n = g.moves.length - 2;
    if (n < 0) return;
    replay(g.level, g.me, g.moves.slice(0, n).map((x) => E.code(x.m)));
    saveGame();
    render();
  }

  function finish() {
    const won = g.over === "matt" && g.s.turn !== g.me;
    const lost = g.over === "matt" && !won;
    const v = load();
    const stats = { wins: v.wins + (won ? 1 : 0), losses: v.losses + (lost ? 1 : 0), draws: v.draws + (won || lost ? 0 : 1) };
    save({ ...stats, game: null });
    const why = {
      patt: "Patt – kein Zug mehr möglich.",
      material: "Zu wenig Figuren für ein Matt.",
      wiederholung: "Dreimal die gleiche Stellung.",
      "50zuege": "50 Züge ohne Bauernzug und ohne Schlagen.",
    };
    if (typeof Arcade !== "undefined") Arcade.sfx(won ? "win" : lost ? "lose" : "power");
    ui.endTitle.textContent = won ? "MISSION ERFÜLLT" : lost ? "ERWISCHT!" : "REMIS";
    ui.endText.textContent = won ? `Schachmatt! ${RIVALS[g.level].name} besiegt in ${Math.ceil(g.moves.length / 2)} Zügen.`
      : lost ? `Schachmatt – ${RIVALS[g.level].name} hat deinen König gestellt.` : why[g.over];
    ui.endStats.textContent = `Siege ${stats.wins} · Niederlagen ${stats.losses} · Remis ${stats.draws}`;
    ui.end.hidden = false;
    ui.again.focus();
  }

  // Tipp: der Computer sucht einen guten Zug und zeigt ihn auf dem Brett
  function showHint() {
    if (!myTurn()) return;
    const m = E.think(g.s, 1, g.counts);
    if (!m) return;
    g.sel = -1;
    g.hint = m;
    if (typeof Arcade !== "undefined") Arcade.sfx("power");
    render();
    ui.status.textContent = `Tipp: ${PIECES[Math.abs(g.s.b[m.from])]} ${E.name(m.from)} → ${E.name(m.to)}`;
  }

  // ---------- Bedienung ----------

  function tap(i) {
    cursor = i;
    if (!myTurn()) return;
    const hits = g.legal.filter((m) => m.from === g.sel && m.to === i);
    if (hits.length > 1) return askPromotion(hits);
    if (hits.length) return play(hits[0]);
    g.hint = null;
    g.sel = g.s.b[i] * g.me > 0 && g.sel !== i ? i : -1;
    render();
  }

  function askPromotion(hits) {
    ui.promo.replaceChildren(...hits.map((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = svg(m.promo * g.me);
      btn.setAttribute("aria-label", PIECES[m.promo]);
      btn.addEventListener("click", () => {
        ui.promoBox.hidden = true;
        play(m);
        focusSquare();
      });
      return btn;
    }));
    ui.promoBox.hidden = false;
    ui.promo.firstChild.focus();
  }

  const focusSquare = () => ui.squares[cursor].focus({ preventScroll: true });

  function onKey(e) {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const r = (cursor >> 3) + step[0] * g.me; // bei gedrehtem Brett laufen die Pfeile mit
    const c = (cursor & 7) + step[1] * g.me;
    if (r < 0 || r > 7 || c < 0 || c > 7) return;
    ui.squares[cursor].tabIndex = -1;
    cursor = r * 8 + c;
    ui.squares[cursor].tabIndex = 0;
    focusSquare();
  }

  // ---------- Anzeige ----------

  // Geschlagene Figuren und Vorsprung in Bauerneinheiten
  function loot(side) {
    const taken = g.moves.filter((x) => x.m.cap * side < 0).map((x) => x.m.cap).sort((a, b) => Math.abs(b) - Math.abs(a));
    const worth = [0, 1, 3, 3, 5, 9, 0];
    const lead = g.s.b.reduce((sum, p) => sum + Math.sign(p) * worth[Math.abs(p)], 0) * side;
    return taken.map(svg).join("") + (lead > 0 ? `<b>+${lead}</b>` : "");
  }

  // moved: gerade ausgeführter Zug, dessen Figur ins Zielfeld gleitet
  function render(moved) {
    const { b } = g.s;
    const targets = new Set(g.sel >= 0 ? g.legal.filter((m) => m.from === g.sel).map((m) => m.to) : []);
    const lastMove = g.moves.length ? g.moves[g.moves.length - 1].m : null;
    const checked = E.inCheck(g.s) ? g.s.kings[g.s.turn] : -1;
    ui.squares.forEach((el, i) => {
      if (el.piece !== b[i]) {
        el.piece = b[i];
        el.innerHTML = b[i] ? svg(b[i]) : "";
      }
      el.tabIndex = i === cursor ? 0 : -1;
      el.classList.toggle("sel", i === g.sel);
      el.classList.toggle("to", targets.has(i));
      el.classList.toggle("last", !!lastMove && (i === lastMove.from || i === lastMove.to));
      el.classList.toggle("check", i === checked);
      el.classList.toggle("hint", !!g.hint && (i === g.hint.from || i === g.hint.to));
      el.setAttribute("aria-pressed", String(i === g.sel));
      el.setAttribute("aria-label", `${E.name(i)}${b[i] ? `, ${PIECES[Math.abs(b[i])]} ${colour(b[i])}` : ", leer"}${targets.has(i) ? ", möglicher Zug" : ""}`);
    });
    const you = g.s.turn === g.me;
    ui.status.textContent = g.over ? "Partie beendet"
      : `${checked >= 0 ? "Schach! " : ""}${you ? "Du bist am Zug" : `${RIVALS[g.level].name} überlegt …`}`;
    ui.status.classList.toggle("alarm", checked >= 0);
    ui.stars.textContent = "★".repeat(RIVALS[g.level].stars) + "☆".repeat(5 - RIVALS[g.level].stars);
    ui.stars.setAttribute("aria-label", `Gegner: ${RIVALS[g.level].name}`);
    ui.lootRival.innerHTML = loot(-g.me);
    ui.lootMe.innerHTML = loot(g.me);
    ui.hint.disabled = !myTurn();
    ui.back.disabled = !myTurn() || g.moves.length < 2;
    ui.log.textContent = g.moves.length
      ? g.moves.map((x, i) => (i % 2 ? x.san : `${i / 2 + 1}. ${x.san}`)).slice(-6 - (g.moves.length % 2)).join("  ")
      : `${colour(1)} beginnt`;
    if (moved && !(motion && motion.matches)) {
      if (moved.cap) blast(moved.kind === "ep" ? moved.to + 8 * g.s.turn * -1 : moved.to, moved.cap);
      slide(moved.from, moved.to);
      if (moved.kind === "castle") slide(...(moved.to > moved.from ? [moved.to + 1, moved.to - 1] : [moved.to - 2, moved.to + 1]));
    }
  }

  // Geschlagene Figur zerspringt in Neonsplitter
  function blast(at, piece) {
    const el = ui.squares[at];
    if (!el || !el.animate) return;
    const col = piece > 0 ? "#ff5fa8" : "#3ddcff";
    const box = document.createElement("i");
    box.className = "csq-blast";
    for (let i = 0; i < 14; i++) {
      const bit = document.createElement("b");
      bit.style.background = i % 3 ? col : "#fff";
      box.append(bit);
      const a = (i / 14) * Math.PI * 2;
      const far = 90 + (i % 4) * 45;
      bit.animate([{ transform: "scale(1.6)", opacity: 1 }, { transform: `translate(${Math.cos(a) * far}%, ${Math.sin(a) * far}%) scale(0.2)`, opacity: 0 }], { duration: 480, delay: 140, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)", fill: "both" });
    }
    const ring = document.createElement("u");
    ring.style.borderColor = col;
    box.append(ring);
    ring.animate([{ transform: "scale(0.2)", opacity: 1 }, { transform: "scale(1.9)", opacity: 0 }], { duration: 420, delay: 140, fill: "both" });
    el.append(box);
    setTimeout(() => box.remove(), 700);
    if (Math.abs(piece) >= 4) ui.board.animate([{ transform: "translate(0)" }, { transform: "translate(-4px, 2px)" }, { transform: "translate(4px, -2px)" }, { transform: "translate(0)" }], { duration: 180, delay: 140 });
  }

  function slide(from, to) {
    const piece = ui.squares[to].firstChild;
    if (!piece || !piece.animate) return;
    const a = ui.squares[from].getBoundingClientRect();
    const z = ui.squares[to].getBoundingClientRect();
    piece.animate([{ transform: `translate(${a.left - z.left}px, ${a.top - z.top}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
  }

  // Bei Blau steht das Brett gedreht: Felder in umgekehrter Reihenfolge einsetzen
  function orient() {
    ui.board.replaceChildren(...(g.me > 0 ? ui.squares : [...ui.squares].reverse()));
    ui.squares.forEach((el, i) => {
      const bottom = g.me > 0 ? i >> 3 === 7 : i >> 3 === 0;
      const left = g.me > 0 ? (i & 7) === 0 : (i & 7) === 7;
      el.dataset.file = bottom ? E.name(i)[0] : "";
      el.dataset.rank = left ? E.name(i)[1] : "";
    });
  }

  function begin() {
    ui.start.hidden = true;
    ui.end.hidden = true;
    cursor = g.me > 0 ? 60 : 4;
    orient();
    render();
    focusSquare();
    rival();
  }

  function newGame() {
    g = create(setup.level, setup.me);
    save({ game: null });
    begin();
  }

  function showStart() {
    clearTimeout(timer);
    timer = 0;
    ui.end.hidden = true;
    ui.promoBox.hidden = true;
    ui.start.hidden = false;
    ui.resume.hidden = !(g && !g.over && g.moves.length);
    if (g) Object.assign(setup, { level: g.level, me: g.me });
    pickSetup();
    (ui.resume.hidden ? ui.go : ui.resume).focus();
  }

  function pickSetup() {
    for (const btn of ui.levels.children) btn.setAttribute("aria-pressed", String(Number(btn.dataset.level) === setup.level));
    for (const btn of ui.sides.children) btn.setAttribute("aria-pressed", String(Number(btn.dataset.side) === setup.me));
    ui.levelInfo.textContent = RIVALS[setup.level].info;
  }

  function open() {
    if (!ui) return;
    if (!ui.dlg.open) ui.dlg.showModal();
    if (!restore()) g = create(setup.level, setup.me);
    orient();
    render();
    showStart();
  }

  // Kulisse: Retro-Sonne, Skyline, Meer und Palmen (eigene Zeichnung)
  function scene() {
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let towers = "";
    let lights = "";
    for (let x = -4; x < 400; ) {
      const w = 16 + Math.floor(r() * 20);
      const h = 18 + Math.floor(r() * 46) * (Math.abs(x + w / 2 - 200) < 60 ? 0.45 : 1);
      towers += `M${x} 130V${130 - h}h${w}V130z`;
      for (let y = 130 - h + 5; y < 124; y += 7) for (let lx = x + 4; lx < x + w - 4; lx += 6) if (r() > 0.55) lights += `M${lx} ${y}h2.5v3h-2.5z`;
      x += w + 2;
    }
    const stripes = [92, 101, 109, 116, 122].map((y, i) => `<rect x="140" y="${y}" width="120" height="${2 + i}" fill="#7a1f78"/>`).join("");
    const palm = (x, k) => `<g transform="translate(${x} 170) scale(${k} 1)" fill="#0d0620"><path d="M-3 0C-1-40 2-70 10-98l4 1C7-68 5-38 5 0z"/><path d="M12-98c-14-14-32-14-42 0 14-6 28-5 42 0zM12-98c-20-4-34 6-38 22 10-12 24-18 38-22zM12-98c10-16 28-20 42-8-16-3-28 1-42 8zM12-98c20-6 36 2 42 18-12-10-26-16-42-18zM12-98c2-14-6-26-18-28 8 8 14 16 18 28zM12-98c12 6 16 18 12 32-2-12-6-22-12-32z"/></g>`;
    return `<svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b0b3f"/><stop offset=".5" stop-color="#7a1f78"/><stop offset=".8" stop-color="#ff4f8b"/><stop offset="1" stop-color="#ff9a5a"/></linearGradient>
      <linearGradient id="cs-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe06a"/><stop offset="1" stop-color="#ff3d8b"/></linearGradient>
      <linearGradient id="cs-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8327f"/><stop offset="1" stop-color="#1a0d3c"/></linearGradient><radialGradient id="cp-pink" cx=".35" cy=".2" r="1"><stop offset="0" stop-color="#ffe3f1"/><stop offset=".45" stop-color="#ff7ab8"/><stop offset="1" stop-color="#c21d6c"/></radialGradient>
      <radialGradient id="cp-blue" cx=".35" cy=".2" r="1"><stop offset="0" stop-color="#3f86c9"/><stop offset=".45" stop-color="#143a78"/><stop offset="1" stop-color="#061230"/></radialGradient><clipPath id="cs-disc"><circle cx="200" cy="84" r="46"/></clipPath></defs>
      <rect y="-400" width="400" height="401" fill="#1b0b3f"/><rect width="400" height="131" fill="url(#cs-sky)"/><circle cx="200" cy="84" r="46" fill="url(#cs-sun)"/><g clip-path="url(#cs-disc)">${stripes}</g>
      <path d="${towers}" fill="#1a0d3c"/><path d="${lights}" fill="#ffd34d" opacity=".75"/>
      <rect y="130" width="400" height="40" fill="url(#cs-sea)"/><path d="M160 136h80M172 143h56M182 150h36M190 157h20" stroke="#ffb36b" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      ${palm(62, 1)}${palm(344, -1)}</svg>`;
  }

  function init() {
    const q = (id) => document.getElementById(id);
    const dlg = q("chess-dialog");
    const btn = q("chess-play");
    if (!dlg || !btn) return;
    ui = {
      dlg, board: q("chess-board"), status: q("chess-status"), stars: q("chess-stars"), lootRival: q("chess-loot-rival"), lootMe: q("chess-loot-me"),
      log: q("chess-log"), back: q("chess-back"), hint: q("chess-hint"), start: q("chess-start"), levels: q("chess-levels"), sides: q("chess-sides"), levelInfo: q("chess-level-info"),
      go: q("chess-go"), resume: q("chess-resume"), end: q("chess-end"), endTitle: q("chess-end-title"), endText: q("chess-end-text"), endStats: q("chess-end-stats"),
      again: q("chess-again"), promoBox: q("chess-promo"), promo: q("chess-promo-pick"),
    };
    ui.squares = Array.from({ length: 64 }, (_, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `csq ${((i >> 3) + i) & 1 ? "dark" : "light"}`;
      el.dataset.sq = E.name(i);
      el.piece = 0;
      el.addEventListener("click", () => tap(i));
      return el;
    });
    q("chess-scene").innerHTML = scene();
    btn.addEventListener("click", open);
    ui.board.addEventListener("keydown", onKey);
    ui.levels.addEventListener("click", (e) => {
      const b = e.target.closest("[data-level]");
      if (b) setup.level = Number(b.dataset.level);
      pickSetup();
    });
    ui.sides.addEventListener("click", (e) => {
      const b = e.target.closest("[data-side]");
      if (b) setup.me = Number(b.dataset.side);
      pickSetup();
    });
    ui.go.addEventListener("click", newGame);
    ui.resume.addEventListener("click", begin);
    ui.again.addEventListener("click", showStart);
    ui.back.addEventListener("click", takeBack);
    ui.hint.addEventListener("click", showHint);
    q("chess-new").addEventListener("click", showStart);
    q("chess-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("close", () => {
      clearTimeout(timer);
      timer = 0;
    });
  }

  return { init, open, state: () => g };
})();

if (typeof document !== "undefined") ChessGame.init();
if (typeof module !== "undefined") module.exports = ChessEngine;
