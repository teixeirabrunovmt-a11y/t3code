import type { SpaceColor } from "../spaces/spacesStore";

/**
 * A captain's face: a low-poly helmet, modelled in 3D so it can turn its head. The eyes and the
 * pose tell its state. `lively` looks around and blinks, so keep it for one large face at a time.
 */
export type CaptainMotion = "still" | "lively" | "working" | "attention" | "done" | "sleeping";

type Vec = readonly [number, number, number];
interface Facet {
  readonly corners: readonly Vec[];
  readonly color: Vec;
  /** Pulls a facet that lies on the shell in front of it. */
  readonly lift: number;
  readonly material: "matte" | "gloss" | "light";
  readonly twoSided?: boolean;
}
export interface HelmetPolygon {
  /** In a square of 100 units. */
  readonly points: readonly (readonly [number, number])[];
  readonly fill: string;
  readonly glows: boolean;
}

/** Red, green and blue of the shell, then of the crest and the eyes. */
const PAINT: Record<SpaceColor, readonly [Vec, Vec]> = {
  teal: [
    [70, 98, 118],
    [150, 248, 232],
  ],
  blue: [
    [72, 104, 158],
    [156, 210, 255],
  ],
  violet: [
    [98, 88, 152],
    [206, 186, 255],
  ],
  pink: [
    [142, 80, 118],
    [255, 184, 222],
  ],
  green: [
    [70, 118, 94],
    [172, 246, 196],
  ],
  orange: [
    [148, 98, 72],
    [255, 208, 168],
  ],
  red: [
    [144, 76, 80],
    [255, 190, 184],
  ],
  amber: [
    [134, 112, 70],
    [255, 228, 164],
  ],
};
const VISOR: Vec = [11, 20, 28];
const CALLING: Vec = [255, 158, 134];
const SHADE: Vec = [14, 18, 48];
const SKY: Vec = [150, 190, 255];
const ASLEEP: Vec = [30, 34, 48];

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: Vec, b: Vec, share: number): Vec => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];
const unit = (a: Vec): Vec => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
function normalOf(corners: readonly Vec[]): Vec {
  const a = minus(corners[1]!, corners[0]!);
  const b = minus(corners[2]!, corners[0]!);
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function centerOf(corners: readonly Vec[]): Vec {
  const sum = corners.reduce<Vec>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
  return [sum[0] / corners.length, sum[1] / corners.length, sum[2] / corners.length];
}
const KEY_LIGHT = unit([-0.55, 0.75, 0.75]);
const FILL_LIGHT = unit([0.8, -0.1, 0.5]);
const GLOSS_LIGHT = unit([-0.5, 0.75, 0.55]);

/** A point of the helmet by its angles, `out` times as far from the center. */
function onShell(across: number, up: number, out = 1): Vec {
  const flat = Math.cos(radians(up)) ** 0.95;
  const height = Math.sign(up) * Math.abs(Math.sin(radians(up))) ** 0.95 * 1.08;
  const x = 0.86 * flat * Math.sin(radians(across));
  const z = 0.98 * flat * Math.cos(radians(across));
  // The jaw narrows to a chin that comes forward.
  const jaw = height < -0.1 ? 1 + 0.52 * (height + 0.1) : 1;
  const chin = height < -0.3 && z > 0 ? 0.12 : 0;
  return [x * jaw * out, height * out, (z * (height < 0 ? 1 + 0.1 * height : 1) + chin) * out];
}

/** Two triangles for each cell of a grid; `flips` says which way a cell is cut. */
function triangles(
  rows: number,
  columns: number,
  corner: (row: number, column: number) => Vec,
  flips: (row: number, column: number) => boolean,
): Vec[][] {
  const result: Vec[][] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [a, b] = [corner(row, column), corner(row, column + 1)];
      const [c, d] = [corner(row + 1, column), corner(row + 1, column + 1)];
      result.push(
        ...(flips(row, column)
          ? [
              [a, b, d],
              [a, d, c],
            ]
          : [
              [a, b, c],
              [b, d, c],
            ]),
      );
    }
  }
  return result
    .filter((corners) => Math.hypot(...normalOf(corners)) > 1e-5)
    .map((corners) =>
      dot(normalOf(corners), centerOf(corners)) < 0 ? corners.toReversed() : corners,
    );
}

