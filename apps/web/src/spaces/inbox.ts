import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { filterVisibleThreadListThreads } from "@t3tools/client-runtime/state/thread-list";
import {
  effectiveSnoozed,
  isThreadWokeUnseen,
  threadWokeAt,
} from "@t3tools/client-runtime/state/thread-settled";
import { useState } from "react";

import {
  resolveSidebarFolderDot,
  resolveThreadLastVisitedAt,
  useSnoozeWakeClock,
} from "../components/Sidebar.logic";
import { useUiStateStore } from "../uiStateStore";

function threadKey(thread: Pick<EnvironmentThreadShell, "environmentId" | "id">): string {
  return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
}

/** Listed threads that are neither settled nor snoozed, with the time the user last saw each. */
export function openThreads(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly lastVisitedAtById: Readonly<Record<string, string>>;
}) {
  const now = new Date().toISOString();
  return filterVisibleThreadListThreads(input.threads, {
    delegatedUnderParent: input.delegatedUnderParent,
  })
    .filter((thread) => thread.settledOverride !== "settled" && !effectiveSnoozed(thread, { now }))
    .map((thread) => ({
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        input.lastVisitedAtById[threadKey(thread)],
      ),
    }));
}

/** Waiting on the user, failed or finished unseen, or back from a snooze. */
function needsAttention(thread: ReturnType<typeof openThreads>[number]): boolean {
  const dot = resolveSidebarFolderDot([thread]);
  return (
    (dot !== null && dot !== "working") ||
    isThreadWokeUnseen({
      wokeAt: threadWokeAt(thread, { now: new Date().toISOString() }),
      settled: false,
      lastVisitedAt: thread.lastVisitedAt,
      latestRunCompletedAt: thread.latestRun?.completedAt ?? null,
    })
  );
}

function resolveInboxKeys(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly lastVisitedAtById: Readonly<Record<string, string>>;
  /** Recomputes when a snooze ends, which changes no thread. */
  readonly snoozeClock: number;
}) {
  const open = openThreads(input);
  return {
    open: new Set(open.map(threadKey)),
    attention: open.filter(needsAttention).map(threadKey),
  };
}

/**
 * The threads the Inbox lists. Opening a finished thread marks it seen, so a thread opened from the
 * Inbox stays listed until the user opens another, settles it or snoozes it.
 */
export function useInbox(input: {
  readonly active: boolean;
  readonly threads: readonly EnvironmentThreadShell[];
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly routeThreadKey: string | null;
}): { readonly count: number; readonly keys: ReadonlySet<string> } {
  const { active, threads, delegatedUnderParent, routeThreadKey } = input;
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const snoozeClock = useSnoozeWakeClock(threads);
  const { open, attention } = resolveInboxKeys({
    threads,
    delegatedUnderParent,
    lastVisitedAtById,
    snoozeClock,
  });
  // The visit can land in the same render as the route, so the previous list decides too.
  const attentionKey = attention.join("\n");
  const [previousKey, setPreviousKey] = useState(attentionKey);
  if (previousKey !== attentionKey) setPreviousKey(attentionKey);
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const nextHeldKey =
    active &&
    routeThreadKey !== null &&
    (heldKey === routeThreadKey ||
      attention.includes(routeThreadKey) ||
      previousKey.split("\n").includes(routeThreadKey))
      ? routeThreadKey
      : null;
  if (nextHeldKey !== heldKey) setHeldKey(nextHeldKey);
  const keys = new Set(attention);
  if (nextHeldKey !== null && open.has(nextHeldKey)) keys.add(nextHeldKey);
  return { count: attention.length, keys };
}
