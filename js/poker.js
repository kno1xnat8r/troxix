/*
 * poker.js – Kartendeck, Mischen und Handauswertung für Jacks or Better.
 * Läuft im Browser (window.VPPoker) und in Node (module.exports).
 * Karte: { r: 2..14 (11=B, 12=D, 13=K, 14=A), s: 'S' | 'H' | 'D' | 'C' }
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VPPoker = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SUITS = ['S', 'H', 'D', 'C'];
  var RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

  // Auszahlungstabelle 9/6 Jacks or Better, Index 0..4 = Einsatz 1..5
  var HANDS = [
    { key: 'ROYAL_FLUSH', name: 'Royal Flush', pays: [250, 500, 750, 1000, 4000],
      desc: '10, B, D, K, A in einer Farbe', example: '10♥ B♥ D♥ K♥ A♥' },
    { key: 'STRAIGHT_FLUSH', name: 'Straight Flush', pays: [50, 100, 150, 200, 250],
      desc: '5 Karten in Folge, alle in einer Farbe', example: '5♠ 6♠ 7♠ 8♠ 9♠' },
    { key: 'FOUR_OF_A_KIND', name: 'Four of a Kind', pays: [25, 50, 75, 100, 125],
      desc: '4 Karten mit gleichem Wert', example: '9-9-9-9-K' },
    { key: 'FULL_HOUSE', name: 'Full House', pays: [9, 18, 27, 36, 45],
      desc: 'Ein Drilling plus ein Paar', example: 'D-D-D-4-4' },
    { key: 'FLUSH', name: 'Flush', pays: [6, 12, 18, 24, 30],
      desc: '5 Karten einer Farbe, Werte egal', example: '2♦ 6♦ 9♦ B♦ K♦' },
    { key: 'STRAIGHT', name: 'Straight', pays: [4, 8, 12, 16, 20],
      desc: '5 Karten in Folge, Farben egal', example: '7-8-9-10-B oder A-2-3-4-5' },
    { key: 'THREE_OF_A_KIND', name: 'Three of a Kind', pays: [3, 6, 9, 12, 15],
      desc: '3 Karten mit gleichem Wert', example: '7-7-7-K-2' },
    { key: 'TWO_PAIR', name: 'Two Pair', pays: [2, 4, 6, 8, 10],
      desc: 'Zwei verschiedene Paare', example: '4-4-B-B-9' },
    { key: 'JACKS_OR_BETTER', name: 'Jacks or Better', pays: [1, 2, 3, 4, 5],
      desc: 'Ein Paar Buben, Damen, Könige oder Asse', example: 'B-B-3-7-9 (Paar 10 gewinnt nicht)' }
  ];

  var HAND_BY_KEY = {};
  HANDS.forEach(function (h) { HAND_BY_KEY[h.key] = h; });

  function createDeck() {
    var deck = [];
    SUITS.forEach(function (s) {
      RANKS.forEach(function (r) { deck.push({ r: r, s: s }); });
    });
    return deck;
  }

  function getCrypto() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) return crypto;
    if (typeof require === 'function') {
      var c = require('crypto');
      if (c.webcrypto) return c.webcrypto;
    }
    throw new Error('crypto.getRandomValues nicht verfügbar');
  }

  // Gleichverteilte Ganzzahl in [0, max) per crypto.getRandomValues (ohne Modulo-Bias)
  function randomInt(max) {
    if (!(max > 0) || max > 0x100000000) throw new Error('ungültiges max');
    var c = getCrypto();
    var buf = new Uint32Array(1);
    var limit = Math.floor(0x100000000 / max) * max;
    var x;
    do {
      c.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return x % max;
  }

  // Fisher-Yates (Durstenfeld), mischt eine Kopie
  function shuffle(cards, randInt) {
    var rnd = randInt || randomInt;
    var a = cards.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = rnd(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /**
   * Wertet 5 Karten aus. Liefert den Schlüssel der Kombination
   * (z. B. 'FULL_HOUSE') oder 'NOTHING'.
   */
  function evaluateHand(cards) {
    if (!Array.isArray(cards) || cards.length !== 5) {
      throw new Error('evaluateHand erwartet genau 5 Karten');
    }
    var ranks = cards.map(function (c) { return c.r; }).sort(function (a, b) { return a - b; });
    var flush = cards.every(function (c) { return c.s === cards[0].s; });

    var counts = {};
    ranks.forEach(function (r) { counts[r] = (counts[r] || 0) + 1; });
    var groups = Object.keys(counts).map(function (k) { return counts[k]; })
      .sort(function (a, b) { return b - a; });

    var straight = false;
    if (groups.length === 5) {
      if (ranks[4] - ranks[0] === 4) straight = true;
      // Ass niedrig: A-2-3-4-5
      else if (ranks[0] === 2 && ranks[1] === 3 && ranks[2] === 4 && ranks[3] === 5 && ranks[4] === 14) straight = true;
    }

    if (straight && flush) return ranks[0] === 10 ? 'ROYAL_FLUSH' : 'STRAIGHT_FLUSH';
    if (groups[0] === 4) return 'FOUR_OF_A_KIND';
    if (groups[0] === 3 && groups[1] === 2) return 'FULL_HOUSE';
    if (flush) return 'FLUSH';
    if (straight) return 'STRAIGHT';
    if (groups[0] === 3) return 'THREE_OF_A_KIND';
    if (groups[0] === 2 && groups[1] === 2) return 'TWO_PAIR';
    if (groups[0] === 2) {
      for (var r in counts) {
        if (counts[r] === 2 && Number(r) >= 11) return 'JACKS_OR_BETTER';
      }
    }
    return 'NOTHING';
  }

  function payout(key, bet) {
    var h = HAND_BY_KEY[key];
    if (!h || bet < 1 || bet > 5) return 0;
    return h.pays[bet - 1];
  }

  function handName(key) {
    return HAND_BY_KEY[key] ? HAND_BY_KEY[key].name : '';
  }

  function rankLabel(r) {
    return { 11: 'B', 12: 'D', 13: 'K', 14: 'A' }[r] || String(r);
  }

  return {
    SUITS: SUITS,
    RANKS: RANKS,
    HANDS: HANDS,
    createDeck: createDeck,
    randomInt: randomInt,
    shuffle: shuffle,
    evaluateHand: evaluateHand,
    payout: payout,
    handName: handName,
    rankLabel: rankLabel
  };
});
