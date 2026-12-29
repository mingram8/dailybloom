// game.js — Daily Bloom engine, v2 (Mitch's redesign).
// OLD: guess a hidden 4-color sequence (Mastermind) — goal was NOT obvious.
// NEW: show a bigger daily image, hide a random box in it, the player DRAWS what's
//      in that box. The goal is self-evident — you SEE the image and the box.
//      Feedback (● exact / ◐ misplaced) compares the drawing to the box contents.
// Deterministic from the date seed. Pure logic, no DOM. Testable in node.
(function (global) {
  'use strict';

  var SC = global.DB.scene;

  // Mastermind feedback on a flat color-id array: exact = right color right slot;
  // misplaced = right color wrong slot, counted from REMAINING (non-exact) positions.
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

  function isSolved(guess, code) {
    if (guess.length !== code.length) return false;
    for (var i = 0; i < code.length; i++) if (guess[i] !== code[i]) return false;
    return true;
  }

  // A single day's game. Built from the date-seeded scene.
  function DayGame(dateKey) {
    this.dateKey = dateKey;
    this.dayNumber = global.DB.prng.dayNumber(dateKey);
    // The daily scene: bigger image + hidden box + the target (box contents).
    this.scene = SC.buildScene(dateKey);
    // The answer the player reproduces: the box contents, flattened to a 1D code.
    this.code = SC.targetToCode(this.scene.target);
    this.boxN = SC.BOX_N;                 // the drawing grid is boxN x boxN
    this.codeLen = this.code.length;      // boxN * boxN
    this.maxTries = 6;
    this.perfectMax = 2;                  // solved in <= this many = PERFECT
    this.guesses = [];                    // [{guess:[..], exact, misplaced, ts}]
    this.solved = false;
    this.failed = false;
    this.startedAt = Date.now();
  }

  DayGame.prototype.submit = function (guess) {
    if (this.solved || this.failed) return { ok: false, reason: 'over' };
    if (!guess || guess.length !== this.codeLen) return { ok: false, reason: 'bad' };
    var fb = evaluate(guess, this.code);
    var rec = { guess: guess.slice(), exact: fb.exact, misplaced: fb.misplaced, ts: Date.now() };
    this.guesses.push(rec);
    if (isSolved(guess, this.code)) {
      this.solved = true;
      rec.perfect = this.guesses.length <= this.perfectMax;
    } else if (this.guesses.length >= this.maxTries) {
      this.failed = true;
    }
    return { ok: true, exact: fb.exact, misplaced: fb.misplaced, over: this.solved || this.failed };
  };

  DayGame.prototype.triesUsed = function () { return this.guesses.length; };
  DayGame.prototype.isPerfect = function () {
    return this.solved && this.guesses.length <= this.perfectMax;
  };
  DayGame.prototype.score = function () { return this.solved ? this.guesses.length : null; };

  // The target as a 2D grid (for rendering the "answer" reveal).
  DayGame.prototype.targetGrid = function () { return this.scene.target; };

  global.DB = global.DB || {};
  global.DB.game = { evaluate: evaluate, isSolved: isSolved, DayGame: DayGame };
})(typeof window !== 'undefined' ? window : globalThis);
