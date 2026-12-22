import { pickableProjectGroups } from "@t3tools/client-runtime/state/project-grouping";
import { T, useGT, useMessages } from "gt-react";
import { ArrowLeftIcon, MessagesSquareIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { ThreadContextChip } from "../components/ThreadContextChip";
import { useSettingsProjectGroups } from "../components/settings/useSettingsProjectGroups";
import { Button } from "../components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../components/ui/input-group";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { SidebarInset } from "../components/ui/sidebar";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "../components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { isElectron } from "../env";
import { foldText } from "../lib/foldText";
import { cn } from "../lib/utils";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import { readLocalApi } from "../localApi";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SpaceTabs } from "../spaces/SpaceTabs";
import { groupsInSpace, useSpacesStore } from "../spaces/spacesStore";
import { ProjectSelect } from "../tasks/ProjectSelect";
import { taskSections } from "../tasks/tasksStore";
import { formatRelativeTimeLabel } from "../timestampFormat";
import { AddNoteToChat } from "./AddNoteToChat";
import { MAX_NOTE_LENGTH, noteSummary, useNotesStore, type Note } from "./notesStore";

const NEW_NOTE = "new";

function NoteItem({ note, open, onOpen }: { note: Note; open: boolean; onOpen: () => void }) {
  const gt = useGT();
  const messages = useMessages();
  const { title, rest } = noteSummary(note.text);
  return (
    <li>
      <button
        type="button"
        aria-current={open ? "true" : undefined}
        onClick={onOpen}
        className={cn(
          "flex w-full cursor-pointer flex-col gap-0.5 rounded-lg px-3 py-2 text-left outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          open && "bg-accent",
        )}
      >
        <span className="flex w-full items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {title || gt`Empty note`}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {formatRelativeTimeLabel(new Date(note.updatedAt).toISOString(), undefined, messages)}
          </span>
        </span>
        <span className="flex h-4 w-full items-center gap-1.5 text-xs text-muted-foreground">
          {note.thread !== null ? (
            <MessagesSquareIcon aria-label={gt`From a thread`} className="size-3 shrink-0" />
          ) : null}
          <span className="min-w-0 truncate">{rest}</span>
        </span>
      </button>
    </li>
  );
}

function NoteEditor({
  note,
  groups,
  newProjectKey,
  onNewProjectKeyChange,
  onCreate,
  onBack,
}: {
  /** Missing until the first character of a new note. */
  note: Note | undefined;
  groups: readonly SidebarProjectSnapshot[];
  newProjectKey: string | null;
  onNewProjectKeyChange: (projectKey: string | null) => void;
  onCreate: (text: string) => void;
  onBack: () => void;
}) {
  const gt = useGT();
  const updateNote = useNotesStore((state) => state.updateNote);
  const dropIfBlank = useNotesStore((state) => state.dropIfBlank);
  const deleteNote = useNotesStore((state) => state.deleteNote);
  const confirmDelete = async (target: Note) => {
    const confirmed = await readLocalApi()?.dialogs.confirm(
      gt`Delete the note "${{ title: noteSummary(target.text).title }}"?`,
      { variant: "destructive" },
    );
    if (!confirmed) return;
    deleteNote(target.id);
    onBack();
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-h-12 items-center gap-2 px-4 py-2">
        <Button
          size="icon-sm"
          variant="ghost-muted"
          className="md:hidden"
          aria-label={gt`Back to the list`}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <div className="w-36 shrink-0 md:w-44">
          <ProjectSelect
            label={gt`Project of the note`}
            groups={groups}
            projectKey={note ? note.projectKey : newProjectKey}
            onChange={(projectKey) =>
              note ? updateNote(note.id, { projectKey }) : onNewProjectKeyChange(projectKey)
            }
          />
        </div>
        <span className="min-w-0 flex-1 text-xs">
          {note?.thread ? (
            <ThreadContextChip record={{ ...note.thread, title: gt`Thread` }} />
          ) : null}
        </span>
        {note ? <AddNoteToChat note={note} groups={groups} /> : null}
        {note ? (
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost-muted"
                aria-label={gt`Delete note`}
                onClick={() => void confirmDelete(note)}
              />
            }
            label={gt`Delete note`}
          >
            <Trash2Icon aria-hidden />
          </SharedTooltipTrigger>
        ) : null}
      </div>
      <textarea
        autoFocus
        aria-label={gt`Note`}
        placeholder={gt`Write a note. The first line is its title.`}
        maxLength={MAX_NOTE_LENGTH}
        value={note?.text ?? ""}
        onChange={(event) => {
          const text = event.target.value;
          if (note) updateNote(note.id, { text });
          else if (text.trim() !== "") onCreate(text);
        }}
        onBlur={() => {
          if (note) dropIfBlank(note.id);
        }}
        className="min-h-0 w-full flex-1 resize-none bg-transparent px-6 pt-2 pb-8 text-base/7 text-foreground outline-none wrap-anywhere placeholder:text-muted-foreground"
      />
    </div>
  );
}

