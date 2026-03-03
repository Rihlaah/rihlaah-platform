---
name: create-pr
description: Create a PR with concise summary and testing instructions
disable-model-invocation: true
allowed-tools: Bash(git *), Bash(gh *)
---

Create a pull request with a concise summary and testing instructions.

**PR Format:**

```markdown
## Summary

[3 sentences max: what changed, why, impact]

## Breaking Changes

[Only if applicable - remove section if none]

## How to Test

[Step-by-step testing instructions]

---

Generated with [Claude Code](https://claude.com/claude-code)
```

**Process:**

1. Run `git status` to check for uncommitted changes (commit them first if needed)
2. Run `git log main..HEAD` to see commits in this branch
3. Run `git diff main...HEAD` to see all changes
4. Ensure branch is pushed to remote (`git push -u origin HEAD` if needed)
5. Create PR using `gh pr create` with the format above

**Important:**

- Summary should be 3 sentences maximum
- Focus on the "why" not just the "what"
- Test steps should be specific and actionable
- Remove Breaking Changes section if there are none
