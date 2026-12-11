/* SwaraFlow — the data layer.
 *
 * Everything hangs off the timetable. A college teacher's day is already
 * scheduled, so the app should know which class is in front of them and
 * attach attendance, marks and notes to that slot without being told.
 *
 * All of it lives in this browser. There is no server and no account.
 */

var SwaraData = (function () {
  'use strict';

  var STORE_KEY = 'swaraflow.v2';
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday',
              'Friday', 'Saturday'];

  /* Period start and end in minutes from midnight. A typical Kerala college
     day: 9:30 to 4:00 with a lunch break after the fourth hour. */
  var PERIODS = [
    { n: 1, from: 570, to: 625, label: '9:30' },
    { n: 2, from: 625, to: 680, label: '10:25' },
    { n: 3, from: 690, to: 745, label: '11:30' },
    { n: 4, from: 745, to: 800, label: '12:25' },
    { n: 5, from: 840, to: 895, label: '2:00' },
    { n: 6, from: 895, to: 950, label: '2:55' }
  ];

  /* ---------- demo college ---------- */

  var DEMO_NAMES = [
    'Aravind M', 'Anjali S', 'Arjun K', 'Aswathy R', 'Fathima N',
    'Gokul P', 'Haritha V', 'Irfan A', 'Jithin T', 'Kavya B',
    'Lakshmi G', 'Mohammed S', 'Nandana P', 'Nikhil J', 'Parvathy M',
    'Rahul D', 'Reshma K', 'Sandeep N', 'Sneha A', 'Vishnu R',
    'Devika S', 'Akhil V', 'Meera T', 'Abhijith P', 'Athira K',
    'Basil Thomas', 'Deepak R', 'Divya M', 'Febin J', 'Greeshma S',
    'Hari Krishnan', 'Indu P', 'Jaseena K', 'Karthik S', 'Keerthi N',
    'Manu Jose', 'Nithya R', 'Praveen K', 'Rakhi M', 'Sachin D',
    'Safa Rahman', 'Sruthi V', 'Thomas Mathew', 'Vidya S', 'Vivek N',
    'Ammu R', 'Anoop K', 'Bhavana P', 'Chithra M', 'Dilip V',
    'Elizabeth J', 'Farhan M', 'Gayathri S', 'Jibin K', 'Krishnapriya R',
    'Malavika N', 'Navaneeth S', 'Rohith P', 'Sarath K', 'Varsha M'
  ];

  /* Each student carries three identifiers, because portals disagree about
     which one is the key: the class roll number, the college admission
     number, and the university register number. The export adapter picks
     whichever the portal asks for. */
  function roster(count, offset, code, year) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = i + 1;
      var pad = (n < 10 ? '00' : n < 100 ? '0' : '') + n;
      out.push({
        roll: n,
        name: DEMO_NAMES[(i + (offset || 0)) % DEMO_NAMES.length],
        admission: year + code + pad,
        register: 'GCT' + year + code + pad
      });
    }
    return out;
  }

  function demoClasses() {
    return [
      { id: 'phy-s3', programme: 'B.Sc Physics', batch: '2024\u201327',
        semester: 3, paper: 'Wave Optics', short: 'Physics S3',
        students: roster(60, 0, 'PHY', '24') },
      { id: 'phy-s5', programme: 'B.Sc Physics', batch: '2023\u201326',
        semester: 5, paper: 'Quantum Mechanics', short: 'Physics S5',
        students: roster(42, 7, 'PHY', '23') },
      { id: 'msc-s1', programme: 'M.Sc Physics', batch: '2026\u201328',
        semester: 1, paper: 'Mathematical Physics', short: 'M.Sc S1',
        students: roster(18, 23, 'MPH', '26') },
      { id: 'chem-s3', programme: 'B.Sc Chemistry', batch: '2024\u201327',
        semester: 3, paper: 'Physics (Allied)', short: 'Chemistry S3',
        students: roster(55, 11, 'CHE', '24') },
      { id: 'eng-s3', programme: 'B.A English', batch: '2024\u201327',
        semester: 3, paper: 'Modern English Literature', short: 'English S3',
        students: roster(48, 31, 'ENG', '24') },
      { id: 'mal-s3', programme: 'B.A Malayalam', batch: '2024\u201327',
        semester: 3, paper: 'Malayalam Literature', short: 'Malayalam S3',
        students: roster(35, 19, 'MAL', '24') },
      { id: 'psy-s3', programme: 'B.Sc Psychology', batch: '2024\u201327',
        semester: 3, paper: 'Cognitive Psychology', short: 'Psychology S3',
        students: roster(40, 41, 'PSY', '24') },
      { id: 'his-s5', programme: 'B.A History', batch: '2023\u201326',
        semester: 5, paper: 'Modern Indian History', short: 'History S5',
        students: roster(52, 3, 'HIS', '23') },
      { id: 'com-fin-s3', programme: 'B.Com Finance', batch: '2024\u201327',
        semester: 3, paper: 'Financial Accounting', short: 'B.Com Finance S3',
        students: roster(58, 27, 'CFN', '24') },
      { id: 'com-bnk-s5', programme: 'B.Com Banking', batch: '2023\u201326',
        semester: 5, paper: 'Banking Regulation', short: 'B.Com Banking S5',
        students: roster(46, 13, 'CBK', '23') }
    ];
  }

  /* day index -> period number -> class id.  Six teaching days. */
  /* A plausible week. No one teacher takes every class in the college, so
     the timetable draws on a subset; every class stays selectable by hand,
     which is how a department shares one install. */
  function demoTimetable() {
    return {
      1: { 1: 'phy-s3', 2: 'eng-s3',    3: 'com-fin-s3', 4: 'msc-s1',  5: 'chem-s3' },
      2: { 1: 'chem-s3', 2: 'psy-s3',   3: 'phy-s3',     5: 'phy-s5',  6: 'his-s5' },
      3: { 2: 'phy-s3',  3: 'msc-s1',   4: 'mal-s3',     5: 'com-bnk-s5', 6: 'chem-s3' },
      4: { 1: 'phy-s5',  2: 'chem-s3',  3: 'eng-s3',     4: 'phy-s3',  6: 'psy-s3' },
      5: { 1: 'phy-s3',  2: 'his-s5',   3: 'chem-s3',    4: 'msc-s1',  5: 'com-fin-s3', 6: 'phy-s5' },
      6: { 2: 'msc-s1',  3: 'phy-s3',   4: 'mal-s3',     5: 'com-bnk-s5' }
    };
  }

  var state = {
    teacher: 'Assistant Professor of Physics',
    college: 'Government College, Thrissur',
    classes: [],
    timetable: {},
    sessions: [],     // { classId, date, period, absent[], late[] }
    marks: [],        // { classId, title, max, date, scores:{roll:mark} }
    logs: [],         // { classId, date, period, kind, text }
    threshold: 75,
    /* Colleges differ: some mark attendance once a day, most Kerala degree
       colleges mark it every period, because the 75% bar is computed per
       paper rather than per day. */
    attendanceMode: 'period',  // 'period' | 'day'
    emblem: '',                // the college crest, as a data URL
    teacherName: ''
  };

  /* ---------- storage ---------- */

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { /* private mode; the session still works */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) { return false; }
      var p = JSON.parse(raw);
      if (p && p.classes && p.classes.length) {
        state = p;
        ['sessions', 'marks', 'logs'].forEach(function (k) {
          if (!state[k]) { state[k] = []; }
        });
        if (!state.threshold) { state.threshold = 75; }
        if (!state.attendanceMode) { state.attendanceMode = 'period'; }
        return true;
      }
    } catch (e) { /* fall through */ }
    return false;
  }

  /* Seeds past attendance so the at-risk panel and the percentages have
     something real to show on first run. Deterministic, so the demo looks
     the same every time it is recorded. */
  function seed() {
    state.classes = demoClasses();
    state.timetable = demoTimetable();
    state.sessions = [];
    state.marks = [];
    state.logs = [];

    state.classes.forEach(function (c) {
      for (var d = 0; d < 24; d++) {
        var absent = [];
        c.students.forEach(function (s) {
          var rate = (s.roll % 17 === 0) ? 3 : (s.roll % 7 === 0 ? 6 : 14);
          if ((d * 7 + s.roll * 3) % rate === 0) { absent.push(s.roll); }
        });
        state.sessions.push({
          classId: c.id, date: 'past-' + (d + 1),
          period: (d % 6) + 1, absent: absent, late: []
        });
      }
    });

    /* A completed past test, so the parent notes have real marks behind
       them, and an empty second sheet so mark entry opens ready to use. */
    var phy = state.classes[0];
    var scores = {};
    phy.students.forEach(function (s) {
      /* The students who miss most classes also tend to score worst, which
         is the correlation the whole product exists to catch early. */
      var frequentlyAbsent = (s.roll % 17 === 0);
      scores[s.roll] = frequentlyAbsent
        ? 5 + (s.roll % 3)
        : 9 + ((s.roll * 13 + 7) % 15);
    });
    state.marks.push({
      classId: phy.id, title: 'Internal Test 1', max: 25,
      date: 'past', scores: scores
    });
    state.marks.push({
      classId: phy.id, title: 'Internal Test 2', max: 25,
      date: 'past', scores: {}
    });

    save();
  }

  /* ---------- time and timetable ---------- */

  function minutesNow() {
    var d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  function periodAt(mins) {
    for (var i = 0; i < PERIODS.length; i++) {
      if (mins >= PERIODS[i].from && mins < PERIODS[i].to) { return PERIODS[i]; }
    }
    return null;
  }

  function nextPeriodAfter(mins) {
    for (var i = 0; i < PERIODS.length; i++) {
      if (PERIODS[i].from > mins) { return PERIODS[i]; }
    }
    return null;
  }

  /* What is happening right now, or next. Returns null when the teacher is
     free, so the interface can say so rather than guessing a class. */
  function currentSlot() {
    var day = new Date().getDay();
    var row = state.timetable[day] || {};
    var mins = minutesNow();

    var p = periodAt(mins);
    if (p && row[p.n]) {
      return { period: p, classId: row[p.n], status: 'now', day: day };
    }

    var np = nextPeriodAfter(mins);
    while (np) {
      if (row[np.n]) {
        return { period: np, classId: row[np.n], status: 'next', day: day };
      }
      np = nextPeriodAfter(np.from);
    }
    return { period: p, classId: null, status: 'free', day: day };
  }

  function dayPlan(day) {
    var d = (day === undefined) ? new Date().getDay() : day;
    var row = state.timetable[d] || {};
    return PERIODS.map(function (p) {
      return { period: p, classId: row[p.n] || null };
    });
  }

  function dayName(d) { return DAYS[d]; }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'];

  /* Today, written out. An attendance record a teacher cannot date is one
     they cannot check, so the date belongs on screen and not only in
     storage. `short` is for the header, where there is no room. */
  function todayText(short) {
    var d = new Date();
    if (short) {
      return DAYS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' +
             MONTHS[d.getMonth()].slice(0, 3);
    }
    return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' +
           MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* dd/mm/yyyy, the way an Indian register is written. */
  function todayNumeric() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  /* ---------- classes ---------- */

  function classes() { return state.classes.slice(); }

  function getClass(id) {
    for (var i = 0; i < state.classes.length; i++) {
      if (state.classes[i].id === id) { return state.classes[i]; }
    }
    return null;
  }

  function classLabel(id) {
    var c = getClass(id);
    return c ? c.programme + ' S' + c.semester : 'Unknown class';
  }

  function maxRoll(classId) {
    var c = getClass(classId);
    if (!c) { return 0; }
    return c.students.reduce(function (m, s) { return Math.max(m, s.roll); }, 0);
  }

  function byName(classId, q) {
    var c = getClass(classId);
    if (!c) { return []; }
    var t = (q || '').toLowerCase().trim();
    if (t.length < 3) { return []; }
    return c.students.filter(function (s) {
      return s.name.toLowerCase().indexOf(t) !== -1;
    });
  }

  /* A row that begins with a number is a student, whatever words follow it:
     a class can hold someone whose name is the very word a heading uses. */
  function looksLikeHeading(line) {
    var t = (line || '').trim();
    if (!t) { return false; }
    if (/^\d/.test(t)) { return false; }
    return /\b(roll|sl\.?\s*no|s\.?\s*no|name|student|admission|register|no\.)\b/i
      .test(t);
  }


  function importRoster(classId, text) {
    var c = getClass(classId);
    if (!c) { return 0; }
    var lines = (text || '').split(/\r?\n/)
      .map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { return 0; }

    /* A list exported from Excel or the college office usually starts with a
       header row. Drop it rather than enrolling a student called "Name". */
    if (looksLikeHeading(lines[0])) { lines.shift(); }
    if (!lines.length) { return 0; }

    c.students = lines.map(function (line, i) {
      /* "7, Anjali S, 24ENG007, GCT24ENG007" — roll and name are required,
         admission and register numbers are optional extra columns. */
      var parts = line.split(/\s*[,;|\t]\s*/);
      var roll = i + 1;
      var name = line;
      var admission = '';
      var register = '';

      if (parts.length > 1) {
        if (/^\d+$/.test(parts[0])) { roll = parseInt(parts[0], 10); name = parts[1] || ''; }
        else { name = parts[0]; }
        admission = parts[2] || '';
        register = parts[3] || '';
      } else {
        var m = line.match(/^(\d+)\s*[.,)\-:\s]\s*(.+)$/);
        if (m) { roll = parseInt(m[1], 10); name = m[2].trim(); }
      }
      return { roll: roll, name: name.trim(), admission: admission, register: register };
    });
    state.sessions = state.sessions.filter(function (s) { return s.classId !== classId; });
    save();
    return c.students.length;
  }

  /* ---------- attendance ---------- */

  /* Is this class already marked for today? In per-period mode that means
     this same period; once a day, it means any period. Returns the existing
     session so the caller can offer to replace it rather than quietly
     recording the same class twice and halving everyone's percentage. */
  function existingSession(classId, period) {
    var today = new Date().toISOString().slice(0, 10);
    for (var i = 0; i < state.sessions.length; i++) {
      var s = state.sessions[i];
      if (s.classId !== classId || s.date !== today) { continue; }
      if (state.attendanceMode === 'day' || s.period === period) { return s; }
    }
    return null;
  }

  function recordSession(classId, period, absent, late) {
    var today = new Date().toISOString().slice(0, 10);
    var existing = existingSession(classId, period);

    /* Replace rather than append. Two records for one sitting would count as
       two classes in the denominator, which is how a correct register turns
       into a wrong percentage. */
    if (existing) {
      existing.period = (state.attendanceMode === 'day') ? 1 : period;
      existing.absent = (absent || []).slice();
      existing.late = (late || []).slice();
      save();
      return { replaced: true };
    }

    state.sessions.push({
      classId: classId,
      date: today,
      period: (state.attendanceMode === 'day') ? 1 : period,
      absent: (absent || []).slice(),
      late: (late || []).slice()
    });
    save();
    return { replaced: false };
  }

  function sessionsFor(classId) {
    return state.sessions.filter(function (s) { return s.classId === classId; });
  }

  function attendanceStats(classId) {
    var c = getClass(classId);
    if (!c) { return []; }
    var mine = sessionsFor(classId);
    var total = mine.length;

    return c.students.map(function (s) {
      var missed = 0;
      mine.forEach(function (h) {
        if (h.absent.indexOf(s.roll) !== -1) { missed++; }
      });
      return {
        roll: s.roll, name: s.name,
        attended: total - missed, total: total,
        percent: total ? Math.round(((total - missed) / total) * 100) : 100
      };
    });
  }

  function atRisk(classId) {
    var t = state.threshold;
    return attendanceStats(classId)
      .filter(function (s) { return s.total > 0 && s.percent < t + 5; })
      .sort(function (a, b) { return a.percent - b.percent; });
  }

  /* ---------- marks ---------- */

  function addMarkSheet(classId, title, max) {
    var sheet = {
      classId: classId, title: title || 'Untitled test',
      max: max || 25, date: new Date().toISOString().slice(0, 10),
      scores: {}
    };
    state.marks.push(sheet);
    save();
    return sheet;
  }

  function markSheets(classId) {
    return state.marks.filter(function (m) { return m.classId === classId; });
  }

  function latestMarkSheet(classId) {
    var all = markSheets(classId);
    return all.length ? all[all.length - 1] : null;
  }

  /* The most recent sheet that actually has marks in it. A freshly started
     sheet is the one to type into, but it is not the one to tell a parent
     about. */
  function latestScoredSheet(classId) {
    var all = markSheets(classId);
    for (var i = all.length - 1; i >= 0; i--) {
      if (Object.keys(all[i].scores).length) { return all[i]; }
    }
    return null;
  }

  function setScore(sheet, roll, value) {
    sheet.scores[roll] = value;
    save();
  }

  function marksCsv(sheet) {
    var c = getClass(sheet.classId);
    var rows = [['Roll', 'Name', sheet.title + ' (out of ' + sheet.max + ')']];
    c.students.forEach(function (s) {
      var v = sheet.scores[s.roll];
      rows.push([s.roll, s.name, v === undefined ? '' : (v === -1 ? 'AB' : v)]);
    });
    return rows.map(function (r) { return r.join(','); }).join('\n');
  }

  /* ---------- class log ---------- */

  function addLog(classId, period, kind, text) {
    state.logs.push({
      classId: classId,
      date: new Date().toISOString().slice(0, 10),
      period: period, kind: kind, text: text
    });
    save();
  }

  function logsFor(classId, kind) {
    return state.logs.filter(function (l) {
      return l.classId === classId && (!kind || l.kind === kind);
    });
  }

  function latestLog(classId, kind) {
    var all = logsFor(classId, kind);
    return all.length ? all[all.length - 1] : null;
  }

  function deleteLog(entry) {
    var i = state.logs.indexOf(entry);
    if (i !== -1) { state.logs.splice(i, 1); save(); }
  }

  /* ---------- export ---------- */

  function attendanceCsv(classId) {
    var rows = [['Roll', 'Name', 'Attended', 'Sessions', 'Percent']];
    attendanceStats(classId).forEach(function (s) {
      rows.push([s.roll, s.name, s.attended, s.total, s.percent]);
    });
    return rows.map(function (r) { return r.join(','); }).join('\n');
  }

  /* ---------- settings ---------- */

  function attendanceMode() { return state.attendanceMode; }
  function setAttendanceMode(v) {
    state.attendanceMode = (v === 'day') ? 'day' : 'period';
    save();
  }

  function threshold() { return state.threshold; }
  function setThreshold(v) {
    var n = parseInt(v, 10);
    state.threshold = (n >= 1 && n <= 100) ? n : 75;
    save();
  }
  function emblem() { return state.emblem || ''; }
  function setEmblem(dataUrl) { state.emblem = dataUrl || ''; save(); }
  function teacherName() { return state.teacherName || ''; }
  function setTeacherName(v) { state.teacherName = (v || '').trim(); save(); }

  function college() { return state.college; }
  function setCollege(v) { state.college = (v || '').trim() || 'My college'; save(); }

  /* Everything a teacher has built up, in one file they can keep.
     A semester of attendance living only in one browser, with no copy, is
     one cleared cache away from gone. */
  function backup() {
    var out = {
      format: 'swaraflow-backup',
      version: 1,
      savedOn: new Date().toISOString(),
      college: state.college,
      register: state
    };
    try {
      var lex = localStorage.getItem('swaraflow.lexicon.v1');
      if (lex) { out.lexicon = JSON.parse(lex); }
    } catch (e) { /* a backup without the lexicon is still worth having */ }
    return JSON.stringify(out, null, 2);
  }

  /* Returns a short description of what was restored, or null if the file
     is not one of ours. Nothing is overwritten until the file checks out. */
  function restore(text) {
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (e) { return null; }

    if (!parsed || parsed.format !== 'swaraflow-backup' ||
        !parsed.register || !parsed.register.classes) {
      return null;
    }

    state = parsed.register;
    ['sessions', 'marks', 'logs'].forEach(function (k) {
      if (!state[k]) { state[k] = []; }
    });
    if (!state.threshold) { state.threshold = 75; }
    if (!state.attendanceMode) { state.attendanceMode = 'period'; }
    save();

    if (parsed.lexicon) {
      try {
        localStorage.setItem('swaraflow.lexicon.v1', JSON.stringify(parsed.lexicon));
      } catch (e) { /* the register matters more */ }
    }

    return {
      classes: state.classes.length,
      sessions: state.sessions.length,
      savedOn: parsed.savedOn || '',
      words: (parsed.lexicon || []).length
    };
  }

  function reset() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    seed();
  }

  /* ---------- init ---------- */

  if (!load()) { seed(); }

  return {
    PERIODS: PERIODS, dayName: dayName,
    todayText: todayText, todayNumeric: todayNumeric,
    currentSlot: currentSlot, dayPlan: dayPlan,
    classes: classes, getClass: getClass, classLabel: classLabel,
    maxRoll: maxRoll, byName: byName, importRoster: importRoster,
    recordSession: recordSession, sessionsFor: sessionsFor,
    existingSession: existingSession,
    attendanceMode: attendanceMode, setAttendanceMode: setAttendanceMode,
    attendanceStats: attendanceStats, atRisk: atRisk,
    addMarkSheet: addMarkSheet, markSheets: markSheets,
    latestMarkSheet: latestMarkSheet, latestScoredSheet: latestScoredSheet,
    setScore: setScore, marksCsv: marksCsv,
    addLog: addLog, logsFor: logsFor, latestLog: latestLog, deleteLog: deleteLog,
    attendanceCsv: attendanceCsv,
    threshold: threshold, setThreshold: setThreshold,
    college: college, setCollege: setCollege,
    emblem: emblem, setEmblem: setEmblem,
    teacherName: teacherName, setTeacherName: setTeacherName,
    backup: backup, restore: restore,
    reset: reset
  };
})();
