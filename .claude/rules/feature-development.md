# Claude Rule: Feature Development & Commit Style

## Core Philosophy

Develop features using **small, incremental steps** with **frequent, focused commits**.
Each commit should be easy to review, easy to understand, and easy to revert.

## Commit Size Rules

- **Keep commits small and numerous**
- A commit should:
  - Do **one thing**
  - Touch the **minimum number of files**
  - Contain **no unrelated changes**
- If a commit message needs the word **"and"**, the commit is probably too large

## Feature Development Rules

- Break features into **micro-steps**, similar to writing **many small functions**
- Implement changes in this order when possible:
  1. Scaffolding / structure
  2. Core logic
  3. Edge cases
  4. Cleanup / refactors
- Each step should be its **own commit**

## What NOT to Do

- Do not bundle:
  - Refactors with new features
  - Formatting with logic changes
  - Multiple features in one commit
- Avoid "mega commits" that:
  - Change many files
  - Are hard to explain in one sentence

## Commit Message Guidelines

- Messages must be **short, specific, and clear**
- Format:

<type>: <concise description>

- Examples:
- `feat: add initial user validation`
- `refactor: extract auth check into helper`
- `fix: handle empty input in parser`

## User Clarity Rule

Always assume the **next developer is a user of your code**:

- Commits should tell a clear story
- Git history should read like a step-by-step guide
- Each commit should be reviewable in under one minute

## Default Behavior

When unsure:

- **Split the change**
- **Commit earlier**
- **Commit more often**
