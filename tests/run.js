/* SwaraFlow — parser tests.  Run with:  node tests/run.js  */

var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');

/* The browser files declare globals; eval gives them to this scope. */
(function () {
  var store = {};
  global.localStorage = {
    getItem: function (k) { return store[k] || null; },
    setItem: function (k, v) { store[k] = v; },
    removeItem: function (k) { delete store[k]; }
  };
})();
eval(fs.readFileSync(path.join(root, 'js/lexicon.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'js/parse.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'js/export.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'js/adapters.js'), 'utf8'));

var pass = 0, fail = 0;
var OPTS = { maxRoll: 60 };

function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

function check(name, got, expected) {
  if (eq(got, expected)) { pass++; console.log('  ok   ' + name); }
  else {
    fail++;
    console.log('  FAIL ' + name);
    console.log('       expected: ' + JSON.stringify(expected));
    console.log('       got:      ' + JSON.stringify(got));
  }
}

function rolls(text, opts) { return SwaraParse.parse(text, opts || OPTS).rolls; }
function action(text, opts) { return SwaraParse.parse(text, opts || OPTS).action; }

console.log('\nSpoken roll numbers');
check('digits', rolls('absent 7 12 23'), [7, 12, 23]);
check('number words', rolls('absent seven twelve twenty three'), [7, 12, 23]);
check('tens plus ones combine', rolls('forty one and fifty six'), [41, 56]);
check('standalone tens', rolls('absent thirty and forty'), [30, 40]);
check('separate single digits stay separate', rolls('absent two three'), [2, 3]);
check('Malayalam numerals', rolls('absent ezhu ettu'), [7, 8]);
check('sorted and de-duplicated', rolls('absent 23 7 23 12'), [7, 12, 23]);

console.log('\nMalayalam numerals');
check('units', rolls('ezhu ettu'), [7, 8]);
check('teens', rolls('pathinonnu pathinettu'), [11, 18]);
check('tens', rolls('irupathu muppathu arupathu'), [20, 30, 60]);
check('joined compound', rolls('irupathiyonnu'), [21]);
check('compound with a glide', rolls('muppathiyanchu'), [35]);
check('compound without a glide', rolls('ampathirandu'), [52]);
check('tens and ones spoken apart', rolls('irupathu onnu'), [21]);
check('Malayalam script, unit', rolls('\u0D0F\u0D34\u0D4D'), [7]);
check('Malayalam script, teen', rolls('\u0D2A\u0D24\u0D3F\u0D28\u0D46\u0D1F\u0D4D\u0D1F\u0D4D'), [18]);
check('Malayalam script, compound',
  rolls('\u0D07\u0D30\u0D41\u0D2A\u0D24\u0D4D\u0D24\u0D3F\u0D2F\u0D4A\u0D28\u0D4D\u0D28\u0D4D'), [21]);
check('mixed with English in one phrase', rolls('seven ezhu twenty three'), [7, 23]);
check('Malayalam absent marker', action('ezhu illa'), 'list');
check('Malayalam present correction', action('ezhu hajar'), 'remove');
check('Malayalam confirm', action('sheri'), 'confirm');

console.log('\nLearning how this teacher speaks');
SwaraLexicon.clear();
check('an unknown phrase resolves to nothing', rolls('a yellow'), []);
SwaraLexicon.learn('a yellow', '7', 'roll', 'ml');
check('once taught, it resolves', rolls('a yellow'), [7]);
check('a near miss still resolves', rolls('a yellov'), [7]);
check('taught words mix with known ones', rolls('a yellow and twelve'), [7, 12]);

SwaraLexicon.learn('erupathi onnu', '21', 'roll', 'ml');
check('a taught phrase can be several words', rolls('erupathi onnu'), [21]);
check('longest match wins over its first word',
  rolls('erupathi onnu a yellow'), [7, 21]);

SwaraLexicon.learn('mathi', 'done', 'command', 'ml');
check('commands can be taught too', action('mathi'), 'confirm');

check('built-in parsing is untouched', rolls('absent seven twelve'), [7, 12]);
check('Malayalam numerals still work', rolls('ezhu ettu'), [7, 8]);

SwaraLexicon.learn('a yellow', '9', 'roll', 'ml');
check('teaching the same phrase again replaces it', rolls('a yellow'), [9]);
check('and does not add a second entry', SwaraLexicon.size(), 3);

SwaraLexicon.forget('a yellow');
check('a forgotten phrase stops resolving', rolls('a yellow'), []);
check('while the others remain', rolls('erupathi onnu'), [21]);

var carried = SwaraLexicon.toJson();
SwaraLexicon.clear();
check('clearing empties it', SwaraLexicon.size(), 0);
SwaraLexicon.fromJson(carried);
check('a profile can be carried to another machine', rolls('erupathi onnu'), [21]);
SwaraLexicon.clear();

console.log('\nRanges');
check('word range', rolls('fifteen to eighteen absent'), [15, 16, 17, 18]);
check('digit range', rolls('absent 15 to 18'), [15, 16, 17, 18]);
check('range plus extras', rolls('absent 15 to 17 and 42'), [15, 16, 17, 42]);

console.log('\nWhat the teacher wants done');
check('plain list', action('absent 7 12 23'), 'list');
check('correction to present', action('23 is present'), 'remove');
check('remove wording', action('remove 23'), 'remove');
check('addition', action('also 31 absent'), 'add');
check('late', action('35 came late'), 'late');
check('confirm', action('yes correct'), 'confirm');
check('reject', action('no that is wrong'), 'reject');
check('Malayalam confirm', action('sheri'), 'confirm');
check('clear', action('clear all'), 'clear');
check('nothing said', SwaraParse.parse('', OPTS).empty, true);
check('correction keeps its roll', rolls('no 23 is present'), [23]);

console.log('\nNumbers the recogniser confuses');
var c1 = SwaraParse.parse('absent fifteen', OPTS);
check('fifteen is queried when 50 exists', c1.confusable, [{ value: 15, alt: 50, word: 'fifteen' }]);
var c2 = SwaraParse.parse('absent fifteen', { maxRoll: 20 });
check('not queried when 50 is out of range', c2.confusable, []);
var c3 = SwaraParse.parse('absent 15', OPTS);
check('a typed digit is never queried', c3.confusable, []);
var c4 = SwaraParse.parse('absent 15 to 18', OPTS);
check('a range is never queried', c4.confusable, []);

console.log('\nImpossible roll numbers');
var o1 = SwaraParse.parse('absent 75', OPTS);
check('out of range is held back', [o1.rolls, o1.outOfRange], [[], [75]]);

console.log('\nNames');
var ROSTER = [{ roll: 3, name: 'Arjun K' }, { roll: 41, name: 'Safa Rahman' },
              { roll: 12, name: 'Arjunan P' }];
function lookup(q) {
  return ROSTER.filter(function (s) { return s.name.toLowerCase().indexOf(q) !== -1; });
}
var n1 = SwaraParse.parse('safa is absent', { maxRoll: 60, lookupName: lookup });
check('a unique name resolves to its roll', n1.rolls, [41]);
var n2 = SwaraParse.parse('arjun is absent', { maxRoll: 60, lookupName: lookup });
check('an ambiguous name is not guessed', n2.rolls, []);
check('and is reported for the teacher to settle', n2.names.length, 1);

console.log('\nRead-back');
check('none absent', SwaraParse.readback([], [], 60), 'No absentees. All 60 present.');
check('one absent', SwaraParse.readback([23], [], 60), '1 absent: 23. Present 59 of 60.');
check('several plus late', SwaraParse.readback([7, 12], [35], 60),
      '2 absent: 7, 12. Present 58 of 60. 1 late: 35.');

console.log('\nMark entry');
function mk(t){ return SwaraParse.parseMark(t, { max: 25, maxRoll: 60 }); }
check('a bare number is the mark', [mk('eighteen').action, mk('eighteen').value], ['score', 18]);
check('zero is a mark, not silence', [mk('zero').action, mk('zero').value], ['score', 0]);
check('absent', mk('absent').action, 'absent');
check('skip', mk('skip').action, 'skip');
check('back', mk('back').action, 'back');
check('stop', mk('done').action, 'stop');
check('roll and mark together', [mk('roll seven eighteen').roll, mk('roll seven eighteen').value], [7, 18]);
check('two bare numbers are roll then mark', [mk('seven eighteen').roll, mk('seven eighteen').value], [7, 18]);
check('naming a roll alone jumps to it', [mk('roll twelve').action, mk('roll twelve').roll], ['goto', 12]);
check('a mark over the maximum is flagged', mk('twenty seven').overMax, true);
check('a mark within the maximum is not', mk('twenty two').overMax, false);

console.log('\nExport shapes');
var CLS = { id: 'x', students: [{ roll: 1, name: 'A One' }, { roll: 2, name: 'B Two' },
                                 { roll: 3, name: 'C Three' }] };
var SESSION = { date: '2026-11-27', period: 2, absent: [2], late: [3] };
var P = { codes: 'PA', delimiter: 'tab', header: true, includeRoll: true,
          includeName: true, lateAsPresent: true, dateFormat: 'iso' };

check('a pasteable column is status only',
  SwaraExport.build('session-column', { cls: CLS, session: SESSION }, P),
  'Status\nP\nA\nP');
check('late counts separately when asked',
  SwaraExport.build('session-column', { cls: CLS, session: SESSION },
    Object.assign({}, P, { lateAsPresent: false })),
  'Status\nP\nA\nL');
check('codes are configurable',
  SwaraExport.build('session-column', { cls: CLS, session: SESSION },
    Object.assign({}, P, { codes: '10' })),
  'Status\n1\n0\n1');
check('no header when the portal does not want one',
  SwaraExport.build('session-column', { cls: CLS, session: SESSION },
    Object.assign({}, P, { header: false })),
  'P\nA\nP');
check('a table carries roll and name, tab separated',
  SwaraExport.build('session-table', { cls: CLS, session: SESSION }, P).split('\n')[1],
  '1\tA One\tP');
check('commas are quoted only in a comma file',
  SwaraExport.build('session-table',
    { cls: { id: 'y', students: [{ roll: 1, name: 'One, Two' }] }, session: { absent: [], late: [] } },
    Object.assign({}, P, { delimiter: 'comma' })).split('\n')[1],
  '1,"One, Two",P');
check('the flat log is one row per student per class',
  SwaraExport.build('flat-log', { cls: CLS, sessions: [SESSION] }, P).split('\n').length,
  4);
check('dates reformat for the portal',
  SwaraExport.build('flat-log', { cls: CLS, sessions: [SESSION] },
    Object.assign({}, P, { dateFormat: 'dmy' })).split('\n')[1].split('\t')[0],
  '27/11/2026');
check('seeded sessions are left out of dated exports',
  SwaraExport.build('flat-log', { cls: CLS, sessions: [{ date: 'past-3', period: 1, absent: [], late: [] }] }, P),
  'Date\tPeriod\tRoll\tName\tStatus');
check('marks export as a column, absent as AB',
  SwaraExport.build('marks-column',
    { cls: CLS, sheet: { title: 'T1', max: 25, scores: { 1: 18, 2: -1 } } }, P),
  'T1\n18\nAB\n');

console.log('\nERP adapters: matching a portal\u2019s own header');
function fields(h) {
  return SwaraAdapters.matchHeader(h).map(function (c) { return c.field; });
}
check('common Kerala header', fields('Sl No,Admission No,Student Name,Status'),
  ['roll', 'admission', 'name', 'status']);
check('register number is told apart from roll', fields('Reg. No\tName\tAttendance'),
  ['register', 'name', 'status']);
check('tab headers are detected', SwaraAdapters.matchHeader('Roll\tName')[0].delimiter, '\t');
check('unrecognised columns are kept, not dropped', fields('Roll,Name,Remarks'),
  ['roll', 'name', null]);
check('date and period are matched', fields('Roll,Date,Period,P/A'),
  ['roll', 'date', 'period', 'status']);

var ACLS = { id: 'a', students: [
  { roll: 1, name: 'A One', admission: '24ENG001', register: 'GCT24ENG001' },
  { roll: 2, name: 'B Two', admission: '24ENG002', register: 'GCT24ENG002' }] };
var ASESS = { date: '2026-11-29', period: 2, absent: [2], late: [] };
var ACTX = { cls: ACLS, session: ASESS };
var APROF = { codes: 'PA', delimiter: 'comma', header: true, lateAsPresent: true,
              dateFormat: 'iso' };
var ACODES = SwaraExport.CODE_SETS.PA;

check('the sheet comes back in the portal\u2019s column order',
  SwaraAdapters.buildFromHeader(SwaraAdapters.matchHeader('Admission No,Name,Status'),
    ACTX, APROF, ACODES),
  'Admission No,Name,Status\n24ENG001,A One,P\n24ENG002,B Two,A');
check('an unrecognised column is left blank but kept in place',
  SwaraAdapters.buildFromHeader(SwaraAdapters.matchHeader('Roll,Remarks,Status'),
    ACTX, APROF, ACODES).split('\n')[1],
  '1,,P');
check('absentees-only keys on the chosen identifier',
  SwaraAdapters.buildAbsentees(ACTX, APROF, 'admission'),
  'Admission number,Name,Status\n24ENG002,B Two,Absent');
check('absentees-only can key on the register number',
  SwaraAdapters.buildAbsentees(ACTX, APROF, 'register').split('\n')[1],
  'GCT24ENG002,B Two,Absent');
check('every guessed preset is marked for confirmation',
  SwaraAdapters.PRESETS.filter(function (p) {
    return !p.recommended && !p.forceShape && !p.confirm;
  }).length, 0);

console.log('\nHow often attendance is taken');
(function () {
  var store = {};
  global.localStorage = {
    getItem: function (k) { return store[k] || null; },
    setItem: function (k, v) { store[k] = v; },
    removeItem: function (k) { delete store[k]; }
  };
  eval(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8'));

  var ID = 'phy-s3';
  var base = SwaraData.sessionsFor(ID).length;

  check('every period: two periods are two records',
    (function () {
      SwaraData.recordSession(ID, 1, [7], []);
      SwaraData.recordSession(ID, 3, [9], []);
      return SwaraData.sessionsFor(ID).length - base;
    })(), 2);

  check('every period: re-marking the same period replaces it',
    SwaraData.recordSession(ID, 1, [7, 12], []).replaced, true);

  check('and does not add a second record',
    SwaraData.sessionsFor(ID).length - base, 2);

  check('every period: a different period is not a duplicate',
    SwaraData.existingSession(ID, 6), null);

  SwaraData.setAttendanceMode('day');
  check('once a day: any period counts as already marked',
    SwaraData.existingSession(ID, 6) !== null, true);

  check('once a day: a second sitting replaces rather than adds',
    (function () {
      var n = SwaraData.sessionsFor(ID).length;
      SwaraData.recordSession(ID, 5, [4], []);
      return SwaraData.sessionsFor(ID).length - n;
    })(), 0);

  check('the mode survives being set', SwaraData.attendanceMode(), 'day');
  SwaraData.setAttendanceMode('period');
  check('and can be set back', SwaraData.attendanceMode(), 'period');
  check('anything unexpected falls back to per period',
    (function () { SwaraData.setAttendanceMode('nonsense');
                   return SwaraData.attendanceMode(); })(), 'period');


  console.log('\nBringing in a class list');
  function roster(text) {
    SwaraData.importRoster('msc-s1', text);
    return SwaraData.getClass('msc-s1').students;
  }
  check('plain lines', roster('1 Aravind M\n2 Anjali S').length, 2);
  check('columns copied out of Excel',
    roster('1\tAravind M\n2\tAnjali S')[0].name, 'Aravind M');
  check('a heading row is not enrolled as a student',
    roster('Roll,Name\n1,Aravind M\n2,Anjali S').length, 2);
  check('and the first real student survives it',
    roster('Roll,Name\n1,Aravind M')[0].name, 'Aravind M');
  check('admission numbers come through',
    roster('Sl No,Name,Admission No\n1,Aravind M,24PHY001')[0].admission, '24PHY001');
  check('a list of bare names is numbered in order',
    roster('Aravind M\nAnjali S\nArjun K')[2].roll, 3);
  check('a row that looks like a heading but holds a roll number is kept',
    roster('1,Name Something\n2,Other One').length, 2);

  console.log('\nKeeping a copy');
  SwaraData.recordSession(ID, 2, [5, 9], []);
  var saved = SwaraData.backup();
  var hadSessions = SwaraData.sessionsFor(ID).length;

  check('a backup is one of ours', JSON.parse(saved).format, 'swaraflow-backup');
  check('a file that is not ours changes nothing',
    SwaraData.restore('{"something":"else"}'), null);
  check('and neither does broken text', SwaraData.restore('not json'), null);

  var restored = SwaraData.restore(saved);
  check('restoring reports what came back', restored.classes, 10);
  check('and the registers are all there',
    SwaraData.sessionsFor(ID).length, hadSessions);

})();

console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
