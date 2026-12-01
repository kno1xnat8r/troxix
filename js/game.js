/*
 * game.js – Spielzustand und Spielablauf, ohne DOM.
 * Alle Funktionen geben einen neuen Zustand zurück (Eingabe bleibt unverändert).
 * Der Zustand ist reines JSON und wird so in localStorage gespeichert.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./poker.js'));
  } else {
    root.VPGame = factory(root.VPPoker);
  }
})(typeof self !== 'undefined' ? self : this, function (Poker) {
  'use strict';

  var START_CREDITS = 100;
  // Erlaubte Designs. 'underground' wurde durch 'seasons' ersetzt und wird beim Laden umgestellt,
  // alle anderen unbekannten Designs (z. B. das entfernte 'c64') werden zu 'synthwave'.
  var THEMES = ['synthwave', 'seasons'];
  var RENAMED = { underground: 'seasons' };

  function normalizeTheme(theme) {
    if (Object.prototype.hasOwnProperty.call(RENAMED, theme)) theme = RENAMED[theme];
    return THEMES.indexOf(theme) >= 0 ? theme : 'synthwave';
  }

  /**
   * Jahreszeit für das Design „8-bit Seasons“ nach lokalem Datum (Systemzeit des Geräts).
   * Alle Grenzen inklusive, ganzer Tag:
   *   Winter 27.12.–14.03. · Frühling 15.03.–31.05. · Sommer 01.06.–31.08. · Herbst 01.09.–30.11.
   *   Halloween 15.10.–31.10. (statt Herbst) · Weihnachten 01.12.–26.12.
   *   Ostern: Palmsonntag bis Ostermontag (statt Frühling), jedes Jahr neu berechnet.
   *   Liegt immer im Frühling: frühester Palmsonntag 15.03., spätester Ostermontag 26.04.
   */
  var SEASONS = ['weihnachten', 'winter', 'ostern', 'fruehling', 'sommer', 'herbst', 'halloween'];

  // Ostersonntag im gregorianischen Kalender (Gaußsche Osterformel, Variante nach Meeus/Jones/Butcher)
  function easterSunday(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  function seasonFor(date) {
    var md = (date.getMonth() + 1) * 100 + date.getDate(); // z. B. 15. März → 315
    var easter = easterSunday(date.getFullYear());
    var today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var palm = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() - 7);
    var easterMonday = new Date(easter.getFullYear(), easter.getMonth(), easter.getDate() + 1);
    if (today >= palm && today <= easterMonday) return 'ostern';
    if (md >= 1015 && md <= 1031) return 'halloween';
    if (md >= 1201 && md <= 1226) return 'weihnachten';
    if (md >= 1227 || md <= 314) return 'winter';
    if (md <= 531) return 'fruehling';
    if (md <= 831) return 'sommer';
    return 'herbst';
  }
  var PHASES = ['idle', 'dealt', 'result'];

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function newState(highscore, theme) {
    return {
      v: 1,
      credits: START_CREDITS,
      highscore: Math.max(Number(highscore) || 0, START_CREDITS),
      bet: 1,
      phase: 'idle',      // idle: vor dem ersten Deal | dealt: Holds wählen | result: Runde ausgewertet
      hand: [],
      holds: [false, false, false, false, false],
      deck: [],           // restliche Karten der laufenden Runde
      result: null,       // { key, win } nach dem Draw
      theme: normalizeTheme(theme)
    };
  }

  function canChangeBet(s) { return s.phase !== 'dealt' && s.credits > 0; }
  function canDeal(s) { return s.phase !== 'dealt' && s.credits > 0; }
  function isBroke(s) { return s.phase !== 'dealt' && s.credits <= 0; }

  // Bet One: 1 → 2 → … → 5 → 1 (nie mehr als vorhandene Credits)
  function betOne(s) {
    if (!canChangeBet(s)) return s;
    var n = clone(s);
    var next = n.bet >= 5 ? 1 : n.bet + 1;
    if (next > n.credits) next = 1;
    n.bet = next;
    return n;
  }

  function deal(s, randInt) {
    if (!canDeal(s)) return s;
    var n = clone(s);
    n.bet = Math.max(1, Math.min(n.bet, 5, n.credits));
    n.credits -= n.bet;
    var deck = Poker.shuffle(Poker.createDeck(), randInt);
    n.hand = deck.slice(0, 5);
    n.deck = deck.slice(5);
    n.holds = [false, false, false, false, false];
    n.result = null;
    n.phase = 'dealt';
    return n;
  }

  // Max Bet: Einsatz auf 5 (bzw. alle Credits) und sofort Deal
  function maxBet(s, randInt) {
    if (!canDeal(s)) return s;
    var n = clone(s);
    n.bet = Math.min(5, n.credits);
    return deal(n, randInt);
  }

  function toggleHold(s, i) {
    if (s.phase !== 'dealt' || i < 0 || i > 4) return s;
    var n = clone(s);
    n.holds[i] = !n.holds[i];
    return n;
  }

  function draw(s) {
    if (s.phase !== 'dealt') return s;
    var n = clone(s);
    for (var i = 0; i < 5; i++) {
      if (!n.holds[i]) n.hand[i] = n.deck.shift();
    }
    var key = Poker.evaluateHand(n.hand);
    var win = Poker.payout(key, n.bet);
    n.credits += win;
    n.highscore = Math.max(n.highscore, n.credits);
    n.result = { key: key, win: win };
    n.deck = [];
    n.phase = 'result';
    return n;
  }

  function restart(s) {
    return newState(s && s.highscore, s && s.theme);
  }

  function setTheme(s, theme) {
    if (THEMES.indexOf(theme) < 0) return s;
    var n = clone(s);
    n.theme = theme;
    return n;
  }

  function isCard(c) {
    return c && typeof c === 'object' && Poker.RANKS.indexOf(c.r) >= 0 && Poker.SUITS.indexOf(c.s) >= 0;
  }

  function isInt(x, min) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x && x >= min; }

  /**
   * Prüft einen geladenen Zustand. Ungültige Daten → frischer Zustand
   * (Highscore und Design werden übernommen, soweit lesbar).
   */
  function restore(data) {
    if (!data || typeof data !== 'object') return newState();
    var fresh = newState(isInt(data.highscore, 0) ? data.highscore : 0, data.theme);
    try {
      if (data.v !== 1) return fresh;
      if (!isInt(data.credits, 0) || !isInt(data.highscore, 0)) return fresh;
      if (!isInt(data.bet, 1) || data.bet > 5) return fresh;
      if (PHASES.indexOf(data.phase) < 0) return fresh;
      if (!Array.isArray(data.holds) || data.holds.length !== 5) return fresh;
      if (!Array.isArray(data.hand) || !data.hand.every(isCard)) return fresh;
      if (!Array.isArray(data.deck) || !data.deck.every(isCard)) return fresh;

      if (data.phase === 'idle' && data.hand.length !== 0 && data.hand.length !== 5) return fresh;
      if (data.phase !== 'idle' && data.hand.length !== 5) return fresh;
      if (data.phase === 'dealt') {
        var missing = data.holds.filter(function (h) { return !h; }).length;
        if (data.deck.length < missing) return fresh;
        // keine doppelten Karten
        var seen = {};
        var all = data.hand.concat(data.deck);
        for (var i = 0; i < all.length; i++) {
          var k = all[i].r + all[i].s;
          if (seen[k]) return fresh;
          seen[k] = true;
        }
      }
      var s = clone(data);
      s.holds = s.holds.map(function (h) { return h === true; });
      s.highscore = Math.max(s.highscore, s.credits);
      if (s.result && (typeof s.result !== 'object' || typeof s.result.key !== 'string' || !isInt(s.result.win, 0))) s.result = null;
      if (s.phase !== 'result') s.result = null;
      s.theme = normalizeTheme(s.theme);
      return s;
    } catch (e) {
      return fresh;
    }
  }

  return {
    START_CREDITS: START_CREDITS,
    THEMES: THEMES,
    SEASONS: SEASONS,
    seasonFor: seasonFor,
    easterSunday: easterSunday,
    newState: newState,
    canChangeBet: canChangeBet,
    canDeal: canDeal,
    isBroke: isBroke,
    betOne: betOne,
    maxBet: maxBet,
    deal: deal,
    toggleHold: toggleHold,
    draw: draw,
    restart: restart,
    setTheme: setTheme,
    restore: restore
  };
});
