/*
 * app.js – Oberfläche: Rendern, Eingaben, Speichern, Service Worker.
 */
(function () {
  'use strict';

  var Poker = window.VPPoker;
  var Game = window.VPGame;
  var STORAGE_KEY = 'videopoker.state';

  var THEME_COLORS = { synthwave: '#140a2e', seasons: '#1a1c2c' };
  var SEASON_NAMES = { weihnachten: 'WEIHNACHTEN', winter: 'WINTER', ostern: 'OSTERN', fruehling: 'FRÜHLING', sommer: 'SOMMER', herbst: 'HERBST', halloween: 'HALLOWEEN' };

  // Texte je Design. Fachbegriffe bleiben Englisch.
  var TEXT = {
    synthwave: {
      title: 'POKER',
      idle: function () { return 'Bet wählen, dann Deal'; },
      dealt: 'Karten antippen für Hold, dann Draw',
      win: function (name, w) { return name + '! +' + w + ' Credits'; },
      lose: 'Kein Gewinn. Nächste Runde?',
      broke: 'Keine Credits mehr.',
      brokeHead: 'Game Over'
    },
    seasons: {
      title: 'POKER',
      idle: function () { return 'BET WÄHLEN, DANN DEAL'; },
      dealt: 'KARTEN ANTIPPEN = HOLD, DANN DRAW',
      win: function (name, w) { return name + '! +' + w + ' CREDITS'; },
      lose: 'KEIN GEWINN. NOCHMAL?',
      broke: 'KEINE CREDITS MEHR.',
      brokeHead: 'GAME OVER'
    }
  };

  var SUIT_SYMBOLS = {
    // ︎ erzwingt Textdarstellung (sonst zeigt Android teils Emoji)
    standard: { S: '♠︎', H: '♥︎', D: '♦︎', C: '♣︎' }
  };

  // ---------- Speichern ----------
  function load() {
    var data = null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) {
      data = null;
    }
    return Game.restore(data);
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Speicher voll oder gesperrt – Spiel läuft trotzdem weiter
    }
  }

  var state = load();

  // ---------- DOM ----------
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    title: $('title'), highscore: $('highscore'), credits: $('credits'), bet: $('bet'), win: $('win'),
    message: $('message'), cards: $('cards'), paytable: $('paytable').tBodies[0],
    betOne: $('btn-betone'), maxBet: $('btn-maxbet'), deal: $('btn-deal'),
    fulltable: $('fulltable'), explain: $('explain'), version: $('version'),
    ovPaytable: $('ov-paytable'), ovMenu: $('ov-menu'), ovConfirm: $('ov-confirm'), ovBroke: $('ov-broke'),
    brokeHead: $('broke-head'), brokeText: $('broke-text'), brokeHi: $('broke-hi'),
    themeMeta: document.querySelector('meta[name="theme-color"]')
  };

  // Paytable auf dem Spielbildschirm aufbauen
  var payRows = Poker.HANDS.map(function (h) {
    var tr = document.createElement('tr');
    tr.dataset.key = h.key;
    var name = document.createElement('td');
    name.textContent = h.name;
    tr.appendChild(name);
    h.pays.forEach(function (p) {
      var td = document.createElement('td');
      td.textContent = p;
      tr.appendChild(td);
    });
    el.paytable.appendChild(tr);
    return tr;
  });

  // Karten-Plätze aufbauen
  var slots = [];
  for (var i = 0; i < 5; i++) {
    var slot = document.createElement('div');
    slot.className = 'slot';
    var tag = document.createElement('div');
    tag.className = 'hold-tag';
    tag.textContent = 'HOLD';
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.dataset.i = String(i);
    card.innerHTML = '<span class="rank"></span><span class="suit-s"></span><span class="pip"></span>';
    slot.appendChild(tag);
    slot.appendChild(card);
    el.cards.appendChild(slot);
    slots.push({ slot: slot, card: card,
      rank: card.querySelector('.rank'), suitS: card.querySelector('.suit-s'), pip: card.querySelector('.pip') });
  }

  // Vollständige Paytable + Erklärungen im Overlay aufbauen
  (function buildFullTable() {
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    var th0 = document.createElement('th');
    th0.textContent = 'Bet';
    hr.appendChild(th0);
    for (var b = 1; b <= 5; b++) {
      var th = document.createElement('th');
      th.textContent = String(b);
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    el.fulltable.appendChild(thead);
    var tbody = document.createElement('tbody');
    Poker.HANDS.forEach(function (h) {
      var tr = document.createElement('tr');
      tr.dataset.key = h.key;
      var td = document.createElement('td');
      td.textContent = h.name;
      tr.appendChild(td);
      h.pays.forEach(function (p) {
        var c = document.createElement('td');
        c.textContent = p;
        tr.appendChild(c);
      });
      tbody.appendChild(tr);
    });
    el.fulltable.appendChild(tbody);
  })();

  // Beispielhände für die Paytable-Übersicht. hit = Karten, die die Kombination bilden
  var EXAMPLES = {
    ROYAL_FLUSH: { cards: '10H BH DH KH AH', hit: [0, 1, 2, 3, 4] },
    STRAIGHT_FLUSH: { cards: '5S 6S 7S 8S 9S', hit: [0, 1, 2, 3, 4] },
    FOUR_OF_A_KIND: { cards: '9S 9H 9D 9C KS', hit: [0, 1, 2, 3] },
    FULL_HOUSE: { cards: 'DS DH DD 4C 4S', hit: [0, 1, 2, 3, 4] },
    FLUSH: { cards: '2D 6D 9D BD KD', hit: [0, 1, 2, 3, 4] },
    STRAIGHT: { cards: '7S 8H 9D 10C BS', hit: [0, 1, 2, 3, 4], note: 'Das Ass zählt hoch oder niedrig: A-2-3-4-5 gilt, D-K-A-2-3 nicht.' },
    THREE_OF_A_KIND: { cards: '7S 7H 7D KC 2S', hit: [0, 1, 2] },
    TWO_PAIR: { cards: '4S 4H BD BC 9S', hit: [0, 1, 2, 3] },
    JACKS_OR_BETTER: { cards: 'BS BH 3D 7C 9S', hit: [0, 1], note: 'Ein Paar Zehnen oder kleiner gewinnt nicht.' }
  };

  // Wird bei jedem Öffnen neu gebaut (Kartensymbole hängen vom Design ab)
  function renderExplain() {
    el.explain.innerHTML = Poker.HANDS.map(function (h) {
      var ex = EXAMPLES[h.key];
      return '<li data-key="' + h.key + '">' +
        '<div class="ex-head"><b>' + h.name + '</b><span class="ex-pay">' + Poker.payout(h.key, state.bet) + '</span></div>' +
        '<div class="ex-desc">' + h.desc + (ex.note ? '. ' + ex.note : '') + '</div>' +
        miniCards(ex.cards, [], [], ex.hit) +
        '</li>';
    }).join('');
  }

  // ---------- Rendern ----------
  function render() {
    var theme = state.theme;
    var t = TEXT[theme];
    var root = document.documentElement;
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
    if (el.themeMeta) el.themeMeta.setAttribute('content', THEME_COLORS[theme]);

    // 8-bit Seasons: Hintergrund nach lokalem Datum des Geräts
    var season = theme === 'seasons' ? Game.seasonFor(new Date()) : '';
    if ((root.dataset.season || '') !== season) {
      if (season) root.dataset.season = season; else delete root.dataset.season;
    }

    el.title.textContent = season ? t.title + ' · ' + SEASON_NAMES[season] : t.title;
    el.highscore.textContent = state.highscore;
    el.credits.textContent = state.credits;
    el.bet.textContent = state.bet;
    var win = state.result ? state.result.win : 0;
    el.win.textContent = win;
    el.win.parentNode.classList.toggle('has-win', win > 0);

    // Paytable: aktuelle Spalte + Gewinnzeile
    var winKey = state.result && state.result.win > 0 ? state.result.key : null;
    [payRows, Array.prototype.slice.call(el.fulltable.tBodies[0].rows)].forEach(function (rows) {
      rows.forEach(function (tr) {
        tr.classList.toggle('win', tr.dataset.key === winKey);
        for (var c = 1; c <= 5; c++) tr.cells[c].classList.toggle('cur', c === state.bet);
      });
    });
    var head = el.fulltable.tHead.rows[0];
    for (var c = 1; c <= 5; c++) head.cells[c].classList.toggle('cur', c === state.bet);

    // Karten
    var symbols = SUIT_SYMBOLS.standard;
    var dealt = state.phase === 'dealt';
    slots.forEach(function (s, idx) {
      var c = state.hand[idx];
      var held = dealt && state.holds[idx];
      s.slot.classList.toggle('held', held);
      s.card.classList.toggle('back', !c);
      s.card.classList.toggle('red', !!c && (c.s === 'H' || c.s === 'D'));
      s.card.disabled = !dealt;
      s.card.setAttribute('aria-pressed', held ? 'true' : 'false');
      if (c) {
        var r = Poker.rankLabel(c.r);
        s.rank.textContent = r;
        s.suitS.textContent = symbols[c.s];
        s.pip.textContent = symbols[c.s];
        s.card.setAttribute('aria-label', r + ' ' + { S: 'Pik', H: 'Herz', D: 'Karo', C: 'Kreuz' }[c.s] + (held ? ', gehalten' : ''));
      } else {
        s.rank.textContent = '';
        s.suitS.textContent = '';
        s.pip.textContent = '';
        s.card.setAttribute('aria-label', 'verdeckte Karte');
      }
    });

    // Buttons
    el.betOne.disabled = !Game.canChangeBet(state);
    el.maxBet.disabled = !Game.canDeal(state);
    el.deal.textContent = dealt ? 'Draw' : 'Deal';
    el.deal.disabled = !(dealt || Game.canDeal(state));

    // Meldung
    var msg;
    var cls = '';
    if (Game.isBroke(state)) { msg = t.broke; cls = 'lose'; }
    else if (state.phase === 'dealt') msg = t.dealt;
    else if (state.phase === 'result' && state.result) {
      if (state.result.win > 0) { msg = t.win(Poker.handName(state.result.key), state.result.win); cls = 'win'; }
      else { msg = t.lose; cls = 'lose'; }
    } else msg = t.idle(state.bet);
    el.message.textContent = msg;
    el.message.className = 'message ' + cls;

    // Themen-Auswahl im Menü
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-set]'), function (b) {
      b.classList.toggle('active', b.dataset.themeSet === theme);
      b.setAttribute('aria-pressed', b.dataset.themeSet === theme ? 'true' : 'false');
    });

    // Game Over
    var broke = Game.isBroke(state);
    el.brokeHead.textContent = t.brokeHead;
    el.brokeText.textContent = t.broke;
    el.brokeHi.textContent = state.highscore;
    if (broke && el.ovBroke.hidden) el.ovBroke.hidden = false;
    if (!broke && !el.ovBroke.hidden) el.ovBroke.hidden = true;
  }

  function update(next) {
    if (next === state) return;
    state = next;
    save();
    render();
  }

  // ---------- Eingaben ----------
  el.cards.addEventListener('click', function (e) {
    var card = e.target.closest('.card');
    if (!card || card.disabled) return;
    update(Game.toggleHold(state, Number(card.dataset.i)));
  });

  el.betOne.addEventListener('click', function () { update(Game.betOne(state)); });
  el.maxBet.addEventListener('click', function () { update(Game.maxBet(state)); });
  el.deal.addEventListener('click', function () {
    update(state.phase === 'dealt' ? Game.draw(state) : Game.deal(state));
  });

  function openOverlay(ov) {
    ov.hidden = false;
    var panel = ov.querySelector('.panel');
    if (panel) panel.scrollTop = 0;
    var f = ov.querySelector('[data-close], .btn');
    if (f) f.focus({ preventScroll: true });
  }
  function closeOverlay(ov) { ov.hidden = true; }

  $('btn-paytable').addEventListener('click', function () { renderExplain(); openOverlay(el.ovPaytable); });
  $('btn-menu').addEventListener('click', function () { showVersion(); openOverlay(el.ovMenu); });
  $('btn-newgame-menu').addEventListener('click', function () {
    closeOverlay(el.ovMenu);
    openOverlay(el.ovConfirm);
  });
  $('btn-confirm-yes').addEventListener('click', function () {
    closeOverlay(el.ovConfirm);
    update(Game.restart(state));
  });
  $('btn-newgame-broke').addEventListener('click', function () {
    update(Game.restart(state));
  });

  $('themes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-set]');
    if (b) update(Game.setTheme(state, b.dataset.themeSet));
  });

  Array.prototype.forEach.call(document.querySelectorAll('.overlay'), function (ov) {
    ov.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]') || (e.target === ov && ov !== el.ovBroke)) closeOverlay(ov);
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      [el.ovPaytable, el.ovMenu, el.ovConfirm].forEach(closeOverlay);
      if (!$('ov-tutorial').hidden) { markTutorialSeen(); closeOverlay($('ov-tutorial')); }
    }
  });

  // Doppeltipp-Zoom zusätzlich unterbinden (iOS/ältere Browser)
  var lastTouch = 0;
  document.addEventListener('touchend', function (e) {
    var now = Date.now();
    if (now - lastTouch < 350 && !e.target.closest('button')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });

  // App kommt zurück in den Vordergrund (evtl. an einem neuen Tag): Jahreszeit neu prüfen
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) render();
  });

  // Andere Tabs/Fenster: Stand übernehmen
  window.addEventListener('storage', function (e) {
    if (e.key === STORAGE_KEY) { state = load(); render(); }
  });

  // ---------- Anleitung ----------
  var TUTORIAL_KEY = 'videopoker.tutorialSeen';

  function tutorialSeen() {
    try { return window.localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; }
  }
  function markTutorialSeen() {
    try { window.localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* egal */ }
  }

  // Mini-Karten für die Anleitung. spec: "BS BH 4D", held/new: Indizes
  function miniCards(spec, held, fresh, hit) {
    var symbols = SUIT_SYMBOLS.standard;
    return '<div class="mini-cards">' + spec.split(' ').map(function (t, i) {
      var s = t.slice(-1);
      var cls = 'mini' + ((s === 'H' || s === 'D') ? ' red' : '') +
        ((held || []).indexOf(i) >= 0 ? ' held' : '') + ((fresh || []).indexOf(i) >= 0 ? ' new' : '') +
        (hit ? ((hit.indexOf(i) >= 0) ? ' hit' : ' kicker') : '');
      return '<span class="' + cls + '">' + t.slice(0, -1) + '<span>' + symbols[s] + '</span></span>';
    }).join('') + '</div>';
  }
  function key(label) { return '<span class="key">' + label + '</span>'; }

  var TUTORIAL = [
    { title: 'Willkommen', body: function () {
      return '<p>Videopoker ist Poker allein gegen den Automaten. Du bekommst <em>5 Karten</em>, darfst <em>einmal tauschen</em>, und je besser deine Hand, desto mehr Credits zahlt die Paytable.</p>' +
        '<p>Du startest mit <em>100 Credits</em>. Ziel: möglichst viele sammeln und den Highscore knacken.</p>' +
        '<p>Eine Runde hat vier Schritte: Einsatz, Deal, Hold, Draw.</p>';
    } },
    { title: '1. Einsatz wählen', body: function () {
      return '<p>' + key('Bet One') + ' erhöht den Einsatz: 1, 2, 3, 4, 5 Credits, dann wieder 1. Der aktuelle Bet ist in der Paytable als Spalte markiert.</p>' +
        '<p>' + key('Max Bet') + ' setzt sofort 5 Credits und teilt aus.</p>' +
        '<p>Gewinne wachsen mit dem Einsatz. Ausnahme: Der <em>Royal Flush</em> zahlt bei 5 Credits <em>4000</em> statt 1250.</p>';
    } },
    { title: '2. Deal', body: function () {
      return '<p>Tippe ' + key('Deal') + '. Der Einsatz wird abgezogen, du bekommst 5 Karten:</p>' +
        miniCards('BS BH 4D 9C 2S') +
        '<p>Hier liegt schon ein <em>Paar Buben</em>. Das allein ist bereits ein Gewinn.</p>';
    } },
    { title: '3. Hold', body: function () {
      return '<p>Tippe die Karten an, die du <em>behalten</em> willst. Darüber erscheint <em>HOLD</em>. Nochmal tippen löst das Hold wieder.</p>' +
        miniCards('BS BH 4D 9C 2S', [0, 1]) +
        '<p>Hier: die beiden Buben halten, den Rest abgeben.</p>';
    } },
    { title: '4. Draw', body: function () {
      return '<p>Tippe ' + key('Draw') + '. Alle Karten <em>ohne HOLD</em> werden durch neue ersetzt. Getauscht wird nur einmal.</p>' +
        miniCards('BS BH BD 7C KH', [], [2, 3, 4]) +
        '<p>Glück gehabt: ein dritter Bube. Das ist <em>Three of a Kind</em>.</p>';
    } },
    { title: '5. Gewinn', body: function () {
      return '<p>Danach wird ausgewertet. Die Gewinnzeile leuchtet in der Paytable auf, der Gewinn landet bei deinen Credits.</p>' +
        '<div class="mini-pay"><span>Three of a Kind, Bet 1</span><span>+3</span></div>' +
        '<p>Kleinste Gewinnhand ist <em>ein Paar Buben oder höher</em> (daher „Jacks or Better“). Ein Paar Zehnen oder kleiner zahlt nichts.</p>' +
        '<p>Alle Kombinationen mit Beispielen zeigt der Button ' + key('Paytable') + '.</p>';
    } },
    { title: 'Tipps', body: function () {
      return '<ul>' +
        '<li>Hast du nach dem Deal schon einen Gewinn, halte ihn fast immer.</li>' +
        '<li>Ein Paar halten, auch ein kleines: Daraus können Two Pair, Three of a Kind oder Full House werden.</li>' +
        '<li>Vier Karten einer Farbe halten, sie können zum Flush werden.</li>' +
        '<li>Ohne alles: hohe Karten halten (B, D, K, A).</li>' +
        '<li>Kartenwerte: B = Bube, D = Dame, K = König, A = Ass.</li>' +
        '<li>Dein Spiel wird automatisch gespeichert. Diese Anleitung findest du jederzeit im Menü unter „Anleitung“.</li>' +
        '</ul>';
    } }
  ];

  var tutStep = 0;
  var tut = {
    ov: $('ov-tutorial'), head: $('tut-head'), body: $('tut-body'), count: $('tut-count'),
    dots: $('tut-dots'), prev: $('tut-prev'), next: $('tut-next')
  };
  TUTORIAL.forEach(function () { tut.dots.appendChild(document.createElement('span')); });

  function renderTutorial() {
    var step = TUTORIAL[tutStep];
    tut.head.textContent = step.title;
    tut.body.innerHTML = step.body();
    tut.count.textContent = (tutStep + 1) + '/' + TUTORIAL.length;
    Array.prototype.forEach.call(tut.dots.children, function (d, i) { d.classList.toggle('on', i === tutStep); });
    tut.prev.disabled = tutStep === 0;
    tut.next.textContent = tutStep === TUTORIAL.length - 1 ? 'Los geht’s' : 'Weiter';
    tut.ov.querySelector('.panel').scrollTop = 0;
  }
  function openTutorial() {
    tutStep = 0;
    renderTutorial();
    openOverlay(tut.ov);
    tut.next.focus({ preventScroll: true });
  }
  function closeTutorial() {
    markTutorialSeen();
    closeOverlay(tut.ov);
  }

  tut.prev.addEventListener('click', function () { if (tutStep > 0) { tutStep--; renderTutorial(); } });
  tut.next.addEventListener('click', function () {
    if (tutStep < TUTORIAL.length - 1) { tutStep++; renderTutorial(); } else closeTutorial();
  });
  $('tut-skip').addEventListener('click', closeTutorial);
  tut.ov.addEventListener('click', function (e) { if (e.target === tut.ov) closeTutorial(); });
  $('btn-tutorial').addEventListener('click', function () { closeOverlay(el.ovMenu); openTutorial(); });

  // ---------- Service Worker ----------
  function showVersion() {
    if (!('caches' in window)) { el.version.textContent = ''; return; }
    caches.keys().then(function (keys) {
      // Cache-Namen 'videopoker-<Version>' (interner Name bleibt, damit alte Caches gefunden und gelöscht werden).
      // Versionen numerisch vergleichen, damit z. B. 2.10 nach 2.9 kommt.
      var versions = keys.filter(function (n) { return n.indexOf('videopoker-') === 0; })
        .map(function (n) { return n.slice('videopoker-'.length); })
        .sort(function (a, b) {
          var x = a.replace(/^v/, '').split('.'), y = b.replace(/^v/, '').split('.');
          return (Number(x[0]) - Number(y[0])) || ((Number(x[1]) || 0) - (Number(y[1]) || 0));
        });
      var v = versions.pop();
      el.version.textContent = v ? 'Version: ' + v + ' · offline bereit' : 'Noch nicht offline gespeichert';
    }).catch(function () { el.version.textContent = ''; });
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    var hadController = !!navigator.serviceWorker.controller;
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // Neue Version aktiv → einmal neu laden (Spielstand ist gespeichert)
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* offline-Funktion nicht verfügbar */ });
    });
  }

  render();

  // Beim allerersten Start die Anleitung zeigen
  if (!tutorialSeen() && !Game.isBroke(state)) openTutorial();
})();