function buildHelmet([shell, light]: readonly [Vec, Vec]): readonly Facet[] {
  const rows = 8;
  const around = 12;
  const body = triangles(
    rows,
    around,
    (row, column) =>
      onShell(((column + (row % 2) / 2) * 360) / around - 180, -90 + (180 * row) / rows),
    (row) => row % 2 === 1,
  );
  const checkered = (row: number, column: number) => (row + column) % 2 === 0;
  const slit = triangles(
    2,
    8,
    (row, column) => {
      const width = 66 - 10 * Math.abs(row - 1);
      return onShell(-width + (width * column) / 4, -3 + 12 * row, 1.05);
    },
    checkered,
  );
  const nose = triangles(
    3,
    2,
    (row, column) => {
      const width = 9 + (4 * row) / 3;
      return onShell(-width + width * column, -52 + (50 * row) / 3, 1.045);
    },
    checkered,
  );
  const ridge: readonly (readonly [Vec, Vec, Vec])[] = [
    [
      [0.05, 0.86, 0.62],
      [0, 1.36, 0.1],
      [0.05, 1.02, 0.1],
    ],
    [
      [0.05, 1.02, 0.1],
      [0, 1.36, 0.1],
      [0.05, 1.2, -0.62],
    ],
    [
      [0.05, 1.02, 0.1],
      [0, 1.2, -0.62],
      [0.05, 0.78, -0.72],
    ],
  ];
  const crest = ridge.flatMap((corners) => [corners, corners.map(([x, y, z]): Vec => [-x, y, z])]);
  return [
    ...body.map((corners): Facet => ({ corners, color: shell, lift: 0, material: "matte" })),
    ...slit.map((corners): Facet => ({ corners, color: VISOR, lift: 0.5, material: "gloss" })),
    ...nose.map((corners): Facet => ({ corners, color: VISOR, lift: 0.45, material: "gloss" })),
    ...crest.map((corners): Facet => ({
      corners,
      color: mix(light, shell, 0.25),
      lift: 0.1,
      material: "matte",
      twoSided: true,
    })),
  ];
}

const EYE_ACROSS = 23;
const EYE_UP = 9;

function eyeShapes(motion: CaptainMotion, seconds: number, grow: number) {
  const width = 11 * grow;
  const height = 4.8 * grow;
  if (motion === "working") {
    const middle = Math.sin(seconds * 2.6) * 18;
    const half = 13 * grow;
    const tall = 2.6 * grow;
    return [
      [
        [middle - half, EYE_UP - tall],
        [middle + half, EYE_UP - tall],
        [middle + half + 3, EYE_UP],
        [middle + half, EYE_UP + tall],
        [middle - half, EYE_UP + tall],
        [middle - half - 3, EYE_UP],
      ],
    ] as const;
  }
  const blinks = motion === "lively" && seconds % 4.4 > 4.27;
  return [-EYE_ACROSS, EYE_ACROSS].flatMap((x): (readonly (readonly [number, number])[])[] => {
    if (motion === "sleeping" || blinks) {
      return [
        [
          [x - width, EYE_UP - 1.5],
          [x + width, EYE_UP - 1.5],
          [x + width, EYE_UP + 1.5],
          [x - width, EYE_UP + 1.5],
        ],
      ];
    }
    if (motion === "done") {
      const base = EYE_UP - height;
      return [-1, 1].map((side) => [
        [x + side * width, base],
        [x + side * width * 0.4, base],
        [x, EYE_UP + height * 0.2],
        [x, EYE_UP + height * 1.3],
      ]);
    }
    const open = motion === "attention" ? 1.25 : 1;
    const [w, h] = [width * open, height * open];
    return [
      [
        [x - w, EYE_UP],
        [x - w / 2, EYE_UP - h],
        [x + w / 2, EYE_UP - h],
        [x + w, EYE_UP],
        [x + w / 2, EYE_UP + h],
        [x - w / 2, EYE_UP + h],
      ],
    ];
  });
}

/** How far the head turns, bows and tilts, in degrees. */
function poseAt(motion: CaptainMotion, seconds: number): Vec {
  switch (motion) {
    case "still":
      return [-18, 4, 0];
    case "lively":
      return [-18 + Math.sin(seconds * 0.55) * 14, 4, 0];
    case "working":
      return [Math.sin(seconds * 1.3) * 24, 9, 0];
    case "attention":
      return [0, -3 - Math.max(0, Math.sin(seconds * 5)) * 4, Math.sin(seconds * 2.4) * 7];
    case "done":
      // Two nods, then it rests.
      return [-10, seconds < DONE_SECONDS ? Math.max(0, Math.sin(seconds * 8)) * 12 : 0, 0];
    case "sleeping":
      return [14, 20, 8];
  }
}

const DONE_SECONDS = 1.6;

/** Whether the face still moves at this time. */
export function movesAt(motion: CaptainMotion, seconds: number): boolean {
  return (
    motion === "lively" ||
    motion === "working" ||
    motion === "attention" ||
    (motion === "done" && seconds < DONE_SECONDS)
  );
}

