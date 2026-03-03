#!/usr/bin/env python3
"""
Check folder structure rules for the rihlaah-web project.

Reports violations as warnings (non-blocking). In Phase 5, this script
will be promoted to block CI by exiting with code 1 on violations.

Rules checked:
  1. Max source files per folder (default: 15)
  2. Naming conventions:
     - .tsx component files → PascalCase
     - .ts utility files → kebab-case
  3. Specific folder overrides (e.g., components/ui max 12)

Usage:
  python3 scripts/check-folder-limits.py          # warn mode (default)
  python3 scripts/check-folder-limits.py --strict  # exit 1 on violations (Phase 5+)
"""

import os
import re
import sys
from collections import defaultdict
from pathlib import Path

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Folders to scan (relative to project root)
SCAN_DIRS = ["app", "components", "lib", "utils", "emails", "hooks"]

# Folders to skip entirely
SKIP_DIRS = {"node_modules", ".next", ".git", ".husky", "__pycache__", "supabase"}

# Source file extensions to count
SOURCE_EXTENSIONS = {".ts", ".tsx"}

# Default max files per folder
DEFAULT_MAX_FILES = 15

# Per-folder overrides (relative to project root)
FOLDER_OVERRIDES = {
    "components/ui": 12,
    "components/forms": 12,
    "components/layout": 12,
    "components/modals": 12,
    "components/dashboard": 12,
    "lib/actions": 12,
}

# Naming convention patterns
PASCAL_CASE = re.compile(r"^[A-Z][a-zA-Z0-9]*\.tsx$")
KEBAB_CASE = re.compile(r"^[a-z][a-z0-9]*(-[a-z0-9]+)*\.ts$")

# Files/patterns exempt from naming checks
NAMING_EXEMPTIONS = {
    "middleware.ts",
    "page.tsx",
    "layout.tsx",
    "loading.tsx",
    "error.tsx",
    "not-found.tsx",
    "route.ts",
    "template.tsx",
    "default.tsx",
    "global-error.tsx",
    "opengraph-image.tsx",
}

# Folders where naming conventions are not checked (e.g., Next.js app router)
NAMING_SKIP_FOLDERS = {"app"}


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

def count_files_per_folder(root: Path) -> dict[str, list[str]]:
    """Walk the source tree and collect source files per folder."""
    folders: dict[str, list[str]] = defaultdict(list)
    for scan_dir in SCAN_DIRS:
        scan_path = root / scan_dir
        if not scan_path.is_dir():
            continue
        for dirpath, dirnames, filenames in os.walk(scan_path):
            # Skip excluded directories
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            rel_dir = os.path.relpath(dirpath, root)
            for fname in filenames:
                if Path(fname).suffix in SOURCE_EXTENSIONS:
                    folders[rel_dir].append(fname)
    return dict(folders)


def check_file_limits(folders: dict[str, list[str]]) -> list[str]:
    """Check each folder against its file limit."""
    violations = []
    for folder, files in sorted(folders.items()):
        max_files = FOLDER_OVERRIDES.get(folder, DEFAULT_MAX_FILES)
        count = len(files)
        if count > max_files:
            violations.append(
                f"  {folder}/ has {count} files (max {max_files})"
            )
    return violations


def check_naming_conventions(folders: dict[str, list[str]]) -> list[str]:
    """Check file naming conventions."""
    violations = []
    for folder, files in sorted(folders.items()):
        # Skip app/ directory — Next.js dictates file names there
        top_folder = folder.split(os.sep)[0]
        if top_folder in NAMING_SKIP_FOLDERS:
            continue

        for fname in files:
            if fname in NAMING_EXEMPTIONS:
                continue

            ext = Path(fname).suffix

            # .tsx files in components/ should be PascalCase
            if ext == ".tsx" and top_folder == "components":
                if not PASCAL_CASE.match(fname):
                    violations.append(
                        f"  {folder}/{fname} — expected PascalCase for component files"
                    )

            # .ts files in lib/, utils/ should be kebab-case
            if ext == ".ts" and top_folder in ("lib", "utils"):
                if not KEBAB_CASE.match(fname):
                    violations.append(
                        f"  {folder}/{fname} — expected kebab-case for utility files"
                    )

    return violations


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    strict = "--strict" in sys.argv
    folders = count_files_per_folder(PROJECT_ROOT)

    file_limit_violations = check_file_limits(folders)
    naming_violations = check_naming_conventions(folders)

    total_violations = len(file_limit_violations) + len(naming_violations)

    if total_violations == 0:
        print("✓ All folder structure checks passed")
        return 0

    # Print report
    mode = "ERROR" if strict else "WARNING"
    print(f"\n{'='*60}")
    print(f"  Folder Structure Report ({mode} mode)")
    print(f"{'='*60}\n")

    if file_limit_violations:
        print(f"File limit violations ({len(file_limit_violations)}):\n")
        for v in file_limit_violations:
            print(v)
        print()

    if naming_violations:
        print(f"Naming convention violations ({len(naming_violations)}):\n")
        for v in naming_violations:
            print(v)
        print()

    print(f"Total: {total_violations} violation(s)")

    if strict:
        print(f"\n✗ Blocking — run with no flags for warning-only mode")
        return 1
    else:
        print(f"\n⚠ Non-blocking — these will become errors in Phase 5")
        print(f"  Run with --strict to simulate enforcement")
        return 0


if __name__ == "__main__":
    sys.exit(main())
