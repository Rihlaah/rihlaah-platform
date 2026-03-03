---
paths:
  - 'app/**/*.tsx'
  - 'components/**'
  - 'e2e/**'
---

# Playwright MCP Workflow

When modifying front-end code, verify changes visually.

## Development Cycle

1. Make code changes
2. Ensure dev server running (`pnpm dev`)
3. `browser_navigate` to target page
4. `browser_snapshot` to verify structure
5. `browser_take_screenshot` for visual check
6. `browser_console_messages` level: "error"
7. Test interactions with `browser_click`, `browser_type`

## Tool Quick Reference

| Need                | Tool                                                 |
| ------------------- | ---------------------------------------------------- |
| Page structure      | `browser_snapshot`                                   |
| Visual verification | `browser_take_screenshot`                            |
| JS errors           | `browser_console_messages` level: "error"            |
| API debugging       | `browser_network_requests`                           |
| Interactions        | `browser_click`, `browser_type`, `browser_fill_form` |
| Async content       | `browser_wait_for` text/textGone/time                |

## Pre-Ship Checklist

- [ ] No console errors
- [ ] Page renders at desktop viewport
- [ ] Elements have proper accessibility roles
- [ ] Interactions work as expected
- [ ] Loading and error states display
