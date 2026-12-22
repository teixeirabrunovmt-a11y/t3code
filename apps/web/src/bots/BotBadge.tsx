import type { ThreadGroup } from "@t3tools/contracts";

import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { cn } from "../lib/utils";
import { nameInitial, SPACE_COLOR_CLASS_NAMES } from "../spaces/SpaceBadge";
import type { SpaceColor } from "../spaces/spacesStore";
import { findBotForThreadGroup, useBotsStore, type Bot } from "./botsStore";

const DISC_CLASS_NAMES: Record<SpaceColor, string> = {
  red: "bg-red-300",
  orange: "bg-orange-300",
  amber: "bg-amber-300",
  green: "bg-green-300",
  teal: "bg-teal-300",
  blue: "bg-blue-300",
  violet: "bg-violet-300",
  pink: "bg-pink-300",
};

const SIZE_CLASS_NAMES = {
  sm: { box: "size-5", letter: "text-2xs", onDisc: "text-xs", bare: "text-sm" },
  lg: { box: "size-7", letter: "text-sm", onDisc: "text-base", bare: "text-xl" },
  xl: { box: "size-14", letter: "text-2xl", onDisc: "text-3xl", bare: "text-4xl" },
} as const;

const isEmoji = (text: string) => /\p{Extended_Pictographic}/u.test(text);

/** The name beside a badge: without a leading emoji that the badge already shows. */
export function botLabel(bot: Pick<Bot, "name" | "emoji">): string {
  const initial = nameInitial(bot.name);
  if (!isEmoji(initial) || (bot.emoji !== null && bot.emoji !== initial)) return bot.name;
  return bot.name.trim().slice(initial.length).trim() || bot.name;
}

/** A bot's face: its emoji, or the first letter of its name. */
export function BotBadge({
  bot,
  size = "sm",
}: {
  bot: Pick<Bot, "name" | "color" | "emoji" | "disc">;
  size?: keyof typeof SIZE_CLASS_NAMES;
}) {
  const initial = nameInitial(bot.name);
  const emoji = bot.emoji ?? (isEmoji(initial) ? initial : null);
  const classNames = SIZE_CLASS_NAMES[size];
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full leading-none select-none",
        classNames.box,
        emoji === null
          ? ["font-semibold", classNames.letter, SPACE_COLOR_CLASS_NAMES[bot.color].badge]
          : bot.disc
            ? [classNames.onDisc, DISC_CLASS_NAMES[bot.color]]
            : classNames.bare,
      )}
    >
      {emoji ?? initial}
    </span>
  );
}

/** Marks a bot's thread in the lists; nothing for any other thread. */
export function ThreadBotBadge({ group }: { group: ThreadGroup | null | undefined }) {
  const bot = useBotsStore((state) => findBotForThreadGroup(state.bots, group));
  if (!bot) return null;
  return (
    <SharedTooltipTrigger
      render={<span role="img" aria-label={bot.name} className="shrink-0" />}
      label={bot.name}
    >
      <BotBadge bot={bot} />
    </SharedTooltipTrigger>
  );
}
