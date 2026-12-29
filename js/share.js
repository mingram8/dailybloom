// share.js — build the Wordle-style share grid + copy/native share. Spoiler-free.
// v2: guesses are now boxN x boxN drawings (flat color-id arrays). The share grid
// shows each attempt as a row of emoji squares + feedback counts.
(function (global) {
  'use strict';
  var P = null;
  function pal() { return P || (P = global.DB.palette.PALETTE); }

  // One guess row -> emoji squares + feedback counts. For a 4x4 drawing that's 16
  // squares; we show them in rows of 4 so the share text stays readable.
  function guessLine(rec) {
    var squares = rec.guess.map(function (id) { return pal()[id].emoji; });
    var n = global.DB.scene ? global.DB.scene.BOX_N : 4;
    var rows = [];
    for (var i = 0; i < squares.length; i += n) {
      rows.push(squares.slice(i, i + n).join(''));
    }
    return rows.join('') + '  ●' + rec.exact + ' ◐' + rec.misplaced;
  }

  // Full share text. `result` = { solved, tries, perfect, dayNumber, streak, url }.
  // SPOILER-SAFE: the winning guess IS the day's answer, so we never print it. We show
  // the wrong guesses (the deduction journey) plus the result line.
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
