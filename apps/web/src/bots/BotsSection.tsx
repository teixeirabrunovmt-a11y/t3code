import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT, useMessages } from "gt-react";
import { PlusIcon } from "lucide-react";
import { memo, type MouseEvent as ReactMouseEvent } from "react";

import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { contextMenuSourceOf } from "../contextMenuSource";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { openThreads, signalForUser } from "../spaces/inbox";
import { SIGNAL_CLASS_NAME } from "../spaces/SignalMarks";
import { SIGNAL_LABEL, summarizeSignals, type ThreadSignal } from "../spaces/threadSignal";
import { useUiStateStore } from "../uiStateStore";
import { BotBadge } from "./BotBadge";
import { BotDialog } from "./BotDialog";
import { BotMemoryDialog } from "./BotMemoryDialog";
import type { CaptainMotion } from "./captainHelmet";
import {
  BOT_DRAG_TYPE,
  botsForGroups,
  findBotForThreadGroup,
  isBotInGroup,
  newCaptainDraft,
  setBotInGroup,
  useBotsStore,
  type Bot,
} from "./botsStore";

const FACE_BUTTON_CLASS_NAME =
  "relative shrink-0 cursor-pointer rounded-full outline-none hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

const SIGNAL_MOTION = {
  attention: "attention",
  failed: "attention",
  done: "done",
  working: "working",
} as const satisfies Record<ThreadSignal, CaptainMotion>;

/** `group` is where to start a captain that has no project yet. */
export type StartBot = (bot: Bot, group: SidebarProjectSnapshot | null) => void;

