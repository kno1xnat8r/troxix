/*
 * holdem.js – Casino Hold'em: Handauswertung (beste 5 aus 7) und Spielablauf, ohne DOM.
 * Alle Funktionen geben einen neuen Zustand zurück (Eingabe bleibt unverändert).
 *
 * Regeln (Standard, ohne AA-Bonus):
 * - Ante 1–5. Eine Runde startet nur mit mindestens 3 × Ante Credits (Ante + Call).
 * - Spieler 2 Karten, Dealer 2 verdeckt, Flop 3 offene Gemeinschaftskarten.
 * - Call (2 × Ante) oder Fold (Ante verloren). Bei Call: Turn + River, Dealer deckt auf.
 * - Dealer qualifiziert sich ab einem Paar Vieren.
 *   Nicht qualifiziert: Ante zahlt laut Tabelle, Call kommt zurück.
 *   Qualifiziert: Spieler gewinnt → Ante laut Tabelle + Call 1:1; Gleichstand → alles zurück; sonst alles verloren.
 * - Alle Karten der Runde stehen schon beim Deal fest (Neuladen ändert nichts am Ergebnis).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./poker.js'));
  } else {
    root.VPHoldem = factory(root.VPPoker);
  }
})(typeof self !== 'undefined' ? self : this, function (Poker) {
  'use strict';

  var START_CREDITS = 100;
  var PHASES = ['idle', 'flop', 'result'];

  // Kategorien der Handauswertung (höher = besser)
  var CAT = { HIGH: 0, PAIR: 1, TWO_PAIR: 2, TRIPS: 3, STRAIGHT: 4, FLUSH: 5, FULL_HOUSE: 6, QUADS: 7, STRAIGHT_FLUSH: 8, ROYAL: 9 };
  var CAT_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House',
    'Four of a Kind', 'Straight Flush', 'Royal Flush'];

  // Ante-Auszahlung (Quote x:1) nach Hand des Spielers
  var ANTE_PAYS = [
    { cat: CAT.ROYAL, name: 'Royal Flush', mult: 100 },
    { cat: CAT.STRAIGHT_FLUSH, name: 'Straight Flush', mult: 20 },
    { cat: CAT.QUADS, name: 'Four of a Kind', mult: 10 },
    { cat: CAT.FULL_HOUSE, name: 'Full House', mult: 3 },
    { cat: CAT.FLUSH, name: 'Flush', mult: 2 },
    { cat: CAT.HIGH, name: 'Straight oder weniger', mult: 1 }
  ];
  function anteMult(cat) {
    for (var i = 0; i < ANTE_PAYS.length; i++) if (cat >= ANTE_PAYS[i].cat) return ANTE_PAYS[i].mult;
    return 1;
  }

  /**
   * Bewertet genau 5 Karten. Ergebnis: Array [Kategorie, Tiebreaker...],
   * lexikografisch vergleichbar (größer = besser).
   */
  function rank5(cards) {
    var ranks = cards.map(function (c) { return c.r; }).sort(function (a, b) { return b - a; });
    var flush = cards.every(function (c) { return c.s === cards[0].s; });
    var counts = {};
    ranks.forEach(function (r) { counts[r] = (counts[r] || 0) + 1; });
    // Gruppen nach Anzahl, dann Wert absteigend
    var groups = Object.keys(counts).map(function (r) { return { r: Number(r), n: counts[r] }; })
      .sort(function (a, b) { return (b.n - a.n) || (b.r - a.r); });
    var byGroup = groups.map(function (g) { return g.r; });

    var straightHigh = 0;
    if (groups.length === 5) {
      if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
      else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) straightHigh = 5; // A-2-3-4-5
    }
    if (straightHigh && flush) return [straightHigh === 14 ? CAT.ROYAL : CAT.STRAIGHT_FLUSH, straightHigh];
    if (groups[0].n === 4) return [CAT.QUADS].concat(byGroup);
    if (groups[0].n === 3 && groups[1].n === 2) return [CAT.FULL_HOUSE].concat(byGroup);
    if (flush) return [CAT.FLUSH].concat(ranks);
    if (straightHigh) return [CAT.STRAIGHT, straightHigh];
    if (groups[0].n === 3) return [CAT.TRIPS].concat(byGroup);
    if (groups[0].n === 2 && groups[1].n === 2) return [CAT.TWO_PAIR].concat(byGroup);
    if (groups[0].n === 2) return [CAT.PAIR].concat(byGroup);
    return [CAT.HIGH].concat(ranks);
  }

  function compareRank(a, b) {
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var d = (a[i] || 0) - (b[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  /**
   * Beste 5 aus 5–7 Karten. Ergebnis: { rank: [...], cat, name, idx: [Indizes der 5 Karten] }
   */
  function best(cards) {
    var n = cards.length, top = null, topIdx = null;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++)
      for (var d = c + 1; d < n; d++) for (var e = d + 1; e < n; e++) {
        var idx = [a, b, c, d, e];
        var r = rank5(idx.map(function (i) { return cards[i]; }));
        if (!top || compareRank(r, top) > 0) { top = r; topIdx = idx; }
      }
    return { rank: top, cat: top[0], name: CAT_NAMES[top[0]], idx: topIdx };
  }

  // Dealer qualifiziert sich ab einem Paar Vieren
  function qualifies(rank) {
    return rank[0] >= CAT.TWO_PAIR || (rank[0] === CAT.PAIR && rank[1] >= 4);
  }

  /**
   * Auswertung einer gecallten Runde. Liefert die Rückzahlung (inkl. Einsätzen).
   * outcome: 'noqualify' | 'win' | 'tie' | 'lose'
   */
  function settle(player, dealer, board, ante) {
    var p = best(player.concat(board));
    var d = best(dealer.concat(board));
    var call = 2 * ante;
    var mult = anteMult(p.cat);
    var outcome, ret;
    if (!qualifies(d.rank)) { outcome = 'noqualify'; ret = ante + ante * mult + call; }
    else {
      var cmp = compareRank(p.rank, d.rank);
      if (cmp > 0) { outcome = 'win'; ret = ante + ante * mult + 2 * call; }
      else if (cmp === 0) { outcome = 'tie'; ret = ante + call; }
      else { outcome = 'lose'; ret = 0; }
    }
    return { outcome: outcome, ret: ret, player: p, dealer: d, mult: mult };
  }

  // ---------- Spielzustand ----------
  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function newState(highscore) {
    return {
      v: 1,
      credits: START_CREDITS,
      highscore: Math.max(Number(highscore) || 0, START_CREDITS),
      ante: 1,
      phase: 'idle',      // idle | flop: Call oder Fold | result
      player: [], dealer: [], board: [],
      result: null        // { action: 'call'|'fold', outcome, ret, bet }
    };
  }

  function maxAnte(s) { return Math.min(5, Math.floor(s.credits / 3)); }
  function canChangeBet(s) { return s.phase !== 'flop' && maxAnte(s) >= 1; }
  function canDeal(s) { return s.phase !== 'flop' && s.ante >= 1 && s.ante * 3 <= s.credits; }
  function isBroke(s) { return s.phase !== 'flop' && maxAnte(s) < 1; }

  // Bet One: 1 → 2 → … → 5 → 1 (nie mehr, als für Ante + Call reicht)
  function betOne(s) {
    if (!canChangeBet(s)) return s;
    var n = clone(s);
    var next = n.ante >= 5 ? 1 : n.ante + 1;
    if (next > maxAnte(n)) next = 1;
    n.ante = next;
    return n;
  }

  function deal(s, randInt) {
    if (s.phase !== 'flop' && s.ante > maxAnte(s) && maxAnte(s) >= 1) {
      s = clone(s); s.ante = maxAnte(s); // weniger Credits als gewählter Ante: automatisch anpassen
    }
    if (!canDeal(s)) return s;
    var n = clone(s);
    var deck = Poker.shuffle(Poker.createDeck(), randInt);
    n.credits -= n.ante;
    n.player = deck.slice(0, 2);
    n.dealer = deck.slice(2, 4);
    n.board = deck.slice(4, 9);
    n.result = null;
    n.phase = 'flop';
    return n;
  }

  function maxBet(s, randInt) {
    if (s.phase === 'flop' || maxAnte(s) < 1) return s;
    var n = clone(s);
    n.ante = maxAnte(n);
    return deal(n, randInt);
  }

  function call(s) {
    if (s.phase !== 'flop') return s;
    var n = clone(s);
    n.credits -= 2 * n.ante;
    var r = settle(n.player, n.dealer, n.board, n.ante);
    n.credits += r.ret;
    n.highscore = Math.max(n.highscore, n.credits);
    n.result = { action: 'call', outcome: r.outcome, ret: r.ret, bet: 3 * n.ante };
    n.phase = 'result';
    return n;
  }

  function fold(s) {
    if (s.phase !== 'flop') return s;
    var n = clone(s);
    n.result = { action: 'fold', outcome: 'fold', ret: 0, bet: n.ante };
    n.phase = 'result';
    return n;
  }

  function restart(s) { return newState(s && s.highscore); }

  function isInt(x, min) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x && x >= min; }
  function isCard(c) {
    return c && typeof c === 'object' && Poker.RANKS.indexOf(c.r) >= 0 && Poker.SUITS.indexOf(c.s) >= 0;
  }

  // Geladenen Zustand prüfen. Ungültig → frischer Zustand (Highscore bleibt, soweit lesbar).
  function restore(data) {
    if (!data || typeof data !== 'object') return newState();
    var fresh = newState(isInt(data.highscore, 0) ? data.highscore : 0);
    try {
      if (data.v !== 1) return fresh;
      if (!isInt(data.credits, 0) || !isInt(data.highscore, 0)) return fresh;
      if (!isInt(data.ante, 1) || data.ante > 5) return fresh;
      if (PHASES.indexOf(data.phase) < 0) return fresh;
      var lists = [data.player, data.dealer, data.board];
      if (!lists.every(function (l) { return Array.isArray(l) && l.every(isCard); })) return fresh;
      if (data.phase === 'idle') {
        if (data.player.length || data.dealer.length || data.board.length) return fresh;
      } else {
        if (data.player.length !== 2 || data.dealer.length !== 2 || data.board.length !== 5) return fresh;
        var seen = {}, all = data.player.concat(data.dealer, data.board);
        for (var i = 0; i < all.length; i++) {
          var k = all[i].r + all[i].s;
          if (seen[k]) return fresh;
          seen[k] = true;
        }
      }
      var s = clone(data);
      s.highscore = Math.max(s.highscore, s.credits);
      if (s.phase !== 'result') s.result = null;
      else if (!s.result || typeof s.result !== 'object' || !isInt(s.result.ret, 0)) s.result = null;
      return s;
    } catch (e) {
      return fresh;
    }
  }

  return {
    START_CREDITS: START_CREDITS,
    CAT: CAT,
    CAT_NAMES: CAT_NAMES,
    ANTE_PAYS: ANTE_PAYS,
    anteMult: anteMult,
    rank5: rank5,
    compareRank: compareRank,
    best: best,
    qualifies: qualifies,
    settle: settle,
    newState: newState,
    maxAnte: maxAnte,
    canChangeBet: canChangeBet,
    canDeal: canDeal,
    isBroke: isBroke,
    betOne: betOne,
    deal: deal,
    maxBet: maxBet,
    call: call,
    fold: fold,
    restart: restart,
    restore: restore
  };
});
