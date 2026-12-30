#!/usr/bin/env python3
"""Static sanity checks for the MonoHen host.

Verifies that the offline manifest points at real files, that every DOM id
app.js looks for exists in index.html, that every GoldHEN payload listed by
the generated pointer is present, and that the exploit chains are vendored.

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
    latest = re.search(r'window\.LATEST_GOLDHEN\s*=\s*"([^"]+)"', pointer)
    versions = re.search(r"window\.GOLDHEN_VERSIONS\s*=\s*\[(.*?)\];", pointer, re.S)
    listed = re.findall(r'"([^"]+)"', versions.group(1)) if versions else []
    report("payload pointer is generated correctly", bool(latest) and bool(listed))
    if not latest or not listed:
        return

    report("latest GoldHEN is listed in GOLDHEN_VERSIONS", latest.group(1) in listed)

    js = read("app.js")
    report("app.js uses the generated payload pointer", "window.GOLDHEN_VERSIONS" in js)

    paths = ["payloads/" + name for name in listed]
    missing = [path for path in paths if not os.path.isfile(os.path.join(ROOT, path))]
    empty = [path for path in paths
             if os.path.isfile(os.path.join(ROOT, path))
             and os.path.getsize(os.path.join(ROOT, path)) == 0]
    report("payload files exist and are non-empty (%d paths)" % len(paths),
           not missing and not empty, ", ".join(missing + empty))

    manifest = read("manifest.appcache")
    uncached = [path for path in paths if "./" + path not in manifest.splitlines()]
    report("manifest caches every GoldHEN payload", not uncached, ", ".join(uncached))


def check_chains():
    for rel in ("src/wobkot/ps4/impl.js", "src/wobkot/ps4/afterglow.js",
                "src/wobkot/lapse.js"):
        report("exploit file exists: " + rel, os.path.isfile(os.path.join(ROOT, rel)))

    impl = read("src/wobkot/ps4/impl.js")
    report("impl.js defaults to afterglow", "window.MONOHEN_CHAIN || 'afterglow'" in impl)
    report("impl.js can load both chains",
           "src/wobkot/ps4/afterglow.js" in impl and "src/wobkot/lapse.js" in impl)
    report("impl.js loads the selected payload from the host",
           "sessionStorage.getItem(\"payload_path\")" in impl)


def main():
    check_manifest()
    check_dom_ids()
    check_payloads()
    check_chains()
    if errors:
        print("\n%d check(s) failed." % len(errors))
        return 1
    print("\nAll checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
