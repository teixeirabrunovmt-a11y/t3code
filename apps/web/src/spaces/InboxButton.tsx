import { useGT } from "gt-react";
import { InboxIcon } from "lucide-react";
import { useEffect } from "react";

import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { SidebarMenuButton } from "../components/ui/sidebar";
import { useStableCallback } from "../hooks/useStableCallback";
import { isTerminalFocused } from "../lib/terminalFocus";

/** Switches the list to the threads that need the user, from every project. */
export function InboxButton({
  active,
  count,
  onToggle,
}: {
  active: boolean;
  count: number;
  onToggle: () => void;
}) {
  const gt = useGT();
  const toggleByKey = useStableCallback((event: KeyboardEvent) => {
    if (event.code !== "KeyI" || !event.altKey) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || isTerminalFocused()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) onToggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the window's keydown for the Inbox shortcut
  useEffect(() => {
    window.addEventListener("keydown", toggleByKey, true);
    return () => window.removeEventListener("keydown", toggleByKey, true);
  }, [toggleByKey]);
  return (
    <SharedTooltipTrigger
      render={
        <SidebarMenuButton
          type="button"
          aria-pressed={active}
          isActive={active}
          onClick={onToggle}
        />
      }
      label={active ? gt`Close Inbox (Alt+I)` : gt`Show only threads that need you (Alt+I)`}
    >
      <InboxIcon aria-hidden />
      <span className="min-w-0 flex-1 truncate">{gt`Inbox`}</span>
      {count > 0 ? <span className="text-xs tabular-nums">{count}</span> : null}
    </SharedTooltipTrigger>
  );
}
