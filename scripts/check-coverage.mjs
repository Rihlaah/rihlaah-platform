// Reads coverage/coverage-summary.json and warns on unmet targets.
// ALWAYS exits 0 in Phase 3 — never fails CI.
//
// Phase 4 TODO: Remove the two `process.exit(0)` calls at the bottom
// of this file and replace the last one with:
//   if (hasUnmet) process.exit(1);
// That makes this script enforce thresholds and fail CI when targets are missed.

import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const dir = dirname(fileURLToPath(import.meta.url));
const summaryPath = resolve(dir, '../coverage/coverage-summary.json');

const TARGETS = {
  functions: 89,
  branches: 75,
  lines: 80,
  statements: 80,
};

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BOLD = '\x1b[1m';

function run() {
  console.log(`\n${BOLD}Coverage Thresholds (Phase 3 — warn only)${RESET}`);
  console.log('─'.repeat(50));

  let summary;
  try {
    summary = JSON.parse(readFileSync(summaryPath, 'utf-8')).total;
  } catch {
    console.log(
      `${YELLOW}⚠  No coverage-summary.json found. Run pnpm test:coverage first.${RESET}`,
    );
    process.exit(0); // Phase 4 TODO: Remove this line
    return;
  }

  let hasUnmet = false;

  for (const [metric, target] of Object.entries(TARGETS)) {
    const actual = summary[metric]?.pct ?? 0;
    const met = actual >= target;
    if (!met) hasUnmet = true;
    const color = met ? GREEN : YELLOW;
    const icon = met ? '✓' : '⚠';
    console.log(
      `  ${color}${icon}${RESET}  ${metric.padEnd(12)}: ${color}${actual.toFixed(1)}%${RESET} (target: ${target}%)`,
    );
  }

  console.log('─'.repeat(50));

  if (hasUnmet) {
    console.log(`\n${YELLOW}⚠  Some targets unmet — warn only in Phase 3.${RESET}`);
    console.log(`   ${BOLD}Phase 4 TODO${RESET}: Remove process.exit(0) below to enforce.\n`);
  } else {
    console.log(`\n${GREEN}✓  All coverage targets met.${RESET}\n`);
  }

  process.exit(0); // Phase 4 TODO: Remove this line, add: if (hasUnmet) process.exit(1);
}

run();
