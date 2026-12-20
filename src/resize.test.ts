import { describe, expect, it } from "vitest";
import { clampWidth, dragBorder } from "./resize";

describe("pane sizes", () => {
  it("keeps the width between the minimum and 70% of the window", () => {
    expect(clampWidth(100, 1400)).toBe(260);
    expect(clampWidth(500, 1400)).toBe(500);
    expect(clampWidth(5000, 1400)).toBe(980);
    expect(clampWidth(5000, 300)).toBe(260);
  });
  it("moves a border and keeps the total", () => {
    const out = dragBorder([1, 1], 0, 100, 800);
    expect(out[0] + out[1]).toBeCloseTo(2);
    expect(out[0]).toBeCloseTo((500 / 800) * 2);
  });
  it("stops at the minimum height of a pane", () => {
    const out = dragBorder([1, 1], 0, 10_000, 800, 80);
    expect((out[1] / 2) * 800).toBeCloseTo(80);
  });
  it("ignores a border that does not exist", () => {
    expect(dragBorder([1], 0, 50, 800)).toEqual([1]);
    expect(dragBorder([1, 1], 3, 50, 800)).toEqual([1, 1]);
  });
});
