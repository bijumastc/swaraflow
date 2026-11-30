/* SwaraFlow — adapters for the ERP a college already runs.
 *
 * Kerala colleges mostly run Linways; others run Etlab, TCS iON, MasterSoft
 * or a local build. None of them share a format, and they do not even agree
 * on which identifier is the key: some want the class roll number, some the
 * college admission number, some the university register number.
 *
 * Two ways to meet them:
 *
 *   1. A named preset, which sets sensible defaults for that system. These
 *      are starting points, NOT reverse-engineered specifications. Every one
 *      is marked `confirm: true` and says so on screen, because publishing a
 *      guessed column order as though it were documented would be worse than
 *      useless to the teacher who trusts it.
 *
 *   2. Template matching, which needs no knowledge of the system at all: the
 *      teacher pastes the header row from their portal's own download, and
 *      SwaraFlow produces its columns in exactly that order. This is the one
 *      that works everywhere, and it is the recommended path.
 */

var SwaraAdapters = (function () {
  'use strict';

  /* ---------- the fields a portal might ask for ---------- */

  var FIELDS = {
    roll:      { label: 'Roll number',     match: /\b(roll|sl\.?\s*no|s\.?\s*no|serial|sno|slno)\b/i },
    admission: { label: 'Admission number', match: /\b(admission|admn?\.?\s*no|adm\.?no|admno)\b/i },
    register:  { label: 'Register number',  match: /\b(register|regd?\.?\s*no|regno|university\s*no|enroll?ment)\b/i },
    name:      { label: 'Student name',     match: /\b(name|student)\b/i },
    status:    { label: 'Present / absent', match: /\b(status|attendance|present|absent|p\s*\/\s*a|remark)\b/i },
    date:      { label: 'Date',             match: /\b(date|day)\b/i },
    period:    { label: 'Period',           match: /\b(period|hour|session|slot)\b/i },
    marks:     { label: 'Marks',            match: /\b(mark|marks|score|internal|ca|grade)\b/i }
  };

  var FIELD_ORDER = ['roll', 'admission', 'register', 'name', 'status',
                     'date', 'period', 'marks'];

  /* ---------- named systems ---------- */

  /* `confirm: true` means these defaults are a reasonable starting shape, not
     a documented specification. The screen says so, and points the teacher at
     template matching instead. */
  var PRESETS = [
    {
      id: 'template',
      name: 'Match my portal’s own template',
      blurb: 'The reliable option. Download one empty sheet from your portal, ' +
             'paste its header row here, and SwaraFlow produces those exact ' +
             'columns in that exact order.',
      recommended: true,
      usesHeader: true,
      profile: { delimiter: 'comma', header: true, codes: 'PA' },
      idField: 'roll'
    },
    {
      id: 'generic',
      name: 'Paste into a grid on screen',
      blurb: 'For a portal that is a web grid rather than a file upload. One ' +
             'column, roll order, tab separated — click the first cell and paste.',
      recommended: true,
      profile: { delimiter: 'tab', header: false, codes: 'PA' },
      idField: 'roll'
    },
    {
      id: 'linways',
      name: 'Linways AMS',
      blurb: 'The common choice in Kerala colleges, used across 250+ ' +
             'institutions, usually at yourcollege.linways.com.',
      confirm: true,
      profile: { delimiter: 'comma', header: true, codes: 'PA',
                 includeRoll: true, includeName: true },
      idField: 'roll'
    },
    {
      id: 'etlab',
      name: 'Etlab Campus',
      blurb: 'Also common in Kerala, particularly in KTU-affiliated colleges, ' +
             'which accept bulk uploads as Excel.',
      confirm: true,
      profile: { delimiter: 'comma', header: true, codes: 'PA',
                 includeRoll: true, includeName: true },
      idField: 'register'
    },
    {
      id: 'tcsion',
      name: 'TCS iON',
      blurb: 'Runs the e-attendance portal at a number of institutes.',
      confirm: true,
      profile: { delimiter: 'comma', header: true, codes: 'PAbs',
                 includeRoll: true, includeName: true },
      idField: 'register'
    },
    {
      id: 'mastersoft',
      name: 'MasterSoft',
      blurb: 'College attendance and ERP modules used widely outside Kerala.',
      confirm: true,
      profile: { delimiter: 'comma', header: true, codes: 'PA',
                 includeRoll: true, includeName: true },
      idField: 'admission'
    },
    {
      id: 'absentees',
      name: 'Absentees only, by admission number',
      blurb: 'Some portals want nothing but the IDs of the students who were ' +
             'away, rather than a row for every student.',
      profile: { delimiter: 'comma', header: true, codes: 'PA' },
      idField: 'admission',
      forceShape: 'absentees'
    }
  ];

  function presetById(id) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) { return PRESETS[i]; }
    }
    return PRESETS[0];
  }

  /* ---------- template matching ---------- */

  /* Takes a header row copied out of the portal and works out what each of
     its columns is. Anything unrecognised is kept as a column and left
     blank, so the shape of the sheet still lines up on upload. */
  function matchHeader(text) {
    if (!text || !text.trim()) { return []; }

    var line = text.split(/\r?\n/)[0];
    var delimiter = line.indexOf('\t') !== -1 ? '\t'
                  : line.indexOf(',') !== -1 ? ','
                  : line.indexOf(';') !== -1 ? ';' : '\t';

    return line.split(delimiter).map(function (raw) {
      var title = raw.trim().replace(/^["']|["']$/g, '');
      var field = null;

      for (var i = 0; i < FIELD_ORDER.length; i++) {
        var key = FIELD_ORDER[i];
        if (FIELDS[key].match.test(title)) { field = key; break; }
      }
      return { title: title, field: field, delimiter: delimiter };
    });
  }

  function valueFor(field, student, ctx, profile, codes) {
    switch (field) {
      case 'roll':      return student.roll;
      case 'admission': return student.admission || '';
      case 'register':  return student.register || '';
      case 'name':      return student.name;
      case 'date':      return ctx.session ? ctx.session.date : '';
      case 'period':    return ctx.session ? ctx.session.period : '';
      case 'marks': {
        if (!ctx.sheet) { return ''; }
        var m = ctx.sheet.scores[student.roll];
        return m === undefined ? '' : (m === -1 ? 'AB' : m);
      }
      case 'status': {
        if (!ctx.session) { return ''; }
        var absent = ctx.session.absent.indexOf(student.roll) !== -1;
        var late = ctx.session.late.indexOf(student.roll) !== -1;
        if (absent) { return codes.absent; }
        if (late) { return profile.lateAsPresent ? codes.present : codes.late; }
        return codes.present;
      }
      default: return '';          // a column we did not recognise
    }
  }

  /* Builds the sheet in the portal's own column order. */
  function buildFromHeader(columns, ctx, profile, codes) {
    if (!columns.length || !ctx.cls) { return ''; }
    var d = columns[0].delimiter || '\t';

    function row(cells) {
      return cells.map(function (v) {
        var s = String(v === undefined || v === null ? '' : v);
        if (d === ',' && /[",\n]/.test(s)) {
          return '"' + s.replace(/"/g, '""') + '"';
        }
        return s;
      }).join(d);
    }

    var out = [];
    if (profile.header) {
      out.push(row(columns.map(function (c) { return c.title; })));
    }
    ctx.cls.students.forEach(function (st) {
      out.push(row(columns.map(function (c) {
        return valueFor(c.field, st, ctx, profile, codes);
      })));
    });
    return out.join('\n');
  }

  /* ---------- absentees only ---------- */

  /* A row per absent student, keyed by whichever identifier the portal uses.
     Shorter than a full register and accepted by portals that treat absence
     as the exception rather than a status on every student. */
  function buildAbsentees(ctx, profile, idField) {
    if (!ctx.cls || !ctx.session) { return ''; }
    var d = profile.delimiter === 'tab' ? '\t'
          : profile.delimiter === 'pipe' ? '|' : ',';

    var label = FIELDS[idField] ? FIELDS[idField].label : 'Roll number';
    var out = [];
    if (profile.header) { out.push([label, 'Name', 'Status'].join(d)); }

    ctx.cls.students.forEach(function (st) {
      var absent = ctx.session.absent.indexOf(st.roll) !== -1;
      if (!absent) { return; }
      var id = idField === 'admission' ? (st.admission || st.roll)
             : idField === 'register' ? (st.register || st.roll)
             : st.roll;
      out.push([id, st.name, 'Absent'].join(d));
    });

    if (out.length === (profile.header ? 1 : 0)) {
      out.push(profile.header ? '' : '(no absentees)');
    }
    return out.join('\n');
  }

  return {
    FIELDS: FIELDS, FIELD_ORDER: FIELD_ORDER, PRESETS: PRESETS,
    presetById: presetById, matchHeader: matchHeader,
    buildFromHeader: buildFromHeader, buildAbsentees: buildAbsentees
  };
})();
