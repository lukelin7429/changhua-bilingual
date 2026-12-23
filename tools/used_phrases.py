#!/usr/bin/env python3
"""List the phrases already taught, so a new level does not repeat them.

    python3 tools/used_phrases.py                   # every Everyday level
    python3 tools/used_phrases.py --also-survival   # and the teachers' bank

Why this exists
---------------
Level 2 shipped a first draft with eight phrases that Level 1 already taught.
Nobody noticed by reading; it took a set intersection. A repeat is not a
disaster — it is a wasted slot out of 180, and the learner meets a word they
were told was new. Run this BEFORE writing a level, not after.
"""
import argparse, json, pathlib, sys

EVERYDAY = pathlib.Path("everyday/data")
SURVIVAL = pathlib.Path("fets/mandarin-challenge/data/survival.json")


def phrases(path):
    bank = json.loads(path.read_text(encoding="utf-8"))
    return [q["zh"] for q in bank["questions"] if q.get("zh")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--also-survival", action="store_true")
    ap.add_argument("--check", metavar="BANK.json",
                    help="report this bank's overlap with the others instead")
    a = ap.parse_args()

    banks = {p.stem: phrases(p) for p in sorted(EVERYDAY.glob("*.json"))}
    if a.also_survival and SURVIVAL.exists():
        banks["survival"] = phrases(SURVIVAL)

    if a.check:
        target = pathlib.Path(a.check)
        mine = phrases(target)
        others = {k: set(v) for k, v in banks.items() if k != target.stem}
        clashes = []
        for zh in mine:
            hit = [k for k, v in others.items() if zh in v]
            if hit:
                clashes.append((zh, ", ".join(hit)))
        seen, twice = set(), []
        for zh in mine:
            (twice if zh in seen else seen).add(zh) if zh in seen else seen.add(zh)
        dupes = sorted({zh for zh in mine if mine.count(zh) > 1})
        print(f"{target}: {len(mine)} phrases")
        if dupes:
            print(f"  repeated inside this bank: {', '.join(dupes)}")
        if clashes:
            print(f"  already taught elsewhere ({len(clashes)}):")
            for zh, where in clashes:
                print(f"    {zh}  — {where}")
        if not dupes and not clashes:
            print("  no overlap")
        return 1 if (dupes or clashes) else 0

    allp = sorted({z for v in banks.values() for z in v})
    for name, v in banks.items():
        print(f"# {name}: {len(v)}")
    print(f"# distinct in all: {len(allp)}\n")
    print(" ".join(allp))
    return 0


if __name__ == "__main__":
    sys.exit(main())
