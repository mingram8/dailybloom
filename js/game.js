// game.js — Mastermind deduction engine. Pure logic, no DOM. Testable in node.
(function (global) {
  'use strict';

  // Evaluate a guess against the code. Classic Mastermind feedback with correct
  // duplicate handling: exact = right color right slot; misplaced = right color
  // wrong slot, counted from the REMAINING (non-exact) positions only.
  // Returns { exact:int, misplaced:int }.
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

  // Is the guess a full solve?
  function isSolved(guess, code) {
    if (guess.length !== code.length) return false;
    for (var i = 0; i < code.length; i++) if (guess[i] !== code[i]) return false;
    return true;
  }

  // A single day's game state. Created fresh per load from the date seed.
  function DayGame(dateKey) {
    var rng = global.DB.prng.rngForDate(dateKey);
    this.dateKey = dateKey;
    this.dayNumber = global.DB.prng.dayNumber(dateKey);
    this.code = global.DB.palette.generateCode(rng);
    this.bloom = global.DB.palette.generateBloom(this.code, rng);
    this.maxTries = global.DB.palette.MAX_TRIES;
    this.perfectMax = global.DB.palette.PERFECT_MAX;
    this.guesses = [];      // [{guess:[..], exact, misplaced, ts}]
    this.solved = false;
    this.failed = false;
    this.startedAt = Date.now();
  }

  DayGame.prototype.submit = function (guess) {
    if (this.solved || this.failed) return { ok: false, reason: 'over' };
    if (!guess || guess.length !== this.code.length) return { ok: false, reason: 'bad' };
    var fb = evaluate(guess, this.code);
    var rec = { guess: guess.slice(), exact: fb.exact, misplaced: fb.misplaced, ts: Date.now() };
    this.guesses.push(rec);
    if (isSolved(guess, this.code)) {
      this.solved = true;
      rec.perfect = rec.guess.length && this.guesses.length <= this.perfectMax;
    } else if (this.guesses.length >= this.maxTries) {
      this.failed = true;
    }
    return { ok: true, exact: fb.exact, misplaced: fb.misplaced, over: this.solved || this.failed };
  };

  DayGame.prototype.triesUsed = function () { return this.guesses.length; };
  DayGame.prototype.isPerfect = function () {
    return this.solved && this.guesses.length <= this.perfectMax;
  };
  // Score = tries used (lower better). null if not solved.
  DayGame.prototype.score = function () { return this.solved ? this.guesses.length : null; };

  global.DB = global.DB || {};
  global.DB.game = { evaluate: evaluate, isSolved: isSolved, DayGame: DayGame };
})(typeof window !== 'undefined' ? window : globalThis);