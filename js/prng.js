// prng.js — deterministic date-seeded randomness. No deps. Works from file://.
// Seed = UTC date string -> string hash -> mulberry32 stream. Same date = same game worldwide.
(function (global) {
  'use strict';

  // cyrb128-style string hash -> 32-bit int (stable across runs/browsers)
  function hashString(str) {
    var h1 = 1779033703 ^ str.length;
    var h2 = 3144134277 ^ str.length;
    var h3 = 1013904242 ^ str.length;
    var h4 = 2773480762 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      var k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return (h1 ^ h2 ^ h3 ^ h4) >>> 0;
  }

  // mulberry32: fast, good-quality 32-bit PRNG. Returns a function -> [0,1).
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // UTC date key, e.g. "2026-12-29". Everyone worldwide shares the same daily puzzle.
  function utcDateKey(d) {
    d = d || new Date();
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  // Day number for display: days since a fixed epoch (2026-01-01). Stable + shareable.
  var EPOCH = '2026-01-01';
  function dayNumber(dateKey) {
    var a = Date.parse(dateKey + 'T00:00:00Z');
    var b = Date.parse(EPOCH + 'T00:00:00Z');
    return Math.floor((a - b) / 86400000) + 1;
  }

  // Build a seeded RNG for a given date key.
  function rngForDate(dateKey) {
    return mulberry32(hashString('dailybloom:' + dateKey));
  }

  // Convenience helpers off an rng function.
  function randInt(rng, n) { return Math.floor(rng() * n); }
  function pick(rng, arr) { return arr[randInt(rng, arr.length)]; }
  function shuffle(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(rng, i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  global.DB = global.DB || {};
  global.DB.prng = {
    hashString: hashString,
    mulberry32: mulberry32,
    utcDateKey: utcDateKey,
    dayNumber: dayNumber,
    rngForDate: rngForDate,
    randInt: randInt,
    pick: pick,
    shuffle: shuffle
  };
})(typeof window !== 'undefined' ? window : globalThis);