/** Raw pixels, four bytes per pixel in RGBA order, row by row. */
export type RgbaImage = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

export type VisualDiff = {
  /** Share of pixels that match within the tolerance, 0 to 1. */
  similarity: number;
  mismatchedPixels: number;
  /** The worst areas of a 3 by 3 grid, by share of mismatched pixels, most different first. */
  regions: { area: string; mismatch: number }[];
  /** Mismatched pixels in red over a faded copy of the reference, same size as the inputs. */
  diff: RgbaImage;
};

const GRID = 3;
const ROW_NAMES = ["top", "middle", "bottom"];
const COLUMN_NAMES = ["left", "center", "right"];
/** A region whose mismatch is below this is close enough not to name. */
const REGION_REPORT_FLOOR = 0.02;

function areaName(row: number, column: number): string {
  if (row === 1 && column === 1) return "middle";
  if (row === 1) return `middle-${COLUMN_NAMES[column]}`;
  if (column === 1) return `${ROW_NAMES[row]}-center`;
  return `${ROW_NAMES[row]}-${COLUMN_NAMES[column]}`;
}

/** Perceived brightness-weighted color distance, 0 (same) to 1 (black against white). */
function colorDistance(data: RgbaImage["data"], other: RgbaImage["data"], at: number): number {
  const alphaA = data[at + 3]! / 255;
  const alphaB = other[at + 3]! / 255;
  // Blend over white so a transparent pixel compares like the page background it shows.
  const channel = (value: number, alpha: number) => 255 + (value - 255) * alpha;
  const dr = channel(data[at]!, alphaA) - channel(other[at]!, alphaB);
  const dg = channel(data[at + 1]!, alphaA) - channel(other[at + 1]!, alphaB);
  const db = channel(data[at + 2]!, alphaA) - channel(other[at + 2]!, alphaB);
  return Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db) / 255;
}

/**
 * Compare a render with its reference, pixel by pixel. Both must already be the same size; the
 * caller resizes the render to the reference first. `tolerance` (0 to 1) absorbs anti-aliasing
 * and font hinting so only differences a person would notice count.
 */
export function compareImages(
  reference: RgbaImage,
  render: RgbaImage,
  tolerance = 0.1,
): VisualDiff {
  const { width, height } = reference;
  if (render.width !== width || render.height !== height) {
    throw new Error(
      `Images differ in size: ${width}x${height} and ${render.width}x${render.height}.`,
    );
  }
  if (width === 0 || height === 0) throw new Error("Images are empty.");
  const diff = new Uint8ClampedArray(width * height * 4);
  const cellMismatch = new Array<number>(GRID * GRID).fill(0);
  const cellTotal = new Array<number>(GRID * GRID).fill(0);
  let mismatchedPixels = 0;
  for (let y = 0; y < height; y += 1) {
    const row = Math.min(GRID - 1, Math.floor((y * GRID) / height));
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const cell = row * GRID + Math.min(GRID - 1, Math.floor((x * GRID) / width));
      cellTotal[cell]! += 1;
      if (colorDistance(reference.data, render.data, at) > tolerance) {
        mismatchedPixels += 1;
        cellMismatch[cell]! += 1;
        diff[at] = 255;
        diff[at + 1] = 0;
        diff[at + 2] = 0;
      } else {
        const gray =
          255 -
          (255 - (reference.data[at]! + reference.data[at + 1]! + reference.data[at + 2]!) / 3) *
            0.25;
        diff[at] = gray;
        diff[at + 1] = gray;
        diff[at + 2] = gray;
      }
      diff[at + 3] = 255;
    }
  }
  const regions = cellMismatch
    .map((count, cell) => ({
      area: areaName(Math.floor(cell / GRID), cell % GRID),
      mismatch: cellTotal[cell] ? count / cellTotal[cell]! : 0,
    }))
    .filter((region) => region.mismatch >= REGION_REPORT_FLOOR)
    .sort((a, b) => b.mismatch - a.mismatch)
    .slice(0, 4)
    .map((region) => ({ ...region, mismatch: Number(region.mismatch.toFixed(4)) }));
  return {
    similarity: 1 - mismatchedPixels / (width * height),
    mismatchedPixels,
    regions,
    diff: { width, height, data: diff },
  };
}
