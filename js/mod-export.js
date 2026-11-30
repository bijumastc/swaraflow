/* SwaraFlow — the export screen.
 *
 * The college portal stays the record. This screen's only job is to hand it
 * the data in exactly the shape it asks for, so the teacher never types
 * attendance twice.
 */

var ModExport = (function () {
  'use strict';

  var $ = UI.$;
  var shapeId = 'session-column';
  var adapterId = 'generic';
  var profile = null;

  function cls() { return SwaraData.getClass(App.classId()); }
  function adapter() { return SwaraAdapters.presetById(adapterId); }

  function readProfile() {
    return {
      codes: $('ex-codes').value,
      delimiter: $('ex-delim').value,
      dateFormat: $('ex-date').value,
      header: $('ex-header').checked,
      includeRoll: $('ex-roll').checked,
      includeName: $('ex-name').checked,
      lateAsPresent: $('ex-late').checked
    };
  }

  function context() {
    var id = App.classId();
    return {
      cls: cls(),
      session: ModAttendance.current(),
      sessions: SwaraData.sessionsFor(id),
      stats: SwaraData.attendanceStats(id),
      sheet: ModMarks.sheet()
    };
  }

  /* ---------- the adapter chooses the mode ---------- */

  function renderMapping(columns) {
    var box = $('ex-mapping');
    box.innerHTML = '';
    if (!columns.length) { return; }

    columns.forEach(function (c) {
      var d = document.createElement('div');
      d.className = 'map-col' + (c.field ? '' : ' unknown');
      d.innerHTML = '<b>' + UI.escapeHtml(c.title || '(blank)') + '</b>' +
        '<span>' + (c.field ? SwaraAdapters.FIELDS[c.field].label : 'left blank') +
        '</span>';
      box.appendChild(d);
    });

    var known = columns.filter(function (c) { return c.field; }).length;
    var note = document.createElement('div');
    note.className = 'hint';
    note.style.width = '100%';
    note.textContent = known + ' of ' + columns.length +
      ' columns recognised. Anything unrecognised is kept in place and left ' +
      'blank, so the sheet still lines up on upload.';
    box.appendChild(note);
  }

  function applyAdapter() {
    var a = adapter();

    /* The preset's defaults are only a starting point; the teacher can still
       change every control underneath. */
    if (a.profile) {
      if (a.profile.delimiter) { $('ex-delim').value = a.profile.delimiter; }
      if (a.profile.codes) { $('ex-codes').value = a.profile.codes; }
      if (a.profile.header !== undefined) { $('ex-header').checked = a.profile.header; }
      if (a.profile.includeRoll !== undefined) { $('ex-roll').checked = a.profile.includeRoll; }
      if (a.profile.includeName !== undefined) { $('ex-name').checked = a.profile.includeName; }
    }
    if (a.idField) { $('ex-id').value = a.idField; }

    $('ex-header-field').classList.toggle('hidden', !a.usesHeader);
    $('ex-shape-field').classList.toggle('hidden', !!a.usesHeader || !!a.forceShape);
    $('ex-id-field').classList.toggle('hidden', !a.forceShape && !a.usesHeader);

    var note = a.blurb;
    if (a.confirm) {
      note += ' <b>These defaults are a sensible starting shape, not a ' +
              'documented specification.</b> Check one upload against your ' +
              'college’s own template, or use template matching above, ' +
              'which needs no guesswork.';
    }
    $('ex-adapter-note').innerHTML = note;
  }

  function build() {
    profile = readProfile();
    var a = adapter();
    var ctx = context();
    var codes = SwaraExport.CODE_SETS[profile.codes] || SwaraExport.CODE_SETS.PA;
    var text = '';

    if (a.usesHeader) {
      var columns = SwaraAdapters.matchHeader($('ex-header-row').value);
      renderMapping(columns);
      text = columns.length
        ? SwaraAdapters.buildFromHeader(columns, ctx, profile, codes)
        : '';
      if (!columns.length) {
        $('ex-preview').textContent =
          'Paste your portal’s header row above and the sheet appears here.';
        $('ex-rows').textContent = '';
        return '';
      }
    } else if (a.forceShape === 'absentees') {
      text = SwaraAdapters.buildAbsentees(ctx, profile, $('ex-id').value);
    } else {
      text = SwaraExport.build(shapeId, ctx, profile);
      var shape = SwaraExport.shapeById(shapeId);
      $('ex-shape-note').textContent = shape ? shape.note : '';

      var isColumn = shapeId === 'session-column' || shapeId === 'marks-column';
      $('ex-roll').disabled = isColumn;
      $('ex-name').disabled = isColumn;
      var isMarks = shape && shape.kind === 'marks';
      $('ex-codes').disabled = isMarks;
      $('ex-late').disabled = isMarks;
      $('ex-date').disabled = shape && shape.kind !== 'range';
    }

    $('ex-preview').textContent = text || '(nothing to export yet)';
    var lines = text ? text.split('\n').length : 0;
    $('ex-rows').textContent = lines + (lines === 1 ? ' line' : ' lines');
    return text;
  }

  /* ---------- setup ---------- */

  function fillSelects() {
    var a = $('ex-adapter');
    a.innerHTML = '';
    SwaraAdapters.PRESETS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name + (p.recommended ? ' — recommended' : '');
      a.appendChild(o);
    });

    var s = $('ex-shape');
    s.innerHTML = '';
    SwaraExport.SHAPES.forEach(function (sh) {
      var o = document.createElement('option');
      o.value = sh.id;
      o.textContent = sh.label;
      s.appendChild(o);
    });

    var c = $('ex-codes');
    c.innerHTML = '';
    Object.keys(SwaraExport.CODE_SETS).forEach(function (k) {
      var o = document.createElement('option');
      o.value = k;
      o.textContent = SwaraExport.CODE_SETS[k].label;
      c.appendChild(o);
    });

    var d = $('ex-delim');
    d.innerHTML = '';
    Object.keys(SwaraExport.DELIMITERS).forEach(function (k) {
      var o = document.createElement('option');
      o.value = k;
      o.textContent = SwaraExport.DELIMITERS[k].label;
      d.appendChild(o);
    });
  }

  function render(opts) {
    var c = cls();
    if (!c) { return; }
    $('ex-class').textContent = c.programme + ' S' + c.semester + ' · ' + c.paper;
    if (opts && opts.shape) {
      shapeId = opts.shape;
      $('ex-shape').value = shapeId;
    }
    applyAdapter();
    build();
  }

  function init() {
    fillSelects();
    $('ex-adapter').value = adapterId;
    $('ex-shape').value = shapeId;
    $('ex-codes').value = SwaraExport.DEFAULT_PROFILE.codes;
    $('ex-delim').value = SwaraExport.DEFAULT_PROFILE.delimiter;
    $('ex-date').value = SwaraExport.DEFAULT_PROFILE.dateFormat;

    $('ex-adapter').addEventListener('change', function () {
      adapterId = this.value;
      applyAdapter();
      build();
    });
    $('ex-header-row').addEventListener('input', build);

    ['ex-shape', 'ex-codes', 'ex-delim', 'ex-date', 'ex-id'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (id === 'ex-shape') { shapeId = $(id).value; }
        build();
      });
    });
    ['ex-header', 'ex-roll', 'ex-name', 'ex-late'].forEach(function (id) {
      $(id).addEventListener('change', build);
    });

    $('ex-copy').addEventListener('click', function () {
      var text = build();
      if (text) { UI.copy(text, $('ex-copy'), 'Copied — now paste'); }
    });

    $('ex-download').addEventListener('click', function () {
      var text = build();
      if (!text) { return; }
      var c = cls();
      var ext = SwaraExport.extensionFor(profile);
      var name = c.id + '-' + (adapter().usesHeader ? 'portal' : shapeId) + '-' +
                 new Date().toISOString().slice(0, 10) + '.' + ext;
      UI.download(text, name, ext === 'csv' ? 'text/csv' : 'text/tab-separated-values');
    });

    applyAdapter();
  }

  return { init: init, render: render };
})();
