#!/usr/bin/env python3
# Reads coverage/coverage-summary.json and warns on unmet targets.
# ALWAYS exits 0 in Phase 3 — never fails CI.
#
# Phase 4 TODO: Remove the two `sys.exit(0)` calls at the bottom
# of this file and replace the last one with:
#   if has_unmet: sys.exit(1)
# That makes this script enforce thresholds and fail CI when targets are missed.

import json
import sys
from pathlib import Path

TARGETS = {
    "functions": 89,
    "branches": 75,
    "lines": 80,
    "statements": 80,
}

RESET = "\x1b[0m"
GREEN = "\x1b[32m"
YELLOW = "\x1b[33m"
BOLD = "\x1b[1m"

SUMMARY_PATH = Path(__file__).parent.parent / "coverage" / "coverage-summary.json"


def load_coverage_summary():
    try:
        return json.loads(SUMMARY_PATH.read_text())["total"]
    except (FileNotFoundError, KeyError):
        print(f"{YELLOW}⚠  No coverage-summary.json found. Run pnpm test:coverage first.{RESET}")
        sys.exit(0)  # Phase 4 TODO: Remove this line


def format_metric_line(metric, actual, target):
    met = actual >= target
    color = GREEN if met else YELLOW
    icon = "✓" if met else "⚠"
    return f"  {color}{icon}{RESET}  {metric:<12}: {color}{actual:.1f}%{RESET} (target: {target}%)", met


def print_results(summary):
    has_unmet = False

    for metric, target in TARGETS.items():
        actual = summary.get(metric, {}).get("pct", 0)
        line, met = format_metric_line(metric, actual, target)
        if not met:
            has_unmet = True
        print(line)

    return has_unmet


def run():
    print(f"\n{BOLD}Coverage Thresholds (Phase 3 — warn only){RESET}")
    print("─" * 50)

    summary = load_coverage_summary()
    has_unmet = print_results(summary)

    print("─" * 50)

    if has_unmet:
        print(f"\n{YELLOW}⚠  Some targets unmet — warn only in Phase 3.{RESET}")
        print(f"   {BOLD}Phase 4 TODO{RESET}: Remove sys.exit(0) below to enforce.\n")
    else:
        print(f"\n{GREEN}✓  All coverage targets met.{RESET}\n")

    sys.exit(0)  # Phase 4 TODO: Remove this line, add: if has_unmet: sys.exit(1)


if __name__ == "__main__":
    run()
