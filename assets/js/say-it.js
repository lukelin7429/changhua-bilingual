/**
 * Say It — pronunciation feedback for the Mandarin practice apps.
 * ---------------------------------------------------------------
 * Teachers asked to know whether they are saying it right. Playback alone
 * never tells them, so this adds two layers:
 *
 *   Layer 1 — record and compare. MediaRecorder captures the learner, then the
 *     model clip and their own take play back to back so they can hear the
 *     difference themselves. No network, no account, no cost, and nothing to
 *     fail: this layer is the product. It works offline and it works when
 *     layer 2 is switched off, broken, or out of quota.
 *
 *   Layer 2 — a pronunciation score, when SayIt.configure({scoreUrl}) points at
 *     the Worker endpoint. The Worker holds the Azure key, counts every call
 *     and refuses past a hard cap; the browser never sees a credential. Any
 *     failure here falls back to layer 1 with an honest line of text, never a
 *     dead button.
 *
 * Deliberately NOT wired to the Leitner scheduler. Answer accuracy decides when
 * an item comes round again; a pronunciation score does not. A beginner scores
 * low on everything at first, and letting that drive review would pin them to
 * the same handful of items forever.
 *
 * This is a drop-in: it carries its own styles and registers window.SayIt. The
 * host app renders SayIt.button(zh, py) wherever a phrase is shown and calls
 * SayIt.wire(root) after setting innerHTML. /learn/, /culture/ and /survival/
 * reach it through learn-engine.js; /fets/mandarin-challenge/ wires it itself.
 */
