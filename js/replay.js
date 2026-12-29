// replay.js — record a session and play it back (rows + feedback + bloom reveal).
// The heart of the addiction loop: watch your run, see where you went wrong.
(function (global) {
  'use strict';

  // A replay is just the ordered guess records + the final answer + meta.
  // We already keep game.guesses; replay reads from a finished DayGame.
  function fromGame(game, meta) {
    return {
      dateKey: game.dateKey,
      dayNumber: game.dayNumber,
      guesses: game.guesses.map(function (g) {
        return { guess: g.guess.slice(), exact: g.exact, misplaced: g.misplaced, perfect: !!g.perfect };
      }),
      solved: game.solved,
      target: game.targetGrid(),
      meta: meta || {}
    };
  }

  // Player: renders the replay into a container, step by step.
  // container: DOM element. onDone callback. Returns a handle with .stop().
  function play(container, replay, opts) {
    opts = opts || {};
    var stepMs = opts.stepMs || 700;
    var stopped = false;
    var timers = [];
    container.innerHTML = '';

    var board = el('div', 'replay-board');
    container.appendChild(board);

    var i = 0;
    function nextRow() {
      if (stopped) return;
      if (i >= replay.guesses.length) { revealBloom(); return; }
      var rec = replay.guesses[i];
      var row = el('div', 'replay-row');
      rec.guess.forEach(function (id) {
        var cell = el('div', 'rp-cell');
        cell.style.background = global.DB.palette.PALETTE[id].hex;
        row.appendChild(cell);
      });
      var fb = el('div', 'replay-fb');
      fb.textContent = '●' + rec.exact + ' ◐' + rec.misplaced;
      row.appendChild(fb);
      board.appendChild(row);
      // pop-in animation
      requestAnimationFrame(function () { row.classList.add('in'); });
      i++;
      timers.push(setTimeout(nextRow, stepMs));
    }

    function revealBloom() {
      if (stopped) return;
      var wrap = el('div', 'replay-bloom');
      var grid = el('div', 'bloom-grid bloom-reveal');
      renderTarget(grid, replay.target);
      wrap.appendChild(grid);
      var stamp = el('div', 'replay-stamp');
      if (replay.solved) {
        var perfect = replay.guesses.some(function (g) { return g.perfect; });
        stamp.textContent = perfect ? '🌸 PERFECT' : '🌸 SOLVED';
        if (perfect) stamp.classList.add('perfect');
      } else {
        stamp.textContent = '🥀 REVEALED';
      }
      wrap.appendChild(stamp);
      container.appendChild(wrap);
      requestAnimationFrame(function () { wrap.classList.add('in'); });
      if (opts.onDone) timers.push(setTimeout(opts.onDone, 400));
    }

    timers.push(setTimeout(nextRow, 250));

    return {
      stop: function () { stopped = true; timers.forEach(clearTimeout); }
    };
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