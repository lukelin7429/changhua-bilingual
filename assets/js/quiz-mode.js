/* quiz-mode.js — the test, as distinct from the practice.
 *
 * Asked for by a user of /everyday/: "It would also be great if you could
 * include a mandarin challenge to test our learning. It would be nice if
 * there would like a rank beginner, intermediate and advanced level."
 *
 * Practice and testing are different things and this file keeps them apart.
 * A practice round is forgiving on purpose: it draws what is due, tells you
 * why you were wrong, and brings the item back another day. A test does none
 * of that. It draws across EVERY level, says nothing while you work, and
 * gives you one number at the end.
 *
 * Three decisions worth stating, because each could reasonably have gone the
 * other way:
 *
 * 1. FOUR FROM EACH LEVEL, not twenty at random from the pool. Random would
 *    be simpler, but a random twenty can land nine questions on one level and
 *    none on another, and then the score says more about the draw than about
 *    the learner. Four from each means the number always covers all five.
 *
 * 2. THE TEST DOES NOT TOUCH THE LEITNER SCHEDULE. Getting something wrong
 *    here does not pull it forward in the practice queue, and getting it
 *    right does not push it back. Same reasoning as the pronunciation score
 *    in say-it.js: a measurement that changes the thing it measures stops
 *    being a measurement, and a test with consequences is a test people stop
 *    taking. The wrong answers come back as a review list instead.
 *
 * 3. THE RESULT SAYS HOW MUCH OF THE MATERIAL HAS BEEN SEEN. Twenty drawn
 *    from nine hundred will mostly be phrases a new learner has not met, so
 *    an early score is low through no fault of theirs. Printing the coverage
 *    next to the rank is the difference between a measurement and a verdict.
 *
 * Self-contained, like say-it.js: own CSS, own DOM, own storage. It reads the
 * banks itself rather than reaching into the engine, and borrows exactly one
 * function from it (phraseGivesAnswer) rather than copying the rule a third
 * time. It reuses learn.css's .lx-card / .lx-opt / .lx-say so a test question
 * looks like a practice question; only the chrome around it is new.
 */
