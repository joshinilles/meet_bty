/* MEET · meet-bty.com – Advent: Weihnachtslook und Adventskalender „AdMEET“
   1) Weihnachtslook (Klasse „xmas“ auf <html>): Baum im Logo, Schnee, Lichterkette – im Zeitraum config.js advent.from … lookUntil.
   2) Adventskalender auf der Neon-Karte (wie im AdMEET-Promo): 24 Türchen am Weg (Türchen 1 = advent.from), jeden Tag eines –
      auch Samstag und Sonntag (Specials: ein Video, kein Bibeltext). Cartoon-Niklas und -Vincent stehen am Türchen von gestern;
      jeden Morgen, wenn man den Kalender sieht, hüpfen sie eins weiter, und das Türchen von heute geht auf (sobald sein Video da
      ist – vorher bleibt es pink und zu und ruckelt beim Antippen). Tippen aufs Türchen: Die Kamera fliegt hinein, Licht füllt den
      Bildschirm, das Video läuft. Danach steht man direkt auf der Startseite. Frühere Türchen lassen sich jederzeit (wieder) öffnen –
      ihr Video läuft, danach ist man zurück im Kalender; spätere bleiben zu. Die Karte lässt sich mit dem Finger verschieben.
      Welche Türchen offen sind und wie weit die beiden gehüpft sind, merkt sich nur das Gerät. Bilder: assets/advent/.
   Vorschau: ?vorschau=2026-12-03 zeigt alles wie an diesem Tag. */
