// ui.js — screens, input, board rendering, result/replay/share wiring.
// Fixes applied from Astra review: reconstruct finished run from storage (#1),
// no dead-end after finishing (#4), synchronous scoring (#6), integer-coerced
// stats into innerHTML (#7), canonical public URL in shares (#8), selectable
// clipboard fallback (#10).
(function (global) {
  'use strict';
  var DB = global.DB;
  var P = DB.palette, S = DB.store, SH = DB.share, R = DB.replay;

  // Canonical public URL for shares (never leak file:// or LAN paths — review #8).
  // Update this when the real domain is live.
  var PUBLIC_URL = 'https://dailybloom.day';

  var state = {
    dateKey: null,
    game: null,
    current: [],       // in-progress guess (array of palette ids, length <= 4)
    scoredToday: false // has today's scored run already finished?
  };

  function $(sel) { return global.document.querySelector(sel); }
  function el(tag, cls, txt) {
    var e = global.document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  // Integer-coerce any stored value before it touches innerHTML (review #7 XSS sink).
  function num(x) { var n = parseInt(x, 10); return isFinite(n) ? n : 0; }
  function show(screenId) {
    ['home', 'play', 'result', 'replay'].forEach(function (s) {
      var e = $('#screen-' + s);
      if (e) e.classList.toggle('active', s === screenId);
    });
  }

  // ---- init ----
  function init() {
    state.dateKey = DB.prng.utcDateKey();
    var game = new DB.game.DayGame(state.dateKey);
    var today = S.getToday(state.dateKey);

    if (today) {
      // Today's scored run exists. Mark scored REGARDLESS of whether guess data is
      // present (re-review MED #3: a legacy record from before guess-persistence still
      // counts as finished — never hand the player a dead, playable board).
      state.scoredToday = true;
      if (today.guesses && today.guesses.length) {
        today.guesses.forEach(function (g) { game.submit(g.guess); });
      }
    } else {
      // Resume an in-progress (unfinished) run for today.
      var prog = S.loadProgress(state.dateKey);
      if (prog && prog.guesses && prog.guesses.length) {
        prog.guesses.forEach(function (g) { game.submit(g); });
      }
      state.scoredToday = false;
    }
    state.game = game;

    renderHeader();
    if (state.scoredToday) {
      renderResult(today, true);
      show('result');
    } else if (game.solved || game.failed) {
      // Resumed a finished-but-unrecorded run (edge): record + show result.
      recordAndShowResult();
    } else {
      renderHome();
      show('home');
    }
    wireStatic();
  }

  function renderHeader() {
    var g = state.game;
    $('#hdr-day').textContent = 'Daily Bloom #' + g.dayNumber;
    var stats = S.getStats();
    $('#hdr-streak').textContent = '🔥 ' + num(stats.streak);
    $('#hdr-perfect').textContent = '🌸 ' + num(stats.perfectCount);
  }

  // ---- home ----
  function renderHome() {
    var g = state.game;
    $('#home-title').textContent = "Today's Bloom";
    $('#home-day').textContent = '#' + g.dayNumber + ' · ' + g.dateKey;
    var stats = S.getStats();
    $('#home-stats').innerHTML =
      '<div class="stat"><span class="stat-n">🔥 ' + num(stats.streak) + '</span><span class="stat-l">streak</span></div>' +
      '<div class="stat"><span class="stat-n">🌸 ' + num(stats.perfectCount) + '</span><span class="stat-l">perfect</span></div>' +
      '<div class="stat"><span class="stat-n">' + num(stats.totalPlayed) + '</span><span class="stat-l">played</span></div>';
    // Decorative teaser (NOT today's code — no spoiler).
    var teaser = $('#home-teaser');
    teaser.innerHTML = '';
    R.renderBloom(teaser, decoBloom());
    teaser.classList.add('blurred');
    // Dynamic button: never offer a dead board after today is scored (review #4).
    $('#btn-play').textContent = state.scoredToday ? 'View today’s result' : "Play today's bloom";
  }

  // A fixed decorative bloom for the home teaser (deterministic, not date-seeded).
  function decoBloom() {
    var rng = DB.prng.mulberry32(1234567);
    return P.generateBloom([0, 3, 4, 5], rng);
  }

  // ---- play ----
  function startPlay() {
    state.current = [];
    renderPlay();
    show('play');
  }

  function renderPlay() {
    var g = state.game;
    $('#play-day').textContent = '#' + g.dayNumber;
    renderBoard();
    renderPalette();
    $('#play-msg').textContent = '';
    updateSubmit();
  }

  function renderBoard() {
    var g = state.game;
    var board = $('#board');
    board.innerHTML = '';
    for (var r = 0; r < g.maxTries; r++) {
      var row = el('div', 'row');
      var rec = g.guesses[r];
      for (var c = 0; c < P.CODE_LEN; c++) {
        var cell = el('div', 'cell');
        if (rec) {
          cell.style.background = P.PALETTE[rec.guess[c]].hex;
          cell.classList.add('filled');
        } else if (r === g.guesses.length) {
          cell.classList.add('current');
          if (state.current[c] != null) {
            cell.style.background = P.PALETTE[state.current[c]].hex;
            cell.classList.add('filled');
          }
        } else {
          cell.classList.add('empty');
        }
        row.appendChild(cell);
      }
      var fb = el('div', 'fb');
      if (rec) {
        fb.innerHTML = '<span class="exact">●' + num(rec.exact) + '</span> <span class="mis">◐' + num(rec.misplaced) + '</span>';
      }
      row.appendChild(fb);
      board.appendChild(row);
    }
  }

  function renderPalette() {
    var pal = $('#palette');
    pal.innerHTML = '';
    P.PALETTE.forEach(function (col) {
      var b = el('button', 'swatch');
      b.style.background = col.hex;
      b.title = col.name;
      b.setAttribute('aria-label', col.name);
      b.addEventListener('click', function () { addColor(col.id); });
      pal.appendChild(b);
    });
  }

  function addColor(id) {
    if (state.game.solved || state.game.failed) return;
    if (state.current.length >= P.CODE_LEN) return;
    state.current.push(id);
    renderBoard();
    updateSubmit();
  }
  function clearFrom(idx) {
    state.current = state.current.slice(0, idx);
    renderBoard();
    updateSubmit();
  }

  function updateSubmit() {
    var btn = $('#btn-submit');
    btn.disabled = state.current.length !== P.CODE_LEN;
    btn.classList.toggle('ready', state.current.length === P.CODE_LEN);
  }

  function submitGuess() {
    var g = state.game;
    if (state.current.length !== P.CODE_LEN) return;
    var res = g.submit(state.current);
    if (!res.ok) return;
    state.current = [];
    S.saveProgress(state.dateKey, g);
    renderBoard();
    updateSubmit();
    if (g.solved || g.failed) {
      // Record SYNCHRONOUSLY so closing the page during the transition delay can
      // never lose a finished run. recordRun is idempotent for the same day and
      // rejects stale/out-of-order dates, so calling it unconditionally is safe.
      S.recordRun(state.dateKey, g.solved, g.triesUsed(), g.isPerfect(), g.guesses);
      state.scoredToday = true;
      // ONE authoritative snapshot drives the message, result, replay and share, so a
      // multi-tab finish can't show one outcome and share another (re-review MED #1).
      // We deliberately do NOT delete progress here: stale progress is harmless (init
      // prefers the stored `today` record and loadProgress is date-gated), which also
      // removes the cross-tab read-check-delete race (re-review MED #2).
      var snap = S.getToday(state.dateKey);
      if (snap && snap.guesses && snap.guesses.length) {
        var fresh = new DB.game.DayGame(state.dateKey);
        snap.guesses.forEach(function (r) { fresh.submit(r.guess); });
        state.game = fresh;  // replay/share now derive from the authoritative run
      }
      var solvedNow = snap ? !!snap.solved : !!g.solved;
      $('#play-msg').textContent = solvedNow ? '🌸 Bloomed!' : '🥀 The bloom is revealed…';
      setTimeout(function () {
        renderResult(snap || summaryFromGame(), false);  // same snapshot, no re-read
        show('result');
        renderHeader();
      }, 900);
    }
  }

  function summaryFromGame() {
    var g = state.game;
    return { solved: g.solved, tries: g.triesUsed(), perfect: g.isPerfect(), guesses: g.guesses };
  }

  function recordAndShowResult() {
    var g = state.game;
    if (!S.getToday(state.dateKey)) {
      S.recordRun(state.dateKey, g.solved, g.triesUsed(), g.isPerfect(), g.guesses);
    }
    state.scoredToday = true;
    renderResult(S.getToday(state.dateKey) || summaryFromGame(), false);
    show('result');
    renderHeader();
  }

  // ---- result ----
  function renderResult(today, alreadyScored) {
    var g = state.game;
    $('#res-title').textContent = today.solved
      ? (today.perfect ? '🌸 PERFECT' : '🌸 Solved')
      : '🥀 Revealed';
    $('#res-title').classList.toggle('perfect', !!today.perfect);
    $('#res-sub').textContent = today.solved
      ? 'Bloomed in ' + num(today.tries) + '/' + g.maxTries + ' tries'
      : 'You saw today’s bloom. Back tomorrow for another.';

    var grid = $('#res-bloom');
    grid.innerHTML = '';
    grid.classList.remove('bloom-reveal');
    R.renderBloom(grid, g.bloom);
    requestAnimationFrame(function () { grid.classList.add('bloom-reveal'); });

    var stats = S.getStats();
    $('#res-stats').innerHTML =
      '<div class="stat"><span class="stat-n">🔥 ' + num(stats.streak) + '</span><span class="stat-l">streak</span></div>' +
      '<div class="stat"><span class="stat-n">🌸 ' + num(stats.perfectCount) + '</span><span class="stat-l">perfect</span></div>';

    $('#res-share-note').textContent = '';
    hideFallback();
    $('#res-note').textContent = alreadyScored
      ? 'You already played today. Share your grid or watch it back.'
      : '';
  }

  function doShare() {
    var g = state.game;
    var stats = S.getStats();
    var text = SH.buildShareText(g, {
      solved: g.solved, tries: g.triesUsed(), perfect: g.isPerfect(),
      dayNumber: g.dayNumber, streak: num(stats.streak)
    }, PUBLIC_URL);
    SH.shareOrCopy(text, 'Daily Bloom #' + g.dayNumber).then(function (how) {
      if (how === 'copied') { $('#res-share-note').textContent = 'Copied — paste it anywhere!'; hideFallback(); }
      else if (how === 'shared') { $('#res-share-note').textContent = 'Shared!'; hideFallback(); }
      else { showFallback(text); }  // review #10: selectable fallback, not a dead message
    });
  }

  function showFallback(text) {
    var fb = $('#share-fallback');
    if (fb) { fb.value = text; fb.style.display = 'block'; }
    $('#res-share-note').textContent = 'Copy blocked — select & copy the text below:';
  }
  function hideFallback() {
    var fb = $('#share-fallback');
    if (fb) { fb.style.display = 'none'; fb.value = ''; }
  }

  function doSaveImage() {
    var g = state.game;
    var stats = S.getStats();
    try {
      DB.shareImage.downloadPNG(g, {
        solved: g.solved, tries: g.triesUsed(), perfect: g.isPerfect(), streak: num(stats.streak)
      }, 'daily-bloom-' + g.dayNumber + '.png', { url: PUBLIC_URL });
      $('#res-share-note').textContent = 'Image saved — attach it to your post! 🖼';
    } catch (e) {
      $('#res-share-note').textContent = 'Image export failed: ' + (e && e.message ? e.message : e);
    }
  }

  function doReplay() {
    var g = state.game;
    var stats = S.getStats();
    var rep = R.fromGame(g, { streak: num(stats.streak) });
    show('replay');
    var box = $('#replay-box');
    box.innerHTML = '';
    state._replayHandle = R.play(box, rep, { stepMs: 650 });
  }

  function goHome() {
    if (state._replayHandle) { state._replayHandle.stop(); state._replayHandle = null; }
    renderHome();
    show('home');
  }

  // ---- first-time tutorial ----
  var TUTORIAL_KEY = 'db-tutorial-seen';
  function tutorialSeen() {
    try { return global.localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; }
  }
  function markTutorialSeen() {
    try { global.localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* private mode */ }
  }
  function showTutorial(after) {
    var ov = $('#tutorial-overlay');
    if (!ov) { if (after) after(); return; }
    ov.style.display = 'flex';
    var ok = $('#btn-tutorial-ok');
    var handler = function () {
      ok.removeEventListener('click', handler);
      ov.style.display = 'none';
      markTutorialSeen();
      if (after) after();
    };
    ok.addEventListener('click', handler);
  }

  // ---- static wiring ----
  function wireStatic() {
    $('#btn-play').addEventListener('click', function () {
      if (state.scoredToday) {
        // Show the reconstructed result, never a dead board (review #4).
        renderResult(S.getToday(state.dateKey) || summaryFromGame(), true);
        show('result');
      } else if (!tutorialSeen()) {
        // First time: teach the mechanic before dropping them into a bare grid.
        showTutorial(function () { startPlay(); });
      } else {
        startPlay();
      }
    });
    $('#btn-submit').addEventListener('click', submitGuess);
    $('#btn-share').addEventListener('click', doShare);
    $('#btn-image').addEventListener('click', doSaveImage);
    $('#btn-replay').addEventListener('click', doReplay);
    $('#btn-home').addEventListener('click', goHome);
    $('#btn-replay-home').addEventListener('click', goHome);
    // tap a filled cell in the current row to clear from there
    $('#board').addEventListener('click', function (ev) {
      var cell = ev.target.closest('.cell.current.filled');
      if (!cell) return;
      var row = cell.parentElement;
      var cells = Array.prototype.slice.call(row.querySelectorAll('.cell'));
      var idx = cells.indexOf(cell);
      if (idx >= 0) clearFrom(idx);
    });
    // keyboard: 1-6 pick color, backspace clears, enter submits
    global.document.addEventListener('keydown', function (ev) {
      if (!$('#screen-play').classList.contains('active')) return;
      if (ev.key >= '1' && ev.key <= '6') { addColor(parseInt(ev.key, 10) - 1); }
      else if (ev.key === 'Backspace') { clearFrom(Math.max(0, state.current.length - 1)); }
      else if (ev.key === 'Enter') { submitGuess(); }
    });
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init);
  } else { init(); }

  global.DB = global.DB || {};
  global.DB.ui = { init: init };
})(typeof window !== 'undefined' ? window : globalThis);