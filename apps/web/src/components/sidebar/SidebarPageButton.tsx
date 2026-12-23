import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { useStableCallback } from "../../hooks/useStableCallback";
import { isTerminalFocused } from "../../lib/terminalFocus";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarMenuButton, useSidebarMobile } from "../ui/sidebar";
import { useNavigateToMainApp } from "./mainAppLocation";

/** Opens a page from the sidebar, or with Alt and a key; again returns to the chat. */
export function SidebarPageButton({
  to,
  keyCode,
  icon,
  name,
  openLabel,
  closeLabel,
  count = 0,
  badge = null,
}: {
  to: "/tasks" | "/notes";
  keyCode: string;
  icon: ReactNode;
  name: string;
  openLabel: string;
  closeLabel: string;
  count?: number;
  badge?: ReactNode;
}) {
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const active = useLocation({
    select: (location) => location.pathname.replace(/\/$/, "") === to,
  });
  const toggle = useStableCallback(() => {
    if (isMobile) setOpenMobile(false);
    if (active) void navigateToMainApp();
    else void navigate({ to });
  });
  const toggleByKey = useStableCallback((event: KeyboardEvent) => {
    if (event.code !== keyCode || !event.altKey) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || isTerminalFocused()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) toggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the window's keydown for the page's shortcut
  useEffect(() => {
    window.addEventListener("keydown", toggleByKey, true);
    return () => window.removeEventListener("keydown", toggleByKey, true);
  }, [toggleByKey]);
  return (
    <SharedTooltipTrigger
      render={
        <SidebarMenuButton
          type="button"
          isActive={active}
          onClick={toggle}
          className="min-w-0 flex-1"
        />
      }
      label={active ? closeLabel : openLabel}
    >
      {icon}
      {/* Two pages share a row: in a narrow sidebar only their icons and counts fit. */}
      <span className="min-w-0 flex-1 truncate @max-[13.5rem]/pages:sr-only">{name}</span>
      {badge}
      {count > 0 ? <span className="text-xs tabular-nums">{count}</span> : null}
    </SharedTooltipTrigger>
  );
}
