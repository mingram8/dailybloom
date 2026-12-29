// ui.js — screens, input, scene/draw-grid rendering, result/replay/share wiring.
// v2 (Mitch's redesign): the play screen shows the daily SCENE (bigger image) with a
// highlighted box, and a drawing grid where the player reproduces what's in that box.
// The goal is self-evident — you SEE the image and the box. No manual needed.
// Carries forward the Astra-review fixes: reconstruct finished run from storage, no
// dead-end after finishing, synchronous scoring, integer-coerced stats, canonical URL,
// selectable clipboard fallback.
(function (global) {
  'use strict';
  var DB = global.DB;
  var P = DB.palette, S = DB.store, SH = DB.share, R = DB.replay, SC = DB.scene;

  // Canonical public URL for shares (never leak file:// or LAN paths — review #8).
  var PUBLIC_URL = 'https://dailybloom.day';

  var state = {
    dateKey: null,
    game: null,
    drawing: [],        // in-progress drawing (array of palette ids, length <= codeLen)
    scoredToday: false
  };

  function $(sel) { return global.document.querySelector(sel); }
  function el(tag, cls, txt) {
    var e = global.document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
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
      state.scoredToday = true;
      if (today.guesses && today.guesses.length) {
        today.guesses.forEach(function (g) { game.submit(g.guess); });
      }
    } else {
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
    // Teaser: the daily scene, blurred (no spoiler — the box contents stay hidden).
    var teaser = $('#home-teaser');
    teaser.innerHTML = '';
    renderSceneInto(teaser, g.scene, false);
    teaser.classList.add('blurred');
    $('#btn-play').textContent = state.scoredToday ? 'View today’s result' : "Play today's bloom";
  }

  // Render the scene grid into a container. If highlightBox, outline the target box.
  function renderSceneInto(container, scene, highlightBox) {
    container.innerHTML = '';
    var N = scene.N;
    container.style.gridTemplateColumns = 'repeat(' + N + ', 1fr)';
    var bx = scene.box.x, by = scene.box.y, bn = scene.box.n;
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var c = el('div', 'sc');
        c.style.background = P.PALETTE[scene.grid[y][x]].hex;
        if (highlightBox && x >= bx && x < bx + bn && y >= by && y < by + bn) {
          c.classList.add('box');
        }
        container.appendChild(c);
      }
    }
  }

  // ---- play ----
  function startPlay() {
    state.drawing = [];
    renderPlay();
    show('play');
  }

  function renderPlay() {
    var g = state.game;
    $('#play-day').textContent = '#' + g.dayNumber;
    renderScene();
    renderDrawGrid();
    renderPalette();
    $('#play-msg').textContent = '';
    updateSubmit();
  }

  // The bigger image with the target box highlighted — the "what to draw" reference.
  function renderScene() {
    var scene = $('#scene');
    renderSceneInto(scene, state.game.scene, true);
  }

  // The player's drawing grid (boxN x boxN). Filled cells show the chosen color.
  // Built once per play; paintCell/clearCell update cells in place (no full rebuild)
  // so rapid tapping doesn't thrash the DOM.
  function renderDrawGrid() {
    var g = state.game;
    var grid = $('#draw-grid');
    grid.innerHTML = '';
    var n = g.boxN;
    grid.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
    for (var i = 0; i < n * n; i++) {
      var cell = el('div', 'dc');
      cell.dataset.idx = i;
      grid.appendChild(cell);
    }
    syncDrawGrid();
  }
  // Update each cell's appearance from state.drawing without rebuilding.
  function syncDrawGrid() {
    var cells = $('#draw-grid').children;
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      if (state.drawing[i] != null) {
        cell.style.background = P.PALETTE[state.drawing[i]].hex;
        cell.classList.add('filled');
      } else {
        cell.style.background = '';
        cell.classList.remove('filled');
      }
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
      b.addEventListener('click', function () { pickColor(col.id); });
      pal.appendChild(b);
    });
  }

  // Selected-color model: tapping a swatch selects it; tapping a grid cell paints it.
  var selectedColor = 0;
  function pickColor(id) {
    selectedColor = id;
    // visual feedback: mark the selected swatch
    var pal = $('#palette');
    Array.prototype.forEach.call(pal.children, function (b, i) {
      b.style.outline = (i === id) ? '3px solid #fff' : '';
    });
  }

  function paintCell(idx) {
    if (state.game.solved || state.game.failed) return;
    if (idx < 0 || idx >= state.game.codeLen) return;
    state.drawing[idx] = selectedColor;
    syncDrawGrid();
    updateSubmit();
  }
  function clearCell(idx) {
    if (state.game.solved || state.game.failed) return;
    state.drawing[idx] = null;
    syncDrawGrid();
    updateSubmit();
  }

  function updateSubmit() {
    var btn = $('#btn-submit');
    var full = state.drawing.length === state.game.codeLen &&
      state.drawing.every(function (v) { return v != null; });
    btn.disabled = !full;
    btn.classList.toggle('ready', full);
  }

  function submitGuess() {
    var g = state.game;
    var full = state.drawing.length === g.codeLen &&
      state.drawing.every(function (v) { return v != null; });
    if (!full) return;
    var res = g.submit(state.drawing.slice());
    if (!res.ok) return;
    state.drawing = [];
    S.saveProgress(state.dateKey, g);
    syncDrawGrid();
    updateSubmit();
    // Show feedback for this attempt so the player knows how close they were.
    var triesLeft = g.maxTries - g.triesUsed();
    if (g.solved || g.failed) {
      S.recordRun(state.dateKey, g.solved, g.triesUsed(), g.isPerfect(), g.guesses);
      state.scoredToday = true;
      var snap = S.getToday(state.dateKey);
      if (snap && snap.guesses && snap.guesses.length) {
        var fresh = new DB.game.DayGame(state.dateKey);
        snap.guesses.forEach(function (r) { fresh.submit(r.guess); });
        state.game = fresh;
      }
      var solvedNow = snap ? !!snap.solved : !!g.solved;
      $('#play-msg').textContent = solvedNow ? '🌸 Bloomed!' : '🥀 The bloom is revealed…';
      setTimeout(function () {
        renderResult(snap || summaryFromGame(), false);
        show('result');
        renderHeader();
      }, 900);
    } else {
      // Not solved yet — tell them how close and how many tries remain.
      $('#play-msg').innerHTML =
        '<span class="exact">●' + num(res.exact) + '</span> exact &nbsp; ' +
        '<span class="mis">◐' + num(res.misplaced) + '</span> misplaced &nbsp;·&nbsp; ' +
        num(triesLeft) + ' tr' + (triesLeft === 1 ? 'y' : 'ies') + ' left';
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

    // Reveal: the scene with the box contents shown as the answer grid.
    var grid = $('#res-bloom');
    grid.innerHTML = '';
    grid.classList.remove('bloom-reveal');
    renderAnswerGrid(grid, g);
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

  // The answer: the box contents as a boxN x boxN grid (what the player should have drawn).
  function renderAnswerGrid(container, g) {
    var target = g.targetGrid();
    var n = target.length;
    container.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
    container.style.width = '176px';
    container.style.height = '176px';
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var c = el('div', 'bloom-cell');
        c.style.background = P.PALETTE[target[y][x]].hex;
        c.classList.add('on');
        container.appendChild(c);
      }
    }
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
      else { showFallback(text); }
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
  var TUTORIAL_KEY = 'db-tutorial-seen-v2';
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
        renderResult(S.getToday(state.dateKey) || summaryFromGame(), true);
        show('result');
      } else if (!tutorialSeen()) {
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
    // tap a drawing cell: paint the selected color; tap a filled cell to clear it
    $('#draw-grid').addEventListener('click', function (ev) {
      var cell = ev.target.closest('.dc');
      if (!cell) return;
      var idx = parseInt(cell.dataset.idx, 10);
      if (isNaN(idx)) return;
      if (state.drawing[idx] != null) { clearCell(idx); }
      else { paintCell(idx); }
    });
    // keyboard: 1-6 pick color, backspace clears last, enter submits
    global.document.addEventListener('keydown', function (ev) {
      if (!$('#screen-play').classList.contains('active')) return;
      if (ev.key >= '1' && ev.key <= '6') { pickColor(parseInt(ev.key, 10) - 1); }
      else if (ev.key === 'Backspace') {
        // clear the last filled cell
        for (var i = state.drawing.length - 1; i >= 0; i--) {
          if (state.drawing[i] != null) { clearCell(i); break; }
        }
      }
      else if (ev.key === 'Enter') { submitGuess(); }
    });
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init);
  } else { init(); }

  global.DB = global.DB || {};
  global.DB.ui = { init: init };
})(typeof window !== 'undefined' ? window : globalThis);
