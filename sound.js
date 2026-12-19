"use strict";

// Start-Sound: beim Öffnen der App rund 2 Sekunden technoider Zukunfts-Sound, live mit der
// Web-Audio-API erzeugt (keine Audiodatei): Bass-Kick, aufsteigender Synth-Sweep mit Filter,
// Rauschen wie ein Warp-Antrieb, ein Arpeggio mit Echo und zum Schluss ein schimmernder Akkord.
//
// Browser (vor allem auf dem iPhone) spielen Ton erst nach einem echten Antippen ab (Scrollen
// zählt nicht). Ist der Ton beim Öffnen blockiert, kommt er beim ersten Antippen in den ersten
// 30 Sekunden; der Lautsprecher-Knopf oben pulsiert so lange. Auch beim Zurückkehren in die App
// nach mindestens einer Minute im Hintergrund. Der Knopf schaltet den Sound ein und aus
// (gespeichert als localStorage "sound" = "off"). Auf dem iPhone bleibt Web-Ton bei
// eingeschaltetem Lautlos-Schalter stumm.
const OpenSound = (() => {
  const LEN = 2; // Sekunden
  const LATE = 30000; // so lange nach dem Öffnen darf ein blockierter Ton noch nachkommen (ms)
  const AWAY = 60 * 1000; // so lange im Hintergrund, damit die Rückkehr als neues Öffnen zählt
  let ctx = null;
  let pending = false;
  let openedAt = 0;
  let hiddenAt = 0;
  let plays = 0;

  function enabled() {
    try {
      return localStorage.getItem("sound") !== "off";
    } catch {
      return true;
    }
  }

  function context() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  // ---------- Klang ----------

  function render(c) {
    const t0 = c.currentTime + 0.03;
    const end = t0 + LEN;

    // Gesamtlautstärke mit Kompressor, damit nichts übersteuert; am Ende sauber ausblenden
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    const master = c.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(1.1, t0 + 0.03);
    master.gain.setValueAtTime(1.1, end - 0.15);
    master.gain.linearRampToValueAtTime(0, end);
    master.connect(comp).connect(c.destination);

    const env = (g, at, peak, attack, until) => {
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, until);
    };
    const voice = (type, freq, at, until, dest) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      const g = c.createGain();
      o.connect(g).connect(dest);
      o.start(at);
      o.stop(until + 0.02);
      return [o, g];
    };

    // 1) Sub-Kick: Sinus, der schnell nach unten fällt
    {
      const [o, g] = voice("sine", 120, t0, t0 + 0.45, master);
      o.frequency.exponentialRampToValueAtTime(42, t0 + 0.35);
      env(g, t0, 0.9, 0.005, t0 + 0.45);
    }

    // 2) Synth-Sweep: zwei verstimmte Sägezähne, Tonhöhe und Filter öffnen sich nach oben
    {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.value = 9;
      lp.frequency.setValueAtTime(180, t0);
      lp.frequency.exponentialRampToValueAtTime(7000, t0 + 0.95);
      lp.frequency.exponentialRampToValueAtTime(900, t0 + 1.3);
      const g = c.createGain();
      env(g, t0, 0.4, 0.08, t0 + 1.3);
      lp.connect(g).connect(master);
      for (const detune of [-12, 12]) {
        const [o, vg] = voice("sawtooth", 55, t0, t0 + 1.3, lp);
        o.detune.value = detune;
        o.frequency.exponentialRampToValueAtTime(440, t0 + 0.95);
        vg.gain.value = 0.5;
      }
    }

    // 3) Warp-Rauschen: weisses Rauschen durch einen wandernden Bandpass
    {
      const len = Math.floor(c.sampleRate * 1.1);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(500, t0);
      bp.frequency.exponentialRampToValueAtTime(5200, t0 + 0.9);
      const g = c.createGain();
      env(g, t0, 0.16, 0.5, t0 + 1.05);
      src.connect(bp).connect(g).connect(master);
      src.start(t0);
      src.stop(t0 + 1.1);
    }

    // 4) Arpeggio (A-Moll mit None) mit Echo
    {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 3800;
      const delay = c.createDelay(1);
      delay.delayTime.value = 0.16;
      const fb = c.createGain();
      fb.gain.value = 0.38;
      const wet = c.createGain();
      wet.gain.value = 0.55;
      lp.connect(master);
      lp.connect(delay);
      delay.connect(fb).connect(delay);
      delay.connect(wet).connect(master);
      const notes = [440, 523.25, 659.25, 987.77, 1318.51, 1760];
      notes.forEach((f, i) => {
        const at = t0 + 0.55 + i * 0.085;
        const [, g] = voice("square", f, at, at + 0.12, lp);
        env(g, at, 0.13, 0.004, at + 0.12);
      });
    }

    // 5) Schimmernder Schlussakkord, leicht schwebend
    {
      for (const [f, detune] of [[880, -6], [1318.51, 5], [1760, -3], [2637, 7]]) {
        const at = t0 + 1.12;
        const [o, g] = voice("sine", f, at, end, master);
        o.detune.value = detune;
        const peak = f > 2000 ? 0.05 : 0.11;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(peak, at + 0.12); // einschwingen
        g.gain.setValueAtTime(peak, end - 0.45); // stehen lassen
        g.gain.linearRampToValueAtTime(0, end); // ausklingen
      }
    }
  }

  let lateTimer = 0;
  function setPending(on) {
    pending = on;
    clearTimeout(lateTimer);
    // Nach 30 Sekunden ohne Antippen: nicht mehr warten (kein später Überraschungston, Knopf hört auf zu pulsieren)
    if (on) lateTimer = setTimeout(() => setPending(false), LATE);
    const b = typeof document !== "undefined" && document.getElementById("btn-sound");
    if (b) b.classList.toggle("wait", on);
  }

  function play() {
    setPending(false);
    if (!enabled()) return false;
    const c = context();
    if (!c || c.state !== "running") return false;
    render(c);
    plays++;
    return true;
  }

  // Innerhalb eines Antippens: Ton freischalten und sofort spielen. iOS verlangt, dass noch im
  // selben Antippen etwas abgespielt wird – darum zuerst ein unhörbar kurzer stiller Ton.
  function unlockAndPlay() {
    const c = context();
    if (!c) return false;
    try {
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, c.sampleRate);
      src.connect(c.destination);
      src.start(0);
    } catch {
      /* egal */
    }
    c.resume().catch(() => {});
    setPending(false);
    if (!enabled()) return false;
    render(c); // läuft los, sobald der Browser den Ton freigibt
    plays++;
    return true;
  }

  // Sagt der Browser schon vorher, dass er Ton ohne Antippen blockiert (Chrome, Firefox)?
  // Safari kennt die Abfrage nicht – dort wird es einfach versucht.
  function surelyBlocked() {
    try {
      return !!navigator.getAutoplayPolicy && navigator.getAutoplayPolicy("audiocontext") === "disallowed";
    } catch {
      return false;
    }
  }

  // Beim Öffnen: sofort spielen, wenn der Browser darf – sonst beim ersten Antippen
  function open() {
    if (!enabled()) return;
    openedAt = Date.now();
    if (!ctx && surelyBlocked()) {
      setPending(true); // Ton-Baustein erst beim Antippen erzeugen (keine Browser-Warnung)
      return;
    }
    const c = context();
    if (!c) return;
    if (c.state === "running") {
      play();
      return;
    }
    setPending(true);
    c.resume()
      .then(() => pending && c.state === "running" && play())
      .catch(() => {});
  }

  function onGesture(e) {
    if (!pending) return;
    if (e.target && e.target.closest && e.target.closest("#btn-sound")) return; // macht der Knopf selbst
    if (Date.now() - openedAt > LATE) {
      setPending(false); // zu spät: lieber still als überraschend
      return;
    }
    unlockAndPlay();
  }

  // Lautsprecher-Knopf: wartet der Sound, spielt er ihn; sonst ein/aus (beim Einschalten Hörprobe)
  function onButton() {
    if (pending) {
      unlockAndPlay();
      return;
    }
    const on = !enabled();
    try {
      localStorage.setItem("sound", on ? "on" : "off");
    } catch {
      /* privat / gesperrt */
    }
    showButton();
    if (on) unlockAndPlay();
  }

  function showButton() {
    const b = document.getElementById("btn-sound");
    if (!b) return;
    const on = enabled();
    b.classList.toggle("off", !on);
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "Start-Sound ausschalten" : "Start-Sound einschalten");
  }

  if (typeof document !== "undefined") {
    // Nur diese Ereignisse geben auf dem iPhone Ton frei (pointerdown und Scrollen nicht)
    for (const ev of ["touchend", "click", "keydown"]) {
      document.addEventListener(ev, onGesture, { capture: true, passive: true });
    }
    const wire = () => {
      const b = document.getElementById("btn-sound");
      if (b) b.addEventListener("click", onButton);
      showButton();
      if (pending) setPending(true);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
    else wire();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt >= AWAY) {
        hiddenAt = 0;
        open();
      }
    });
    open();
  }

  return { play, open, render, enabled, plays: () => plays, pending: () => pending };
})();

if (typeof module !== "undefined") module.exports = OpenSound;
