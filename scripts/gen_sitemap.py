#!/usr/bin/env python3
"""Generate sitemap.xml for changhua-bilingual.org.

Walks every published index.html and maps it to its clean URL
(dir/index.html -> dir/). Excludes build/tooling/data dirs that are
not public pages. lastmod comes from file mtime. Idempotent.

A page that declares noindex is left out. Some pages are deliberately
unlisted and handed out by URL or QR code — a proofing tool, a draft school
site, a former principal's page kept for its links, the spouses' app at
/everyday/. Listing one in the sitemap hands the URL to every crawler that
asks for it, which is the thing noindex was added to prevent, so the page's
own declaration is what decides. Twenty-two of them were in here before this
check existed.
"""
import os
import re
import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://changhua-bilingual.org"

# Directories that are not public, indexable pages.
EXCLUDE_DIRS = {
    ".git", "scripts", "__pycache__", "apps-script", ".claude",
    "data", "node_modules",
}

def is_noindex(path: str) -> bool:
    """True when the page asks not to be indexed.

    Only the head is read: a robots meta after it has no effect anyway, and
    the word "noindex" can legitimately appear in body copy.
    """
    with open(path, encoding="utf-8", errors="replace") as fh:
        head = fh.read(8000)
    head = head.split("</head>", 1)[0]
    for tag in re.findall(r"<meta[^>]*>", head, re.I):
        if re.search(r"\bname\s*=\s*[\"']robots[\"']", tag, re.I) and \
           re.search(r"\bcontent\s*=\s*[\"'][^\"']*\bnoindex\b", tag, re.I):
            return True
    return False


def url_for(rel_path: str) -> str:
    # rel_path is like "schools/foo/index.html" or "index.html"
    d = os.path.dirname(rel_path)
    if d == "":
        return BASE + "/"
    return f"{BASE}/{d}/"


def main() -> None:
    urls, skipped = [], []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        # prune excluded dirs in-place
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS]
        if "index.html" in filenames:
            full = os.path.join(dirpath, "index.html")
            if is_noindex(full):
                skipped.append(os.path.relpath(full, ROOT))
                continue
            rel = os.path.relpath(full, ROOT)
            mtime = datetime.date.fromtimestamp(os.path.getmtime(full))
            urls.append((url_for(rel), mtime.isoformat()))

    urls.sort(key=lambda u: u[0])

    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, lastmod in urls:
        # homepage gets top priority; deeper pages slightly lower
        depth = loc[len(BASE):].strip("/").count("/")
        priority = "1.0" if loc == BASE + "/" else f"{max(0.4, 0.8 - depth * 0.1):.1f}"
        lines.append("  <url>")
        lines.append(f"    <loc>{loc}</loc>")
        lines.append(f"    <lastmod>{lastmod}</lastmod>")
        lines.append(f"    <priority>{priority}</priority>")
        lines.append("  </url>")
    lines.append("</urlset>")

    out = os.path.join(ROOT, "sitemap.xml")
    with open(out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"Wrote {out} with {len(urls)} URLs")
    if skipped:
        # Named, not just counted: a page falling out of the sitemap because
        # someone added a robots meta should be visible, not silent.
        print(f"Left out {len(skipped)} page(s) declaring noindex:")
        for rel in sorted(skipped):
            print(f"  {rel}")


if __name__ == "__main__":
    main()