(function () {
  'use strict';

  var PER_LEVEL = 4;              // 4 x 5 levels = 20 questions
  var STORE = 'chb-everyday-quiz';
  var KEEP = 10;                  // how many past results to remember

  /* Out of 20, where four options means blind guessing scores about 5.
   * The bottom band exists because calling someone a beginner when they
   * scored at chance is not kind, it is just wrong. */
  var BANDS = [
    { min: 17, en: 'Advanced',     zh: '高階',
      note: 'You can handle most of what this app teaches. Keep the streak going.' },
    { min: 13, en: 'Intermediate', zh: '進階',
      note: 'You know your way around. The gaps now are the rarer phrases.' },
    { min: 8,  en: 'Beginner',     zh: '入門',
      note: 'A real footing. Practice the levels you scored lowest on.' },
    { min: 0,  en: 'Just starting', zh: '剛開始',
      note: 'Early days, and that is exactly what it should look like now.' }
  ];

  var cfg = null, banks = [], manifest = null, el = null;
  var run = null;

  // ------------------------------------------------------------------ utils
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function shuffled(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || { runs: [] }; }
    catch (e) { return { runs: [] }; }
  }
  function save(d) {
    try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) {}
  }
  function band(score) {
    for (var i = 0; i < BANDS.length; i++) if (score >= BANDS[i].min) return BANDS[i];
    return BANDS[BANDS.length - 1];
  }

  /* How many distinct phrases this learner has met in practice. Read from the
   * engine's own store so the two never disagree; if the engine is not there,
   * say nothing rather than guess. */
  function seenCount() {
    try {
      var st = window.__LEARN__ && window.__LEARN__.state();
      return st && st.items ? Object.keys(st.items).length : null;
    } catch (e) { return null; }
  }

  function givesAnswer(q) {
    var f = window.__LEARN__ && window.__LEARN__.phraseGivesAnswer;
    // Without the engine's rule, assume it leaks and hide the phrase. Being
    // needlessly hard is recoverable; handing over the answer is not.
    return f ? f(q) : true;
  }

  // ------------------------------------------------------------------ audio
  function play(zh, btn) {
    if (!manifest) return;
    var h = manifest[zh];
    if (!h) return;
    var a = new Audio(cfg.audioBase + h + '.mp3');
    if (btn) {
      btn.classList.add('is-playing');
      a.addEventListener('ended', function () { btn.classList.remove('is-playing'); });
      a.addEventListener('error', function () { btn.classList.remove('is-playing'); });
    }
    var p = a.play();
    if (p && p.catch) p.catch(function () { if (btn) btn.classList.remove('is-playing'); });
  }
  function sayBtn(zh, big) {
    return '<button type="button" class="lx-say' + (big ? ' lx-say--big' : '') +
      '" data-zh="' + esc(zh) + '" aria-label="Play audio 播放發音">🔊</button>';
  }

  // -------------------------------------------------------------------- css
  function injectCss() {
    if (document.getElementById('qz-css')) return;
    var s = document.createElement('style');
    s.id = 'qz-css';
    s.textContent = [
      '.qz-wrap{max-width:720px;margin:0 auto;padding:0 20px 56px}',
      '.qz-top{display:flex;align-items:center;gap:12px;margin:18px 0 22px}',
      '.qz-x{font:inherit;font-size:22px;line-height:1;background:none;border:0;',
      '  cursor:pointer;color:var(--ink-faint);padding:4px 8px}',
      '.qz-track{flex:1;height:7px;border-radius:5px;background:var(--line-soft);overflow:hidden}',
      '.qz-track i{display:block;height:100%;background:var(--primary);width:0;',
      '  transition:width .3s ease}',
      '.qz-num{font-size:17px;color:var(--ink-faint);min-width:62px;text-align:right}',
      '.qz-h{font-size:27px;line-height:1.35;margin:4px 0 14px;color:var(--ink)}',
      '@media(min-width:720px){.qz-h{font-size:32px}}',
      '.qz-lede{font-size:19px;line-height:1.72;color:var(--ink-soft);margin:0 0 18px}',
      '@media(min-width:720px){.qz-lede{font-size:21px}}',
      '.qz-rules{margin:0 0 24px;padding:16px 18px;border-radius:12px;',
      '  background:var(--line-soft);font-size:17px;line-height:1.7;color:var(--ink-soft)}',
      '@media(min-width:720px){.qz-rules{font-size:19px}}',
      '.qz-rules li{margin:5px 0}',
      '.qz-past{font-size:17px;line-height:1.7;color:var(--ink-faint);margin:0 0 22px}',
      '@media(min-width:720px){.qz-past{font-size:19px}}',
      '.qz-btn{font:inherit;font-size:19px;font-weight:600;cursor:pointer;border:0;',
      '  border-radius:11px;padding:15px 26px;background:var(--primary);color:#fff}',
      '.qz-btn--ghost{background:none;color:var(--ink-soft);',
      '  border:2px solid var(--line)}',
      '.qz-acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}',
      '.qz-score{font-size:64px;font-weight:700;line-height:1;color:var(--primary);',
      '  font-family:var(--serif,serif)}',
      '.qz-score small{font-size:26px;font-weight:400;color:var(--ink-faint)}',
      '.qz-rank{font-size:27px;font-weight:600;margin:10px 0 2px;color:var(--ink)}',
      '.qz-rank b{font-family:var(--zh)}',
      '.qz-note{font-size:19px;line-height:1.72;color:var(--ink-soft);margin:8px 0 0}',
      '.qz-cover{font-size:17px;line-height:1.72;color:var(--ink-faint);',
      '  margin:16px 0 0;padding-top:16px;border-top:1px solid var(--line)}',
      '@media(min-width:720px){.qz-cover{font-size:19px}}',
      '.qz-bylv{margin:22px 0 0}',
      '.qz-row{display:flex;justify-content:space-between;gap:16px;align-items:baseline;',
      '  padding:7px 0;font-size:17px;line-height:1.5;color:var(--ink-soft);',
      '  border-bottom:1px solid var(--line-soft)}',
      '.qz-row:last-child{border-bottom:0}',
      '.qz-row b{color:var(--ink);font-weight:600;white-space:nowrap}',
      '@media(min-width:720px){.qz-row{font-size:19px}}',
      '.qz-rev{margin:26px 0 0}',
      '.qz-rev h3{font-size:19px;margin:0 0 10px;color:var(--ink)}',
      '.qz-rev li{margin:0 0 14px;font-size:17px;line-height:1.7;color:var(--ink-soft);',
      '  list-style:none}',
      '@media(min-width:720px){.qz-rev li{font-size:19px}}',
      '.qz-rev ul{padding:0;margin:0}',
      '.qz-rev b{font-family:var(--zh);font-size:22px;color:var(--ink)}',
      '.qz-rev em{font-style:normal;color:var(--ink-faint)}'
    ].join('');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------- dom
  function mount() {
    if (el) return el;
    injectCss();
    el = document.createElement('section');
    el.id = 'qzRoot';
    el.className = 'qz-wrap hidden';
    (cfg.mount || document.body).appendChild(el);
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.lx-say');
      if (b) play(b.getAttribute('data-zh'), b);
    });
    return el;
  }
  function show(html) { mount().innerHTML = html; window.scrollTo({ top: 0, behavior: 'smooth' }); }

  function openUi() {
    mount().classList.remove('hidden');
    if (cfg.onOpen) cfg.onOpen();
  }
  function closeUi() {
    if (el) el.classList.add('hidden');
    run = null;
    if (cfg.onClose) cfg.onClose();
  }

  // ------------------------------------------------------------------ intro
  function intro() {
    var d = load(), last = d.runs[d.runs.length - 1] || null;
    var best = d.runs.reduce(function (m, r) { return Math.max(m, r.score); }, 0);
    var past = '';
    if (last) {
      past = '<p class="qz-past">Last time ' + last.score + ' / ' + last.total +
        (d.runs.length > 1 ? ' · best so far ' + best + ' / ' + last.total : '') +
        ' · ' + d.runs.length + (d.runs.length === 1 ? ' test taken' : ' tests taken') + '</p>';
    }
    show(
      '<div class="qz-top"><button type="button" class="qz-x" id="qzX" ' +
      'aria-label="Leave the test">✕</button></div>' +
      '<h2 class="qz-h">Test yourself 測驗</h2>' +
      '<p class="qz-lede">Twenty questions, four from every level, drawn fresh ' +
      'each time. No explanations until the end.</p>' +
      '<ul class="qz-rules">' +
      '<li>It covers all 900 phrases, including the ones you have not reached yet.</li>' +
      '<li>It does not change your practice. Nothing you get wrong here comes ' +
      'back sooner, and nothing you get right is marked as learned.</li>' +
      '<li>Take it as often as you like. The questions are different every time.</li>' +
      '</ul>' + past +
      '<div class="qz-acts">' +
      '<button type="button" class="qz-btn" id="qzGo">Start the test</button>' +
      '<button type="button" class="qz-btn qz-btn--ghost" id="qzBack">Not now</button>' +
      '</div>'
    );
    document.getElementById('qzGo').onclick = start;
    document.getElementById('qzX').onclick = closeUi;
    document.getElementById('qzBack').onclick = closeUi;
  }

  // ------------------------------------------------------------------- run
  function start() {
    var picked = [];
    banks.forEach(function (b) {
      shuffled(b.questions).slice(0, PER_LEVEL).forEach(function (q) {
        picked.push({ q: q, level: b.label, levelZh: b.labelZh });
      });
    });
    run = { items: shuffled(picked), i: 0, right: 0, wrong: [], byLevel: {} };
    banks.forEach(function (b) { run.byLevel[b.label] = { right: 0, total: 0 }; });
    card();
  }

  function card() {
    var it = run.items[run.i], q = it.q;
    var hide = givesAnswer(q);
    var pct = Math.round((run.i / run.items.length) * 100);

    var head = hide
      ? '<p class="lx-instr">Listen, then choose · 聽完選出答案</p>' +
        '<div class="lx-audio">' + sayBtn(q.zh, true) + '</div>'
      : '<div class="lx-zh">' + esc(q.zh) + ' ' + sayBtn(q.zh) +
        '<span class="lx-py">' + esc(q.py) + '</span></div>';

    var opts = q.opts.map(function (o, i) {
      return '<button type="button" class="lx-opt" data-i="' + i + '">' + esc(o) + '</button>';
    }).join('');

    show(
      '<div class="qz-top">' +
      '<button type="button" class="qz-x" id="qzX" aria-label="Leave the test">✕</button>' +
      '<span class="qz-track"><i style="width:' + pct + '%"></i></span>' +
      '<span class="qz-num">' + (run.i + 1) + ' / ' + run.items.length + '</span>' +
      '</div>' +
      '<div class="lx-card">' + head +
      '<p class="lx-q">' + esc(q.q) + '</p>' +
      '<div class="lx-opts">' + opts + '</div></div>'
    );
    document.getElementById('qzX').onclick = confirmQuit;

    if (hide) setTimeout(function () { play(q.zh, el.querySelector('.lx-say--big')); }, 250);

    [].forEach.call(el.querySelectorAll('.lx-opt'), function (b) {
      b.onclick = function () { answer(parseInt(b.getAttribute('data-i'), 10), b); };
    });
  }

  function answer(idx, btn) {
    var it = run.items[run.i], q = it.q, ok = idx === q.ok;
    var lv = run.byLevel[it.level];
    lv.total++;
    if (ok) { run.right++; lv.right++; } else { run.wrong.push(it); }

    [].forEach.call(el.querySelectorAll('.lx-opt'), function (b) {
      b.disabled = true;
      var i = parseInt(b.getAttribute('data-i'), 10);
      if (i === q.ok) b.classList.add('right');
      else if (i === idx) { b.classList.add('wrong', 'shake'); }
    });

    /* No explanation here on purpose — that is what the practice rounds are
     * for. The learner still hears the phrase, so a wrong answer is not a
     * dead end, and every one of them is listed with its explanation at the
     * end where it can be read without a clock running. */
    setTimeout(function () {
      run.i++;
      if (run.i >= run.items.length) finish(); else card();
    }, ok ? 560 : 900);
  }

  function confirmQuit() {
    if (run && run.i > 0 &&
        !window.confirm('Leave the test? This one will not be saved.\n離開測驗？這次不會存。')) return;
    closeUi();
  }

  // ---------------------------------------------------------------- result
  function finish() {
    var total = run.items.length, score = run.right, b = band(score);
    var d = load();
    d.runs.push({ at: Date.now(), score: score, total: total });
    if (d.runs.length > KEEP) d.runs = d.runs.slice(-KEEP);
    save(d);

    var prev = d.runs.length > 1 ? d.runs[d.runs.length - 2] : null;
    var move = '';
    if (prev) {
      var diff = score - prev.score;
      move = diff > 0 ? ' Up ' + diff + ' from last time.'
           : diff < 0 ? ' Down ' + (-diff) + ' from last time — the draw is different every time.'
           : ' The same as last time.';
    }

    var seen = seenCount();
    var cover = seen === null ? '' :
      '<p class="qz-cover">You have practiced <b>' + seen + '</b> of the 900 phrases so far' +
      (seen < 300
        ? '. Most of this test was drawn from the ones you have not reached yet, so this number will climb on its own as you work through the levels.'
        : '.') + '</p>';

    var rows = banks.map(function (bk) {
      var r = run.byLevel[bk.label];
      return '<div class="qz-row"><span>' + esc(bk.label) + ' ' + esc(bk.labelZh) +
             '</span><b>' + r.right + ' / ' + r.total + '</b></div>';
    }).join('');

    var rev = '';
    if (run.wrong.length) {
      rev = '<div class="qz-rev"><h3>The ones to look at (' + run.wrong.length + ')</h3><ul>' +
        run.wrong.map(function (it) {
          var q = it.q;
          return '<li><b>' + esc(q.zh) + '</b> ' + sayBtn(q.zh) +
            ' <em>' + esc(q.py) + '</em><br>' + esc(q.why) + '</li>';
        }).join('') + '</ul></div>';
    }

    show(
      '<div class="qz-top"><button type="button" class="qz-x" id="qzX" ' +
      'aria-label="Close">✕</button></div>' +
      '<p class="qz-score">' + score + '<small> / ' + total + '</small></p>' +
      '<p class="qz-rank">' + esc(b.en) + ' <b>' + esc(b.zh) + '</b></p>' +
      '<p class="qz-note">' + esc(b.note) + esc(move) + '</p>' +
      '<div class="qz-bylv">' + rows + '</div>' +
      cover + rev +
      '<div class="qz-acts">' +
      '<button type="button" class="qz-btn" id="qzAgain">Take it again</button>' +
      '<button type="button" class="qz-btn qz-btn--ghost" id="qzDone">Back to the levels</button>' +
      '</div>'
    );
    document.getElementById('qzX').onclick = closeUi;
    document.getElementById('qzAgain').onclick = start;
    document.getElementById('qzDone').onclick = closeUi;
  }

  // ------------------------------------------------------------------- api
  window.QuizMode = {
    configure: function (o) { cfg = o; },
    /* Resolves once the banks and the manifest are in hand. The caller shows
     * its button only on success, so a learner never taps a test that cannot
     * load its own questions. */
    load: function () {
      if (!cfg) return Promise.reject(new Error('not configured'));
      return Promise.all([
        Promise.all(cfg.banks.map(function (s) {
          return fetch(s.url).then(function (r) {
            if (!r.ok) throw new Error(s.url + ' ' + r.status);
            return r.json();
          });
        })),
        fetch(cfg.manifestUrl).then(function (r) { return r.ok ? r.json() : {}; })
          .catch(function () { return {}; })
      ]).then(function (both) {
        banks = both[0].filter(function (b) { return b && b.questions && b.questions.length; });
        manifest = both[1];
        if (banks.length < 2) throw new Error('too few banks');
        return banks.length;
      });
    },
    open: function () { openUi(); intro(); },
    close: closeUi
  };
})();
