import { useMessages } from "gt-react";

import { cn } from "../lib/utils";
import { SIGNAL_LABEL, type SignalSummary, type ThreadSignal } from "./threadSignal";

export const SIGNAL_CLASS_NAME = {
  working: "bg-info",
  done: "bg-success",
  failed: "bg-error",
  attention: "bg-warning",
} as const satisfies Record<ThreadSignal, string>;

/** An arc that circles a space's mark while one of its threads works. */
export function WorkingRing() {
  return (
    <svg
      aria-hidden
      data-signal="working"
      viewBox="0 0 28 28"
      className="pointer-events-none absolute -inset-0.5 text-info motion-safe:animate-signal-orbit"
    >
      <circle
        cx="14"
        cy="14"
        r="13"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
      <circle
        cx="14"
        cy="14"
        r="13"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="28 72"
      />
    </svg>
  );
}

/** How many threads need the user. It pops when the number changes. */
export function SignalCount({ summary }: { summary: SignalSummary }) {
  const m = useMessages();
  const { count, tone } = summary;
  if (tone === null) return null;
  return (
    <span
      key={`${tone}:${count}`}
      data-signal={tone}
      className={cn(
        "grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-2xs leading-none font-semibold text-background tabular-nums motion-safe:animate-signal-pop",
        SIGNAL_CLASS_NAME[tone],
      )}
    >
      <span>
        {count}
        <span className="sr-only"> {m(SIGNAL_LABEL[tone])}</span>
      </span>
    </span>
  );
}
