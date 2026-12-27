"use strict";

// Gemeinsamer Spielautomat für die Mini-Spiele «Neon Heist» (heist-game.js), «Neon Jump»
// (jump-game.js) und «Neon Blocks» (blocks-game.js): Vollbild-Dialog, Spielfeld, Steuerung (Tasten, Wischen, Daumen-Knöpfe),
// Pause, Rekord. Töne (sfx) und Rekord auf der Kachel (badge) nutzen alle Spiele. Die Spiele selbst liefern nur Zustand, Rechenschritt und Bild.
//
// game: { id, name, w, h, accent, intro: [Absätze], keys, pad (true = Lenken und Springen,
//         oder Liste [Taste, Zeichen, Name]), presses (jeden Druck einzeln melden), fresh(), step(s, dt, input),
//         draw(ctx, s, calm), hud(s) → [links, rechts], end(s) → [Titel, Text] }
// step setzt s.done = true, wenn das Spiel vorbei ist; s.score ist die Punktzahl für den Rekord.
const Arcade = (() => {
  const KEYS = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", Space: "jump",
  };
  const motion = typeof window !== "undefined" && window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  // ---------- Töne: kurze Synthesizer-Klänge, keine Dateien. Der Lautsprecher-Knopf der App schaltet sie aus. ----------

  // [Wellenform, Tonhöhe Anfang → Ende (Hz), Länge (s), Lautstärke, Beginn (s)]
  const SOUNDS = {
    coin: [["square", 990, 1320, 0.07, 0.035, 0]],
    jump: [["square", 240, 520, 0.12, 0.04, 0]],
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
        <canvas data-ui="canvas" width="${game.w}" height="${game.h}" tabindex="0" aria-label="Spielfeld: ${game.keys[0]}"></canvas>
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
    ctx.imageSmoothingEnabled = false;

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
      game.draw(ctx, s, !!(motion && motion.matches));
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

  return { create, newInput, sfx, badge };
})();

if (typeof module !== "undefined") module.exports = Arcade;
