// replay.js — record a session and play it back (per-cell rows + bloom reveal).
// v3: each guess row is a 4x4 grid of green/red cells using the stored cells array,
// then the completed 16x16 scene (box filled from target) and a result stamp.
(function (global) {
  'use strict';

  // A replay is the ordered guess records + the final answer + scene + meta.
  function fromGame(game, meta) {
    return {
      dateKey: game.dateKey,
      dayNumber: game.dayNumber,
      guesses: game.guesses.map(function (g) {
        var rec = { guess: g.guess.slice(), cells: g.cells ? g.cells.slice() : [] };
        if (g.perfect !== undefined) rec.perfect = g.perfect;
        return rec;
      }),
      solved: game.solved,
      target: game.targetGrid().map(function (row) { return row.slice(); }),
      scene: game.scene,
      meta: meta || {}
    };
  }

  // Player: renders the replay into a container, step by step.
  // container: DOM element. opts: { stepMs (default 700), onDone }. Returns { stop() }.
  function play(container, replay, opts) {
    opts = opts || {};
    var stepMs = (opts.stepMs != null) ? opts.stepMs : 700;
    var stopped = false;
    var timers = [];
    var rafs = [];
    container.innerHTML = '';

    var board = el('div', 'replay-board');
    container.appendChild(board);

    function schedule(fn, ms) {
      var id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    }
    function animate(fn) {
      if (global.requestAnimationFrame) {
        var id = global.requestAnimationFrame(fn);
        rafs.push(id);
      } else {
        fn();
      }
    }

    var i = 0;
    function nextRow() {
      if (stopped) return;
      if (i >= replay.guesses.length) { revealBloom(); return; }
      var rec = replay.guesses[i];
      var row = el('div', 'replay-row');
      var grid = el('div', 'replay-grid');
      var n = (replay.scene && replay.scene.box) ? replay.scene.box.n : 4;
      grid.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
      for (var c = 0; c < n * n; c++) {
        var cell = el('div', 'rp-cell');
        var ok = rec.cells && rec.cells[c] === true;
        cell.style.background = ok ? '#4caf6d' : '#ef4b4b';
        cell.classList.add(ok ? 'ok' : 'bad');
        grid.appendChild(cell);
      }
      row.appendChild(grid);
      board.appendChild(row);
      animate(function () { row.classList.add('in'); });
      i++;
      schedule(nextRow, stepMs);
    }

    function revealBloom() {
      if (stopped) return;
      var wrap = el('div', 'replay-bloom');
      var grid = el('div', 'bloom-grid bloom-reveal');
      renderCompletedScene(grid, replay);
      wrap.appendChild(grid);
      var stamp = el('div', 'replay-stamp');
      if (replay.solved) {
        var perfect = replay.guesses.some(function (g) { return g.perfect === true; });
        stamp.textContent = perfect ? '🌸 PERFECT' : '🌸 SOLVED';
        if (perfect) stamp.classList.add('perfect');
      } else {
        stamp.textContent = '🥀 REVEALED';
      }
      wrap.appendChild(stamp);
      container.appendChild(wrap);
      animate(function () { wrap.classList.add('in'); });
      if (opts.onDone) schedule(opts.onDone, 400);
    }

    schedule(nextRow, 250);

    return {
      stop: function () {
        stopped = true;
        timers.forEach(clearTimeout);
        if (global.cancelAnimationFrame) rafs.forEach(global.cancelAnimationFrame);
      }
    };
  }

  // Render the completed scene: blank box filled from target, twin visible.
  function renderCompletedScene(gridEl, replay) {
    var scene = replay.scene;
    var N = scene ? scene.N : 16;
    var box = scene ? scene.box : { x: 0, y: 0, n: 4 };
    var target = replay.target || [];
    var bloom = [];
    for (var y = 0; y < N; y++) {
      var row = [];
      for (var x = 0; x < N; x++) {
        var id;
        if (x >= box.x && x < box.x + box.n && y >= box.y && y < box.y + box.n) {
          id = target[y - box.y][x - box.x];
        } else {
          id = scene.grid[y][x];
        }
        row.push(id == null ? null : { hex: global.DB.palette.PALETTE[id].hex });
      }
      bloom.push(row);
    }
    renderBloom(gridEl, bloom);
  }

  function renderBloom(gridEl, bloom) {
    gridEl.innerHTML = '';
    var N = bloom.length;
    gridEl.style.gridTemplateColumns = 'repeat(' + N + ', 1fr)';
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var c = el('div', 'bloom-cell');
        var v = bloom[y][x];
        if (v) { c.style.background = v.hex; c.classList.add('on'); }
        gridEl.appendChild(c);
      }
    }
  }

  // Render the target (2D grid of palette color IDs) as the answer reveal.
  function renderTarget(gridEl, target) {
    gridEl.innerHTML = '';
    var N = target.length;
    gridEl.style.gridTemplateColumns = 'repeat(' + N + ', 1fr)';
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var c = el('div', 'bloom-cell');
        c.style.background = global.DB.palette.PALETTE[target[y][x]].hex;
        c.classList.add('on');
        gridEl.appendChild(c);
      }
    }
  }

  function el(tag, cls) {
    var e = global.document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  }

  global.DB = global.DB || {};
  global.DB.replay = { fromGame: fromGame, play: play, renderBloom: renderBloom, renderTarget: renderTarget };
})(typeof window !== 'undefined' ? window : globalThis);
