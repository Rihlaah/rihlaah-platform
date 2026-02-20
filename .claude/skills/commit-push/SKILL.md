---
name: commit-push
description: Create a commit and push to remote
disable-model-invocation: true
allowed-tools: Bash(git *)
---

First run /commit to create the commit, then push to the remote repository.

**Process:**

1. Execute /commit to create a proper commit following commitlint conventions
2. Run `git push` to push to remote
3. Confirm success with the pushed commit hash

If there are no staged changes, inform the user that there's nothing to commit.

If the push fails due to remote changes, suggest pulling first.
