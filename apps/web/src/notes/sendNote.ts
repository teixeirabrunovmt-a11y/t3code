import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ScopedThreadRef } from "@t3tools/contracts";

import { useComposerDraftStore } from "../composerDraftStore";
import type { NewThreadHandler } from "../hooks/useHandleNewThread";

/** The prompt with the note's text after what is already written, a blank line between them. */
export function withNoteText(prompt: string, text: string): string {
  const written = prompt.trimEnd();
  return written === "" ? text.trim() : `${written}\n\n${text.trim()}`;
}

/** Puts the note's text in that thread's message box, without sending it. */
export function addNoteToThreadDraft(text: string, thread: ScopedThreadRef): void {
  const { getComposerDraft, setPrompt } = useComposerDraftStore.getState();
  setPrompt(thread, withNoteText(getComposerDraft(thread)?.prompt ?? "", text));
}

/** Opens a new thread's draft with the note's text; the thread starts when the user sends. */
export async function openNoteThread(
  handleNewThread: NewThreadHandler,
  text: string,
  project: { readonly environmentId: EnvironmentId; readonly id: ProjectId },
): Promise<void> {
  await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
    prompt: text.trim(),
  });
}
