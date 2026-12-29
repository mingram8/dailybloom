// store.js — localStorage persistence: streak, perfect count, today's scored run.
// Zero-friction: no accounts. All local. Degrades gracefully if storage is blocked.
(function (global) {
  'use strict';

  var KEY = 'dailybloom.v1';

  function read() {
    try {
      var raw = global.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function write(obj) {
    try { global.localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) { /* private mode etc. */ }
  }

  function defaults() {
    return { streak: 0, lastPlayed: null, perfectCount: 0, totalPlayed: 0, today: null };
  }

  // today record: { dateKey, solved, tries, perfect } — the SCORED run of the day.
  function getToday(dateKey) {
    var s = read();
    if (!s.today || s.today.dateKey !== dateKey) return null;
    return s.today;
  }

  // Record a finished run. Streak logic:
  //  - first scored finish of a NEW day: update streak (consecutive? +1 : reset to 1)
  //  - same day: never double-counts (today record is keyed by dateKey)
  //  - a missed day (gap>1) or an out-of-order/stale write resets/ignores.
  // `guesses` = the full guess list (saved so replay + share can be reconstructed
  // after a reload — the scored run must carry everything it advertises).
  function recordRun(dateKey, solved, tries, perfect, guesses) {
    var s = read();
    var d = defaults();
    for (var k in d) if (s[k] === undefined) s[k] = d[k];

    // Out-of-order guard: if the stored record is for a NEWER date, ignore this
    // stale write (e.g. a tab left open across UTC midnight finishing yesterday's
    // puzzle after today was already recorded elsewhere). Never clobber newer data.
    if (s.today && s.today.dateKey && dayGap(s.today.dateKey, dateKey) < 0) {
      return s;
    }

    var isNewDay = (s.today == null || s.today.dateKey !== dateKey);
    if (isNewDay) {
      if (s.lastPlayed) {
        var gap = dayGap(s.lastPlayed, dateKey);
        s.streak = (gap === 1) ? (s.streak || 0) + 1 : 1;  // consecutive +1; skip/back reset
      } else {
        s.streak = 1;
      }
      s.totalPlayed = (s.totalPlayed || 0) + 1;
      s.today = {
        dateKey: dateKey,
        solved: !!solved,
        tries: tries,
        perfect: !!perfect,
        guesses: (guesses || []).map(function (g) {
          // persist timing too (re-review MED #6): the record carries inputs + feedback
          // + ts. Replay normalizes to a consistent watchable pace, but the session
          // timing is preserved in the stored run.
          return { guess: g.guess.slice(), exact: g.exact, misplaced: g.misplaced, ts: g.ts };
        })
      };
      s.lastPlayed = dateKey;  // a day counts as played once you finish (solve or fail)
      if (perfect) s.perfectCount = (s.perfectCount || 0) + 1;
    }
    write(s);
    return s;
  }

  function dayGap(a, b) {
    var da = Date.parse(a + 'T00:00:00Z'), db = Date.parse(b + 'T00:00:00Z');
    return Math.round((db - da) / 86400000);
  }

  function getStats() {
    var s = read(); var d = defaults();
    for (var k in d) if (s[k] === undefined) s[k] = d[k];
    return s;
  }

  // --- In-progress persistence (survives a mid-game reload) ---
  var PKEY = 'dailybloom.progress.v1';
  function readProg() {
    try { var raw = global.localStorage.getItem(PKEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function saveProgress(dateKey, game) {
    try {
      global.localStorage.setItem(PKEY, JSON.stringify({
        dateKey: dateKey,
        guesses: game.guesses.map(function (g) { return g.guess; }),
        solved: game.solved, failed: game.failed
      }));
    } catch (e) {}
  }
  function loadProgress(dateKey) {
    var p = readProg();
    if (p && p.dateKey === dateKey) return p;
    return null;
  }
  function clearProgress(dateKey) {
    // Only clear progress for the date being finished (re-review MED #5): never delete
    // another tab's newer progress for a different date. Requires a matching dateKey.
    try {
      var p = readProg();
      if (p && dateKey && p.dateKey === dateKey) global.localStorage.removeItem(PKEY);
    } catch (e) {}
  }

  global.DB = global.DB || {};
  global.DB.store = {
    getToday: getToday,
    recordRun: recordRun,
    getStats: getStats,
    saveProgress: saveProgress,
    loadProgress: loadProgress,
    clearProgress: clearProgress,
    _dayGap: dayGap,
    _read: read, _write: write, _KEY: KEY
  };
})(typeof window !== 'undefined' ? window : globalThis);