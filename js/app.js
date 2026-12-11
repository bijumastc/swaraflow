/* SwaraFlow — the shell.
 *
 * Routing, the home screen, which class is selected, and the one microphone
 * that every module shares.
 */

var App = (function () {
  'use strict';

  var $ = UI.$;

  var state = {
    view: 'home',
    classId: null,
    period: 1,
    lang: 'en-IN',
    useWispr: false
  };

  var ICONS = {
    attendance: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    marks: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    log: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7"/><path d="M9 11h5"/>',
    messages: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 4 11.5a8.5 8.5 0 0 1 8.5-8.5 8.4 8.4 0 0 1 8.5 8.5z"/>',
    exportIcon: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5-5 5 5"/><path d="M12 5v12"/>',
    paper: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6"/><path d="M9 17h4"/>',
    timetable: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h3v3H8z"/>'
  };

  var TILES = [
    { id: 'attendance', view: 'attendance', label: 'Attendance',
      note: 'Say who is absent', icon: 'attendance', live: true },
    { id: 'marks', view: 'marks', label: 'Mark entry',
      note: 'Read marks off the scripts', icon: 'marks', live: true },
    { id: 'log', view: 'log', label: 'Class log',
      note: 'Plan, covered, assignment', icon: 'log', live: true },
    { id: 'messages', view: 'messages', label: 'Messages',
      note: 'Class group and parents', icon: 'messages', live: true },
    { id: 'export', view: 'export', label: 'Send to portal',
      note: 'In the shape your ERP wants', icon: 'exportIcon', live: true },
    { id: 'paper', view: null, label: 'Question paper',
      note: 'Dictate a bank, assemble a paper', icon: 'paper', live: false },
    { id: 'timetable', view: null, label: 'Timetable',
      note: 'Edit your weekly schedule', icon: 'timetable', live: false }
  ];

  /* ---------- helpers the modules call ---------- */

  function classId() { return state.classId; }
  function period() { return state.period; }
  function lang() { return state.lang; }
  function slot() { return SwaraData.currentSlot(); }

  /* ---------- home ---------- */

  function renderNow() {
    var s = SwaraData.currentSlot();
    var box = $('now-card');

    if (s.classId) {
      var c = SwaraData.getClass(s.classId);
      var when = s.status === 'now' ? 'Happening now' : 'Up next';
      box.className = 'now-card is-' + s.status;
      box.innerHTML =
        '<div class="now-when">' + when + ' · Period ' + s.period.n +
        ' · ' + s.period.label + '</div>' +
        '<div class="now-class">' + UI.escapeHtml(c.programme) + ' S' + c.semester +
        '</div>' +
        '<div class="now-paper">' + UI.escapeHtml(c.paper) + ' · ' +
        c.students.length + ' students · batch ' + UI.escapeHtml(c.batch) + '</div>';

      var go = document.createElement('button');
      go.className = 'btn btn-primary';
      go.textContent = 'Take attendance';
      go.addEventListener('click', function () {
        select(c.id, s.period.n);
        go2('attendance');
      });
      box.appendChild(go);
    } else {
      box.className = 'now-card is-free';
      box.innerHTML =
        '<div class="now-when">No class scheduled right now</div>' +
        '<div class="now-class">' + SwaraData.todayText() + '</div>' +
        '<div class="now-paper">Choose the class you are teaching.</div>';

      /* A picker rather than ten buttons: the college has ten classes and a
         wall of them is the clutter this screen is meant to avoid. */
      var row = document.createElement('div');
      row.className = 'pick-row';

      var sel = document.createElement('select');
      SwaraData.classes().forEach(function (c) {
        var o = document.createElement('option');
        o.value = c.id;
        o.textContent = c.programme + ' S' + c.semester + ' \u00b7 ' +
                        c.students.length + ' students';
        sel.appendChild(o);
      });
      sel.value = state.classId;
      sel.addEventListener('change', function () {
        select(this.value, state.period);
        renderHome();
      });
      row.appendChild(sel);

      var go = document.createElement('button');
      go.className = 'btn btn-primary';
      go.textContent = 'Call the roll';
      go.addEventListener('click', function () { go2('attendance'); });
      row.appendChild(go);

      box.appendChild(row);
    }
  }

  function renderTiles() {
    var box = $('tiles');
    box.innerHTML = '';
    TILES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'tile' + (t.live ? '' : ' soon');
      b.innerHTML =
        '<span class="tile-icon"><svg viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
        'stroke-linejoin="round">' + ICONS[t.icon] + '</svg></span>' +
        '<span class="tile-label">' + t.label + '</span>' +
        '<span class="tile-note">' + t.note + '</span>' +
        (t.live ? '' : '<span class="tile-soon">Next</span>');
      if (t.live) {
        b.addEventListener('click', function () { go2(t.view); });
      } else {
        b.addEventListener('click', function () {
          UI.flash(b.querySelector('.tile-soon'), 'Not built yet');
        });
      }
      box.appendChild(b);
    });
  }

  function renderTimetable() {
    var day = new Date().getDay();
    $('today-label').textContent = SwaraData.dayName(day) + '’s classes';
    var plan = SwaraData.dayPlan(day);
    var box = $('timetable');
    box.innerHTML = '';

    var any = false;
    plan.forEach(function (row) {
      var cell = document.createElement('button');
      var c = row.classId ? SwaraData.getClass(row.classId) : null;
      cell.className = 'tt' + (c ? '' : ' free') +
                       (c && c.id === state.classId ? ' on' : '');
      cell.innerHTML =
        '<span class="tt-p">P' + row.period.n + '</span>' +
        '<span class="tt-time">' + row.period.label + '</span>' +
        '<span class="tt-class">' + (c ? UI.escapeHtml(c.short) : 'Free') + '</span>';
      if (c) {
        any = true;
        cell.addEventListener('click', function () {
          select(c.id, row.period.n);
          renderHome();
        });
      }
      box.appendChild(cell);
    });

    if (!any) {
      box.innerHTML = '<div class="empty-state">No classes scheduled today. ' +
        'Pick a class from the card above.</div>';
    }
  }

  function renderQuick() {
    var box = $('quick');
    box.innerHTML = '';
    /* Two things a teacher reaches for in the moment. Everything else lives
       behind the menu, so opening the app is not a wall of choices. */
    [{ view: 'attendance', icon: 'attendance', label: 'Attendance',
       note: 'Call the roll' },
     { view: 'marks', icon: 'marks', label: 'Marks', note: 'Read off scripts' },
     { view: 'log', icon: 'log', label: 'Class log', note: 'What you covered' }
    ].forEach(function (q) {
      var b = document.createElement('button');
      b.className = 'quick-btn';
      b.innerHTML = '<span class="qi"><svg viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
        'stroke-linejoin="round">' + ICONS[q.icon] + '</svg></span>' +
        '<span class="qt"><b>' + q.label + '</b><span>' + q.note + '</span></span>';
      b.addEventListener('click', function () { go2(q.view); });
      box.appendChild(b);
    });
  }

  function renderCrest() {
    var img = SwaraData.emblem();
    var holder = $('crest-img');
    if (img) {
      holder.innerHTML = '<img src="' + img + '" alt="">';
    } else if (!holder.querySelector('svg')) {
      holder.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M4 12v-2M8 12V7M12 12V4M16 12V8M20 12v-3"/>' +
        '<path d="M3 16h18"/><path d="M7 20h10"/></svg>';
    }
    $('crest-college').textContent = SwaraData.college() || 'SwaraFlow';

    /* A printed register should carry the college's own crest, not ours. */
    var ph = $('print-head');
    if (ph) {
      ph.innerHTML = (img ? '<img src="' + img + '" alt="">' : '') +
        '<b>' + UI.escapeHtml(SwaraData.college() || '') + '</b>' +
        '<span>' + SwaraData.todayText() + '</span>' +
        (SwaraData.teacherName()
          ? '<span>' + UI.escapeHtml(SwaraData.teacherName()) + '</span>' : '');
    }
    var c = SwaraData.getClass(state.classId);
    $('crest-sub').textContent = c
      ? c.short + ' \u00b7 period ' + state.period + ' \u00b7 ' +
        SwaraData.todayText(true)
      : SwaraData.todayText();
  }

  function renderHome() {
    renderNow();
    renderQuick();
    renderTiles();
    renderTimetable();
    renderCrest();
  }

  /* ---------- where speech is recognised ---------- */

  var SOURCES = [
    { id: 'browser', name: 'Browser speech',
      note: 'Free, no key, no extra data. Handles roll numbers well.' },
    { id: 'wispr', name: 'Wispr Flow',
      note: 'Better on Indian accents and on Malayalam mixed with English. ' +
            'Needs your own key, and uploads about 1.8 MB a minute.' }
  ];

  function speechSource() {
    return (SwaraSpeech.hasWisprKey() && state.useWispr) ? 'wispr' : 'browser';
  }

  function applySource() {
    var usingWispr = speechSource() === 'wispr';
    SwaraSpeech.setWisprEnabled(usingWispr);
    var pill = $('source-pill');
    pill.textContent = usingWispr ? 'Wispr Flow' : 'Browser speech';
    pill.className = 'pill ghost-sm pill-btn hide-sm' + (usingWispr ? ' on' : '');
  }

  function renderSources() {
    var box = $('source-options');
    if (!box) { return; }
    box.innerHTML = '';
    var active = speechSource();

    SOURCES.forEach(function (src) {
      var b = document.createElement('button');
      var needsKey = src.id === 'wispr' && !SwaraSpeech.hasWisprKey();
      b.className = 'source-opt' + (src.id === active ? ' on' : '') +
                    (needsKey ? ' needs-key' : '');
      b.innerHTML = '<span class="so-name">' + src.name +
        (needsKey ? ' <em>key needed</em>' : '') + '</span>' +
        '<span class="so-note">' + src.note + '</span>';
      b.addEventListener('click', function () {
        if (needsKey) {
          closeMenu();
          openSettings();
          $('set-wispr').focus();
          return;
        }
        state.useWispr = (src.id === 'wispr');
        applySource();
        renderSources();
      });
      box.appendChild(b);
    });
  }

  /* ---------- the menu ---------- */

  function renderMenu() {
    renderSources();
    var c = SwaraData.getClass(state.classId);
    $('menu-class').textContent = c
      ? c.programme + ' S' + c.semester : 'Pick a class';

    var picker = $('menu-class-picker');
    picker.innerHTML = '';
    SwaraData.classes().forEach(function (cl) {
      var o = document.createElement('option');
      o.value = cl.id;
      o.textContent = cl.programme + ' S' + cl.semester + ' \u00b7 ' +
                      cl.students.length;
      picker.appendChild(o);
    });
    picker.value = state.classId;

    var box = $('menu-items');
    box.innerHTML = '';
    TILES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'menu-item' + (t.live ? '' : ' soon') +
                    (t.view === state.view ? ' on' : '');
      b.innerHTML =
        '<span class="mi-icon"><svg viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
        'stroke-linejoin="round">' + ICONS[t.icon] + '</svg></span>' +
        '<span class="mi-text"><span class="mi-label">' + t.label + '</span>' +
        '<span class="mi-note">' + t.note + '</span></span>' +
        (t.live ? '' : '<span class="mi-soon">Next</span>');
      if (t.live) {
        b.addEventListener('click', function () { closeMenu(); go2(t.view); });
      }
      box.appendChild(b);
    });
  }

  function openMenu() {
    renderMenu();
    $('menu').classList.remove('hidden');
    $('menu-backdrop').classList.remove('hidden');
    $('btn-menu').setAttribute('aria-expanded', 'true');
  }

  function closeMenu() {
    $('menu').classList.add('hidden');
    $('menu-backdrop').classList.add('hidden');
    $('btn-menu').setAttribute('aria-expanded', 'false');
  }

  /* ---------- routing ---------- */

  var VIEWS = ['home', 'attendance', 'marks', 'log', 'messages', 'export'];

  function go2(view, opts) {
    if (VIEWS.indexOf(view) === -1) { view = 'home'; }

    /* Never leave a recogniser running against a screen nobody is looking at. */
    UI.releaseOwner();

    state.view = view;
    VIEWS.forEach(function (v) {
      $('view-' + v).classList.toggle('hidden', v !== view);
    });
    window.scrollTo(0, 0);

    if (view === 'home') { renderHome(); return; }

    if (!state.classId) {
      state.classId = SwaraData.classes()[0].id;
    }
    if (view === 'attendance') { ModAttendance.render(); }
    if (view === 'marks')      { ModMarks.render(); }
    if (view === 'log')        { ModLog.render(); }
    if (view === 'messages')   { ModMessages.render(); }
    if (view === 'export')     { ModExport.render(opts); }

    renderCrest();
  }

  function select(id, p) {
    state.classId = id;
    if (p) { state.period = p; }
    ModMarks.reset();

    /* Tell the recogniser who is in this room. */
    var c = SwaraData.getClass(id);
    if (c && SwaraSpeech.setDictionary) {
      SwaraSpeech.setDictionary(c.students.map(function (s) { return s.name; }));
    }
  }

  /* ---------- speech events, routed to whoever owns the microphone ---------- */

  SwaraSpeech.on('started', function () {
    var o = UI.currentOwner();
    if (o) { o._started(); }
  });

  SwaraSpeech.on('stopped', function (d) {
    var o = UI.currentOwner();
    if (o) { o._stopped(d); }
  });

  SwaraSpeech.on('phrase', function (d) {
    var o = UI.currentOwner();
    if (o) { o._phrase(d); }
  });

  SwaraSpeech.on('transcript', function (d) {
    var o = UI.currentOwner();
    if (o) { o._transcript(d); }
    if (state.view === 'log') { ModLog.live(d); }
  });

  SwaraSpeech.on('lowconfidence', function () {
    var o = UI.currentOwner();
    if (o) {
      o._note('warn', 'I caught only part of that. Say it again, a little ' +
        'slower — or use the buttons.');
    }
  });

  SwaraSpeech.on('silence', function () {
    var o = UI.currentOwner();
    if (o) { o._note('warn', 'I did not hear anything. Tap the microphone and try again.'); }
  });

  SwaraSpeech.on('error', function (d) {
    var o = UI.currentOwner();
    if (o) { o._note('warn', d.message); }
  });

  SwaraSpeech.on('upgraded', function () {
    $('source-pill').textContent = 'Wispr Flow';
    $('source-pill').className = 'pill on';
  });

  /* ---------- environment ---------- */

  function checkEnvironment() {
    var embedded = false;
    try { embedded = window.self !== window.top; } catch (e) { embedded = true; }

    if (embedded) {
      UI.notice($('env-note'), 'warn',
        'This is a preview inside another page, and microphones are blocked ' +
        'here. Typing and tapping work fully. For voice, open the app on its ' +
        'own page over https or at <code>localhost</code>.');
      return;
    }
    if (SwaraSpeech.needsServer()) {
      UI.notice($('env-note'), 'warn',
        'This page was opened straight from a file, and Chrome blocks the ' +
        'microphone there. Run <code>python3 -m http.server 8000</code> in ' +
        'this folder and open <code>localhost:8000</code>.');
      return;
    }
    if (!SwaraSpeech.supported()) {
      UI.notice($('env-note'), 'warn',
        'This browser has no speech recognition — Chrome or Edge works best. ' +
        'Typing and tapping still work.');
    }
  }

  /* Cache the app on the phone so opening it again costs no data and works
     with no signal. Needs https or localhost; it simply does nothing
     elsewhere. */
  function registerWorker() {
    if (!('serviceWorker' in navigator)) { return; }
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') {
      return;
    }
    navigator.serviceWorker.register('sw.js').then(function () {
      var pill = $('offline-pill');
      if (pill) {
        pill.textContent = 'Works offline';
        pill.className = 'pill ghost-sm on';
      }
    }).catch(function () { /* the app works regardless */ });
  }

  /* ---------- settings ---------- */

  function openSettings() {
    $('set-college').value = SwaraData.college();
    $('set-teacher').value = SwaraData.teacherName();
    renderEmblemPreview();
    $('set-threshold').value = SwaraData.threshold();
    $('set-mode').value = SwaraData.attendanceMode();
    $('set-wispr-on').checked = state.useWispr;
    renderLexicon();
    $('set-lang').value = state.lang;

    var sel = $('set-class');
    sel.innerHTML = '';
    SwaraData.classes().forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.id;
      o.textContent = c.programme + ' S' + c.semester;
      sel.appendChild(o);
    });
    sel.value = state.classId || SwaraData.classes()[0].id;
    fillRoster();

    var d = $('settings');
    if (d.showModal) { d.showModal(); } else { d.setAttribute('open', ''); }
  }

  /* Say how many students were found, and show the first one, so a teacher
     can see the columns landed the right way round before saving. */
  function countRoster(fromFile) {
    var text = $('set-roster').value || '';
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); })
      .filter(Boolean);
    if (!lines.length) {
      UI.notice($('roster-note'), 'info', '');
      return;
    }

    var head = lines[0].trim();
    var hasHeader = !/^\d/.test(head) &&
      /\b(roll|sl\.?\s*no|s\.?\s*no|name|student|admission|register|no\.)\b/i
        .test(head);
    var body = hasHeader ? lines.slice(1) : lines;
    if (!body.length) { UI.notice($('roster-note'), 'info', ''); return; }

    var parts = body[0].split(/\s*[,;|\t]\s*/);
    var roll, name;
    if (parts.length > 1 && /^\d+$/.test(parts[0])) { roll = parts[0]; name = parts[1]; }
    else {
      var m = body[0].match(/^(\d+)\s*[.,)\-:\s]\s*(.+)$/);
      roll = m ? m[1] : '1';
      name = m ? m[2] : body[0];
    }

    UI.notice($('roster-note'), 'info',
      (fromFile ? 'Read <b>' + UI.escapeHtml(fromFile) + '</b>. ' : '') +
      '<b>' + body.length + '</b> students found' +
      (hasHeader ? ', first row treated as a heading' : '') +
      '. First one: roll <b>' + UI.escapeHtml(roll) + '</b>, name <b>' +
      UI.escapeHtml(name || '(blank)') + '</b>. Press Save to use this list.');
  }

  function fillRoster() {
    var c = SwaraData.getClass($('set-class').value);
    $('set-roster').value = c
      ? c.students.map(function (s) { return s.roll + ' ' + s.name; }).join('\n')
      : '';
  }

  function renderLexicon() {
    var box = $('set-lexicon');
    if (!box) { return; }
    var items = SwaraLexicon.all();

    if (!items.length) {
      box.innerHTML = '<div class="empty-state" style="padding:8px 0">' +
        'Nothing yet. When the app does not understand a word, it will ask, ' +
        'and what you tell it appears here.</div>';
      return;
    }

    box.innerHTML = '';
    items.forEach(function (e) {
      var row = document.createElement('div');
      row.className = 'lex-row';
      row.innerHTML =
        '<span class="lex-heard">\u201c' + UI.escapeHtml(e.heard) + '\u201d</span>' +
        '<span class="lex-arrow">means</span>' +
        '<span class="lex-means">' + UI.escapeHtml(e.means) + '</span>';
      var del = document.createElement('button');
      del.className = 'btn btn-ghost btn-sm';
      del.textContent = 'Forget';
      del.addEventListener('click', function () {
        SwaraLexicon.forget(e.heard);
        renderLexicon();
      });
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  function renderEmblemPreview() {
    var img = SwaraData.emblem();
    $('emblem-preview').innerHTML = img
      ? '<img src="' + img + '" alt="">' : 'No emblem';
  }

  /* The crest is read in the browser and kept as a data URL. It never leaves
     the machine, which is the same promise the rest of the app makes. */
  function loadEmblem(file) {
    if (!file) { return; }
    if (file.size > 400 * 1024) {
      alert('That image is larger than 400 KB. A small PNG or JPG works best.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function (e) {
      SwaraData.setEmblem(e.target.result);
      renderEmblemPreview();
      renderCrest();
    };
    reader.readAsDataURL(file);
  }

  function closeSettings() {
    var d = $('settings');
    if (d.close) { d.close(); } else { d.removeAttribute('open'); }
  }

  function saveSettings() {
    SwaraData.setCollege($('set-college').value);
    SwaraData.setTeacherName($('set-teacher').value);
    SwaraData.setThreshold($('set-threshold').value);
    SwaraData.setAttendanceMode($('set-mode').value);
    state.lang = $('set-lang').value;

    var id = $('set-class').value;
    var c = SwaraData.getClass(id);
    var typed = $('set-roster').value;
    var currentList = c
      ? c.students.map(function (s) { return s.roll + ' ' + s.name; }).join('\n')
      : '';
    if (typed.trim() && typed.trim() !== currentList.trim()) {
      SwaraData.importRoster(id, typed);
    }

    SwaraSpeech.setWisprKey($('set-wispr').value);
    state.useWispr = $('set-wispr-on').checked && SwaraSpeech.hasWisprKey();
    applySource();

    closeSettings();
    go2(state.view);
  }

  /* ---------- start ---------- */

  function init() {
    var s = SwaraData.currentSlot();
    state.classId = s.classId || SwaraData.classes()[0].id;
    state.period = (s.period && s.period.n) || 1;

    ModAttendance.init();
    ModMarks.init();
    ModLog.init();
    ModMessages.init();
    ModExport.init();

    $('btn-home').addEventListener('click', function () { closeMenu(); go2('home'); });
    $('btn-menu').addEventListener('click', function () {
      if ($('menu').classList.contains('hidden')) { openMenu(); } else { closeMenu(); }
    });
    $('menu-close').addEventListener('click', closeMenu);
    $('source-pill').addEventListener('click', openMenu);
    $('menu-backdrop').addEventListener('click', closeMenu);
    $('menu-class-picker').addEventListener('change', function () {
      select(this.value, state.period);
      renderMenu();
      go2(state.view);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMenu(); }
    });
    $('btn-settings').addEventListener('click', function () {
      closeMenu(); openSettings();
    });
    $('btn-close-settings').addEventListener('click', closeSettings);
    $('btn-save-settings').addEventListener('click', saveSettings);
    $('set-class').addEventListener('change', function () {
      fillRoster();
      UI.notice($('roster-note'), 'info', '');
    });

    $('btn-roster-file').addEventListener('click', function () {
      $('roster-file').click();
    });

    $('roster-file').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = function (e) {
        $('set-roster').value = e.target.result;
        countRoster(file.name);
      };
      reader.readAsText(file);
      this.value = '';
    });

    $('set-roster').addEventListener('input', function () { countRoster(); });
    $('set-emblem').addEventListener('change', function () {
      loadEmblem(this.files && this.files[0]);
    });
    $('btn-emblem-clear').addEventListener('click', function () {
      SwaraData.setEmblem('');
      $('set-emblem').value = '';
      renderEmblemPreview();
      renderCrest();
    });
    $('btn-backup').addEventListener('click', function () {
      var name = 'swaraflow-backup-' +
                 new Date().toISOString().slice(0, 10) + '.json';
      UI.download(SwaraData.backup(), name, 'application/json');
      UI.notice($('backup-note'), 'info',
        'Saved as <b>' + name + '</b>. Keep it in your email or on a drive.');
    });

    $('btn-restore').addEventListener('click', function () {
      $('restore-file').click();
    });

    $('restore-file').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = function (e) {
        var result = SwaraData.restore(e.target.result);
        if (!result) {
          UI.notice($('backup-note'), 'warn',
            'That is not a SwaraFlow backup file. Nothing was changed.');
          return;
        }
        UI.notice($('backup-note'), 'info',
          'Restored ' + result.classes + ' classes, ' + result.sessions +
          ' saved registers' +
          (result.words ? ' and ' + result.words + ' learned words' : '') +
          (result.savedOn ? ', from ' + result.savedOn.slice(0, 10) : '') + '.');
        state.classId = SwaraData.classes()[0].id;
        renderCrest();
        renderLexicon();
      };
      reader.readAsText(file);
      this.value = '';
    });

    $('btn-reset').addEventListener('click', function () {
      SwaraData.reset();
      state.classId = SwaraData.classes()[0].id;
      closeSettings();
      go2('home');
    });

    Array.prototype.forEach.call(document.querySelectorAll('.back'), function (b) {
      b.addEventListener('click', function () { go2('home'); });
    });

    /* Space is the only key this app uses, so it should be the biggest one. */
    document.addEventListener('keydown', function (e) {
      if (e.code !== 'Space') { return; }
      var t = e.target;
      if (t.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName)) { return; }
      var o = UI.currentOwner();
      if (state.view === 'home') { return; }
      e.preventDefault();
      if (o) { o.toggle(); }
      else {
        var map = { attendance: 'att-mic', marks: 'mk-mic', log: 'lg-mic' };
        var btn = $(map[state.view]);
        if (btn) { btn.click(); }
      }
    });

    renderCrest();
    applySource();
    checkEnvironment();
    registerWorker();
    go2('home');
  }

  return {
    init: init, go: go2, select: select,
    classId: classId, period: period, lang: lang, slot: slot
  };
})();

App.init();
