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
  var wisprDictionary = [];     // names and terms to bias recognition toward
  var wisprEnabled = false;     // uploading audio costs data; off by default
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
  function setWisprEnabled(on) { wisprEnabled = !!on; }
  function hasWisprKey() { return wisprKey.length > 0; }

  /* The register is a closed vocabulary: the words spoken are roll numbers
     and the names of students on this list. Handing that to Flow is what a
     personal dictionary is for. */
  function setDictionary(words) {
    wisprDictionary = (words || []).filter(Boolean).slice(0, 200);
  }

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

  /* MediaRecorder produces webm/opus, and Flow wants a base64 string of
     16 kHz PCM wav. The conversion has to happen here in the browser,
     because there is no server to do it on. */

  function toWav16k(blob) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { return Promise.reject(new Error('no Web Audio support')); }

    return blob.arrayBuffer()
      .then(function (buf) { return new Ctx().decodeAudioData(buf); })
      .then(function (decoded) {
        /* Resample to 16 kHz mono by rendering through an offline context. */
        var frames = Math.ceil(decoded.duration * 16000);
        var off = new (window.OfflineAudioContext ||
                       window.webkitOfflineAudioContext)(1, frames, 16000);
        var src = off.createBufferSource();
        src.buffer = decoded;
        src.connect(off.destination);
        src.start(0);
        return off.startRendering();
      })
      .then(function (rendered) {
        var samples = rendered.getChannelData(0);
        var bytes = samples.length * 2;
        var ab = new ArrayBuffer(44 + bytes);
        var view = new DataView(ab);

        function str(off, s) {
          for (var i = 0; i < s.length; i++) { view.setUint8(off + i, s.charCodeAt(i)); }
        }

        str(0, 'RIFF');
        view.setUint32(4, 36 + bytes, true);
        str(8, 'WAVE');
        str(12, 'fmt ');
        view.setUint32(16, 16, true);          // PCM header size
        view.setUint16(20, 1, true);           // format: PCM
        view.setUint16(22, 1, true);           // mono
        view.setUint32(24, 16000, true);       // sample rate
        view.setUint32(28, 16000 * 2, true);   // byte rate
        view.setUint16(32, 2, true);           // block align
        view.setUint16(34, 16, true);          // bits per sample
        str(36, 'data');
        view.setUint32(40, bytes, true);

        /* Float -1..1 into signed 16-bit. */
        var o = 44;
        for (var i = 0; i < samples.length; i++, o += 2) {
          var s = Math.max(-1, Math.min(1, samples[i]));
          view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        }

        /* Base64 without blowing the call stack on a long roll call. */
        var b = new Uint8Array(ab);
        var chunk = 0x8000;
        var parts = [];
        for (var p = 0; p < b.length; p += chunk) {
          parts.push(String.fromCharCode.apply(null, b.subarray(p, p + chunk)));
        }
        return btoa(parts.join(''));
      });
  }

  /* The endpoint and body follow api-docs.wisprflow.ai. A key is issued by
     Wispr Flow's enterprise team, so this path is unverified against a live
     account: if the response shape differs, the browser transcript is kept
     and the teacher is told, rather than the roll call being lost. */
  function transcribeWithWispr(blob, lang) {
    if (!wisprKey || !blob) { return Promise.resolve(null); }

    return toWav16k(blob).then(function (b64) {
      return fetch('https://platform-api.wisprflow.ai/api/v1/dash/transcribe', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + wisprKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          audio: b64,
          language: [lang === 'ml-IN' ? 'ml' : 'en'],
          /* Context the model can use: this is a roll call, so the words are
             numbers, and these are the names on the register. */
          context: {
            app: { name: 'SwaraFlow', type: 'other' },
            dictionary_context: wisprDictionary
          }
        })
      });
    }).then(function (res) {
      if (!res.ok) { throw new Error('status ' + res.status); }
      return res.json();
    }).then(function (data) {
      return data.text || data.transcript ||
             (data.result && data.result.text) || null;
    }).catch(function (err) {
      emit('error', {
        message: 'Wispr Flow did not answer (' + err.message +
                 '). The browser transcript was used instead.'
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
    /* Recording a second copy of the audio to send to Wispr Flow costs
       about 1.8 MB a minute, because the API wants uncompressed 16 kHz wav.
       On a teacher's mobile data that is real money, so it only happens when
       it has been asked for. */
    if (hasWisprKey() && wisprEnabled) { startRecording(); }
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

    if (!hasWisprKey() || !wisprEnabled) {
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
    setWisprEnabled: setWisprEnabled,
    hasWisprKey: hasWisprKey,
    setDictionary: setDictionary
  };
})();
