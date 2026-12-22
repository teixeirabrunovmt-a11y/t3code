import { msg } from "gt-react";

import { MONKEY_EYES, MONKEY_FACETS } from "./monkeyFacets";

export type MonkeyId = keyof typeof MONKEY_FACETS;

/** `emoji` stands in where only an emoji fits, such as the thread group other clients show. */
export const MONKEYS: readonly {
  readonly id: MonkeyId;
  readonly label: string;
  readonly emoji: string;
}[] = [
  { id: "gorilla", label: msg("Gorilla"), emoji: "🦍" },
  { id: "lion-tamarin", label: msg("Golden lion tamarin"), emoji: "🐵" },
  { id: "mandrill", label: msg("Mandrill"), emoji: "🐵" },
  { id: "howler", label: msg("Howler monkey"), emoji: "🐵" },
  { id: "marmoset", label: msg("Marmoset"), emoji: "🐵" },
  { id: "emperor", label: msg("Emperor tamarin"), emoji: "🐵" },
  { id: "orangutan", label: msg("Orangutan"), emoji: "🦧" },
  { id: "chimpanzee", label: msg("Chimpanzee"), emoji: "🐵" },
];

/** The monkey the fewest bots use, so faces repeat only once all are taken. */
export function nextMonkey(used: readonly MonkeyId[]): MonkeyId {
  const uses = (id: MonkeyId) => used.filter((other) => other === id).length;
  return MONKEYS.reduce((best, { id }) => (uses(id) < uses(best) ? id : best), MONKEYS[0]!.id);
}

/** The light crosses the face in this many steps, from the top left corner. */
const LIGHT_BANDS = 6;

export interface MonkeyArt {
  readonly face: string;
  readonly eyes: string;
  /** Where the eyes close to, as a share of the height. */
  readonly eyeLine: string;
  /** The same facets in light, split so each part can glow in turn. */
  readonly light: readonly string[];
}

const svg = (viewBox: string, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`,
  )}`;

// Images, not elements: a face has over a hundred facets and a long thread list repeats it.
function drawMonkey(id: MonkeyId): MonkeyArt {
  const facets = MONKEY_FACETS[id].split("|").map((facet) => {
    const corners = facet.split(" ");
    const color = corners.pop()!;
    return { color, corners: corners.map(Number), path: `<path d="M${corners.join(" ")}z"` };
  });
  // Every face fills its square, whatever its shape.
  const xs = facets.flatMap(({ corners }) => corners.filter((_, index) => index % 2 === 0));
  const ys = facets.flatMap(({ corners }) => corners.filter((_, index) => index % 2 === 1));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const size = Math.max(width, height) + 8;
  const originX = left - (size - width) / 2;
  const originY = top - (size - height) / 2;
  const viewBox = `${originX} ${originY} ${size} ${size}`;

  const bands = Array.from({ length: LIGHT_BANDS }, () => "");
  for (const { corners, path } of facets) {
    const depth =
      (corners.reduce((sum, value) => sum + value, 0) / 3 - originX - originY) / (2 * size);
    bands[Math.floor(depth * LIGHT_BANDS)] += `${path}/>`;
  }
  const { x, y, color } = MONKEY_EYES[id];
  const eye = (center: number) =>
    `<path d="M${center - 14} ${y}l7-16h14l7 16l-7 16h-14z" fill="${color}"/>`;
  return {
    face: svg(
      viewBox,
      `<g stroke-width="3" stroke-linejoin="round">${facets
        .map((facet) => `${facet.path} fill="#${facet.color}" stroke="#${facet.color}"/>`)
        .join("")}</g>`,
    ),
    eyes: svg(viewBox, eye(224 - x) + eye(224 + x)),
    eyeLine: `${((y - originY) / size) * 100}%`,
    light: bands
      .filter((band) => band !== "")
      .map((band) =>
        svg(
          viewBox,
          `<g fill="#ffe9b0" stroke="#ffe9b0" stroke-width="3" stroke-linejoin="round">${band}</g>`,
        ),
      ),
  };
}

const drawn = new Map<MonkeyId, MonkeyArt>();

export function monkeyArt(id: MonkeyId): MonkeyArt {
  let art = drawn.get(id);
  if (!art) {
    art = drawMonkey(id);
    drawn.set(id, art);
  }
  return art;
}
