// Transparent R2 proxy for site media, plus the pronunciation scorer.
//
// Routes: changhua-bilingual.org/schools/*, /learn/audio/*, /audio/* and /api/*
//
// Three kinds of request are served from the R2 bucket (bound as PHOTOS, object
// keys prefixed with "changhua-bilingual"):
//   * image files anywhere under /schools/
//   * mp3 files under /learn/audio/  — the Mandarin pronunciation clips
//   * mp3 files under /audio/en/     — the English 🔊 clips (assets/js/voice.js)
// Everything else — pages, css, js, pdf, and the /audio/manifest/*.json files —
// passes through to GitHub Pages.
//
// Photos fall back to origin when missing from R2, so nothing 404s between
// uploads. The audio clips have no origin copy (they are deliberately kept out
// of the Pages artifact), so a miss there is a genuine 404 and is reported as
// one rather than being silently proxied to a 404 page.
//
// POST /api/pron scores a recording against a reference phrase for the practice
// apps (assets/js/say-it.js). See the block comment above handlePron.

const IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif)$/i;
const AUDIO = /^\/(learn\/audio|audio\/en)\/[a-f0-9]{12}\.mp3$/;

// ---------------------------------------------------------------- scoring

// Hard ceilings, enforced here rather than by keeping the link quiet. A link
// handed out by QR code will be forwarded sooner or later, so the cap has to
// live in the code.
//
// Azure's free (F0) tier allows 5 audio hours of speech to text a month. At
// roughly 4 seconds a clip that is about 4,500 attempts, so a monthly ceiling
// of 1,500 leaves a threefold margin and the account should never reach the
// tier limit at all. Microsoft's own documentation does not state what happens
// when an F0 resource exhausts its monthly allowance, which is exactly why this
// cap sits well below it: the question never has to be answered. Nothing here
// can incur a charge on its own — that needs a manual change to the S0 tier.
const PER_DEVICE_DAY = 30;
const PER_SITE_MONTH = 1500;

// 16 kHz 16-bit mono runs at 32 KB a second, so this is about twelve seconds.
// The phrases are a few seconds long; anything larger is not one of ours.
const MAX_BODY = 400 * 1024;

// Pronunciation assessment returns per-syllable scores and SAPI phonemes with
// tone digits ("ni 3") for zh-CN only. Asking for zh-TW returns empty phoneme
// strings and no syllable breakdown, which is useless for tone feedback, so the
// assessment runs against zh-CN even though the clips are Taiwan Mandarin — the
// syllables and tones are the same and that is all we read back.
const LANGS = new Set(["zh-CN", "en-US"]);

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

