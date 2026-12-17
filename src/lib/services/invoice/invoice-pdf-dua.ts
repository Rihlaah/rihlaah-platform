import 'server-only';

import duaOutline from './invoice-pdf-dua-outline.json';

import type { jsPDF } from 'jspdf';

/**
 * The du'a at the foot of an invoice, with its harakat, exactly as the invoice
 * page shows it. jsPDF cannot shape Arabic, so the text was shaped once with
 * HarfBuzz (Noto Naskh Arabic) into glyph outlines:
 * scripts/generate-invoice-dua-outline.py writes invoice-pdf-dua-outline.json.
 * Coordinates are font units with y up, the baseline at y = 0.
 */

export interface DuaPlacement {
  centerX: number;
  /** Top and height of the line the du'a sits in, in mm. */
  lineTop: number;
  lineHeight: number;
  /** Font size (em) in mm. */
  emSize: number;
  color: string;
}

type PathCommand = { op: string; values: number[] };

const POINT_VALUES = 2;
const CURVE_VALUES = 6;
const VALUES_PER_OP = new Map([
  ['M', POINT_VALUES],
  ['L', POINT_VALUES],
  ['C', CURVE_VALUES],
  ['Z', 0],
]);

function parsePath(path: string): PathCommand[] {
  const tokens = path.split(' ');
  const commands: PathCommand[] = [];
  let index = 0;
  while (index < tokens.length) {
    const op = tokens[index];
    const count = VALUES_PER_OP.get(op) ?? 0;
    commands.push({ op, values: tokens.slice(index + 1, index + 1 + count).map(Number) });
    index += 1 + count;
  }
  return commands;
}

const DUA_COMMANDS = parsePath(duaOutline.path);

interface PageTransform {
  originX: number;
  baselineY: number;
  scale: number;
}

function toPage(transform: PageTransform, values: number[]): number[] {
  return values.map((value, index) =>
    index % 2 === 0
      ? transform.originX + value * transform.scale
      : transform.baselineY - value * transform.scale,
  );
}

function drawCommand(doc: jsPDF, command: PathCommand, transform: PageTransform): void {
  const [x1, y1, x2, y2, x3, y3] = toPage(transform, command.values);
  if (command.op === 'M') {
    doc.moveTo(x1, y1);
  } else if (command.op === 'L') {
    doc.lineTo(x1, y1);
  } else if (command.op === 'C') {
    doc.curveTo(x1, y1, x2, y2, x3, y3);
  } else {
    doc.close();
  }
}

// Centre the ink horizontally on the page and vertically in its line box.
function transformFor(placement: DuaPlacement): PageTransform {
  const scale = placement.emSize / duaOutline.unitsPerEm;
  const [inkLeft, inkBottom, inkRight, inkTop] = duaOutline.inkBox;
  const inkHeight = (inkTop - inkBottom) * scale;
  return {
    scale,
    originX: placement.centerX - ((inkLeft + inkRight) / 2) * scale,
    baselineY: placement.lineTop + (placement.lineHeight - inkHeight) / 2 + inkTop * scale,
  };
}

export function drawDua(doc: jsPDF, placement: DuaPlacement): void {
  const transform = transformFor(placement);
  for (const command of DUA_COMMANDS) {
    drawCommand(doc, command, transform);
  }
  doc.setFillColor(placement.color);
  doc.fill();
}
