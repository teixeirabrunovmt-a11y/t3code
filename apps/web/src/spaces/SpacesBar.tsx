import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT, useMessages } from "gt-react";
import { PlusIcon } from "lucide-react";
import { memo, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";

import { contextMenuSourceOf } from "../contextMenuSource";
import { resolveSidebarFolderDot } from "../components/Sidebar.logic";
import { FOLDER_DOT_CLASS_NAME, FOLDER_DOT_LABEL } from "../components/sidebar/folderDot";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useStableCallback } from "../hooks/useStableCallback";
import { isTerminalFocused } from "../lib/terminalFocus";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { useUiStateStore } from "../uiStateStore";
import { openThreads } from "./inbox";
import { SpaceBadge } from "./SpaceBadge";
import { SpaceDialog } from "./SpaceDialog";
import {
  adjacentSpaceId,
  groupsInSpace,
  scopedKeysOfGroups,
  useSpacesStore,
  type Space,
} from "./spacesStore";

type SpaceDot = ReturnType<typeof resolveSidebarFolderDot>;

const SWIPE_DISTANCE = 60;
/** Trackpads keep sending wheel events after the fingers lift; one swipe moves one space. */
const SWIPE_QUIET_MS = 160;

/** The most urgent status among each space's open threads, keyed by space id (`null` is all). */
function resolveSpaceDots(input: {
  readonly spaces: readonly Space[];
  readonly groups: readonly SidebarProjectSnapshot[];
  readonly threads: readonly EnvironmentThreadShell[];
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly lastVisitedAtById: Readonly<Record<string, string>>;
}): ReadonlyMap<string | null, SpaceDot> {
  const open = openThreads(input);
  const dots = new Map<string | null, SpaceDot>([[null, resolveSidebarFolderDot(open)]]);
  for (const space of input.spaces) {
    const keys = scopedKeysOfGroups(groupsInSpace(input.groups, space));
    dots.set(
      space.id,
      resolveSidebarFolderDot(
        open.filter((thread) => keys.has(`${thread.environmentId}:${thread.projectId}`)),
      ),
    );
  }
  return dots;
}

function SpaceButton(props: {
  space: Space | null;
  label: string;
  shortcut: string | null;
  active: boolean;
  dot: SpaceDot;
  onSelect: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  const m = useMessages();
  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          aria-pressed={props.active}
          onClick={props.onSelect}
          onContextMenu={props.onContextMenu}
          className="relative cursor-pointer rounded-full outline-none hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        />
      }
      label={props.shortcut === null ? props.label : `${props.label} (${props.shortcut})`}
    >
      <SpaceBadge space={props.space} active={props.active} />
      <span className="sr-only">{props.label}</span>
      {props.dot !== null && !props.active ? (
        <span
          className={cn(
            "absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-sidebar",
            FOLDER_DOT_CLASS_NAME[props.dot],
          )}
        >
          <span className="sr-only">{m(FOLDER_DOT_LABEL[props.dot])}</span>
        </span>
      ) : null}
    </SharedTooltipTrigger>
  );
}

