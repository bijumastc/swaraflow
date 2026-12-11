/* SwaraFlow — the teacher's own lexicon.
 *
 * No table of Malayalam numerals survives contact with a real voice. Dialect,
 * idiolect, the way one teacher clips a word, and the simple fact that a
 * recogniser set to English will render Malayalam as nonsense — all of it
 * breaks a hardcoded list.
 *
 * So the app stops guessing and asks. When a phrase means nothing, the
 * teacher says what it meant, and that pairing is kept. Next time it
 * resolves without a word.
 *
 * The insight this rests on: the transcription does not have to be *right*,
 * only *consistent*. If Chrome hears a teacher's "ഏഴ്" as "a yellow" every
 * time, then "a yellow" -> 7 is a perfectly good rule. This is also why the
 * same mechanism works for Tamil, Kannada or Hindi without me writing a
 * single numeral for them.
 *
 * Everything stays in this browser, like the rest of the register.
 */

var SwaraLexicon = (function () {
  'use strict';

  var KEY = 'swaraflow.lexicon.v1';
  var entries = [];        // { heard, means, kind, lang, count, at }

  /* ---------- storage ---------- */

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(entries)); }
    catch (e) { /* private mode: the session still learns, it just forgets */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { entries = JSON.parse(raw) || []; }
    } catch (e) { entries = []; }
  }

  /* ---------- matching ---------- */

  function normalise(s) {
    return (s || '')
      .toLowerCase()
      .replace(/[.,!?;:'"]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* Recognition output wobbles between attempts — a trailing vowel, a split
     word. A close match should still count, but only for phrases long enough
     that a near miss is not simply a different word. */
  function distance(a, b) {
    if (a === b) { return 0; }
    var m = a.length, n = b.length;
    if (!m || !n) { return Math.max(m, n); }
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) { prev[j] = j; }
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
        );
      }
      for (j = 0; j <= n; j++) { prev[j] = cur[j]; }
    }
    return prev[n];
  }

  function closeEnough(a, b) {
    if (a === b) { return true; }
    if (a.length < 4 || b.length < 4) { return false; }
    var d = distance(a, b);
    return d <= (a.length > 7 ? 2 : 1);
  }

  function find(phrase) {
    var p = normalise(phrase);
    if (!p) { return null; }

    var i;
    for (i = 0; i < entries.length; i++) {
      if (normalise(entries[i].heard) === p) { return entries[i]; }
    }
    for (i = 0; i < entries.length; i++) {
      if (closeEnough(normalise(entries[i].heard), p)) { return entries[i]; }
    }
    return null;
  }

  /* ---------- using what has been learned ---------- */

  /* Rewrites a spoken phrase, swapping in anything already taught, so the
     ordinary parser sees something it understands.
     *
     * Walks the words and tries the longest run first, because a two-word
     * phrase would never match once its first word had been consumed. Each
     * run is matched exactly, then loosely: the same teacher saying the same
     * word twice rarely produces the same transcription twice. */
  function apply(text) {
    if (!text || !entries.length) { return text; }

    var tokens = normalise(text).split(' ').filter(Boolean);
    var out = [];
    var used = false;
    var i = 0;

    while (i < tokens.length) {
      var hit = null;
      var span = 0;

      for (var len = Math.min(3, tokens.length - i); len >= 1; len--) {
        var phrase = tokens.slice(i, i + len).join(' ');
        var entry = find(phrase);
        if (entry) { hit = entry; span = len; break; }
      }

      if (hit) {
        out.push(hit.means);
        hit.count = (hit.count || 0) + 1;
        used = true;
        i += span;
      } else {
        out.push(tokens[i]);
        i++;
      }
    }

    if (used) { save(); }
    return out.join(' ');
  }

  /* ---------- teaching ---------- */

  /**
   * @param {string} heard  what the recogniser produced
   * @param {string} means  what it should become: a roll number, or a command
   *                        word the parser knows such as "absent" or "done"
   * @param {string} kind   'roll' | 'command'
   */
  function learn(heard, means, kind, lang) {
    var h = normalise(heard);
    if (!h || !String(means).trim()) { return null; }

    var existing = find(h);
    if (existing) {
      existing.means = String(means).trim();
      existing.kind = kind || existing.kind;
      existing.at = Date.now();
      save();
      return existing;
    }

    var entry = {
      heard: h,
      means: String(means).trim(),
      kind: kind || 'roll',
      lang: lang || '',
      count: 0,
      at: Date.now()
    };
    entries.push(entry);
    save();
    return entry;
  }

  function forget(heard) {
    var h = normalise(heard);
    entries = entries.filter(function (e) { return normalise(e.heard) !== h; });
    save();
  }

  function all() {
    return entries.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }

  function size() { return entries.length; }

  function clear() { entries = []; save(); }

  /* A teacher should be able to carry their voice to another machine, and
     see what the app believes about them. */
  function toJson() { return JSON.stringify(entries, null, 2); }

  function fromJson(text) {
    try {
      var parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) { return 0; }
      parsed.forEach(function (e) {
        if (e && e.heard && e.means) { learn(e.heard, e.means, e.kind, e.lang); }
      });
      return parsed.length;
    } catch (e) { return 0; }
  }

  load();

  return {
    apply: apply, learn: learn, forget: forget, find: find,
    all: all, size: size, clear: clear,
    toJson: toJson, fromJson: fromJson, normalise: normalise
  };
})();
