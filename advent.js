"use strict";

// Adventskalender für Timo: vom 1. bis 24. Dezember (jedes Jahr) ganz oben im Wetter-Bereich.
// 24 Türchen, jedes mit einer Überraschung zu Krypto-Wissen, Börse & Trading, GTA 6,
// Workout, mentaler Balance, Gesundheit oder Cybersecurity – am 24. ein Weihnachts-Special mit allem.
// Türen ab dem eigenen Tag öffenbar (verpasste lassen sich nachholen), künftige bleiben zu.
// Welche Türen schon offen sind, merkt sich der Browser pro Jahr.
const Advent = (() => {
  const TOPICS = {
    krypto: { label: "Krypto-Wissen", icon: "₿", color: "#ffb84d" },
    boerse: { label: "Börse & Trading", icon: "📈", color: "#7dff8a" },
    gta: { label: "GTA 6", icon: "🎮", color: "#ff3d8b" },
    workout: { label: "Workout", icon: "💪", color: "#3ddcff" },
    mental: { label: "Mentale Balance", icon: "🧘", color: "#b14dff" },
    health: { label: "Gesundheit", icon: "🍎", color: "#ff8a3d" },
    cyber: { label: "Cybersecurity", icon: "🛡️", color: "#00e0b8" },
    special: { label: "Weihnachts-Special", icon: "🎁", color: "#ffd34d" },
  };
  const NO_ADVICE = "Nur Wissen, keine Anlageberatung – investiere nie Geld, dessen Verlust du dir nicht leisten kannst.";

  // Inhalt der 24 Türen. text: Absätze, list: Aufzählung, fact: Wusstest du?, challenge: Aufgabe
  // des Tages, game: Ziel in Metern für das Mini-Game «Neon Escape» (öffnet es direkt).
  const DOORS = [
    {
      topic: "krypto",
      title: "Was ist eigentlich eine Blockchain?",
      text: [
        "Hoi Timo – Türchen Nummer 1! Eine Blockchain ist ein öffentliches Kassenbuch, das tausendfach kopiert auf Computern auf der ganzen Welt liegt.",
        "Jeder neue Block enthält Transaktionen und einen digitalen Fingerabdruck (Hash) des vorherigen Blocks. Wer einen alten Eintrag fälschen will, müsste die ganze Kette danach neu berechnen – schneller als der Rest der Welt. Darum gilt Bitcoin als fälschungssicher, obwohl ihn niemand zentral kontrolliert.",
      ],
      fact: "Es wird nie mehr als 21 Millionen Bitcoin geben. Etwa alle vier Jahre halbiert sich die Belohnung für neue Blöcke – das «Halving».",
      challenge: "Erklär heute jemandem in drei Sätzen, was eine Blockchain ist.",
      note: NO_ADVICE,
    },
    {
      topic: "workout",
      title: "Der 7-Minuten-Weihnachtszirkel",
      text: ["Kein Gym nötig, nur ein bisschen Platz im Wohnzimmer. Jede Übung 30 Sekunden, dazwischen 10 Sekunden Pause, insgesamt zwei Runden:"],
      list: ["Hampelmänner", "Kniebeugen", "Liegestütze (gerne auf den Knien)", "Plank", "Ausfallschritte", "Mountain Climbers"],
      fact: "Schon kurze, intensive Einheiten bringen Puls und Kreislauf in Schwung – Hauptsache regelmässig.",
      challenge: "Timer stellen und den Zirkel heute einmal durchziehen!",
    },
    {
      topic: "boerse",
      title: "Zinseszins – dein stärkster Verbündeter",
      text: [
        "Angenommen, du legst jeden Monat 200 CHF an und erreichst im Schnitt 7 % pro Jahr (das ist ein historischer Durchschnitt breiter Aktienmärkte, keine Garantie).",
        "Nach 30 Jahren hast du 72'000 CHF eingezahlt – auf dem Konto stehen aber rund 244'000 CHF. Der grösste Teil kommt aus Zinsen auf Zinsen. Der wichtigste Faktor dabei ist nicht der Betrag, sondern die Zeit.",
      ],
      fact: "72er-Regel: 72 geteilt durch die Rendite ergibt ungefähr die Jahre bis zur Verdopplung. Bei 7 % sind das gut 10 Jahre.",
      challenge: "Rechne mit der 72er-Regel: Wie lange dauert die Verdopplung bei 6 %? (Lösung: 12 Jahre)",
      note: NO_ADVICE,
    },
    {
      topic: "mental",
      title: "Box-Breathing: Ruhe in 2 Minuten",
      text: [
        "Diese Atemtechnik nutzen Spitzensportler und Einsatzkräfte, um in stressigen Momenten einen kühlen Kopf zu behalten. So geht's:",
      ],
      list: ["4 Sekunden einatmen", "4 Sekunden Luft anhalten", "4 Sekunden ausatmen", "4 Sekunden Pause", "Das Ganze 4 Runden lang"],
      fact: "Langsames, ruhiges Atmen aktiviert den Teil des Nervensystems, der für Entspannung zuständig ist – der Puls sinkt spürbar.",
      challenge: "Probier es heute Abend vor dem Einschlafen aus.",
    },
    {
      topic: "gta",
      title: "Willkommen in Leonida",
      text: [
        "GTA 6 spielt im fiktiven US-Bundesstaat Leonida, inspiriert von Florida – mit Vice City als Neon-Metropole, Sümpfen, Stränden und Highways.",
        "Zum ersten Mal steht ein Duo im Mittelpunkt: Lucia und Jason, ein Gangster-Pärchen im Stil von Bonnie & Clyde.",
      ],
      fact: "Vice City war schon 2002 Schauplatz eines GTA-Teils – damals im Look der 80er-Jahre.",
      challenge: "Aufwärmen für Leonida: Schaffe 500 m in Neon Escape.",
      game: 500,
    },
    {
      topic: "health",
      title: "Samichlaus-Check: Wasser & Schlaf",
      text: [
        "Happy Samichlaus-Tag! Zwei Dinge, die fast alles besser machen – Konzentration, Laune und Training: genug trinken und genug schlafen.",
        "Erwachsene brauchen meist 7 bis 9 Stunden Schlaf. Und schon leichter Flüssigkeitsmangel kann zu Kopfweh und Müdigkeit führen.",
      ],
      fact: "Im Winter trinkt man oft weniger, weil man weniger Durst spürt – die Heizungsluft trocknet aber zusätzlich aus.",
      challenge: "Heute 8 Gläser Wasser oder ungesüssten Tee – und eine halbe Stunde früher ins Bett.",
    },
    {
      topic: "krypto",
      title: "Not your keys, not your coins",
      text: [
        "Wer Krypto direkt besitzt, hat eine Wallet mit privatem Schlüssel. Daraus entsteht die Seed-Phrase: 12 oder 24 Wörter, mit denen sich die ganze Wallet wiederherstellen lässt.",
        "Wer diese Wörter kennt, besitzt deine Coins. Darum: nie abfotografieren, nie in eine Cloud, nie an jemanden schicken – auch nicht an den «Support».",
      ],
      fact: "Kein seriöser Anbieter fragt jemals nach deiner Seed-Phrase. Wer danach fragt, ist ein Betrüger.",
      challenge: "Prüfe deine wichtigsten Konten: Ist überall Zwei-Faktor-Login mit einer App (statt SMS) aktiv?",
      note: NO_ADVICE,
    },
    {
      topic: "cyber",
      title: "Passwörter: lang schlägt kompliziert",
      text: [
        "Ein Passwort wie «P@ssw0rt!» knackt ein Computer in Sekunden. Viel sicherer ist eine lange Passphrase aus vier, fünf zufälligen Wörtern – leicht zu merken, extrem schwer zu erraten.",
        "Die wichtigste Regel: Jedes Konto bekommt sein eigenes Passwort. Merken musst du dir das nicht – ein Passwort-Manager (z. B. Bitwarden, 1Password oder der iCloud-Schlüsselbund) erledigt das für dich.",
      ],
      fact: "Nach einem Datenleck probieren Angreifer die erbeuteten Zugangsdaten automatisch bei hunderten anderen Diensten aus («Credential Stuffing»). Wer ein Passwort mehrfach nutzt, verliert so gleich mehrere Konten.",
      challenge: "Prüfe auf haveibeenpwned.com, ob deine E-Mail-Adresse in einem bekannten Datenleck auftaucht – und ändere bei Treffern sofort das Passwort.",
    },
    {
      topic: "boerse",
      title: "ETF oder Einzelaktie?",
      text: [
        "Eine Einzelaktie ist ein Stück eines Unternehmens – läuft es schlecht, trifft es dich voll. Ein ETF ist ein börsengehandelter Fonds, der einen ganzen Index nachbildet, zum Beispiel den MSCI World mit rund 1'400 Firmen aus Industrieländern.",
        "Damit verteilst du das Risiko auf viele Schultern. Achte auf die Gebühren (TER): Schon 0,5 % Unterschied pro Jahr machen über Jahrzehnte viel Geld aus.",
      ],
      fact: "Diversifikation gilt als das einzige «Gratis-Mittagessen» an der Börse: weniger Risiko, ohne auf Rendite verzichten zu müssen.",
      challenge: "Such dir einen Welt-ETF heraus und finde seine TER heraus.",
      note: NO_ADVICE,
    },
    {
      topic: "mental",
      title: "Drei gute Dinge",
      text: [
        "Eine der einfachsten Übungen aus der positiven Psychologie: Schreib abends drei Dinge auf, die heute gut waren – und warum.",
        "Das trainiert dein Gehirn, das Gute bewusster wahrzunehmen. Klingt simpel, wirkt aber, wenn man es ein paar Wochen durchzieht.",
      ],
      fact: "Unser Gehirn merkt sich Negatives stärker als Positives – Dankbarkeit ist ein bewusstes Gegengewicht.",
      challenge: "Heute Abend: drei gute Dinge aufschreiben (Handy-Notiz zählt).",
    },
    {
      topic: "cyber",
      title: "Updates sofort installieren",
      text: [
        "Die meisten Angriffe nutzen Sicherheitslücken, die längst bekannt sind – und für die es schon ein Update gibt. Wer Updates aufschiebt, lässt die Tür offen.",
        "Das gilt nicht nur fürs Handy: auch für Computer, Apps, Browser, Spielkonsole und den WLAN-Router zu Hause.",
      ],
      list: [
        "Automatische Updates überall einschalten",
        "Geräte ohne Updates mehr (alte Handys, Router) ersetzen",
        "Im öffentlichen WLAN kein E-Banking und keine Logins – lieber mobile Daten",
        "Apps nur aus dem offiziellen App Store laden",
      ],
      fact: "Die Erpressersoftware WannaCry legte 2017 weltweit hunderttausende Computer lahm – über eine Lücke, für die es schon zwei Monate vorher ein Update gab.",
      challenge: "Schalte heute auf Handy und Computer automatische Updates ein und schau nach, ob dein Router aktuell ist.",
    },
    {
      topic: "health",
      title: "Vitamin D im Winter",
      text: [
        "Unsere Haut bildet Vitamin D mithilfe von Sonnenlicht. Im Schweizer Winter steht die Sonne aber so tief, dass das kaum noch klappt.",
        "Jeden Tag über Mittag ein bisschen raus ans Tageslicht hilft trotzdem – für die Stimmung sowieso. Ob ein Präparat sinnvoll ist, klärst du am besten in der Apotheke oder beim Hausarzt.",
      ],
      fact: "Fisch wie Lachs oder Hering sowie Eier gehören zu den wenigen Lebensmitteln mit nennenswert Vitamin D.",
      challenge: "Heute mindestens 20 Minuten bei Tageslicht nach draussen.",
    },
    {
      topic: "krypto",
      title: "Bitcoin vs. Ethereum",
      text: [
        "Bitcoin ist vor allem digitales Geld mit fester Menge – oft «digitales Gold» genannt.",
        "Ethereum ist eher ein weltweiter Computer: Darauf laufen Smart Contracts, also Programme, die automatisch ausgeführt werden. Darauf bauen viele Apps für Tokens, Börsen und NFTs auf.",
      ],
      fact: "2022 hat Ethereum mit «The Merge» auf Proof of Stake umgestellt und braucht seither über 99 % weniger Strom.",
      challenge: "Überlege dir: Welches Problem löst Bitcoin, welches Ethereum?",
      note: NO_ADVICE,
    },
    {
      topic: "workout",
      title: "Mobility gegen den Gamer-Nacken",
      text: ["Langes Sitzen am Bildschirm macht Nacken, Handgelenke und Hüfte steif. Fünf Minuten reichen dagegen:"],
      list: [
        "Kinn sanft nach hinten schieben (Doppelkinn machen), 10×",
        "Kopf langsam zu jeder Seite neigen, je 20 Sekunden",
        "Handgelenke in beide Richtungen kreisen",
        "Hüftbeuger-Dehnung im Ausfallschritt, je Seite 30 Sekunden",
      ],
      fact: "Schon kurze Bewegungspausen alle 30 bis 60 Minuten entlasten Rücken und Nacken spürbar.",
      challenge: "Beim nächsten Zocken: jede Stunde zwei Minuten Pause zum Dehnen.",
    },
    {
      topic: "boerse",
      title: "Die Regeln der Trading-Profis",
      text: ["Wer kurzfristig handelt, braucht vor allem eines: Disziplin. Diese Grundregeln liest man bei fast allen erfahrenen Tradern:"],
      list: [
        "Pro Trade höchstens 1–2 % des Kontos riskieren",
        "Stop-Loss setzen, bevor man einsteigt",
        "Trading-Tagebuch führen: Warum rein, warum raus?",
        "Kein FOMO – verpasste Chancen gibt es jeden Tag",
      ],
      fact: "Studien zeigen immer wieder: Die grosse Mehrheit der Daytrader verliert über die Zeit Geld.",
      challenge: "Teste eine Woche lang ein Demo-Konto mit Spielgeld, bevor du echtes Geld einsetzt.",
      note: NO_ADVICE,
    },
    {
      topic: "cyber",
      title: "Backups: dein Rettungsring",
      text: [
        "Handy geklaut, Festplatte kaputt oder Erpressersoftware (Ransomware), die alle Dateien verschlüsselt – mit einem Backup ist das ärgerlich, ohne Backup sind Fotos und Dokumente für immer weg.",
        "Profis halten sich an die 3-2-1-Regel:",
      ],
      list: [
        "3 Kopien deiner wichtigen Daten",
        "auf 2 verschiedenen Speichern (z. B. Computer und externe Festplatte)",
        "1 Kopie ausser Haus oder in der Cloud",
      ],
      fact: "Ransomware verschlüsselt auch angeschlossene externe Festplatten. Darum die Festplatte nach dem Backup wieder abziehen.",
      challenge: "Mach heute ein Backup deiner wichtigsten Fotos und Dateien – und teste, ob sich eine Datei daraus wiederherstellen lässt.",
    },
    {
      topic: "gta",
      title: "GTA-Geschichte in 30 Sekunden",
      text: [
        "1997 erschien das erste Grand Theft Auto – noch von oben gesehen in 2D. 2001 kam mit GTA III der Sprung in die 3D-Welt, 2002 folgte Vice City im 80er-Look.",
        "GTA V von 2013 gehört mit über 200 Millionen verkauften Exemplaren zu den erfolgreichsten Spielen aller Zeiten. Mit GTA 6 geht's zurück nach Vice City.",
      ],
      fact: "Die ersten GTA-Teile entstanden in Schottland – beim Studio DMA Design in Dundee, dem heutigen Rockstar North.",
      challenge: "Retro-Mission: 1'500 m in Neon Escape.",
      game: 1500,
    },
    {
      topic: "health",
      title: "Guetzli-Saison clever geniessen",
      text: [
        "Im Dezember lauern überall Guetzli und Schoggi – und das ist okay! Ein paar Tricks helfen trotzdem, fit durch die Festtage zu kommen.",
        "Ein Frühstück mit Proteinen (Eier, Joghurt, Quark) hält länger satt. Und ein kurzer Spaziergang nach dem Essen hilft dem Körper, den Blutzucker zu verarbeiten.",
      ],
      fact: "Schon 10 Minuten lockeres Gehen nach einer Mahlzeit senken den Blutzuckeranstieg messbar.",
      challenge: "Heute nach dem Znacht 10 Minuten spazieren.",
    },
    {
      topic: "cyber",
      title: "Phishing und Betrug erkennen",
      text: [
        "Phishing-Mails und -SMS sehen oft täuschend echt aus: angeblich von der Post, der Bank, Swisscom oder der Steuerverwaltung. Bei diesen Warnzeichen sofort Finger weg:",
      ],
      list: [
        "Druck und Drohung: «Ihr Konto wird heute gesperrt!»",
        "Absender-Adresse, die nur fast stimmt (z. B. post-ch-paket.com)",
        "Link führt woandershin – vor dem Antippen lange drücken und die Adresse prüfen",
        "Frage nach Passwort, Code oder Kreditkarte – das fragt keine Bank per Mail oder SMS",
        "Krypto-Klassiker: «Schick 1 Coin, bekomm 2 zurück» oder garantierte Renditen",
      ],
      fact: "In der Schweiz kannst du verdächtige Mails, SMS und Webseiten auf antiphishing.ch melden – die Seite gehört zum Bundesamt für Cybersicherheit (BACS).",
      challenge: "Schau in deinen Spam-Ordner: Findest du ein Phishing-Mail? Zähl, wie viele Warnzeichen drinstecken.",
    },
    {
      topic: "workout",
      title: "Die Countdown-Challenge",
      text: [
        "Nur noch vier Tage bis Heiligabend! Passend dazu: ein Countdown-Workout.",
        "5 Burpees, 10 Kniebeugen, 15 Sit-ups, 20 Hampelmänner – und das Ganze dreimal. Zwischen den Runden eine Minute Pause.",
      ],
      fact: "Burpees gehören zu den effektivsten Ganzkörperübungen – sie trainieren Kraft und Ausdauer gleichzeitig.",
      challenge: "Schaffst du alle drei Runden in unter 15 Minuten?",
    },
    {
      topic: "boerse",
      title: "Angst & Gier: die Psychologie der Börse",
      text: [
        "Die grösste Gefahr an der Börse sitzt oft vor dem Bildschirm. Wenn alle euphorisch sind, kauft man teuer – wenn Panik herrscht, verkauft man billig.",
        "Forscher wie Daniel Kahneman haben gezeigt: Verluste schmerzen uns etwa doppelt so stark, wie gleich grosse Gewinne uns freuen. Darum handeln viele im falschen Moment.",
      ],
      fact: "Ein bekannter Börsenspruch: «Time in the market beats timing the market» – dabeibleiben schlägt den perfekten Zeitpunkt.",
      challenge: "Schreib deine eigenen drei Investment-Regeln auf – bevor die nächste Krise kommt.",
      note: NO_ADVICE,
    },
    {
      topic: "mental",
      title: "Ab jetzt wird's wieder heller",
      text: [
        "Gerade war die Wintersonnenwende, der kürzeste Tag des Jahres. Ab jetzt werden die Tage wieder länger – jeden Tag ein kleines bisschen.",
        "Ein guter Moment, um nach vorne zu schauen: Was willst du im neuen Jahr erreichen? Ziele wirken am besten, wenn sie konkret sind – lieber «3× pro Woche 30 Minuten Sport» als «mehr Sport».",
      ],
      fact: "Wer seine Ziele aufschreibt, bleibt nachweislich eher dran als jemand, der sie nur im Kopf hat.",
      challenge: "Notiere drei konkrete Ziele für das neue Jahr.",
    },
    {
      topic: "gta",
      title: "Der Endgegner: fünf Sterne",
      text: [
        "Letzte GTA-Tür vor Heiligabend – Zeit für die ultimative Mission.",
        "In Neon Escape steigt mit jedem Kilometer die Fahndungsstufe. Bei fünf Sternen ist der Verkehr am dichtesten und am schnellsten. Nur die Besten kommen so weit.",
      ],
      fact: "Fünf Fahndungssterne gibt es in Neon Escape ab 1'800 Metern.",
      challenge: "Hol dir alle fünf Sterne: Schaffe 1'800 m in Neon Escape!",
      game: 1800,
    },
    {
      topic: "special",
      title: "Frohe Weihnachten, Timo! 🎄",
      text: [
        "Du hast es geschafft – 24 Türchen! Hier das Beste aus dem ganzen Kalender in einer Tür:",
      ],
      list: [
        "₿ Krypto: Deine Seed-Phrase gehört nur dir – niemals teilen.",
        "📈 Börse: Zeit und Zinseszins schlagen jedes Timing.",
        "🎮 GTA 6: Vice City wartet – und Neon Escape ist dein Training.",
        "💪 Workout: Lieber kurz und regelmässig als lang und selten.",
        "🧘 Mentale Balance: Atmen, Dankbarkeit, Handy weg.",
        "🍎 Gesundheit: Wasser, Schlaf, Tageslicht – die einfachen Dinge wirken.",
        "🛡️ Cybersecurity: Lange Passwörter, Updates, Backups – und bei Druck im Mail immer misstrauisch.",
      ],
      fact: "Das schönste Geschenk lässt sich nicht kaufen: Zeit mit den Menschen, die dir wichtig sind.",
      challenge: "Heute Abend das Handy weglegen und Weihnachten geniessen. Frohe Festtage! 🎁",
    },
  ];

  // Anordnung der Türen im Raster – bunt gemischt wie bei einem echten Kalender
  const ORDER = [7, 15, 2, 20, 11, 23, 4, 18, 9, 1, 13, 22, 16, 6, 24, 3, 10, 19, 12, 21, 5, 14, 8, 17];

  // Heutiger Adventstag (1–24) oder 0 ausserhalb der Adventszeit
  function dayOf(now = new Date()) {
    return now.getMonth() === 11 && now.getDate() <= 24 ? now.getDate() : 0;
  }

  const storeKey = (year) => `advent-${year}`;
  function loadOpened(year) {
    try {
      const v = JSON.parse(localStorage.getItem(storeKey(year)) || "[]");
      return new Set(Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []);
    } catch {
      return new Set();
    }
  }
  function saveOpened(year, set) {
    try {
      localStorage.setItem(storeKey(year), JSON.stringify([...set].sort((a, b) => a - b)));
    } catch {
      /* privat / gesperrt: dann nur für diesen Besuch */
    }
  }

  let year = 0;
  let today = 0;
  let opened = new Set();
  let hintTimer;

  const $ = (sel) => document.querySelector(sel);
  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function renderGrid() {
    const grid = $("#advent-grid");
    grid.replaceChildren(
      ...ORDER.map((d) => {
        const b = node("button", "advent-door");
        b.type = "button";
        b.dataset.day = d;
        const door = DOORS[d - 1];
        const t = TOPICS[door.topic];
        if (d > today) {
          b.classList.add("locked");
          b.setAttribute("aria-label", `Tür ${d}, noch verschlossen`);
          b.append(node("span", "advent-num", String(d)), node("span", "advent-lock", "🔒"));
        } else if (opened.has(d)) {
          b.classList.add("opened");
          b.style.setProperty("--c", t.color);
          b.setAttribute("aria-label", `Tür ${d}, geöffnet: ${t.label}`);
          b.append(node("span", "advent-ico", t.icon), node("span", "advent-num", String(d)));
        } else {
          if (d === today) b.classList.add("today");
          b.setAttribute("aria-label", `Tür ${d} öffnen`);
          b.append(node("span", "advent-num", String(d)));
          if (d === 24) b.append(node("span", "advent-bow", "🎀"));
        }
        if (d === 24) b.classList.add("big");
        b.addEventListener("click", () => openDoor(d));
        return b;
      })
    );
    const left = 24 - today;
    $("#advent-sub").textContent =
      left === 0 ? "Heiligabend – das letzte Türchen wartet!" : `Noch ${left} ${left === 1 ? "Tag" : "Tage"} bis Heiligabend · ${opened.size}/24 geöffnet`;
  }

  function hint(msg) {
    const h = $("#advent-hint");
    h.textContent = msg;
    h.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (h.hidden = true), 2600);
  }

  function openDoor(d) {
    if (d > today) {
      const wait = d - today;
      hint(`Geduld, Timo! Türchen ${d} geht in ${wait} ${wait === 1 ? "Tag" : "Tagen"} auf. 🎄`);
      const b = document.querySelector(`.advent-door[data-day="${d}"]`);
      if (b) {
        b.classList.remove("shake");
        void b.offsetWidth;
        b.classList.add("shake");
      }
      return;
    }
    if (!opened.has(d)) {
      opened.add(d);
      saveOpened(year, opened);
    }
    showDoor(d);
    renderGrid();
  }

  function showDoor(d) {
    const door = DOORS[d - 1];
    const t = TOPICS[door.topic];
    const dlg = $("#advent-dialog");
    dlg.style.setProperty("--c", t.color);
    $("#advent-d-topic").textContent = `${t.icon} ${t.label}`;
    $("#advent-d-day").textContent = `Türchen ${d} · ${d}. Dezember`;
    $("#advent-d-title").textContent = door.title;
    const body = $("#advent-d-body");
    body.replaceChildren(...door.text.map((p) => node("p", null, p)));
    if (door.list) {
      const ul = node("ul", "advent-list");
      ul.append(...door.list.map((li) => node("li", null, li)));
      body.append(ul);
    }
    $("#advent-d-fact").textContent = door.fact;
    $("#advent-d-challenge").textContent = door.challenge;
    const play = $("#advent-d-play");
    play.hidden = !door.game;
    play.dataset.goal = door.game || "";
    $("#advent-d-note").textContent = door.note || "";
    $("#advent-d-note").hidden = !door.note;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }

  // Kalender auf den heutigen Tag bringen – auch wenn die App über Mitternacht offen bleibt
  function refresh() {
    const card = $("#advent");
    const now = new Date();
    const d = dayOf(now);
    if (d === today && now.getFullYear() === year) return;
    today = d;
    year = now.getFullYear();
    card.hidden = !today;
    if (!today) return;
    opened = loadOpened(year);
    renderGrid();
  }

  function init() {
    if (!$("#advent")) return;
    refresh();
    setInterval(refresh, 60 * 1000);
    document.addEventListener("visibilitychange", () => !document.hidden && refresh());

    const dlg = $("#advent-dialog");
    $("#advent-d-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close(); // Tippen neben den Inhalt schliesst
    });
    $("#advent-d-play").addEventListener("click", () => {
      dlg.close();
      if (typeof GtaGame !== "undefined") GtaGame.open();
    });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { DOORS, TOPICS, ORDER, dayOf };
})();

if (typeof module !== "undefined") module.exports = Advent;
