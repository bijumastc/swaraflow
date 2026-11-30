/* SwaraFlow — the class log.
 *
 * Three short voice notes attached to a timetable slot: what you plan to
 * teach, what you actually covered, and what you set as homework. Written in
 * the thirty seconds after a class, while it is still in your head, instead
 * of reconstructed in week fifteen for a NAAC file.
 *
 * These notes are also what the message to the class group is built from.
 */

var ModLog = (function () {
  'use strict';

  var $ = UI.$;
  var kind = 'plan';
  var mic = null;

  var KINDS = {
    plan: {
      title: 'Lesson plan',
      prompt: 'What do you plan to take in this class?',
      example: 'Unit two, interference of light. Young’s double slit, then the derivation for fringe width.'
    },
    covered: {
      title: 'What I covered',
      prompt: 'What did you actually get through?',
      example: 'Covered Young’s double slit and fringe width. Did not reach the numerical problems.'
    },
    assignment: {
      title: 'Assignment',
      prompt: 'What did you set, and when is it due?',
      example: 'Problems one to eight at the end of chapter four, due Friday.'
    }
  };

  function cls() { return SwaraData.getClass(App.classId()); }

  function text() { return $('lg-transcript').textContent.trim(); }
  function setText(v) { $('lg-transcript').textContent = v || ''; }

  /* ---------- rendering ---------- */

  function renderKind() {
    var k = KINDS[kind];
    $('lg-prompt').textContent = k.prompt;
    $('lg-example').innerHTML = 'For example: <b>' + UI.escapeHtml(k.example) + '</b>';
    Array.prototype.forEach.call(
      $('lg-kind').querySelectorAll('.seg-btn'), function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-kind') === kind);
      });
  }

  function renderList() {
    var id = App.classId();
    var all = SwaraData.logsFor(id).slice().reverse();
    $('lg-count').textContent = String(all.length);
    $('lg-count').className = 'pill' + (all.length ? ' on' : '');

    var box = $('lg-list');
    if (!all.length) {
      box.innerHTML = '<div class="empty-state">Nothing recorded for this ' +
        'class yet. Speak a line after your next period.</div>';
      return;
    }
    box.innerHTML = '';
    all.slice(0, 12).forEach(function (entry) {
      var row = document.createElement('div');
      row.className = 'log-entry ' + entry.kind;
      row.innerHTML =
        '<div class="log-head"><span class="tag ' + entry.kind + '">' +
        KINDS[entry.kind].title + '</span>' +
        '<span class="log-when">' + UI.escapeHtml(entry.date) +
        ' · period ' + entry.period + '</span></div>' +
        '<p>' + UI.escapeHtml(entry.text) + '</p>';

      var del = document.createElement('button');
      del.className = 'btn btn-ghost btn-sm log-del';
      del.textContent = 'Delete';
      del.addEventListener('click', function () {
        SwaraData.deleteLog(entry);
        renderList();
      });
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  function render() {
    var c = cls();
    if (!c) { return; }
    $('lg-class').textContent = c.programme + ' S' + c.semester + ' · ' + c.paper;
    renderKind();
    renderList();
  }

  /* ---------- actions ---------- */

  function handle(spoken) {
    /* A voice note is kept as spoken. The teacher can edit the box directly
       before saving — the transcript is editable for exactly that. */
    setText(spoken);
  }

  function save() {
    var v = text();
    if (!v) {
      UI.notice($('lg-note'), 'warn', 'Nothing to save yet — speak or type a line first.');
      return;
    }
    SwaraData.addLog(App.classId(), App.period(), kind, v);
    UI.notice($('lg-note'), 'info', KINDS[kind].title +
      ' saved to ' + SwaraData.classLabel(App.classId()) +
      '. It will go into the class message.');
    setText('');
    if (mic) { mic.clear(); }
    renderList();
  }

  function init() {
    mic = UI.micController({
      button: $('lg-mic'), label: $('lg-mic-label'), meter: $('lg-meter'),
      transcript: null,           // the box is editable, so write into it directly
      note: $('lg-note'),
      hint: KINDS.plan.example,
      onFinal: handle
    });

    Array.prototype.forEach.call(
      $('lg-kind').querySelectorAll('.seg-btn'), function (b) {
        b.addEventListener('click', function () {
          kind = b.getAttribute('data-kind');
          UI.notice($('lg-note'), 'info', '');
          renderKind();
        });
      });

    $('lg-save').addEventListener('click', save);
    $('lg-clear').addEventListener('click', function () {
      setText('');
      if (mic) { mic.clear(); }
      UI.notice($('lg-note'), 'info', '');
    });
  }

  /* While the microphone is open, interim words should land in the editable
     box so the teacher watches it fill. */
  function live(d) {
    if (d.final || d.interim) {
      setText((d.final + ' ' + d.interim).trim());
    }
  }

  function setKind(k) { if (KINDS[k]) { kind = k; renderKind(); } }

  return { init: init, render: render, live: live, setKind: setKind,
           KINDS: KINDS };
})();
