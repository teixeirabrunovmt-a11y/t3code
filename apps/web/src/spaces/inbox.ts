import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { filterVisibleThreadListThreads } from "@t3tools/client-runtime/state/thread-list";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { useState } from "react";

import { findCaptainOfCrewThread, useBotsStore, type Bot } from "../bots/botsStore";
import { resolveThreadLastVisitedAt, useSnoozeWakeClock } from "../components/Sidebar.logic";
import { useUiStateStore } from "../uiStateStore";
import { threadSignal, type ThreadSignal, type ThreadSignalEntry } from "./threadSignal";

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

/** A captain reads what its crew finishes, so only the captain's own report is news to the user. */
export function signalForUser(
  bots: readonly Bot[],
  thread: Parameters<typeof threadSignal>[0],
  now: string,
): ThreadSignal | null {
  const signal = threadSignal(thread, now);
  return signal === "done" && findCaptainOfCrewThread(bots, thread) ? null : signal;
}

/** The open threads of a captain's crew, with what each is up to. */
export function crewOf(
  bot: Bot,
  threads: readonly EnvironmentThreadShell[],
  lastVisitedAtById: Readonly<Record<string, string>>,
) {
  const now = new Date().toISOString();
  return openThreads({
    threads: threads.filter((thread) => findCaptainOfCrewThread([bot], thread)),
    delegatedUnderParent: new Set(),
    lastVisitedAtById,
  }).map((thread) => ({ thread, signal: threadSignal(thread, now) }));
}

type SignalInput = Parameters<typeof openThreads>[0] & {
  /** Recomputes when a snooze ends, which changes no thread. */
  readonly snoozeClock: number;
  readonly bots: readonly Bot[];
};

function resolveThreadSignals(input: SignalInput): readonly ThreadSignalEntry[] {
  const now = new Date().toISOString();
  return openThreads(input).map((thread) => ({
    key: threadKey(thread),
    projectKey: `${thread.environmentId}:${thread.projectId}`,
    signal: signalForUser(input.bots, thread, now),
  }));
}

/** What each open thread tells the user right now. */
export function useThreadSignals(
  input: Pick<SignalInput, "threads" | "delegatedUnderParent">,
): readonly ThreadSignalEntry[] {
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const bots = useBotsStore((state) => state.bots);
  const snoozeClock = useSnoozeWakeClock(input.threads);
  return resolveThreadSignals({ ...input, lastVisitedAtById, snoozeClock, bots });
}

/**
 * The threads the Inbox lists. Opening a finished thread marks it seen, so a thread opened from the
 * Inbox stays listed until the user opens another, settles it or snoozes it.
 */
export function useInbox(input: {
  readonly active: boolean;
  readonly signals: readonly ThreadSignalEntry[];
  readonly routeThreadKey: string | null;
}): { readonly count: number; readonly keys: ReadonlySet<string> } {
  const { active, signals, routeThreadKey } = input;
  const attention = signals
    .filter(({ signal }) => signal !== null && signal !== "working")
    .map(({ key }) => key);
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
  if (nextHeldKey !== null && signals.some(({ key }) => key === nextHeldKey)) keys.add(nextHeldKey);
  return { count: attention.length, keys };
}
