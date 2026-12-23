#!/usr/bin/env python3
"""Check the pinyin we wrote by hand against Azure's reading of the characters.

    python3 tools/check_pinyin.py everyday/data/essentials.json

WHAT THIS DOES NOT DO
---------------------
It does not tell you whether a clip is pronounced correctly. That was the
original hope and it does not work: this sends each clip to Azure's
pronunciation assessment with its own phrase as the reference text, and Azure
mostly returns the phoneme ITS OWN LEXICON expects for those characters, not
the one it heard. Synthesising 沒控 instead of 沒空 and scoring it against 沒空
returns "kong 1" either way — the fix and the fault are indistinguishable.
(不 is an exception: it has two lexicon entries and Azure does choose between
them, which is how 不客氣 showed up as bu 4 before the Meijia fix.)

So the polyphone proofreading still has to be done by ear, on
/fets/mandarin-challenge/audio-check/. Nothing here replaces it.

WHAT IT IS GOOD FOR
-------------------
The `py` field is not decoration — it is printed under every phrase and it is
what a learner who cannot read characters actually reads. A typo there teaches
the wrong word. This compares our hand-written pinyin, syllable by syllable,
against Azure's reading of the same characters, and reports the disagreements.

Most disagreements are Taiwan vs Mainland readings where OUR pinyin is the
right one for this audience — 星期 is xīngqí here and xīngqī to Azure, 什麼 is
shénme here and shí mo to Azure. Those live in TAIWAN_READINGS below and are
not reported. What is left is worth a look: either a real typo in our pinyin,
or a Taiwan reading nobody has written down yet, in which case add it.

Reads AZURE_SPEECH_KEY / AZURE_SPEECH_REGION from ~/.config/changhua/azure-tts.env.
Calls Azure directly, not through the Worker: this is a local build step, and
the Worker's per-device cap protects the browser-facing endpoint, not this.
"""
import argparse, base64, hashlib, json, os, pathlib, re, subprocess, sys, time, urllib.request, urllib.error

ENV = pathlib.Path.home() / ".config/changhua/azure-tts.env"
AUDIO_DIR = pathlib.Path("learn/audio")
MANIFEST = pathlib.Path("learn/audio-manifest.json")

# Readings where Taiwan and Azure's zh-CN lexicon differ and OURS is the one
# this audience needs. Keyed by character: (our syllable+tone, Azure's).
# Add to this rather than "fixing" the bank when a known divergence shows up.
TAIWAN_READINGS = {
    "期": [("qi2", "qi1")],      # 星期 xīngqí, not xīngqī
    "什": [("shen2", "shi2")],   # 什麼 shénme, not shímo
    "麼": [("me5", "mo2")],
    "和": [("han4", "he2")],     # 和 as "and" is hàn in Taiwan
    "垃": [("le4", "la1")],      # 垃圾 lèsè, not lājī
    "圾": [("se4", "ji1")],
    "崖": [("ya2", "ai2")],
    "液": [("ye4", "yi4")],
    "企": [("qi4", "qi3")],
    "危": [("wei2", "wei1")],
    "息": [("xi2", "xi1")],      # 休息 xiūxí
    "擊": [("ji2", "ji1")],
    "蝸": [("gua1", "wo1")],
    "曝": [("pu4", "bao4")],
    "角": [("jiao3", "jue2")],
}

# Azure scores unstressed particles badly wherever they appear — 嗎, 個, 的, 了
# and a doubled verb's second half are all routinely under 50 in clips that are
# perfectly clear. A low score on one says nothing.
NEUTRAL_NOISE = set("嗎吧呢了的個麼地得啊喔唷")

SYLLABLE_FLOOR = 45     # a weak-but-not-neutral syllable: a secondary hint only
OVERALL_FLOOR = 70      # usually means the clip is clipped or truncated

TONE_MARKS = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("ü", 1), "ǘ": ("ü", 2), "ǚ": ("ü", 3), "ǜ": ("ü", 4),
    "ń": ("n", 2), "ň": ("n", 3), "ǹ": ("n", 4),
}


def load_env():
    if not ENV.exists():
        sys.exit(f"missing {ENV}")
    out = {}
    for line in ENV.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


