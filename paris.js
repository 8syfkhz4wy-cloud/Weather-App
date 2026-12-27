"use strict";

// Paris-Special für Timos Reise: nur vom 27. Dezember 2026 bis und mit 1. Januar 2027 ganz oben im
// Wetter-Bereich. Notruf-Knöpfe, Tipp des Tages, Wetter in Paris und fünf aufklappbare Kapitel.
// Die Texte des Ratgebers stecken in dieser Datei und sind damit auch ohne Internet da. Laufend neu sind das
// Wetter und die Meldungen «Aktuell in Paris» (paris.json, gesammelt von scripts/paris_news.py).
const Paris = (() => {
  const FROM = new Date(2026, 11, 27);
  const UNTIL = new Date(2027, 0, 2); // ab dann weg
  const active = (now = new Date()) => now >= FROM && now < UNTIL;
  const PLACE = { name: "Paris", region: "Île-de-France, Frankreich", lat: 48.8566, lon: 2.3522 };

  // Ein Tipp pro Tag, Schlüssel: Tag im Monat
  const TIPS = {
    27: "Pack einen Adapter ein: Der dreipolige Schweizer Stecker passt in Frankreich nicht. Und schau nach, ob dein Handy-Abo Roaming in Frankreich enthält.",
    28: "Montag: Das Musée d'Orsay ist zu, der Louvre offen. Zeitfenster vorher online buchen.",
    29: "Dienstag: Der Louvre ist zu, das Musée d'Orsay offen. Notre-Dame geht jeden Tag und kostet nichts.",
    30: "Heute Silvester planen: Treffpunkt abmachen und den Heimweg heraussuchen. Rund um die Champs-Élysées schliessen morgen Abend viele Stationen.",
    31: "Heute ab 17 Uhr fahren Metro, Bus und RER gratis (ohne Flughäfen). Powerbank mitnehmen und früh losgehen!",
    1: "Bonne année! Bis 12 Uhr ist der ÖV noch gratis. Heute ist Feiertag: Der Louvre und viele Läden sind zu.",
  };
  const tip = (now = new Date()) => (active(now) ? TIPS[now.getDate()] : "");

  // [Nummer angezeigt, Link, Titel, Erklärung]
  const CALLS = [
    ["112", "tel:112", "Notruf für alles", "Polizei, Ambulanz, Feuerwehr. Gratis, auch ohne Guthaben"],
    ["15", "tel:15", "Ambulanz (SAMU)", "Medizinischer Notfall"],
    ["17", "tel:17", "Polizei", "Diebstahl, Überfall, Bedrohung"],
    ["18", "tel:18", "Feuerwehr", "Brand und Unfall"],
    ["114", "sms:114", "Notruf per SMS", "Wenn du nicht hören oder sprechen kannst"],
    ["+33 1 40 05 48 48", "tel:+33140054848", "Vergiftung", "Centre antipoison Paris, rund um die Uhr"],
    ["+41 58 465 33 33", "tel:+41584653333", "Helpline EDA", "Hilfe für Schweizer im Ausland, rund um die Uhr. Auch: +41 800 24 7 365"],
    ["+33 1 49 55 67 00", "tel:+33149556700", "Schweizer Botschaft", "142 rue de Grenelle, 75007 Paris. Vor dem Besuch anrufen"],
  ];
  const ADVICE = "https://www.eda.admin.ch/content/eda/de/home/laender-reise-information/frankreich/reisehinweise-frankreich.html";

  // Kapitel: [Zeichen, Titel, Kurztext, Inhalt]; Inhalt: "calls", { h: Zwischentitel }, { say: [Französisch, Deutsch] },
  // { a: Adresse, t: Linktext } oder [fetter Anfang, Text]
  const CHAPTERS = [
    ["🆘", "Notfall", "Nummern & Hilfe", [
      "calls",
      { h: "Was tun, wenn …" },
      ["Handy weg:", "Von einem anderen Gerät auf icloud.com/find sperren und als verloren melden. SIM beim Anbieter sperren lassen."],
      ["Karte weg:", "Sofort bei deiner Bank sperren. Speichere die Sperrnummer schon jetzt, auch auf Papier."],
      ["Ausweis weg:", "Bei der Polizei melden und die Bestätigung mitnehmen. Danach Botschaft oder Helpline EDA anrufen."],
      ["Krank:", "Die europäische Karte auf der Rückseite deiner Krankenkassenkarte zeigen und alle Quittungen aufheben. Apotheken erkennst du am grünen Kreuz."],
      ["Bedrohliche Lage:", "Weglaufen, sonst verstecken und Handy stumm schalten, dann 112 oder 17 anrufen."],
      ["Wo bin ich?", "Am Strassenschild steht oben das Arrondissement. Strasse und Arrondissement beim Notruf zuerst sagen."],
      { h: "Auf Französisch" },
      { say: ["Au secours !", "Hilfe!"] },
      { say: ["Appelez la police, s'il vous plaît.", "Rufen Sie bitte die Polizei."] },
      { say: ["J'ai besoin d'un médecin.", "Ich brauche einen Arzt."] },
      { say: ["On m'a volé mon téléphone.", "Mein Handy wurde gestohlen."] },
    ]],
    ["🛡️", "Sicherheit", "Tricks & Diebe", [
      ["Taschendiebe:", "Vor allem in Metro und RER, beim Eiffelturm, Louvre und Sacré-Cœur. Handy und Portemonnaie nach vorne, Tasche zu."],
      ["An der Metrotür:", "Handy wegstecken. Diebe reissen es gern weg, kurz bevor die Türen schliessen."],
      ["Armband-Trick:", "Jemand will dir ein Bändchen umbinden und verlangt dann Geld. Hände in die Taschen und weitergehen."],
      ["Unterschriften:", "Klemmbrett mit Petition? Nicht stehen bleiben, oft greift dabei jemand in deine Tasche."],
      ["Hütchenspiel:", "Du kannst nicht gewinnen, die Mitspieler gehören dazu."],
      ["Falsche Polizisten:", "Echte Polizisten verlangen weder Bargeld noch dein Portemonnaie. Im Zweifel 17 anrufen."],
      ["Taxi:", "Nur am offiziellen Taxistand oder per App. Wer dich am Bahnhof oder Flughafen anspricht, ist meist kein echtes Taxi."],
      ["Demos meiden:", "Im Herbst gab es Ausschreitungen. Siehst du eine Demo, geh in eine andere Richtung."],
      ["Terrorwarnstufe:", "In Frankreich gilt erhöhte Wachsamkeit. Taschenkontrollen sind normal; herrenloses Gepäck nicht anfassen, sondern melden."],
      ["Unterwegs mit anderen:", "Treffpunkt abmachen, falls das Netz ausfällt, und nachts nicht allein heimgehen."],
      { a: ADVICE, t: "Aktuelle Reisehinweise des EDA" },
    ]],
    ["🚇", "Unterwegs", "Metro & Tickets", [
      { a: "https://www.ratp.fr/infos-trafic", t: "Störungen bei Metro und RER, live" },
      ["Einzelfahrt:", "2.55 € für Metro, Zug und RER, 2.05 € für Bus und Tram. Ticket bis zum Ausgang behalten, es wird kontrolliert."],
      ["Tageskarte:", "Navigo Jour für 12.30 €, lohnt sich ab fünf Metrofahrten. Die Flughäfen sind nicht dabei."],
      ["Flughafen:", "Eigenes Ticket für 14 € (Charles de Gaulle und Orly)."],
      ["Ab 1. Januar:", "Einzelfahrt 2.60 €, Bus und Tram 2.10 €, Navigo Jour 12.60 €, Flughafen 14.90 €."],
      ["Taxi zum Fixpreis:", "Ab Charles de Gaulle 56 € (rechtes Seine-Ufer) oder 65 € (linkes Ufer), ab Orly rund 45 € oder 36 €."],
      ["Rückreise:", "Zug oder Flug am Vortag prüfen, Streiks und Sperrungen kommen manchmal kurzfristig."],
      ["Louvre:", "Dienstags und am 1. Januar zu. Für Schweizer 32 €, unter 18 gratis. Zeitfenster online buchen."],
      ["Notre-Dame:", "Eintritt gratis. Ein Zeitfenster ist freiwillig, spart aber Wartezeit."],
      ["Eiffelturm:", "An Silvester schliesst er früher, gemeldet ist 21 Uhr. Tickets nur auf der offiziellen Seite kaufen."],
      ["Essen:", "«Une carafe d'eau» ist Leitungswasser und gratis. Service ist im Preis inbegriffen."],
      { a: "https://www.louvre.fr/", t: "Louvre: Zeiten und Tickets" },
      { a: "https://www.toureiffel.paris/", t: "Eiffelturm: Zeiten und Tickets" },
    ]],
    ["❤️", "Zu zweit", "Romantisch", [
      ["Eiffelturm-Glitzern:", "Zur vollen Stunde am Trocadéro oder auf dem Pont de Bir-Hakeim stehen. Fünf Minuten Lichterfunkeln, gratis."],
      ["Mauer der Liebe:", "«Le mur des je t'aime» in Montmartre: «Ich liebe dich» in 250 Sprachen. Gratis, Metro Abbesses. Der Park schliesst am frühen Abend."],
      ["Sonnenuntergang:", "Von dort hinauf zum Sacré-Cœur, die Sonne geht gegen 17 Uhr unter. Unterwegs auf Taschendiebe achten."],
      ["Lichterfahrt auf der Seine:", "Dauert rund eine Stunde und kostet etwa 15 bis 20 €, am schönsten nach dem Eindunkeln. Online ist es oft günstiger, an Silvester früh buchen."],
      ["Eislaufen unterm Glasdach:", "Im Grand Palais bis 6. Januar. Abends ab 20 Uhr 39 €, tagsüber günstiger, Schlittschuhe inbegriffen. An Silvester nur bis 18 Uhr."],
      ["Weihnachtsmarkt und Riesenrad:", "In den Tuilerien bis 3. Januar, täglich ab 11 Uhr bis spät. Eintritt gratis, das Riesenrad kostet extra."],
      ["Spaziergang:", "Über die Île Saint-Louis zur Place des Vosges, oder abends über den Pont Alexandre III mit seinen goldenen Laternen."],
      ["Gemütlich bei Regen:", "Heisse Schokolade in einem Café oder durch die alten Glaspassagen bummeln, etwa die Galerie Vivienne."],
      ["Essen zu zweit:", "Tisch ein paar Tage vorher reservieren, vor allem für Silvester. Mittags ist das Menü oft viel günstiger."],
      ["Liebesschlösser:", "Bitte keine an die Brücken hängen, das ist verboten. Ein gemeinsames Foto hält länger."],
      { h: "Für den besonderen Moment" },
      { say: ["Je t'aime.", "Ich liebe dich."] },
      { say: ["Une table pour deux, s'il vous plaît.", "Einen Tisch für zwei, bitte."] },
      { say: ["Vous pouvez nous prendre en photo ?", "Können Sie ein Foto von uns machen?"] },
      { a: "https://www.paris.fr/evenements/le-grand-palais-des-glaces-2025-102059", t: "Eisbahn im Grand Palais" },
    ]],
    ["🎆", "Silvester", "Champs-Élysées", [
      ["Feuerwerk:", "Geplant um Mitternacht am Arc de Triomphe, davor gegen 23.50 Uhr eine Lichtshow. Gratis und ohne Ticket."],
      ["Eingang:", "Die Champs-Élysées öffnen voraussichtlich ab 19 Uhr, Haupteingang an der Place de la Concorde. Früh kommen."],
      ["Gratis fahren:", "Vom 31. Dezember, 17 Uhr, bis 1. Januar, 12 Uhr, ausser zu den Flughäfen."],
      ["Die ganze Nacht:", "Metro 1, 2, 4, 6, 9 und 14, aber nicht mit allen Halten."],
      ["Gesperrte Stationen:", "Rund um die Champs-Élysées schliessen am Abend viele, etwa Charles de Gaulle–Étoile, George V und Concorde. Weiter weg aussteigen und laufen."],
      ["Im Gedränge:", "Am Rand bleiben und mit dem Strom gehen, nie dagegen. Wird es zu eng, früh hinaus."],
      ["Zu Hause lassen:", "Glasflaschen, Böller und grosse Taschen. Damit kommst du meist nicht durch die Kontrollen."],
      ["Letzter Check:", "Das genaue Programm legt die Stadt kurzfristig fest."],
      { a: "https://www.paris.fr/", t: "Stadt Paris: aktuelles Programm" },
    ]],
    ["💡", "Wissenswertes", "Fakten", [
      ["Eiffelturm:", "330 Meter hoch. Nach dem Eindunkeln glitzert er zu jeder vollen Stunde fünf Minuten lang."],
      ["Schnecke:", "Die 20 Arrondissements drehen sich wie ein Schneckenhaus vom Louvre nach aussen."],
      ["Mona Lisa:", "Kleiner als gedacht, nur 77 × 53 Zentimeter."],
      ["Unter der Stadt:", "In den Katakomben liegen die Gebeine von rund sechs Millionen Menschen."],
      ["Punkt null:", "Vor Notre-Dame liegt eine Messingplatte. Von dort aus misst Frankreich seine Distanzen."],
      ["Uhr und Geld:", "Gleiche Zeit wie in der Schweiz, bezahlt wird in Euro. Karte geht fast überall."],
      ["Höflich sein:", "Beim Eintreten immer «Bonjour» sagen, erst dann fragen. Das öffnet Türen."],
      { h: "Drei Sätze reichen" },
      { say: ["Bonjour, parlez-vous allemand ou anglais ?", "Guten Tag, sprechen Sie Deutsch oder Englisch?"] },
      { say: ["L'addition, s'il vous plaît.", "Die Rechnung, bitte."] },
      { say: ["Bonne année !", "Gutes neues Jahr!"] },
    ]],
  ];

  // Bild: Eiffelturm im Neon-Look vor Vollmond und Dächern
  function art() {
    const star = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
    const lamps = [[300, 34], [297, 58], [304, 58], [293, 82], [308, 82], [288, 104], [313, 104], [281, 124], [320, 124]];
    return `<svg viewBox="0 0 390 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <defs><linearGradient id="pa-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0a2e"/><stop offset=".6" stop-color="#3a1466"/><stop offset="1" stop-color="#c0326f"/></linearGradient>
      <linearGradient id="pa-tower" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#ffb13d"/></linearGradient></defs>
      <rect width="390" height="150" fill="url(#pa-sky)"/>
      <g fill="#fff" opacity=".8">${[[24, 20, 1], [70, 44, .8], [122, 14, 1.1], [176, 36, .8], [214, 16, 1], [246, 48, .8], [352, 18, 1], [374, 56, .8]].map((s) => star(...s)).join("")}</g>
      <circle cx="342" cy="44" r="17" fill="#ffe9c9" opacity=".9"/>
      <path fill="#1a0b38" d="M0 150v-26h22v-9h16v9h20v-15h8v-6h12v6h8v15h24v-11h30v11h14v-19h6l12-9 12 9h6v19h22v-8h26v8h30v26zM330 150v-22h16v-8h22v8h22v22z"/>
      <g fill="#ffd98a" opacity=".75">${[[28, 128], [48, 132], [70, 116], [70, 130], [104, 132], [122, 122], [134, 132], [170, 116], [178, 130], [208, 134], [350, 130], [376, 136]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="4"/>`).join("")}</g>
      <g fill="none" stroke="url(#pa-tower)" stroke-linecap="round" stroke-linejoin="round">
        <path stroke-width="2" d="M300.5 12v14"/>
        <path stroke-width="3" d="M298.5 26c-1 40-8 82-30 122M302.5 26c1 40 8 82 30 122"/>
        <path stroke-width="3.5" d="M291 74h19M280 108h41"/>
        <path stroke-width="2.5" d="M282 148c2-28 35-28 37 0"/>
        <path stroke-width="1.2" d="M297 42l7 9M304 42l-7 9M296 53l9 18M305 53l-9 18M292 77l19 28M309 77l-19 28M280 111l14 14M321 111l-14 14M276 126l10-12M325 126l-10-12"/>
      </g>
      <g class="pa-lamps" fill="#fff">${lamps.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.7" style="animation-delay:${-i * 0.37}s"/>`).join("")}</g>
    </svg>`;
  }

  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const outside = (href, text) => {
    const a = make("a", "paris-link", `${text} ›`);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };

  function callList() {
    const ul = make("ul", "paris-calls");
    for (const [number, href, title, note] of CALLS) {
      const li = make("li");
      const a = make("a");
      a.href = href;
      a.append(make("b", "", title), make("span", "paris-no", number), make("small", "", note));
      li.append(a);
      ul.append(li);
    }
    return ul;
  }

  function chapter([sign, title, hint, items]) {
    const d = make("details", "paris-ch");
    d.name = "paris"; // immer nur ein Kapitel offen
    const s = make("summary");
    const ico = make("span", "paris-ico", sign);
    ico.setAttribute("aria-hidden", "true");
    s.append(ico, make("span", "paris-ch-t", title), make("span", "paris-ch-v", hint));
    const body = make("div", "paris-body");
    let list = null;
    for (const it of items) {
      if (Array.isArray(it)) {
        if (!list) body.append((list = make("ul", "paris-list")));
        const li = make("li");
        li.append(make("b", "", it[0]), ` ${it[1]}`);
        list.append(li);
        continue;
      }
      list = null;
      if (it === "calls") body.append(callList());
      else if (it.h) body.append(make("h3", "", it.h));
      else if (it.a) body.append(outside(it.a, it.t));
      else if (it.say) {
        const p = make("p", "paris-say");
        const fr = make("b", "", it.say[0]);
        fr.lang = "fr";
        p.append(fr, make("span", "", it.say[1]));
        body.append(p);
      }
    }
    d.append(s, body);
    return d;
  }

  // ---------- Wetter in Paris ----------

  const KEY = "parisWx";
  let wx = null;
  let loading = false;
  function readWx() {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  }
  function showWx() {
    const node = document.querySelector("#paris-wx");
    const day = wx && new Date().toLocaleDateString("sv"); // JJJJ-MM-TT
    const i = wx ? wx.daily.time.indexOf(day) : -1;
    node.hidden = i < 0;
    if (i < 0) return;
    const d = wx.daily;
    const parts = [`${Math.round(d.temperature_2m_min[i])}° bis ${Math.round(d.temperature_2m_max[i])}°`, wmo(d.weather_code[i], true).text];
    if (d.precipitation_probability_max[i] != null) parts.push(`Regen ${d.precipitation_probability_max[i]} %`);
    node.textContent = `Heute in Paris: ${parts.join(" · ")}`;
  }
  async function loadWx() {
    if (loading || (wx && Date.now() - wx.t < 3600e3)) return;
    loading = true;
    try {
      const q = `latitude=${PLACE.lat}&longitude=${PLACE.lon}&timezone=auto&forecast_days=7&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max`;
      const res = await fetchT(`${FORECAST_URL}?${q}`, 10000);
      if (!res.ok) return;
      wx = { t: Date.now(), daily: (await res.json()).daily };
      try {
        localStorage.setItem(KEY, JSON.stringify(wx));
      } catch {
        /* privat / gesperrt: gilt dann nur für diesen Besuch */
      }
      showWx();
    } catch {
      /* kein Netz: der Guide geht auch ohne Wetter */
    } finally {
      loading = false;
    }
  }

  // ---------- Aktuelle Meldungen ----------

  let newsAt = 0;
  async function loadNews() {
    if (Date.now() - newsAt < 10 * 60e3) return;
    newsAt = Date.now();
    try {
      const res = await fetch("paris.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      const items = (d.items || []).filter((n) => n.title && /^https:\/\//.test(n.url) && Date.now() - Date.parse(n.published) < 3 * 86400e3);
      document.querySelector("#paris-news-list").replaceChildren(...items.map((n) => {
        const li = make("li");
        const a = make("a");
        a.href = n.url;
        a.target = "_blank";
        a.rel = "noopener";
        a.append(make("span", `paris-tag tag-${n.category}`, n.label), make("b", "", n.title), make("small", "", `${n.source} · ${timeAgo(n.published)}`));
        li.append(a);
        return li;
      }));
      const at = new Date(d.updated);
      document.querySelector("#paris-news-age").textContent = `${items.length ? "" : "Keine wichtigen Meldungen. "}Zuletzt gesucht: ${at.toLocaleDateString("de-CH", { day: "numeric", month: "long" })}, ${at.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })} Uhr`;
      document.querySelector("#paris-news").hidden = false;
    } catch {
      newsAt = 0; // beim nächsten Mal wieder versuchen
    }
  }

  // ---------- Karte ----------

  let timer = 0;
  function refresh() {
    clearTimeout(timer);
    const now = new Date();
    const card = document.querySelector("#paris");
    const on = active(now);
    card.hidden = !on;
    if (!on) return;
    if (!card.querySelector(".paris-ch")) {
      document.querySelector("#paris-art").innerHTML = art();
      document.querySelector("#paris-chapters").append(...CHAPTERS.map(chapter));
      wx = readWx();
    }
    document.querySelector("#paris-tip").textContent = tip(now);
    showWx();
    if (document.hidden) return;
    loadWx();
    loadNews();
    timer = setTimeout(refresh, 5 * 60e3); // Tageswechsel, auch wenn die App offen bleibt
  }

  function init() {
    if (!document.querySelector("#paris")) return;
    document.querySelector("#paris-go").addEventListener("click", () => {
      choosePlace(PLACE);
      scrollTo({ top: 0, behavior: "smooth" });
    });
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", (e) => e.persisted && refresh());
  }

  // Erst nach app.js: Wetterabfrage und Ortswahl kommen von dort
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", init);

  return { active, tip, CALLS, CHAPTERS };
})();

if (typeof module !== "undefined") module.exports = Paris;
