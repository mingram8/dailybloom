// share-image.js — renders a finished Daily Bloom day as a social/OG image on canvas.
// Plain script (IIFE attaching to global.DB), NO modules, NO deps, works from file://.
// Deterministic: same game + result -> identical PNG bytes every render.
(function (global) {
  'use strict';

  var DB = (global.DB = global.DB || {});

  // ---- palette access ------------------------------------------------------
  function palette() { return DB.palette.PALETTE; }
  function hexFor(id) {
    var p = palette();
    if (p && p[id] && p[id].hex) return p[id].hex;
    return '#666a80'; // fallback for out-of-range ids
  }

  // ---- theme defaults (overridable via opts) --------------------------------
  var DEFAULTS = {
    width: 1080,
    height: 1080,
    bg: '#0e0f1a',        // dark background
    fg: '#e9e9f2',        // light text
    accent: '#9b59d0',    // game accent purple
    muted: '#8b8da0',     // dim text (dateKey, url)
    panel: '#171a2b',     // bloom panel background
    slotEmpty: '#1c1f33', // empty bloom cell
    url: 'dailybloom.day' // placeholder site url (override via opts.url)
  };

  function mergeOpts(opts) {
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    if (opts) for (var k2 in opts) if (opts[k2] !== undefined && opts[k2] !== null) o[k2] = opts[k2];
    return o;
  }

  // ---- small drawing helpers -------------------------------------------------
  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawFlower(ctx, cx, cy, r, colors) {
    // 6 petals around a center dot; `colors` = array of petal hexes.
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2d338';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFlame(ctx, cx, cy, r) {
    // Simple deterministic flame: outer orange teardrop + inner yellow core.
    ctx.fillStyle = '#f5a623';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.bezierCurveTo(cx + r * 0.9, cy - r * 0.1, cx + r * 0.7, cy + r * 0.8, cx, cy + r);
    ctx.bezierCurveTo(cx - r * 0.7, cy + r * 0.8, cx - r * 0.9, cy - r * 0.1, cx, cy - r);
    ctx.fill();
    ctx.fillStyle = '#f2d338';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.35);
    ctx.bezierCurveTo(cx + r * 0.4, cy + r * 0.1, cx + r * 0.3, cy + r * 0.6, cx, cy + r * 0.6);
    ctx.bezierCurveTo(cx - r * 0.3, cy + r * 0.6, cx - r * 0.4, cy + r * 0.1, cx, cy - r * 0.35);
    ctx.fill();
  }

  function text(ctx, str, x, y, opts) {
    ctx.save();
    ctx.fillStyle = (opts && opts.color) || '#e9e9f2';
    ctx.font = (opts && opts.font) || 'bold 48px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.textAlign = (opts && opts.align) || 'left';
    ctx.textBaseline = (opts && opts.baseline) || 'alphabetic';
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function textWidth(ctx, str, font) {
    ctx.save();
    ctx.font = font;
    var w = ctx.measureText(str).width;
    ctx.restore();
    return w;
  }

  // ---- layout ----------------------------------------------------------------
  // All coordinates scale off a virtual 1080x1080 design grid so opts.width/height
  // just scale the whole card. Keeps the composition identical at any size.
  function scaler(w, h) {
    var sx = w / 1080, sy = h / 1080;
    return {
      x: function (v) { return v * sx; },
      y: function (v) { return v * sy; },
      s: function (v) { return v * Math.min(sx, sy); } // uniform scale for radii/sizes
    };
  }

  // ---- main render -----------------------------------------------------------
  function renderToCanvas(game, result, opts) {
    if (!game) throw new Error('shareImage: game required');
    var o = mergeOpts(opts);
    var W = Math.max(64, Math.round(o.width));
    var H = Math.max(64, Math.round(o.height));

    var canvas = (global.document && global.document.createElement)
      ? global.document.createElement('canvas')
      : new global.OffscreenCanvas(W, H);
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('shareImage: no 2d context available');

    var S = scaler(W, H);
    var resultObj = result || {};
    var solved = !!(game.solved || resultObj.solved);
    var tries = (typeof resultObj.tries === 'number') ? resultObj.tries : (game.guesses ? game.guesses.length : 0);
    var perfect = !!(resultObj.perfect != null ? resultObj.perfect : (game.isPerfect ? game.isPerfect() : false));

    // Background
    ctx.fillStyle = o.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent bar (brand touch, deterministic)
    ctx.fillStyle = o.accent;
    ctx.fillRect(0, 0, W, S.s(10));

    var padX = S.s(72);
    var cx = W / 2;

    // 1) Header: "Daily Bloom #<dayNumber>" + dateKey (small)
    var headerFont = 'bold ' + S.s(60) + 'px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    text(ctx, 'Daily Bloom #' + (game.dayNumber != null ? game.dayNumber : '?'), cx, S.y(112), {
      font: headerFont, align: 'center', color: o.fg
    });
    var subFont = (S.s(28)) + 'px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    text(ctx, game.dateKey || '', cx, S.y(154), { font: subFont, align: 'center', color: o.muted });

    // 2) The bloom — 8x8 grid, LARGE, centered.
    var bloomN = (game.bloom && game.bloom.length) ? game.bloom.length : 8;
    var bloomBox = S.s(340);                 // total bloom pixel size
    var bx = cx - bloomBox / 2;
    var by = S.y(190);
    // panel behind the bloom
    var panelPad = S.s(18);
    ctx.fillStyle = o.panel;
    roundRect(ctx, bx - panelPad, by - panelPad, bloomBox + panelPad * 2, bloomBox + panelPad * 2, S.s(22));
    ctx.fill();
    var cell = bloomBox / bloomN;
    for (var gy = 0; gy < bloomN; gy++) {
      var rowArr = game.bloom ? game.bloom[gy] : null;
      for (var gx = 0; gx < bloomN; gx++) {
        var cellObj = rowArr ? rowArr[gx] : null;
        ctx.fillStyle = (cellObj && cellObj.hex) ? cellObj.hex : o.slotEmpty;
        // small gap between cells for a tile look (scale-safe)
        var gap = Math.max(1, S.s(2));
        ctx.fillRect(bx + gx * cell + gap / 2, by + gy * cell + gap / 2, cell - gap, cell - gap);
      }
    }

    // 3) Guess rows: 4 colored squares + "●exact ◐misplaced" feedback, Wordle-style.
    // SPOILER-SAFE (review #2): when solved, the LAST guess IS the day's code, so we
    // never draw its colors. We show the wrong guesses (the deduction journey) and let
    // the score stamp convey the result. Failed days have no winning row, so all show.
    // Layout budget on the 1080 grid: rows occupy y 580..964 (8 rows * 48).
    var guesses = (game.guesses && game.guesses.length) ? game.guesses : [];
    var rowsTop = S.y(580);
    var rowH = S.s(48);
    var sq = S.s(34);                        // swatch size
    var sqGap = S.s(7);
    for (var gi = 0; gi < guesses.length; gi++) {
      if (solved && gi === guesses.length - 1) continue; // omit the winning row (the code)
      var rec = guesses[gi];
      var ry = rowsTop + gi * rowH;
      // 4 swatches, centered block: total width = 4*sq + 3*sqGap + feedback text
      var fbFont = 'bold ' + S.s(30) + 'px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      var fb = '●' + (rec.exact != null ? rec.exact : 0) + '  ◐' + (rec.misplaced != null ? rec.misplaced : 0);
      var fbW = textWidth(ctx, fb, fbFont);
      var blockW = 4 * sq + 3 * sqGap + S.s(26) + fbW;
      var startX = cx - blockW / 2;
      for (var pi = 0; pi < 4; pi++) {
        ctx.fillStyle = hexFor(rec.guess ? rec.guess[pi] : null);
        roundRect(ctx, startX + pi * (sq + sqGap), ry, sq, sq, S.s(7));
        ctx.fill();
      }
      text(ctx, fb, startX + 4 * sq + 3 * sqGap + S.s(26), ry + sq / 2 + S.s(11), {
        font: fbFont, color: o.fg
      });
    }

    // 4) Score stamp (fixed slot below the 8-row area)
    var stampY = S.y(1004);
    var stampText, stampColor;
    if (perfect) {
      stampText = 'PERFECT  (' + tries + '/' + (game.maxTries || 8) + ')';
      stampColor = o.accent;
    } else if (solved) {
      stampText = 'Solved ' + tries + '/' + (game.maxTries || 8);
      stampColor = o.fg;
    } else {
      stampText = 'Revealed ' + tries + '/' + (game.maxTries || 8);
      stampColor = o.muted;
    }
    var stampFont = 'bold ' + S.s(46) + 'px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    var stampW = textWidth(ctx, stampText, stampFont);
    var flowerR = S.s(26);
    var stampCx = cx;
    // flower icon left of the text when PERFECT
    if (perfect) {
      drawFlower(ctx, stampCx - stampW / 2 - flowerR * 1.6, stampY - S.s(14), flowerR, [o.accent, '#ef4b4b', '#f5a623', '#f2d338', '#4caf6d', '#3f8ef3']);
    }
    text(ctx, stampText, stampCx + (perfect ? flowerR * 0.8 : 0), stampY, { font: stampFont, align: 'center', color: stampColor });

    // 5) Footer: streak + site url
    var footerY = H - S.s(36);
    var footFont = (S.s(28)) + 'px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    var streak = (resultObj.streak != null) ? resultObj.streak : null;
    if (streak != null) {
      var flameR = S.s(13);
      drawFlame(ctx, padX + flameR, footerY - flameR, flameR);
      text(ctx, String(streak), padX + flameR * 2 + S.s(8), footerY, { font: footFont, color: o.fg });
    }
    text(ctx, o.url, W - padX, footerY, { font: footFont, align: 'right', color: o.muted });

    return canvas;
  }

  function toDataURL(game, result, opts) {
    var canvas = renderToCanvas(game, result, opts);
    return canvas.toDataURL('image/png');
  }

  function downloadPNG(game, result, filename, opts) {
    var url = toDataURL(game, result, opts);
    var name = (typeof filename === 'string' && filename) ? filename
      : 'daily-bloom-' + (game.dayNumber != null ? game.dayNumber : 'day') + '.png';
    if (global.document) {
      var a = global.document.createElement('a');
      a.href = url;
      a.download = name;
      global.document.body.appendChild(a);
      a.click();
      global.document.body.removeChild(a);
    }
    return url;
  }

  DB.shareImage = {
    renderToCanvas: renderToCanvas,
    toDataURL: toDataURL,
    downloadPNG: downloadPNG,
    DEFAULTS: DEFAULTS
  };
})(typeof window !== 'undefined' ? window : globalThis);