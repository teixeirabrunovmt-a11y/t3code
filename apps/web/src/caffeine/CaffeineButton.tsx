import { useGT, useMessages } from "gt-react";
import { CoffeeIcon } from "lucide-react";
import type { MouseEvent } from "react";

import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem } from "../components/ui/sidebar";
import { contextMenuSourceOf } from "../contextMenuSource";
import { useClientSettings } from "../hooks/useSettings";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import { formatUpcomingTimestamp } from "../timestampFormat";
import { CAFFEINE_HOURS, useCaffeineStore } from "./caffeine";

/** Keeps the PC awake until it is clicked again; its context menu sets a time limit. */
export function CaffeineButton() {
  const gt = useGT();
  const m = useMessages();
  const { active, until, turnOn, turnOff } = useCaffeineStore();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const showMenu = async (event: MouseEvent) => {
    event.preventDefault();
    const api = readLocalApi();
    if (!api) return;
    const clicked = await api.contextMenu.show(
      [
        { id: "forever", label: gt`Until I turn it off`, checked: active && until === null },
        { id: "1", label: gt`For 1 hour` },
        { id: "4", label: gt`For 4 hours` },
        { id: "off", label: gt`Turn off`, disabled: !active, separatorBefore: true },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (clicked === "forever") turnOn(null);
    else if (clicked === "off") turnOff();
    else {
      const hours = CAFFEINE_HOURS.find((option) => String(option) === clicked);
      if (hours !== undefined) turnOn(hours);
    }
  };
  const label = !active
    ? gt`Keep this PC awake (right-click for a time limit)`
    : until === null
      ? gt`Keeping this PC awake. Click to turn off`
      : gt`Keeping this PC awake until ${{
          time: formatUpcomingTimestamp(
            new Date(until).toISOString(),
            timestampFormat,
            undefined,
            undefined,
            m,
          ),
        }}. Click to turn off`;
  return (
    <SidebarMenuItem className="shrink-0">
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton
            aria-label={gt`Keep this PC awake`}
            aria-pressed={active}
            isActive={active}
            onClick={() => (active ? turnOff() : turnOn(null))}
            onContextMenu={(event) => void showMenu(event)}
            size="icon"
          />
        }
        label={label}
      >
        <CoffeeIcon className={cn(active && "text-warning!")} />
      </SharedTooltipTrigger>
    </SidebarMenuItem>
  );
}