function litColor(facet: Facet, normal: Vec, asleep: boolean): string {
  let { color } = facet;
  if (facet.material !== "light") {
    const level =
      0.34 +
      0.8 * Math.max(0, dot(normal, KEY_LIGHT)) +
      0.14 * Math.max(0, dot(normal, FILL_LIGHT));
    color =
      level < 1
        ? mix(mix(color, SHADE, 0.8), color, level)
        : mix(color, [255, 255, 255], (level - 1) * 2);
    color = mix(color, SKY, 0.42 * (1 - normal[2]) ** 2.5);
    if (facet.material === "gloss") {
      color = mix(color, SKY, 0.5 * Math.max(0, dot(normal, GLOSS_LIGHT)) ** 9);
    }
  }
  if (asleep) color = mix(color, ASLEEP, 0.38);
  return `rgb(${color.map((part) => Math.round(Math.min(255, Math.max(0, part)))).join(" ")})`;
}

const helmets = new Map<string, readonly Facet[]>();

/** The face at one moment, back to front. `small` opens the eyes and
 * brightens the metal for a face the size of an icon. */
export function helmetPolygons(
  color: SpaceColor,
  motion: CaptainMotion,
  seconds: number,
  small: boolean,
): readonly HelmetPolygon[] {
  const key = `${color}:${small}`;
  let helmet = helmets.get(key);
  if (!helmet) {
    const [shell, light] = PAINT[color];
    // Dark metal sinks into a dark sidebar at this size.
    helmet = buildHelmet([small ? mix(shell, light, 0.36) : shell, light]);
    helmets.set(key, helmet);
  }
  const eyes = eyeShapes(motion, seconds, small ? 1.35 : 1).map((shape): Facet => ({
    corners: shape.map(([across, up]) => onShell(across, up, 1.1)),
    color: motion === "attention" ? CALLING : PAINT[color][1],
    lift: 0.9,
    material: "light",
    twoSided: true,
  }));
  const [yaw, pitch, roll] = poseAt(motion, seconds).map(radians) as [number, number, number];
  const turn = ([x, y, z]: Vec): Vec => {
    const side = x * Math.cos(yaw) + z * Math.sin(yaw);
    const depth = z * Math.cos(yaw) - x * Math.sin(yaw);
    const height = y * Math.cos(pitch) - depth * Math.sin(pitch);
    return [
      side * Math.cos(roll) - height * Math.sin(roll),
      side * Math.sin(roll) + height * Math.cos(roll),
      depth * Math.cos(pitch) + y * Math.sin(pitch),
    ];
  };
  return [...helmet, ...eyes]
    .flatMap((facet) => {
      const corners = facet.corners.map(turn);
      const facing = unit(normalOf(corners));
      if (facing[2] <= 0.01 && !facet.twoSided) return [];
      const normal: Vec = facing[2] < 0 ? [-facing[0], -facing[1], -facing[2]] : facing;
      return [{ facet, corners, normal, near: centerOf(corners)[2] + facet.lift }];
    })
    .toSorted((a, b) => a.near - b.near)
    .map(({ facet, corners, normal }) => ({
      points: corners.map(([x, y, z]) => {
        const scale = 38 * (1 + z * 0.09);
        return [50 + x * scale, 50 - (y - 0.13) * scale] as const;
      }),
      fill: litColor(facet, normal, motion === "sleeping"),
      glows: facet.material === "light" && motion !== "sleeping",
    }));
}

const drawn = new Map<string, string>();

/** The face at rest, as an image: a long thread list repeats it. */
export function helmetImage(color: SpaceColor, motion: CaptainMotion, small: boolean): string {
  const key = `${color}:${motion}:${small}`;
  let image = drawn.get(key);
  if (image === undefined) {
    // A nod ends upright, and the other states read best a moment in.
    const polygons = helmetPolygons(color, motion, motion === "done" ? DONE_SECONDS : 0, small);
    const body = polygons
      .map(({ points, fill }) => {
        const path = points
          .map((point) => point.map((part) => part.toFixed(1)).join(" "))
          .join("L");
        return `<path d="M${path}z" fill="${fill}" stroke="${fill}"/>`;
      })
      .join("");
    image = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g stroke-width=".5" stroke-linejoin="round">${body}</g></svg>`,
    )}`;
    drawn.set(key, image);
  }
  return image;
}

export function paintHelmet(
  context: CanvasRenderingContext2D,
  polygons: readonly HelmetPolygon[],
): void {
  const size = context.canvas.width;
  context.setTransform(size / 100, 0, 0, size / 100, 0, 0);
  context.clearRect(0, 0, 100, 100);
  context.lineWidth = 0.5;
  context.lineJoin = "round";
  for (const { points, fill, glows } of polygons) {
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.closePath();
    context.fillStyle = fill;
    context.strokeStyle = fill;
    context.shadowColor = fill;
    context.shadowBlur = glows ? size * 0.06 : 0;
    context.fill();
    context.stroke();
  }
}
