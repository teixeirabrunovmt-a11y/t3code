import type { ComposerContextRecord } from "@t3tools/contracts";
import {
  collectComposerContextReferences,
  formatComposerContextReference,
  sanitizeComposerContextLabel,
  toKindScopedComposerContextId,
} from "@t3tools/shared/composerContextReferences";

import type { Task } from "./tasksStore";

/** Not a kind the server knows: it passes the record's payload to the agent as it is. */
export const TASK_CONTEXT_KIND = "task";
/** The server refuses a payload over 64,000 characters of JSON, and with it the whole message. */
const MAX_SENT_NOTES = 20_000;

function taskContextId(task: Pick<Task, "id">) {
  return toKindScopedComposerContextId(TASK_CONTEXT_KIND, task.id);
}

export function findTaskByContextId(tasks: readonly Task[], contextId: string): Task | undefined {
  return tasks.find((task) => taskContextId(task) === contextId);
}

/** The chip's text form in a prompt. */
export function formatTaskReference(task: Pick<Task, "id" | "title">): string {
  return formatComposerContextReference({
    kind: TASK_CONTEXT_KIND,
    contextId: taskContextId(task),
    label: task.title,
  });
}

/** The tasks a prompt refers to, once each. */
export function referencedTasks(prompt: string, tasks: readonly Task[]): readonly Task[] {
  const ids = new Set(
    collectComposerContextReferences(prompt)
      .filter((reference) => reference.kind === TASK_CONTEXT_KIND)
      .map((reference) => reference.contextId as string),
  );
  return ids.size === 0 ? [] : tasks.filter((task) => ids.has(taskContextId(task)));
}

/** What the agent reads about each task in the prompt. */
export function taskContextRecords(
  prompt: string,
  tasks: readonly Task[],
): readonly ComposerContextRecord[] {
  return referencedTasks(prompt, tasks).map((task) => ({
    version: 1,
    kind: TASK_CONTEXT_KIND,
    contextId: taskContextId(task),
    label: sanitizeComposerContextLabel(task.title, TASK_CONTEXT_KIND),
    payload: { title: task.title, notes: task.notes.slice(0, MAX_SENT_NOTES) },
  }));
}

export function withTaskReference(prompt: string, task: Pick<Task, "id" | "title">): string {
  const linked = collectComposerContextReferences(prompt).some(
    (reference) => reference.contextId === taskContextId(task),
  );
  if (linked) return prompt;
  const separator = prompt === "" || /\s$/.test(prompt) ? "" : " ";
  return `${prompt}${separator}${formatTaskReference(task)} `;
}

// A bare `!` opens the list only at the start of a line: after a word it ends a sentence, and
// Enter must send the message instead of picking a task.
const TASK_TRIGGER = /^\s*!$|(?:^|\s)!([\p{L}\p{N}]\S*)$/u;

/** The `!query` being typed at the cursor. */
export function detectTaskTrigger(text: string, cursor: number) {
  const line = text.slice(text.lastIndexOf("\n", cursor - 1) + 1, cursor);
  const match = TASK_TRIGGER.exec(line);
  if (!match) return null;
  const query = match[1] ?? "";
  return { kind: "task" as const, query, rangeStart: cursor - query.length - 1, rangeEnd: cursor };
}

const MAX_MATCHES = 20;

/** Open tasks that match, those of the thread's own project first. */
export function matchTasks(
  tasks: readonly Task[],
  query: string,
  projectKey: string | null,
): readonly Task[] {
  const fold = (value: string) =>
    value
      .normalize("NFKD")
      .replace(/\p{Mark}/gu, "")
      .toLowerCase();
  const wanted = fold(query);
  const matches = tasks.filter(
    (task) => task.status !== "done" && fold(task.title).includes(wanted),
  );
  const isOwn = (task: Task) => projectKey !== null && task.projectKey === projectKey;
  return [...matches.filter(isOwn), ...matches.filter((task) => !isOwn(task))].slice(
    0,
    MAX_MATCHES,
  );
}
