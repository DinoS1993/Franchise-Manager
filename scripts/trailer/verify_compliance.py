#!/usr/bin/env python3
"""
Automated IP, Trademark & Copy Compliance Gate for Franchise Manager Trailer.

Scans trailer templates, scripts, and trailer_assets filenames to verify ZERO occurrences of:
- "FM" (standalone brand/monogram), "Football Manager"
- "Olympic", "Grand Slam", "Ghost"
- "Atletico", "Catalunya", "Catalonia", "Cataluna"
- "3D GLB READY"
- Legacy /upload/ screenshot references

Exits with code 0 on PASS, non-zero on FAIL.
"""

import re
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
ASSETS_DIR = REPO_ROOT / "trailer_assets"

FORBIDDEN_PATTERNS = [
    ("Standalone FM brand", re.compile(r"\bFM\b")),
    ("Football Manager trademark", re.compile(r"Football\s+Manager", re.IGNORECASE)),
    ("Olympic trademark", re.compile(r"\bOlympic\b", re.IGNORECASE)),
    ("Grand Slam trademark", re.compile(r"\bGrand\s+Slam\b", re.IGNORECASE)),
    ("Ghost terminology", re.compile(r"\bGhost\b", re.IGNORECASE)),
    ("Atletico real-club name", re.compile(r"\bAtletico\b", re.IGNORECASE)),
    ("Catalunya mixed club name", re.compile(r"\bCatalunya\b", re.IGNORECASE)),
    ("Catalonia mixed club name", re.compile(r"\bCatalonia\b", re.IGNORECASE)),
    ("Cataluna mixed club name", re.compile(r"\bCataluna\b", re.IGNORECASE)),
    ("3D GLB READY debug badge", re.compile(r"3D\s+GLB\s+READY", re.IGNORECASE)),
    ("Legacy /upload/ screenshots", re.compile(r"/upload/")),
]

FILES_TO_SCAN = [
    SCRIPT_DIR / "trailer_engine.html",
    SCRIPT_DIR / "render_trailer.py",
]


def strip_comments(text: str, suffix: str) -> str:
    if suffix == ".html":
        text = re.sub(r"<!--.*?-->", "", text, flags=re.DOTALL)
        text = re.sub(r"//.*", "", text)
        text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    elif suffix == ".py":
        text = re.sub(r"#.*", "", text)
    return text


def run_compliance_check() -> list[str]:
    violations: list[str] = []

    for fpath in FILES_TO_SCAN:
        if not fpath.exists():
            violations.append(f"Missing required trailer file: {fpath}")
            continue
        raw = fpath.read_text(encoding="utf-8")
        cleaned = strip_comments(raw, fpath.suffix)
        for label, regex in FORBIDDEN_PATTERNS:
            for m in regex.finditer(cleaned):
                line_no = cleaned[: m.start()].count("\n") + 1
                violations.append(
                    f"{fpath.relative_to(REPO_ROOT)}:{line_no} -> forbidden {label!r}: {m.group(0)!r}"
                )

    if ASSETS_DIR.exists():
        for p in ASSETS_DIR.rglob("*"):
            if p.is_file():
                rel = str(p.relative_to(ASSETS_DIR))
                for label, regex in FORBIDDEN_PATTERNS:
                    if regex.search(rel):
                        violations.append(f"trailer_assets filename violation ({label}): {rel}")

    return violations


def main() -> int:
    violations = run_compliance_check()
    if violations:
        print("[compliance] FAILED! Found forbidden terms/assets:")
        for v in violations:
            print(f"  - {v}")
        return 1
    print(
        "[compliance] PASS — 0 occurrences of FM, Football Manager, Olympic, Grand Slam, "
        "Ghost, Atletico, Catalunya, Catalonia, Cataluna, 3D GLB READY, or legacy screenshots."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
