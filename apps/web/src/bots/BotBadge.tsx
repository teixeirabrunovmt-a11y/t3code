import type { ThreadGroup } from "@t3tools/contracts";

import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { cn } from "../lib/utils";
import type { CaptainMotion } from "./captainHelmet";
import { CaptainMark } from "./CaptainMark";
import { findBotForThreadGroup, useBotsStore, type Bot } from "./botsStore";

const SIZES = {
  sm: { className: "size-5", pixels: 20 },
  lg: { className: "size-7", pixels: 28 },
  xl: { className: "size-14", pixels: 56 },
} as const;

export function BotBadge({
  bot,
  size = "sm",
  motion = "still",
}: {
  bot: Pick<Bot, "color">;
  size?: keyof typeof SIZES;
  motion?: CaptainMotion;
}) {
  return (
    <span aria-hidden className={cn("block shrink-0 select-none", SIZES[size].className)}>
      <CaptainMark color={bot.color} motion={motion} pixels={SIZES[size].pixels} />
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