(function () {
  "use strict";
  var root = document.documentElement;
  var A = window.MEET_APP;
  var cfg = (window.MEET_CONFIG || {}).advent;
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  if (!A || !cfg || !DAY.test(cfg.from || "")) { root.classList.remove("xmas"); return; }

  var key = A.showKey();
  var until = DAY.test(cfg.until || "") ? cfg.until : cfg.from;
  var lookUntil = DAY.test(cfg.lookUntil || "") ? cfg.lookUntil : until;
  var lookOn = key >= cfg.from && key <= lookUntil;
  root.classList.toggle("xmas", lookOn);

  // App-Icon: Solange der Weihnachtslook läuft, trägt auch das Icon den Baum statt des Lime-Balkens (Home-Bildschirm,
  // Browser-Tab, Hinweis „MEET als App“). Im HTML stehen weiter die normalen Icons – nach der Saison ist ohne Zutun alles beim Alten.
  if (lookOn) (function icons() {
    var set = function (sel, attr, v) { var n = document.querySelector(sel); if (n) n.setAttribute(attr, v); };
    set('link[rel="icon"]', "href", "assets/advent/favicon-512.png");
    set('link[rel="apple-touch-icon"]', "href", "assets/advent/apple-touch-icon.png");
    set('link[rel="manifest"]', "href", "manifest-advent.webmanifest");
    set(".a2hs-icon", "src", "assets/advent/apple-touch-icon.png");
  })();

  // Die App bleibt auf dem Handy oft über Nacht offen: beginnt ein neuer Tag im Advent (auch der erste), neu laden,
  // damit Weihnachtslook und das nächste Türchen da sind. Nur von der Startseite oder dem Kalender aus, nie mitten im Schreiben.
  var loadedOn = A.todayKey();
  document.addEventListener("visibilitychange", function () {
    var t = A.todayKey();
    if (document.hidden || t === loadedOn || t < cfg.from || t > lookUntil) return;
    var s = A.screen();
    if ((s === "home" || s === "advent") && !A.playerOpen()) location.reload();
  });
  if (!lookOn) return;

  var $ = function (id) { return document.getElementById(id); };
  var reduce = A.reduce, MONTHS = A.MONTHS;
  var WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  // ---- 1) Weihnachtslook: Schnee und Lichterkette ----
  (function decorate() {
    var page = document.querySelector(".page"), topbar = $("topbar");
    if (topbar) { var l = document.createElement("div"); l.className = "lights"; l.setAttribute("aria-hidden", "true"); topbar.insertBefore(l, topbar.firstChild); }
    if (!page || reduce) return;
    var snow = document.createElement("div"); snow.className = "snow"; snow.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 16; i++) {
      var f = document.createElement("i"), dur = 11 + Math.random() * 12;
      f.style.setProperty("--x", (3 + Math.random() * 94).toFixed(1) + "%");
      f.style.setProperty("--s", (2.5 + Math.random() * 3.5).toFixed(1) + "px");
      f.style.setProperty("--o", (0.22 + Math.random() * 0.38).toFixed(2));
      f.style.setProperty("--d", dur.toFixed(1) + "s");
      f.style.setProperty("--w", (-Math.random() * dur).toFixed(1) + "s"); // negativer Start: die Flocken sind schon unterwegs
      f.style.setProperty("--dx", (Math.random() * 60 - 30).toFixed(0) + "px");
      snow.appendChild(f);
    }
    page.appendChild(snow);
  })();

  // ---- 2) Adventskalender ----
  var el = {
    screen: $("screen-advent"), doors: $("doors"), kicker: $("adventKicker"), title: $("adventTitle"), hint: $("adventHint"), skip: $("adventSkip"),
    chip: $("adventChip"), chipText: $("adventChipText"),
    video: $("playerVideo")
  };
  if (!el.screen || !el.doors) return;

  function parseDay(k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function keyOf(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function daysBetween(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); }
  var first = parseDay(cfg.from);
  var COUNT = Math.max(1, Math.min(31, daysBetween(first, parseDay(until)) + 1));
  var todayN = daysBetween(first, A.now) + 1; // Nummer des heutigen Türchens; > COUNT = Kalender ist durch, alle Türchen offen
  var hasToday = todayN >= 1 && todayN <= COUNT;
  function doorDate(n) { var d = new Date(first); d.setDate(d.getDate() + n - 1); return d; }
  function isWeekend(d) { return d.getDay() === 0 || d.getDay() === 6; }
  function dateLabel(d) { return WEEKDAYS[d.getDay()] + ", " + d.getDate() + ". " + MONTHS[d.getMonth()]; }


  // Geöffnete Türchen: nur auf diesem Gerät
  var STORE = "meet:advent:" + cfg.from;
  function readOpen() { try { var o = JSON.parse(localStorage.getItem(STORE) || "{}"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; } }
  var opened = readOpen();
  function markOpen(n) { opened[n] = 1; try { localStorage.setItem(STORE, JSON.stringify(opened)); } catch (e) {} }

  // Jahresplan: Thema, Bibelstelle und Sprecher je Tag
  var plan = {};
  function readPlan() {
    var csv = A.planCsv(); if (!csv) return;
    var rows = A.parseCsv(csv); if (!rows.length) return;
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var ci = function (name) { for (var i = 0; i < head.length; i++) if (head[i].indexOf(name) === 0) return i; return -1; };
    var iD = ci("datum"), iR = ci("bibelstelle"), iT = ci("thema"), iS = ci("sprecher");
    if (iD < 0 || iR < 0) return;
    var out = {}, clean = function (v) { return String(v || "").replace(/\s+/g, " ").trim(); };
    for (var k = 1; k < rows.length; k++) {
      var d = A.planDayKey(rows[k][iD]); if (!d) continue;
      out[d] = { passage: clean(rows[k][iR]), theme: iT >= 0 ? clean(rows[k][iT]) : "", speaker: iS >= 0 ? clean(rows[k][iS]) : "" };
    }
    plan = out;
  }
  readPlan();
  window.addEventListener("meet:plan", readPlan);

  // ---- Specials: Samstag und Sonntag im Advent – ein Video, kein Bibeltext ----
  var SPECIAL = (cfg.title || "Advent") + " Special";
  function inDoors(k) { return k >= cfg.from && k <= until; }
  function specialName(k) { return (inDoors(k) && isWeekend(parseDay(k))) ? ((plan[k] && plan[k].theme) || SPECIAL) : ""; }
  A.special = specialName; // app.js nennt das Video 1 an diesen Tagen so (Kachel, Player)
  function paintHomeDay() {
    // Tageskarte am Advents-Wochenende: statt „Am Montag geht's weiter.“ das Special
    if (A.weekend && hasToday && A.passageEl) A.passageEl.textContent = specialName(key) || SPECIAL;
  }
  paintHomeDay(); A.renderDaily();
  window.addEventListener("meet:plan", function () { paintHomeDay(); A.renderDaily(); });

  // ---- Die Videos der Kalendertage: hinter jedem Türchen liegt das erste Video des Tages (sein Standbild sieht man durch die offene Tür).
  //      Ein Abruf für alle Tage bis heute (video.mjs ?op=days), zwischengespeichert; heute kommt zusätzlich frisch von der Startseite. ----
  var VSTORE = "meet:advent-v:" + cfg.from, vids = {};
  try { var vc = JSON.parse(localStorage.getItem(VSTORE) || "{}"); if (vc && typeof vc === "object") vids = vc; } catch (e) {}
  function slim(v, k) { return { n: v.n, name: v.name || "", passage: v.passage || "", url: v.url, poster: v.poster || "", duration: v.duration || 0, day: k }; }
  function putDay(k, items) {
    var o = {}; (items || []).forEach(function (v) { if (v && v.url && (v.n === 1 || v.n === 2)) o[v.n] = slim(v, k); });
    if (o[1] || o[2]) vids[k] = o; else delete vids[k];
  }
  function saveVids() { try { localStorage.setItem(VSTORE, JSON.stringify(vids)); } catch (e) {} }
  function syncToday() {
    var t = A.todayKey(); if (!inDoors(t)) return;
    var items = A.daily(); if (items.length) { putDay(t, items); saveVids(); }
  }
  var fetchedAt = 0;
  function fetchVideos() {
    var t = A.todayKey(), to = t < until ? t : until;
    if (!window.fetch || to < cfg.from || Date.now() - fetchedAt < 30000) return;
    fetchedAt = Date.now();
    fetch(A.dailyUrl + "?op=days&from=" + cfg.from + "&to=" + to, { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.days) return;
        for (var d = parseDay(cfg.from), k = keyOf(d); k <= to; d.setDate(d.getDate() + 1), k = keyOf(d)) putDay(k, j.days[k]);
        syncToday(); saveVids(); paintDoors();
      }).catch(function () {});
  }
  // Das Video hinter Türchen n: das erste des Tages („Wir werden still“ bzw. das Special), sonst der MEETmoment
  function videoOf(n) { var o = vids[keyOf(doorDate(n))]; return o ? (o[1] || o[2] || null) : null; }
  // ---- Die Karte: Neon-Nacht-Weg vom Dorf bis zum Stall (wie im AdMEET-Promo), 24 Türchen am Weg.
  //      Cartoon-Niklas und -Vincent stehen am Türchen von gestern; jeden Morgen hüpfen sie eins weiter,
  //      das Türchen von heute geht auf. Tippen aufs Türchen: Die Kamera fliegt hinein, Licht füllt das Bild, das Video läuft.
  //      Alles live auf einem <canvas> gezeichnet (Karte und Figuren als Bilder in assets/advent/). ----
  var UW = 768, UH = 1376;                                   // Karten-Einheiten (u)
  var STOPS = [[424, 1263], [305, 1232], [196, 1181], [170, 1076], [284, 1035], [408, 1031], [530, 1021], [631, 963], [559, 885], [435, 869], [317, 840], [244, 742],
    [186, 698], [254, 608], [355, 675], [472, 676], [589, 645], [613, 555], [496, 526], [369, 512], [250, 503], [145, 450], [211, 373], [333, 347]];
  var POS = [[Math.min(STOPS[0][0] + 95, 610), STOPS[0][1] - 6]].concat(STOPS); // POS[n] = Türchen n, POS[0] = Start
  var LI = "#D4F65A", PINK = "#FF9ECD", INKD = "#180826", NVD = "#260E3C", CRM = "#F7F4EF";
  var FIG_H = { steh: 96, hock: 70, sprung: 100 };
  var HOP = { t0: 0.55, dur: 0.62, h: 46, dl: 0.08 };        // ein Hüpfer wie im Intro (Vincent 0,08 s später)
  var HOPKEY = "meet:advent-hop:" + cfg.from;               // bis zu welchem Türchen die beiden schon gehüpft sind (nur dieses Gerät)
  function readHop() { try { return parseInt(localStorage.getItem(HOPKEY) || "0", 10) || 0; } catch (e) { return 0; } }
  function saveHop(n) { try { localStorage.setItem(HOPKEY, String(n)); } catch (e) {} }
  var ss = function (x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  var mapBox = el.doors;
  mapBox.className = "advent-map";
  var cv = document.createElement("canvas"); cv.className = "advent-canvas"; cv.setAttribute("aria-hidden", "true");
  var srList = document.createElement("div"); srList.className = "advent-sr";
  mapBox.appendChild(cv); mapBox.appendChild(srList);
  var flash = document.createElement("div"); flash.className = "advent-flash"; flash.setAttribute("aria-hidden", "true");
  document.body.appendChild(flash);                         // Licht aus dem Türchen füllt den ganzen Bildschirm
  var ctx = cv.getContext("2d");

  var IMG = {}, imgsLeft = 0;
  function loadImg(name, src) {
    imgsLeft++; var im = new Image(); im.decoding = "async";
    im.onload = im.onerror = function () { imgsLeft--; if (!imgsLeft) ready(); };
    im.src = src; IMG[name] = im;
  }
  loadImg("map", "/assets/advent/karte.webp");
  ["n", "v"].forEach(function (w) { ["steh", "hock", "sprung"].forEach(function (p) { loadImg(w + "_" + p, "/assets/advent/" + w + "_" + p + ".webp"); }); });

  // Zustand
  var hopTo = 0, hopStart = -1, hopFrom = 0;               // laufender Hüpfer
  var standAt = Math.min(Math.max(readHop(), 0), COUNT);    // wo die beiden stehen
  if (todayN > COUNT) standAt = COUNT; else standAt = Math.min(standAt, Math.max(0, todayN)); // nie weiter als heute (z. B. nach einer Vorschau)
  var ov = {};                                              // aktuelle Öffnung je Türchen (0..1)
  var shakeAt = {};                                         // Türchen ruckelt (Zeitpunkt)
  var cam = { x: POS[1][0], y: POS[1][1], z: 1.7 }, camGoal = null, fly = null;
  var drag = null, userMoved = false, running = false, last = 0, t0 = now();
  function now() { return performance.now() / 1000; }

  function figPos(who, t) {
    // -> [pose, x, y, lift]
    if (hopStart >= 0) {
      var tau = (t - hopStart - (who === "v" ? HOP.dl : 0)) / HOP.dur, a = POS[hopFrom], b = POS[hopTo];
      if (tau < 0) return ["steh", a[0], a[1], 0];
      if (tau < 0.2) return ["hock", a[0], a[1], 0];
      if (tau < 0.7) { var u = (tau - 0.2) / 0.5; return ["sprung", a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, HOP.h * Math.sin(Math.PI * u)]; }
      if (tau < 0.85) return ["hock", b[0], b[1], 0];
      return ["steh", b[0], b[1], 0];
    }
    var p = POS[standAt]; return ["steh", p[0], p[1], 0];
  }
  function landed(t) { return hopStart < 0 || t > hopStart + HOP.dl + 0.7 * HOP.dur; }
  // Soll-Öffnung: offen = schon angesehen oder (heute, die beiden sind da und das Video ist da)
  var tempOpen = {};                                        // gerade angetippt: geht sofort auf
  function goalOpen(n, t) {
    if (tempOpen[n]) return 1;
    if (n > todayN || !videoOf(n)) return 0;
    if (opened[n]) return 1;
    if (n === todayN) return (standAt >= n && landed(t)) ? 1 : 0;
    return 0;
  }

  // Kamera: Grösse des Ausschnitts
  var cw = 0, ch = 0, dpr = 1;
  function resize() {
    var r = mapBox.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cw = Math.max(1, r.width); ch = Math.max(1, r.height);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  }
  function view(c) {
    var k = cw * c.z / UW, w = cw / k, h = ch / k;
    var x0 = clamp(c.x - w / 2, 0, Math.max(0, UW - w)), y0 = clamp(c.y - h / 2, 0, Math.max(0, UH - h));
    if (w > UW) x0 = (UW - w) / 2; if (h > UH) y0 = (UH - h) / 2;
    return { k: k, x0: x0, y0: y0, w: w, h: h };
  }
  function restCam() {
    var p = POS[Math.max(1, Math.min(standAt || 1, COUNT))];
    return { x: p[0], y: p[1] - 60, z: 2 };
  }
  function introCam(a, b) { return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 - 38, z: 2.9 }; }

  // ---- Zeichnen ----
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawDoor(n, X, Y, k, t) {
    // X,Y = Fusspunkt in px
    var o = ov[n] || 0, sc = k * (n === COUNT ? 1.25 : 1), w = 42 * sc, h = 58 * sc, lw = Math.max(1.5, 3.2 * sc), r = w * 0.42;
    var sh = shakeAt[n] != null ? t - shakeAt[n] : 9;
    var dx = sh < 0.6 ? Math.sin(sh * 40) * 3 * sc * (1 - sh / 0.6) : 0;
    var x0 = X - w / 2 + dx, y0 = Y + 8 * k - h;
    var locked = n > todayN, target = n === todayN && !opened[n];
    var col = target ? PINK : LI;
    var pulse = target ? 0.55 + 0.45 * Math.sin(t * 3.2) : 0;
    ctx.save();
    if (locked) ctx.globalAlpha = 0.5;
    // Neon-Leuchten
    ctx.shadowColor = col; ctx.shadowBlur = (o > 0 || target ? 18 + 14 * pulse : 9) * sc;
    rr(x0, y0, w, h, r); ctx.fillStyle = INKD; ctx.fill();
    ctx.shadowBlur = 0;
    if (o > 0) {                                          // Licht dahinter
      var g = ctx.createRadialGradient(X + dx, y0 + h * 0.48, 1, X + dx, y0 + h * 0.48, w * 0.75);
      g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.45, "#F0FFBE"); g.addColorStop(1, "rgba(212,246,90,.85)");
      ctx.save(); rr(x0 + lw, y0 + lw, w - 2 * lw, h - 2 * lw, Math.max(1, r - lw)); ctx.clip();
      ctx.globalAlpha *= Math.min(1, o * 1.4); ctx.fillStyle = g; ctx.fillRect(x0, y0, w, h); ctx.restore();
    }
    if (o < 1) {                                          // zwei Flügel fahren auseinander
      var half = (w / 2 - lw) * (1 - o);
      ctx.save(); rr(x0 + lw, y0 + lw, w - 2 * lw, h - 2 * lw, Math.max(1, r - lw)); ctx.clip();
      ctx.fillStyle = NVD; ctx.fillRect(x0 + lw, y0, half, h); ctx.fillRect(x0 + w - lw - half, y0, half, h);
      if (o === 0) { ctx.strokeStyle = "#462464"; ctx.lineWidth = Math.max(1, 1.2 * sc); ctx.beginPath(); ctx.moveTo(X + dx, y0 + lw * 2); ctx.lineTo(X + dx, y0 + h - lw); ctx.stroke(); }
      ctx.restore();
    }
    rr(x0, y0, w, h, r); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
    if (o === 0 || o >= 1) {
      ctx.fillStyle = o === 0 ? CRM : INKD;
      ctx.font = "700 " + ((n < 10 ? 24 : 21) * sc).toFixed(1) + "px 'Space Grotesk', system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(n), X + dx, y0 + h * 0.52);
    }
    if (o >= 1 && opened[n]) {                           // Haken: schon angesehen
      var cx = x0 + w, cy = y0 + 2 * sc, q = 8.5 * sc;
      ctx.beginPath(); ctx.arc(cx, cy, q, 0, Math.PI * 2); ctx.fillStyle = LI; ctx.fill(); ctx.lineWidth = Math.max(1, 1.8 * sc); ctx.strokeStyle = INKD; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - q * 0.45, cy); ctx.lineTo(cx - q * 0.1, cy + q * 0.42); ctx.lineTo(cx + q * 0.55, cy - q * 0.42);
      ctx.lineWidth = Math.max(1.5, 2.2 * sc); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    }
    if (o > 0.02 && o < 0.98) {                           // Funken beim Aufgehen
      var cy2 = y0 + h / 2;
      for (var i = 0; i < 14; i++) {
        var a = i * Math.PI * 2 / 14 + n, rad = (26 + 60 * o) * sc, qq = (3.5 * (1 - o) + 1) * sc;
        ctx.beginPath(); ctx.arc(X + rad * Math.cos(a), cy2 + rad * Math.sin(a) * 0.85, qq, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? LI : CRM; ctx.fill();
      }
    }
    if (target && o === 0 && !locked && n === standAt) {  // „Heute“-Schild über dem Türchen
      ctx.font = "700 " + (9.5 * sc).toFixed(1) + "px 'Space Grotesk', system-ui, sans-serif";
      ctx.fillStyle = PINK; ctx.textAlign = "center"; ctx.fillText("HEUTE", X, y0 - 9 * sc);
    }
    ctx.restore();
  }
  function drawFig(who, st, X, Y, k, t) {
    var im = IMG[who + "_" + st[0]]; if (!im || !im.naturalWidth) return;
    var h = FIG_H[st[0]] * k, w = im.naturalWidth * h / im.naturalHeight;
    var bob = st[0] === "steh" ? Math.sin(t * 6 + (who === "n" ? 0 : 1.3)) * 1.6 : 0;
    var lift = st[3], fade = fly ? 1 - ss((t - fly.t0) / (fly.d * 0.55)) : 1;   // beim Flug ins Türchen treten die beiden zur Seite
    if (fade <= 0) return;
    ctx.save(); ctx.globalAlpha = fade;
    ctx.save();                                           // Schatten
    ctx.globalAlpha = 0.55 * (1 - Math.min(lift, 88) / 150); ctx.fillStyle = "#14051E";
    ctx.beginPath(); ctx.ellipse(X, Y, w * 0.45, 7 * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    var side = fly ? (who === "n" ? -1 : 1) * (1 - fade) * 40 * k : 0;
    ctx.drawImage(im, X - w / 2 + side, Y - h - lift * k + bob * k, w, h);
    ctx.restore();
  }
  var FLAKES = []; for (var fi = 0; fi < 46; fi++) FLAKES.push([Math.random(), Math.random(), 1 + Math.random() * 2, 0.04 + Math.random() * 0.08, Math.random() * 6.28]);

  function draw(t) {
    var V = view(cam), k = V.k, map = IMG.map;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#14071F"; ctx.fillRect(0, 0, cw, ch);
    if (map && map.naturalWidth) {
      var ms = map.naturalWidth / UW;
      ctx.drawImage(map, V.x0 * ms, V.y0 * ms, V.w * ms, V.h * ms, 0, 0, cw, ch);
    }
    var X = function (x) { return (x - V.x0) * k; }, Y = function (y) { return (y - V.y0) * k; };
    var items = [];
    for (var n = 1; n <= COUNT; n++) {
      var p = POS[n], px = X(p[0]), py = Y(p[1]);
      if (px > -80 * k && px < cw + 80 * k && py > -60 * k && py < ch + 90 * k) items.push([p[1], 0, n, px, py]);
    }
    var sn = figPos("n", t), sv = figPos("v", t);
    items.push([sn[2] + 12.5, 1, "n", sn]); items.push([sv[2] + 14.5, 1, "v", sv]);
    items.sort(function (a, b) { return a[0] - b[0]; });
    items.forEach(function (it) {
      if (!it[1]) drawDoor(it[2], it[3], it[4], k, t);
      else { var s = it[3], off = it[2] === "n" ? [-37, 12] : [37, 14]; drawFig(it[2], s, X(s[1] + off[0]), Y(s[2] + off[1]), k, t); }
    });
    ctx.fillStyle = "rgba(255,255,255,.6)";                // Schnee
    FLAKES.forEach(function (f) {
      var x = (f[0] + 0.02 * Math.sin(t * 1.3 + f[4])) * cw, y = ((f[1] + f[3] * t) % 1) * ch;
      ctx.beginPath(); ctx.arc(x, y, f[2], 0, Math.PI * 2); ctx.fill();
    });
    if (fly) {                                            // Licht aus dem Türchen füllt das Bild
      var li = Math.pow(ss((t - fly.t0 - 0.45) / (fly.d - 0.45)), 1.5);
      if (li > 0) { ctx.fillStyle = "rgba(240,255,200," + li.toFixed(3) + ")"; ctx.fillRect(0, 0, cw, ch); }
    }
  }

  function step() {
    if (!running) return;
    if (A.playerOpen() && !fly) { running = false; return; }
    var t = now(), dt = Math.min(0.05, t - (last || t)); last = t;
    // Hüpfer fertig?
    if (hopStart >= 0 && t > hopStart + HOP.dl + HOP.dur) { standAt = hopTo; hopStart = -1; saveHop(standAt); }
    // Türen gehen weich auf
    for (var n = 1; n <= COUNT; n++) {
      var g = goalOpen(n, t), o = ov[n] || 0;
      if (o !== g) { o += (g > o ? 1 : -1) * dt / 0.35; ov[n] = (g > o ? Math.min : Math.max)(o, g); if (Math.abs(ov[n] - g) < 0.001) ov[n] = g; }
    }
    // Kamera
    if (fly) {
      var e = clamp((t - fly.t0) / fly.d, 0, 1), f = ss(Math.min(1, e * 1.8));
      cam.x = fly.a.x + (fly.b.x - fly.a.x) * f; cam.y = fly.a.y + (fly.b.y - fly.a.y) * f;
      cam.z = fly.a.z * Math.pow(fly.b.z / fly.a.z, e * e * (3 - 2 * e));
      if (e >= 1 && !fly.done) { fly.done = true; var cb = fly.cb; setTimeout(cb, 0); }
    } else if (camGoal && !drag) {
      var kk = Math.min(1, dt * 2.6);
      cam.x += (camGoal.x - cam.x) * kk; cam.y += (camGoal.y - cam.y) * kk; cam.z += (camGoal.z - cam.z) * kk;
    }
    draw(t);
    requestAnimationFrame(step);
  }
  function start() {
    if (running || imgsLeft) return;
    resize(); running = true; last = 0; requestAnimationFrame(step);
  }
  function stop() { running = false; }

  // Beim Zeigen des Kalenders: steht das Türchen von heute noch aus, hüpfen die beiden jetzt hin
  function arrive_(quiet) {
    resize();
    if (hasToday && standAt < todayN && !reduce) {
      hopFrom = Math.max(0, todayN - 1); hopTo = todayN; standAt = hopFrom;
      var a = POS[hopFrom], b = POS[hopTo];
      var ic = introCam(a, b); cam.x = ic.x; cam.y = ic.y; cam.z = ic.z;
      hopStart = -1; camGoal = null; userMoved = false;
      var my = ++hopSeq;
      whenVisible(function () {
        if (my !== hopSeq) return;
        hopStart = now();
        setTimeout(function () { if (my === hopSeq && !userMoved && !fly) camGoal = restCam(); }, 1700);
      });
    } else {
      if (hasToday && standAt < todayN) { standAt = todayN; saveHop(standAt); }
      var rc = restCam(); cam.x = rc.x; cam.y = rc.y; cam.z = rc.z; camGoal = null;
    }
    for (var n = 1; n <= COUNT; n++) ov[n] = goalOpen(n, now());
  }
  // Der Hüpfer startet erst, wenn man den Kalender wirklich sieht (nach dem Logo-Flug beim Start der App)
  var hopSeq = 0;
  function whenVisible(cb) {
    var later = function () { setTimeout(cb, 1300); };          // Logo ist gelandet, der Kalender steht
    if (!root.classList.contains("intro") || root.classList.contains("ready")) { setTimeout(cb, 450); return; }
    var mo = new MutationObserver(function () { if (root.classList.contains("ready")) { mo.disconnect(); later(); } });
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
  }
  function ready() {
    if (A.screen() === "advent") arrive_(true);
    if (A.screen() === "advent" && !A.playerOpen()) start();
  }

  // Ziehen = Karte verschieben, Tippen = Türchen öffnen
  cv.style.touchAction = "none";
  cv.addEventListener("pointerdown", function (e) {
    if (fly) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
  });
  cv.addEventListener("pointermove", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
    drag.moved = true; userMoved = true; camGoal = null;
    var V = view(cam); cam.x = drag.cx - dx / V.k; cam.y = drag.cy - dy / V.k;
    // nicht über den Rand hinaus
    var c = view(cam); cam.x = c.x0 + c.w / 2; cam.y = c.y0 + c.h / 2;
  });
  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    var d = drag; drag = null;
    if (d.moved || e.type === "pointercancel") return;
    var r = cv.getBoundingClientRect(), V = view(cam);
    var wx = V.x0 + (e.clientX - r.left) / V.k, wy = V.y0 + (e.clientY - r.top) / V.k;
    var hit = 0, best = 1e9;
    for (var n = 1; n <= COUNT; n++) {
      var p = POS[n], s = n === COUNT ? 1.25 : 1, hw = 21 * s + 10, top = p[1] + 8 - 58 * s - 10;
      if (wx > p[0] - hw && wx < p[0] + hw && wy > top && wy < p[1] + 18) { var dd = Math.abs(wx - p[0]); if (dd < best) { best = dd; hit = n; } }
    }
    if (!hit) {                                           // auf die Figuren getippt: das Türchen, an dem sie stehen
      var sp = POS[standAt] || POS[0];
      if (standAt >= 1 && Math.abs(wx - sp[0]) < 70 && wy > sp[1] - 110 && wy < sp[1] + 20) hit = standAt;
    }
    if (hit) openDoor(hit);
  }
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);
  window.addEventListener("resize", function () { if (running) resize(); });

  // Für Bildschirmleser und Tastatur: die Türchen als (unsichtbare) Knöpfe
  var doorEls = {};
  function buildDoors() {
    srList.textContent = "";
    for (var n = 1; n <= COUNT; n++) (function (n) {
      var b = document.createElement("button"); b.type = "button"; b.className = "door-sr"; b.textContent = "Türchen " + n;
      b.addEventListener("click", function () { openDoor(n); });
      doorEls[n] = b; srList.appendChild(b);
    })(n);
    paintDoors();
  }
  function paintDoors() {
    for (var n = 1; n <= COUNT; n++) {
      var b = doorEls[n], d = doorDate(n), locked = n > todayN, v = locked ? null : videoOf(n), open = !!opened[n] && !!v;
      b.setAttribute("aria-disabled", locked ? "true" : "false");
      b.setAttribute("aria-label", "Türchen " + n + ", " + dateLabel(d) + (locked ? " – noch geschlossen" : !v ? " – das Video ist noch nicht da" : open ? " – schon geöffnet, Video ansehen" : n === todayN ? " – heute, jetzt öffnen" : " – öffnen"));
    }
    var done = hasToday && opened[todayN];
    el.kicker.textContent = "Adventskalender · " + A.now.getDate() + ". " + MONTHS[A.now.getMonth()];
    setHint(defaultHint());
    el.skip.textContent = done || !hasToday ? "Zur Startseite" : "Direkt zur Startseite";
    if (el.chip) {
      el.chip.hidden = todayN < 1;
      el.chipText.textContent = hasToday ? "Türchen " + todayN : "Kalender";
      el.chip.setAttribute("aria-label", "Adventskalender öffnen");
    }
  }
  function defaultHint() {
    if (!hasToday) return "Die Weihnachtsgeschichte in 24 Türchen. Tippe auf ein Türchen, um es noch einmal anzusehen.";
    if (opened[todayN]) return "Türchen " + todayN + " ist offen. " + (todayN < COUNT ? "Morgen hüpfen wir eins weiter." : "Frohe Weihnachten!");
    if (!videoOf(todayN)) return "Heute ist Türchen " + todayN + " dran. Es geht auf, sobald das Video da ist – ab 05:45 Uhr.";
    return "Türchen " + todayN + " ist auf. Tippe drauf und komm mit.";
  }
  var hintTimer = null;
  function setHint(t, brief) {
    clearTimeout(hintTimer);
    el.hint.textContent = t;
    if (brief) hintTimer = setTimeout(function () { el.hint.textContent = defaultHint(); }, 3200);
  }

  // ---- Türchen öffnen: die Kamera fliegt hinein, Licht füllt das Bild – und das Video läuft.
  //      Ohne Video bleibt die Tür zu: sie ruckelt, und die Zeile oben sagt, warum. ----
  var busy = false, playing = 0;
  function rattle(n, text) { shakeAt[n] = now(); setHint(text, true); }
  function openDoor(n) {
    if (busy || A.playerOpen()) return;
    var d = doorDate(n);
    if (n > todayN) { rattle(n, "Türchen " + n + " öffnet sich am " + d.getDate() + ". " + MONTHS[d.getMonth()] + "."); return; }
    var v = videoOf(n);
    if (!v) {
      if (n === todayN) { rattle(n, isWeekend(d) ? "Noch zu. Das Türchen öffnet sich, sobald das Special da ist." : "Noch zu. Das Türchen öffnet sich, sobald das Video da ist – ab 05:45 Uhr."); fetchVideos(); }
      else rattle(n, "Für Türchen " + n + " ist gerade kein Video da.");
      return;
    }
    if (n === todayN && (hopStart >= 0 || standAt < todayN)) return; // die beiden sind noch nicht da
    A.primePlayer(v); // noch im Tipp: gibt dem Player den Ton frei und lädt das Video vor
    var arrive = function () { markOpen(n); paintDoors(); playing = n; A.openPlayer(v); };
    if (reduce || !running) { arrive(); return; }
    busy = true; ov[n] = Math.max(ov[n] || 0, 0.01);
    flash.className = "advent-flash";
    var p = POS[n], dur = 1.05;
    // erst geht die Tür ganz auf, dann fliegt die Kamera hinein
    var go = function () {
      setTimeout(function () { flash.classList.add("is-on"); }, (dur - 0.5) * 1000);
      fly = { t0: now(), d: dur, a: { x: cam.x, y: cam.y, z: cam.z }, b: { x: p[0], y: p[1] - 21, z: 11 }, cb: function () {
        arrive();
        flash.classList.add("is-out");
        setTimeout(function () { flash.className = "advent-flash"; }, 700);
        setTimeout(function () { fly = null; busy = false; var rc = restCam(); cam.x = rc.x; cam.y = rc.y; cam.z = rc.z; camGoal = null; }, 450);
      } };
    };
    var wait = (ov[n] || 0) >= 0.99 ? 0 : 380;
    tempOpen[n] = 1;
    setTimeout(go, wait);
  }

  // Ist das Video aus dem Türchen zu Ende, schliesst der Player von selbst
  if (el.video) el.video.addEventListener("ended", function () { if (playing && A.playerOpen()) A.closePlayer(false); });
  // Nach dem Video von heute steht man direkt auf der Startseite (Bibeltext, erstes Video, MEETmoment);
  // nach dem Video eines früheren Türchens wieder im Kalender.
  window.addEventListener("meet:player-close", function () {
    var n = playing; playing = 0; tempOpen = {};
    if (n && n === todayN) setTimeout(goHomeFromCalendar, 0);
    else setTimeout(syncScreen, 0);
  });
  // Das Video kommt, während man im Kalender ist: sein Standbild gehört hinter die Tür
  window.addEventListener("meet:daily", function () { syncToday(); paintDoors(); });

  // ---- Kalender zeigen / verlassen ----
  function syncScreen() {
    var on = A.screen() === "advent";
    root.classList.toggle("advent-on", on);
    if (on && !A.playerOpen()) start(); else if (!on) stop();
  }
  window.addEventListener("meet:screen", syncScreen);
  function goCalendar(quiet) {
    paintDoors();
    A.show("advent", "fwd", quiet);
    if (!imgsLeft && !busy) arrive_(quiet);
    syncScreen();
    fetchVideos(); // Standbild und Video hinter den Türchen
  }
  function goHomeFromCalendar() {
    if (A.screen() !== "advent") return;
    if (history.state && history.state.screen === "advent") { try { history.back(); return; } catch (e) {} }
    A.show("home", "fwd");
  }
  el.skip.addEventListener("click", goHomeFromCalendar);
  if (el.chip) el.chip.addEventListener("click", function () {
    goCalendar(false);
    try { history.pushState({ screen: "advent" }, ""); } catch (e) {}
  });

  syncToday();
  buildDoors();
  if (cfg.title) el.title.textContent = cfg.title;
  fetchVideos();
  // Wer vor dem Video im Kalender wartet: jede Minute nachsehen, bis das Video von heute da ist
  setInterval(function () { if (!document.hidden && A.screen() === "advent" && hasToday && !videoOf(todayN) && !A.playerOpen()) fetchVideos(); }, 60000);

  // Beim Öffnen der App: der Kalender, solange das Türchen von heute noch zu ist (nicht, wenn eine Push direkt ein Video öffnet)
  if (hasToday && !opened[todayN] && !A.playWant() && A.screen() === "home") goCalendar(true);

})();
