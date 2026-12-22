import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { MessageSquarePlusIcon, NotebookPenIcon } from "lucide-react";

import { ThreadDetailsSection } from "../components/chat/ThreadDetailsSection";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { Textarea } from "../components/ui/textarea";
import { findThreadNote, MAX_NOTE_LENGTH, useNotesStore } from "./notesStore";
import { addNoteToThreadDraft } from "./sendNote";

/** The thread's own note, written in its details and listed on the Notes page. */
export function ThreadNote({
  thread,
  projectKey,
  onAddedToChat,
}: {
  thread: ScopedThreadRef;
  projectKey: string | null;
  /** The note's text is in the message box, for the user to review and send. */
  onAddedToChat: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const note = useNotesStore((state) => findThreadNote(state.notes, thread));
  const createNote = useNotesStore((state) => state.createNote);
  const updateNote = useNotesStore((state) => state.updateNote);
  const dropIfBlank = useNotesStore((state) => state.dropIfBlank);
  const setOpenId = useNotesStore((state) => state.setOpenId);
  return (
    <ThreadDetailsSection
      headingId="thread-details-note-heading"
      title={gt`Note`}
      actions={
        note ? (
          <>
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Add to chat`}
                  disabled={note.text.trim() === ""}
                  onClick={() => {
                    addNoteToThreadDraft(note.text, thread);
                    onAddedToChat();
                  }}
                />
              }
              label={gt`Add to chat`}
            >
              <MessageSquarePlusIcon aria-hidden />
            </SharedTooltipTrigger>
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Open in Notes`}
                  onClick={() => {
                    setOpenId(note.id);
                    void navigate({ to: "/notes" });
                  }}
                />
              }
              label={gt`Open in Notes`}
            >
              <NotebookPenIcon aria-hidden />
            </SharedTooltipTrigger>
          </>
        ) : undefined
      }
    >
      <div data-thread-details-note className="px-2">
        <Textarea
          size="sm"
          rows={2}
          aria-label={gt`Note about this thread`}
          placeholder={gt`Write a note about this thread`}
          maxLength={MAX_NOTE_LENGTH}
          value={note?.text ?? ""}
          onChange={(event) => {
            const text = event.target.value;
            if (note) updateNote(note.id, { text });
            else if (text.trim() !== "") {
              createNote({ text, projectKey, spaceId: null, thread });
            }
          }}
          onBlur={() => {
            if (note) dropIfBlank(note.id);
          }}
        />
      </div>
    </ThreadDetailsSection>
  );
}
