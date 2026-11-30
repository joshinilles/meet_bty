/* MEET · meet-bty.com – Advent: Weihnachtslook und Adventskalender „AdMEET“
   1) Weihnachtslook (Klasse „xmas“ auf <html>): Baum im Logo, Schnee, Lichterkette – im Zeitraum config.js advent.from … lookUntil.
   2) Adventskalender: 24 Türchen (Türchen 1 = advent.from), jeden Tag eines – auch Samstag und Sonntag (Specials: ein Video,
      kein Bibeltext). Beim Öffnen der App steht der Kalender da, bis das Türchen von heute geöffnet ist; das von heute leuchtet.
      Tippen öffnet die Tür: dahinter liegt das Standbild des ersten Videos, es wird gross und das Video läuft sofort los.
      Verlässt man das Video (oder ist es zu Ende), steht man direkt auf der Startseite – dort sind Bibeltext, das erste Video
      und der MEETmoment. Es gibt keine Zwischenseite. Ein Türchen geht erst auf, wenn sein Video da ist: vorher ruckelt
      die Tür nur. Offene Türchen stehen einen Spalt auf und zeigen das Standbild. Frühere Türchen lassen sich jederzeit
      (wieder) öffnen – ihr Video läuft, danach ist man zurück im Kalender; spätere bleiben zu. Welche offen sind, merkt sich
      nur das Gerät.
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
    zoom: $("doorZoom"), video: $("playerVideo")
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

  // Die Türchen hängen durcheinander wie an einem echten Kalender – immer in derselben Reihenfolge
  var ORDER = [7, 18, 3, 22, 12, 1, 15, 9, 20, 5, 24, 11, 2, 16, 8, 19, 13, 4, 21, 10, 6, 23, 14, 17].filter(function (n) { return n <= COUNT; });
  for (var n0 = 1; n0 <= COUNT; n0++) if (ORDER.indexOf(n0) < 0) ORDER.push(n0);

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
  // ---- Türchen zeichnen ----
  var doorEls = {};
  function buildDoors() {
    el.doors.textContent = "";
    ORDER.forEach(function (n, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "door"; b.style.setProperty("--i", i);
      var inn = document.createElement("span"); inn.className = "door-in";
      var leaf = document.createElement("span"); leaf.className = "door-leaf";
      var num = document.createElement("span"); num.className = "door-num"; num.textContent = n;
      leaf.appendChild(num);
      if (n === todayN) { var tag = document.createElement("span"); tag.className = "door-tag"; tag.textContent = "Heute"; leaf.appendChild(tag); }
      b.appendChild(inn); b.appendChild(leaf);
      b.addEventListener("click", function () { openDoor(n); });
      doorEls[n] = b;
      el.doors.appendChild(b);
    });
    paintDoors();
  }
  function paintDoors() {
    ORDER.forEach(function (n) {
      var b = doorEls[n], d = doorDate(n), locked = n > todayN, v = locked ? null : videoOf(n), open = !!opened[n] && !!v;
      b.classList.toggle("is-locked", locked);
      b.classList.toggle("is-today", n === todayN);
      b.classList.toggle("is-open", open);
      // hinter der Tür: das Standbild des Videos (einmal je Video einsetzen)
      var inn = b.firstChild, has = inn.getAttribute("data-v") || "";
      if ((v ? v.url : "") !== has) {
        inn.textContent = ""; inn.setAttribute("data-v", v ? v.url : "");
        if (v) A.stillInto(inn, "door-still", v, false);
      }
      b.classList.toggle("has-video", !!v);
      b.classList.toggle("is-waiting", !locked && !v); // dran, aber das Video fehlt noch: die Tür bleibt zu
      b.setAttribute("aria-disabled", locked ? "true" : "false");
      b.setAttribute("aria-label", "Türchen " + n + ", " + dateLabel(d) + (locked ? " – noch geschlossen" : !v ? " – das Video ist noch nicht da" : open ? " – schon geöffnet, Video ansehen" : n === todayN ? " – heute, jetzt öffnen" : " – öffnen"));
    });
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
    if (!hasToday) return "Die Weihnachtsgeschichte in 24 Türchen. Du kannst jedes noch einmal öffnen.";
    if (opened[todayN]) return "Türchen " + todayN + " ist offen. " + (todayN < COUNT ? "Morgen wartet das nächste." : "Frohe Weihnachten!");
    if (!videoOf(todayN)) return "Die Weihnachtsgeschichte in 24 Türchen. Das Türchen von heute öffnet sich, sobald das Video da ist.";
    return "Die Weihnachtsgeschichte in 24 Türchen. Tippe auf das Türchen von heute.";
  }
  var hintTimer = null;
  function setHint(t, brief) {
    clearTimeout(hintTimer);
    el.hint.textContent = t;
    if (brief) hintTimer = setTimeout(function () { el.hint.textContent = defaultHint(); }, 3200);
  }

  // ---- Tür öffnen: das Türblatt schwingt auf, das Standbild dahinter wird gross – und das Video läuft sofort.
  //      Ohne Video bleibt die Tür zu: sie ruckelt, und die Zeile oben sagt, warum. ----
  var busy = false, playing = 0;
  function rattle(b, text) {
    b.classList.remove("is-nope"); void b.offsetWidth; b.classList.add("is-nope");
    setHint(text, true);
  }
  function openDoor(n) {
    if (busy || A.playerOpen()) return;
    var b = doorEls[n], d = doorDate(n);
    if (n > todayN) { rattle(b, "Türchen " + n + " öffnet sich am " + d.getDate() + ". " + MONTHS[d.getMonth()] + "."); return; }
    var v = videoOf(n);
    if (!v) {
      if (n === todayN) { rattle(b, isWeekend(d) ? "Noch zu. Das Türchen öffnet sich, sobald das Special da ist." : "Noch zu. Das Türchen öffnet sich, sobald das Video da ist – ab 05:45 Uhr."); fetchVideos(); }
      else rattle(b, "Für Türchen " + n + " ist gerade kein Video da.");
      return;
    }
    A.primePlayer(v); // noch im Tipp: gibt dem Player den Ton frei und lädt das Video vor
    var arrive = function () { markOpen(n); paintDoors(); playing = n; A.openPlayer(v); };
    if (reduce || !el.zoom) { arrive(); return; }
    busy = true;
    // das Standbild hinter der Tür fliegt auf Bildschirmgrösse
    var r = b.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    var fx = r.left + r.width / 2, fy = r.top + r.height / 2, layer = el.zoom;
    layer.className = "door-zoom"; layer.textContent = "";
    var still = b.querySelector(".door-still");
    if (still && still.tagName === "IMG") { var im = document.createElement("img"); im.src = still.currentSrc || still.src; im.alt = ""; layer.appendChild(im); }
    layer.style.left = r.left + "px"; layer.style.top = r.top + "px"; layer.style.width = r.width + "px"; layer.style.height = r.height + "px";
    var sc = Math.max(vw / r.width, vh / r.height) * 1.04;
    layer.style.setProperty("--zt", "translate(" + (vw / 2 - fx).toFixed(1) + "px," + (vh / 2 - fy).toFixed(1) + "px) scale(" + sc.toFixed(3) + ")");
    b.classList.add("is-opening");
    setTimeout(function () { layer.classList.add("is-on"); }, 480);
    setTimeout(function () {
      arrive();
      b.classList.remove("is-opening");
      layer.classList.remove("is-on"); layer.classList.add("is-out");
    }, 1080);
    setTimeout(function () { layer.className = "door-zoom"; layer.textContent = ""; busy = false; }, 1700);
  }

  // Ist das Video aus dem Türchen zu Ende, schliesst der Player von selbst
  if (el.video) el.video.addEventListener("ended", function () { if (playing && A.playerOpen()) A.closePlayer(false); });
  // Nach dem Video von heute steht man direkt auf der Startseite (Bibeltext, erstes Video, MEETmoment);
  // nach dem Video eines früheren Türchens wieder im Kalender.
  window.addEventListener("meet:player-close", function () {
    var n = playing; playing = 0;
    if (n && n === todayN) setTimeout(goHomeFromCalendar, 0);
  });
  // Das Video kommt, während man im Kalender ist: sein Standbild gehört hinter die Tür
  window.addEventListener("meet:daily", function () { syncToday(); paintDoors(); });

  // ---- Kalender zeigen / verlassen ----
  function syncScreen() { root.classList.toggle("advent-on", A.screen() === "advent"); }
  window.addEventListener("meet:screen", syncScreen);
  function goCalendar(quiet) {
    paintDoors();
    A.show("advent", "fwd", quiet);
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
