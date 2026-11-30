/* SwaraFlow — the export layer.
 *
 * This is the module that decides whether the app is useful or just a second
 * place to type. Colleges mandate an ERP or a university portal, and a
 * teacher will not enter attendance twice. So SwaraFlow is a capture layer:
 * speak it here, then hand it to the portal in exactly the shape the portal
 * wants.
 *
 * Most portals are web grids you paste into, which is why tab-separated
 * output and a single roll-ordered column matter more than a pretty CSV.
 */

var SwaraExport = (function () {
  'use strict';

  /* ---------- codes ---------- */

  var CODE_SETS = {
    'PA':      { present: 'P',       absent: 'A',      late: 'L',  label: 'P / A / L' },
    'PAbs':    { present: 'Present', absent: 'Absent', late: 'Late', label: 'Present / Absent' },
    '10':      { present: '1',       absent: '0',      late: '1',  label: '1 / 0' },
    'blank':   { present: '',        absent: 'A',      late: 'L',  label: 'Blank for present, A for absent' },
    'tick':    { present: '✓',  absent: '✗', late: 'L',  label: '✓ / ✗' }
  };

  var DELIMITERS = {
    tab:   { char: '\t', label: 'Tab — for pasting into a portal grid or Excel' },
    comma: { char: ',',  label: 'Comma — for a .csv file' },
    pipe:  { char: '|',  label: 'Pipe' }
  };

  /* A profile is how one college's portal wants its data. A teacher sets it
     once and never thinks about it again. */
  var DEFAULT_PROFILE = {
    codes: 'PA',
    delimiter: 'tab',
    header: true,
    includeName: true,
    includeRoll: true,
    lateAsPresent: true,
    dateFormat: 'iso'      // iso | dmy | short
  };

  function codes(profile) { return CODE_SETS[profile.codes] || CODE_SETS.PA; }
  function delim(profile) {
    return (DELIMITERS[profile.delimiter] || DELIMITERS.tab).char;
  }

  function formatDate(iso, fmt) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) { return iso; }
    var p = iso.split('-');
    if (fmt === 'dmy')   { return p[2] + '/' + p[1] + '/' + p[0]; }
    if (fmt === 'short') { return p[2] + '/' + p[1]; }
    return iso;
  }

  function statusCode(profile, isAbsent, isLate) {
    var c = codes(profile);
    if (isAbsent) { return c.absent; }
    if (isLate)   { return profile.lateAsPresent ? c.present : c.late; }
    return c.present;
  }

  function rows2text(rows, profile) {
    var d = delim(profile);
    return rows.map(function (r) {
      return r.map(function (cell) {
        var v = String(cell === undefined || cell === null ? '' : cell);
        /* Only a comma file needs quoting; a tab file pastes better without. */
        if (d === ',' && /[",\n]/.test(v)) {
          return '"' + v.replace(/"/g, '""') + '"';
        }
        return v;
      }).join(d);
    }).join('\n');
  }

  /* ---------- the shapes a portal asks for ---------- */

  /* 1. One column, roll order, nothing else. The teacher clicks the first
     cell of the portal's grid and pastes. This is the one that actually
     saves the second data entry. */
  function sessionColumn(cls, session, profile) {
    var rows = [];
    if (profile.header) { rows.push(['Status']); }
    cls.students.forEach(function (s) {
      rows.push([statusCode(profile,
        session.absent.indexOf(s.roll) !== -1,
        session.late.indexOf(s.roll) !== -1)]);
    });
    return rows2text(rows, profile);
  }

  /* 2. One session with identifying columns, for portals that want a table. */
  function sessionTable(cls, session, profile) {
    var rows = [];
    var head = [];
    if (profile.includeRoll) { head.push('Roll'); }
    if (profile.includeName) { head.push('Name'); }
    head.push('Status');
    if (profile.header) { rows.push(head); }

    cls.students.forEach(function (s) {
      var r = [];
      if (profile.includeRoll) { r.push(s.roll); }
      if (profile.includeName) { r.push(s.name); }
      r.push(statusCode(profile,
        session.absent.indexOf(s.roll) !== -1,
        session.late.indexOf(s.roll) !== -1));
      rows.push(r);
    });
    return rows2text(rows, profile);
  }

  /* 3. The register: students down, dates across. What a printed register
     looks like, and what many ERPs accept as a bulk upload. */
  function registerGrid(cls, sessions, profile) {
    var dated = sessions.filter(function (s) {
      return /^\d{4}-\d{2}-\d{2}$/.test(s.date);
    });
    var rows = [];
    var head = [];
    if (profile.includeRoll) { head.push('Roll'); }
    if (profile.includeName) { head.push('Name'); }
    dated.forEach(function (s) {
      head.push(formatDate(s.date, profile.dateFormat) + ' P' + s.period);
    });
    if (profile.header) { rows.push(head); }

    cls.students.forEach(function (st) {
      var r = [];
      if (profile.includeRoll) { r.push(st.roll); }
      if (profile.includeName) { r.push(st.name); }
      dated.forEach(function (s) {
        r.push(statusCode(profile,
          s.absent.indexOf(st.roll) !== -1,
          s.late.indexOf(st.roll) !== -1));
      });
      rows.push(r);
    });
    return rows2text(rows, profile);
  }

  /* 4. One row per student per session. The shape most ERP importers and
     database loads actually want. */
  function flatLog(cls, sessions, profile) {
    var rows = [];
    if (profile.header) { rows.push(['Date', 'Period', 'Roll', 'Name', 'Status']); }
    sessions.filter(function (s) {
      return /^\d{4}-\d{2}-\d{2}$/.test(s.date);
    }).forEach(function (s) {
      cls.students.forEach(function (st) {
        rows.push([
          formatDate(s.date, profile.dateFormat), s.period, st.roll, st.name,
          statusCode(profile,
            s.absent.indexOf(st.roll) !== -1,
            s.late.indexOf(st.roll) !== -1)
        ]);
      });
    });
    return rows2text(rows, profile);
  }

  /* 5. Cumulative percentage, which is what gets pasted into the exam
     eligibility sheet at the end of term. */
  function summary(stats, profile) {
    var rows = [];
    if (profile.header) { rows.push(['Roll', 'Name', 'Attended', 'Total', 'Percent']); }
    stats.forEach(function (s) {
      rows.push([s.roll, s.name, s.attended, s.total, s.percent]);
    });
    return rows2text(rows, profile);
  }

  /* 6. Marks, as a pasteable column or a table. */
  function marksColumn(cls, sheet, profile) {
    var rows = [];
    if (profile.header) { rows.push([sheet.title]); }
    cls.students.forEach(function (s) {
      var v = sheet.scores[s.roll];
      rows.push([v === undefined ? '' : (v === -1 ? 'AB' : v)]);
    });
    return rows2text(rows, profile);
  }

  function marksTable(cls, sheet, profile) {
    var rows = [];
    var head = [];
    if (profile.includeRoll) { head.push('Roll'); }
    if (profile.includeName) { head.push('Name'); }
    head.push(sheet.title + ' (max ' + sheet.max + ')');
    if (profile.header) { rows.push(head); }

    cls.students.forEach(function (s) {
      var r = [];
      if (profile.includeRoll) { r.push(s.roll); }
      if (profile.includeName) { r.push(s.name); }
      var v = sheet.scores[s.roll];
      r.push(v === undefined ? '' : (v === -1 ? 'AB' : v));
      rows.push(r);
    });
    return rows2text(rows, profile);
  }

  /* ---------- catalogue ---------- */

  var SHAPES = [
    { id: 'session-column', label: 'Today’s column, roll order',
      note: 'Nothing but the status column. Click the first cell of the portal grid and paste.',
      kind: 'session' },
    { id: 'session-table', label: 'Today’s class, as a table',
      note: 'Roll, name and status for this one period.', kind: 'session' },
    { id: 'register-grid', label: 'Register: students down, dates across',
      note: 'What a paper register looks like. Many ERP bulk uploads want this.',
      kind: 'range' },
    { id: 'flat-log', label: 'One row per student per class',
      note: 'Date, period, roll, status. The shape most importers accept.',
      kind: 'range' },
    { id: 'summary', label: 'Cumulative percentage',
      note: 'For the exam eligibility list at the end of term.', kind: 'range' },
    { id: 'marks-column', label: 'Marks column, roll order',
      note: 'Just the marks, for pasting into a portal grid.', kind: 'marks' },
    { id: 'marks-table', label: 'Marks with roll and name',
      note: 'A checkable sheet for the department file.', kind: 'marks' }
  ];

  /**
   * @param {string} shapeId
   * @param {object} ctx  { cls, session, sessions, stats, sheet }
   * @param {object} profile
   */
  function build(shapeId, ctx, profile) {
    var p = {};
    Object.keys(DEFAULT_PROFILE).forEach(function (k) {
      p[k] = (profile && profile[k] !== undefined) ? profile[k] : DEFAULT_PROFILE[k];
    });

    switch (shapeId) {
      case 'session-column': return sessionColumn(ctx.cls, ctx.session, p);
      case 'session-table':  return sessionTable(ctx.cls, ctx.session, p);
      case 'register-grid':  return registerGrid(ctx.cls, ctx.sessions, p);
      case 'flat-log':       return flatLog(ctx.cls, ctx.sessions, p);
      case 'summary':        return summary(ctx.stats, p);
      case 'marks-column':   return marksColumn(ctx.cls, ctx.sheet, p);
      case 'marks-table':    return marksTable(ctx.cls, ctx.sheet, p);
      default:               return '';
    }
  }

  function shapeById(id) {
    for (var i = 0; i < SHAPES.length; i++) {
      if (SHAPES[i].id === id) { return SHAPES[i]; }
    }
    return null;
  }

  function extensionFor(profile) {
    return (profile && profile.delimiter === 'comma') ? 'csv' : 'tsv';
  }

  return {
    SHAPES: SHAPES, CODE_SETS: CODE_SETS, DELIMITERS: DELIMITERS,
    DEFAULT_PROFILE: DEFAULT_PROFILE,
    build: build, shapeById: shapeById, extensionFor: extensionFor
  };
})();
