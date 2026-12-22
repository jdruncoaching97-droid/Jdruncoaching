/* Splits a planned session's km into Daniels intensities (E, M, T, I, R) and words its target paces.
   Uses the session's structured steps when it has them, otherwise reads the title and details.
   JD terminology: tempo = LT1 = M. Threshold = LT2 = T. Pure functions, no DOM. */
(function (root) {
  var V = typeof module !== 'undefined' && module.exports ? require('./vdot.js') : root.VDOT;
  var LETTERS = ['E', 'M', 'T', 'I', 'R'];
  var TYPE_ZONE = { easy: 'E', long: 'E', threshold: 'T', interval: 'I', repetition: 'R' };
  function empty() { return { E: 0, M: 0, T: 0, I: 0, R: 0 }; }
  function secPerKm(z, p) {
    return z === 'M' ? p.marathon : z === 'T' ? p.threshold : z === 'I' ? p.interval : z === 'R' ? p.repetition400 / 0.4 : (p.easyFast + p.easySlow) / 2;
  }
  function blockKm(b, z, p) {
    if (b.km != null) return Number(b.km);
    if (b.m != null) return b.m / 1000;
    var sec = b.min != null ? b.min * 60 : b.s != null ? Number(b.s) : 0;
    return sec / secPerKm(z, p);
  }
  // race or time-trial effort has no letter: file it under the intensity it is closest to
  function raceZone(km) { return km <= 6 ? 'I' : km <= 25 ? 'T' : 'M'; }

  function fromSteps(steps) {
    var out = [];
    function one(s, reps) {
      if (s.zone && s.zone !== 'E') out.push({ zone: s.zone, reps: reps, step: s });
      else if (!s.zone && s.k === 'work' && s.km >= 1) out.push({ zone: raceZone(s.km), reps: reps, step: s, race: true });
    }
    steps.forEach(function (x) { if (x.rep) x.steps.forEach(function (s) { one(s, x.rep); }); else one(x, 1); });
    return out;
  }
  function zoneWord(t) {
    if (/\b(tempo|marathon|LT1)\b/i.test(t) || /\bM\b/.test(t)) return 'M';
    if (/\b(threshold|cruise|LT2)\b/i.test(t) || /\bT\b/.test(t)) return 'T';
    if (/\b(intervals?|VO2 ?max|VO2)\b/i.test(t) || /\bI\b/.test(t)) return 'I';
    if (/\brepetitions?\b/i.test(t) || /\bR\b/.test(t)) return 'R';
    return null;
  }
  function fromText(text, type, total) {
    var out = [], m, re = /(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(km|mins?|m|secs?|s)\b([^,.;:()+\d]*)/gi;
    text = String(text || '').replace(/([x×])\s*\(/g, '$1 ').replace(/\((marathon|tempo|threshold)\)/gi, '$1');
    while ((m = re.exec(text))) {
      if (/\b(jog|easy|walk|recover\w*|warm|cool|strides?|sprints?|rest)\b/i.test(m[4]) && !zoneWord(m[4])) continue;
      if (!m[1] && /^km$/i.test(m[3]) && Number(m[2]) >= total) continue;   // "10 km threshold session" is the whole run, not the hard part
      var z = zoneWord(m[4]) || (m[1] ? zoneWord(text) || TYPE_ZONE[type] : null);
      if (!z || z === 'E') continue;
      var u = m[3].toLowerCase(), step = {}; step[u === 'km' ? 'km' : u === 'm' ? 'm' : u[0] === 'm' ? 'min' : 's'] = Number(m[2]);
      out.push({ zone: z, reps: Number(m[1] || 1), step: step });
    }
    return out;
  }
  function blocks(s) {
    if (s.steps && s.steps.length) return fromSteps(s.steps);
    if (!TYPE_ZONE[s.session_type]) return [];
    var b = fromText(s.title, s.session_type, Number(s.target_km) || Infinity);
    return b.length ? b : fromText(s.description, s.session_type, Number(s.target_km) || Infinity);
  }
  // km per intensity, adding up to target_km. known = false when a hard session gives no way to tell how much was hard.
  function split(s, paces) {
    var p = paces || V.paces(40), total = Number(s.target_km || 0), km = empty(), hard = 0, bs = blocks(s);
    if (!(total > 0)) return { km: km, known: true };
    bs.forEach(function (b) { var k = b.reps * blockKm(b.step, b.zone, p); km[b.zone] += k; hard += k; });
    if (hard > total) { LETTERS.forEach(function (z) { km[z] *= total / hard; }); hard = total; }
    km.E = total - hard;
    return { km: km, known: hard > 0 || !/^(threshold|interval|repetition)$/.test(s.session_type) };
  }
  // the same shares applied to the km actually run
  function scale(km, distance) {
    var t = LETTERS.reduce(function (a, z) { return a + km[z]; }, 0), out = empty();
    if (t > 0) LETTERS.forEach(function (z) { out[z] = km[z] / t * distance; }); else out.E = distance;
    return out;
  }
  function targets(s, paces) {
    var type = s.session_type, base = TYPE_ZONE[type], bs = blocks(s).filter(function (b) { return !b.race; }), seen = {}, list = [];
    if (!base) return [];
    if (base === 'E') list.push({ zone: 'E' });
    bs.forEach(function (b) { if (!seen[b.zone]) { seen[b.zone] = 1; list.push(b); } });
    if (!list.length) list.push({ zone: base });
    var hills = /\bhill/i.test(s.title || '') && base !== 'E';
    return list.map(function (b) {
      if (!paces || hills) return b.zone + ' effort';
      if (b.zone === 'E') return 'E ' + V.fmtPace(paces.easyFast) + '–' + V.fmtPace(paces.easySlow) + '/km';
      if (b.zone === 'R') {
        var m = (b.step && b.step.m) || 400, sec = paces.repetition400 * m / 400;
        return 'R ' + (sec < 60 ? Math.round(sec) + ' s' : V.fmtPace(sec)) + ' per ' + m + ' m';
      }
      return b.zone + ' ' + V.fmtPace(secPerKm(b.zone, paces)) + '/km';
    });
  }
  var api = { LETTERS: LETTERS, empty: empty, split: split, scale: scale, targets: targets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Intensity = api;
})(this);
