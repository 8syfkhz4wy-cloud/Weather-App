"use strict";

// Silvester-Special: jedes Jahr vom 30. Dezember bis und mit 1. Januar ganz oben im Wetter-Bereich.
// Bis Mitternacht läuft ein Countdown (mit dem Wetter um Mitternacht), am 1. Januar steht dort der
// Neujahrsgruss. Um Punkt Mitternacht – oder beim ersten Öffnen am 1. Januar – startet einmal pro
// Jahr ein grosses Feuerwerk über der ganzen App. Per Knopf lässt es sich jederzeit zünden.
const Silvester = (() => {
  const COLORS = ["#ff3d8b", "#3ddcff", "#ffd34d", "#b14dff", "#7dff8a", "#ff8a3d", "#ffffff"];

  // Phase: "count" (30./31. Dezember), "new" (1. Januar) oder "" – year ist das neue Jahr
  function phaseOf(now = new Date()) {
    const m = now.getMonth();
    const d = now.getDate();
    if (m === 11 && d >= 30) return { phase: "count", year: now.getFullYear() + 1 };
    if (m === 0 && d === 1) return { phase: "new", year: now.getFullYear() };
    return { phase: "", year: 0 };
  }

  // Zeit bis Mitternacht des neuen Jahres; angebrochene Sekunden zählen noch
  function remaining(now, year) {
    const total = Math.max(0, Math.ceil((new Date(year, 0, 1) - now) / 1000));
    return { total, h: Math.floor(total / 3600), m: Math.floor(total / 60) % 60, s: total % 60 };
  }

  function subline(total) {
    if (total <= 10) return "Alle zusammen: runterzählen!";
    if (total <= 600) return "Gläser bereit, Timo – gleich knallt's!";
    if (total <= 6 * 3600) return "Letzte Mission des Jahres: Feiern!";
    if (total <= 24 * 3600) return "Heute Nacht wird gefeiert, Timo!";
    return "Schon was vor morgen Nacht, Timo?";
  }

  const $ = (sel) => document.querySelector(sel);
  const pad = (n) => String(n).padStart(2, "0");
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Das grosse Feuerwerk kommt nur einmal pro Jahr von selbst
  const KEY = "silvesterShow";
  let shown = 0;
  function wasShown(year) {
    try {
      return shown === year || localStorage.getItem(KEY) === String(year);
    } catch {
      return shown === year;
    }
  }
  function markShown(year) {
    shown = year;
    try {
      localStorage.setItem(KEY, String(year));
    } catch {
      /* privat / gesperrt: dann nur für diesen Besuch */
    }
  }

  // ---------- Feuerwerk über der ganzen App ----------

  let show = null;

  function endShow() {
    if (!show) return;
    cancelAnimationFrame(show.raf);
    show.node.remove();
    show = null;
  }

  // seconds: so lange steigen neue Raketen; year: Neujahrsgruss in der Mitte (optional).
  // Die Ebene lässt Berührungen durch, die App bleibt also bedienbar.
  function fire(seconds, year = 0) {
    if (calm()) return;
    if (show) {
      // Läuft schon: nur nachladen
      show.until = Math.max(show.until, show.t + seconds);
      return;
    }
    const node = document.createElement("div");
    node.className = year ? "fireworks big" : "fireworks";
    node.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    node.append(canvas);
    if (year) {
      const p = document.createElement("p");
      p.className = "fireworks-text";
      const b = document.createElement("b");
      b.textContent = year;
      p.append("Frohes neues Jahr", b);
      node.append(p);
    }
    document.body.append(node);
    const w = innerWidth;
    const h = innerHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    show = { node, ctx, w, h, t: 0, until: seconds, next: 0, rockets: [], sparks: [], last: performance.now(), raf: 0 };
    show.raf = requestAnimationFrame(frame);
  }

  function launch(sh) {
    const y = sh.h * (0.12 + Math.random() * 0.38);
    sh.rockets.push({
      x: sh.w * (0.12 + Math.random() * 0.76), y: sh.h + 10, top: y, vx: (Math.random() - 0.5) * 40,
      vy: -(sh.h - y) / 0.85, col: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
  }

  function burst(sh, r) {
    const n = 64;
    const ring = Math.random() < 0.3; // manche als Ring, die meisten als Kugel
    const force = Math.min(sh.w, 520) * (0.45 + Math.random() * 0.35);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = force * (ring ? 1 : 0.3 + Math.random() * 0.8);
      sh.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.45 + Math.random() * 0.3, col: i % 6 ? r.col : "#ffffff" });
    }
  }

  function frame(now) {
    const sh = show;
    if (!sh) return;
    const dt = Math.min(0.05, (now - sh.last) / 1000); // nach einer Pause nicht springen
    sh.last = now;
    sh.t += dt;
    if (sh.t < sh.until && sh.t >= sh.next) {
      launch(sh);
      sh.next = sh.t + 0.14 + Math.random() * 0.22;
    }
    const { ctx } = sh;
    ctx.clearRect(0, 0, sh.w, sh.h);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    sh.rockets = sh.rockets.filter((r) => {
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.y <= r.top) {
        burst(sh, r);
        return false;
      }
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = r.col;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.vx * 0.05, r.y + 22);
      ctx.stroke();
      return true;
    });
    const drag = Math.exp(-1.9 * dt);
    sh.sparks = sh.sparks.filter((p) => {
      p.vx *= drag;
      p.vy = p.vy * drag + 70 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.fade * dt;
      if (p.life <= 0) return false;
      ctx.globalAlpha = p.life;
      ctx.strokeStyle = p.col;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
      ctx.stroke();
      return true;
    });
    ctx.globalAlpha = 1;
    if (sh.t >= sh.until && !sh.rockets.length && !sh.sparks.length) endShow();
    else sh.raf = requestAnimationFrame(frame);
  }

  // ---------- Karte im Wetter-Bereich ----------

  let current = "";
  let weather = "";
  let timer = 0;

  // Wetter um Mitternacht (aus app.js), z. B. "🌙 -2° · Klar"
  function setWeather(text) {
    weather = text || "";
    const node = $("#silvester-wx");
    if (!node) return;
    node.textContent = weather ? `Wetter um Mitternacht: ${weather}` : "";
    node.hidden = !weather || !current.startsWith("count");
  }

  function setText(sel, text) {
    const n = $(sel);
    if (n.textContent !== text) n.textContent = text;
  }

  function tick() {
    clearTimeout(timer);
    const now = new Date();
    const { phase, year } = phaseOf(now);
    if (current !== phase + year) {
      current = phase + year;
      $("#silvester").hidden = !phase;
      $("#silvester").classList.toggle("new", phase === "new");
      $("#silvester-clock").hidden = phase !== "count";
      setWeather(weather);
      if (phase === "new") {
        setText("#silvester-title", `Frohes neues Jahr ${year}!`);
        setText("#silvester-sub", "Mission erfüllt, Timo: Level geschafft, neues Jahr freigeschaltet. Auf Gesundheit, Glück und null Fahndungssterne!");
      } else if (phase) setText("#silvester-title", `Countdown ${year}`);
    }
    if (phase === "count") {
      const r = remaining(now, year);
      setText("#silvester-h", pad(r.h));
      setText("#silvester-m", pad(r.m));
      setText("#silvester-s", pad(r.s));
      setText("#silvester-sub", subline(r.total));
      $("#silvester").classList.toggle("final", r.total <= 10);
    } else $("#silvester").classList.remove("final");
    // Erst wenn die App zu sehen und der Ladebildschirm weg ist
    if (phase === "new" && !document.hidden && !wasShown(year) && !$(".intro")) {
      markShown(year);
      fire(9, year);
    }
    // Im Hintergrund ruht die Uhr. Sonst jede Sekunde genau zum Sekundenwechsel, ausserhalb der Tage jede Minute.
    if (document.hidden) return;
    const everySecond = phase === "count" || (phase === "new" && !wasShown(year));
    timer = setTimeout(tick, everySecond ? 1005 - (now.getTime() % 1000) : 60 * 1000);
  }

  function init() {
    if (!$("#silvester")) return;
    $("#silvester-fire").hidden = calm();
    $("#silvester-fire").addEventListener("click", () => fire(3));
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", (e) => e.persisted && tick());
    window.addEventListener("resize", endShow); // z. B. iPhone gedreht: Leinwand passt nicht mehr
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { phaseOf, remaining, subline, setWeather };
})();

if (typeof module !== "undefined") module.exports = Silvester;
