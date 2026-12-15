#!/usr/bin/env python3
"""Install as a root-owned SSH forced command; run as the deployment user."""

import argparse
import fcntl
import hashlib
import hmac
import os
from pathlib import Path
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile

RELEASE_ID = re.compile(r"[a-f0-9]{40}-[1-9][0-9]{0,19}-[1-9][0-9]{0,9}")
DIGEST = re.compile(r"[a-f0-9]{64}")
COMPONENT = re.compile(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*")
NON_PUBLIC = {
    "node_modules", "private-drafts", "tests", "test", "fixtures",
    "scripts", "docs", "src", "server", "cname",
}
MAX_ARCHIVE = 128 * 1024 * 1024
MAX_UNPACKED = 256 * 1024 * 1024
MAX_ENTRIES = 20_000

# Check Nginx's configured root, the selected artifact and true 404 behavior.
SMOKE_FILES = {
    "/": "index.html",
    "/robots.txt": "robots.txt",
    "/sitemap.xml": "sitemap.xml",
    "/rss.xml": "rss.xml",
    "/files/Ebrahim_Mousavi_Academic_CV.pdf": "files/Ebrahim_Mousavi_Academic_CV.pdf",
    "/files/Ebrahim_Mousavi_Industry_CV.pdf": "files/Ebrahim_Mousavi_Industry_CV.pdf",
    "/__ebimsv_release_missing__": "404.html",
}


def release_id(value):
    if not RELEASE_ID.fullmatch(value):
        raise ValueError("Invalid release ID")
    return value


def validate_archive_path(member):
    name = member.name.removeprefix("./")
    if name == "." and member.isdir():
        return None
    parts = name.split("/")
    if (
        not all(COMPONENT.fullmatch(part) for part in parts)
        or parts[0].lower() in NON_PUBLIC
        or name.lower().endswith((".map", ".log", ".tmp", ".ts", ".astro"))
    ):
        raise ValueError("Unexpected path in archive")
    return Path(*parts)


def receive(source, digest, stage):
    if not DIGEST.fullmatch(digest):
        raise ValueError("Invalid archive digest")
    total = 0
    checksum = hashlib.sha256()
    with tempfile.TemporaryFile(dir=stage.parent) as archive:
        while block := source.read(1024 * 1024):
            total += len(block)
            if total > MAX_ARCHIVE:
                raise ValueError("Compressed archive exceeds the limit")
            checksum.update(block)
            archive.write(block)
        if not hmac.compare_digest(checksum.hexdigest(), digest):
            raise ValueError("Archive checksum does not match")
        archive.seek(0)
        seen = set()
        size = 0
        with tarfile.open(fileobj=archive, mode="r|gz") as contents:
            for number, member in enumerate(contents, start=1):
                if number > MAX_ENTRIES:
                    raise ValueError("Too many files in archive")
                path = validate_archive_path(member)
                if path is None:
                    continue
                if path in seen or not (member.isdir() or member.isfile()):
                    raise ValueError("Archive must contain unique regular files and directories")
                seen.add(path)
                target = stage / path
                if member.isdir():
                    target.mkdir(parents=True, exist_ok=True)
                    continue
                size += member.size
                if member.size < 0 or size > MAX_UNPACKED:
                    raise ValueError("Uncompressed archive exceeds the limit")
                target.parent.mkdir(parents=True, exist_ok=True)
                with contents.extractfile(member) as data, target.open("xb") as output:
                    shutil.copyfileobj(data, output)
    if not all((stage / name).is_file() for name in SMOKE_FILES.values()):
        raise ValueError("Release is missing required static files")


def current(root):
    try:
        target = (root / "current").readlink()
    except FileNotFoundError:
        return "none"
    if target.parent != Path("releases"):
        raise ValueError("Current symlink leaves the releases directory")
    selected = release_id(target.name)
    installed(root, selected)
    return selected


def installed(root, selected):
    target = root / "releases" / release_id(selected)
    if target.is_symlink() or not target.is_dir():
        raise ValueError("Requested release does not exist")
    return target


def switch(root, selected):
    active = root / "current"
    if selected == "none":
        active.unlink()
        return
    installed(root, selected)
    with tempfile.TemporaryDirectory(prefix=".switch-", dir=root) as temp:
        pointer = Path(temp) / "current"
        pointer.symlink_to(Path("releases") / selected)
        os.replace(pointer, active)


def smoke(target, host, origin_ip, port, ca_cert):
    url = f"https://{host}" if port == 443 else f"https://{host}:{port}"
    options = [
        "/usr/bin/curl", "-q", "--noproxy", "*", "--silent", "--show-error",
        "--proto", "=https", "--max-time", "12", "--max-filesize", "8388608",
        "--resolve", f"{host}:{port}:{origin_ip}", "--write-out", "\n%{http_code}",
    ]
    if ca_cert:
        options += ["--cacert", ca_cert]
    for route, name in SMOKE_FILES.items():
        response = subprocess.run([*options, url + route], check=True, stdout=subprocess.PIPE)
        body, _, status = response.stdout.rpartition(b"\n")
        expected = b"404" if name == "404.html" else b"200"
        if status != expected or body != (target / name).read_bytes():
            raise ValueError(f"Origin smoke check failed for {route}")
    if f"<loc>https://{host}/</loc>" not in (target / "sitemap.xml").read_text():
        raise ValueError("Artifact does not target this canonical host")


def publish(root, selected, digest, check):
    previous = current(root)
    releases = root / "releases"
    target = releases / release_id(selected)
    if target.exists() or target.is_symlink():
        raise ValueError("Existing release IDs cannot be overwritten")
    with tempfile.TemporaryDirectory(prefix=".incoming-", dir=releases) as temp:
        stage = Path(temp)
        receive(sys.stdin.buffer, digest, stage)
        stage.chmod(0o755)
        stage.rename(target)
    try:
        switch(root, selected)
        check(target)
    except (OSError, ValueError, subprocess.SubprocessError):
        if current(root) == selected:
            switch(root, previous)
        raise ValueError("Origin verification failed; previous release restored") from None
    return previous


def interrupted(_signal, _frame):
    raise InterruptedError("Deployment interrupted")


def main():
    if os.geteuid() == 0:
        raise ValueError("Deployment must run as the dedicated unprivileged user")
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path("/var/www/ebimsv"))
    parser.add_argument("--host", default="ebimsv.com")
    parser.add_argument("--origin-ip", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=443)
    parser.add_argument("--ca-cert")
    args = parser.parse_args()
    requested = shlex.split(os.environ.get("SSH_ORIGINAL_COMMAND", ""))
    if len(requested) == 1 and requested[0] == "status":
        print(current(args.root))
        return
    if len(requested) != 3 or requested[0] not in ("publish", "rollback"):
        raise ValueError("Unsupported deployment command")
    if not args.root.is_dir() or not (args.root / "releases").is_dir():
        raise ValueError("Deployment directories must be provisioned first")
    os.umask(0o022)
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGHUP, interrupted)
    command, candidate, value = requested
    release_id(candidate)
    with (args.root / ".deploy.lock").open("a+b") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if command == "publish":
            previous = publish(
                args.root, candidate, value,
                lambda target: smoke(target, args.host, args.origin_ip, args.port, args.ca_cert),
            )
            print(previous)
        else:
            if current(args.root) != candidate:
                raise ValueError("Active release changed; rollback not applied")
            switch(args.root, value)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, tarfile.TarError, subprocess.SubprocessError) as error:
        print(f"Release rejected: {error}", file=sys.stderr)
        sys.exit(1)
