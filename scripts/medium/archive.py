"""Read only the post tree from a locally supplied Medium export."""

import os
from pathlib import Path
import re
import shutil
import stat
import sys
import zipfile

MAX_ARCHIVE = 512 * 1024 * 1024
MAX_POST_BYTES = 4 * 1024 * 1024
MAX_IMAGE_BYTES = 16 * 1024 * 1024
MAX_SELECTED_BYTES = 160 * 1024 * 1024
MAX_ENTRIES = 20000


def extract(source, destination):
    if source.stat().st_size > MAX_ARCHIVE:
        raise ValueError("Archive exceeds the compressed size limit")
    with zipfile.ZipFile(source) as archive:
        entries = archive.infolist()
        if len(entries) > MAX_ENTRIES:
            raise ValueError("Archive contains too many entries")
        seen = set()
        prefix = None
        selected = []
        total = 0
        for entry in entries:
            name = entry.orig_filename
            parts = name.rstrip("/").split("/")
            mode = stat.S_IFMT(entry.external_attr >> 16)
            if ("\0" in name or "\\" in name
                    or any(p in ("", ".", "..") or ":" in p for p in parts)
                    or mode not in (0, stat.S_IFREG, stat.S_IFDIR)
                    or tuple(parts) in seen):
                raise ValueError("Archive contains an unsafe or repeated entry")
            seen.add(tuple(parts))
            if entry.is_dir():
                continue
            post = next((i for i, p in enumerate(parts[:2]) if p == "posts"), None)
            if post is None:
                continue
            tail = parts[post + 1:]
            if len(tail) == 1 and re.search(r"\.html?$", tail[-1], re.I):
                limit = MAX_POST_BYTES
            elif len(tail) == 2 and tail[0] == "media" and re.search(
                    r"\.(?:png|jpe?g|webp|avif|svg|gif)$", tail[-1], re.I):
                limit = MAX_IMAGE_BYTES
            else:
                continue
            if prefix is not None and parts[:post] != prefix:
                raise ValueError("Archive contains multiple distinct post trees")
            prefix = parts[:post]
            total += entry.file_size
            if entry.file_size > limit or total > MAX_SELECTED_BYTES:
                raise ValueError("Selected archive entries exceed the size limit")
            if entry.flag_bits & 1:
                raise ValueError("Encrypted post files are unsupported")
            selected.append((entry, tail))
        if not any(len(tail) == 1 for _, tail in selected):
            raise ValueError("Archive contains no HTML files in a posts directory")

        for entry, tail in selected:
            target = destination.joinpath(*tail)
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(entry) as data, target.open("xb") as out:
                shutil.copyfileobj(data, out, 65536)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        extract(Path(sys.argv[1]), Path(sys.argv[2]))
    except (ValueError, RuntimeError, OSError, NotImplementedError, zipfile.BadZipFile) as error:
        message = str(error) if type(error) is ValueError else "Cannot read the export archive"
        print(message, file=sys.stderr)
        sys.exit(1)
