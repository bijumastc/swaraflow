/* SwaraFlow — understanding what the teacher just said.
 *
 * The teacher names only the absentees; everyone else is present. This file
 * turns a spoken phrase into an instruction the app can apply, and — just as
 * important — says when it is not sure.
 *
 * Marking a student absent by mistake is not a cosmetic bug. Attendance
 * shortage is what bars a student from a university exam, so a number the
 * recogniser may have misheard is flagged for confirmation rather than
 * silently accepted.
 */

var SwaraParse = (function () {
  'use strict';

  /* ---------- number words ---------- */

  var ONES = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9
  };

  var TEENS = {
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
    fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
  };

  var TENS = {
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };

  /* Malayalam numerals, in both the romanised form that en-IN recognition
     tends to return and the Malayalam script that ml-IN returns.
     Covering 1 to 20 and the tens, because a roll call that stops at ten is
     no use in a class of sixty. */
  var MALAYALAM_NUMBERS = {
    'onnu': 1, 'randu': 2, 'rendu': 2, 'moonu': 3, 'moonnu': 3,
    'naalu': 4, 'nalu': 4, 'anchu': 5, 'anju': 5, 'aaru': 6, 'aru': 6,
    'ezhu': 7, 'ettu': 8, 'onpathu': 9, 'onbathu': 9, 'ombathu': 9,
    'pathu': 10, 'patthu': 10,
    'pathinonnu': 11, 'panthrandu': 12, 'pantrandu': 12,
    'pathimoonnu': 13, 'pathimoonu': 13, 'pathinalu': 14, 'pathinaalu': 14,
    'pathinanchu': 15, 'pathinanju': 15, 'pathinaaru': 16, 'pathinaru': 16,
    'pathinezhu': 17, 'pathinettu': 18,
    'patthombathu': 19, 'pathonpathu': 19, 'patthonpathu': 19,
    'irupathu': 20, 'irupathe': 20, 'muppathu': 30, 'muppathe': 30,
    'naalpathu': 40, 'nalpathu': 40, 'ampathu': 50, 'anpathu': 50,
    'arupathu': 60, 'aruppathu': 60,

    '\u0D12\u0D28\u0D4D\u0D28\u0D4D': 1,
    '\u0D30\u0D23\u0D4D\u0D1F\u0D4D': 2,
    '\u0D2E\u0D42\u0D28\u0D4D\u0D28\u0D4D': 3,
    '\u0D28\u0D3E\u0D32\u0D4D': 4,
    '\u0D05\u0D1E\u0D4D\u0D1A\u0D4D': 5,
    '\u0D06\u0D31\u0D4D': 6,
    '\u0D0F\u0D34\u0D4D': 7,
    '\u0D0E\u0D1F\u0D4D\u0D1F\u0D4D': 8,
    '\u0D12\u0D2E\u0D4D\u0D2A\u0D24\u0D4D': 9,
    '\u0D2A\u0D24\u0D4D\u0D24\u0D4D': 10,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D46\u0D3E\u0D28\u0D4D\u0D28\u0D4D': 11,
    '\u0D2A\u0D28\u0D4D\u0D24\u0D4D\u0D30\u0D23\u0D4D\u0D1F\u0D4D': 12,
    '\u0D2A\u0D24\u0D3F\u0D2E\u0D42\u0D28\u0D4D\u0D28\u0D4D': 13,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D3E\u0D32\u0D4D': 14,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D1E\u0D4D\u0D1A\u0D4D': 15,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D3E\u0D31\u0D4D': 16,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D47\u0D34\u0D4D': 17,
    '\u0D2A\u0D24\u0D3F\u0D28\u0D46\u0D1F\u0D4D\u0D1F\u0D4D': 18,
    '\u0D2A\u0D24\u0D4D\u0D24\u0D4A\u0D2E\u0D4D\u0D2A\u0D24\u0D4D': 19,
    '\u0D07\u0D30\u0D41\u0D2A\u0D24\u0D4D': 20,
    '\u0D2E\u0D41\u0D2A\u0D4D\u0D2A\u0D24\u0D4D': 30,
    '\u0D28\u0D3E\u0D32\u0D4D\u0D2A\u0D24\u0D4D': 40,
    '\u0D05\u0D2E\u0D4D\u0D2A\u0D24\u0D4D': 50,
    '\u0D05\u0D31\u0D41\u0D2A\u0D24\u0D4D': 60
  };

  /* Malayalam writes 21 as one word, "irupathiyonnu", not as two. These are
     the joining forms of the tens, so a compound can be split back apart. */
  var MALAYALAM_TENS_PREFIX = [
    { form: 'irupathi', value: 20 }, { form: 'irupathy', value: 20 },
    { form: 'muppathi', value: 30 }, { form: 'muppathy', value: 30 },
    { form: 'naalpathi', value: 40 }, { form: 'nalpathi', value: 40 },
    { form: 'ampathi', value: 50 }, { form: 'anpathi', value: 50 },
    { form: '\u0D07\u0D30\u0D41\u0D2A\u0D24\u0D4D\u0D24\u0D3F', value: 20 },
    { form: '\u0D2E\u0D41\u0D2A\u0D4D\u0D2A\u0D24\u0D4D\u0D24\u0D3F', value: 30 },
    { form: '\u0D28\u0D3E\u0D32\u0D4D\u0D2A\u0D24\u0D4D\u0D24\u0D3F', value: 40 },
    { form: '\u0D05\u0D2E\u0D4D\u0D2A\u0D24\u0D4D\u0D24\u0D3F', value: 50 }
  ];

  /* The ones as they appear after a tens prefix. "y" is the glide Malayalam
     inserts before a vowel: irupathi + onnu becomes irupathiyonnu. */
  var MALAYALAM_ONES_SUFFIX = {
    'yonnu': 1, 'onnu': 1, 'randu': 2, 'rendu': 2, 'moonnu': 3, 'moonu': 3,
    'naalu': 4, 'nalu': 4, 'yanchu': 5, 'anchu': 5, 'anju': 5,
    'yaaru': 6, 'aaru': 6, 'aru': 6, 'yezhu': 7, 'ezhu': 7,
    'yettu': 8, 'ettu': 8, 'yonpathu': 9, 'onpathu': 9, 'ombathu': 9,
    '\u0D2F\u0D4A\u0D28\u0D4D\u0D28\u0D4D': 1,
    '\u0D30\u0D23\u0D4D\u0D1F\u0D4D': 2,
    '\u0D2E\u0D42\u0D28\u0D4D\u0D28\u0D4D': 3,
    '\u0D28\u0D3E\u0D32\u0D4D': 4,
    '\u0D2F\u0D1E\u0D4D\u0D1A\u0D4D': 5,
    '\u0D2F\u0D3E\u0D31\u0D4D': 6,
    '\u0D2F\u0D47\u0D34\u0D4D': 7,
    '\u0D2F\u0D46\u0D1F\u0D4D\u0D1F\u0D4D': 8,
    '\u0D2F\u0D4A\u0D2E\u0D4D\u0D2A\u0D24\u0D4D': 9
  };

  /* Splits a joined Malayalam numeral such as "irupathiyonnu" into 20 + 1.
     Returns null when the token is not one. */
  function malayalamCompound(token) {
    for (var i = 0; i < MALAYALAM_TENS_PREFIX.length; i++) {
      var p = MALAYALAM_TENS_PREFIX[i];
      if (token.length <= p.form.length || token.indexOf(p.form) !== 0) { continue; }
      var rest = token.slice(p.form.length);
      if (MALAYALAM_ONES_SUFFIX[rest] !== undefined) {
        return p.value + MALAYALAM_ONES_SUFFIX[rest];
      }
    }
    return null;
  }

  /* Pairs the recogniser mixes up in Indian-accented English. Flagged only
     when both readings are real roll numbers in this class. */
  var CONFUSABLE = {
    13: 30, 30: 13, 14: 40, 40: 14, 15: 50, 50: 15,
    16: 60, 60: 16, 17: 70, 70: 17, 18: 80, 80: 18, 19: 90, 90: 19
  };

  /* ---------- command vocabulary ---------- */

  var WORDS = {
    absent:  ['absent', 'absentees', 'absentee', 'missing', 'illa'],
    present: ['present', 'here', 'hajar', 'attending', 'ഹാജര്'],
    remove:  ['remove', 'delete', 'cancel', 'undo', 'scratch', 'mistake', 'wrong'],
    add:     ['also', 'add', 'plus', 'and also', 'one more'],
    late:    ['late', 'latecomer', 'latecomers', 'came late'],
    confirm: ['yes', 'correct', 'right', 'confirm', 'save', 'done', 'ok',
              'okay', 'sheri', 'athe', 'shari'],
    reject:  ['no', 'not right', 'incorrect', 'alla', 'wrong one'],
    clear:   ['clear', 'reset', 'start again', 'start over', 'clear all']
  };

  function hasWord(text, list) {
    for (var i = 0; i < list.length; i++) {
      var re = new RegExp('(^|\\s)' + list[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
                          '(?=\\s|$|[,.!?])', 'i');
      if (re.test(text)) { return true; }
    }
    return false;
  }

  /* ---------- tokenising ---------- */

  function normalise(text) {
    return (text || '')
      .toLowerCase()
      .replace(/[^\w\s,ഀ-ൿ-]/g, ' ')
      .replace(/-/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* Walks the words and pulls out roll numbers, remembering which word each
     number came from so a misheard "fifteen" can be questioned later. */
  function extractNumbers(text) {
    var tokens = normalise(text).split(/[\s,]+/).filter(Boolean);
    var found = [];     // { value, word, rangeTo }
    var i = 0;

    while (i < tokens.length) {
      var t = tokens[i];
      var value = null;
      var word = t;
      var consumed = 1;

      if (/^\d{1,3}$/.test(t)) {
        value = parseInt(t, 10);
      } else if (TENS[t] !== undefined) {
        /* "twenty three" is one number; "twenty" alone is another. */
        var next = tokens[i + 1];
        if (next && ONES[next] !== undefined) {
          value = TENS[t] + ONES[next];
          word = t + ' ' + next;
          consumed = 2;
        } else {
          value = TENS[t];
        }
      } else if (TEENS[t] !== undefined) {
        value = TEENS[t];
      } else if (ONES[t] !== undefined) {
        value = ONES[t];
      } else if (MALAYALAM_NUMBERS[t] !== undefined) {
        value = MALAYALAM_NUMBERS[t];
        /* "irupathu onnu" said as two words, the way English does it. */
        var mNext = tokens[i + 1];
        if (value >= 20 && value % 10 === 0 && mNext &&
            MALAYALAM_NUMBERS[mNext] !== undefined &&
            MALAYALAM_NUMBERS[mNext] >= 1 && MALAYALAM_NUMBERS[mNext] <= 9) {
          value += MALAYALAM_NUMBERS[mNext];
          word = t + ' ' + mNext;
          consumed = 2;
        }
      } else if (malayalamCompound(t) !== null) {
        value = malayalamCompound(t);
      }

      if (value !== null) {
        found.push({ value: value, word: word, index: i });
      }
      i += consumed;
    }

    return { numbers: found, tokens: tokens };
  }

  /* "fifteen to eighteen" and "15 through 18" expand to every roll between. */
  function expandRanges(numbers, tokens) {
    var RANGE = ['to', 'through', 'till', 'until', 'upto', 'thru'];
    var out = [];
    var skip = {};

    for (var n = 0; n < numbers.length; n++) {
      if (skip[n]) { continue; }
      var cur = numbers[n];
      var nxt = numbers[n + 1];
      if (nxt) {
        var between = tokens.slice(cur.index + 1, nxt.index);
        var isRange = between.length === 1 && RANGE.indexOf(between[0]) !== -1;
        if (isRange && nxt.value > cur.value && nxt.value - cur.value <= 40) {
          for (var v = cur.value; v <= nxt.value; v++) {
            out.push({ value: v, word: cur.word + ' to ' + nxt.word, fromRange: true });
          }
          skip[n + 1] = true;
          continue;
        }
      }
      out.push(cur);
    }
    return out;
  }

  /* ---------- the public parse ---------- */

  /**
   * @param {string} text   what the teacher said
   * @param {object} opts   { maxRoll, lookupName }
   */
  function parse(text, opts) {
    opts = opts || {};
    var maxRoll = opts.maxRoll || 999;

    /* Anything this teacher has already taught the app is swapped in before
       the built-in tables are consulted, so their own way of saying a number
       always wins over my guess at how Malayalam is spelled. */
    var taught = (typeof SwaraLexicon !== 'undefined')
      ? SwaraLexicon.apply(text) : text;
    var clean = normalise(taught);

    var result = {
      action: 'none',
      rolls: [],
      confusable: [],
      outOfRange: [],
      names: [],
      raw: text || '',
      heard: text || '',
      empty: !clean
    };

    if (!clean) { return result; }

    var extracted = extractNumbers(clean);
    var numbers = expandRanges(extracted.numbers, extracted.tokens);

    /* Decide what the teacher wants done. Order matters: "23 is present" is
       a correction, not a new absence, even though it names a roll. */
    if (hasWord(clean, WORDS.clear)) {
      result.action = 'clear';
      return result;
    }

    /* With no roll number in the phrase, "yes" and "no" are a verdict on the
       read-back. With one, the same words open a correction: "no, 23 is
       present" is an instruction, not a rejection. */
    if (!numbers.length) {
      if (hasWord(clean, WORDS.confirm)) {
        result.action = 'confirm';
        return result;
      }
      if (hasWord(clean, WORDS.reject)) {
        result.action = 'reject';
        return result;
      }
    }

    if (hasWord(clean, WORDS.present) || hasWord(clean, WORDS.remove)) {
      result.action = 'remove';
    } else if (hasWord(clean, WORDS.late)) {
      result.action = 'late';
    } else if (hasWord(clean, WORDS.add)) {
      result.action = 'add';
    } else if (numbers.length) {
      result.action = 'list';
    } else if (hasWord(clean, WORDS.absent)) {
      result.action = 'list';
    }

    /* Sort, de-duplicate, and separate out anything impossible. */
    var seen = {};
    numbers.forEach(function (n) {
      if (n.value < 1 || n.value > maxRoll) {
        if (result.outOfRange.indexOf(n.value) === -1) {
          result.outOfRange.push(n.value);
        }
        return;
      }
      if (seen[n.value]) { return; }
      seen[n.value] = true;
      result.rolls.push(n.value);

      /* Only a genuine ambiguity is worth a question: the other reading has
         to be a real roll number in this class, and the teacher has to have
         said the word rather than a digit. */
      var alt = CONFUSABLE[n.value];
      if (alt && alt <= maxRoll && !n.fromRange && !/^\d+$/.test(n.word)) {
        result.confusable.push({ value: n.value, alt: alt, word: n.word });
      }
    });
    result.rolls.sort(function (a, b) { return a - b; });

    /* Names, when the teacher says one instead of a number. */
    if (!result.rolls.length && opts.lookupName) {
      var stop = ['absent', 'present', 'is', 'and', 'the', 'also', 'late',
                  'remove', 'add', 'today', 'sir', 'madam'];
      var candidates = extracted.tokens.filter(function (t) {
        return t.length >= 3 && stop.indexOf(t) === -1 && !/^\d+$/.test(t);
      });
      candidates.forEach(function (c) {
        var matches = opts.lookupName(c);
        if (matches.length) {
          result.names.push({ text: c, matches: matches });
          if (matches.length === 1 && result.rolls.indexOf(matches[0].roll) === -1) {
            result.rolls.push(matches[0].roll);
            if (result.action === 'none') { result.action = 'list'; }
          }
        }
      });
      result.rolls.sort(function (a, b) { return a - b; });
    }

    return result;
  }

  /* ---------- read-back ---------- */

  /* The sentence the app speaks before anything is saved. Reading the list
     back is the whole safety mechanism: the teacher hears what was recorded
     while still facing the class and can correct it on the spot. */
  function readback(absent, late, total) {
    var n = absent.length;
    var parts = [];

    if (n === 0) {
      parts.push('No absentees. All ' + total + ' present.');
    } else {
      parts.push(n === 1 ? '1 absent:' : n + ' absent:');
      parts.push(absent.join(', ') + '.');
      parts.push('Present ' + (total - n) + ' of ' + total + '.');
    }
    if (late && late.length) {
      parts.push((late.length === 1 ? '1 late: ' : late.length + ' late: ') +
                 late.join(', ') + '.');
    }
    return parts.join(' ');
  }

  /* ---------- marks ---------- */

  var MARK_WORDS = {
    absent:  ['absent', 'ab', 'did not write', 'not written', 'missing'],
    skip:    ['skip', 'leave', 'later', 'pass'],
    back:    ['back', 'previous', 'go back', 'before'],
    repeat:  ['repeat', 'again', 'who', 'say again'],
    stop:    ['stop', 'done', 'finish', 'finished', 'end', 'enough'],
    zero:    ['zero', 'nil', 'nothing', 'none']
  };

  /* Entering marks is a different grammar from attendance. Scripts come in
     roll order, so the teacher mostly just reads the number off each one and
     the app advances. Naming a roll explicitly jumps to it, which is how a
     correction gets made.
     *
     * @param {string} text  what was said
     * @param {object} opts  { max, maxRoll }
     */
  function parseMark(text, opts) {
    opts = opts || {};
    var max = opts.max || 100;
    var maxRoll = opts.maxRoll || 999;
    var taught = (typeof SwaraLexicon !== 'undefined')
      ? SwaraLexicon.apply(text) : text;
    var clean = normalise(taught);

    var out = {
      action: 'none', value: null, roll: null,
      overMax: false, raw: text || ''
    };
    if (!clean) { return out; }

    if (hasWord(clean, MARK_WORDS.stop))   { out.action = 'stop';   return out; }
    if (hasWord(clean, MARK_WORDS.back))   { out.action = 'back';   return out; }
    if (hasWord(clean, MARK_WORDS.repeat)) { out.action = 'repeat'; return out; }
    if (hasWord(clean, MARK_WORDS.skip))   { out.action = 'skip';   return out; }
    if (hasWord(clean, MARK_WORDS.absent)) { out.action = 'absent'; return out; }

    var nums = extractNumbers(clean).numbers;

    if (hasWord(clean, MARK_WORDS.zero) && !nums.length) {
      out.action = 'score';
      out.value = 0;
      return out;
    }
    if (!nums.length) { return out; }

    /* "roll seven, eighteen" — an explicit roll followed by its mark. Two
       bare numbers mean the same thing, because a teacher reading a single
       script says one number, not two. */
    var saysRoll = /\broll\b|\bnumber\b/.test(clean);
    if ((saysRoll && nums.length >= 2) || (!saysRoll && nums.length === 2)) {
      var r = nums[0].value;
      var v = nums[1].value;
      if (r >= 1 && r <= maxRoll) {
        out.action = 'direct';
        out.roll = r;
        out.value = v;
        out.overMax = v > max;
        return out;
      }
    }

    /* A single number is the mark for whoever is on screen. */
    out.action = 'score';
    out.value = nums[0].value;
    out.overMax = out.value > max;
    if (saysRoll && nums.length === 1) {
      /* "roll twelve" on its own jumps to that student without scoring. */
      out.action = 'goto';
      out.roll = nums[0].value;
      out.value = null;
    }
    return out;
  }

  return {
    parse: parse,
    parseMark: parseMark,
    readback: readback,
    extractNumbers: extractNumbers,
    CONFUSABLE: CONFUSABLE
  };
})();
