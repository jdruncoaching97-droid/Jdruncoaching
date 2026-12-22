/* Daniels/Gilbert VDOT maths. Pure functions, no DOM. */
(function (root) {
  // Oxygen cost of running at velocity v (m/min)
  function vo2(v) { return -4.6 + 0.182258 * v + 0.000104 * v * v; }
  // Fraction of VO2max a runner can hold for t minutes
  function frac(t) { return 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); }
  function vdotFromRace(distM, seconds) {
    var t = seconds / 60, v = distM / t;
    return vo2(v) / frac(t);
  }
  // velocity (m/min) that costs a given VO2
  function velocityForVo2(x) {
    var a = 0.000104, b = 0.182258, c = -4.6 - x;
    return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  }
  // fraction of VDOT used for each intensity: only for VDOTs outside the table and the Garmin easy range
  var ZONES = { Elow: 0.63, Ehigh: 0.73, M: 0.815, T: 0.88, I: 0.98, R: 1.09 };
  function secPerKm(vdot, f) { return 1000 / velocityForVo2(vdot * f) * 60; }
  function formula(vdot) {
    return [secPerKm(vdot, (ZONES.Elow + ZONES.Ehigh) / 2), secPerKm(vdot, ZONES.M) * MILE, secPerKm(vdot, ZONES.T), secPerKm(vdot, ZONES.I), secPerKm(vdot, ZONES.R) * 0.2, secPerKm(vdot, ZONES.R) * 0.4];
  }
  /* Joe's pace table (vdot-tables.pdf, Table 2), in seconds:
     [VDOT, E per km, M per mile, T per km, I per km, R per 200 m, R per 400 m]
     The table has no I per km below VDOT 36, so those rows use its I per 400 m x 2.5. */
  var MILE = 1.609344, TABLE = [
    [30, 457, 662, 384, 355, 67, 136], [32, 436, 629, 365, 335, 63, 128], [34, 416, 600, 348, 320, 60, 122], [36, 398, 573, 333, 307, 57, 115],
    [38, 382, 548, 319, 294, 54, 110], [40, 367, 526, 306, 282, 52, 106], [42, 353, 505, 294, 271, 50, 102], [44, 340, 486, 283, 261, 48, 98],
    [45, 334, 477, 278, 256, 47, 96], [46, 328, 468, 273, 252, 46, 94], [47, 323, 460, 269, 247, 45, 92], [48, 317, 452, 264, 243, 44, 90],
    [49, 312, 444, 260, 239, 44, 89], [50, 307, 437, 255, 235, 43, 87], [51, 302, 429, 251, 231, 42, 86], [52, 298, 422, 247, 228, 42, 85],
    [53, 293, 416, 244, 224, 41, 84], [54, 289, 409, 240, 221, 40, 82], [55, 285, 403, 236, 217, 40, 81], [56, 280, 397, 233, 214, 39, 80],
    [57, 276, 391, 230, 211, 39, 79], [58, 273, 385, 225, 208, 38, 77], [59, 269, 379, 223, 205, 37, 76], [60, 265, 374, 220, 203, 37, 75],
    [61, 262, 369, 217, 200, 36, 74], [62, 258, 364, 214, 197, 36, 73], [63, 255, 359, 212, 195, 35, 72], [64, 252, 354, 209, 192, 35, 71],
    [65, 249, 349, 206, 190, 34, 70], [66, 245, 345, 204, 188, 34, 69], [67, 242, 340, 201, 185, 33, 68], [68, 240, 336, 199, 183, 33, 67],
    [69, 237, 332, 196, 181, 32, 66], [70, 234, 328, 194, 179, 32, 65], [71, 231, 324, 192, 177, 31, 64], [72, 229, 320, 190, 175, 31, 63],
    [73, 226, 316, 188, 173, 31, 62], [74, 224, 312, 186, 171, 30, 62], [75, 221, 309, 184, 169, 30, 61], [76, 219, 305, 182, 168, 29, 60],
    [77, 216, 301, 180, 166, 29, 59], [78, 214, 298, 178, 164, 29, 59], [79, 212, 295, 176, 162, 28, 58], [80, 210, 292, 174, 161, 28, 58],
    [81, 208, 289, 173, 159, 28, 57], [82, 206, 286, 171, 158, 27, 56], [83, 204, 283, 169, 156, 27, 56], [84, 202, 280, 168, 155, 27, 55],
    [85, 200, 277, 166, 153, 27, 55]
  ];
  // The table's own values on its rows, a straight line between rows. Outside it, the formula carried on from the nearest end row.
  function fromTable(vdot) {
    var first = TABLE[0], last = TABLE[TABLE.length - 1], i;
    if (vdot < first[0] || vdot > last[0]) {
      var end = vdot < first[0] ? first : last, here = formula(vdot), there = formula(end[0]);
      return here.map(function (x, k) { return x * end[k + 1] / there[k]; });
    }
    for (i = 0; i < TABLE.length - 1 && TABLE[i + 1][0] < vdot; i++);
    var a = TABLE[i], b = TABLE[i + 1], f = (vdot - a[0]) / (b[0] - a[0]);
    return a.slice(1).map(function (x, k) { return x + (b[k + 1] - x) * f; });
  }
  function inTable(vdot) { return vdot >= TABLE[0][0] && vdot <= TABLE[TABLE.length - 1][0]; }
  function paces(vdot) {
    var t = fromTable(Number(vdot));
    return {
      easy: t[0], marathon: t[1] / MILE, threshold: t[2], interval: t[3], repetition200: t[4], repetition400: t[5],
      // the watch needs a range for easy running, so Garmin downloads keep the formula's band around the table's pace
      easyFast: secPerKm(vdot, ZONES.Ehigh), easySlow: secPerKm(vdot, ZONES.Elow)
    };
  }
  // time (seconds) a runner of this VDOT would run a distance: bisection on time
  function raceSeconds(vdot, distM) {
    var lo = distM / 600 * 60, hi = distM / 60 * 60;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (vdotFromRace(distM, mid) > vdot) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function fmtPace(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function fmtTime(sec) {
    sec = Math.round(sec);
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  // "mm:ss" or "h:mm:ss" (or plain minutes) -> seconds, NaN if invalid
  function parseDuration(str) {
    var p = String(str).trim().split(':').map(Number);
    if (!p.length || p.length > 3 || p.some(function (n) { return !isFinite(n) || n < 0; })) return NaN;
    if (p.length === 1) return p[0] * 60;
    if (p.length === 2) return p[0] * 60 + p[1];
    return p[0] * 3600 + p[1] * 60 + p[2];
  }
  var api = { vdotFromRace: vdotFromRace, paces: paces, inTable: inTable, raceSeconds: raceSeconds, fmtPace: fmtPace, fmtTime: fmtTime, parseDuration: parseDuration };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VDOT = api;
})(this);
