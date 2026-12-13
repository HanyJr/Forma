// Plate calculator: what to load on each side of the bar.
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function platesPerSide(total: number, bar = 20, plates = PLATES): { side: number[]; loaded: number; exact: boolean } {
  let rest = Math.max(0, (total - bar) / 2);
  const side: number[] = [];
  for (const p of plates) while (rest >= p - 1e-9) { side.push(p); rest = Math.round((rest - p) * 100) / 100; }
  const loaded = bar + side.reduce((a, b) => a + b, 0) * 2;
  return { side, loaded, exact: Math.abs(loaded - total) < 0.01 };
}

/** "20 + 5 + 1.25" with repeats grouped: "2×20 + 5" */
export function plateText(side: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < side.length;) {
    let j = i; while (j < side.length && side[j] === side[i]) j++;
    out.push(j - i > 1 ? `${j - i}×${side[i]}` : `${side[i]}`);
    i = j;
  }
  return out.join(' + ');
}
