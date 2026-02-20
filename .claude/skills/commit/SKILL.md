---
name: commit
description: Create a commit message from staged files following commitlint conventions
disable-model-invocation: true
allowed-tools: Bash(git *)
---

Analyze the staged files and their diffs, then create a commit message following these commitlint conventions:

**Type enum (required):**

- feat: A new feature
- fix: A bug fix
- docs: Documentation only changes
- style: Changes that don't affect code meaning (formatting, whitespace)
- refactor: Code change that neither fixes a bug nor adds a feature
- perf: Performance improvement
- test: Adding or correcting tests
- chore: Changes to build process or auxiliary tools
- revert: Reverting a previous commit
- ci: CI configuration changes
- build: Changes to build system or dependencies

**Rules:**

- Subject must be in lower-case or sentence-case (NOT upper-case or PascalCase)
- Subject must not be empty
- Subject must not end with a period
- Type must be in lower-case
- Type must not be empty

**Process:**

1. Run `git diff --cached` to see staged changes
2. Run `git status` to see which files are staged
3. Analyze the changes and determine the appropriate commit type
4. Generate a concise commit message in format: `type: subject`
5. Add the Claude Code attribution footer
6. Create the commit using the generated message

After committing, show the commit message and confirm success.
