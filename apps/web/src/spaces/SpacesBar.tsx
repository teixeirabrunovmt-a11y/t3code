import { useGT, useMessages } from "gt-react";
import { PlusIcon } from "lucide-react";
import { memo, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";

import { contextMenuSourceOf } from "../contextMenuSource";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { useStableCallback } from "../hooks/useStableCallback";
import { isTerminalFocused } from "../lib/terminalFocus";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SignalCount, WorkingRing } from "./SignalMarks";
import { nameBesideMark, SpaceBadge } from "./SpaceBadge";
import { SpaceDialog } from "./SpaceDialog";
import {
  adjacentSpaceId,
  groupsInSpace,
  scopedKeysOfGroups,
  useSpacesStore,
  type Space,
} from "./spacesStore";
import {
  SIGNAL_LABEL,
  summarizeSignals,
  type SignalSummary,
  type ThreadSignalEntry,
} from "./threadSignal";

const SWIPE_DISTANCE = 60;
/** Trackpads keep sending wheel events after the fingers lift; one swipe moves one space. */
const SWIPE_QUIET_MS = 160;

/** What each space's threads tell, keyed by space id; `null` has the threads in no space. */
function summarizeSpaces(
  spaces: readonly Space[],
  groups: readonly SidebarProjectSnapshot[],
  signals: readonly ThreadSignalEntry[],
): ReadonlyMap<string | null, SignalSummary> {
  const listed = new Set<string>();
  const summaries = new Map<string | null, SignalSummary>();
  for (const space of spaces) {
    const keys = scopedKeysOfGroups(groupsInSpace(groups, space));
    for (const key of keys) listed.add(key);
    summaries.set(
      space.id,
      summarizeSignals(
        signals.filter((entry) => keys.has(entry.projectKey)).map((entry) => entry.signal),
      ),
    );
  }
  summaries.set(
    null,
    summarizeSignals(
      signals.filter((entry) => !listed.has(entry.projectKey)).map((entry) => entry.signal),
    ),
  );
  return summaries;
}

function SpaceButton(props: {
  space: Space | null;
  label: string;
  shortcut: string | null;
  active: boolean;
  summary: SignalSummary | undefined;
  onSelect: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  const m = useMessages();
  const { space, active, summary } = props;
  const shownName = space === null ? "" : nameBesideMark(props.label);
  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          aria-pressed={active}
          onClick={props.onSelect}
          onContextMenu={props.onContextMenu}
          className={cn(
            "flex h-7 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full text-xs font-medium outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
            shownName === "" ? "px-0.5" : "pr-2.5 pl-0.5",
            active
              ? "bg-sidebar-row-active text-sidebar-foreground"
              : "text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
          )}
        />
      }
      label={props.shortcut === null ? props.label : `${props.label} (${props.shortcut})`}
    >
      <span className="relative shrink-0">
        <SpaceBadge space={space} active={active} />
        {summary?.working ? <WorkingRing /> : null}
      </span>
      <span className={shownName === "" ? "sr-only" : "max-w-28 truncate"}>
        {shownName || props.label}
      </span>
      {summary?.working ? <span className="sr-only">{m(SIGNAL_LABEL.working)}</span> : null}
      {summary ? <SignalCount summary={summary} /> : null}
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
  signals,
  onSelectSpace,
}: {
  groups: readonly SidebarProjectSnapshot[];
  signals: readonly ThreadSignalEntry[];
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
  // Counts switches, so each one restarts the name's animation and the first render shows none.
  const [announced, setAnnounced] = useState({ id: activeSpaceId, count: 0 });
  if (announced.id !== activeSpaceId) {
    setAnnounced({ id: activeSpaceId, count: announced.count + 1 });
  }
  const summaries = summarizeSpaces(spaces, groups, signals);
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
      className="relative flex shrink-0 flex-wrap items-center gap-1 px-(--sidebar-content-inset) pt-2 pb-1"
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
        summary={summaries.get(null)}
        onSelect={() => onSelectSpace(null)}
      />
      {spaces.map((space, index) => (
        <SpaceButton
          key={space.id}
          space={space}
          label={space.name}
          shortcut={index < 9 ? `Alt+${index + 1}` : null}
          active={space === activeSpace && !inboxOpen}
          summary={summaries.get(space.id)}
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
          onSelectSpace={onSelectSpace}
        />
      ) : null}
    </div>
  );
});