export function NotesPage() {
  const gt = useGT();
  const allGroups = useSettingsProjectGroups();
  const notes = useNotesStore((state) => state.notes);
  const openId = useNotesStore((state) => state.openId);
  const createNote = useNotesStore((state) => state.createNote);
  const setOpenId = useNotesStore((state) => state.setOpenId);
  const spaces = useSpacesStore((state) => state.spaces);
  const activeSpaceId = useSpacesStore((state) => state.activeSpaceId);
  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? null;
  const [query, setQuery] = useState("");
  const [newProjectKey, setNewProjectKey] = useState<string | null>(null);
  // A new note keeps its field, focus and undo history when its first character saves it.
  const [editorKey, setEditorKey] = useState(0);

  const open = notes.find((note) => note.id === openId);
  const show = (id: string | null) => {
    setOpenId(id);
    setEditorKey((key) => key + 1);
  };
  const wanted = foldText(query.trim());
  const sections = taskSections({
    tasks: notes
      .filter((note) => foldText(note.text).includes(wanted))
      .toSorted((a, b) => b.updatedAt - a.updatedAt),
    groups: allGroups,
    listedGroups: groupsInSpace(allGroups, activeSpace),
    activeSpaceId: activeSpace?.id ?? null,
  });

  return (
    <SidebarInset
      {...workspaceAreaProps("notes", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt`Notes breadcrumb`} className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">{gt`Notes`}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <Button size="sm" variant="ghost" onClick={() => show(NEW_NOTE)}>
            <PlusIcon aria-hidden />
            <T>New note</T>
          </Button>
        </WorkspacePageHeader>
        <div className="flex min-h-0 flex-1">
          <div
            className={cn(
              "min-h-0 w-full flex-col gap-3 overflow-y-auto p-3 md:flex md:w-80 md:shrink-0 md:border-r",
              openId === null ? "flex" : "hidden",
            )}
          >
            {spaces.length > 0 ? <SpaceTabs spaces={spaces} activeSpace={activeSpace} /> : null}
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label={gt`Search notes`}
                placeholder={gt`Search notes`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </InputGroup>
            {sections.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {wanted !== "" ? (
                  <T>No note matches</T>
                ) : (
                  <T>Notes you write here or in a thread's details show up in this list.</T>
                )}
              </p>
            ) : (
              sections.map((section) => (
                <section key={section.group?.projectKey ?? "none"} className="flex flex-col gap-1">
                  <h2 className="truncate px-3 text-xs font-medium text-muted-foreground">
                    {section.group?.displayName ?? gt`No project`}
                  </h2>
                  <ul className="flex flex-col gap-0.5">
                    {section.tasks.map((note) => (
                      <NoteItem
                        key={note.id}
                        note={note}
                        open={note.id === open?.id}
                        onOpen={() => show(note.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
          <div
            className={cn("min-h-0 min-w-0 flex-1 md:flex", openId === null ? "hidden" : "flex")}
          >
            <NoteEditor
              key={editorKey}
              note={open}
              groups={pickableProjectGroups(allGroups)}
              newProjectKey={newProjectKey}
              onNewProjectKeyChange={setNewProjectKey}
              onCreate={(text) =>
                setOpenId(
                  createNote({
                    text,
                    projectKey: newProjectKey,
                    spaceId: activeSpace?.id ?? null,
                    thread: null,
                  }),
                )
              }
              onBack={() => show(null)}
            />
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
