import type { ThreadGroup } from "@t3tools/contracts";

import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { cn } from "../lib/utils";
import { findBotForThreadGroup, useBotsStore, type Bot } from "./botsStore";
import { MonkeyFace, type MonkeyMotion } from "./MonkeyFace";

const SIZE_CLASS_NAMES = { sm: "size-5", lg: "size-7", xl: "size-14" } as const;

export function BotBadge({
  bot,
  size = "sm",
  motion = "still",
}: {
  bot: Pick<Bot, "monkey">;
  size?: keyof typeof SIZE_CLASS_NAMES;
  motion?: MonkeyMotion;
}) {
  return (
    <span aria-hidden className={cn("block shrink-0 select-none", SIZE_CLASS_NAMES[size])}>
      <MonkeyFace monkey={bot.monkey} motion={motion} />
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
