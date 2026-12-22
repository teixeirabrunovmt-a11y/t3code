import { useLocation, useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ListTodoIcon } from "lucide-react";
import { useEffect } from "react";

import { useNavigateToMainApp } from "../components/sidebar/mainAppLocation";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { SidebarMenuButton, useSidebarMobile } from "../components/ui/sidebar";
import { useStableCallback } from "../hooks/useStableCallback";
import { isTerminalFocused } from "../lib/terminalFocus";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { taskSections, useTasksStore } from "./tasksStore";

/** Opens Tasks, and counts the open ones of the active space. */
export function TasksButton({
  groups,
  spaceGroups,
  activeSpaceId,
}: {
  groups: readonly SidebarProjectSnapshot[];
  spaceGroups: readonly SidebarProjectSnapshot[];
  activeSpaceId: string | null;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const active = useLocation({ select: (location) => /^\/tasks\/?$/.test(location.pathname) });
  const tasks = useTasksStore((state) => state.tasks);
  const count = taskSections({
    tasks: tasks.filter((task) => task.status !== "done"),
    groups,
    listedGroups: spaceGroups,
    activeSpaceId,
  }).reduce((total, section) => total + section.tasks.length, 0);
  const toggle = useStableCallback(() => {
    if (isMobile) setOpenMobile(false);
    if (active) void navigateToMainApp();
    else void navigate({ to: "/tasks" });
  });
  const toggleByKey = useStableCallback((event: KeyboardEvent) => {
    if (event.code !== "KeyT" || !event.altKey) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || isTerminalFocused()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) toggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the window's keydown for the Tasks shortcut
  useEffect(() => {
    window.addEventListener("keydown", toggleByKey, true);
    return () => window.removeEventListener("keydown", toggleByKey, true);
  }, [toggleByKey]);
  return (
    <SharedTooltipTrigger
      render={<SidebarMenuButton type="button" isActive={active} onClick={toggle} />}
      label={active ? gt`Close Tasks (Alt+T)` : gt`Open Tasks (Alt+T)`}
    >
      <ListTodoIcon aria-hidden />
      <span className="min-w-0 flex-1 truncate">{gt`Tasks`}</span>
      {count > 0 ? <span className="text-xs tabular-nums">{count}</span> : null}
    </SharedTooltipTrigger>
  );
}
