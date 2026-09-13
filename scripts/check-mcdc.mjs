import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TARGET = resolve(process.cwd(), 'src/lib/services/room-assignment/room-matcher.ts');
const COVERAGE = resolve(process.cwd(), 'coverage-room-matcher/coverage-final.json');
const THRESHOLD = 90;

function loadDecisions() {
  const lines = readFileSync(TARGET, 'utf-8').split('\n');
  const decisions = [];
  lines.forEach((raw, index) => {
    const trimmed = raw.trim();
    if (
      (trimmed.startsWith('if ') || trimmed.startsWith('return ')) &&
      (trimmed.includes('&&') || trimmed.includes('||'))
    ) {
      const operands = (trimmed.match(/&&|\|\|/g) || []).length + 1;
      decisions.push({ line: index + 1, raw: trimmed, operands });
    }
  });
  return decisions;
}

function loadBranchCoverage() {
  const data = JSON.parse(readFileSync(COVERAGE, 'utf-8'));
  const file = Object.values(data).find(
    (entry) => entry.branchMap && Object.keys(entry.branchMap).length > 0,
  );
  if (!file) {
    return { covered: 0, total: 0 };
  }
  let total = 0;
  let covered = 0;
  for (const hits of Object.values(file.b)) {
    for (const hit of hits) {
      total += 1;
      if (hit > 0) {
        covered += 1;
      }
    }
  }
  return { covered, total };
}

function main() {
  const decisions = loadDecisions();
  const decisionOperands = decisions.reduce((sum, d) => sum + d.operands, 0);
  const { covered, total } = loadBranchCoverage();
  const ratio = total === 0 ? 1 : covered / total;
  const pct = (ratio * 100).toFixed(2);

  console.log(
    `[mcdc] room-matcher.ts: ${pct}% (branches ${covered}/${total}, decisions ${decisions.length}, operands ${decisionOperands})`,
  );
  if (ratio * 100 < THRESHOLD) {
    console.error(`[mcdc] FAIL — required ${THRESHOLD}%, got ${pct}%`);
    process.exit(1);
  }
  console.log('[mcdc] PASS');
}

main();
