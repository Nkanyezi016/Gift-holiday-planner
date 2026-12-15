/**
 * Secret Santa draw.
 *
 * Every participant gives exactly one gift and receives exactly one, nobody
 * draws themselves, and excluded pairs never draw each other in either direction.
 */

export type Random = () => number;

export interface DrawInput {
  ids: string[];
  /** Pairs that must not draw each other. */
  exclusions: [string, string][];
}

export class DrawError extends Error {}

function shuffle<T>(items: T[], random: Random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function isValidDraw(input: DrawInput, draw: Map<string, string>): boolean {
  const blocked = blockedPairs(input.exclusions);
  return (
    draw.size === input.ids.length &&
    new Set(draw.values()).size === input.ids.length &&
    input.ids.every((g) => {
      const r = draw.get(g);
      return r !== undefined && r !== g && input.ids.includes(r) && !blocked.has(`${g}>${r}`);
    })
  );
}

function blockedPairs(exclusions: [string, string][]) {
  return new Set(exclusions.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
}

export function drawNames(input: DrawInput, random: Random): Map<string, string> {
  const { ids } = input;
  if (new Set(ids).size !== ids.length) throw new DrawError('Each participant can only be in the draw once.');
  if (ids.length < 3) throw new DrawError('A draw needs at least three people, or there is no secret.');

  // Shuffling until it fits gives every valid draw the same chance, so try that first.
  for (let i = 0; i < 500; i++) {
    const receivers = shuffle(ids, random);
    const draw = new Map(ids.map((g, k) => [g, receivers[k]!]));
    if (isValidDraw(input, draw)) return draw;
  }

  // Tight exclusions: bipartite matching finds a draw whenever one exists.
  const blocked = blockedPairs(input.exclusions);
  const giverOf = new Map<string, string>();
  const options = new Map(ids.map((g) => [g, shuffle(ids.filter((r) => r !== g && !blocked.has(`${g}>${r}`)), random)]));
  const place = (giver: string, seen: Set<string>): boolean => {
    for (const r of options.get(giver)!) {
      if (seen.has(r)) continue;
      seen.add(r);
      const holder = giverOf.get(r);
      if (holder === undefined || place(holder, seen)) {
        giverOf.set(r, giver);
        return true;
      }
    }
    return false;
  };
  for (const g of shuffle(ids, random)) {
    if (!place(g, new Set())) throw new DrawError('No draw can satisfy these exclusions. Remove one, or add another person.');
  }
  return new Map([...giverOf].map(([r, g]) => [g, r]));
}
