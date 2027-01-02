// share.js — build the spoiler-safe green/red share grid + copy/native share.
// v3: each guess row is 16 per-cell green/red emojis (🟩 correct, 🟥 wrong) in
// row-major order, with no counts and no palette-color emojis. The winning row is
// omitted because it is the day's answer.
(function (global) {
  'use strict';

  // One guess row -> exactly 16 green/red emojis in row-major order.
  function guessLine(rec) {
    var cells = (rec && rec.cells) ? rec.cells : [];
    var line = '';
    for (var i = 0; i < 16; i++) {
      line += cells[i] === true ? '🟩' : '🟥';
    }
    return line;
  }

  // Full share text. `result` = { solved, tries, perfect, dayNumber, streak }.
  // SPOILER-SAFE: the winning guess IS the day's answer, so we never print it.
  function buildShareText(game, result, url) {
    var lines = [];
    lines.push('Daily Bloom #' + (game.dayNumber != null ? game.dayNumber : result.dayNumber));
    var guesses = game.guesses || [];
    var showCount = guesses.length;
    if (result.solved) showCount = Math.max(0, guesses.length - 1); // omit winning row
    for (var i = 0; i < showCount; i++) {
      lines.push(guessLine(guesses[i]));
    }
    var maxTries = game.maxTries || 6;
    var tail;
    if (result.solved) {
      tail = result.perfect
        ? '🌸 PERFECT (' + result.tries + '/' + maxTries + ')'
        : '🌸 ' + result.tries + '/' + maxTries;
    } else {
      tail = '🥀 ' + result.tries + '/' + maxTries;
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