# Splitting a run-together romanisation needs a syllable table: a rule like
# "a vowel cluster starts a syllable" turns xīngqíyī into xi/ngqi/yi. This is
# the standard initial x final grid, over-generated on purpose — a few
# combinations below never occur in Mandarin, which costs nothing when the
# input is already correct pinyin and we only want the boundaries.
_INITIALS = ["", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h",
             "j", "q", "x", "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"]
_FINALS = ["a", "o", "e", "ê", "i", "u", "ü", "er",
           "ai", "ei", "ao", "ou", "an", "en", "ang", "eng", "ong",
           "ia", "ie", "iao", "iu", "iou", "ian", "in", "iang", "ing", "iong",
           "ua", "uo", "uai", "ui", "uei", "uan", "un", "uen", "uang", "ueng",
           "üe", "üan", "ün",
           # After j/q/x/y the dots are dropped in writing: jué, xuě, yuàn, jūn.
           "ue", "uen", "van", "ve",
           "n", "ng", "m"]
_SYLLABLES = sorted(
    {i + f for i in _INITIALS for f in _FINALS} | {"r", "n", "ng", "hm", "hng"},
    key=len, reverse=True,
)


def split_pinyin(py):
    """'xīngqíyī' -> [('xing',1), ('qi',2), ('yi',1)]. Neutral tone is 5.

    Tone marks are stripped to plain letters first, with the tone remembered
    for whichever syllable the marked vowel fell in; the letters are then cut
    on the longest syllable that fits at each position.
    """
    out = []
    for word in re.split(r"[\s\u2019'\-]+", (py or "").strip()):
        if not word:
            continue
        plain, tones = "", []
        for ch in word.lower():
            if ch in TONE_MARKS:
                base, tone = TONE_MARKS[ch]
                plain += base
                tones.append((len(plain) - 1, tone))
            else:
                plain += ch
        plain = plain.replace("u:", "ü").replace("v", "ü")

        i = 0
        while i < len(plain):
            for cand in _SYLLABLES:
                if cand and plain.startswith(cand, i):
                    # Do not take a final n/ng that the next syllable needs as
                    # its initial: xian + gqi is wrong, xi + ang… likewise.
                    nxt = i + len(cand)
                    if (cand[-1:] in ("n", "g") and nxt < len(plain)
                            and plain[nxt] in "aeiouü"
                            and any(c and plain.startswith(c, nxt - 1)
                                    for c in _SYLLABLES if len(c) > 1)):
                        shorter = cand[:-1]
                        if shorter in _SYLLABLES:
                            cand = shorter
                            nxt = i + len(cand)
                    tone = next((t for pos, t in tones if i <= pos < nxt), 5)
                    out.append((cand, tone))
                    i = nxt
                    break
            else:
                i += 1          # unromanised character — skip it
    return out


def to_wav(mp3, wav):
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
         "-ac", "1", "-ar", "16000", "-acodec", "pcm_s16le", str(wav)],
        check=True,
    )