/** The menu of a bot; `group` is set where it opens from a project's bot. */
function useBotMenu(onStart: StartBot) {
  const gt = useGT();
  const setEditor = useBotsStore((state) => state.setEditor);
  const updateBot = useBotsStore((state) => state.updateBot);
  const deleteBot = useBotsStore((state) => state.deleteBot);
  const setBotHome = useBotsStore((state) => state.setBotHome);
  return async (
    bot: Bot,
    group: SidebarProjectSnapshot | null,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const api = readLocalApi();
    if (!api) return;
    const clicked = await api.contextMenu.show(
      [
        { id: "edit" as const, label: gt`Edit captain` },
        { id: "memory" as const, label: gt`Notes` },
        ...(bot.home === null
          ? []
          : [{ id: "restart" as const, label: gt`Start a new conversation` }]),
        ...(group === null
          ? [
              {
                id: "delete" as const,
                label: gt`Delete captain`,
                destructive: true,
                separatorBefore: true,
              },
            ]
          : [
              {
                id: "remove" as const,
                label: gt`Remove from project`,
                separatorBefore: true,
              },
            ]),
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (clicked === "restart") {
      setBotHome(bot.id, null);
      onStart({ ...bot, home: null }, group);
    } else if (clicked === "edit" || clicked === "memory") {
      setEditor({ kind: clicked, botId: bot.id });
    } else if (clicked === "remove" && group !== null) updateBot(setBotInGroup(bot, group, false));
    else if (clicked === "delete") {
      const confirmed = await api.dialogs.confirm(
        gt`Delete the captain "${{ name: bot.name }}"? Its threads and notes file stay.`,
        { variant: "destructive" },
      );
      if (confirmed) deleteBot(bot.id);
    }
  };
}

const MAX_FOLDER_BOTS = 3;

/** The captains of a project, on its folder's line. A click opens the captain's conversation. */
export function FolderBots({
  group,
  onStart,
}: {
  group: SidebarProjectSnapshot;
  onStart: StartBot;
}) {
  const gt = useGT();
  const bots = useGroupBots(group);
  const showMenu = useBotMenu(onStart);
  const shown = bots.length > MAX_FOLDER_BOTS ? bots.slice(0, MAX_FOLDER_BOTS - 1) : bots;
  const rest = bots.slice(shown.length);
  const showRest = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const clicked = await readLocalApi()?.contextMenu.show(
      rest.map((bot) => ({ id: bot.id, label: bot.name })),
      { x: box.left, y: box.bottom },
      contextMenuSourceOf(event),
    );
    const bot = rest.find((candidate) => candidate.id === clicked);
    if (bot) onStart(bot, group);
  };
  return (
    <>
      {shown.map((bot) => (
        <SharedTooltipTrigger
          key={bot.id}
          render={
            <button
              type="button"
              aria-label={gt`Talk to ${{ captain: bot.name }}`}
              onClick={() => onStart(bot, group)}
              onContextMenu={(event) => void showMenu(bot, group, event)}
              className={FACE_BUTTON_CLASS_NAME}
            />
          }
          label={gt`Talk to ${{ captain: bot.name }}`}
        >
          <BotBadge bot={bot} />
        </SharedTooltipTrigger>
      ))}
      {rest.length > 0 ? (
        <button
          type="button"
          aria-label={gt`More captains in ${{ project: group.displayName }}`}
          onClick={(event) => void showRest(event)}
          className={cn(
            FACE_BUTTON_CLASS_NAME,
            "grid size-5 place-items-center text-2xs text-sidebar-muted-foreground tabular-nums",
          )}
        >
          +{rest.length}
        </button>
      ) : null}
    </>
  );
}

function useGroupBots(group: SidebarProjectSnapshot): readonly Bot[] {
  return useBotsStore((state) => state.bots).filter((bot) => isBotInGroup(bot, group));
}

/** How many faces `FolderBots` draws, so the folder's name can leave them room. */
export function useFolderBotCount(group: SidebarProjectSnapshot): number {
  return Math.min(useGroupBots(group).length, MAX_FOLDER_BOTS);
}

/** A row with every captain of the listed projects, above the thread list. */
export const BotsSection = memo(function BotsSection({
  groups,
  allGroups,
  threads,
  delegatedUnderParent,
  onStart,
}: {
  /** The projects of the active space. */
  groups: readonly SidebarProjectSnapshot[];
  allGroups: readonly SidebarProjectSnapshot[];
  threads: readonly EnvironmentThreadShell[];
  delegatedUnderParent: ReadonlySet<string>;
  onStart: StartBot;
}) {
  const gt = useGT();
  const m = useMessages();
  const allBots = useBotsStore((state) => state.bots);
  const editor = useBotsStore((state) => state.editor);
  const createBot = useBotsStore((state) => state.createBot);
  const updateBot = useBotsStore((state) => state.updateBot);
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const showMenu = useBotMenu(onStart);
  const bots = botsForGroups(allBots, groups);
  const open = openThreads({ threads, delegatedUnderParent, lastVisitedAtById });
  const editedBot = editor === null ? undefined : allBots.find((bot) => bot.id === editor.botId);

  const pickGroup = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    // With one project in sight there is nothing to choose.
    if (groups.length <= 1) return groups[0];
    const box = event.currentTarget.getBoundingClientRect();
    const clicked = await readLocalApi()?.contextMenu.show(
      groups.map((group) => ({ id: group.projectKey, label: group.displayName })),
      { x: box.left, y: box.bottom },
      contextMenuSourceOf(event),
    );
    return groups.find((candidate) => candidate.projectKey === clicked);
  };

  const start = async (bot: Bot, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (bot.projectKeys.length > 0 || bot.home !== null) {
      onStart(bot, null);
      return;
    }
    const group = await pickGroup(event);
    if (!group) return;
    const placed = setBotInGroup(bot, group, true);
    updateBot(placed);
    onStart(placed, group);
  };

  const create = async (event: ReactMouseEvent<HTMLButtonElement>) => {
    const group = await pickGroup(event);
    if (!group) return;
    const name = gt`${{ project: group.displayName }} captain`;
    const keys = group.memberProjects.map((member) => member.physicalProjectKey);
    onStart(createBot(newCaptainDraft(allBots, name, keys)), group);
  };

  return (
    <section
      aria-label={gt`Captains`}
      className="mt-1 flex flex-wrap items-center gap-2 px-(--sidebar-row-content-inset) py-1"
    >
      {bots.map((bot) => {
        const botThreads = open.filter((thread) => findBotForThreadGroup([bot], thread.group));
        const now = new Date().toISOString();
        const summary = summarizeSignals(
          botThreads.map((thread) => signalForUser(allBots, thread, now)),
        );
        const signal = summary.tone ?? (summary.working ? "working" : null);
        const motion = signal
          ? SIGNAL_MOTION[signal]
          : botThreads.length > 0
            ? "still"
            : "sleeping";
        return (
          <SharedTooltipTrigger
            key={bot.id}
            render={
              <button
                type="button"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData(BOT_DRAG_TYPE, bot.id);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={(event) => void start(bot, event)}
                onContextMenu={(event) => void showMenu(bot, null, event)}
                className={FACE_BUTTON_CLASS_NAME}
              />
            }
            label={bot.name}
          >
            <BotBadge bot={bot} size="lg" motion={motion} />
            <span className="sr-only">{bot.name}</span>
            {signal ? (
              <span
                className={cn(
                  "absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-sidebar",
                  SIGNAL_CLASS_NAME[signal],
                )}
              >
                <span className="sr-only">{m(SIGNAL_LABEL[signal])}</span>
              </span>
            ) : null}
          </SharedTooltipTrigger>
        );
      })}
      <SharedTooltipTrigger
        render={
          <Button
            size={bots.length === 0 ? "xs" : "icon-xs"}
            variant="ghost-muted"
            aria-label={gt`New captain`}
            onClick={(event) => void create(event)}
          />
        }
        label={gt`New captain`}
        disabled={bots.length === 0}
      >
        <PlusIcon aria-hidden />
        {bots.length === 0 ? gt`New captain` : null}
      </SharedTooltipTrigger>
      {editor === null || !editedBot ? null : editor.kind === "edit" ? (
        <BotDialog key={editedBot.id} bot={editedBot} groups={allGroups} />
      ) : (
        <BotMemoryDialog key={editedBot.id} bot={editedBot} groups={allGroups} />
      )}
    </section>
  );
});
