/* SwaraFlow — mark entry.
 *
 * Answer scripts come back in roll order, so the teacher flips through the
 * pile and reads one number off each. The app calls the roll, takes the
 * number, and moves on. "Absent", "skip" and "back" all work, and naming a
 * roll jumps straight to it for a correction.
 */

var ModMarks = (function () {
  'use strict';

  var $ = UI.$;
  var sheet = null;
  var cursor = 0;        // index into the student list
  var mic = null;

  function cls() { return SwaraData.getClass(App.classId()); }

  function ensureSheet() {
    var id = App.classId();
    sheet = SwaraData.latestMarkSheet(id);
    if (!sheet) {
      sheet = SwaraData.addMarkSheet(id, 'Internal Test', 25);
    }
  }

  function students() {
    var c = cls();
    return c ? c.students : [];
  }

  function currentStudent() {
    var list = students();
    return (cursor >= 0 && cursor < list.length) ? list[cursor] : null;
  }

  /* ---------- rendering ---------- */

  function renderNow() {
    var s = currentStudent();
    var box = $('mk-now');
    if (!s) {
      box.innerHTML = '<div class="done-state"><b>That is the whole class.</b>' +
        '<span>Send it to the portal, or say a roll number to change one.</span></div>';
      return;
    }
    var existing = sheet.scores[s.roll];
    box.innerHTML =
      '<div class="now-roll">' + s.roll + '</div>' +
      '<div class="now-who"><b>' + UI.escapeHtml(s.name) + '</b>' +
      '<span>' + (cursor + 1) + ' of ' + students().length +
      ' · out of ' + sheet.max + '</span></div>' +
      '<div class="now-score' + (existing === undefined ? ' empty' : '') + '">' +
      (existing === undefined ? '—' : (existing === -1 ? 'AB' : existing)) +
      '</div>';
  }

  function renderGrid() {
    var g = $('mk-grid');
    g.innerHTML = '';
    students().forEach(function (s, i) {
      var v = sheet.scores[s.roll];
      var has = v !== undefined;
      var b = document.createElement('button');
      b.className = 'student mark' + (has ? ' has' : '') +
                    (i === cursor ? ' at' : '') + (v === -1 ? ' ab' : '');
      b.innerHTML = '<span class="roll">' + s.roll + '</span>' +
        '<span class="score">' + (has ? (v === -1 ? 'AB' : v) : '·') + '</span>';
      b.setAttribute('aria-label', 'Roll ' + s.roll + ', ' + s.name +
        (has ? ', ' + (v === -1 ? 'absent' : v + ' marks') : ', not entered'));
      b.addEventListener('click', function () {
        cursor = i;
        renderNow();
        renderGrid();
      });
      g.appendChild(b);
    });
  }

  function renderTally() {
    var list = students();
    var done = list.filter(function (s) {
      return sheet.scores[s.roll] !== undefined;
    }).length;
    var scored = list.map(function (s) { return sheet.scores[s.roll]; })
      .filter(function (v) { return v !== undefined && v >= 0; });
    var avg = scored.length
      ? (scored.reduce(function (a, b) { return a + b; }, 0) / scored.length)
      : null;

    $('mk-tally').innerHTML = '<b>' + done + '</b> of ' + list.length +
      ' entered' + (avg !== null ? ' · average <b>' + avg.toFixed(1) + '</b>' : '');
  }

  function render() {
    var c = cls();
    if (!c) { return; }
    ensureSheet();
    $('mk-class').textContent = c.programme + ' S' + c.semester + ' · ' + c.paper;
    $('mk-title').textContent = sheet.title + ' — out of ' + sheet.max;
    renderNow();
    renderGrid();
    renderTally();
  }

  /* ---------- moving through the pile ---------- */

  function advance() {
    if (cursor < students().length) { cursor++; }
    renderNow();
    renderGrid();
    renderTally();
    announce();
  }

  function announce() {
    var s = currentStudent();
    if (s) { UI.speak('Roll ' + s.roll); }
  }

  function setScore(roll, value) {
    SwaraData.setScore(sheet, roll, value);
  }

  function score(value) {
    var s = currentStudent();
    if (!s) {
      UI.notice($('mk-note'), 'warn',
        'The list is finished. Say a roll number to change one.');
      return;
    }
    if (value > sheet.max) {
      UI.notice($('mk-note'), 'warn',
        'I heard <b>' + value + '</b>, but this paper is out of <b>' + sheet.max +
        '</b>. Nothing was recorded for roll ' + s.roll + ' — say it again.');
      return;
    }
    UI.notice($('mk-note'), 'info', '');
    setScore(s.roll, value);
    advance();
  }

  /* ---------- what was said ---------- */

  function handle(text) {
    if (!text || !text.trim()) { return; }
    var r = SwaraParse.parseMark(text, {
      max: sheet.max, maxRoll: SwaraData.maxRoll(App.classId())
    });

    switch (r.action) {
      case 'stop':
        UI.notice($('mk-note'), 'info', 'Stopped. Marks are saved as you go.');
        if (mic) { mic.stop(); }
        return;

      case 'back':
        if (cursor > 0) { cursor--; }
        renderNow(); renderGrid(); announce();
        return;

      case 'repeat':
        announce();
        return;

      case 'skip':
        advance();
        return;

      case 'absent': {
        var s = currentStudent();
        if (s) { setScore(s.roll, -1); advance(); }
        return;
      }

      case 'goto': {
        var idx = students().findIndex(function (st) { return st.roll === r.roll; });
        if (idx === -1) {
          UI.notice($('mk-note'), 'warn', 'There is no roll ' + r.roll + ' in this class.');
          return;
        }
        cursor = idx;
        renderNow(); renderGrid(); announce();
        return;
      }

      case 'direct': {
        if (r.overMax) {
          UI.notice($('mk-note'), 'warn',
            'This paper is out of ' + sheet.max + ', so ' + r.value +
            ' was not recorded.');
          return;
        }
        var j = students().findIndex(function (st) { return st.roll === r.roll; });
        if (j === -1) {
          UI.notice($('mk-note'), 'warn', 'There is no roll ' + r.roll + '.');
          return;
        }
        setScore(r.roll, r.value);
        UI.notice($('mk-note'), 'info',
          'Roll ' + r.roll + ' recorded as ' + r.value + '.');
        cursor = j + 1;
        renderNow(); renderGrid(); renderTally();
        return;
      }

      case 'score':
        score(r.value);
        return;

      default:
        UI.notice($('mk-note'), 'warn',
          'I did not catch a mark. Say the number, or “absent”, or “skip”.');
    }
  }

  /* ---------- wiring ---------- */

  function newSheet() {
    var title = prompt('What is this paper called?', 'Internal Test 2');
    if (title === null) { return; }
    var max = prompt('Out of how many marks?', '25');
    if (max === null) { return; }
    var n = parseInt(max, 10);
    sheet = SwaraData.addMarkSheet(App.classId(), title.trim() || 'Test',
      (n > 0 && n <= 1000) ? n : 25);
    cursor = 0;
    render();
  }

  function init() {
    mic = UI.micController({
      button: $('mk-mic'), label: $('mk-mic-label'), meter: $('mk-meter'),
      transcript: $('mk-transcript'), note: $('mk-note'),
      hint: 'eighteen — or “absent”, “skip”, “back”',
      onFinal: handle
    });

    $('mk-new').addEventListener('click', newSheet);
    $('mk-back').addEventListener('click', function () {
      if (cursor > 0) { cursor--; }
      renderNow(); renderGrid();
    });
    $('mk-skip').addEventListener('click', advance);
    $('mk-absent').addEventListener('click', function () {
      var s = currentStudent();
      if (s) { setScore(s.roll, -1); advance(); }
    });
    $('mk-export').addEventListener('click', function () {
      App.go('export', { shape: 'marks-column' });
    });
    $('mk-manual').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') { return; }
      e.preventDefault();
      var v = this.value.trim();
      if (!v) { return; }
      handle(v);
      this.value = '';
    });
  }

  function reset() { cursor = 0; }
  function sheetRef() { ensureSheet(); return sheet; }

  return { init: init, render: render, reset: reset, sheet: sheetRef };
})();
