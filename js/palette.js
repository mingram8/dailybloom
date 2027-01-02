// palette.js — the 6 bloom colors + the procedural bloom-art generator.
// Colors map 1:1 to the six emoji squares so the share grid matches the screen.
(function (global) {
  'use strict';

  // id order is fixed; the daily code indexes into this.
  var PALETTE = [
    { id: 0, name: 'Coral',  hex: '#ef4b4b', emoji: '🟥' },
    { id: 1, name: 'Amber',  hex: '#f5a623', emoji: '🟧' },
    { id: 2, name: 'Lemon',  hex: '#f2d338', emoji: '🟨' },
    { id: 3, name: 'Leaf',   hex: '#4caf6d', emoji: '🟩' },
    { id: 4, name: 'Sky',    hex: '#3f8ef3', emoji: '🟦' },
    { id: 5, name: 'Iris',   hex: '#9b59d0', emoji: '🟪' }
  ];

  var CODE_LEN = 4;      // legacy code length for generateCode
  var MAX_TRIES = 6;     // attempts per day (v3 Bloom Mirror)
  var PERFECT_MAX = 1;   // PERFECT = solved on the first try
  var BLOOM_N = 8;       // bloom art is BLOOM_N x BLOOM_N

  // Generate the hidden code for a date: CODE_LEN colors from the palette (duplicates allowed).
  function generateCode(rng) {
    var code = [];
    for (var i = 0; i < CODE_LEN; i++) code.push(global.DB.prng.randInt(rng, PALETTE.length));
    return code;
  }

  // Procedural 8x8 bloom: a radial flower built from the solved code colors.
  // Model: a solid center disk + k tapered petals whose length varies with angle
  // (cos(k*theta) lobes). Fills contiguous regions only -> no isolated pixel islands.
  // k in {4,8} with phase 0 keeps the pattern mirror-symmetric on the square grid.
  // Returns a BLOOM_N x BLOOM_N array of {hex:string} or null (background). Deterministic from rng.
  function generateBloom(code, rng) {
    var N = BLOOM_N;
    var grid = [];
    for (var y = 0; y < N; y++) { grid.push(new Array(N).fill(null)); }

    function hexById(id) { return PALETTE[id].hex; }
    // SPOILER-SAFE (re-review HIGH #1): the bloom's colors come from the PALETTE via
    // the date seed — NOT from the code — so the artwork is never a readable map of
    // the answer. (`code` is intentionally unused; the bloom is still a deterministic
    // daily collectible, it just doesn't encode the solution.)
    var bloomColors = global.DB.prng.shuffle(rng, [0, 1, 2, 3, 4, 5]);
    var petalHex = bloomColors.slice(0, 4).map(hexById);
    var centerHex = hexById(bloomColors[4]); // bright heart

    var variant = global.DB.prng.randInt(rng, 3);
    var k = (variant === 1) ? 8 : 4;                        // petal count: 4 or 8
    var rCenter = 1.3 + global.DB.prng.randInt(rng, 2) * 0.3;   // center disk ~1.3-1.6
    var rOut = 3.2 + global.DB.prng.randInt(rng, 2) * 0.45;     // petal reach ~3.2-3.65
    // Petal floor keeps the body rounded (flower, not a cross). Higher = fuller.
    var floor = (variant === 0) ? 0.52 : (variant === 1) ? 0.46 : 0.62;

    var cx = (N - 1) / 2, cy = (N - 1) / 2;                 // 3.5, 3.5
    var TAU = Math.PI * 2;
    for (var gy = 0; gy < N; gy++) {
      for (var gx = 0; gx < N; gx++) {
        var dx = gx - cx, dy = gy - cy;
        var r = Math.sqrt(dx * dx + dy * dy);
        var th = Math.atan2(dy, dx);
        var lobe = (Math.cos(k * th) + 1) / 2;              // 0..1, peaks at petal centers
        var Rmax = rCenter + (floor + (1 - floor) * lobe) * (rOut - rCenter);
        var fill = false, hex = null;
        if (r <= Rmax) {
          fill = true;
          // Concentric color bands: color depends only on radius, so mirrored cells
          // (same r) share a color -> the whole bloom is mirror-symmetric, not just
          // its silhouette. Heart -> inner/mid/outer petal rings -> bright tips.
          var span = rOut - rCenter;
          if (r <= rCenter) hex = centerHex;
          else if (r <= rCenter + span * 0.34) hex = petalHex[0];
          else if (r <= rCenter + span * 0.58) hex = petalHex[1 % petalHex.length];
          else if (r <= rCenter + span * 0.82) hex = petalHex[2 % petalHex.length];
          else hex = petalHex[3 % petalHex.length];  // 4th code color contributes (review #11)
        }
        if (fill) grid[gy][gx] = { hex: hex };
      }
    }
    // De-isolate pass: clear any filled cell with no orthogonally-filled neighbor
    // (run twice to catch chains). Guarantees no single-pixel noise islands.
    for (var pass = 0; pass < 2; pass++) {
      var toClear = [];
      for (var yy = 0; yy < N; yy++) {
        for (var xx = 0; xx < N; xx++) {
          if (!grid[yy][xx]) continue;
          var n = 0;
          if (yy > 0 && grid[yy - 1][xx]) n++;
          if (yy < N - 1 && grid[yy + 1][xx]) n++;
          if (xx > 0 && grid[yy][xx - 1]) n++;
          if (xx < N - 1 && grid[yy][xx + 1]) n++;
          if (n === 0) toClear.push([xx, yy]);
        }
      }
      if (!toClear.length) break;
      for (var t = 0; t < toClear.length; t++) grid[toClear[t][1]][toClear[t][0]] = null;
    }
    return grid;
  }

  global.DB = global.DB || {};
  global.DB.palette = {
    PALETTE: PALETTE,
    CODE_LEN: CODE_LEN,
    MAX_TRIES: MAX_TRIES,
    PERFECT_MAX: PERFECT_MAX,
    BLOOM_N: BLOOM_N,
    generateCode: generateCode,
    generateBloom: generateBloom,
    colorById: function (id) { return PALETTE[id]; }
  };
})(typeof window !== 'undefined' ? window : globalThis);