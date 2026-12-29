// scene.js — the daily "bloom scene": a bigger pixel image with a hidden target box.
// Mitch's redesign: show a bigger image, hide a random box in it, the player draws
// what's in that box. The goal is self-evident — you SEE the image and the box.
// Deterministic from the date seed. No deps, works from file://.
(function (global) {
  'use strict';

  var SCENE_N = 16;      // the big image is SCENE_N x SCENE_N cells
  var BOX_N = 4;         // the hidden target box is BOX_N x BOX_N cells
  var COLORS = 6;        // palette size (matches palette.js)

  // Build the daily scene: a deterministic pixel image + a random box position.
  // The scene is a colorful abstract "bloom" — radial petals + noise, mirror-symmetric
  // so it reads as deliberate art, not random static. The box is a random BOX_N x BOX_N
  // region; its contents are the target the player must reproduce.
  function buildScene(dateKey) {
    var rng = global.DB.prng.rngForDate(dateKey);
    var N = SCENE_N;

    // --- palette shuffle for this day (deterministic) ---
    var colorOrder = global.DB.prng.shuffle(rng, [0, 1, 2, 3, 4, 5]);

    // --- scene parameters (deterministic) ---
    var variant = global.DB.prng.randInt(rng, 3);          // 0,1,2 -> petal count 4/8/4
    var k = (variant === 1) ? 8 : 4;                        // petal lobes
    var rCenter = 2.0 + global.DB.prng.randInt(rng, 3) * 0.5;   // center disk radius
    var rOut = 6.0 + global.DB.prng.randInt(rng, 3) * 0.8;      // petal reach
    var floor = (variant === 0) ? 0.5 : (variant === 1) ? 0.44 : 0.6;

    var cx = (N - 1) / 2, cy = (N - 1) / 2;
    var TAU = Math.PI * 2;

    // --- fill the scene grid with color ids (0..5) ---
    // Concentric color bands by radius, so mirrored cells share a color -> symmetric art.
    var grid = [];
    for (var y = 0; y < N; y++) {
      var row = [];
      for (var x = 0; x < N; x++) {
        var dx = x - cx, dy = y - cy;
        var r = Math.sqrt(dx * dx + dy * dy);
        var th = Math.atan2(dy, dx);
        var lobe = (Math.cos(k * th) + 1) / 2;              // 0..1
        var Rmax = rCenter + (floor + (1 - floor) * lobe) * (rOut - rCenter);
        var id;
        if (r <= rCenter) {
          id = colorOrder[4];                                // bright heart
        } else if (r <= Rmax) {
          var span = rOut - rCenter;
          var t = (r - rCenter) / span;                      // 0..1 outward
          if (t <= 0.34) id = colorOrder[0];
          else if (t <= 0.58) id = colorOrder[1];
          else if (t <= 0.82) id = colorOrder[2];
          else id = colorOrder[3];
        } else {
          id = colorOrder[5];                                // background ring
        }
        row.push(id);
      }
      grid.push(row);
    }

    // --- pick the hidden box position (deterministic, fully inside the scene) ---
    var maxStart = N - BOX_N;
    var bx = global.DB.prng.randInt(rng, maxStart + 1);
    var by = global.DB.prng.randInt(rng, maxStart + 1);

    // --- extract the target: the BOX_N x BOX_N contents of the scene at (bx,by) ---
    var target = [];
    for (var ty = 0; ty < BOX_N; ty++) {
      var trow = [];
      for (var tx = 0; tx < BOX_N; tx++) {
        trow.push(grid[by + ty][bx + tx]);
      }
      target.push(trow);
    }

    return {
      N: N,
      grid: grid,
      box: { x: bx, y: by, n: BOX_N },
      target: target,          // the answer: BOX_N x BOX_N color ids
      colorOrder: colorOrder
    };
  }

  // Flatten the target to a 1D array of color ids (the "code" the player reproduces).
  function targetToCode(target) {
    var code = [];
    for (var y = 0; y < target.length; y++)
      for (var x = 0; x < target[y].length; x++)
        code.push(target[y][x]);
    return code;
  }

  global.DB = global.DB || {};
  global.DB.scene = {
    SCENE_N: SCENE_N,
    BOX_N: BOX_N,
    COLORS: COLORS,
    buildScene: buildScene,
    targetToCode: targetToCode
  };
})(typeof window !== 'undefined' ? window : globalThis);
