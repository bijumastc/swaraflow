# SwaraFlow — the voice register for college teachers

**Your day is already a timetable. The app should know which class you are
standing in front of, and let you speak the rest.**

A college teacher in India fills the same forms five times a day: who was
absent, what was covered, what marks each script got, what to tell the class
group. SwaraFlow takes all of it by voice, hung off the period you are
actually teaching.

> "Absent: seven, twelve, twenty three."

Four numbers instead of sixty taps.

Built for the Scaler × Wispr Flow hackathon, Round 2 — theme: inclusive
education.

---

## Why this is not just a faster form

Attendance shortage is what bars a student from a university examination. Most
Indian universities require 75%. With a paper register nobody adds up the
percentages until the semester ends, by which time the student is already
disqualified.

SwaraFlow keeps the running percentage from the first class and surfaces
students approaching the bar while there are still classes left to attend. The
register is the input; catching a student before they are barred is the output.

---

## It does not replace your college portal

This is the thing a head of department asks first, so it is answered in the
architecture rather than the pitch.

Colleges mandate an ERP — in Kerala that is usually **Linways**, which runs at
250+ institutions, or **Etlab** in KTU-affiliated colleges; elsewhere **TCS
iON**, **MasterSoft** or a local build. No teacher will enter attendance twice.
SwaraFlow is a **capture layer**: speak it here, hand it to the portal, and the
portal stays the record.

### Template matching — the part that works everywhere

Every ERP has a different format, and they do not even agree on the key column:
some want the class roll number, some the college admission number, some the
university register number. Rather than guess at seven different undocumented
specifications, SwaraFlow asks the portal to describe itself:

> Download one empty sheet from your portal. Copy its header row. Paste it in.

SwaraFlow reads that row, works out which column is which, and produces its
output in **exactly that order**, with the portal's own column titles. Columns
it does not recognise are kept in place and left blank, so the sheet still
lines up on upload.

```
Pasted:  Sl No, Admission No, Student Name, Status, Remarks
Matched: roll    admission     name          status  (left blank)
Output:  1,24ENG001,Indu P,P,
         2,24ENG002,Jaseena K,P,
```

This needs no knowledge of the ERP at all, which is why it is the recommended
path and the one that will still work for a college running something nobody
has heard of.

### Named presets

There are also presets for Linways, Etlab, TCS iON, MasterSoft, a
paste-into-a-web-grid mode, and an absentees-only shape for portals that want
just the IDs of students who were away.

**The named ERP presets are sensible starting shapes, not reverse-engineered
specifications.** Their vendor formats are not published, and this project has
not had access to a live instance of any of them. Each is labelled on screen
accordingly and tells the teacher to confirm one upload against their own
college's template, or to use template matching instead. Shipping a guessed
column order as though it were documented would be worse than shipping nothing.

### Shapes available without a template

| Shape | For |
|---|---|
| Column, roll order | Pasting into a portal grid — the common case |
| Session table | Portals that want roll, name and status |
| Register grid | Students down, dates across — ERP bulk uploads |
| Flat log | One row per student per class |
| Cumulative percentage | The exam eligibility list at end of term |
| Absentees only | Portals that want just the IDs of those away |
| Marks column / marks table | The same two shapes for marks |

Present and absent can be written as `P/A`, `Present/Absent`, `1/0`, blank-for-
present or ticks; the separator can be tab, comma or pipe; dates can be ISO,
`dd/mm/yyyy` or `dd/mm`; late can count as present or stand on its own.

---

## Run it

```bash
docker compose up
```

Then open <http://localhost:8000> in **Chrome or Edge** and allow the
microphone.

**No keys, no .env file, no setup.** SwaraFlow is a static page with no server
of its own, so it starts and works completely on its own: the register, marks,
class notes, the portal export and the offline cache all run on the browser's
built-in speech recognition. `.env.example` documents the one optional service
and the one setting, and the app runs fully without either.

The only optional service is **Wispr Flow**. Its key is never read from a file
and never committed — it is typed into the app at Settings, and lives in that
browser tab for that session only. Without one, the header reads "Browser
speech" and the Wispr Flow option is marked *key needed*. Nothing else changes.

To use a different port:

```bash
PORT=8080 docker compose up
```

> Chrome allows the microphone on `localhost` and on `https`, and refuses it
> everywhere else. Opening `index.html` as a file will not give you speech.

### Without Docker


```bash
git clone <this-repo>
cd swaraflow
python3 -m http.server 8000
```

On Windows that is usually `python -m http.server 8000`.

Open <http://localhost:8000> in **Chrome or Edge** and allow the microphone.