(function () {
  if (window.SayIt) return;

  var SUPPORTED = !!(navigator.mediaDevices &&
                     navigator.mediaDevices.getUserMedia &&
                     window.MediaRecorder);

  var OPT = { scoreUrl: null, playModel: null, lang: 'zh-CN' };

  // The learner is told what the microphone is for before the browser asks for
  // it. Once they have said yes we stop re-explaining, but the explanation is
  // cheap to show again if the permission was never granted.
  var ASKED = 'chb-sayit-asked';
  // When the Worker reports the cap is spent we stop asking for the rest of the
  // day rather than burning a round trip per attempt to be told the same thing.
  var BLOCK = 'chb-sayit-blocked';

  var MAX_MS = 7000;            // hard stop; the phrases are a few seconds long

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function today() { return new Date().toISOString().slice(0, 10); }

  /** A bucket for the per-device daily cap — not an identity, just a counter key. */
  function deviceId() {
    var id = ls('chb-sayit-id');
    if (!id) {
      id = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
      lset('chb-sayit-id', id);
    }
    return id;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ------------------------------------------------------------- pinyin

  var TONED = {
    a: 'āáǎàa', o: 'ōóǒòo', e: 'ēéěèe',
    i: 'īíǐìi', u: 'ūúǔùu', 'ü': 'ǖǘǚǜü'
  };

  /**
   * Azure returns zh-CN phonemes as SAPI syllables with a tone digit — "ni 3",
   * "zhuang 1". Showing the learner "nǐ" is the whole point of asking for
   * phoneme granularity: a weak syllable is only useful feedback if they can
   * see which tone it was supposed to be.
   */
  function toneMark(syl, tone) {
    syl = String(syl || '').toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü');
    var t = (tone >= 1 && tone <= 4) ? tone - 1 : 4;
    var i = syl.indexOf('a');
    if (i < 0) i = syl.indexOf('o');
    if (i < 0) i = syl.indexOf('e');
    if (i < 0) {
      for (var k = syl.length - 1; k >= 0; k--) {
        if ('iuü'.indexOf(syl.charAt(k)) !== -1) { i = k; break; }
      }
    }
    if (i < 0) return syl;
    return syl.slice(0, i) + TONED[syl.charAt(i)].charAt(t) + syl.slice(i + 1);
  }

  function prettyPhoneme(p) {
    var m = String(p || '').trim().match(/^([a-z:ü]+)\s*([1-5])?$/i);
    if (!m) return String(p || '');
    return toneMark(m[1], m[2] ? parseInt(m[2], 10) : 5);
  }

  // --------------------------------------------------------------- audio

  function arrayBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) {           // older Safari
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = rej;
      r.readAsArrayBuffer(blob);
    });
  }

  /** AudioBuffer (mono) -> 16-bit PCM WAV, the one format the scorer accepts. */
  function toWav(buf) {
    var d = buf.getChannelData(0), n = d.length;
    var ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    function str(off, s) {
      for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
    }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) {
      var x = Math.max(-1, Math.min(1, d[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  /**
   * MediaRecorder hands back webm/opus (or mp4/aac on Safari) and the scorer
   * takes neither — a webm body comes back as InitialSilenceTimeout, which
   * looks like the learner said nothing. Decode and re-render to 16 kHz mono.
   */
  function toMono16k(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC || !OAC) return Promise.reject(new Error('no audio context'));
    return arrayBuffer(blob).then(function (ab) {
      var ac = new AC();
      return new Promise(function (res, rej) { ac.decodeAudioData(ab, res, rej); })
        .then(function (b) { try { ac.close(); } catch (e) {} return b; });
    }).then(function (b) {
      var len = Math.max(1, Math.ceil(b.duration * 16000));
      var oac = new OAC(1, len, 16000);
      var src = oac.createBufferSource();
      src.buffer = b;
      src.connect(oac.destination);
      src.start();
      return oac.startRendering();
    }).then(toWav);
  }

  // --------------------------------------------------------------- styles

  var CSS = [
    '.si-btn{border:none;background:var(--line-soft,#f1ede5);color:var(--primary,#1f6e6e);',
      'border-radius:10px;height:46px;padding:0 14px;font:inherit;font-size:17px;font-weight:600;',
      'cursor:pointer;vertical-align:middle;flex-shrink:0;transition:background .15s ease}',
    '.si-btn:hover{background:#e2ded4}',
    '.si-btn.on{background:var(--primary,#1f6e6e);color:#fff}',
    '.si{margin-top:14px;padding:15px 16px;border:1px solid var(--line,#e7e3dc);border-radius:12px;background:#fff}',
    '.si[hidden]{display:none}',
    '.si__note{font-size:17px;line-height:1.6;color:var(--ink-soft,#4a4a4a);margin:0 0 12px}',
    '.si__note b{display:block;color:var(--ink,#1a1a1a);font-size:18px;margin-bottom:4px}',
    '.si__note small{display:block;font-family:var(--zh,sans-serif);font-size:16px;',
      'line-height:1.75;color:var(--ink-faint,#8a8a8a);margin-top:5px}',
    '.si__row{display:flex;flex-wrap:wrap;gap:9px;align-items:center}',
    '.si__act{appearance:none;border:1px solid var(--line,#e7e3dc);background:#fff;',
      'color:var(--ink,#1a1a1a);border-radius:10px;padding:11px 15px;font:inherit;font-size:17px;',
      'cursor:pointer;transition:border-color .15s ease,background .15s ease}',
    '.si__act:hover{border-color:var(--primary,#1f6e6e)}',
    '.si__act--go{background:var(--primary,#1f6e6e);border-color:var(--primary,#1f6e6e);color:#fff;font-weight:700}',
    '.si__act.on{background:var(--primary,#1f6e6e);border-color:var(--primary,#1f6e6e);color:#fff}',
    '.si__act[disabled]{opacity:.5;cursor:default}',
    '.si__mic{appearance:none;border:none;border-radius:999px;width:66px;height:66px;font-size:27px;',
      'background:var(--primary,#1f6e6e);color:#fff;cursor:pointer;flex-shrink:0;',
      'transition:transform .15s ease,background .15s ease}',
    '.si__mic.rec{background:var(--wrong,#b8493f);animation:si-pulse 1s ease-in-out infinite}',
    '@keyframes si-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}',
    '.si__hint{font-size:17px;color:var(--ink-faint,#8a8a8a);line-height:1.5}',
    '.si__hint b{color:var(--wrong,#b8493f)}',
    '.si__score{margin-top:13px;font-size:17px;line-height:1.6;color:var(--ink-soft,#4a4a4a)}',
    '.si__score[hidden]{display:none}',
    '.si__band{display:flex;align-items:baseline;gap:9px;margin-bottom:9px}',
    '.si__pct{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}',
    '.si__verdict{font-size:18px;font-weight:600}',
    '.si__syls{display:flex;flex-wrap:wrap;gap:7px;margin:11px 0 0;padding:0;list-style:none}',
    '.si__syl{text-align:center;border-radius:9px;padding:7px 10px;background:var(--line-soft,#f1ede5);min-width:52px}',
    '.si__syl u{display:block;font-family:var(--zh,sans-serif);font-size:21px;font-weight:600;',
      'text-decoration:none;color:var(--ink,#1a1a1a);line-height:1.25}',
    '.si__syl i{display:block;font-size:16px;font-style:italic;color:var(--ink-soft,#4a4a4a);line-height:1.35}',
    '.si__syl--weak{background:var(--wrong-bg,#fbe7e4)}',
    '.si__syl--weak i{color:var(--wrong,#b8493f)}',
    '.si__syl--good{background:var(--right-bg,#e3f1e9)}',
    '.si__legend{font-size:16px;color:var(--ink-faint,#8a8a8a);margin:10px 0 0;line-height:1.6}',
    '@media (max-width:420px){.si__act{font-size:17px;padding:11px 13px}}'
  ].join('');

  function injectCss() {
    if (document.getElementById('si-css')) return;
    var s = document.createElement('style');
    s.id = 'si-css';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  // ---------------------------------------------------------------- panel

  /** One open panel at a time — two recorders at once help nobody. */
  var openPanel = null;

  function closeOpen() {
    if (openPanel) {
      openPanel.destroy();
      openPanel = null;
    }
  }

  function verdictFor(n) {
    if (n >= 90) return ['Sounds right', '很標準'];
    if (n >= 75) return ['Close — keep going', '很接近了'];
    if (n >= 55) return ['Understandable', '聽得懂，再練一下'];
    return ['Try once more', '再試一次'];
  }

  function Panel(host, zh, py) {
    var self = this;
    var el = document.createElement('div');
    el.className = 'si';
    this.el = el;
    this.zh = zh;
    this.rec = null;
    this.stream = null;
    this.blob = null;
    this.url = null;
    this.audio = null;
    this.timer = null;

    host.parentNode.insertBefore(el, host.nextSibling);

    // Explain first, ask second. The browser prompt on its own gives no reason,
    // and a teacher who declines it because it arrived unannounced has lost the
    // feature for good on some browsers.
    var granted = ls(ASKED) === 'yes';
    if (granted) this.idle(); else this.intro();

    this.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b || !el.contains(b)) return;
      e.stopPropagation();
      if (b.dataset.siAllow !== undefined) return self.ask();
      if (b.dataset.siMic !== undefined) return self.toggle();
      if (b.dataset.siAgain !== undefined) return self.idle();
      if (b.dataset.siClose !== undefined) return closeOpen();
      if (b.dataset.siPlay) return self.play(b.dataset.siPlay, b);
    });
  }

  Panel.prototype.intro = function () {
    this.el.innerHTML =
      '<p class="si__note"><b>Hear yourself say it</b>' +
      'Your phone records a few seconds so you can play the model and your own ' +
      'voice back to back. The recording stays on this device.' +
      '<small>用手機錄幾秒，跟範本輪流播放比對。錄音只留在這台裝置上。</small></p>' +
      '<div class="si__row">' +
        '<button type="button" class="si__act si__act--go" data-si-allow>Turn on microphone 開啟麥克風</button>' +
        '<button type="button" class="si__act" data-si-close>Not now 暫不</button>' +
      '</div>';
  };

  Panel.prototype.ask = function () {
    var self = this;
    this.el.querySelector('.si__row').innerHTML =
      '<span class="si__hint">Waiting for permission… 等待授權…</span>';
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      lset(ASKED, 'yes');
      s.getTracks().forEach(function (t) { t.stop(); });   // release until needed
      self.idle();
    }).catch(function () {
      // A refusal is a normal answer, not an error state. The rest of the app —
      // the model clip, the questions, the scheduling — is untouched.
      self.el.innerHTML =
        '<p class="si__note"><b>No microphone — that is fine</b>' +
        'Practice carries on as before; the 🔊 button still plays the model. ' +
        'You can allow the microphone later in your browser settings.' +
        '<small>沒有麥克風也能照常練習，🔊 範本發音不受影響。' +
        '之後可以在瀏覽器設定裡開啟。</small></p>' +
        '<div class="si__row"><button type="button" class="si__act" data-si-close>Close 關閉</button></div>';
    });
  };

  Panel.prototype.idle = function () {
    this.reset();
    this.el.innerHTML =
      '<div class="si__row">' +
        '<button type="button" class="si__mic" data-si-mic aria-label="Record 錄音">🎙</button>' +
        '<span class="si__hint">Tap, say it, tap again<br>按一下開始，唸完再按一下</span>' +
      '</div>' +
      '<div class="si__score" hidden></div>';
  };

  Panel.prototype.reset = function () {
    this.stop(true);
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null; }
    this.blob = null;
  };

  Panel.prototype.toggle = function () {
    if (this.rec && this.rec.state === 'recording') return this.stop();
    return this.start();
  };

  Panel.prototype.start = function () {
    var self = this;
    var mic = this.el.querySelector('.si__mic');
    var hint = this.el.querySelector('.si__hint');
    if (hint) hint.innerHTML = 'Listening… tap to stop<br>錄音中…唸完按一下停止';
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      self.stream = s;
      var r;
      try { r = new MediaRecorder(s); }
      catch (e) { return self.fail('This browser cannot record. 這個瀏覽器無法錄音。'); }
      var chunks = [];
      r.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      r.onstop = function () {
        if (self.stream) {
          self.stream.getTracks().forEach(function (t) { t.stop(); });
          self.stream = null;
        }
        if (!chunks.length) return self.fail('Nothing was recorded. 沒有錄到聲音。');
        self.blob = new Blob(chunks, { type: chunks[0].type || 'audio/webm' });
        self.url = URL.createObjectURL(self.blob);
        self.ready();
      };
      self.rec = r;
      r.start();
      if (mic) mic.classList.add('rec');
      self.timer = setTimeout(function () { self.stop(); }, MAX_MS);
    }).catch(function () {
      self.fail('The microphone is not available. 無法使用麥克風。');
    });
  };

  Panel.prototype.stop = function (quiet) {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    var mic = this.el.querySelector('.si__mic');
    if (mic) mic.classList.remove('rec');
    if (this.rec && this.rec.state === 'recording') {
      if (quiet) this.rec.onstop = null;
      try { this.rec.stop(); } catch (e) {}
    }
    if (quiet && this.stream) {
      this.stream.getTracks().forEach(function (t) { t.stop(); });
      this.stream = null;
    }
    this.rec = null;
    if (this.audio) { this.audio.pause(); this.audio = null; }
  };

  Panel.prototype.fail = function (msg) {
    this.stop(true);
    var hint = this.el.querySelector('.si__hint');
    if (hint) hint.innerHTML = esc(msg) + '<br><b>Tap to try again 再按一次</b>';
  };

  /** Recording in hand: offer the A/B comparison, then try for a score. */
  Panel.prototype.ready = function () {
    this.el.innerHTML =
      '<div class="si__row">' +
        '<button type="button" class="si__act" data-si-play="model">▶ Model 範本</button>' +
        '<button type="button" class="si__act" data-si-play="you">▶ You 你唸的</button>' +
        '<button type="button" class="si__act" data-si-play="both">▶ Both 輪流</button>' +
        '<button type="button" class="si__act" data-si-again>⟳ Again 重錄</button>' +
      '</div>' +
      '<div class="si__score" hidden></div>';
    this.score();
  };

  Panel.prototype.play = function (what, btn) {
    var self = this;
    if (this.audio) { this.audio.pause(); this.audio = null; }
    this.el.querySelectorAll('.si__act.on').forEach(function (b) { b.classList.remove('on'); });

    function mine(after) {
      if (!self.url) return;
      var a = new Audio(self.url);
      self.audio = a;
      if (btn) btn.classList.add('on');
      a.onended = function () {
        if (btn && !after) btn.classList.remove('on');
        if (after) after();
      };
      a.play().catch(function () { if (btn) btn.classList.remove('on'); });
    }

    function model(after) {
      if (btn) btn.classList.add('on');
      if (OPT.playModel) OPT.playModel(self.zh, null);
      // The host owns the model clip, so its length is not ours to know; a
      // short gap reads as "now yours" without needing to.
      setTimeout(function () {
        if (btn && !after) btn.classList.remove('on');
        if (after) after();
      }, 1600);
    }

    if (what === 'you') return mine();
    if (what === 'model') return model();
    model(function () { mine(); });        // both
  };

  // ---------------------------------------------------------------- score

  Panel.prototype.score = function () {
    var self = this;
    if (!OPT.scoreUrl || !this.blob || !this.zh) return;
    if (ls(BLOCK) === today()) return this.capped();

    var box = this.el.querySelector('.si__score');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<span class="si__hint">Checking your pronunciation… 評分中…</span>';

    toMono16k(this.blob).then(function (wav) {
      return fetch(OPT.scoreUrl +
          '?ref=' + encodeURIComponent(self.zh) +
          '&id=' + encodeURIComponent(deviceId()) +
          '&lang=' + encodeURIComponent(OPT.lang), {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wav
      });
    }).then(function (r) {
      if (r.status === 429) { lset(BLOCK, today()); throw new Error('quota'); }
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (d) {
      if (d && d.capped) { lset(BLOCK, today()); return self.capped(); }
      if (!d || !d.ok) return self.unheard(d && d.reason);
      self.paint(d);
    }).catch(function (e) {
      if (String(e && e.message) === 'quota') return self.capped();
      // Offline, blocked, or the scorer is down. Layer 1 is already on screen
      // and keeps working; say so plainly rather than spinning forever.
      self.softNote('Scoring is unavailable right now — the recording above ' +
        'still plays. 目前無法評分，上面的錄音對照仍可使用。');
    });
  };

  Panel.prototype.softNote = function (msg) {
    var box = this.el.querySelector('.si__score');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<span class="si__hint">' + esc(msg) + '</span>';
  };

  Panel.prototype.capped = function () {
    this.softNote('This month\u2019s scoring allowance is used up. Recording and ' +
      'comparing still work. 本月評分額度已用完，仍可錄音對照。');
  };

  Panel.prototype.unheard = function (reason) {
    this.softNote(reason === 'silence'
      ? 'We could not hear the phrase — try again a little louder. 沒聽清楚，再大聲一點試試。'
      : 'We could not score that one. Recording and comparing still work. 這次無法評分，錄音對照仍可使用。');
  };

  Panel.prototype.paint = function (d) {
    var box = this.el.querySelector('.si__score');
    if (!box) return;
    var n = Math.round(d.accuracy);
    var v = verdictFor(n);

    var syls = (d.syllables || []).map(function (s) {
      var sc = Math.round(s.score);
      var cls = sc >= 80 ? ' si__syl--good' : (sc < 60 ? ' si__syl--weak' : '');
      return '<li class="si__syl' + cls + '">' +
        '<u>' + esc(s.zh || '') + '</u>' +
        '<i>' + esc(prettyPhoneme(s.phoneme)) + '</i>' +
        '</li>';
    }).join('');

    box.hidden = false;
    box.innerHTML =
      '<div class="si__band">' +
        '<span class="si__pct">' + n + '</span>' +
        '<span class="si__verdict">' + esc(v[0]) + ' · ' + esc(v[1]) + '</span>' +
      '</div>' +
      (syls ? '<ul class="si__syls">' + syls + '</ul>' +
        '<p class="si__legend">Red syllables need another go; the pinyin under ' +
        'each one shows the tone it should carry. 紅色的音節再練一次，' +
        '下方拼音是它該有的聲調。</p>' : '') +
      '<p class="si__legend">This score is feedback only — it never changes when ' +
      'a question comes round again. 這個分數只是回饋，不影響複習排程。</p>';
  };

  Panel.prototype.destroy = function () {
    this.reset();
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
  };

  // ----------------------------------------------------------------- api

  window.SayIt = {
    supported: SUPPORTED,

    configure: function (o) {
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) OPT[k] = o[k];
    },

    /**
     * Markup for the trigger. Returns '' where recording is impossible, so a
     * host can concatenate it unconditionally and simply get nothing.
     */
    button: function (zh, py) {
      if (!SUPPORTED || !zh) return '';
      return '<button type="button" class="si-btn" data-sayit="' + esc(zh) +
        '" data-sayit-py="' + esc(py || '') +
        '" aria-label="Record yourself saying this 錄下你的發音">🎙 Say it</button>';
    },

    /** Attach handlers to every SayIt trigger inside root. Safe to call twice. */
    wire: function (root) {
      if (!SUPPORTED) return;
      injectCss();
      (root || document).querySelectorAll('[data-sayit]').forEach(function (b) {
        if (b.dataset.sayitOn) return;
        b.dataset.sayitOn = '1';
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var mine = openPanel && openPanel.host === b;
          closeOpen();
          document.querySelectorAll('.si-btn.on').forEach(function (x) { x.classList.remove('on'); });
          if (mine) return;                       // second tap closes it
          b.classList.add('on');
          openPanel = new Panel(b, b.getAttribute('data-sayit'), b.getAttribute('data-sayit-py'));
          openPanel.host = b;
        });
      });
    },

    /** Hosts call this when they rebuild a card, so no orphan panel is left. */
    close: closeOpen
  };
})();
