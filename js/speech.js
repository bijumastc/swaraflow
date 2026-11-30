/* SwaraFlow — speech capture.
 *
 * Two interchangeable sources sit behind one interface:
 *
 *   1. The browser's own SpeechRecognition (Chrome, Edge). Free, needs no
 *      key, and supports en-IN and ml-IN. This is the default so the
 *      repository runs for anyone who clones it.
 *   2. Wispr Flow, when the user supplies their own key in Settings. Better
 *      with Indian accents and with Malayalam/English code-switching inside
 *      one sentence, which is exactly what this app is for.
 *
 * No key is ever bundled. A key the user pastes stays in this tab's memory
 * and is never written to storage or sent anywhere except Wispr Flow.
 */

var SwaraSpeech = (function () {
  'use strict';

  var recognition = null;
  var listening = false;
  var finalText = '';
  var handlers = {};
  var wisprKey = '';            // in-memory only, never persisted
  var mediaRecorder = null;
  var chunks = [];

  function supported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /* Chrome refuses microphone access on file:// origins, which is the most
     common reason this app appears broken on a fresh clone. */
  function needsServer() {
    return window.location.protocol === 'file:';
  }

  function on(event, fn) { handlers[event] = fn; }
  function emit(event, payload) {
    if (handlers[event]) { handlers[event](payload); }
  }

  function setWisprKey(key) { wisprKey = (key || '').trim(); }
  function hasWisprKey() { return wisprKey.length > 0; }

  /* ---------- browser recognition ---------- */

  function buildRecognition(lang) {
    var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    var r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onresult = function (event) {
      var interim = '';
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript + ' ';
          var conf = result[0].confidence;

          /* Each completed phrase is delivered the moment it lands, not only
             when the microphone stops. A roll call is spoken one number at a
             time over a minute or more, and the teacher needs to hear each
             one confirmed while the next student is still being called. */
          emit('phrase', {
            text: result[0].transcript.trim(),
            confidence: conf
          });

          /* Confidence is the signal behind "I caught only part of that".
             Chrome reports 0 for some results, so only act on real values. */
          if (conf > 0 && conf < 0.55) {
            emit('lowconfidence', { text: result[0].transcript, confidence: conf });
          }
        } else {
          interim += result[0].transcript;
        }
      }
      emit('transcript', { final: finalText.trim(), interim: interim.trim() });
    };

    r.onerror = function (event) {
      if (event.error === 'no-speech') {
        emit('silence', {});
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        emit('error', {
          message: needsServer()
            ? 'Chrome blocks the microphone on file:// pages. Serve the folder over http (see the README) and reload.'
            : 'Microphone permission was refused. Allow it in the address bar and try again.'
        });
        stop();
        return;
      }
      if (event.error === 'network') {
        emit('error', { message: 'Speech recognition lost its connection. Your text so far is kept.' });
        return;
      }
      emit('error', { message: 'Speech error: ' + event.error });
    };

    r.onend = function () {
      /* Chrome ends the session on its own after a pause. Restart while the
         student still means to be talking. */
      if (listening) {
        try { r.start(); } catch (e) { /* already starting */ }
      } else {
        emit('stopped', { final: finalText.trim() });
      }
    };

    return r;
  }

  /* ---------- Wispr Flow ---------- */

  /* Audio is recorded alongside browser recognition and, when a key is
     present, sent to Wispr Flow for a better transcript of the same speech.
     Endpoint and shape follow api-docs.wisprflow.ai. */
  function startRecording() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      chunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = function (e) {
        if (e.data && e.data.size > 0) { chunks.push(e.data); }
      };
      mediaRecorder.start();
    }).catch(function () { /* recognition still works without a recording */ });
  }

  function stopRecording() {
    return new Promise(function (resolve) {
      if (!mediaRecorder || mediaRecorder.state === 'inactive') {
        resolve(null);
        return;
      }
      mediaRecorder.onstop = function () {
        var blob = new Blob(chunks, { type: 'audio/webm' });
        if (mediaRecorder.stream) {
          mediaRecorder.stream.getTracks().forEach(function (t) { t.stop(); });
        }
        resolve(blob);
      };
      mediaRecorder.stop();
    });
  }

  function transcribeWithWispr(blob, lang) {
    if (!wisprKey || !blob) { return Promise.resolve(null); }

    var form = new FormData();
    form.append('audio', blob, 'speech.webm');
    form.append('language', lang === 'ml-IN' ? 'ml' : 'en');
    form.append('context', 'classroom attendance roll call, Indian college, roll numbers spoken aloud');

    return fetch('https://platform-api.wisprflow.ai/api/v1/dash/transcribe', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + wisprKey },
      body: form
    }).then(function (res) {
      if (!res.ok) { throw new Error('Wispr Flow returned ' + res.status); }
      return res.json();
    }).then(function (data) {
      return data.text || data.transcript || null;
    }).catch(function (err) {
      emit('error', {
        message: 'Wispr Flow could not be reached (' + err.message +
                 '). Using the browser transcript instead.'
      });
      return null;
    });
  }

  /* ---------- public controls ---------- */

  function start(lang) {
    if (listening) { return; }
    if (!supported()) {
      emit('error', {
        message: 'This browser has no speech recognition. Use Chrome or Edge, ' +
                 'or type into the box below to test the rest of the app.'
      });
      return;
    }
    finalText = '';
    listening = true;
    recognition = buildRecognition(lang || 'en-IN');
    if (hasWisprKey()) { startRecording(); }
    try {
      recognition.start();
      emit('started', {});
    } catch (e) {
      listening = false;
      emit('error', { message: 'Could not start the microphone: ' + e.message });
    }
  }

  function stop(lang) {
    if (!listening) { return Promise.resolve(finalText.trim()); }
    listening = false;
    if (recognition) {
      try { recognition.stop(); } catch (e) { /* already stopped */ }
    }

    if (!hasWisprKey()) {
      return Promise.resolve(finalText.trim());
    }

    /* With a key, prefer Wispr Flow's transcript of the same audio. */
    return stopRecording()
      .then(function (blob) { return transcribeWithWispr(blob, lang); })
      .then(function (better) {
        if (better) {
          emit('upgraded', { text: better });
          return better;
        }
        return finalText.trim();
      });
  }

  function isListening() { return listening; }

  return {
    supported: supported,
    needsServer: needsServer,
    on: on,
    start: start,
    stop: stop,
    isListening: isListening,
    setWisprKey: setWisprKey,
    hasWisprKey: hasWisprKey
  };
})();
