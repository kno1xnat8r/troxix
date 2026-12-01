/*
 * Tests für Handauswertung, Spielablauf, Speichern/Laden und Jahreszeiten.
 * Browser: tests/index.html öffnen.  Node: node tests/tests.js
 */
(function () {
  'use strict';
  var isNode = typeof module === 'object' && module.exports;
  var Poker = isNode ? require('../js/poker.js') : window.VPPoker;
  var Game = isNode ? require('../js/game.js') : window.VPGame;
  var Holdem = isNode ? require('../js/holdem.js') : window.VPHoldem;

  var results = [];
  function test(name, fn) {
    try { fn(); results.push({ name: name, ok: true }); }
    catch (e) { results.push({ name: name, ok: false, err: e && e.message ? e.message : String(e) }); }
  }
  function eq(actual, expected, msg) {
    if (actual !== expected) throw new Error((msg ? msg + ': ' : '') + 'erwartet ' + JSON.stringify(expected) + ', erhalten ' + JSON.stringify(actual));
  }
  function ok(v, msg) { if (!v) throw new Error(msg || 'Bedingung nicht erfüllt'); }

  // "10H BH DH KH AH" → Karten
  var R = { B: 11, D: 12, K: 13, A: 14 };
  function hand(spec) {
    return spec.split(' ').map(function (t) {
      var r = t.slice(0, -1);
      return { r: R[r] || Number(r), s: t.slice(-1) };
    });
  }
  function evalH(spec) { return Poker.evaluateHand(hand(spec)); }
  // Zufall ohne Zufall: immer Index 0 → reproduzierbares Deck
  function rand0() { return 0; }

  // ---------- Handauswertung ----------
  test('Royal Flush', function () { eq(evalH('10H BH DH KH AH'), 'ROYAL_FLUSH'); });
  test('Royal Flush unsortiert', function () { eq(evalH('AS 10S KS BS DS'), 'ROYAL_FLUSH'); });
  test('Straight Flush (nicht Royal)', function () { eq(evalH('9H 10H BH DH KH'), 'STRAIGHT_FLUSH'); });
  test('Straight Flush A-2-3-4-5', function () { eq(evalH('AC 2C 3C 4C 5C'), 'STRAIGHT_FLUSH'); });
  test('Four of a Kind', function () { eq(evalH('9S 9H 9D 9C KS'), 'FOUR_OF_A_KIND'); });
  test('Full House', function () { eq(evalH('DS DH DD 4C 4S'), 'FULL_HOUSE'); });
  test('Flush', function () { eq(evalH('2D 6D 9D BD KD'), 'FLUSH'); });
  test('Straight', function () { eq(evalH('7S 8H 9D 10C BS'), 'STRAIGHT'); });
  test('Straight A-2-3-4-5', function () { eq(evalH('AS 2H 3D 4C 5S'), 'STRAIGHT'); });
  test('Straight 10-B-D-K-A gemischt', function () { eq(evalH('10S BH DD KC AS'), 'STRAIGHT'); });
  test('D-K-A-2-3 ist kein Straight', function () { eq(evalH('DS KH AD 2C 3S'), 'NOTHING'); });
  test('Three of a Kind', function () { eq(evalH('7S 7H 7D KC 2S'), 'THREE_OF_A_KIND'); });
  test('Two Pair', function () { eq(evalH('4S 4H BD BC 9S'), 'TWO_PAIR'); });
  test('Two Pair aus kleinen Paaren', function () { eq(evalH('2S 2H 3D 3C 9S'), 'TWO_PAIR'); });
  test('Paar Buben gewinnt', function () { eq(evalH('BS BH 3D 7C 9S'), 'JACKS_OR_BETTER'); });
  test('Paar Asse gewinnt', function () { eq(evalH('AS AH 3D 7C 9S'), 'JACKS_OR_BETTER'); });
  test('Paar Zehnen gewinnt nicht', function () { eq(evalH('10S 10H 3D 7C 9S'), 'NOTHING'); });
  test('Nichts', function () { eq(evalH('2S 5H 9D BC KS'), 'NOTHING'); });
  test('Falsche Kartenzahl wirft Fehler', function () {
    var threw = false;
    try { Poker.evaluateHand(hand('2S 5H 9D BC')); } catch (e) { threw = true; }
    ok(threw, 'Fehler erwartet');
  });

  // ---------- Auszahlung ----------
  test('Paytable 9/6 bei Bet 1', function () {
    var exp = { ROYAL_FLUSH: 250, STRAIGHT_FLUSH: 50, FOUR_OF_A_KIND: 25, FULL_HOUSE: 9, FLUSH: 6,
      STRAIGHT: 4, THREE_OF_A_KIND: 3, TWO_PAIR: 2, JACKS_OR_BETTER: 1 };
    Object.keys(exp).forEach(function (k) { eq(Poker.payout(k, 1), exp[k], k); });
  });
  test('Royal Flush bei 5 Credits zahlt 4000', function () { eq(Poker.payout('ROYAL_FLUSH', 5), 4000); });
  test('Auszahlung linear bis Bet 5 (außer Royal)', function () {
    Poker.HANDS.forEach(function (h) {
      for (var b = 1; b <= 5; b++) {
        if (h.key === 'ROYAL_FLUSH' && b === 5) continue;
        eq(Poker.payout(h.key, b), h.pays[0] * b, h.key + ' Bet ' + b);
      }
    });
  });
  test('Kein Gewinn und ungültiger Einsatz zahlen 0', function () {
    eq(Poker.payout('NOTHING', 5), 0);
    eq(Poker.payout('FLUSH', 0), 0);
    eq(Poker.payout('FLUSH', 6), 0);
  });

  // ---------- Deck und Mischen ----------
  test('Deck hat 52 verschiedene Karten', function () {
    var d = Poker.createDeck();
    eq(d.length, 52);
    var seen = {};
    d.forEach(function (c) { seen[c.r + c.s] = true; });
    eq(Object.keys(seen).length, 52);
  });
  test('Mischen behält alle Karten und ändert die Eingabe nicht', function () {
    var d = Poker.createDeck();
    var before = JSON.stringify(d);
    var m = Poker.shuffle(d);
    eq(JSON.stringify(d), before, 'Eingabe verändert');
    eq(m.length, 52);
    var a = m.map(function (c) { return c.r + c.s; }).sort().join();
    var b = d.map(function (c) { return c.r + c.s; }).sort().join();
    eq(a, b);
  });
  test('randomInt bleibt im Bereich', function () {
    for (var i = 0; i < 2000; i++) {
      var n = Poker.randomInt(7);
      ok(n >= 0 && n < 7 && Math.floor(n) === n, 'außerhalb: ' + n);
    }
  });
  test('Mischen ist grob gleichverteilt', function () {
    // Wie oft landet das Ass Pik ganz oben? Erwartet ~1/52.
    var top = 0, runs = 5200;
    for (var i = 0; i < runs; i++) {
      var m = Poker.shuffle(Poker.createDeck());
      if (m[0].r === 14 && m[0].s === 'S') top++;
    }
    ok(top > 40 && top < 170, 'Ass Pik oben: ' + top + ' von ' + runs);
  });

  // ---------- Spielablauf ----------
  test('Startzustand', function () {
    var s = Game.newState();
    eq(s.credits, 100); eq(s.highscore, 100); eq(s.bet, 1); eq(s.phase, 'idle'); eq(s.theme, 'synthwave');
  });
  test('Bet One zählt 1→5→1', function () {
    var s = Game.newState();
    var seq = [];
    for (var i = 0; i < 6; i++) { s = Game.betOne(s); seq.push(s.bet); }
    eq(seq.join(), '2,3,4,5,1,2');
  });
  test('Bet One nie über vorhandene Credits', function () {
    var s = Game.newState(); s.credits = 2; s.bet = 2;
    eq(Game.betOne(s).bet, 1);
  });
  test('Deal zieht Einsatz ab und gibt 5 Karten', function () {
    var s = Game.betOne(Game.newState()); // Bet 2
    var d = Game.deal(s, rand0);
    eq(d.credits, 98); eq(d.hand.length, 5); eq(d.deck.length, 47); eq(d.phase, 'dealt');
    eq(s.phase, 'idle', 'Eingabe verändert');
  });
  test('Während der Hand kein Bet-Wechsel und kein zweiter Deal', function () {
    var d = Game.deal(Game.newState(), rand0);
    ok(Game.betOne(d) === d); ok(Game.deal(d, rand0) === d); ok(Game.maxBet(d, rand0) === d);
  });
  test('Max Bet setzt 5 und teilt aus', function () {
    var d = Game.maxBet(Game.newState(), rand0);
    eq(d.bet, 5); eq(d.credits, 95); eq(d.phase, 'dealt');
  });
  test('Max Bet mit weniger als 5 Credits setzt alles', function () {
    var s = Game.newState(); s.credits = 3;
    var d = Game.maxBet(s, rand0);
    eq(d.bet, 3); eq(d.credits, 0);
  });
  test('Hold umschalten nur während der Hand', function () {
    var d = Game.deal(Game.newState(), rand0);
    var h = Game.toggleHold(d, 2);
    eq(h.holds[2], true); eq(Game.toggleHold(h, 2).holds[2], false);
    ok(Game.toggleHold(Game.newState(), 0).holds[0] === false);
    ok(Game.toggleHold(d, 5) === d);
  });
  test('Draw ersetzt nur nicht gehaltene Karten', function () {
    var d = Game.deal(Game.newState(), rand0);
    d = Game.toggleHold(Game.toggleHold(d, 0), 3);
    var next = d.deck.slice(0, 3);
    var r = Game.draw(d);
    eq(JSON.stringify(r.hand[0]), JSON.stringify(d.hand[0]));
    eq(JSON.stringify(r.hand[3]), JSON.stringify(d.hand[3]));
    eq(JSON.stringify([r.hand[1], r.hand[2], r.hand[4]]), JSON.stringify(next));
    eq(r.phase, 'result'); eq(r.deck.length, 0);
  });
  test('Gewinn wird gutgeschrieben, Highscore steigt', function () {
    var s = Game.newState(); s.bet = 5;
    var d = Game.deal(s, rand0);
    d.hand = hand('10H BH DH KH AH');
    d.holds = [true, true, true, true, true];
    var r = Game.draw(d);
    eq(r.result.key, 'ROYAL_FLUSH'); eq(r.result.win, 4000);
    eq(r.credits, 95 + 4000); eq(r.highscore, 4095);
  });
  test('Bei 0 Credits: pleite, Neues Spiel behält Highscore und Design', function () {
    var s = Game.newState(500, 'seasons'); s.credits = 0;
    ok(Game.isBroke(s)); ok(!Game.canDeal(s));
    var n = Game.restart(s);
    eq(n.credits, 100); eq(n.highscore, 500); eq(n.theme, 'seasons');
  });

  // ---------- Designs ----------
  test('Erlaubte Designs: synthwave und seasons', function () { eq(Game.THEMES.join(), 'synthwave,seasons'); });
  test('setTheme ignoriert unbekannte Designs', function () {
    var s = Game.newState();
    eq(Game.setTheme(s, 'seasons').theme, 'seasons');
    ok(Game.setTheme(s, 'c64') === s); ok(Game.setTheme(s, 'underground') === s);
  });
  function restoredTheme(theme) {
    var s = Game.newState(); s.theme = theme;
    return Game.restore(JSON.parse(JSON.stringify(s))).theme;
  }
  test('Gespeichertes C64 wird Synthwave', function () { eq(restoredTheme('c64'), 'synthwave'); });
  test('Gespeichertes Underground wird 8-bit Seasons', function () { eq(restoredTheme('underground'), 'seasons'); });
  test('Unbekanntes Design wird Synthwave', function () { eq(restoredTheme('xyz'), 'synthwave'); eq(restoredTheme(undefined), 'synthwave'); });
  test('Umstellung behält laufende Hand', function () {
    var d = Game.toggleHold(Game.deal(Game.newState(), rand0), 1); d.theme = 'c64';
    var r = Game.restore(JSON.parse(JSON.stringify(d)));
    eq(r.phase, 'dealt'); eq(r.credits, 99); eq(r.holds[1], true);
    eq(JSON.stringify(r.hand), JSON.stringify(d.hand)); eq(r.theme, 'synthwave');
  });

  // ---------- Speichern / Laden ----------
  test('Laufende Hand übersteht Speichern und Laden', function () {
    var d = Game.toggleHold(Game.deal(Game.newState(), rand0), 4);
    var r = Game.restore(JSON.parse(JSON.stringify(d)));
    eq(JSON.stringify(r), JSON.stringify(d));
    eq(JSON.stringify(Game.draw(r)), JSON.stringify(Game.draw(d)), 'gleiches Ergebnis nach Neuladen');
  });
  test('Kaputte Daten ergeben frischen Zustand', function () {
    eq(Game.restore(null).credits, 100);
    eq(Game.restore('quatsch').credits, 100);
    eq(Game.restore({ v: 2, credits: 5 }).credits, 100);
    var s = Game.newState(); s.credits = -3;
    eq(Game.restore(s).credits, 100);
  });
  test('Doppelte Karten werden abgelehnt, Highscore bleibt', function () {
    var d = Game.deal(Game.newState(300), rand0);
    d.deck[0] = d.hand[0];
    var r = Game.restore(JSON.parse(JSON.stringify(d)));
    eq(r.phase, 'idle'); eq(r.highscore, 300);
  });

  // ---------- Jahreszeiten (8-bit Seasons) ----------
  function season(d, m) { return Game.seasonFor(new Date(2028, m - 1, d, 12)); }
  var BORDERS = [
    [1, 1, 'winter'], [14, 3, 'winter'], [15, 3, 'fruehling'], [31, 5, 'fruehling'],
    [1, 6, 'sommer'], [31, 8, 'sommer'], [1, 9, 'herbst'], [14, 10, 'herbst'],
    [15, 10, 'halloween'], [31, 10, 'halloween'], [1, 11, 'herbst'], [30, 11, 'herbst'],
    [1, 12, 'weihnachten'], [26, 12, 'weihnachten'], [27, 12, 'winter'], [31, 12, 'winter'],
    [29, 2, 'winter']
  ];
  BORDERS.forEach(function (b) {
    test('Jahreszeit am ' + b[0] + '.' + b[1] + '. ist ' + b[2], function () { eq(season(b[0], b[1]), b[2]); });
  });
  test('Ganzer Tag zählt (00:00 und 23:59)', function () {
    eq(Game.seasonFor(new Date(2028, 2, 15, 0, 0)), 'fruehling');
    eq(Game.seasonFor(new Date(2028, 2, 14, 23, 59)), 'winter');
    eq(Game.seasonFor(new Date(2028, 11, 26, 23, 59)), 'weihnachten');
    eq(Game.seasonFor(new Date(2028, 11, 27, 0, 0)), 'winter');
  });
  test('Jeder Tag des Jahres hat eine bekannte Jahreszeit', function () {
    var count = {};
    for (var t = new Date(2028, 0, 1, 12); t.getFullYear() === 2028; t.setDate(t.getDate() + 1)) {
      var s = Game.seasonFor(t);
      ok(Game.SEASONS.indexOf(s) >= 0, 'unbekannt: ' + s);
      count[s] = (count[s] || 0) + 1;
    }
    // 2028: Ostersonntag 16.04. → Ostern 09.04.–17.04. (9 Tage, aus dem Frühling)
    eq(count.halloween, 17); eq(count.weihnachten, 26); eq(count.ostern, 9);
    eq(count.sommer, 92); eq(count.herbst, 91 - 17);
    eq(count.fruehling, 17 + 30 + 31 - 9); eq(count.winter, 5 + 31 + 29 + 14);
  });

  // ---------- Ostern ----------
  // Bekannte Ostersonntage (Tag, Monat)
  var EASTER = { 2008: [23, 3], 2011: [24, 4], 2024: [31, 3], 2025: [20, 4], 2026: [5, 4], 2027: [28, 3],
    2028: [16, 4], 2029: [1, 4], 2030: [21, 4], 2038: [25, 4], 2285: [22, 3] };
  Object.keys(EASTER).forEach(function (y) {
    var d = EASTER[y];
    test('Ostersonntag ' + y + ' ist der ' + d[0] + '.' + d[1] + '.', function () {
      var e = Game.easterSunday(Number(y));
      eq(e.getDate() + '.' + (e.getMonth() + 1), d[0] + '.' + d[1]);
    });
  });
  function seasonOn(y, m, d, h) { return Game.seasonFor(new Date(y, m - 1, d, h === undefined ? 12 : h)); }
  test('Ostern 2026: Palmsonntag 29.03. bis Ostermontag 06.04.', function () {
    eq(seasonOn(2026, 3, 28), 'fruehling', 'Samstag davor');
    eq(seasonOn(2026, 3, 29, 0), 'ostern', 'Palmsonntag 00:00');
    eq(seasonOn(2026, 4, 5), 'ostern', 'Ostersonntag');
    eq(seasonOn(2026, 4, 6, 23), 'ostern', 'Ostermontag 23:00');
    eq(seasonOn(2026, 4, 7, 0), 'fruehling', 'Dienstag danach');
  });
  test('Frühestes Ostern (2285): Palmsonntag 15.03. ist Ostern, 14.03. Winter', function () {
    eq(seasonOn(2285, 3, 14), 'winter'); eq(seasonOn(2285, 3, 15), 'ostern'); eq(seasonOn(2285, 3, 23), 'ostern');
  });
  test('Spätestes Ostern (2038): bis Ostermontag 26.04.', function () {
    eq(seasonOn(2038, 4, 17), 'fruehling'); eq(seasonOn(2038, 4, 18), 'ostern');
    eq(seasonOn(2038, 4, 26), 'ostern'); eq(seasonOn(2038, 4, 27), 'fruehling');
  });
  test('Ostern liegt 2000–2299 immer im Frühling (nie Winter oder Sommer betroffen)', function () {
    for (var y = 2000; y < 2300; y++) {
      var e = Game.easterSunday(y);
      var palm = new Date(y, e.getMonth(), e.getDate() - 7), mon = new Date(y, e.getMonth(), e.getDate() + 1);
      var mdP = (palm.getMonth() + 1) * 100 + palm.getDate(), mdM = (mon.getMonth() + 1) * 100 + mon.getDate();
      ok(mdP >= 315 && mdM <= 531, y + ': ' + mdP + '–' + mdM);
    }
  });


  // ---------- Casino Hold'em: Auswertung ----------
  function hb(spec) { return Holdem.best(hand(spec)); }
  test("Hold'em: beste 5 aus 7 – Flush schlägt Straight", function () {
    eq(hb('2H 7H 9H BH KH 10S 8D').name, 'Flush');
  });
  test("Hold'em: Royal Flush aus 7 Karten", function () { eq(hb('10S BS DS KS AS 2H 3D').cat, Holdem.CAT.ROYAL); });
  test("Hold'em: Straight Flush A-2-3-4-5", function () {
    var b = hb('AD 2D 3D 4D 5D KS KH');
    eq(b.cat, Holdem.CAT.STRAIGHT_FLUSH); eq(b.rank[1], 5);
  });
  test("Hold'em: Straight A-2-3-4-5 ist der niedrigste Straight", function () {
    eq(Holdem.compareRank(hb('AS 2H 3D 4C 5S 9H BD').rank, hb('2S 3H 4D 5C 6S 9H BD').rank), -1);
  });
  test("Hold'em: D-K-A-2-3 ist kein Straight", function () { eq(hb('DS KH AD 2C 3S 7H 8C').cat, Holdem.CAT.HIGH); });
  test("Hold'em: zwei Drillinge ergeben Full House", function () {
    var b = hb('9S 9H 9D 4C 4S 4H 2D');
    eq(b.cat, Holdem.CAT.FULL_HOUSE); eq(b.rank.slice(1).join(), '9,4');
  });
  test("Hold'em: drei Paare – höchste zwei zählen, bester Kicker", function () {
    var b = hb('KS KH 8D 8C 3S 3H AD');
    eq(b.cat, Holdem.CAT.TWO_PAIR); eq(b.rank.slice(1).join(), '13,8,14');
  });
  test("Hold'em: gleiches Paar, Kicker entscheidet", function () {
    eq(Holdem.compareRank(Holdem.rank5(hand('AS AH KD 7C 3S')), Holdem.rank5(hand('AD AC DD 7H 3D'))), 1);
  });
  test("Hold'em: gleiche Hand ist Gleichstand", function () {
    eq(Holdem.compareRank(Holdem.rank5(hand('AS AH KD 7C 3S')), Holdem.rank5(hand('AD AC KH 7H 3D'))), 0);
  });
  test("Hold'em: Flush-Vergleich über alle 5 Karten", function () {
    eq(Holdem.compareRank(Holdem.rank5(hand('AH KH 9H 6H 3H')), Holdem.rank5(hand('AS KS 9S 6S 2S'))), 1);
  });
  test("Hold'em: idx zeigt die 5 verwendeten Karten", function () {
    var cards = hand('2C 7H 9H BH KH 10S 3H');
    var b = Holdem.best(cards);
    eq(b.idx.map(function (i) { return cards[i].s; }).join(''), 'HHHHH');
  });
  test("Hold'em: Dealer qualifiziert ab Paar Vieren", function () {
    ok(!Holdem.qualifies(Holdem.rank5(hand('3S 3H KD 9C 7S'))), 'Paar Dreien');
    ok(Holdem.qualifies(Holdem.rank5(hand('4S 4H KD 9C 7S'))), 'Paar Vieren');
    ok(!Holdem.qualifies(Holdem.rank5(hand('AS KH DD 9C 7S'))), 'Ass hoch');
    ok(Holdem.qualifies(Holdem.rank5(hand('2S 2H 3D 3C 7S'))), 'Two Pair klein');
  });
  test("Hold'em: Ante-Tabelle", function () {
    var C = Holdem.CAT;
    eq(Holdem.anteMult(C.ROYAL), 100); eq(Holdem.anteMult(C.STRAIGHT_FLUSH), 20); eq(Holdem.anteMult(C.QUADS), 10);
    eq(Holdem.anteMult(C.FULL_HOUSE), 3); eq(Holdem.anteMult(C.FLUSH), 2);
    eq(Holdem.anteMult(C.STRAIGHT), 1); eq(Holdem.anteMult(C.PAIR), 1); eq(Holdem.anteMult(C.HIGH), 1);
  });

  // ---------- Casino Hold'em: Auszahlung (Ante 2, Call 4) ----------
  test("Hold'em: Dealer nicht qualifiziert → Ante laut Tabelle, Call zurück", function () {
    // Spieler Flush (2:1), Dealer nur Paar Dreien
    var r = Holdem.settle(hand('AH 2H'), hand('3S 3C'), hand('5H 9H KH 7D BC'), 2);
    eq(r.outcome, 'noqualify'); eq(r.ret, 2 + 2 * 2 + 4);
  });
  test("Hold'em: Dealer nicht qualifiziert, Spieler schwächer → trotzdem Ante 1:1", function () {
    var r = Holdem.settle(hand('2C 6D'), hand('AS 3C'), hand('5H 9H KH 7D BC'), 2);
    eq(r.outcome, 'noqualify'); eq(r.ret, 2 + 2 + 4);
  });
  test("Hold'em: Spieler gewinnt → Ante laut Tabelle + Call 1:1", function () {
    // Spieler Full House (3:1), Dealer Paar Könige
    var r = Holdem.settle(hand('9S 9D'), hand('KS 2C'), hand('9H 4D 4C KH 7S'), 2);
    eq(r.outcome, 'win'); eq(r.ret, 2 + 6 + 8);
  });
  test("Hold'em: Gleichstand → Einsätze zurück", function () {
    // Beide spielen das Board (Straight 5–9)
    var r = Holdem.settle(hand('2C 3D'), hand('2S 3H'), hand('5H 6C 7D 8S 9H'), 2);
    eq(r.outcome, 'tie'); eq(r.ret, 6);
  });
  test("Hold'em: Dealer gewinnt → alles verloren", function () {
    var r = Holdem.settle(hand('5S 6D'), hand('AS AD'), hand('2H 9C BD KS 3H'), 2);
    eq(r.outcome, 'lose'); eq(r.ret, 0);
  });
  test("Hold'em: Royal Flush mit Ante 5 zahlt 500 + Ante + Call doppelt", function () {
    var r = Holdem.settle(hand('AS KS'), hand('2C 2D'), hand('DS BS 10S 2H 7C'), 5);
    eq(r.outcome, 'win'); eq(r.ret, 5 + 500 + 20);
  });

  // ---------- Casino Hold'em: Spielablauf ----------
  test("Hold'em: Startzustand und getrennte Credits", function () {
    var h = Holdem.newState();
    eq(h.credits, 100); eq(h.ante, 1); eq(h.phase, 'idle');
  });
  test("Hold'em: Deal zieht Ante ab, 2+2+5 Karten, alle verschieden", function () {
    var h = Holdem.deal(Holdem.betOne(Holdem.newState()), rand0);
    eq(h.credits, 98); eq(h.phase, 'flop');
    eq(h.player.length + h.dealer.length + h.board.length, 9);
    var seen = {};
    h.player.concat(h.dealer, h.board).forEach(function (c) { seen[c.r + c.s] = true; });
    eq(Object.keys(seen).length, 9);
  });
  test("Hold'em: Fold verliert nur den Ante", function () {
    var h = Holdem.fold(Holdem.deal(Holdem.newState(), rand0));
    eq(h.credits, 99); eq(h.phase, 'result'); eq(h.result.outcome, 'fold');
  });
  test("Hold'em: Call zieht 2 × Ante ab und schreibt Rückzahlung gut", function () {
    var s = Holdem.newState(); s.ante = 3;
    var d = Holdem.deal(s, rand0);
    var r = Holdem.call(d);
    var exp = Holdem.settle(d.player, d.dealer, d.board, 3).ret;
    eq(r.credits, 100 - 9 + exp); eq(r.result.ret, exp);
  });
  test("Hold'em: während Flop kein Bet-Wechsel, kein neuer Deal", function () {
    var d = Holdem.deal(Holdem.newState(), rand0);
    ok(Holdem.betOne(d) === d); ok(Holdem.deal(d, rand0) === d); ok(Holdem.maxBet(d, rand0) === d);
    ok(Holdem.call(Holdem.newState()).phase === 'idle');
  });
  test("Hold'em: Runde nur mit 3 × Ante Credits", function () {
    var s = Holdem.newState(); s.credits = 8; s.ante = 3;
    var d = Holdem.deal(s, rand0);
    eq(d.ante, 2, 'Ante auf 2 gesenkt'); eq(d.credits, 6);
    var t = Holdem.newState(); t.credits = 2;
    ok(Holdem.isBroke(t)); ok(Holdem.deal(t, rand0) === t);
  });
  test("Hold'em: Max Bet setzt höchstmöglichen Ante", function () {
    eq(Holdem.maxBet(Holdem.newState(), rand0).ante, 5);
    var s = Holdem.newState(); s.credits = 10;
    eq(Holdem.maxBet(s, rand0).ante, 3);
  });
  test("Hold'em: Bet One zählt 1→5→1 und beachtet Credits", function () {
    var s = Holdem.newState(), seq = [];
    for (var i = 0; i < 6; i++) { s = Holdem.betOne(s); seq.push(s.ante); }
    eq(seq.join(), '2,3,4,5,1,2');
    var t = Holdem.newState(); t.credits = 7; t.ante = 2;
    eq(Holdem.betOne(t).ante, 1);
  });
  test("Hold'em: laufende Runde übersteht Speichern und Laden", function () {
    var d = Holdem.deal(Holdem.newState(), rand0);
    var r = Holdem.restore(JSON.parse(JSON.stringify(d)));
    eq(JSON.stringify(r), JSON.stringify(d));
    eq(JSON.stringify(Holdem.call(r)), JSON.stringify(Holdem.call(d)));
  });
  test("Hold'em: kaputte Daten ergeben frischen Zustand", function () {
    eq(Holdem.restore(null).credits, 100);
    var d = Holdem.deal(Holdem.newState(250), rand0); d.board[0] = d.player[0];
    var r = Holdem.restore(JSON.parse(JSON.stringify(d)));
    eq(r.phase, 'idle'); eq(r.highscore, 250);
  });

  // ---------- Ausgabe ----------
  var failed = results.filter(function (r) { return !r.ok; });
  var summary = (results.length - failed.length) + ' von ' + results.length + ' Tests bestanden';
  if (isNode) {
    failed.forEach(function (r) { console.log('FEHLER  ' + r.name + '\n        ' + r.err); });
    console.log(summary);
    if (failed.length) process.exitCode = 1;
  } else {
    var out = document.getElementById('results');
    document.getElementById('summary').textContent = summary;
    document.getElementById('summary').className = failed.length ? 'bad' : 'good';
    results.forEach(function (r) {
      var li = document.createElement('li');
      li.className = r.ok ? 'good' : 'bad';
      li.textContent = (r.ok ? '✓ ' : '✗ ') + r.name + (r.ok ? '' : ' – ' + r.err);
      out.appendChild(li);
    });
  }
})();
