#!/usr/bin/env python3
"""Check stable upstream engines; pin each engine and bump only the platform whose engine changed."""
import argparse
import json
import os
import re
import subprocess
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NPM = "https://registry.npmjs.org/electron/latest"
MOZILLA = "https://maven.mozilla.org/maven2/org/mozilla/geckoview/geckoview/maven-metadata.xml"
ELECTRON = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+")
GECKO = re.compile(r"[0-9]+\.[0-9]+\.[0-9]{14}")
GECKO_PIN = re.compile(r"(org\.mozilla\.geckoview:geckoview:)([0-9.]+)")
APP_PIN = re.compile(r"(versionName\s+['\"])([0-9]+\.[0-9]+\.[0-9]+)(['\"])")
CODE_PIN = re.compile(r"(versionCode\s+)([0-9]+)")

def version(value, pattern):
    if not isinstance(value, str) or not pattern.fullmatch(value):
        raise ValueError(f"Not a stable pinned version: {value!r}")
    return tuple(map(int, value.split(".")))

def newer(current, candidate, pattern):
    return candidate if version(candidate, pattern) > version(current, pattern) else current

def latest_gecko(xml):
    root = ET.fromstring(xml)
    candidates = [v.text for v in root.findall("./versioning/versions/version")
                  if v.text and GECKO.fullmatch(v.text)]
    if not candidates:
        raise ValueError("No stable GeckoView releases in Mozilla metadata")
    return max(candidates, key=lambda x: version(x, GECKO))

def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Myhrome-engine-updater/1", "Accept": "*/*"})
    with urllib.request.urlopen(request, timeout=45) as response:
        data = response.read(4 * 1024 * 1024 + 1)
    if len(data) > 4 * 1024 * 1024:
        raise ValueError("Unexpectedly large upstream metadata")
    return data

def single(pattern, text):
    matches = list(pattern.finditer(text))
    if len(matches) != 1:
        raise ValueError(f"Expected one pin for {pattern.pattern}")
    return matches[0]

def pins():
    package = json.loads((ROOT / "desktop/package.json").read_text())
    lock = json.loads((ROOT / "desktop/package-lock.json").read_text())
    gradle = (ROOT / "android/app/build.gradle").read_text()
    electron = package["devDependencies"]["electron"]
    gecko = single(GECKO_PIN, gradle).group(2)
    desktop = package["version"]
    android = single(APP_PIN, gradle).group(2)
    code = int(single(CODE_PIN, gradle).group(2))
    version(electron, ELECTRON)
    version(gecko, GECKO)
    version(desktop, ELECTRON)
    version(android, ELECTRON)
    if (lock["packages"][""]["devDependencies"]["electron"] != electron or
        lock["packages"]["node_modules/electron"]["version"] != electron or
        lock["version"] != desktop or lock["packages"][""]["version"] != desktop):
        raise ValueError("Desktop package and lock versions disagree")
    return electron, gecko, desktop, android, code, gradle

def next_version(*current):
    """One shared version line: an engine-only release takes the next number after the
    highest platform version, so the platform without a new engine keeps its number."""
    major, minor, patch = max(version(v, ELECTRON) for v in current)
    return f"{major}.{minor}.{patch+1}"

def platforms(electron_changed, gecko_changed):
    if electron_changed and gecko_changed:
        return "both"
    if electron_changed:
        return "windows"
    if gecko_changed:
        return "android"
    return ""

def output(name, value):
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a") as f:
            f.write(f"{name}={value}\n")

def apply():
    current_e, current_g, desktop, android, code, gradle = pins()
    npm = json.loads(fetch(NPM))
    if npm.get("name") != "electron":
        raise ValueError("Unexpected npm package")
    target_e = newer(current_e, npm["version"], ELECTRON)
    target_g = newer(current_g, latest_gecko(fetch(MOZILLA)), GECKO)
    print(f"Electron {current_e} -> {target_e}; GeckoView {current_g} -> {target_g}", flush=True)
    which = platforms(target_e != current_e, target_g != current_g)
    output("platforms", which)
    if not which:
        print("No stable engine upgrade available.")
        return
    next_app = next_version(desktop, android)
    want_desktop, want_android, want_code = desktop, android, code
    if target_e != current_e:
        subprocess.run(["npm", "install", "--package-lock-only", "--ignore-scripts", "--save-dev",
                        "--save-exact", "--no-audit", "--no-fund", f"electron@{target_e}"],
                       cwd=ROOT / "desktop", check=True, timeout=300)
        # npm version also updates the root entry in package-lock.json.
        subprocess.run(["npm", "version", next_app, "--no-git-tag-version", "--ignore-scripts"],
                       cwd=ROOT / "desktop", check=True, timeout=60)
        want_desktop = next_app
        print(f"Myhrome Windows {desktop} -> {next_app}")
    if target_g != current_g:
        gradle = GECKO_PIN.sub(lambda m: m.group(1) + target_g, gradle)
        gradle = APP_PIN.sub(lambda m: m.group(1) + next_app + m.group(3), gradle)
        gradle = CODE_PIN.sub(lambda m: m.group(1) + str(code+1), gradle)
        (ROOT / "android/app/build.gradle").write_text(gradle)
        want_android, want_code = next_app, code+1
        print(f"Myhrome Android {android} -> {next_app}")
    if pins()[:5] != (target_e, target_g, want_desktop, want_android, want_code):
        raise ValueError("Updated pins failed validation")

def self_test():
    assert newer("45.5.0", "45.10.0", ELECTRON) == "45.10.0"
    assert newer("46.0.0", "45.10.0", ELECTRON) == "46.0.0"
    for bad in ["46.0.0-beta.1", "46.0.0-nightly.20261201", "^45.5.0", "latest"]:
        try:
            version(bad, ELECTRON)
        except ValueError:
            continue
        raise AssertionError(bad)
    xml = b"<metadata><versioning><versions><version>161.0.20261118180411</version><version>160.0.20261116130455</version><version>162.0.20261201000000-beta</version><version>161.0.20261201120000</version></versions></versioning></metadata>"
    assert latest_gecko(xml) == "161.0.20261201120000"
    assert newer("161.0.20261201120000", "161.0.20261118180411", GECKO) == "161.0.20261201120000"
    try:
        latest_gecko(b"<metadata/>")
    except ValueError:
        pass
    else:
        raise AssertionError("empty metadata accepted")
    assert next_version("0.9.84", "0.9.84") == "0.9.85"
    assert next_version("0.9.86", "0.9.84") == "0.9.87"
    assert next_version("0.9.84", "0.10.0") == "0.10.1"
    assert platforms(True, False) == "windows"
    assert platforms(False, True) == "android"
    assert platforms(True, True) == "both"
    assert platforms(False, False) == ""
    print("Engine updater policy tests passed")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--report", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    elif args.report:
        e, g, desktop, android, code, _ = pins()
        print(f"Myhrome Windows {desktop} | Electron {e} | Android {android} ({code}) | GeckoView {g}")
    else:
        apply()
