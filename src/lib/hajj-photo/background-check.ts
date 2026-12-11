// Card #683 (decision D3): a gentle check that the pasfoto has a light, plain background. It samples the
// outer border of the cropped photo (not the bottom, where the shoulders are); a dark border or one with
// a lot of variation gets a warning. The check never blocks anything, so a wrong guess only costs the
// user a second look.

import { NUSUK_BACKGROUND_RULES, NUSUK_BACKGROUND_WARNING } from './nusuk-photo-rules';

export interface PixelData {
  /** RGBA, 4 bytes per pixel, row by row (the shape of ImageData.data). */
  data: ArrayLike<number>;
  width: number;
  height: number;
}

export interface BackgroundCheck {
  meanLuminance: number;
  spread: number;
  warning: string | null;
}

const BYTES_PER_PIXEL = 4;
// Rec. 601 luma weights
const LUMA = { red: 0.299, green: 0.587, blue: 0.114 };

function luminanceAt(pixels: PixelData, column: number, row: number): number {
  const offset = (row * pixels.width + column) * BYTES_PER_PIXEL;
  return (
    LUMA.red * pixels.data[offset] +
    LUMA.green * pixels.data[offset + 1] +
    LUMA.blue * pixels.data[offset + 2]
  );
}

function isInBorder(column: number, row: number, pixels: PixelData): boolean {
  const marginX = Math.max(1, Math.round(pixels.width * NUSUK_BACKGROUND_RULES.borderShare));
  const marginY = Math.max(1, Math.round(pixels.height * NUSUK_BACKGROUND_RULES.borderShare));
  const isInTopStrip = row < marginY;
  const isInSideStrip = column < marginX || column >= pixels.width - marginX;
  const isAboveShoulders = row < pixels.height * NUSUK_BACKGROUND_RULES.sampledHeightShare;
  return isInTopStrip || (isInSideStrip && isAboveShoulders);
}

function borderLuminances(pixels: PixelData): number[] {
  const values: number[] = [];
  for (let row = 0; row < pixels.height; row++) {
    for (let column = 0; column < pixels.width; column++) {
      if (isInBorder(column, row, pixels)) {
        values.push(luminanceAt(pixels, column, row));
      }
    }
  }
  return values;
}

function meanOf(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: number[], mean: number): number {
  const variance = meanOf(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

/** Mean luminance and spread of the outer border, and a warning when it is dark or busy. */
export function checkPasfotoBackground(pixels: PixelData): BackgroundCheck {
  const values = borderLuminances(pixels);
  if (values.length === 0) {
    return { meanLuminance: 0, spread: 0, warning: null };
  }
  const meanLuminance = meanOf(values);
  const spread = standardDeviation(values, meanLuminance);
  const isLightAndPlain =
    meanLuminance >= NUSUK_BACKGROUND_RULES.minMeanLuminance &&
    spread <= NUSUK_BACKGROUND_RULES.maxLuminanceSpread;
  return { meanLuminance, spread, warning: isLightAndPlain ? null : NUSUK_BACKGROUND_WARNING };
}
