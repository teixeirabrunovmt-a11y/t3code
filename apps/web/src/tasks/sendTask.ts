import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ScopedThreadRef } from "@t3tools/contracts";

import type { Bot } from "../bots/botsStore";
import { openBotThread } from "../bots/openBotThread";
import { useComposerDraftStore } from "../composerDraftStore";
import type { NewThreadHandler } from "../hooks/useHandleNewThread";
import { formatTaskReference, referencedTasks, withTaskReference } from "./taskReference";
import { useTasksStore, type Task } from "./tasksStore";

interface ProjectTarget {
  readonly environmentId: EnvironmentId;
  readonly id: ProjectId;
}

/** Opens a new thread's draft with the task in it; the thread starts when the user sends. */
export async function openTaskThread(
  handleNewThread: NewThreadHandler,
  task: Task,
  project: ProjectTarget,
  bot: Bot | null,
): Promise<void> {
  const prompt = `${formatTaskReference(task)} `;
  if (bot !== null) return openBotThread(handleNewThread, bot, project, prompt);
  await handleNewThread(scopeProjectRef(project.environmentId, project.id), { prompt });
}

/** Adds the task to what the user has written for that thread, without sending it. */
export function addTaskToThreadDraft(task: Task, thread: ScopedThreadRef): void {
  const { getComposerDraft, setPrompt } = useComposerDraftStore.getState();
  setPrompt(thread, withTaskReference(getComposerDraft(thread)?.prompt ?? "", task));
}

export function markReferencedTasksSent(prompt: string, thread: ScopedThreadRef): void {
  const { tasks, markTasksSent } = useTasksStore.getState();
  const sent = referencedTasks(prompt, tasks);
  if (sent.length > 0) markTasksSent(new Set(sent.map((task) => task.id)), thread);
}
