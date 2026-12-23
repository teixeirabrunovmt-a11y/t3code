import { LayersIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import type { Space, SpaceColor } from "./spacesStore";

export const SPACE_COLOR_CLASS_NAMES: Record<
  SpaceColor,
  { readonly badge: string; readonly ring: string; readonly swatch: string }
> = {
  red: {
    badge: "bg-red-500/15 text-red-600 dark:text-red-400",
    ring: "ring-red-500",
    swatch: "bg-red-500",
  },
  orange: {
    badge: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
    ring: "ring-orange-500",
    swatch: "bg-orange-500",
  },
  amber: {
    badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    ring: "ring-amber-500",
    swatch: "bg-amber-500",
  },
  green: {
    badge: "bg-green-500/15 text-green-600 dark:text-green-400",
    ring: "ring-green-500",
    swatch: "bg-green-500",
  },
  teal: {
    badge: "bg-teal-500/15 text-teal-600 dark:text-teal-400",
    ring: "ring-teal-500",
    swatch: "bg-teal-500",
  },
  blue: {
    badge: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
    ring: "ring-blue-500",
    swatch: "bg-blue-500",
  },
  violet: {
    badge: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
    ring: "ring-violet-500",
    swatch: "bg-violet-500",
  },
  pink: {
    badge: "bg-pink-500/15 text-pink-600 dark:text-pink-400",
    ring: "ring-pink-500",
    swatch: "bg-pink-500",
  },
};

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first character, so a name that starts with an emoji shows the emoji. */
function nameInitial(name: string): string {
  const [first] = graphemes.segment(name.trim());
  return first?.segment.toUpperCase() ?? "";
}

/** The name beside the mark, without the emoji the mark already shows. */
export function nameBesideMark(name: string): string {
  const trimmed = name.trim();
  const [first] = graphemes.segment(trimmed);
  if (!first || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(first.segment))
    return name;
  return trimmed.slice(first.segment.length).trim();
}

/** A space's round mark, or the "all projects" mark for `null`. */
export function SpaceBadge({ space, active = false }: { space: Space | null; active?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold transition-shadow duration-150",
        space === null
          ? "text-sidebar-muted-foreground"
          : SPACE_COLOR_CLASS_NAMES[space.color].badge,
        active && "ring-2 ring-inset",
        active &&
          (space === null
            ? "text-sidebar-foreground ring-sidebar-foreground/80"
            : SPACE_COLOR_CLASS_NAMES[space.color].ring),
      )}
    >
      {space === null ? <LayersIcon className="size-3.5" /> : nameInitial(space.name)}
    </span>
  );
}
