"use strict";

// Gemeinsamer Spielautomat für die Mini-Spiele «Neon Heist» (heist-game.js), «Neon Jump»
// (jump-game.js) und «Neon Blocks» (blocks-game.js): Vollbild-Dialog, Spielfeld, Steuerung (Tasten, Wischen, Daumen-Knöpfe),
// Pause, Rekord. Töne (sfx) und Rekord auf der Kachel (badge) nutzen alle Spiele. Die Spiele selbst liefern nur Zustand, Rechenschritt und Bild.
//
// game: { id, name, w, h, accent, intro: [Absätze], keys, pad (true = Lenken und Springen,
//         oder Liste [Taste, Zeichen, Name]), presses (jeden Druck einzeln melden), fresh(), step(s, dt, input),
//         draw(ctx, s, calm) in Spielfeld-Einheiten (s.shake = Sekunden Wackeln), hud(s) → [links, rechts], end(s) → [Titel, Text] }
// step setzt s.done = true, wenn das Spiel vorbei ist; s.score ist die Punktzahl für den Rekord.
const Arcade = (() => {
  const KEYS = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", Space: "jump", KeyC: "hold",
  };
  const motion = typeof window !== "undefined" && window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  // ---------- Grafik-Baukasten für alle Pixel-Spiele: vierfache Auflösung, Lichter, runde Formen ----------

  const SCALE = 4; // Bildpunkte je Spielfeld-Einheit
  const FONT = '"Avenir Next Condensed", Futura, "Arial Narrow", "Roboto Condensed", system-ui, sans-serif';
  const fx = (() => {
    const cache = new Map();
    // Einmal gezeichnetes Bild, danach nur noch kopiert (w × h in Spielfeld-Einheiten)
    function sprite(key, w, h, paint, scale = SCALE) {
      let cv = cache.get(key);
      if (!cv) {
        cv = document.createElement("canvas");
        cv.width = Math.ceil(w * scale);
        cv.height = Math.ceil(h * scale);
        const g = cv.getContext("2d");
        g.scale(scale, scale);
        paint(g);
        cache.set(key, cv);
      }
      return cv;
    }
    // Grosse Kulissen: nur die letzte je Gruppe behalten, das schont den Speicher auf dem iPhone
    function backdrop(group, key, w, h, paint, scale = 2) {
      const id = `${group}:${key}`;
      if (!cache.has(id)) for (const k of [...cache.keys()]) if (k.startsWith(`${group}:`)) {
        cache.get(k).width = 0;
        cache.delete(k);
      }
      return sprite(id, w, h, paint, scale);
    }
    function rr(g, x, y, w, h, r, col) {
      const q = Math.min(r, w / 2, h / 2);
      g.beginPath();
      g.moveTo(x + q, y);
      g.arcTo(x + w, y, x + w, y + h, q);
      g.arcTo(x + w, y + h, x, y + h, q);
      g.arcTo(x, y + h, x, y, q);
      g.arcTo(x, y, x + w, y, q);
      g.closePath();
      if (col) {
        g.fillStyle = col;
        g.fill();
      }
    }
    function dot(g, x, y, r, col, ry = r) {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, r, ry, 0, 0, 7);
      g.fill();
    }
    // Farbe aufhellen (k > 0) oder abdunkeln (k < 0), hex = "#rrggbb"
    function shade(hex, k) {
      const n = parseInt(hex.slice(1), 16);
      const to = k > 0 ? 255 : 0;
      return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * Math.abs(k))).join(",")})`;
    }
    // Weiches Licht
    function glow(g, x, y, r, col, a = 0.5) {
      const cv = sprite(`glow${col}`, 16, 16, (c) => {
        const grad = c.createRadialGradient(8, 8, 0, 8, 8, 8);
        grad.addColorStop(0, col);
        grad.addColorStop(0.45, `${col}55`);
        grad.addColorStop(1, `${col}00`);
        c.fillStyle = grad;
        c.fillRect(0, 0, 16, 16);
      });
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = a;
      g.drawImage(cv, x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    // Lichtkegel nach oben ab (0, 0): breit vorne, ausgeblendet am Ende
    const cone = (col, w, h) => sprite(`cone${col}${w}${h}`, w, h, (c) => {
      const grad = c.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, `${col}aa`);
      grad.addColorStop(1, `${col}00`);
      c.fillStyle = grad;
      c.globalAlpha = 0.16;
      for (let i = 0; i < 9; i++) { // viele schmale Kegel übereinander ergeben einen weichen Rand
        const half = (w / 2) * (1 - i * 0.085);
        c.beginPath();
        c.moveTo(w / 2 - 4 + i * 0.2, h);
        c.quadraticCurveTo(w / 2 - half, h * 0.25, w / 2 - half * 0.8, 0);
        c.lineTo(w / 2 + half * 0.8, 0);
        c.quadraticCurveTo(w / 2 + half, h * 0.25, w / 2 + 4 - i * 0.2, h);
        c.fill();
      }
    });
    function text(g, str, x, y, size, col, align = "center") {
      g.font = `italic 800 ${size}px ${FONT}`;
      g.textAlign = align;
      g.lineJoin = "round";
      g.lineWidth = size / 4;
      g.strokeStyle = "rgba(10,6,18,0.85)";
      g.strokeText(str, x, y);
      g.fillStyle = col;
      g.fillText(str, x, y);
    }
    // Schwebende Texte und Funken: Listen im Spielzustand
    function age(s, dt, gravity = 0) {
      for (const f of s.floats) f.life -= dt;
      s.floats = s.floats.filter((f) => f.life > 0);
      for (const p of s.sparks) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += gravity * dt;
        p.life -= dt;
      }
      s.sparks = s.sparks.filter((p) => p.life > 0);
      s.shake = Math.max(0, (s.shake || 0) - dt);
    }
    function burst(s, x, y, cols, n = 10, speed = 80) {
      for (let i = 0; i < n && s.sparks.length < 160; i++) {
        const a = Math.random() * 6.3;
        const v = speed * (0.3 + Math.random() * 0.7);
        s.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.35, col: cols[i % cols.length] });
      }
    }
    function sparks(g, s) {
      g.globalCompositeOperation = "lighter";
      for (const p of s.sparks) {
        const r = 0.6 + Math.min(1.4, p.life * 3);
        g.globalAlpha = Math.min(1, p.life * 4);
        g.fillStyle = p.col;
        g.fillRect(p.x - r / 2, p.y - r / 2, r, r);
        g.globalAlpha *= 0.3;
        g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }

    // Autos von oben, Fahrtrichtung nach oben; (x, y) = Mitte und Oberkante, angle in Bogenmass
    const CAR = { w: 18, h: 28 };
    function car(g, x, y, col, kind = "sedan", angle = 0) {
      const cv = sprite(`car${kind}${col}`, CAR.w, CAR.h, (c) => {
        c.translate(3, 3);
        const sport = kind === "sport";
        rr(c, -0.6, 2.6, 13.6, 21, 4, "rgba(0,0,0,0.4)"); // Schatten
        for (const [a, b] of [[-0.8, 3], [10.8, 3], [-0.8, 14.5], [10.8, 14.5]]) rr(c, a, b, 2, 5, 0.8, "#08050f");
        const paint = c.createLinearGradient(0, 0, 12, 0);
        for (const [at, k] of [[0, -0.45], [0.2, 0], [0.42, 0.28], [0.65, 0], [1, -0.5]]) paint.addColorStop(at, shade(col, k));
        rr(c, 0, 0, 12, 22, sport ? 4 : 3, paint);
        rr(c, 1.6, 0.5, 8.8, 5, 2.5, "rgba(255,255,255,0.12)");
        rr(c, 1.7, 5.4, 8.6, 12.4, 2.6, "#0c1330"); // Kabine
        const glass = c.createLinearGradient(2, 5, 10, 10);
        glass.addColorStop(0, "#8fb4ff");
        glass.addColorStop(0.5, "#24407f");
        glass.addColorStop(1, "#101c40");
        rr(c, 2.3, 5.9, 7.4, 3.4, 1.4, glass);
        rr(c, 2.6, 14.6, 6.8, 2.4, 1.2, "#22386f");
        rr(c, 2.3, 9.2, 7.4, 5.4, 1.2, kind === "police" ? "#f6f3ff" : paint);
        if (kind === "police") {
          rr(c, 0.4, 0.6, 11.2, 4.6, 2.6, "#141026");
          rr(c, 0.4, 18, 11.2, 3.4, 1.8, "#141026");
        }
        if (sport) {
          c.fillStyle = "#ffffff";
          for (const sx of [4.4, 6.6]) for (const [sy, sh] of [[0.4, 5], [9.4, 5], [17.6, 4]]) c.fillRect(sx, sy, 1, sh);
          rr(c, -0.4, 20.2, 12.8, 2.1, 1, shade(col, -0.35)); // Heckflügel
        }
        if (kind === "taxi") {
          rr(c, 3, 11, 6, 2.4, 0.6, "#0a0612");
          rr(c, 4, 11.6, 4, 1.2, 0.4, "#ffffff");
        }
        for (const sx of [0.9, 8.5]) {
          rr(c, sx, 0.2, 2.6, 1.3, 0.6, "#fff9d0");
          rr(c, sx, 20.8, 2.6, 1.1, 0.5, "#ff2a4a");
        }
      });
      g.save();
      g.translate(x, y + 11);
      if (angle) g.rotate(angle);
      glow(g, 0, 12, 7, "#ff2a4a", 0.4);
      g.drawImage(cv, -9, -14, CAR.w, CAR.h);
      g.restore();
    }

    // Figur von vorne (Heist): (x, y) = Mitte und Füsse, etwa 14 hoch
    function person(g, px, py, o) {
      const x = 0;
      const y = 0;
      g.save();
      g.translate(px, py + 0.6);
      g.scale(1.14, 1.14);
      const swing = o.walk ? Math.sin(o.t * 16) : 0;
      dot(g, x, y, 4.2, "rgba(0,0,0,0.4)", 1.5);
      rr(g, x - 2.9, y - 4 + Math.max(0, swing), 2.3, 4 - Math.max(0, swing), 0.9, "#191230");
      rr(g, x + 0.6, y - 4 + Math.max(0, -swing), 2.3, 4 - Math.max(0, -swing), 0.9, "#191230");
      rr(g, x - 4.6, y - 8.2 - swing * 0.5, 1.9, 4.4, 0.9, shade(o.shirt, -0.25));
      rr(g, x + 2.7, y - 8.2 + swing * 0.5, 1.9, 4.4, 0.9, shade(o.shirt, -0.25));
      rr(g, x - 3.5, y - 8.8, 7, 5.8, 1.8, o.shirt);
      rr(g, x - 3.5, y - 8.8, 3, 5.8, 1.6, "rgba(255,255,255,0.16)");
      dot(g, x, y - 11.2, 3.3, o.skin);
      const look = o.look || 0;
      if (o.mask) rr(g, x - 3.3, y - 12, 6.6, 1.9, 0.9, o.mask);
      dot(g, x - 1.2 + look, y - 11, 0.55, "#0a0612");
      dot(g, x + 1.2 + look, y - 11, 0.55, "#0a0612");
      rr(g, x - 3.6, y - 15, 7.2, 3, 1.5, o.hat);
      rr(g, x - 4.2 + look, y - 12.7, 8.4, 1, 0.5, shade(o.hat, -0.35));
      g.restore();
    }

    return { SCALE, sprite, backdrop, rr, dot, shade, glow, cone, text, age, burst, sparks, car, person };
  })();

  // ---------- Töne: kurze Synthesizer-Klänge, keine Dateien. Der Lautsprecher-Knopf der App schaltet sie aus. ----------

  // [Wellenform, Tonhöhe Anfang → Ende (Hz), Länge (s), Lautstärke, Beginn (s)]
  const SOUNDS = {
    coin: [["square", 990, 1320, 0.07, 0.035, 0]],
    jump: [["square", 240, 520, 0.12, 0.04, 0]],
    near: [["triangle", 700, 1250, 0.09, 0.07, 0]],
    nitro: [["sawtooth", 90, 620, 0.55, 0.07, 0], ["square", 330, 990, 0.35, 0.025, 0.08]],
    combo: [["square", 660, 990, 0.09, 0.045, 0], ["square", 990, 1480, 0.14, 0.045, 0.08]],
    move: [["triangle", 420, 480, 0.04, 0.06, 0]],
    drop: [["triangle", 180, 70, 0.1, 0.16, 0]],
    hit: [["sawtooth", 220, 50, 0.28, 0.1, 0]],
    power: [["square", 440, 440, 0.07, 0.04, 0], ["square", 660, 660, 0.07, 0.04, 0.07], ["square", 880, 880, 0.12, 0.04, 0.14]],
    clear: [["square", 523, 523, 0.07, 0.045, 0], ["square", 784, 1046, 0.14, 0.045, 0.07]],
    win: [["square", 523, 523, 0.1, 0.045, 0], ["square", 659, 659, 0.1, 0.045, 0.1], ["square", 784, 784, 0.1, 0.045, 0.2], ["square", 1046, 1046, 0.28, 0.045, 0.3]],
    lose: [["sawtooth", 330, 300, 0.16, 0.06, 0], ["sawtooth", 247, 220, 0.16, 0.06, 0.17], ["sawtooth", 165, 90, 0.4, 0.06, 0.34]],
  };
  let audio = null;
  let lastSound = {};
  function sfx(name) {
    if (typeof window === "undefined" || !SOUNDS[name]) return;
    if (typeof OpenSound !== "undefined" && !OpenSound.enabled()) return;
    const now = performance.now();
    if (now - (lastSound[name] || -1000) < 45) return; // viele Münzen auf einmal: ein Ton genügt
    lastSound[name] = now;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state !== "running") audio.resume()?.catch?.(() => {});
      for (const [type, from, to, len, vol, at] of SOUNDS[name]) {
        const t = audio.currentTime + at;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + len);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + len);
      }
    } catch {
      /* kein Ton möglich: das Spiel läuft trotzdem */
    }
  }

  // Rekord oben rechts auf der Kachel des Spiels
  function badge(id, text) {
    const tile = document.getElementById(`${id}-play`);
    if (!tile || !text) return;
    let node = tile.querySelector(".gta-play-best");
    if (!node) tile.append((node = document.createElement("span")));
    node.className = "gta-play-best";
    node.textContent = `★ ${text}`;
    node.setAttribute("aria-label", `Rekord ${text}`);
  }

  // held: gedrückte Richtungen, dir: zuletzt gewählte Richtung, jump: Sprung angefordert (vom Spiel quittiert),
  // presses: jeder einzelne Druck der Reihe nach (nur für Spiele mit "presses")
  const newInput = () => ({ held: { left: false, right: false, up: false, down: false, jump: false }, dir: "", jump: false, presses: [] });

  function create(game) {
    const button = document.getElementById(`${game.id}-play`);
    if (!button) return null;
    const dlg = document.createElement("dialog");
    dlg.id = `${game.id}-dialog`;
    dlg.className = `game arcade${game.pad ? " has-pad" : ""}`;
    dlg.style.setProperty("--neon", game.accent);
    dlg.setAttribute("aria-label", game.name);
    dlg.innerHTML = `
      <div class="game-head">
        <span class="arcade-hud" data-ui="left"></span>
        <span class="arcade-hud right" data-ui="right"></span>
        <button type="button" class="game-close" data-ui="pause" aria-label="Pause">❚❚</button>
        <button type="button" class="game-close" data-ui="close" aria-label="Schliessen">✕</button>
      </div>
      <div class="game-stage">
        <canvas data-ui="canvas" width="${game.w * SCALE}" height="${game.h * SCALE}" tabindex="0" aria-label="Spielfeld: ${game.keys[0]}"></canvas>
      </div>
      ${Array.isArray(game.pad) ? `<div class="arcade-pad arcade-keys">${game.pad.map(([k, sign, label]) => `<button type="button" tabindex="-1" data-key="${k}" aria-label="${label}">${sign}</button>`).join("")}</div>`
        : game.pad ? `<div class="arcade-pad" aria-hidden="true">
        <div class="arcade-steer" data-ui="steer"><i>◀</i><i>▶</i></div><div class="arcade-jump" data-ui="jump">▲</div>
      </div>` : ""}
      <div class="game-screen" data-ui="screen">
        <h2 data-ui="title"></h2>
        <div class="arcade-text" data-ui="text"></div>
        <button type="button" data-ui="go"></button>
      </div>`;
    document.body.append(dlg);
    const ui = Object.fromEntries([...dlg.querySelectorAll("[data-ui]")].map((el) => [el.dataset.ui, el]));
    const ctx = ui.canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";

    const bestKey = `${game.id}Best`;
    let memory = 0; // Rekord, falls der Speicher gesperrt ist
    const best = () => {
      try {
        return Math.max(memory, Number(localStorage.getItem(bestKey)) || 0);
      } catch {
        return memory;
      }
    };
    const keepBest = (n) => {
      memory = n;
      try {
        localStorage.setItem(bestKey, String(n));
      } catch {
        /* privat / gesperrt: gilt dann nur bis zum Schliessen der App */
      }
      badge(game.id, `${n} $`);
    };

    if (best()) badge(game.id, `${best()} $`);

    let s = null;
    let input = newInput();
    let running = false;
    let raf = 0;
    let last = 0;

    function show(title, paragraphs, label) {
      ui.title.textContent = title;
      ui.text.replaceChildren(...paragraphs.map(([text, cls]) => {
        const p = document.createElement("p");
        p.textContent = text;
        if (cls) p.className = cls;
        return p;
      }));
      ui.go.textContent = label;
      ui.screen.hidden = false;
      ui.go.focus();
    }

    function paint() {
      const calm = !!(motion && motion.matches);
      const jolt = () => (s.shake > 0 && !calm ? (Math.random() - 0.5) * 24 * Math.min(0.3, s.shake) : 0);
      ctx.setTransform(SCALE, 0, 0, SCALE, jolt() * SCALE / 2, jolt() * SCALE / 2);
      game.draw(ctx, s, calm);
      const [left, right] = game.hud(s);
      if (ui.left.textContent !== left) ui.left.textContent = left;
      if (ui.right.textContent !== right) ui.right.textContent = right;
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      game.step(s, dt, input);
      paint();
      if (s.done) finish();
      else raf = requestAnimationFrame(frame);
    }

    function halt() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
      input = newInput(); // losgelassene Tasten kommen ausserhalb nie an
    }

    function run() {
      ui.screen.hidden = true;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
      ui.canvas.focus({ preventScroll: true });
    }

    function finish() {
      halt();
      const old = best();
      const record = s.score > old;
      if (record) keepBest(s.score);
      const [title, text] = game.end(s);
      sfx(s.won || record ? "win" : "lose");
      show(title, [[text], [record ? `Neuer Rekord: ${s.score} $` : `${s.score} $ · Rekord ${old} $`, "game-keys"]], "Nochmal");
    }

    function pause() {
      if (!running) return;
      halt();
      show("PAUSE", [[`${s.score} $ bisher`]], "Weiter");
    }

    function go() {
      if (!s || s.done) {
        s = game.fresh();
        paint();
      }
      run();
    }

    // Spielfeld so gross wie möglich, ohne Verzerrung
    function fit() {
      const stage = ui.canvas.parentElement;
      const scale = Math.min((stage.clientWidth - 4) / game.w, (stage.clientHeight - 4) / game.h);
      if (scale <= 0) return;
      ui.canvas.style.width = `${Math.floor(game.w * scale)}px`;
      ui.canvas.style.height = `${Math.floor(game.h * scale)}px`;
    }

    function open() {
      if (!dlg.open) dlg.showModal();
      fit();
      s = game.fresh();
      paint();
      const record = best();
      show(game.name.toUpperCase(), [...game.intro.map((t) => [t]), ...game.keys.map((t) => [t, "game-keys"]), ...(record ? [[`Rekord ${record} $`, "game-keys"]] : [])], "Los geht's");
    }

    button.addEventListener("click", open);
    ui.go.addEventListener("click", go);
    ui.pause.addEventListener("click", pause);
    ui.close.addEventListener("click", () => {
      leave(); // sofort anhalten, das "close"-Ereignis kommt erst etwas später
      dlg.close();
    });
    // Mitten im Spiel geschlossen: ein neuer Rekord zählt trotzdem
    function leave() {
      halt();
      if (s && s.score > best()) keepBest(s.score);
    }
    dlg.addEventListener("close", leave);

    dlg.addEventListener("keydown", (e) => {
      if (!running) return;
      if (e.code === "KeyP") {
        e.preventDefault();
        return pause();
      }
      const k = KEYS[e.code];
      if (!k || e.target.tagName === "BUTTON" && k === "jump") return;
      e.preventDefault();
      if (!e.repeat) {
        if (k === "jump" || k === "up") input.jump = true;
        if (k !== "jump") input.dir = k;
        if (game.presses) input.presses.push(k);
      }
      input.held[k] = true;
    });
    dlg.addEventListener("keyup", (e) => {
      if (KEYS[e.code]) input.held[KEYS[e.code]] = false;
    });

    // Wischen auf und neben dem Spielfeld: jede deutliche Bewegung setzt die Richtung, auch ohne loszulassen
    let anchor = null;
    const stage = ui.canvas.parentElement;
    // Nur der erste Finger zählt: ein zweiter (z. B. der Handballen) darf das Wischen nicht verreissen
    let finger = null;
    stage.addEventListener("pointerdown", (e) => {
      if (anchor) return;
      finger = e.pointerId;
      anchor = { x: e.clientX, y: e.clientY, tap: true };
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!anchor || e.pointerId !== finger) return;
      const dx = e.clientX - anchor.x;
      const dy = e.clientY - anchor.y;
      if (game.presses) {
        // je gut 22 px Fingerweg ein Schritt, der Finger darf liegen bleiben
        const wide = Math.abs(dx) > Math.abs(dy);
        const n = Math.floor(Math.abs(wide ? dx : dy) / 22);
        if (!n) return;
        const k = wide ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "";
        if (running && k) for (let i = 0; i < n; i++) input.presses.push(k);
        anchor = { x: e.clientX, y: e.clientY, tap: false };
        return;
      }
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
      input.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      anchor = { x: e.clientX, y: e.clientY };
    });
    for (const type of ["pointerup", "pointercancel"]) stage.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      if (game.presses && running && anchor && anchor.tap && type === "pointerup") input.presses.push("up");
      anchor = null;
    });

    for (const b of dlg.querySelectorAll("[data-key]")) {
      const k = b.dataset.key;
      b.addEventListener("pointerdown", (e) => {
        b.setPointerCapture?.(e.pointerId);
        if (!running) return;
        input.presses.push(k);
        input.held[k] = true;
      });
      for (const type of ["pointerup", "pointercancel"]) b.addEventListener(type, () => (input.held[k] = false));
    }

    if (game.pad && !Array.isArray(game.pad)) {
      // Lenken: linke oder rechte Hälfte, der Daumen darf hinüberrutschen
      const steer = (e) => {
        const r = ui.steer.getBoundingClientRect();
        const right = e.clientX > r.left + r.width / 2;
        input.held.left = !right;
        input.held.right = right;
      };
      ui.steer.addEventListener("pointerdown", (e) => {
        ui.steer.setPointerCapture?.(e.pointerId);
        steer(e);
      });
      ui.steer.addEventListener("pointermove", (e) => (input.held.left || input.held.right) && steer(e));
      ui.jump.addEventListener("pointerdown", (e) => {
        ui.jump.setPointerCapture?.(e.pointerId);
        input.jump = input.held.jump = true;
      });
      for (const type of ["pointerup", "pointercancel"]) {
        ui.steer.addEventListener(type, () => (input.held.left = input.held.right = false));
        ui.jump.addEventListener(type, () => (input.held.jump = false));
      }
    }

    window.addEventListener("resize", () => dlg.open && fit());
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", () => document.hidden && pause());

    return { open, state: () => s, running: () => running };
  }

  return { create, newInput, sfx, badge, fx };
})();

if (typeof module !== "undefined") module.exports = Arcade;
