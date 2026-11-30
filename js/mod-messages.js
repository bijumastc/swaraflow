/* SwaraFlow — messages to students and parents.
 *
 * Everything here is built from what the teacher already recorded: the class
 * log, the attendance percentages, the last mark sheet. Nothing is sent.
 * The app writes the message, the teacher reads it, edits it and pastes it
 * into WhatsApp themselves.
 *
 * That is a deliberate limit, not a missing feature. Sending on a teacher's
 * behalf needs the WhatsApp Business API and a registered number, and a
 * message about a student's performance should pass a human's eyes first.
 */

var ModMessages = (function () {
  'use strict';

  var $ = UI.$;

  function cls() { return SwaraData.getClass(App.classId()); }
  function today() { return new Date().toISOString().slice(0, 10); }

  /* ---------- the class group message ---------- */

  function buildGroupMessage() {
    var c = cls();
    if (!c) { return ''; }
    var id = c.id;
    var lines = [];

    var covered = SwaraData.latestLog(id, 'covered');
    var assignment = SwaraData.latestLog(id, 'assignment');
    var plan = SwaraData.latestLog(id, 'plan');

    lines.push(c.paper + ' — ' + c.programme + ' S' + c.semester);
    lines.push('');

    if (covered && covered.date === today()) {
      lines.push('Today we covered: ' + covered.text);
    } else if (covered) {
      lines.push('Last class we covered: ' + covered.text);
    }

    if (assignment) {
      lines.push('');
      lines.push('Assignment: ' + assignment.text);
    }

    if (plan) {
      lines.push('');
      lines.push('Next class: ' + plan.text);
    }

    if (!covered && !assignment && !plan) {
      return '';
    }

    lines.push('');
    lines.push('Please bring your doubts to the next class.');
    return lines.join('\n');
  }

  function renderGroup() {
    var msg = buildGroupMessage();
    var box = $('ms-group');
    box.textContent = msg;
    var link = $('ms-wa-group');
    if (msg) {
      link.href = 'https://wa.me/?text=' + encodeURIComponent(msg);
      link.classList.remove('is-off');
    } else {
      link.removeAttribute('href');
      link.classList.add('is-off');
    }
  }

  /* ---------- what fed the message ---------- */

  function renderSources() {
    var id = App.classId();
    var box = $('ms-sources');
    var rows = [
      { label: 'What I covered', entry: SwaraData.latestLog(id, 'covered') },
      { label: 'Assignment', entry: SwaraData.latestLog(id, 'assignment') },
      { label: 'Lesson plan for next class', entry: SwaraData.latestLog(id, 'plan') }
    ];

    box.innerHTML = '';
    rows.forEach(function (r) {
      var d = document.createElement('div');
      d.className = 'source' + (r.entry ? '' : ' missing');
      d.innerHTML = '<b>' + r.label + '</b>' +
        (r.entry
          ? '<span>' + UI.escapeHtml(r.entry.text) + '</span>' +
            '<em>' + UI.escapeHtml(r.entry.date) + '</em>'
          : '<span>Not recorded yet — speak it in the class log and this ' +
            'message fills itself.</span>');
      box.appendChild(d);
    });

    var go = document.createElement('button');
    go.className = 'btn btn-sm';
    go.textContent = 'Go to the class log';
    go.addEventListener('click', function () { App.go('log'); });
    box.appendChild(go);
  }

  /* ---------- notes to parents ---------- */

  /* One note per student who is below the attendance bar or in the bottom of
     the last test. Written plainly, with the numbers in it, so a parent who
     reads only Malayalam can still have it read out to them. */
  function parentNotes() {
    var id = App.classId();
    var c = cls();
    if (!c) { return []; }

    var t = SwaraData.threshold();
    var stats = SwaraData.attendanceStats(id);
    var sheet = SwaraData.latestScoredSheet(id);
    var notes = [];

    stats.forEach(function (s) {
      var first = s.name.split(' ')[0];
      var sentences = [];

      var low = s.total > 0 && s.percent < t;
      if (low) {
        sentences.push(first + '’s attendance is ' + s.percent +
          '%, which is below the ' + t + '% needed to sit the examination. ' +
          'So far ' + s.attended + ' classes out of ' + s.total +
          ' have been attended.');
      }

      /* Only a mark low enough to matter. A note sent about every middling
         score is a note parents stop reading. */
      var mark = sheet ? sheet.scores[s.roll] : undefined;
      var weak = sheet && mark !== undefined && mark >= 0 &&
                 mark < sheet.max * 0.32;
      if (weak) {
        sentences.push('In ' + sheet.title + ', the mark was ' + mark +
          ' out of ' + sheet.max + '.');
      }
      if (!sentences.length) { return; }

      var body = [
        'Dear parent,',
        '',
        'This is about ' + s.name + ', roll number ' + s.roll + ', ' +
        c.programme + ' semester ' + c.semester + '.',
        '',
        sentences.join(' '),
        '',
        low
          ? 'There are still classes left this semester, so this can be ' +
            'recovered if attendance improves from now.'
          : 'Some revision at home before the next test would help.',
        '',
        'Please contact me if you would like to discuss it.',
        '',
        SwaraData.college()
      ].join('\n');

      notes.push({
        roll: s.roll, name: s.name, percent: s.percent,
        mark: mark, low: low, weak: weak, body: body
      });
    });

    return notes.sort(function (a, b) { return a.percent - b.percent; });
  }

  function renderParents() {
    var notes = parentNotes();
    $('ms-parent-count').textContent = String(notes.length);
    $('ms-parent-count').className = 'pill' + (notes.length ? ' on' : '');

    var box = $('ms-parents');
    if (!notes.length) {
      box.innerHTML = '<div class="empty-state">No student in this class is ' +
        'below the bar or struggling in the last test. Nothing to send.</div>';
      return;
    }

    box.innerHTML = '';
    notes.forEach(function (n) {
      var card = document.createElement('div');
      card.className = 'parent-note';

      var why = [];
      if (n.low) { why.push(n.percent + '% attendance'); }
      if (n.weak) { why.push(n.mark + ' marks'); }

      card.innerHTML =
        '<div class="parent-head"><b>' + n.roll + '. ' + UI.escapeHtml(n.name) +
        '</b><span class="tag warn">' + why.join(' · ') + '</span></div>' +
        '<pre class="parent-body">' + UI.escapeHtml(n.body) + '</pre>';

      var row = document.createElement('div');
      row.className = 'btn-row';

      var copyBtn = document.createElement('button');
      copyBtn.className = 'btn btn-sm btn-primary';
      copyBtn.textContent = 'Copy note';
      copyBtn.addEventListener('click', function () {
        UI.copy(n.body, copyBtn, 'Copied');
      });
      row.appendChild(copyBtn);

      var wa = document.createElement('a');
      wa.className = 'btn btn-sm';
      wa.target = '_blank';
      wa.rel = 'noopener';
      wa.href = 'https://wa.me/?text=' + encodeURIComponent(n.body);
      wa.textContent = 'Open WhatsApp';
      row.appendChild(wa);

      card.appendChild(row);
      box.appendChild(card);
    });
  }

  /* ---------- wiring ---------- */

  function render() {
    var c = cls();
    if (!c) { return; }
    $('ms-class').textContent = c.programme + ' S' + c.semester + ' · ' + c.paper;
    renderGroup();
    renderSources();
    renderParents();
  }

  function init() {
    $('ms-rebuild').addEventListener('click', function () {
      renderGroup();
      UI.notice(null, 'info', '');
    });
    $('ms-copy-group').addEventListener('click', function () {
      var txt = $('ms-group').textContent.trim();
      if (txt) { UI.copy(txt, $('ms-copy-group'), 'Copied'); }
    });
  }

  return { init: init, render: render, buildGroupMessage: buildGroupMessage,
           parentNotes: parentNotes };
})();
