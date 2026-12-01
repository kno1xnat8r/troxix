/*
 * app.js – Oberfläche: Rendern, Eingaben, Speichern, Service Worker.
 */
(function () {
  'use strict';

  var Poker = window.VPPoker;
  var Game = window.VPGame;
  var Holdem = window.VPHoldem;
  var STORAGE_KEY = 'videopoker.state';
  var HOLDEM_KEY = 'videopoker.holdem';   // eigener Spielstand für Casino Hold'em
  var MODE_KEY = 'videopoker.mode';       // 'videopoker' | 'holdem'
  var HOLDEM_SEEN_KEY = 'videopoker.holdemSeen';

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

  function loadHoldem() {
    var data = null;
    try {
      var raw = window.localStorage.getItem(HOLDEM_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { data = null; }
    return Holdem.restore(data);
  }
  function saveHoldem() {
    try { window.localStorage.setItem(HOLDEM_KEY, JSON.stringify(hstate)); } catch (e) { /* egal */ }
  }
  function loadMode() {
    try { return window.localStorage.getItem(MODE_KEY) === 'holdem' ? 'holdem' : 'videopoker'; } catch (e) { return 'videopoker'; }
  }
  var hstate = loadHoldem();
  var mode = loadMode();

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
    var holdem = mode === 'holdem';
    $('app').hidden = holdem;
    $('app-holdem').hidden = !holdem;
    renderHoldem(season);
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

    // Spielart-Auswahl im Menü
    Array.prototype.forEach.call(document.querySelectorAll('[data-mode-set]'), function (b) {
      b.classList.toggle('active', b.dataset.modeSet === mode);
      b.setAttribute('aria-pressed', b.dataset.modeSet === mode ? 'true' : 'false');
    });

    // Game Over (für die gerade gewählte Spielart)
    var broke = holdem ? Holdem.isBroke(hstate) : Game.isBroke(state);
    el.brokeHead.textContent = t.brokeHead;
    el.brokeText.textContent = holdem ? 'Weniger als 3 Credits: Ante und Call gehen sich nicht mehr aus.' : t.broke;
    el.brokeHi.textContent = holdem ? hstate.highscore : state.highscore;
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
  function restartCurrent() {
    if (mode === 'holdem') updateHoldem(Holdem.restart(hstate));
    else update(Game.restart(state));
  }
  $('btn-confirm-yes').addEventListener('click', function () {
    closeOverlay(el.ovConfirm);
    restartCurrent();
  });
  $('btn-newgame-broke').addEventListener('click', restartCurrent);

  $('modes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mode-set]');
    if (!b || b.dataset.modeSet === mode) return;
    mode = b.dataset.modeSet;
    try { window.localStorage.setItem(MODE_KEY, mode); } catch (err) { /* egal */ }
    closeOverlay(el.ovMenu);
    render();
    if (mode === 'holdem' && !holdemSeen() && !Holdem.isBroke(hstate)) openHoldemTutorial();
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
      [el.ovPaytable, el.ovMenu, el.ovConfirm, $('ov-hrules')].forEach(closeOverlay);
      if (!$('ov-tutorial').hidden) closeTutorial();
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
    if (e.key === HOLDEM_KEY) { hstate = loadHoldem(); render(); }
    if (e.key === MODE_KEY) { mode = loadMode(); render(); }
  });

  // ---------- Anleitung ----------
  var TUTORIAL_KEY = 'videopoker.tutorialSeen';

  function tutorialSeen() {
    try { return window.localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; }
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

  // Mini-Karten für die Hold'em-Anleitung. 'XX' = verdeckt, hit = Indizes der Karten der besten Hand
  function hMini(spec, hit) {
    return '<div class="mini-cards h-mini">' + spec.split(' ').map(function (t, i) {
      if (t === 'XX') return '<span class="mini back"></span>';
      var su = t.slice(-1);
      var cls = 'mini' + ((su === 'H' || su === 'D') ? ' red' : '') +
        (hit ? (hit.indexOf(i) >= 0 ? ' hit' : ' kicker') : '');
      return '<span class="' + cls + '">' + t.slice(0, -1) + '<span>' + SUIT_SYMBOLS.standard[su] + '</span></span>';
    }).join('') + '</div>';
  }
  function hTable(dealer, player, board, hitP, hitB) {
    return '<div class="tut-table">' +
      '<div class="tut-seat"><span class="tut-lbl">Dealer</span>' + hMini(dealer) + '</div>' +
      '<div class="tut-seat"><span class="tut-lbl">Du</span>' + hMini(player, hitP) + '</div></div>' +
      '<div class="tut-seat"><span class="tut-lbl">Gemeinschaftskarten</span>' + hMini(board, hitB) + '</div>';
  }

  var HOLDEM_TUTORIAL = [
    { title: "Casino Hold'em", body: function () {
      return '<p>Hier spielst du <em>gegen den Dealer</em>. Ihr bekommt beide 2 eigene Karten, dazu kommen 5 <em>Gemeinschaftskarten</em> in die Mitte, die für euch beide zählen.</p>' +
        '<p>Jeder bildet aus seinen 2 Karten und den 5 in der Mitte die <em>beste Pokerhand aus 5 Karten</em>. Die bessere Hand gewinnt.</p>' +
        '<p>Hold\'em hat eigene <em>100 Credits</em> und einen eigenen Highscore. Eine Runde: Ante, Deal, Call oder Fold, Aufdecken.</p>';
    } },
    { title: 'Die Hände', body: function () {
      return '<p>Von der besten zur schwächsten:</p><ul>' +
        '<li>Royal Flush, Straight Flush, Four of a Kind</li>' +
        '<li>Full House, Flush, Straight</li>' +
        '<li>Three of a Kind, Two Pair</li>' +
        '<li><em>Pair</em>: hier zählt jedes Paar, auch Zweien</li>' +
        '<li><em>High Card</em>: nichts davon, die höchste Karte zählt</li>' +
        '</ul><p>Haben beide dieselbe Hand, entscheiden die übrigen Karten (Beikarten). Sind auch die gleich, ist es Gleichstand.</p>';
    } },
    { title: '1. Ante und Deal', body: function () {
      return '<p>Mit ' + key('Bet One') + ' wählst du den <em>Ante</em> (1 bis 5 Credits), dann ' + key('Deal') + '. Hier: Ante 2.</p>' +
        hTable('XX XX', 'AH KH', '10H 7H 2C XX XX') +
        '<p>Du siehst deine 2 Karten und die ersten 3 Gemeinschaftskarten (<em>Flop</em>). Die Dealer-Karten bleiben verdeckt.</p>';
    } },
    { title: '2. Call oder Fold', body: function () {
      return '<p>Jetzt entscheidest du:</p><ul>' +
        '<li>' + key('Call') + ': du spielst weiter und setzt <em>2 × Ante</em> dazu (hier 4).</li>' +
        '<li>' + key('Fold') + ': du gibst auf, der Ante (2) ist verloren.</li></ul>' +
        hMini('AH KH 10H 7H 2C') +
        '<p>Hier: Ass und König plus <em>4 Herz</em>. Noch ein Herz, und du hast einen Flush. Klarer <em>Call</em>.</p>' +
        '<p>Deshalb brauchst du für jede Runde 3 × Ante Credits.</p>';
    } },
    { title: '3. Aufdecken', body: function () {
      return '<p>Nach dem Call kommen die letzten 2 Gemeinschaftskarten, dann deckt der Dealer auf.</p>' +
        hTable('DS DD', 'AH KH', '10H 7H 2C 5H 9S', [0, 1], [0, 1, 3]) +
        '<p>Du: <em>Flush</em> aus 5 Herz (umrandet). Dealer: <em>ein Paar Damen</em>. Du gewinnst.</p>';
    } },
    { title: '4. Auszahlung', body: function () {
      return '<p>Der Dealer spielt nur mit, wenn er mindestens <em>ein Paar Vieren</em> hat (er „qualifiziert sich“). Mit Paar Damen hat er das.</p>' +
        '<div class="mini-pay"><span>Einsatz: Ante 2 + Call 4</span><span>6</span></div>' +
        '<div class="mini-pay"><span>Ante: Flush zahlt 2:1</span><span>2 + 4</span></div>' +
        '<div class="mini-pay"><span>Call zahlt 1:1</span><span>4 + 4</span></div>' +
        '<div class="mini-pay"><span>Zurück 14, Gewinn</span><span>+8</span></div>' +
        '<ul><li>Dealer <em>nicht qualifiziert</em>: Ante laut Tabelle, Call kommt zurück, egal was du hast.</li>' +
        '<li><em>Gleichstand</em>: alles zurück. <em>Dealer besser</em>: alles verloren.</li></ul>';
    } },
    { title: 'Tipps', body: function () {
      return '<ul>' +
        '<li><em>Öfter callen als folden.</em> Gute Spieler folden nur etwa jede 5. Hand.</li>' +
        '<li>Der Dealer qualifiziert sich etwa in jeder 4. Runde nicht. Dann zahlt dein Ante sogar ohne jede Hand.</li>' +
        '<li>Call mit einem Paar oder besser (auch wenn das Paar mit der Mitte entsteht).</li>' +
        '<li>Call mit 4 Karten einer Farbe oder 4 in Folge.</li>' +
        '<li>Call meist mit Ass oder König in der Hand.</li>' +
        '<li>Fold, wenn du nichts hast: kein Paar, keine Chance auf Flush oder Straight, nur kleine Karten.</li>' +
        '<li>Faustregeln, keine optimale Strategie. Kurzfassung der Regeln: Button ' + key('Regeln') + '.</li>' +
        '</ul>';
    } }
  ];

  var tutSteps = TUTORIAL;
  var tutKey = TUTORIAL_KEY;
  var tutStep = 0;
  var tut = {
    ov: $('ov-tutorial'), head: $('tut-head'), body: $('tut-body'), count: $('tut-count'),
    dots: $('tut-dots'), prev: $('tut-prev'), next: $('tut-next')
  };


  function renderTutorial() {
    var step = tutSteps[tutStep];
    tut.head.textContent = step.title;
    tut.body.innerHTML = step.body();
    tut.count.textContent = (tutStep + 1) + '/' + tutSteps.length;
    Array.prototype.forEach.call(tut.dots.children, function (d, i) { d.classList.toggle('on', i === tutStep); });
    tut.prev.disabled = tutStep === 0;
    tut.next.textContent = tutStep === tutSteps.length - 1 ? 'Los geht’s' : 'Weiter';
    tut.ov.querySelector('.panel').scrollTop = 0;
  }
  // steps: TUTORIAL (Videopoker) oder HOLDEM_TUTORIAL; seenKey: wo „gesehen“ gemerkt wird
  function openTutorial(steps, seenKey) {
    tutSteps = steps || TUTORIAL;
    tutKey = seenKey || TUTORIAL_KEY;
    tut.dots.innerHTML = '';
    tutSteps.forEach(function () { tut.dots.appendChild(document.createElement('span')); });
    tutStep = 0;
    renderTutorial();
    openOverlay(tut.ov);
    tut.next.focus({ preventScroll: true });
  }
  function closeTutorial() {
    try { window.localStorage.setItem(tutKey, '1'); } catch (e) { /* egal */ }
    closeOverlay(tut.ov);
  }

  tut.prev.addEventListener('click', function () { if (tutStep > 0) { tutStep--; renderTutorial(); } });
  tut.next.addEventListener('click', function () {
    if (tutStep < tutSteps.length - 1) { tutStep++; renderTutorial(); } else closeTutorial();
  });
  $('tut-skip').addEventListener('click', closeTutorial);
  tut.ov.addEventListener('click', function (e) { if (e.target === tut.ov) closeTutorial(); });
  $('btn-tutorial').addEventListener('click', function () {
    closeOverlay(el.ovMenu);
    if (mode === 'holdem') openHoldemTutorial(); else openTutorial();
  });

  // ---------- Casino Hold'em ----------
  var hel = {
    title: $('h-title'), highscore: $('h-highscore'), credits: $('h-credits'), ante: $('h-ante'), win: $('h-win'),
    message: $('h-message'), paytable: $('h-paytable').tBodies[0], fulltable: $('h-fulltable'),
    dealer: $('h-dealer'), player: $('h-player'), board: $('h-board'),
    dealerLbl: $('h-dealer-lbl'), playerLbl: $('h-player-lbl'),
    betOne: $('h-betone'), maxBet: $('h-maxbet'), deal: $('h-deal'), decide: $('h-decide'),
    call: $('h-call'), fold: $('h-fold')
  };
  var HOLDEM_TITLE = "CASINO HOLD'EM";
  var HOLDEM_TITLE_SHORT = "HOLD'EM";

  // Ante-Tabelle auf dem Spielbildschirm: Hand | Quote | Auszahlung beim aktuellen Ante
  var hPayRows = Holdem.ANTE_PAYS.map(function (p) {
    var tr = document.createElement('tr');
    tr.dataset.cat = String(p.cat);
    tr.innerHTML = '<td></td><td></td><td></td>';
    tr.cells[0].textContent = p.name;
    tr.cells[1].textContent = p.mult + ':1';
    hel.paytable.appendChild(tr);
    return tr;
  });
  (function () {
    var tr = document.createElement('tr');
    tr.className = 'h-note';
    tr.innerHTML = '<td colspan="3">Call zahlt 1:1 · Dealer ab Paar Vieren</td>';
    hel.paytable.appendChild(tr);
    hel.fulltable.innerHTML = '<thead><tr><th>Hand</th><th>Ante</th></tr></thead><tbody>' +
      Holdem.ANTE_PAYS.map(function (p) { return '<tr><td>' + p.name + '</td><td>' + p.mult + ':1</td></tr>'; }).join('') +
      '<tr><td>Call (wenn du gewinnst)</td><td>1:1</td></tr></tbody>';
  })();

  function cardHtml(c, cls) {
    if (!c) return '<div class="card back' + (cls ? ' ' + cls : '') + '"></div>';
    var sym = SUIT_SYMBOLS.standard[c.s];
    var red = c.s === 'H' || c.s === 'D';
    return '<div class="card' + (red ? ' red' : '') + (cls ? ' ' + cls : '') + '" role="img" aria-label="' +
      Poker.rankLabel(c.r) + ' ' + { S: 'Pik', H: 'Herz', D: 'Karo', C: 'Kreuz' }[c.s] + '">' +
      '<span class="rank">' + Poker.rankLabel(c.r) + '</span><span class="suit-s">' + sym + '</span><span class="pip">' + sym + '</span></div>';
  }

  function renderHoldem(season) {
    var h = hstate;
    var flop = h.phase === 'flop', res = h.phase === 'result';
    hel.title.textContent = season ? HOLDEM_TITLE_SHORT + ' · ' + SEASON_NAMES[season] : HOLDEM_TITLE;
    hel.highscore.textContent = h.highscore;
    hel.credits.textContent = h.credits;
    hel.ante.textContent = h.ante;
    var ret = res && h.result ? h.result.ret : 0;
    hel.win.textContent = ret;
    var won = res && h.result && (h.result.outcome === 'win' || h.result.outcome === 'noqualify');
    hel.win.parentNode.classList.toggle('has-win', !!won);

    // Beste Hand des Spielers aus den sichtbaren Karten
    var visibleBoard = flop ? h.board.slice(0, 3) : (res ? h.board : []);
    var pBest = (flop || res) ? Holdem.best(h.player.concat(visibleBoard)) : null;
    var dBest = res ? Holdem.best(h.dealer.concat(h.board)) : null;

    // Ante-Tabelle: Auszahlung beim aktuellen Ante, Gewinnzeile markieren
    var winCat = won ? Holdem.anteMult(pBest.cat) : null;
    hPayRows.forEach(function (tr, i) {
      var p = Holdem.ANTE_PAYS[i];
      tr.cells[2].textContent = '+' + p.mult * h.ante;
      tr.cells[2].classList.add('cur');
      tr.classList.toggle('win', winCat !== null && p.mult === winCat);
    });

    // Karten
    var hit = {};
    if (res && pBest) pBest.idx.forEach(function (i) { hit[i] = true; });
    function mark(i) { return res ? (hit[i] ? 'hit' : 'kicker') : ''; }
    hel.player.innerHTML = [0, 1].map(function (i) { return cardHtml(h.player[i], h.player[i] ? mark(i) : ''); }).join('');
    hel.dealer.innerHTML = [0, 1].map(function (i) { return cardHtml(res ? h.dealer[i] : null); }).join('');
    hel.board.innerHTML = [0, 1, 2, 3, 4].map(function (i) {
      var show = res || (flop && i < 3);
      return cardHtml(show ? h.board[i] : null, show ? mark(i + 2) : '');
    }).join('');
    hel.dealerLbl.textContent = 'Dealer' + (dBest ? ': ' + dBest.name : '');
    hel.playerLbl.textContent = 'Du' + (pBest ? ': ' + pBest.name : '');

    // Buttons
    hel.betOne.disabled = !Holdem.canChangeBet(h);
    hel.maxBet.disabled = flop || Holdem.maxAnte(h) < 1;
    hel.deal.hidden = flop;
    hel.decide.hidden = !flop;
    hel.deal.disabled = !(Holdem.maxAnte(h) >= 1);
    hel.call.textContent = 'Call ' + (2 * h.ante);

    // Meldung
    var msg = '', cls = '';
    if (Holdem.isBroke(h)) { msg = 'Keine Credits mehr.'; cls = 'lose'; }
    else if (flop) msg = 'Call (' + 2 * h.ante + ') oder Fold?';
    else if (res && h.result) {
      var o = h.result.outcome;
      if (o === 'fold') { msg = 'Gefoldet. Ante verloren.'; cls = 'lose'; }
      else if (o === 'noqualify') { msg = 'Dealer qualifiziert sich nicht. +' + ret; cls = 'win'; }
      else if (o === 'win') {
        msg = (pBest.cat === dBest.cat ? 'Gewonnen: ' + pBest.name + ', höhere Beikarten. +' : 'Gewonnen mit ' + pBest.name + '! +') + ret;
        cls = 'win';
      }
      else if (o === 'tie') { msg = 'Gleichstand. Einsatz zurück.'; }
      else {
        msg = pBest.cat === dBest.cat ? 'Dealer gewinnt: ' + dBest.name + ', höhere Beikarten.' : 'Dealer gewinnt mit ' + dBest.name + '.';
        cls = 'lose';
      }
    } else msg = 'Ante wählen, dann Deal';
    hel.message.textContent = msg;
    hel.message.className = 'message ' + cls;
  }

  function updateHoldem(next) {
    if (next === hstate) return;
    hstate = next;
    saveHoldem();
    render();
  }

  hel.betOne.addEventListener('click', function () { updateHoldem(Holdem.betOne(hstate)); });
  hel.maxBet.addEventListener('click', function () { updateHoldem(Holdem.maxBet(hstate)); });
  hel.deal.addEventListener('click', function () { updateHoldem(Holdem.deal(hstate)); });
  hel.call.addEventListener('click', function () { updateHoldem(Holdem.call(hstate)); });
  hel.fold.addEventListener('click', function () { updateHoldem(Holdem.fold(hstate)); });
  $('h-btn-menu').addEventListener('click', function () { showVersion(); openOverlay(el.ovMenu); });
  $('h-btn-rules').addEventListener('click', openHoldemRules);

  function holdemSeen() {
    try { return window.localStorage.getItem(HOLDEM_SEEN_KEY) === '1'; } catch (e) { return false; }
  }
  function openHoldemRules() { openOverlay($('ov-hrules')); }
  function openHoldemTutorial() { openTutorial(HOLDEM_TUTORIAL, HOLDEM_SEEN_KEY); }
  $('hrules-tutorial').addEventListener('click', function () { closeOverlay($('ov-hrules')); openHoldemTutorial(); });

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

  // Beim allerersten Start die Anleitung zeigen (Videopoker) bzw. die Regeln (Hold'em)
  if (mode === 'videopoker' && !tutorialSeen() && !Game.isBroke(state)) openTutorial();
  if (mode === 'holdem' && !holdemSeen() && !Holdem.isBroke(hstate)) openHoldemTutorial();
})();
