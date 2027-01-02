// scene.js — the daily "bloom mirror" scene: a 16x16 mirror-symmetric pixel bloom
// with a blank 4x4 box on one side and its visible mirror twin on the other.
// Deterministic from the date seed. No deps, works from file://.
(function (global) {
  'use strict';

  var SCENE_N = 16;      // the big image is SCENE_N x SCENE_N cells
  var BOX_N = 4;         // the hidden target box is BOX_N x BOX_N cells
  var COLORS = 6;        // palette size (matches palette.js)
  var BOX_XS = [0, 1, 2,3, 4, 10, 11, 12]; // off-axis positions; twin.x = 12 - box.x

  // Build the daily scene: a deterministic mirror-symmetric pixel image + an off-axis
  // blank box. The twin (horizontal mirror of the box) stays visible and is the hint.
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
    // Build the left half (columns 0..7) then mirror it across the vertical axis
    // between columns 7 and 8, so every non-box cell is mirror-symmetric.
    var grid = [];
    for (var y = 0; y < N; y++) {
      var row = new Array(N);
      for (var x = 0; x < 8; x++) {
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
        row[x] = id;
        row[N - 1 - x] = id;                                 // mirror twin cell
      }
      grid.push(row);
    }

    // --- pick the hidden box position (off-axis, fully inside the scene) ---
    var bx = BOX_XS[global.DB.prng.randInt(rng, BOX_XS.length)];
    var by = global.DB.prng.randInt(rng, N - BOX_N + 1);     // 0..12
    var twin = { x: 12 - bx, y: by, n: BOX_N };

    // --- extract the target BEFORE blanking the box ---
    var target = [];
    for (var ty = 0; ty < BOX_N; ty++) {
      var trow = [];
      for (var tx = 0; tx < BOX_N; tx++) {
        trow.push(grid[by + ty][bx + tx]);
      }
      target.push(trow);
    }

    // --- blank the box cells; twin cells remain visible palette ids ---
    for (var by2 = 0; by2 < BOX_N; by2++) {
      for (var bx2 = 0; bx2 < BOX_N; bx2++) {
        grid[by + by2][bx + bx2] = null;
      }
    }

    return {
      N: N,
      grid: grid,
      box: { x: bx, y: by, n: BOX_N },
      twin: twin,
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
