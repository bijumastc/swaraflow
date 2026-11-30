/* SwaraFlow — shared interface helpers.
 *
 * Every module needs the same four things: a microphone button wired to a
 * transcript, a place to put warnings, a way to copy text out, and a way to
 * download a file. They live here so the modules stay about their own job.
 */

var UI = (function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;',
                 '"': '&quot;', "'": '&#39;' }[c];
      });
  }

  function notice(target, kind, html) {
    if (!target) { return; }
    target.innerHTML = html
      ? '<div class="note note-' + kind + '">' + html + '</div>' : '';
  }

  function flash(button, label) {
    if (!button) { return; }
    var old = button.textContent;
    button.textContent = label;
    button.disabled = true;
    setTimeout(function () {
      button.textContent = old;
      button.disabled = false;
    }, 1400);
  }

  function copy(text, button, okLabel) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); flash(button, okLabel || 'Copied'); }
      catch (e) { /* nothing further to try */ }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(function () { flash(button, okLabel || 'Copied'); })
        .catch(fallback);
    } else { fallback(); }
  }

  function download(text, filename, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function speak(text) {
    if (!window.speechSynthesis || !text) { return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-IN';
      u.rate = 0.97;
      window.speechSynthesis.speak(u);
    } catch (e) { /* the written version is already on screen */ }
  }

  /* During a roll call the names come one after another, so each has to wait
     its turn instead of cutting off the one before. Spoken a little fast,
     because the teacher is already calling the next number. */
  function speakQueued(text) {
    if (!window.speechSynthesis || !text) { return; }
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-IN';
      u.rate = 1.12;
      window.speechSynthesis.speak(u);
    } catch (e) { /* the tile has already flipped on screen */ }
  }

  /* ---------- the microphone, wired once per module ---------- */

  /* Only one module listens at a time. The controller that currently owns
     the microphone is held here so switching views cannot leave a stray
     recogniser running against the wrong screen. */
  var owner = null;

  /**
   * @param {object} cfg
   *   button, label, meter, transcript  — elements
   *   onFinal(text)                     — called when a phrase completes
   *   note                              — element for warnings
   *   hint                              — what to suggest after silence
   */
  function micController(cfg) {
    var state = { heard: '', interim: '', timer: null };

    function render() {
      if (!cfg.transcript) { return; }
      cfg.transcript.innerHTML = '';
      if (state.heard) {
        cfg.transcript.appendChild(document.createTextNode(state.heard + ' '));
      }
      if (state.interim) {
        var s = document.createElement('span');
        s.className = 'interim';
        s.textContent = state.interim;
        cfg.transcript.appendChild(s);
      }
    }

    function setLive(on) {
      if (cfg.button) { cfg.button.classList.toggle('live', on); }
      if (cfg.meter) { cfg.meter.classList.toggle('live', on); }
      if (cfg.label) {
        cfg.label.textContent = on ? 'Listening… tap to stop' : 'Tap to speak';
      }
    }

    function watchSilence() {
      clearTimeout(state.timer);
      if (!SwaraSpeech.isListening()) { return; }
      state.timer = setTimeout(function () {
        if (!state.heard && !state.interim && cfg.hint) {
          notice(cfg.note, 'warn', 'Stuck? Try: <b>' + cfg.hint + '</b>');
        }
      }, 5000);
    }

    var ctl = {
      start: function () {
        if (owner && owner !== ctl) { owner.stop(); }
        owner = ctl;
        state.heard = '';
        state.interim = '';
        render();
        SwaraSpeech.start(App.lang());
      },
      stop: function () {
        clearTimeout(state.timer);
        if (!SwaraSpeech.isListening()) { setLive(false); return; }
        SwaraSpeech.stop(App.lang()).then(function (text) {
          setLive(false);
          if (text) {
            state.heard = text;
            render();
            cfg.onFinal(text);
          }
        });
      },
      toggle: function () {
        if (SwaraSpeech.isListening() && owner === ctl) { ctl.stop(); }
        else { ctl.start(); }
      },
      clear: function () { state.heard = ''; state.interim = ''; render(); },
      owns: function () { return owner === ctl; },
      /* events, routed only to whichever controller holds the microphone */
      _started: function () { setLive(true); notice(cfg.note, 'info', ''); watchSilence(); },
      _stopped: function (d) {
        setLive(false);
        clearTimeout(state.timer);
        if (d && d.final) { state.heard = d.final; render(); cfg.onFinal(d.final); }
      },
      _transcript: function (d) {
        state.heard = d.final;
        state.interim = d.interim;
        render();
        watchSilence();
      },
      /* A completed phrase, delivered mid-session. Modules that act as the
         teacher speaks use this; the rest wait for onFinal. */
      _phrase: function (d) {
        if (cfg.onPhrase) { cfg.onPhrase(d.text, d.confidence); }
      },
      _note: function (kind, msg) { notice(cfg.note, kind, msg); }
    };

    if (cfg.button) {
      cfg.button.addEventListener('click', ctl.toggle);
    }
    return ctl;
  }

  function currentOwner() { return owner; }
  function releaseOwner() {
    if (owner) { owner.stop(); }
    owner = null;
  }

  return {
    $: $, escapeHtml: escapeHtml, notice: notice, flash: flash,
    copy: copy, download: download, speak: speak, speakQueued: speakQueued,
    micController: micController, currentOwner: currentOwner,
    releaseOwner: releaseOwner
  };
})();
