## Summary

<!-- Bullet points of what changed. Focus on intent, not implementation. -->

-

## How to Test (CLI)

<!-- Checkboxes with exact pnpm commands targeting only changed files. -->

- [ ] Lint
  ```bash
  pnpm eslint <changed_file_paths>
  ```
- [ ] Format
  ```bash
  pnpm prettier --check <changed_folder_paths>
  ```
- [ ] Types
  ```bash
  pnpm type-check
  ```
- [ ] Build
  ```bash
  pnpm build
  ```
- [ ] Folder structure
  ```bash
  pnpm check:folders 2>&1 | grep -E '<path_pattern>'
  ```

## How to Test (UI)

<!-- Browser testing steps. Be specific and reproducible. -->

- [ ] Navigate to ...
- [ ] Verify ...

## Notes

<!-- Optional: caveats, follow-ups, migration notes. Delete this section if empty. -->