**Hosting it:** any static host works, and GitHub Pages is the simplest — see
`PUSH-AND-PUBLISH.md`. There is no backend, so nothing like Streamlit, Flask or
Node is needed or wanted: this is a client-side app, and a framework that
re-runs on every interaction cannot hold a microphone open across a roll call.
The one hard requirement is **https**, because Chrome refuses the microphone
anywhere else.

> **Why a server and not just double-clicking `index.html`?**
> Chrome refuses microphone access to pages opened over `file://`. Everything
> else works from a file, and the app says so on screen, but speech needs
> `localhost` or https.

Tests:

```bash
node tests/run.js     # 53 tests, no dependencies
```

---

## The modules

The home screen is the whole product in one frame. Five modules work; two are
marked as next. The demo college carries ten classes across science, arts and
commerce — B.Sc Physics and Chemistry, M.Sc Physics, B.A English, Malayalam and
History, B.Sc Psychology, and B.Com Finance and Banking — because a department
install has to cover whatever the college actually teaches.

### Attendance — *working*
Taken **live, during the roll call**. The microphone stays open for the whole
thing. You call the roll as you always have, and the moment nobody answers you
say that number — it is marked at once and **the student's name is read back**.

| You say | What you hear | What happens |
|---|---|---|
| `twelve` | "12, Mohammed S" | Roll 12 marked absent |
| `seven, twelve, twenty three` | all three names | All three marked |
| `twenty three is present` | "23, Meera T" | Correction |
| `thirty five came late` | "35, Keerthi N" | Late still counts present |
| `fifteen to eighteen` | each name | Range expands |
| `ezhu`, `pathinettu`, `irupathiyonnu` | the name | Malayalam numerals, 1 to 60 |
| `done` | "Saved. 57 present." | Session written |

### Malayalam

Set the speech language to Malayalam in Settings, or leave it on English
(India) and mix Malayalam words in — the parser accepts both.

- **Numerals 1 to 60**, in romanised form (`ezhu`, `pathinettu`,
  `irupathiyonnu`) and in Malayalam script (ഏഴ്, പതിനെട്ട്, ഇരുപത്തിയൊന്ന്).
  Malayalam joins its numerals into one word, so `irupathiyonnu` is split back
  into 20 + 1; `irupathu onnu` spoken as two words works too.
- **Commands**: `illa` (absent), `hajar` / ഹാജര് (present), `sheri` / `athe`
  (yes), `alla` (no).
- **Mixed phrases** work: "seven, ezhu, twenty three" parses all three.

Not yet done: the interface itself is in English, and the spoken name read-back
uses an Indian English voice, so Malayalam names are pronounced with an English
accent. For roll numbers specifically, English (India) recognition is still the
more reliable setting — digits are a small closed vocabulary and `en-IN` is the
better-tested model. Malayalam support is there for teachers who prefer it, not
because it is the faster path.

**The spoken name is the safety mechanism.** A digit can be misheard; a name
cannot be mistaken for the student actually sitting in front of you. Say
"fifteen", hear "Parvathy M" while Parvathy is in her seat, and you correct it
in the same breath.

The screen shows the absentees as **roll number and name**, not as a count. A
count cannot be checked against a room; a list of names can.

**Once a day, or every period.** Most Kerala degree colleges mark attendance
every class hour, because the 75% bar is computed per paper; some colleges take
one roll call a day. Set it in Settings. Either way, marking the same sitting
twice **replaces** the record rather than adding a second one — two records for
one class would put two classes in the denominator, which is exactly how a
correct register turns into a wrong percentage. If a class is already marked,
the screen says so before you start.

### Mark entry — *working*
Answer scripts come back in roll order, so the app calls each roll and you read
the number off the script. `absent`, `skip`, `back` and `repeat` all work, and
`roll seven, eighteen` jumps straight to a correction. A mark above the paper's
maximum is refused rather than recorded.

### Class log — *working*
Three short voice notes attached to a period: the lesson plan, what you actually
covered, and the assignment you set. Spoken in the thirty seconds after a class,
instead of reconstructed in week fifteen for a NAAC file.

### Messages — *working*
The class-group message writes itself from the class log. Parent notes write
themselves from attendance and the last mark sheet, one per student who is
below the bar or struggling. Both give you the finished text and a Copy button.

**Nothing is sent.** Sending on a teacher's behalf needs the WhatsApp Business
API and a registered number, and a message about a student should pass a human's
eyes first. The `wa.me` link opens WhatsApp with the text ready; you press send.

### Send to portal — *working*
Described above.

### Question paper, timetable editing — *next*
Shown on the home screen so the shape of the product is visible, and clearly
marked as not built. The question-paper module needs a dictated question bank
with unit and mark tags, which is a piece of work in its own right.

