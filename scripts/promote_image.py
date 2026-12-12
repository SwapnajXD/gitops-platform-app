#!/usr/bin/env python3
"""Promote a validated immutable image reference into Helm values."""

import re
import sys
from pathlib import Path


TAG_RE = re.compile(r"^sha-[0-9a-f]{40}$")
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
SOURCE_SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def promotion_branch(environment: str, source_sha: str) -> str:
    if environment not in {"dev", "prod"}:
        raise ValueError("environment must be dev or prod")
    if not SOURCE_SHA_RE.fullmatch(source_sha):
        raise ValueError("source revision must be a full 40-character commit SHA")
    return f"promote/{environment}-{source_sha}"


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
    if len(fields.get("tag", [])) != 1 or len(fields.get("digest", [])) > 1:
        raise ValueError(f"expected exactly one image.tag and at most one image.digest in {path}")

    for field, value in (("tag", tag), ("digest", digest)):
        if field == "digest" and not fields.get(field):
            tag_index, tag_match = fields["tag"][0]
            newline = "\r\n" if lines[tag_index].endswith("\r\n") else "\n"
            if not lines[tag_index].endswith(("\n", "\r")):
                lines[tag_index] = f"{lines[tag_index]}{newline}"
            lines.insert(
                tag_index + 1,
                f"{tag_match.group(1)}digest: {value}{newline}",
            )
            continue
        i, match = fields[field][0]
        if match.group(3).strip().strip("\"'") != value:
            lines[i] = f"{match.group(1)}{field}: {value}{match.group(4)}{match.group(5)}"
    path.write_text("".join(lines))


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "--branch":
        try:
            print(promotion_branch(sys.argv[2], sys.argv[3]))
        except ValueError as error:
            raise SystemExit(str(error)) from error
    elif len(sys.argv) == 4:
        try:
            promote(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
        except (OSError, ValueError) as error:
            raise SystemExit(str(error)) from error
    else:
        raise SystemExit("usage: promote_image.py VALUES_FILE sha-<full-commit> sha256:<digest> | --branch dev|prod <full-commit-sha>")
