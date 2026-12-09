#!/usr/bin/env python3
"""Static sanity checks for the MonoHen host.

Verifies that the offline manifest points at real files, that every DOM id
app.js looks for exists in index.html, and that the payload paths referenced
by the generated pointer and the HEN picker are present.

Usage: python3 tools/check.py
"""

import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors = []


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as handle:
        return handle.read()


def report(label, ok, detail=""):
    if ok:
        print("ok   %s" % label)
    else:
        print("FAIL %s%s" % (label, (": " + detail) if detail else ""))
        errors.append(label)


def check_manifest():
    lines = read("manifest.appcache").splitlines()
    try:
        start = lines.index("CACHE:") + 1
    except ValueError:
        report("manifest has a CACHE: section", False)
        return

    paths = []
    for line in lines[start:]:
        if not line.startswith("./"):
            break
        paths.append(line[2:])

    missing = [path for path in paths if not os.path.isfile(os.path.join(ROOT, path))]
    report("manifest paths exist (%d files)" % len(paths), bool(paths) and not missing,
           ", ".join(missing))
    report("manifest includes index.html", "index.html" in paths)


def check_dom_ids():
    html = read("index.html")
    js = read("app.js")

    ids = re.findall(r'id="([^"]+)"', html)
    dupes = sorted({item for item in ids if ids.count(item) > 1})
    report("html ids are unique", not dupes, ", ".join(dupes))

    refs = set(re.findall(r"getElementById\('([^']+)'\)", js))
    missing = sorted(refs - set(ids))
    report("app.js element ids exist (%d refs)" % len(refs), not missing, ", ".join(missing))


def check_payloads():
    pointer = read("payloads/current.js")
    match = re.search(r'window\.LATEST_GOLDHEN\s*=\s*"([^"]+)"', pointer)
    report("payload pointer is generated correctly", bool(match))
    if not match:
        return

    picker = re.findall(
        r"file:\s*(?:window\.LATEST_GOLDHEN\s*\|\|\s*)?'([^']+)'", read("app.js")
    )
    paths = ["payloads/" + match.group(1)] + ["payloads/" + item for item in picker]
    report("HEN picker defines payload paths", bool(picker))

    missing = [path for path in paths if not os.path.isfile(os.path.join(ROOT, path))]
    empty = [path for path in paths
             if os.path.isfile(os.path.join(ROOT, path))
             and os.path.getsize(os.path.join(ROOT, path)) == 0]
    report("payload files exist and are non-empty (%d paths)" % len(paths),
           not missing and not empty, ", ".join(missing + empty))


def main():
    check_manifest()
    check_dom_ids()
    check_payloads()
    if errors:
        print("\n%d check(s) failed." % len(errors))
        return 1
    print("\nAll checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