---

## What it does when things go wrong

This is most of the engineering, because a wrongly recorded absence costs a
student their exam.

**Numbers the recogniser confuses.** In Indian-accented English, 15 and 50 sound
alike, and so do 13/30, 14/40, 16/60, 17/70, 18/80, 19/90. When one is heard,
SwaraFlow records it *and asks*:

> I heard **fifteen** and recorded **15**. If you meant **50**, say "15 is
> present, 50 is absent".

It only asks when the confusion is real. If the class has 40 students, "fifty"
is not a possible roll number, so there is nothing to ask about. A typed digit
is never queried, and neither is a number that came from a range.

**Roll numbers that do not exist.** "Absent 75" in a class of 60 is ignored and
reported, never rounded to something plausible.

**Names that match more than one student.** "Arjun is absent" with both Arjun K
and Arjunan P on the roll refuses to guess and asks for the roll number.

**Marks over the maximum.** "Twenty seven" on a paper out of 25 is refused with
an explanation rather than silently clipped.

**Nothing heard.** Five seconds of silence offers the phrasing to use.

**Low confidence.** Below 0.55, the app asks again rather than accepting.

**The name, spoken immediately.** Every roll number that registers is
confirmed aloud by name, within a second, while the teacher is still looking at
the empty chair. This is a stronger check than any end-of-list summary, because
it happens at the moment the mistake is cheapest to fix — and it is why the
confusable warning is now a quiet footnote rather than a banner.

---

## Speech: browser by default, Wispr Flow when you have a key

Two interchangeable sources sit behind one interface in `js/speech.js`:

1. **The browser's own `SpeechRecognition`** (Chrome, Edge) — free, needs no
   key, supports `en-IN` and `ml-IN`. This is the default, so the repository
   runs for anyone who clones it, which is what the hackathon rules require.
2. **Wispr Flow**, when you paste your own key into Settings. The same audio is
   also sent to Wispr Flow, which is better at Indian accents and at numbers
   spoken quickly in a list. Its transcript replaces the browser's when it
   arrives.

**No key is bundled anywhere in this repository.** A key you paste lives in the
tab's memory for that session only: never written to `localStorage`, never
logged, never committed.

---

## What it depends on

| Thing | Why | Without it |
|---|---|---|
| Chrome or Edge | Only browsers with `SpeechRecognition` | Typing and tapping still work |
| Mic on https or localhost | Chrome blocks `file://` | On-screen instructions; manual entry |
| Wispr Flow key | Better accent and number accuracy | Browser speech handles digits well |
| `localStorage` | Keeps history between days | Session works; percentages reset |
| Network | Only the speech call needs it | Everything else is local |
| A server or Python runtime | Not used | There is none to miss |

Everything stays in the browser. No server, no account, no student record on
anyone else's machine.

---

## How it is put together

```
Dockerfile             nginx image; docker compose up and it runs
.env.example           the variables (there are none required)
docker-compose.yml     the one command
nginx.conf             serves the page, no caching
index.html             one page, no framework, no build
css/style.css          all styling
js/data.js             classes, timetable, sessions, marks, logs, percentages
js/parse.js            spoken phrase -> instruction    (attendance and marks)
js/export.js           the portal shapes and format profiles
js/adapters.js         ERP presets and header-template matching
js/speech.js           browser recognition + optional Wispr Flow
js/ui.js               shared helpers and the one shared microphone
js/mod-attendance.js   \
js/mod-marks.js         |
js/mod-log.js           |  one file per module
js/mod-messages.js      |
js/mod-export.js       /
js/app.js              the shell: routing, home screen, settings
tests/run.js           53 tests, run with node
```

`js/parse.js` is where the interesting work is: spoken number words into roll
numbers, `twenty three` as one number but `two three` as two, ranges, Malayalam
numerals, command words in both languages, and the judgement about when a
number is ambiguous enough to be worth questioning.

---

## Honest limits

- **Noise.** A classroom before a lecture is loud. Browser recognition copes
  with a teacher speaking close to a phone and degrades with the mic across the
  room. Tapping is always there.
- **Roll numbers, not names, are the reliable path.** Names work when unique on
  the roll, but digits are what the recogniser gets right.
- **WhatsApp is copy-and-paste**, not automated sending.
- **The named ERP presets are unverified.** See above: template matching is
  the path that does not depend on guesswork.
- **No portal writes back.** Export is one way. Writing *into* a university
  portal means per-vendor integration and credentials we do not have.
- **Demo data is invented.** The ten classes, names, timetable and seeded
  history are fictional so the app is usable the moment it opens. Replace them
  in Settings.

---

## Licence

MIT. See `LICENSE`.
