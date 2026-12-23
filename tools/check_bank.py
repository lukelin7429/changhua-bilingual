#!/usr/bin/env python3
"""Check a question bank against the rules we keep re-learning the hard way.

    python3 tools/check_bank.py everyday/data/*.json
    python3 tools/check_bank.py --all          # every bank in the repo

Each rule here exists because a bank shipped without it and had to be fixed:

  pinyin      Every Chinese option carries its pinyin — 謝謝 (xièxie), never a
              bare 謝謝. Checked only where the bank asks for it with
              "requirePinyin": true, because it is a rule about the audience,
              not about Chinese: the banks written for teachers who already
              read characters gloss their options in English instead. Any bank
              aimed at non-readers must set the flag. --pinyin forces it on.

  spread      The correct answer is spread evenly over A/B/C/D. A bank once
              shipped with almost every answer at B.

  length      The correct answer is not reliably the longest option. One bank
              drifted to 74% (chance is 25%), so "pick the long one" scored
              better than knowing any Chinese.

  leak        The phrase printed above the options does not give the answer
              away — either by being the correct option outright, or by
              containing it. This mirrors phraseGivesAnswer() in
              assets/js/learn-engine.js and assets/js/fet-bank-quiz.js; all
              three must agree or the apps hide different questions.

Exit status is non-zero if any bank fails, so this can gate a build.
"""
import argparse, json, pathlib, re, sys
from collections import Counter

HANZI = re.compile(r"[\u4e00-\u9fff]+")
# A romanised syllable in brackets: (xièxie), (nǐ hǎo), (zǎo'ān), (yī).
PINYIN = re.compile(r"[\(（][^)）]*[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹ][^)）]*[\)）]")

SPREAD_TOLERANCE = 0.08   # each slot within 8 percentage points of 25%
MAX_LONGEST = 0.30        # at most 30% of answers may be the longest option


def hanzi(s):
    return "".join(HANZI.findall(s or ""))


def phrase_gives_answer(q):
    """Port of phraseGivesAnswer() in the two JS engines. Keep all three in step.

    Two directions, and the bug has been shipped by missing each of them:
      * the printed phrase IS the correct option (or sits inside it), and
      * the correct option sits inside the printed phrase.
    Either way it only leaks when no other option matches as well.
    """
    zh, opts, ok = q.get("zh"), q.get("opts"), q.get("ok")
    if not zh or not opts or ok is None:
        return False
    correct = opts[ok] or ""
    if zh in correct:
        return not any(zh in o for i, o in enumerate(opts) if i != ok)
    ck = hanzi(correct)
    if len(ck) >= 2 and ck in zh:
        return not any(
            len(hanzi(o)) >= 2 and hanzi(o) in zh
            for i, o in enumerate(opts) if i != ok
        )
    return False


def normalise(qs):
    """Some banks name the fields stem/options/answer, as learn-engine.js knows
    via its per-bank `fields` mapping. Read either spelling."""
    out = []
    for q in qs:
        q = dict(q)
        q.setdefault("q", q.get("stem"))
        q.setdefault("opts", q.get("options"))
        if "ok" not in q:
            q["ok"] = q.get("answer")
        out.append(q)
    return out


def check(path, force_pinyin=False):
    bank = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    qs = normalise(bank.get("questions") or [])
    fails, warns = [], []
    n = len(qs)
    if not n:
        return [f"{path}: no questions"], []

    # --- pinyin on every Chinese option --------------------------------
    if bank.get("requirePinyin") or force_pinyin:
      for q in qs:
        for i, o in enumerate(q["opts"]):
            if HANZI.search(o) and not PINYIN.search(o):
                fails.append(
                    f"{path} {q['id']} option {chr(65+i)}: Chinese without pinyin — {o!r}"
                )

    # --- answers spread over A/B/C/D -----------------------------------
    spread = Counter(q["ok"] for q in qs)
    for slot in range(4):
        share = spread[slot] / n
        if abs(share - 0.25) > SPREAD_TOLERANCE:
            fails.append(
                f"{path}: answer {chr(65+slot)} is {share:.0%} of {n} "
                f"({spread[slot]}), expected about 25%"
            )

    # --- the longest option is not a tell ------------------------------
    longest = 0
    for q in qs:
        lens = [len(o) for o in q["opts"]]
        if lens[q["ok"]] == max(lens) and lens.count(max(lens)) == 1:
            longest += 1
    if longest / n > MAX_LONGEST:
        fails.append(
            f"{path}: correct answer is the longest option {longest/n:.0%} "
            f"of the time ({longest}/{n}); chance is 25%, ceiling is {MAX_LONGEST:.0%}"
        )

    # --- the printed phrase does not hand over the answer --------------
    leaks = [q["id"] for q in qs if phrase_gives_answer(q)]
    if leaks:
        warns.append(
            f"{path}: {len(leaks)} question(s) where the phrase gives the answer, "
            f"so the apps will hide it: {', '.join(leaks[:8])}"
            + ("…" if len(leaks) > 8 else "")
        )

    # --- ids and shape --------------------------------------------------
    ids = Counter(q["id"] for q in qs)
    dupes = [i for i, c in ids.items() if c > 1]
    if dupes:
        fails.append(f"{path}: duplicate ids — {', '.join(sorted(dupes)[:8])}")
    for q in qs:
        if len(q["opts"]) != 4:
            fails.append(f"{path} {q['id']}: {len(q['opts'])} options, expected 4")
        if not (0 <= q["ok"] < len(q["opts"])):
            fails.append(f"{path} {q['id']}: ok={q['ok']} is out of range")
        for field in ("q", "why"):
            if not q.get(field):
                fails.append(f"{path} {q['id']}: empty {field}")
        # zh is optional — situational-judgment items carry no single phrase,
        # and learn-engine.js drops them to the stem exercise. But a phrase
        # without its pinyin is unreadable to half the learners.
        if q.get("zh") and not q.get("py"):
            fails.append(f"{path} {q['id']}: zh {q['zh']!r} with no pinyin")

    if not fails:
        print(
            f"  ok  {path}: {n} questions · spread "
            + "/".join(str(spread[s]) for s in range(4))
            + f" · longest {longest/n:.0%} · hidden {len(leaks)}"
            + (" · pinyin enforced" if (bank.get("requirePinyin") or force_pinyin) else "")
        )
    return fails, warns


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("banks", nargs="*")
    ap.add_argument("--all", action="store_true", help="every bank in the repo")
    ap.add_argument("--pinyin", action="store_true",
                    help="require pinyin on Chinese options even where the bank does not ask")
    a = ap.parse_args()

    paths = list(a.banks)
    if a.all or not paths:
        paths = sorted(
            str(p) for p in pathlib.Path(".").glob("*/data/*.json")
        ) + sorted(
            str(p) for p in pathlib.Path("fets/mandarin-challenge/data").glob("*.json")
        )

    all_fails, all_warns = [], []
    for p in paths:
        try:
            bank = json.loads(pathlib.Path(p).read_text(encoding="utf-8"))
        except Exception as e:
            print(f"  --  {p}: not readable ({e})")
            continue
        if "questions" not in bank:
            continue                      # a vocabulary list, not a quiz bank
        f, w = check(p, a.pinyin)
        all_fails += f
        all_warns += w

    for w in all_warns:
        print(f"  note {w}")
    for f in all_fails:
        print(f"  FAIL {f}")
    if all_fails:
        print(f"\n{len(all_fails)} problem(s).")
        return 1
    print("\nAll banks pass.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
