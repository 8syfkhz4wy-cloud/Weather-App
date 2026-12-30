"use strict";

// Geburtstagsbanner für Emil: jedes Jahr am 31. Dezember (Schweizer Kalendertag, 00:00–23:59)
// ganz oben auf der Startseite. Kein Alter, nur Glückwünsche. Läuft ohne Internet.
const Geburtstag = (() => {
  const CONFIG = { month: 12, day: 31, name: "Emil" };
  const TZ = "Europe/Zurich";
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
  });

  function zurichParts(now = new Date()) {
    const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, +x.value]));
    return { y: p.year, m: p.month, d: p.day };
  }

  function active(now = new Date()) {
    const z = zurichParts(now);
    return z.m === CONFIG.month && z.d === CONFIG.day;
  }

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function balloons() {
    return `<svg class="bday-art" viewBox="0 0 320 92" aria-hidden="true">
      <g class="bday-balloons">
        <ellipse cx="46" cy="34" rx="16" ry="20" fill="#ff3d8b"/>
        <path d="M46 54 Q42 70 48 86" fill="none" stroke="#ffd6ea" stroke-width="1.4"/>
        <ellipse cx="86" cy="26" rx="15" ry="19" fill="#ffd34d"/>
        <path d="M86 45 Q90 64 84 86" fill="none" stroke="#ffe9a8" stroke-width="1.4"/>
        <ellipse cx="248" cy="28" rx="15" ry="19" fill="#3ddcff"/>
        <path d="M248 47 Q244 66 250 86" fill="none" stroke="#c8f7ff" stroke-width="1.4"/>
        <ellipse cx="286" cy="36" rx="14" ry="18" fill="#b14dff"/>
        <path d="M286 54 Q290 70 284 86" fill="none" stroke="#e4c8ff" stroke-width="1.4"/>
      </g>
      <g class="bday-confetti" fill="#ffd34d">
        <rect x="120" y="10" width="6" height="10" rx="1" transform="rotate(18 123 15)"/>
        <rect x="168" y="18" width="5" height="9" rx="1" fill="#ff3d8b" transform="rotate(-24 170 22)"/>
        <rect x="196" y="8" width="6" height="10" rx="1" fill="#3ddcff" transform="rotate(32 199 13)"/>
        <circle cx="140" cy="28" r="2.4" fill="#fff"/>
        <circle cx="186" cy="12" r="2.2" fill="#7dff8a"/>
      </g>
    </svg>`;
  }

  function render(card) {
    card.innerHTML = `${balloons()}
      <p class="bday-kicker">Geburtstag</p>
      <h2 class="bday-title" id="geburtstag-title">Alles Gute zum Geburtstag, ${CONFIG.name}!</h2>
      <p class="bday-wish">Wir wünschen dir einen wunderschönen Tag voller Freude, Gesundheit und guter Momente. Schön, dass es dich gibt.</p>`;
  }

  function refresh() {
    const card = document.querySelector("#geburtstag");
    if (!card) return;
    const on = active();
    card.hidden = !on;
    card.classList.toggle("calm", calm());
    if (on && !card.dataset.ready) {
      render(card);
      card.dataset.ready = "1";
    }
  }

  function init() {
    if (!document.querySelector("#geburtstag")) return;
    refresh();
    document.addEventListener("visibilitychange", () => !document.hidden && refresh());
    window.addEventListener("pageshow", (e) => e.persisted && refresh());
    setInterval(refresh, 1000);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { CONFIG, active, zurichParts };
})();

if (typeof module !== "undefined") module.exports = Geburtstag;