def assess(wav, ref, key, region):
    cfg = {
        "ReferenceText": ref,
        "GradingSystem": "HundredMark",
        "Granularity": "Phoneme",
        "Dimension": "Comprehensive",
        "EnableMiscue": False,
    }
    header = base64.b64encode(json.dumps(cfg).encode("utf-8")).decode("ascii")
    url = (f"https://{region}.stt.speech.microsoft.com/speech/recognition/"
           f"conversation/cognitiveservices/v1?language=zh-CN&format=detailed")
    req = urllib.request.Request(
        url, data=wav.read_bytes(), method="POST",
        headers={
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
            "Pronunciation-Assessment": header,
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read())


def syllables_of(best):
    """One entry per Mandarin syllable, paired with its character where the
    counts line up. Same reasoning as worker/worker.js: Azure's Syllables array
    collapses multi-character words, Phonemes does not."""
    out = []
    for w in best.get("Words") or []:
        phones = w.get("Phonemes") or []
        chars = [c for c in str(w.get("Word") or "") if "\u4e00" <= c <= "\u9fff"]
        aligned = len(chars) == len(phones)
        for i, p in enumerate(phones):
            m = re.match(r"^([a-zü:]+)\s*([1-5])?$", str(p.get("Phoneme") or ""))
            out.append({
                "zh": chars[i] if aligned else "",
                "syl": (m.group(1).replace("u:", "ü").replace("v", "ü") if m else ""),
                "tone": int(m.group(2)) if (m and m.group(2)) else 5,
                "score": p.get("AccuracyScore") or 0,
            })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("banks", nargs="+")
    ap.add_argument("--new-only", action="store_true",
                    help="skip phrases already present in a previous report")
    ap.add_argument("--report", default="/dev/stdout")
    a = ap.parse_args()

    env = load_env()
    key, region = env.get("AZURE_SPEECH_KEY"), env.get("AZURE_SPEECH_REGION", "eastasia")
    if not key:
        sys.exit("AZURE_SPEECH_KEY not set")

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    tmp = pathlib.Path(os.environ.get("TMPDIR", "/tmp")) / "chb-tone-check.wav"

    seen, rows = set(), []
    for bank_path in a.banks:
        bank = json.loads(pathlib.Path(bank_path).read_text(encoding="utf-8"))
        for q in bank.get("questions") or []:
            zh, py = q.get("zh"), q.get("py")
            if not zh or zh in seen:
                continue
            seen.add(zh)
            h = manifest.get(zh) or hashlib.sha1(zh.encode()).hexdigest()[:12]
            mp3 = AUDIO_DIR / f"{h}.mp3"
            if not mp3.exists():
                rows.append({"zh": zh, "py": py, "flag": "no local mp3", "detail": ""})
                continue
            try:
                to_wav(mp3, tmp)
                d = assess(tmp, zh, key, region)
            except urllib.error.HTTPError as e:
                # F0 allows one request at a time and answers a collision with
                # 401 or 429 rather than queueing. One unhurried retry clears it.
                if e.code in (401, 429):
                    time.sleep(3)
                    try:
                        d = assess(tmp, zh, key, region)
                    except Exception:
                        rows.append({"zh": zh, "py": py,
                                     "flag": f"azure {e.code}", "detail": ""})
                        continue
                else:
                    rows.append({"zh": zh, "py": py,
                                 "flag": f"azure {e.code}", "detail": ""})
                    continue
            except Exception as e:
                rows.append({"zh": zh, "py": py, "flag": "error", "detail": str(e)[:60]})
                continue

            best = (d.get("NBest") or [{}])[0]
            overall = best.get("AccuracyScore") or 0
            syls = syllables_of(best)
            mine = split_pinyin(py)

            problems = []
            if len(mine) == len(syls):
                for got, (msyl, mtone) in zip(syls, mine):
                    if not got["syl"]:
                        continue
                    ours, theirs = f"{msyl}{mtone}", f"{got['syl']}{got['tone']}"
                    if ours == theirs:
                        continue
                    # A neutral tone on either side is a notation choice, not a
                    # disagreement about the word.
                    if mtone == 5 or got["tone"] == 5:
                        continue
                    if (ours, theirs) in TAIWAN_READINGS.get(got["zh"], []):
                        continue
                    problems.append(f"{got['zh'] or '?'} ours {ours} / Azure {theirs}")
            elif syls:
                problems.append(
                    f"{len(mine)} syllables written, {len(syls)} characters read")

            # Secondary, and much weaker: a syllable the clip plainly did not
            # land on. Neutral particles are excluded — Azure scores them badly
            # everywhere, so they say nothing.
            weak = [g for g in syls
                    if g["score"] < SYLLABLE_FLOOR
                    and g["tone"] != 5
                    and g["zh"] not in NEUTRAL_NOISE
                    and g["zh"] not in TAIWAN_READINGS]
            for g in weak:
                problems.append(f"{g['zh'] or g['syl']} scored {g['score']:.0f}")
            excused = any(g["zh"] in NEUTRAL_NOISE or g["zh"] in TAIWAN_READINGS
                          for g in syls)
            if overall < OVERALL_FLOOR and not excused:
                problems.append(f"clip scored {overall:.0f} overall")

            if problems:
                rows.append({"zh": zh, "py": py, "flag": "check",
                             "detail": "; ".join(problems[:4]),
                             "heard": d.get("DisplayText", "")})

    out = []
    out.append(f"{len(seen)} phrases checked · {len(rows)} to look at\n")
    for r in sorted(rows, key=lambda x: x["flag"]):
        out.append(f"  {r['zh']}  [{r['py']}]  — {r['flag']}"
                   + (f": {r['detail']}" if r["detail"] else ""))
    text = "\n".join(out) + "\n"
    pathlib.Path(a.report).write_text(text, encoding="utf-8")
    if a.report != "/dev/stdout":
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
