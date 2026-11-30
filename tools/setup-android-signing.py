#!/usr/bin/env python3
"""One-time owner-side setup. No private material enters git or chat."""
import base64
import getpass
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO = "m6a6t6i-hue/Myhrome"
PIN = "MYHROME_ANDROID_CERT_SHA256"
KEY = "MYHROME_DEBUG_KEYSTORE"
PASS = "MYHROME_ANDROID_KEYSTORE_PASSWORD"
ALIAS = "androiddebugkey"

def run(args, *, data=None, env=None, capture=True):
    result = subprocess.run(args, input=data, env=env, stdout=subprocess.PIPE if capture else None,
                            stderr=subprocess.PIPE if capture else None, check=False)
    if result.returncode:
        # Never echo subprocess inputs or error dumps potentially containing credentials.
        raise RuntimeError(f"Command failed: {Path(args[0]).name} ({args[1]}), exit {result.returncode}")
    return result.stdout or b""

def keytool_path():
    for candidate in [shutil.which("keytool"),
                      str(Path(os.environ.get("JAVA_HOME", "")) / "bin" / ("keytool.exe" if os.name == "nt" else "keytool")),
                      str(Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Android/Android Studio/jbr/bin/keytool.exe")]:
        if candidate and Path(candidate).is_file():
            return candidate
    raise RuntimeError("Install Java JDK 17+ and make keytool available (JAVA_HOME or PATH).")

def main():
    gh = shutil.which("gh")
    if not gh:
        raise RuntimeError("Install GitHub CLI (winget install --id GitHub.cli -e), then open a new terminal.")
    kt = keytool_path()
    run([gh, "auth", "status"])
    repo = json.loads(run([gh, "repo", "view", REPO, "--json", "viewerPermission"]))
    if repo.get("viewerPermission") != "ADMIN":
        raise RuntimeError("GitHub repository admin access required to configure Actions secrets.")
    variables = json.loads(run([gh, "variable", "list", "--repo", REPO, "--json", "name,value"]))
    pinned = next((v["value"].replace(":", "").lower().strip() for v in variables if v["name"] == PIN), None)
    secrets = json.loads(run([gh, "secret", "list", "--repo", REPO, "--json", "name"]))
    existing = {v["name"] for v in secrets}
    directory = Path.home() / "Myhrome-signing"
    directory.mkdir(mode=0o700, exist_ok=True)
    file = directory / "myhrome-signing.p12"
    if file.is_symlink() or directory.is_symlink():
        raise RuntimeError("Refusing to use a symbolic link for signing material.")
    if not file.exists() and (pinned or KEY in existing or PASS in existing):
        raise RuntimeError("Signing settings already exist. Restore the original matching local keystore; will not replace it.")
    print("Repository:", REPO)
    print("Private keystore:", file)
    print("Never commit this file. Keep a separate encrypted backup.")
    if not file.exists():
        print("A new key cannot update older installations signed with a lost temporary key.")
        if input("Type NEW to confirm the one-time signing migration: ").strip() != "NEW":
            return
    password = getpass.getpass("Keystore password (at least 16 characters, no echo): ")
    if len(password) < 16 or any(c in password for c in "\r\n\0"):
        raise RuntimeError("Choose a password with at least 16 characters, without control line breaks.")
    if not file.exists() and getpass.getpass("Repeat password: ") != password:
        raise RuntimeError("Passwords differ.")
    env = dict(os.environ, **{PASS: password})
    if not file.exists():
        temp = directory / "myhrome-signing.new.p12"
        if temp.exists():
            raise RuntimeError("An unfinished keystore already exists. Inspect it before retrying.")
        try:
            run([kt, "-genkeypair", "-alias", ALIAS, "-keyalg", "RSA", "-keysize", "4096",
                 "-sigalg", "SHA256withRSA", "-validity", "10000", "-storetype", "PKCS12",
                 "-keystore", str(temp), "-storepass:env", PASS, "-keypass:env", PASS,
                 "-dname", "CN=Myhrome Android Signing, O=Myappz", "-noprompt"], env=env)
            if os.name != "nt":
                temp.chmod(0o600)
            temp.rename(file)
        except Exception:
            temp.unlink(missing_ok=True)
            raise
    cert = run([kt, "-exportcert", "-alias", ALIAS, "-keystore", str(file),
                "-storepass:env", PASS], env=env)
    fingerprint = hashlib.sha256(cert).hexdigest()
    if pinned and pinned != fingerprint:
        raise RuntimeError("Certificate mismatch: existing GitHub signer pin does not match local key.")
    # Set public fingerprint first. If either following secret upload fails, CI fails closed.
    if not pinned:
        run([gh, "variable", "set", PIN, "--repo", REPO, "--body", fingerprint])
    run([gh, "secret", "set", PASS, "--repo", REPO], data=password.encode("utf-8"))
    run([gh, "secret", "set", KEY, "--repo", REPO], data=base64.b64encode(file.read_bytes()))
    del env, password
    print("Configured persistent certificate:", fingerprint)
    print("Back up the keystore and remember its password. Do not lose either.")
    if input("Start APK + EXE build now? [Y/n] ").strip().lower() not in ("n", "no"):
        run([gh, "workflow", "run", "build.yml", "--repo", REPO, "--ref", "main"])
        print("Build requested. Check https://github.com/" + REPO + "/actions")

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyboardInterrupt) as error:
        print("Setup stopped:", error, file=sys.stderr)
        sys.exit(1)
