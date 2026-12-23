import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { isThreadWokeUnseen, threadWokeAt } from "@t3tools/client-runtime/state/thread-settled";
import { msg } from "gt-react";

import { resolveSidebarFolderDot } from "../components/Sidebar.logic";

/** What an open thread tells the user from outside its row. The last three need them. */
export type ThreadSignal = "working" | "done" | "failed" | "attention";

export interface ThreadSignalEntry {
  /** `environment:thread` */
  readonly key: string;
  /** `environment:project`, the form thread lists are scoped by. */
  readonly projectKey: string;
  readonly signal: ThreadSignal | null;
}

export const SIGNAL_LABEL = {
  working: msg({ context: "status of a space, a bot or a task" })`working`,
  done: msg({ context: "status of a space, a bot or a task" })`done`,
  failed: msg({ context: "status of a space, a bot or a task" })`failed`,
  attention: msg({ context: "status of a space, a bot or a task" })`needs you`,
} as const satisfies Record<ThreadSignal, unknown>;

export function threadSignal(
  thread: Omit<EnvironmentThreadShell, "lastVisitedAt"> & {
    readonly lastVisitedAt?: string | null | undefined;
  },
  now: string,
): ThreadSignal | null {
  const dot = resolveSidebarFolderDot([thread]);
  if (dot === "working") {
    // A parked turn that only left something in the background would look busy for days.
    return thread.runtime?.status === "idle" ? null : "working";
  }
  if (dot !== null) return dot === "unread" ? "done" : dot;
  const woke = isThreadWokeUnseen({
    wokeAt: threadWokeAt(thread, { now }),
    settled: false,
    lastVisitedAt: thread.lastVisitedAt ?? undefined,
    latestRunCompletedAt: thread.latestRun?.completedAt ?? null,
  });
  return woke ? "attention" : null;
}

const URGENCY = ["attention", "failed", "done"] as const satisfies readonly ThreadSignal[];

export interface SignalSummary {
  readonly working: boolean;
  /** Threads that need the user. */
  readonly count: number;
  /** The most urgent reason among them. */
  readonly tone: (typeof URGENCY)[number] | null;
}

export function summarizeSignals(signals: readonly (ThreadSignal | null)[]): SignalSummary {
  return {
    working: signals.includes("working"),
    count: signals.filter((signal) => signal !== null && signal !== "working").length,
    tone: URGENCY.find((tone) => signals.includes(tone)) ?? null,
  };
}
