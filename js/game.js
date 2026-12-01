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
  // Erlaubte Designs. Unbekannte (z. B. das entfernte 'c64') werden beim Laden zu 'synthwave'.
  var THEMES = ['synthwave', 'underground'];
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
      theme: THEMES.indexOf(theme) >= 0 ? theme : 'synthwave'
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
      if (THEMES.indexOf(s.theme) < 0) s.theme = 'synthwave';
      return s;
    } catch (e) {
      return fresh;
    }
  }

  return {
    START_CREDITS: START_CREDITS,
    THEMES: THEMES,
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
