// Project colors (story 3.4). A color comes from the user's choice, else from the logo, else from
// the project's name, so two projects look different at a glance.

const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");
export const toHex = (r: number, g: number, b: number) => `#${hex(r)}${hex(g)}${hex(b)}`;

function hsl(r: number, g: number, b: number): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** The same name always gives the same color. */
export function colorFromName(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return fromHsl(h % 360, 0.55, 0.55);
}

/** The color a logo is mostly made of: the average of its clearly colored, visible pixels. `null` for a grey or empty image. */
export function dominantColor(rgba: Uint8ClampedArray | number[]): string | null {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const [, s, l] = hsl(rgba[i], rgba[i + 1], rgba[i + 2]);
    if (s < 0.25 || l < 0.15 || l > 0.85) continue; // skip white, black and grey backgrounds
    r += rgba[i]; g += rgba[i + 1]; b += rgba[i + 2]; n++;
  }
  return n === 0 ? null : toHex(r / n, g / n, b / n);
}

export const initial = (name: string): string => (name.trim()[0] ?? "?").toUpperCase();
