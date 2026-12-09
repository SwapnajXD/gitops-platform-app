#!/usr/bin/env python3
"""Promote a validated immutable image reference into Helm values."""

import re
import sys
from pathlib import Path


TAG_RE = re.compile(r"^sha-[0-9a-f]{40}$")
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


def promote(path: Path, tag: str, digest: str) -> None:
    if not TAG_RE.fullmatch(tag):
        raise ValueError("image tag must contain the full 40-character commit SHA")
    if not DIGEST_RE.fullmatch(digest):
        raise ValueError("image digest must be a sha256 digest")

    lines = path.read_text().splitlines(keepends=True)
    image_start = [i for i, line in enumerate(lines) if re.match(r"^image:\s*(?:#.*)?(?:\r?\n)?$", line)]
    if len(image_start) != 1:
        raise ValueError(f"expected exactly one top-level image block in {path}")
    start = image_start[0]
    end = next(
        (i for i in range(start + 1, len(lines)) if lines[i].strip() and not lines[i][0].isspace() and not lines[i].lstrip().startswith("#")),
        len(lines),
    )
    fields = {}
    for i in range(start + 1, end):
        match = re.match(r"^(\s+)(tag|digest)\s*:\s*([^#\r\n]*?)(\s*(?:#.*)?)(\r?\n?)$", lines[i])
        if match:
            fields.setdefault(match.group(2), []).append((i, match))
    if len(fields.get("tag", [])) != 1 or len(fields.get("digest", [])) != 1:
        raise ValueError(f"expected exactly one image.tag and image.digest in {path}")

    for field, value in (("tag", tag), ("digest", digest)):
        i, match = fields[field][0]
        if match.group(3).strip().strip("\"'") != value:
            lines[i] = f"{match.group(1)}{field}: {value}{match.group(4)}{match.group(5)}"
    path.write_text("".join(lines))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("usage: promote_image.py VALUES_FILE sha-<full-commit> sha256:<digest>")
    try:
        promote(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
