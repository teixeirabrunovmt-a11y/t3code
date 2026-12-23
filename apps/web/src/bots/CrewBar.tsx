import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";

import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { cn } from "../lib/utils";
import { crewOf } from "../spaces/inbox";
import { SIGNAL_CLASS_NAME } from "../spaces/SignalMarks";
import { SIGNAL_LABEL } from "../spaces/threadSignal";
import { useQuietThreadShell, useQuietThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { useUiStateStore } from "../uiStateStore";
import { BotBadge } from "./BotBadge";
import { findBotForThreadGroup, useBotsStore, type Bot } from "./botsStore";

/** On a captain's conversation and on its crew's threads: the way between them. */
export function CrewBar({ threadRef }: { threadRef: ScopedThreadRef | null }) {
  const group = useQuietThreadShell(threadRef)?.group;
  const bot = useBotsStore((state) => findBotForThreadGroup(state.bots, group));
  return bot && bot.home !== null && threadRef !== null ? (
    <Crew bot={bot} home={bot.home} current={scopedThreadKey(threadRef)} />
  ) : null;
}

function Crew({ bot, home, current }: { bot: Bot; home: ScopedThreadRef; current: string }) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const shells = useQuietThreadShells();
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const crew = crewOf(bot, shells, lastVisitedAtById);
  const atHome = scopedThreadKey(home) === current;
  if (atHome && crew.length === 0) return null;
  const open = (ref: ScopedThreadRef) =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
  return (
    <nav
      aria-label={gt`Crew of ${{ captain: bot.name }}`}
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-background px-3 py-1 sm:px-5"
    >
      <Button
        size="xs"
        variant={atHome ? "secondary" : "ghost"}
        aria-current={atHome ? "page" : undefined}
        className="shrink-0"
        onClick={() => open(home)}
      >
        <BotBadge bot={bot} />
        {bot.name}
      </Button>
      <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
      {crew.map(({ thread, signal }) => {
        const ref = scopeThreadRef(thread.environmentId, thread.id);
        const here = scopedThreadKey(ref) === current;
        return (
          <SharedTooltipTrigger
            key={scopedThreadKey(ref)}
            render={
              <Button
                size="xs"
                variant={here ? "secondary" : "ghost"}
                aria-current={here ? "page" : undefined}
                className="min-w-0 max-w-52 shrink-0"
                onClick={() => open(ref)}
              />
            }
            label={thread.title}
          >
            {signal ? (
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  SIGNAL_CLASS_NAME[signal],
                  signal === "working" && "motion-safe:animate-pulse",
                )}
              />
            ) : null}
            <span className="truncate">{thread.title}</span>
            {signal ? <span className="sr-only">{m(SIGNAL_LABEL[signal])}</span> : null}
          </SharedTooltipTrigger>
        );
      })}
    </nav>
  );
}
