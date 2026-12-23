import { create } from "zustand";

import type { SkillFacts } from "./skillFacts";

export const SKILL_TAGS_STORAGE_KEY = "t3code:skill-tags:v1";

/** Who the user wants to be able to call a skill. */
export type SkillCaller = "agents" | "me";

/** All three are by lowercase skill name. */
interface PersistedSkillTags {
  readonly tags: ReadonlyMap<string, readonly string[]>;
  /** Authors the user wrote, over the ones the machine's file knows. */
  readonly authors: ReadonlyMap<string, string>;
  /** Changes an agent still has to write in the skills. */
  readonly callers: ReadonlyMap<string, SkillCaller>;
}

const entriesOf = (value: unknown) =>
  typeof value === "object" && value !== null ? Object.entries(value) : [];

export function parseSkillTags(raw: string | null): PersistedSkillTags {
  let parsed: unknown = null;
  try {
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    // Unreadable is the same as empty.
  }
  const { tags, authors, callers } = (parsed ?? {}) as Record<string, unknown>;
  return {
    tags: new Map(
      entriesOf(tags).flatMap(([name, value]) => {
        const own = (Array.isArray(value) ? value : []).filter((tag) => typeof tag === "string");
        return own.length === 0 ? [] : [[name, own] as const];
      }),
    ),
    authors: new Map(
      entriesOf(authors).flatMap(([name, author]) =>
        typeof author === "string" ? [[name, author] as const] : [],
      ),
    ),
    callers: new Map(
      entriesOf(callers).flatMap(([name, caller]) =>
        caller === "agents" || caller === "me" ? [[name, caller] as const] : [],
      ),
    ),
  };
}

/** What the user typed, split at commas, without repeats. */
export function readTags(text: string): readonly string[] {
  const seen = new Set<string>();
  return text
    .split(",")
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (tag === "" || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Changes that the skill's files don't show yet. */
export function callerToWrite(
  callers: ReadonlyMap<string, SkillCaller>,
  name: string,
  facts: SkillFacts | undefined,
): SkillCaller | null {
  const wanted = callers.get(name.toLowerCase());
  if (wanted === undefined || facts?.onlyUser === undefined) return null;
  return facts.onlyUser === (wanted === "me") ? null : wanted;
}

function withEntry<V>(map: ReadonlyMap<string, V>, name: string, value: V | null) {
  const next = new Map(map);
  if (value === null) next.delete(name.toLowerCase());
  else next.set(name.toLowerCase(), value);
  return next;
}

interface SkillTagsStore extends PersistedSkillTags {
  /** A `null` author goes back to the one the machine's file knows. */
  saveTags: (name: string, tags: readonly string[], author: string | null) => void;
  setCaller: (name: string, caller: SkillCaller | null) => void;
  clearCallers: () => void;
}

function readPersisted(): PersistedSkillTags {
  try {
    return parseSkillTags(window.localStorage.getItem(SKILL_TAGS_STORAGE_KEY));
  } catch {
    return parseSkillTags(null);
  }
}

export const useSkillTagsStore = create<SkillTagsStore>((set) => ({
  ...readPersisted(),
  saveTags: (name, tags, author) =>
    set((state) => ({
      tags: withEntry(state.tags, name, tags.length === 0 ? null : tags),
      authors: withEntry(state.authors, name, author),
    })),
  setCaller: (name, caller) =>
    set((state) => ({ callers: withEntry(state.callers, name, caller) })),
  clearCallers: () => set({ callers: new Map() }),
}));

useSkillTagsStore.subscribe(({ tags, authors, callers }) => {
  try {
    window.localStorage.setItem(
      SKILL_TAGS_STORAGE_KEY,
      JSON.stringify({
        tags: Object.fromEntries(tags),
        authors: Object.fromEntries(authors),
        callers: Object.fromEntries(callers),
      }),
    );
  } catch {
    // Storage can be full or blocked; the tags still work until the window closes.
  }
});