/** Read a counter, with a missing or junk value treated as zero. */
async function counter(env, key) {
  const v = await env.RATE_LIMIT.get(key);
  const n = parseInt(v || "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Score a recording against a reference phrase.
 *
 *   POST /api/pron?ref=<phrase>&id=<device bucket>&lang=zh-CN
 *   body: 16 kHz 16-bit mono WAV
 *
 * The Azure subscription key is a Worker secret and never reaches the browser.
 * The recording is proxied through here rather than the browser being handed a
 * short-lived token, because a token holder can call Azure directly as often as
 * they like until it expires — the cap below would then only be counting tokens
 * issued, not calls made. Proxying keeps the key server-side *and* makes every
 * single attempt countable, which is the point of having a ceiling.
 *
 * Every failure is reported in a shape the client can fall back from: the
 * record-and-compare layer works without this endpoint existing at all.
 */
async function handlePron(request, env) {
  if (request.method !== "POST") return json({ ok: false, reason: "method" }, 405);
  if (!env.AZURE_SPEECH_KEY || !env.RATE_LIMIT) {
    return json({ ok: false, reason: "unconfigured" }, 503);
  }

  const url = new URL(request.url);
  const ref = (url.searchParams.get("ref") || "").trim();
  const id = (url.searchParams.get("id") || "").replace(/[^a-z0-9]/gi, "").slice(0, 32);
  const lang = url.searchParams.get("lang") || "zh-CN";

  if (!ref || ref.length > 60) return json({ ok: false, reason: "ref" }, 400);
  if (!id) return json({ ok: false, reason: "id" }, 400);
  if (!LANGS.has(lang)) return json({ ok: false, reason: "lang" }, 400);

  const body = await request.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX_BODY) {
    return json({ ok: false, reason: "size" }, 413);
  }

  // --- the ceiling ---------------------------------------------------------
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const dayKey = `pron:d:${id}:${day}`;
  const monthKey = `pron:m:${month}`;

  const [dayUsed, monthUsed] = await Promise.all([
    counter(env, dayKey),
    counter(env, monthKey),
  ]);
  if (dayUsed >= PER_DEVICE_DAY || monthUsed >= PER_SITE_MONTH) {
    return json({ ok: false, capped: true, reason: "quota" }, 429);
  }

  // Counted before the call, not after: a crash or a timeout partway through
  // has still spent the upstream request, and undercounting is the one error
  // this cap must not make. KV has no atomic increment, but F0 allows a single
  // concurrent request anyway, so a lost update here is a rounding error.
  const region = env.AZURE_SPEECH_REGION || "eastasia";
  await Promise.all([
    env.RATE_LIMIT.put(dayKey, String(dayUsed + 1), { expirationTtl: 172800 }),
    env.RATE_LIMIT.put(monthKey, String(monthUsed + 1), { expirationTtl: 3456000 }),
  ]);

  // "Comprehensive" is what makes Azure return FluencyScore, CompletenessScore
  // and PronScore; without it only AccuracyScore comes back. Prosody is left
  // off: Microsoft documents content and prosody assessment as en-US only, and
  // the number it returns for Chinese is not one to show a learner.
  const config = {
    ReferenceText: ref,
    GradingSystem: "HundredMark",
    Granularity: "Phoneme",
    Dimension: "Comprehensive",
    EnableMiscue: false,
  };
  const header = btoa(unescape(encodeURIComponent(JSON.stringify(config))));

  let res;
  try {
    res = await fetch(
      `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/` +
        `cognitiveservices/v1?language=${encodeURIComponent(lang)}&format=detailed`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY,
          "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
          "Pronunciation-Assessment": header,
          Accept: "application/json",
        },
        body,
      }
    );
  } catch (e) {
    return json({ ok: false, reason: "upstream" });
  }

  // F0 allows one request at a time, so two learners tapping together is enough
  // to earn a 429 from Azure. That is a "try again in a second", not a spent
  // allowance, so it must not look like one to the client.
  if (res.status === 429) return json({ ok: false, reason: "busy" });
  if (!res.ok) return json({ ok: false, reason: "upstream" });

  let d;
  try { d = await res.json(); } catch (e) { return json({ ok: false, reason: "upstream" }); }

  if (d.RecognitionStatus === "InitialSilenceTimeout" || d.RecognitionStatus === "NoMatch") {
    return json({ ok: false, reason: "silence" });
  }
  const best = d.NBest && d.NBest[0];
  if (!best) return json({ ok: false, reason: "upstream" });

  // Flatten to the few fields the panel draws.
  //
  // Driven off Phonemes, not Syllables. For Chinese, Azure's Syllables array is
  // not one entry per spoken syllable: a two-character word comes back as a
  // single entry whose Grapheme is both characters ("你好", one score), which
  // would tell a learner nothing about which half was weak. Phonemes is reliably
  // one entry per Mandarin syllable, each carrying its own score and the SAPI
  // tone digit, so the characters of the word are paired with it by position.
  // Where the counts disagree — erhua, digits, a word Azure split differently —
  // the phoneme still shows and the character is simply left off.
  const syllables = [];
  for (const w of best.Words || []) {
    const phones = w.Phonemes || [];
    const chars = [...String(w.Word || "")].filter((c) => /[\u4e00-\u9fff]/.test(c));
    const aligned = chars.length === phones.length;
    if (phones.length) {
      phones.forEach((p, i) => {
        syllables.push({
          zh: aligned ? chars[i] : "",
          phoneme: p.Phoneme || "",
          score: typeof p.AccuracyScore === "number" ? p.AccuracyScore : 0,
        });
      });
    } else {
      syllables.push({
        zh: w.Word || "",
        phoneme: "",
        score: typeof w.AccuracyScore === "number" ? w.AccuracyScore : 0,
      });
    }
  }

  return json({
    ok: true,
    accuracy: best.AccuracyScore ?? 0,
    fluency: best.FluencyScore ?? null,
    completeness: best.CompletenessScore ?? null,
    overall: best.PronScore ?? null,
    heard: d.DisplayText || "",
    syllables: syllables.slice(0, 24),
    left: Math.max(0, PER_DEVICE_DAY - (dayUsed + 1)),
  });
}

// ------------------------------------------------------------------ media

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/pron") return handlePron(request, env);

    const isAudio = AUDIO.test(url.pathname);
    const isPhoto = !isAudio && IMAGE_EXT.test(url.pathname);

    if (!isAudio && !isPhoto) {
      return fetch(request);
    }

    const key = "changhua-bilingual" + url.pathname;
    const object = await env.PHOTOS.get(key);

    if (object === null) {
      // Photos have a copy at origin; audio clips do not.
      if (isPhoto) return fetch(request);
      return new Response("Audio not found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    // Filenames are content hashes, so these can never go stale.
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    return new Response(object.body, { headers });
  },
};
