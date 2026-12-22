import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T } from "gt-react";
import { MessageSquarePlusIcon, MessageSquareReplyIcon, MessagesSquareIcon } from "lucide-react";

import { Button } from "../components/ui/button";
import {
  Menu,
  MenuItem,
  MenuItemLabel,
  MenuPopup,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "../components/ui/menu";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { useThreadShell } from "../state/entities";
import { ThreadItems } from "../tasks/TaskRow";
import { isTaskInGroup } from "../tasks/tasksStore";
import { buildThreadRouteParams } from "../threadRoutes";
import type { Note } from "./notesStore";
import { addNoteToThreadDraft, openNoteThread } from "./sendNote";

/** Picks the thread whose message box gets the note's text, and goes there. */
export function AddNoteToChat({
  note,
  groups,
}: {
  note: Note;
  groups: readonly SidebarProjectSnapshot[];
}) {
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  // The thread may be gone since the note was written.
  const ownThread = useThreadShell(note.thread) === null ? null : note.thread;
  const group = groups.find((candidate) => isTaskInGroup(note, candidate)) ?? null;

  const addTo = (thread: ScopedThreadRef) => {
    addNoteToThreadDraft(note.text, thread);
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
  };
  const startIn = (target: SidebarProjectSnapshot) => {
    const project =
      target.memberProjects.find((member) => member.physicalProjectKey === note.projectKey) ??
      target;
    void openNoteThread(handleNewThread, note.text, project);
  };

  return (
    <Menu>
      <MenuTrigger
        render={<Button size="sm" variant="outline" disabled={note.text.trim() === ""} />}
      >
        <MessageSquarePlusIcon aria-hidden />
        <span className="max-md:sr-only">
          <T>Add to chat</T>
        </span>
      </MenuTrigger>
      <MenuPopup align="end" className="max-w-80">
        {ownThread !== null ? (
          <MenuItem onClick={() => addTo(ownThread)}>
            <MessageSquareReplyIcon />
            <T>This note's thread</T>
          </MenuItem>
        ) : null}
        {group !== null ? (
          <MenuItem onClick={() => startIn(group)}>
            <MessageSquarePlusIcon />
            <T>New thread</T>
          </MenuItem>
        ) : (
          <MenuSub>
            <MenuSubTrigger>
              <MessageSquarePlusIcon />
              <T>New thread in</T>
            </MenuSubTrigger>
            <MenuSubPopup className="max-w-80">
              {groups.length === 0 ? (
                <MenuItem disabled>
                  <T>No projects yet</T>
                </MenuItem>
              ) : (
                groups.map((candidate) => (
                  <MenuItem key={candidate.projectKey} onClick={() => startIn(candidate)}>
                    <MenuItemLabel>{candidate.displayName}</MenuItemLabel>
                  </MenuItem>
                ))
              )}
            </MenuSubPopup>
          </MenuSub>
        )}
        <MenuSub>
          <MenuSubTrigger>
            <MessagesSquareIcon />
            <T>Add to an open thread</T>
          </MenuSubTrigger>
          <MenuSubPopup className="max-w-80">
            <ThreadItems groups={group === null ? groups : [group]} onPick={addTo} />
          </MenuSubPopup>
        </MenuSub>
      </MenuPopup>
    </Menu>
  );
}
