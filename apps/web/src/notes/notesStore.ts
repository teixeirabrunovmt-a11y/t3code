import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

import { randomUUID } from "../lib/utils";
import { parseThread, type Task } from "../tasks/tasksStore";

export const NOTES_STORAGE_KEY = "t3code:notes:v1";
export const MAX_NOTE_LENGTH = 100_000;

export interface Note extends Pick<Task, "projectKey" | "spaceId"> {
  readonly id: string;
  /** The first line that has text is its title. */
  readonly text: string;
  /** The thread it was written in; a thread has one note. */
  readonly thread: ScopedThreadRef | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export type NoteDraft = Pick<Note, "text" | "projectKey" | "spaceId" | "thread">;

interface PersistedNotes {
  readonly notes: readonly Note[];
}

export function parseNotes(raw: string | null): PersistedNotes {
  const empty: PersistedNotes = { notes: [] };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const { notes: rawNotes } = parsed as Record<string, unknown>;
  if (!Array.isArray(rawNotes)) return empty;
  const notes = rawNotes.flatMap((value: unknown): Note[] => {
    if (typeof value !== "object" || value === null) return [];
    const note = value as Record<string, unknown>;
    if (typeof note.id !== "string" || note.id === "") return [];
    if (typeof note.text !== "string" || note.text.trim() === "") return [];
    const createdAt = typeof note.createdAt === "number" ? note.createdAt : 0;
    return [
      {
        id: note.id,
        text: note.text,
        projectKey: typeof note.projectKey === "string" ? note.projectKey : null,
        spaceId: typeof note.spaceId === "string" ? note.spaceId : null,
        thread: parseThread(note.thread),
        createdAt,
        updatedAt: typeof note.updatedAt === "number" ? note.updatedAt : createdAt,
      },
    ];
  });
  return { notes };
}

/** The title, and the start of what follows it. */
export function noteSummary(text: string): { readonly title: string; readonly rest: string } {
  const lines = text
    .slice(0, 1_000)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  return { title: lines[0] ?? "", rest: lines.slice(1).join(" ") };
}

export function findThreadNote(notes: readonly Note[], thread: ScopedThreadRef): Note | undefined {
  return notes.find(
    (note) =>
      note.thread?.threadId === thread.threadId &&
      note.thread.environmentId === thread.environmentId,
  );
}

interface NotesStore extends PersistedNotes {
  /** The note open on the Notes page; `new` is one not written yet, `null` only the list. */
  readonly openId: string | null;
  createNote: (draft: NoteDraft) => string;
  updateNote: (id: string, change: Partial<Pick<Note, "text" | "projectKey">>) => void;
  /** An emptied note stays while its field has focus, then goes. */
  dropIfBlank: (id: string) => void;
  deleteNote: (id: string) => void;
  setOpenId: (id: string | null) => void;
}

function readPersistedNotes(): PersistedNotes {
  try {
    return parseNotes(window.localStorage.getItem(NOTES_STORAGE_KEY));
  } catch {
    return parseNotes(null);
  }
}

export const useNotesStore = create<NotesStore>((set) => ({
  ...readPersistedNotes(),
  openId: null,
  createNote: (draft) => {
    const id = randomUUID();
    const now = Date.now();
    set((state) => ({ notes: [...state.notes, { ...draft, id, createdAt: now, updatedAt: now }] }));
    return id;
  },
  updateNote: (id, change) =>
    set((state) => ({
      notes: state.notes.map((note) =>
        note.id === id
          ? {
              ...note,
              ...change,
              updatedAt: change.text === undefined ? note.updatedAt : Date.now(),
            }
          : note,
      ),
    })),
  dropIfBlank: (id) =>
    set((state) =>
      state.notes.some((note) => note.id === id && note.text.trim() === "")
        ? { notes: state.notes.filter((note) => note.id !== id) }
        : state,
    ),
  deleteNote: (id) => set((state) => ({ notes: state.notes.filter((note) => note.id !== id) })),
  setOpenId: (openId) => set({ openId }),
}));

useNotesStore.subscribe((state, previous) => {
  if (state.notes === previous.notes) return;
  try {
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({ notes: state.notes } satisfies PersistedNotes),
    );
  } catch {
    // Storage can be full or blocked; the notes still work until the window closes.
  }
});

// Each keystroke saves every note, so a second window must not write back an older list.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === NOTES_STORAGE_KEY) useNotesStore.setState(parseNotes(event.newValue));
  });
}