function animateSpaceName(pill: HTMLElement | null) {
  pill?.animate(
    [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
    { duration: 1000, easing: "ease-out", fill: "both" },
  );
}

/** Switches the sidebar between spaces: named sets of projects. */
export const SpacesBar = memo(function SpacesBar({
  groups,
  threads,
  delegatedUnderParent,
  onSelectSpace,
}: {
  groups: readonly SidebarProjectSnapshot[];
  threads: readonly EnvironmentThreadShell[];
  delegatedUnderParent: ReadonlySet<string>;
  onSelectSpace: (id: string | null) => void;
}) {
  const gt = useGT();
  const spaces = useSpacesStore((state) => state.spaces);
  const activeSpaceId = useSpacesStore((state) => state.activeSpaceId);
  const inboxOpen = useSpacesStore((state) => state.inboxOpen);
  const editor = useSpacesStore((state) => state.editor);
  const setEditor = useSpacesStore((state) => state.setEditor);
  const moveSpace = useSpacesStore((state) => state.moveSpace);
  const deleteSpace = useSpacesStore((state) => state.deleteSpace);
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  // Counts switches, so each one restarts the name's animation and the first render shows none.
  const [announced, setAnnounced] = useState({ id: activeSpaceId, count: 0 });
  if (announced.id !== activeSpaceId) {
    setAnnounced({ id: activeSpaceId, count: announced.count + 1 });
  }
  const dots = resolveSpaceDots({
    spaces,
    groups,
    threads,
    delegatedUnderParent,
    lastVisitedAtById,
  });
  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? null;
  const allLabel = gt`All projects`;

  const step = useStableCallback((direction: 1 | -1) => {
    const next = adjacentSpaceId(spaces, activeSpaceId, direction);
    if (next !== activeSpaceId) onSelectSpace(next);
  });
  const attachSwipe = useStableCallback((bar: HTMLElement | null) => {
    const sidebar = bar?.closest<HTMLElement>('[data-slot="sidebar-inner"]') ?? bar?.parentElement;
    if (!sidebar) return undefined;
    let travelled = 0;
    let lastEventAt = 0;
    let done = false;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      if (event.timeStamp - lastEventAt > SWIPE_QUIET_MS) {
        travelled = 0;
        done = false;
      }
      lastEventAt = event.timeStamp;
      if (done) return;
      travelled += event.deltaX;
      if (Math.abs(travelled) < SWIPE_DISTANCE) return;
      done = true;
      step(travelled > 0 ? 1 : -1);
    };
    sidebar.addEventListener("wheel", onWheel, { passive: true });
    return () => sidebar.removeEventListener("wheel", onWheel);
  });

  const selectByDigit = useStableCallback((event: KeyboardEvent) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const digit = /^Digit(\d)$/.exec(event.code)?.[1];
    if (digit === undefined || isTerminalFocused()) return;
    const space = digit === "0" ? null : spaces[Number(digit) - 1];
    if (space === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onSelectSpace(space?.id ?? null);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the window's keydown for the space shortcuts
  useEffect(() => {
    window.addEventListener("keydown", selectByDigit, true);
    return () => window.removeEventListener("keydown", selectByDigit, true);
  }, [selectByDigit]);

  const showSpaceMenu = async (space: Space, event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const api = readLocalApi();
    if (!api) return;
    const index = spaces.indexOf(space);
    const clicked = await api.contextMenu.show(
      [
        { id: "edit", label: gt`Edit space` },
        { id: "left", label: gt`Move left`, disabled: index === 0 },
        { id: "right", label: gt`Move right`, disabled: index === spaces.length - 1 },
        { id: "delete", label: gt`Delete space`, destructive: true, separatorBefore: true },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (clicked === "edit") setEditor({ kind: "edit", spaceId: space.id });
    else if (clicked === "left") moveSpace(space.id, -1);
    else if (clicked === "right") moveSpace(space.id, 1);
    else if (clicked === "delete") {
      const confirmed = await api.dialogs.confirm(
        gt`Delete the space "${{ name: space.name }}"? Its projects and threads stay in All projects.`,
        { variant: "destructive" },
      );
      if (confirmed) deleteSpace(space.id);
    }
  };

  return (
    <div
      ref={attachSwipe}
      role="group"
      aria-label={gt`Spaces`}
      className="relative flex shrink-0 flex-wrap items-center gap-2 px-(--sidebar-content-inset) pt-2 pb-1"
    >
      {announced.count > 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-full z-20 mb-40 flex justify-center px-4">
          <div
            key={announced.count}
            ref={animateSpaceName}
            className="flex max-w-full items-center gap-2 rounded-full border bg-popover py-1 pr-3.5 pl-1 text-sm font-medium text-popover-foreground shadow-lg"
          >
            <SpaceBadge space={activeSpace} />
            <span className="truncate">{activeSpace?.name ?? allLabel}</span>
          </div>
        </div>
      ) : null}
      <SpaceButton
        space={null}
        label={allLabel}
        shortcut={spaces.length > 0 ? "Alt+0" : null}
        active={activeSpace === null && !inboxOpen}
        dot={dots.get(null) ?? null}
        onSelect={() => onSelectSpace(null)}
      />
      {spaces.map((space, index) => (
        <SpaceButton
          key={space.id}
          space={space}
          label={space.name}
          shortcut={index < 9 ? `Alt+${index + 1}` : null}
          active={space === activeSpace && !inboxOpen}
          dot={dots.get(space.id) ?? null}
          onSelect={() => onSelectSpace(space.id)}
          onContextMenu={(event) => void showSpaceMenu(space, event)}
        />
      ))}
      <SharedTooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`New space`}
            onClick={() => setEditor({ kind: "create", projectKeys: [] })}
          />
        }
        label={gt`New space`}
      >
        <PlusIcon aria-hidden />
      </SharedTooltipTrigger>
      {editor !== null ? (
        <SpaceDialog
          key={editor.kind === "edit" ? editor.spaceId : "create"}
          editor={editor}
          groups={groups}
        />
      ) : null}
    </div>
  );
});
