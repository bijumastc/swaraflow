/* SwaraFlow — attendance, taken live during the roll call.
 *
 * The teacher calls the roll as they always have. The microphone stays open
 * for the whole thing, and the moment a number is spoken that student is
 * marked and their name is read back. Hearing "Parvathy M" when you meant
 * roll fifty is how a misheard number gets caught — while the student is
 * still sitting in front of you.
 *
 * Nothing here waits for a batch, and nothing is summarised as a count. The
 * list on screen is roll numbers and names, because that is what a teacher
 * checks against the room.
 */

var ModAttendance = (function () {
  'use strict';

  var $ = UI.$;
  var session = { absent: [], late: [] };
  var changed = {};
  var mic = null;
  var lastTouched = null;     // roll most recently acted on, for the banner

  function cls() { return SwaraData.getClass(App.classId()); }

  function statusOf(roll) {
    if (session.absent.indexOf(roll) !== -1) { return 'absent'; }
    if (session.late.indexOf(roll) !== -1) { return 'late'; }
    return 'present';
  }

  function nameOf(roll) {
    var c = cls();
    if (!c) { return ''; }
    for (var i = 0; i < c.students.length; i++) {
      if (c.students[i].roll === roll) { return c.students[i].name; }
    }
    return '';
  }

  /* ---------- rendering ---------- */

  function renderGrid() {
    var c = cls();
    var g = $('att-grid');
    g.innerHTML = '';
    if (!c) { return; }

    c.students.forEach(function (s) {
      var status = statusOf(s.roll);
      var b = document.createElement('button');
      b.className = 'student ' + status + (changed[s.roll] ? ' just-changed' : '');
      b.setAttribute('aria-label', 'Roll ' + s.roll + ', ' + s.name + ', ' + status);
      b.innerHTML = '<span class="roll">' + s.roll + '</span>' +
                    '<span class="name">' + UI.escapeHtml(s.name) + '</span>';
      b.addEventListener('click', function () { cycle(s.roll); });
      g.appendChild(b);
    });
    changed = {};
  }

  /* The absentee list, by roll and name. Not a count: a teacher checks this
     against faces, and "3 absent" cannot be checked against anything. */
  function renderList() {
    var c = cls();
    if (!c) { return; }
    var total = c.students.length;
    var box = $('att-list');

    $('att-tally').innerHTML = '<b>' + (total - session.absent.length) +
      '</b> of ' + total + ' present';

    if (!session.absent.length && !session.late.length) {
      box.innerHTML = '<div class="empty-state">Start the microphone and call ' +
        'the roll. Say a number when nobody answers.</div>';
      return;
    }

    box.innerHTML = '';
    session.absent.forEach(function (roll) {
      var row = document.createElement('div');
      row.className = 'called absent' + (lastTouched === roll ? ' latest' : '');
      row.innerHTML =
        '<span class="called-roll">' + roll + '</span>' +
        '<span class="called-name">' + UI.escapeHtml(nameOf(roll)) + '</span>';

      var undo = document.createElement('button');
      undo.className = 'btn btn-sm undo';
      undo.textContent = 'Mark present';
      undo.addEventListener('click', function () {
        markPresent([roll]);
        renderGrid(); renderList();
      });
      row.appendChild(undo);
      box.appendChild(row);
    });

    session.late.forEach(function (roll) {
      var row = document.createElement('div');
      row.className = 'called late' + (lastTouched === roll ? ' latest' : '');
      row.innerHTML =
        '<span class="called-roll">' + roll + '</span>' +
        '<span class="called-name">' + UI.escapeHtml(nameOf(roll)) + '</span>' +
        '<span class="called-tag">Late</span>';
      box.appendChild(row);
    });
  }

  function renderRisk() {
    var id = App.classId();
    var at = SwaraData.atRisk(id);
    var t = SwaraData.threshold();
    $('att-risk-count').textContent = String(at.length);
    $('att-risk-count').className = 'pill' + (at.length ? ' on' : '');

    var box = $('att-risk');
    if (!SwaraData.sessionsFor(id).length) {
      box.innerHTML = '<div class="empty-state">Once a few classes are saved, ' +
        'students drifting below the bar appear here.</div>';
      return;
    }
    if (!at.length) {
      box.innerHTML = '<div class="empty-state">Everyone is above ' + t + '%.</div>';
      return;
    }
    box.innerHTML = '';
    at.slice(0, 8).forEach(function (s) {
      var below = s.percent < t;
      var row = document.createElement('div');
      row.className = 'risk ' + (below ? 'below' : 'near');
      row.innerHTML =
        '<div class="who"><b>' + s.roll + '. ' + UI.escapeHtml(s.name) + '</b>' +
        '<span>' + s.attended + ' of ' + s.total + ' classes' +
        (below ? ' — below the ' + t + '% bar' : ' — close to the bar') +
        '</span></div><div class="bar"><i style="width:' + s.percent +
        '%"></i></div><div class="pct">' + s.percent + '%</div>';
      box.appendChild(row);
    });
  }

  function render() {
    var c = cls();
    if (!c) { return; }
    $('att-class').textContent = c.programme + ' S' + c.semester + ' · ' + c.paper;
    var dayMode = SwaraData.attendanceMode() === 'day';
    $('att-period').textContent = (dayMode ? 'Today' : 'Period ' + App.period()) +
      ' \u00b7 ' + SwaraData.todayText(true);
    $('att-date').textContent = SwaraData.todayText();

    /* A phone has no room for a sentence beside the microphone. */
    var sub = document.querySelector('#view-attendance .mic-sub');
    if (sub) {
      sub.textContent = window.innerWidth < 700
        ? 'Say a number when nobody answers'
        : 'Leave it on and call the roll \u2014 say a number when nobody answers';
    }

    /* Marking the same sitting twice would count as two classes in the
       denominator, so say so before it happens rather than after. */
    var already = SwaraData.existingSession(c.id, App.period());
    UI.notice($('att-already'), 'warn', already
      ? 'This class is already marked ' + (dayMode ? 'for today' : 'for period ' +
        App.period() + ' today') + ' — ' + already.absent.length +
        ' absent. Saving again <b>replaces</b> that record rather than adding ' +
        'a second one.'
      : '');
    renderGrid();
    renderList();
    renderRisk();
  }

  /* ---------- changing it ---------- */

  function markAbsent(rolls) {
    var added = [];
    rolls.forEach(function (r) {
      var i = session.late.indexOf(r);
      if (i !== -1) { session.late.splice(i, 1); }
      if (session.absent.indexOf(r) === -1) {
        session.absent.push(r);
        changed[r] = true;
        added.push(r);
      }
    });
    session.absent.sort(function (a, b) { return a - b; });
    return added;
  }

  function markPresent(rolls) {
    var removed = [];
    rolls.forEach(function (r) {
      var a = session.absent.indexOf(r);
      if (a !== -1) { session.absent.splice(a, 1); changed[r] = true; removed.push(r); }
      var l = session.late.indexOf(r);
      if (l !== -1) { session.late.splice(l, 1); changed[r] = true; removed.push(r); }
    });
    return removed;
  }

  function markLate(rolls) {
    var added = [];
    rolls.forEach(function (r) {
      var a = session.absent.indexOf(r);
      if (a !== -1) { session.absent.splice(a, 1); }
      if (session.late.indexOf(r) === -1) {
        session.late.push(r); changed[r] = true; added.push(r);
      }
    });
    session.late.sort(function (a, b) { return a - b; });
    return added;
  }

  function cycle(roll) {
    var s = statusOf(roll);
    if (s === 'present') { markAbsent([roll]); }
    else if (s === 'absent') { markLate([roll]); }
    else { markPresent([roll]); }
    lastTouched = roll;
    renderGrid();
    renderList();
  }

  /* ---------- a phrase, the moment it is spoken ---------- */

  /* Called once per completed phrase while the microphone is open. One
     number or several — the handling is the same, which is why calling the
     roll and reading a list both work without a mode switch. */
  /* ---------- the app calls the names ---------- */

  /* A teacher who calls the register by name wants the opposite flow: the app
     reads the name, the room answers, the teacher says one word. Same record,
     same session object — only the direction of the conversation changes. */
  var callout = { on: false, i: 0 };

  function calloutStart() {
    var c = cls();
    if (!c || !c.students.length) { return; }
    callout.on = true;
    callout.i = 0;
    $('att-callout').classList.remove('hidden');
    $('btn-callout').textContent = 'Stop calling';
    calloutSay();
  }

  function calloutStop(spoken) {
    callout.on = false;
    $('att-callout').classList.add('hidden');
    $('btn-callout').textContent = 'Let the app call the names';
    if (spoken) { UI.speakQueued(spoken); }
    render();
  }

  function calloutSay() {
    var c = cls();
    if (!c) { return calloutStop(); }
    if (callout.i >= c.students.length) {
      return calloutStop('Roll call finished. ' + session.absent.length + ' absent.');
    }
    var s = c.students[callout.i];
    $('callout-progress').textContent =
      (callout.i + 1) + ' of ' + c.students.length;
    $('callout-name').textContent = s.roll + '. ' + s.name;
    UI.speakQueued(s.roll + ', ' + s.name);
  }

  function calloutAnswer(status) {
    var c = cls();
    if (!c || callout.i >= c.students.length) { return; }
    var roll = c.students[callout.i].roll;
    if (status === 'absent') { markAbsent([roll]); }
    else if (status === 'late') { markLate([roll]); }
    else { markPresent([roll]); }
    callout.i++;
    renderList();
    calloutSay();
  }

  /* Only the handful of words an answer can be. Anything else is the room
     talking, and is ignored rather than guessed at. */
  function calloutHeard(text) {
    var t = (typeof SwaraLexicon !== 'undefined')
      ? SwaraLexicon.apply(text) : text;
    t = ' ' + String(t).toLowerCase().replace(/[^a-zഀ-ൿ ]+/g, ' ') + ' ';
    function has(words) {
      for (var i = 0; i < words.length; i++) {
        if (t.indexOf(' ' + words[i] + ' ') !== -1) { return true; }
      }
      return false;
    }
    if (has(['stop', 'done', 'finish', 'finished', 'enough'])) {
      return calloutStop('Stopped.');
    }
    if (has(['absent', 'illa', 'ഇല്ല', 'missing', 'no'])) {
      return calloutAnswer('absent');
    }
    if (has(['late', 'vaikki'])) { return calloutAnswer('late'); }
    if (has(['present', 'here', 'yes', 'hajar', 'athe', 'sheri',
             'ഹാജർ', 'അതേ'])) {
      return calloutAnswer('present');
    }
    if (has(['again', 'repeat', 'who'])) { return calloutSay(); }
  }

  function handle(text) {
    /* In call-out mode the grammar is different, so nothing below applies. */
    if (callout.on) { return calloutHeard(text); }

    if (!text || !text.trim()) { return; }
    var id = App.classId();
    var r = SwaraParse.parse(text, {
      maxRoll: SwaraData.maxRoll(id),
      lookupName: function (q) { return SwaraData.byName(id, q); }
    });

    var touched = [];
    var verb = '';

    switch (r.action) {
      case 'clear':
        clearSession();
        UI.speakQueued('Cleared.');
        return;

      case 'confirm':
        save();
        return;

      case 'reject':
        UI.notice($('att-note'), 'info',
          'Tell me the correction — “twenty three is present”.');
        return;

      case 'remove':
        touched = markPresent(r.rolls);
        verb = 'present';
        break;

      case 'late':
        touched = markLate(r.rolls);
        verb = 'late';
        break;

      case 'list':
      case 'add':
        touched = markAbsent(r.rolls);
        verb = 'absent';
        break;

      default:
        /* Rather than tell the teacher it failed, ask what they meant. The
           answer is kept, so the same words work next time. */
        askWhatItMeant(r.heard || text);
        return;
    }

    /* Say the name back. This is the confirmation that matters: the number
       could have been misheard, but a name that does not match the empty
       chair is obvious at once. */
    touched.forEach(function (roll) {
      var name = nameOf(roll);
      UI.speakQueued(name ? roll + ', ' + name : String(roll));
    });

    /* Already on the list: say so rather than passing over it in silence,
       or the teacher assumes it did not register and repeats it. */
    if (!touched.length && r.rolls.length) {
      var already = r.rolls.filter(function (x) { return statusOf(x) !== 'present'; });
      if (already.length === r.rolls.length) {
        UI.speakQueued(r.rolls[0] + ', already ' + statusOf(r.rolls[0]));
      }
    }

    if (touched.length) { lastTouched = touched[touched.length - 1]; }
    problems(r, verb);
    renderGrid();
    renderList();
  }

  /* Only the things speech cannot resolve are written on screen. The spoken
     name already covers a misheard digit, so no banner for that. */
  function problems(r) {
    var bits = [];

    if (r.outOfRange.length) {
      bits.push('There is no roll <b>' + r.outOfRange.join(', ') +
                '</b> in this class, so it was ignored.');
    }
    var amb = r.names.filter(function (n) { return n.matches.length > 1; });
    if (amb.length) {
      bits.push(amb.map(function (n) {
        return 'More than one student matches <b>' + UI.escapeHtml(n.text) + '</b>: ' +
          n.matches.map(function (m) { return m.roll + '. ' + UI.escapeHtml(m.name); })
            .join(', ') + '. Say the roll number instead.';
      }).join(' '));
    }
    if (r.confusable.length) {
      bits.push(r.confusable.map(function (c) {
        return 'If <b>' + nameOf(c.value) + '</b> is not who you meant, say “' +
               c.value + ' is present, ' + c.alt + ' is absent”.';
      }).join(' '));
    }
    UI.notice($('att-warn'), 'warn', bits.join(' '));
  }

  /* ---------- learning the teacher's own way of speaking ---------- */

  /* No table of Malayalam numerals survives a real voice: dialect, idiolect,
     and a recogniser set to the wrong language all produce words I cannot
     predict. So the app asks once and remembers. It does not need to have
     heard correctly, only consistently. */
  function askWhatItMeant(heard) {
    var box = $('att-teach');
    var phrase = (heard || '').trim();
    if (!phrase) {
      UI.notice($('att-note'), 'warn', 'I did not hear anything. Try again.');
      return;
    }

    box.classList.remove('hidden');
    box.innerHTML =
      '<div class="teach-heard">I heard <b>\u201c' + UI.escapeHtml(phrase) +
      '\u201d</b> and do not know it yet.</div>' +
      '<div class="teach-ask">What did you mean?</div>';

    var row = document.createElement('div');
    row.className = 'teach-row';

    var input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Roll number, e.g. 7';
    input.className = 'teach-input';
    row.appendChild(input);

    var save = document.createElement('button');
    save.className = 'btn btn-primary btn-sm';
    save.textContent = 'Remember this';
    row.appendChild(save);
    box.appendChild(row);

    function teach(meaning, kind) {
      if (!String(meaning).trim()) { return; }
      SwaraLexicon.learn(phrase, meaning, kind, App.lang());
      box.classList.add('hidden');
      box.innerHTML = '';
      UI.notice($('att-note'), 'info',
        'Learned: \u201c' + UI.escapeHtml(phrase) + '\u201d now means <b>' +
        UI.escapeHtml(String(meaning)) + '</b>. Say it again any time.');
      /* Act on it straight away, so the teacher is not asked to repeat. */
      handle(phrase);
    }

    save.addEventListener('click', function () { teach(input.value, 'roll'); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); teach(input.value, 'roll'); }
    });

    /* The commands a roll call needs, so a teacher can teach those too. */
    var quick = document.createElement('div');
    quick.className = 'teach-quick';
    [['It means \u201cabsent\u201d', 'absent'],
     ['It means \u201cpresent\u201d', 'present'],
     ['It means \u201clate\u201d', 'late'],
     ['It means \u201cdone\u201d', 'done']
    ].forEach(function (pair) {
      var b = document.createElement('button');
      b.className = 'btn btn-sm';
      b.textContent = pair[0];
      b.addEventListener('click', function () { teach(pair[1], 'command'); });
      quick.appendChild(b);
    });

    var skip = document.createElement('button');
    skip.className = 'btn btn-ghost btn-sm';
    skip.textContent = 'Ignore it';
    skip.addEventListener('click', function () {
      box.classList.add('hidden');
      box.innerHTML = '';
    });
    quick.appendChild(skip);
    box.appendChild(quick);

    input.focus();
  }

  /* ---------- saving ---------- */

  function save() {
    var c = cls();
    if (!c) { return; }
    if (mic && mic.owns()) { mic.stop(); }

    var result = SwaraData.recordSession(c.id, App.period(),
                                         session.absent, session.late);
    var n = session.absent.length;
    var dayMode = SwaraData.attendanceMode() === 'day';
    UI.speakQueued('Saved. ' + (c.students.length - n) + ' present.');
    UI.notice($('att-note'), 'info',
      (result.replaced ? 'Replaced the earlier record — ' : 'Saved — ') +
      (c.students.length - n) + ' present, ' + n + ' absent' +
      (dayMode ? ' today' : ', period ' + App.period()) +
      '. Send it to the portal from the button above the grid.');

    session = { absent: [], late: [] };
    lastTouched = null;
    UI.notice($('att-warn'), 'warn', '');
    if (mic) { mic.clear(); }
    render();
  }

  function clearSession() {
    session = { absent: [], late: [] };
    lastTouched = null;
    UI.notice($('att-warn'), 'warn', '');
    UI.notice($('att-note'), 'info', '');
    if (mic) { mic.clear(); }
    render();
  }

  /* ---------- wiring ---------- */

  function init() {
    mic = UI.micController({
      button: $('att-mic'), label: $('att-mic-label'), meter: $('att-meter'),
      transcript: $('att-transcript'), note: $('att-note'),
      hint: 'say the roll number of anyone who does not answer',
      /* Acting per phrase is what makes this a roll call rather than a form.
         onFinal stays empty so nothing is applied a second time on stop. */
      onPhrase: handle,
      onFinal: function () {}
    });

    $('att-save').addEventListener('click', save);
    $('att-clear').addEventListener('click', clearSession);

    $('btn-callout').addEventListener('click', function () {
      if (callout.on) { calloutStop(); } else { calloutStart(); }
    });
    $('callout-present').addEventListener('click', function () { calloutAnswer('present'); });
    $('callout-absent').addEventListener('click', function () { calloutAnswer('absent'); });
    $('callout-stop').addEventListener('click', function () { calloutStop(); });
    $('att-export').addEventListener('click', function () {
      App.go('export', { shape: 'session-column' });
    });
    $('att-manual').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') { return; }
      e.preventDefault();
      var v = this.value.trim();
      if (!v) { return; }
      handle(v);
      this.value = '';
    });
  }

  /* The export screen needs something to show whether or not save was pressed. */
  function lastOrCurrent() {
    if (session.absent.length || session.late.length) {
      return { absent: session.absent.slice(), late: session.late.slice(),
               date: new Date().toISOString().slice(0, 10), period: App.period() };
    }
    var all = SwaraData.sessionsFor(App.classId());
    return all.length ? all[all.length - 1]
                      : { absent: [], late: [], date: '', period: App.period() };
  }

  return { init: init, render: render, current: lastOrCurrent };
})();
