// share.js — build the Wordle-style share grid + copy/native share. Spoiler-free.
(function (global) {
  'use strict';

  var P = null;
  function pal() { return P || (P = global.DB.palette.PALETTE); }

  // One guess row -> "🟥🟨🟦🟪  ●2 ◐1" (emoji squares + feedback counts).
  function guessLine(rec) {
    var squares = rec.guess.map(function (id) { return pal()[id].emoji; }).join('');
    return squares + '  ●' + rec.exact + ' ◐' + rec.misplaced;
  }

  // Full share text. `result` = { solved, tries, perfect, dayNumber, streak, url }.
  // SPOILER-SAFE: the winning guess's colors ARE the day's code, so we never print
  // them. We show the wrong guesses (colors + feedback — that's the deduction journey,
  // not the answer) plus the result line. This keeps the viral hook (tries/perfect/
  // streak) without handing late players the solution.
  function buildShareText(game, result, url) {
    var lines = [];
    lines.push('Daily Bloom #' + game.dayNumber);
    var showCount = game.guesses.length;
    if (result.solved) showCount = Math.max(0, game.guesses.length - 1); // omit winning row
    for (var i = 0; i < showCount; i++) {
      lines.push(guessLine(game.guesses[i]));
    }
    var tail;
    if (result.solved) {
      tail = result.perfect
        ? '🌸 PERFECT (' + result.tries + '/' + game.maxTries + ')'
        : '🌸 Solved (' + result.tries + '/' + game.maxTries + ')';
    } else {
      tail = '🥀 Revealed (' + result.tries + '/' + game.maxTries + ')';
    }
    lines.push(tail);
    var footer = url || 'dailybloom.day';
    if (result.streak != null) footer += '  🔥' + result.streak;
    lines.push(footer);
    return lines.join('\n');
  }

  // Copy to clipboard; falls back to a hidden textarea + execCommand for file://.
  function copyText(text) {
    return new Promise(function (resolve) {
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, function () { resolve(fallback(text)); });
      } else {
        resolve(fallback(text));
      }
    });
  }
  function fallback(text) {
    try {
      var ta = global.document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      global.document.body.appendChild(ta);
      ta.select();
      var ok = global.document.execCommand('copy');
      global.document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  // Native share (mobile) if available; else copy.
  function shareOrCopy(text, title) {
    if (global.navigator && navigator.share) {
      return navigator.share({ title: title || 'Daily Bloom', text: text })
        .then(function () { return 'shared'; })
        .catch(function () { return copyText(text).then(function (ok) { return ok ? 'copied' : 'failed'; }); });
    }
    return copyText(text).then(function (ok) { return ok ? 'copied' : 'failed'; });
  }

  global.DB = global.DB || {};
  global.DB.share = { buildShareText: buildShareText, guessLine: guessLine, copyText: copyText, shareOrCopy: shareOrCopy };
})(typeof window !== 'undefined' ? window : globalThis);