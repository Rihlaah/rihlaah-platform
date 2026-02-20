#!/usr/bin/env python3
"""
Prompt flag dispatcher for Claude Code.
Detects flags in user prompts and injects additional context.

Flags:
  -s     Short answer (1-3 sentences)
  -l     Long answer (10-20 sentences, comprehensive)
  -u     Ultrathink (deep reasoning, consider all angles)
  -tdd   Test-Driven Development workflow
  -sfd   Small Feature Development (atomic commits, feature branch)
"""

import json
import sys
import re

FLAGS = {
    r"\s-s\b": "Respond concisely in 1-3 sentences maximum.",

    r"\s-l\b": "Provide a comprehensive, detailed response with 10-20 sentences covering the topic thoroughly with examples and explanations.",

    r"\s-u\b": (
        "ULTRATHINK MODE: Engage maximum reasoning. "
        "Think through every aspect extensively. Consider multiple approaches and trade-offs. "
        "Analyze edge cases and implications. Question assumptions. "
        "Verify reasoning at each step. Quality over speed."
    ),

    r"\s-tdd\b": (
        "Follow strict TDD workflow: "
        "1) Write failing tests FIRST (red phase) "
        "2) Write minimum code to pass (green phase) "
        "3) Run tests to confirm they pass "
        "4) Refactor while keeping tests green "
        "5) Commit after each cycle. "
        "Mark each phase clearly. Show test output."
    ),

    r"\s-sfd\b": (
        "Small Feature Development workflow: "
        "1) Create feature branch from dev (feat/<name>) "
        "2) Implement with atomic commits after EACH logical step "
        "3) Use /commit-push after each change "
        "4) Test and verify after each step. "
        "One commit = one logical change. Push after each commit."
    ),
}

input_data = json.load(sys.stdin)
prompt = input_data.get("prompt", "")

for pattern, context in FLAGS.items():
    if re.search(pattern, prompt):
        cleaned = re.sub(pattern, "", prompt).strip()
        output = {
            "prompt": cleaned,
            "hookSpecificOutput": {
                "additionalContext": context
            }
        }
        print(json.dumps(output))
        sys.exit(0)

# No flags found
sys.exit(0)
