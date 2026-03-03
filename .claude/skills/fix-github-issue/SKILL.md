---
name: fix-github-issue
description: Analyze and fix a GitHub issue
disable-model-invocation: true
allowed-tools: Bash(gh *), Bash(git *), Bash(npm *)
argument-hint: '[issue-number]'
---

Analyze and fix the GitHub issue: $ARGUMENTS

**Workflow:**

1. **Understand the Issue**
   - Use `gh issue view $ARGUMENTS` to read the issue description
   - Identify the problem, expected behavior, and reproduction steps
   - Note any labels, assignees, or related issues

2. **Research the Codebase**
   - Search for relevant code using grep/glob
   - Understand the current implementation
   - Identify which files need modification

3. **Implement the Fix**
   - Follow project coding conventions
   - Make minimal, focused changes
   - Keep commits small and atomic

4. **Verify the Fix**
   - Run tests: `npm test` or appropriate test command
   - Run linting: `npm run lint` if available
   - Run type checking: `npm run type-check` if available

5. **Create Commit and PR**
   - Create a commit referencing the issue: `fix: description (fixes #$ARGUMENTS)`
   - Push the branch and create a PR linking to the issue

**Important:**

- Always use the GitHub CLI (`gh`) for GitHub operations
- Reference the issue number in commits and PR
- Include testing instructions in the PR
