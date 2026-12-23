import type { ReactNode } from "react";

import { Switch } from "../components/ui/switch";
import { cn } from "../lib/utils";

/** One skill or server: what it is on the left, its switch on the right. */
export function CatalogRow({
  icon,
  name,
  detail,
  children,
  agents,
  actions,
  switchLabel,
  on,
  canSwitch,
  onSwitch,
}: {
  icon?: ReactNode;
  name: string;
  /** Sits beside the name. */
  detail?: ReactNode;
  children: ReactNode;
  agents?: ReactNode;
  actions?: ReactNode;
  switchLabel: string;
  on: boolean;
  canSwitch: boolean;
  onSwitch: (on: boolean) => void;
}) {
  return (
    <li className="flex min-h-13 items-center gap-3 px-3 py-2">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              "min-w-0 truncate text-sm font-medium",
              on ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {name}
          </span>
          {detail}
        </div>
        {children}
      </div>
      {agents}
      {actions}
      <Switch
        aria-label={switchLabel}
        checked={on}
        disabled={!canSwitch}
        onCheckedChange={onSwitch}
        // Most rows are on: the theme's strongest color on each would shout.
        tone="quiet"
      />
    </li>
  );
}

export function CatalogNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="px-3 py-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
