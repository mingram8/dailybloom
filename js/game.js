// game.js — Daily Bloom engine, v3 (Bloom Mirror).
// The daily scene is a 16x16 mirror-symmetric pixel bloom with a blank 4x4 box and
// its visible mirror twin. The player copies the twin into the box. Feedback is
// per-cell green/red; correct cells lock green, wrong cells stay editable.
// Deterministic from the date seed. Pure logic, no DOM. Testable in node.
(function (global) {
  'use strict';

  var SC = global.DB.scene;

  // Mastermind feedback on a flat color-id array: exact = right color right slot;
  // misplaced = right color wrong slot, counted from REMAINING (non-exact) positions.
  // Legacy contract preserved for existing tools/tests.
  function evaluate(guess, code) {
    var n = code.length;
    var exact = 0;
    var codeCount = {};
    var guessRest = [];
    for (var i = 0; i < n; i++) {
      if (guess[i] === code[i]) {
        exact++;
      } else {
        guessRest.push(guess[i]);
        codeCount[code[i]] = (codeCount[code[i]] || 0) + 1;
      }
    }
    var misplaced = 0;
    for (var j = 0; j < guessRest.length; j++) {
      var c = guessRest[j];
      if (codeCount[c] > 0) { misplaced++; codeCount[c]--; }
    }
    return { exact: exact, misplaced: misplaced };
  }

  // Per-cell feedback: true iff the guess cell equals the target cell.
  function evaluateCells(guess, code) {
    var cells = [];
    for (var i = 0; i < code.length; i++) cells.push(guess[i] === code[i]);
    return cells;
  }

  function isSolved(guess, code) {
    if (guess.length !== code.length) return false;
    for (var i = 0; i < code.length; i++) if (guess[i] !== code[i]) return false;
    return true;
  }

  // A single day's game. Built from the date-seeded mirror scene.
  function DayGame(dateKey) {
    this.dateKey = dateKey;
    this.dayNumber = global.DB.prng.dayNumber(dateKey);
    // The daily scene: mirror-symmetric image + blank box + visible twin + target.
    this.scene = SC.buildScene(dateKey);
    // The answer the player reproduces: the box contents, flattened to a 1D code.
    this.code = SC.targetToCode(this.scene.target);
    this.boxN = SC.BOX_N;                 // the drawing grid is boxN x boxN
    this.codeLen = this.code.length;      // boxN * boxN = 16
    this.maxTries = 6;
    this.perfectMax = 1;                  // PERFECT = solved on the first try
    this.guesses = [];                    // [{guess:[..], cells:[..], exact, ts, perfect?}]
    this.locked = new Array(this.codeLen).fill(false); // monotonic correct-cell locks
    this.solved = false;
    this.failed = false;
    this.startedAt = Date.now();
  }

  DayGame.prototype.submit = function (guess) {
    if (this.solved || this.failed) return { ok: false, reason: 'over' };
    if (!guess || guess.length !== this.codeLen) return { ok: false, reason: 'bad' };
    for (var i = 0; i < this.codeLen; i++) {
      var v = guess[i];
      if (typeof v !== 'number' || Math.floor(v) !== v || v < 0 || v >= 6) {
        return { ok: false, reason: 'bad' };
      }
    }
    for (var j = 0; j < this.codeLen; j++) {
      if (this.locked[j] && guess[j] !== this.code[j]) {
        return { ok: false, reason: 'locked' };
      }
    }

    var cells = evaluateCells(guess, this.code);
    var exact = 0;
    for (var k = 0; k < cells.length; k++) if (cells[k]) exact++;
    var rec = { guess: guess.slice(), cells: cells.slice(), exact: exact, ts: Date.now() };
    this.guesses.push(rec);

    // Correct cells lock green and stay locked forever (monotonic).
    for (var l = 0; l < this.codeLen; l++) {
      if (cells[l]) this.locked[l] = true;
    }

    if (isSolved(guess, this.code)) {
      this.solved = true;
      this.failed = false;
      rec.perfect = (this.guesses.length === 1);
    } else if (this.guesses.length >= this.maxTries) {
      this.failed = true;
    }
    return { ok: true, cells: cells.slice(), exact: exact, over: this.solved || this.failed };
  };

  DayGame.prototype.triesUsed = function () { return this.guesses.length; };
  DayGame.prototype.isPerfect = function () {
    return this.solved && this.guesses.length === 1;
  };
  DayGame.prototype.score = function () { return this.solved ? this.guesses.length : null; };

  // The target as a 2D grid (for rendering the "answer" reveal).
  DayGame.prototype.targetGrid = function () { return this.scene.target; };

  global.DB = global.DB || {};
  global.DB.game = {
    evaluate: evaluate,
    evaluateCells: evaluateCells,
    isSolved: isSolved,
    DayGame: DayGame
  };
})(typeof window !== 'undefined' ? window : globalThis);
