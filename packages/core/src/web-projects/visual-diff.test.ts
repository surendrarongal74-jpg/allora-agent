import { expect, it } from "vitest";
import type { RgbaImage } from "./visual-diff.js";
import { compareImages } from "./visual-diff.js";

function solid(width: number, height: number, rgb: [number, number, number]): RgbaImage {
  const data = new Uint8Array(width * height * 4);
  for (let at = 0; at < data.length; at += 4) data.set([...rgb, 255], at);
  return { width, height, data };
}

function paint(
  image: RgbaImage,
  box: { x: number; y: number; w: number; h: number },
  rgb: [number, number, number],
) {
  for (let y = box.y; y < box.y + box.h; y += 1)
    for (let x = box.x; x < box.x + box.w; x += 1)
      image.data.set([...rgb, 255], (y * image.width + x) * 4);
}

it("scores identical images as a full match with no regions", () => {
  const diff = compareImages(solid(30, 30, [250, 250, 250]), solid(30, 30, [250, 250, 250]));
  expect(diff).toMatchObject({ similarity: 1, mismatchedPixels: 0, regions: [] });
});

it("ignores differences within the tolerance, such as anti-aliasing", () => {
  const diff = compareImages(solid(10, 10, [200, 200, 200]), solid(10, 10, [205, 203, 200]));
  expect(diff.similarity).toBe(1);
});

it("measures the share of differing pixels and names where they are", () => {
  const reference = solid(30, 30, [255, 255, 255]);
  const render = solid(30, 30, [255, 255, 255]);
  paint(render, { x: 20, y: 0, w: 10, h: 10 }, [0, 0, 0]);
  const diff = compareImages(reference, render);
  expect(diff.similarity).toBeCloseTo(1 - 100 / 900);
  expect(diff.regions).toEqual([{ area: "top-right", mismatch: 1 }]);
  expect([...diff.diff.data.slice((0 * 30 + 25) * 4, (0 * 30 + 25) * 4 + 4)]).toEqual([
    255, 0, 0, 255,
  ]);
});

it("compares transparent pixels as the white page behind them", () => {
  const transparent: RgbaImage = { width: 2, height: 2, data: new Uint8Array(16) };
  expect(compareImages(solid(2, 2, [255, 255, 255]), transparent).similarity).toBe(1);
});

it("refuses images of different sizes", () => {
  expect(() => compareImages(solid(2, 2, [0, 0, 0]), solid(3, 2, [0, 0, 0]))).toThrow(
    /differ in size/,
  );
});
