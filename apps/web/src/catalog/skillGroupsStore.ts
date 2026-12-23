import { create } from "zustand";

import { randomUUID } from "../lib/utils";
import { findSkillFacts, type SkillCatalogFacts, type SuggestedGroups } from "./skillFacts";
import { findSkillUse, skillUses, type SkillUsage } from "./skillUsage";

export const SKILL_GROUPS_STORAGE_KEY = "t3code:skill-groups:v1";

export const SKILL_SORTS = ["name", "most", "recent"] as const;
export type SkillSort = (typeof SKILL_SORTS)[number];

export const SKILL_FILTERS = [
  "all",
  "on",
  "off",
  "used",
  "unused",
  "updates",
  "agents",
  "me",
] as const;
export type SkillFilter = (typeof SKILL_FILTERS)[number];

/** What the list is split by. */
export const SKILL_VIEWS = ["groups", "authors", "list"] as const;
export type SkillView = (typeof SKILL_VIEWS)[number];

/** A theme the user made up. A skill is in one at most. */
export interface SkillGroup {
  readonly id: string;
  readonly name: string;
  /** Lowercase names, which stay when a skill is missing from the machine in view. */
  readonly skills: readonly string[];
  readonly collapsed: boolean;
}

interface PersistedSkillGroups {
  readonly groups: readonly SkillGroup[];
  readonly view: SkillView;
  readonly sort: SkillSort;
  /** The suggestion taken last, so the same one is not offered twice. */
  readonly suggestion: string | null;
}

interface NamedSkill {
  readonly name: string;
}

export function parseSkillGroups(raw: string | null): PersistedSkillGroups {
  const empty: PersistedSkillGroups = {
    groups: [],
    view: "groups",
    sort: "name",
    suggestion: null,
  };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const { groups, grouped, view, sort, suggestion } = parsed as Record<string, unknown>;
  const taken = new Set<string>();
  return {
    groups: (Array.isArray(groups) ? groups : []).flatMap((value: unknown): SkillGroup[] => {
      if (typeof value !== "object" || value === null) return [];
      const { id, name, skills, collapsed } = value as Record<string, unknown>;
      if (typeof id !== "string" || typeof name !== "string") return [];
      const own = (Array.isArray(skills) ? skills : []).filter(
        (skill): skill is string => typeof skill === "string" && !taken.has(skill),
      );
      for (const skill of own) taken.add(skill);
      return [{ id, name, skills: own, collapsed: collapsed === true }];
    }),
    // Before there were authors, this was a switch.
    view:
      SKILL_VIEWS.find((candidate) => candidate === view) ??
      (grouped === false ? "list" : "groups"),
    sort: SKILL_SORTS.find((candidate) => candidate === sort) ?? "name",
    suggestion: typeof suggestion === "string" ? suggestion : null,
  };
}

export function findSkillGroup(
  groups: readonly SkillGroup[],
  name: string,
): SkillGroup | undefined {
  return groups.find((group) => group.skills.includes(name.toLowerCase()));
}

/** Puts a skill in one group, or in none, and takes it out of the others. */
export function placeSkill(
  groups: readonly SkillGroup[],
  name: string,
  groupId: string | null,
): readonly SkillGroup[] {
  const key = name.toLowerCase();
  return groups.map((group) => {
    const rest = group.skills.filter((skill) => skill !== key);
    if (group.id === groupId) return { ...group, skills: [...rest, key] };
    return rest.length === group.skills.length ? group : { ...group, skills: rest };
  });
}

/** Adds the suggested groups. A skill the user already placed stays where it is. */
export function mergeSuggestedGroups(
  groups: readonly SkillGroup[],
  suggested: SuggestedGroups["groups"],
): readonly SkillGroup[] {
  const placed = new Set(groups.flatMap((group) => group.skills));
  const merged = [...groups];
  for (const { name, skills } of suggested) {
    const own = [...new Set(skills)].filter((skill) => !placed.has(skill));
    if (own.length === 0) continue;
    for (const skill of own) placed.add(skill);
    const at = merged.findIndex((group) => group.name.toLowerCase() === name.toLowerCase());
    if (at === -1) merged.push({ id: randomUUID(), name, skills: own, collapsed: true });
    else merged[at] = { ...merged[at]!, skills: [...merged[at]!.skills, ...own] };
  }
  return merged;
}

/** The skills to list, in order. Without counts, what needs them is left out. */
export function arrangeSkills<T extends NamedSkill>(
  skills: readonly T[],
  options: {
    readonly usage: SkillUsage | null;
    readonly facts: SkillCatalogFacts | null;
    readonly sort: SkillSort;
    readonly filter: SkillFilter;
    readonly isOn: (skill: T) => boolean;
  },
): readonly T[] {
  const { usage, facts, sort, filter, isOn } = options;
  const findUse = (skill: T) => (usage === null ? null : findSkillUse(usage, skill.name));
  const shown = skills.filter((skill) => {
    if (filter === "on") return isOn(skill);
    if (filter === "off") return !isOn(skill);
    if (filter === "updates" || filter === "agents" || filter === "me") {
      if (facts === null) return true;
      const known = findSkillFacts(facts, skill.name);
      return filter === "updates"
        ? known?.update !== undefined
        : known?.onlyUser === (filter === "me");
    }
    if (usage === null || filter === "all") return true;
    return (findUse(skill) !== null) === (filter === "used");
  });
  const byName = shown.toSorted((a, b) => a.name.localeCompare(b.name));
  if (usage === null || sort === "name") return byName;
  const rank = (skill: T) => {
    const use = findUse(skill);
    if (use === null) return 0;
    return sort === "most" ? skillUses(use) : Date.parse(use.lastUsedAt);
  };
  return byName.toSorted((a, b) => rank(b) - rank(a));
}

/** One section per group in the user's order, and the skills in no group last. */
export function skillSections<T extends NamedSkill>(
  skills: readonly T[],
  groups: readonly SkillGroup[],
): ReadonlyArray<{ readonly group: SkillGroup | null; readonly skills: readonly T[] }> {
  return [...groups, null].map((group) => ({
    group,
    skills: skills.filter((skill) => (findSkillGroup(groups, skill.name) ?? null) === group),
  }));
}

interface SkillGroupsStore extends PersistedSkillGroups {
  /** Creates the group, or changes the one with this id. */
  saveGroup: (group: {
    readonly id: string | null;
    readonly name: string;
    readonly skills: readonly string[];
  }) => void;
  deleteGroup: (id: string) => void;
  moveGroup: (id: string, step: -1 | 1) => void;
  toggleGroup: (id: string) => void;
  placeSkill: (name: string, groupId: string | null) => void;
  takeSuggestion: (suggestion: SuggestedGroups) => void;
  setView: (view: SkillView) => void;
  setSort: (sort: SkillSort) => void;
}

function readPersisted(): PersistedSkillGroups {
  try {
    return parseSkillGroups(window.localStorage.getItem(SKILL_GROUPS_STORAGE_KEY));
  } catch {
    return parseSkillGroups(null);
  }
}

export const useSkillGroupsStore = create<SkillGroupsStore>((set) => ({
  ...readPersisted(),
  saveGroup: ({ id, name, skills }) =>
    set((state) => {
      const own = [...new Set(skills.map((skill) => skill.toLowerCase()))];
      const known = state.groups.some((group) => group.id === id);
      const groups: readonly SkillGroup[] = known
        ? state.groups
        : [...state.groups, { id: randomUUID(), name, skills: [], collapsed: false }];
      const target = known ? id : groups.at(-1)!.id;
      return {
        // A new group would be out of sight in the other views.
        view: known ? state.view : "groups",
        groups: groups.map((group) =>
          group.id === target
            ? { ...group, name, skills: own }
            : { ...group, skills: group.skills.filter((skill) => !own.includes(skill)) },
        ),
      };
    }),
  deleteGroup: (id) =>
    set((state) => ({ groups: state.groups.filter((group) => group.id !== id) })),
  moveGroup: (id, step) =>
    set((state) => {
      const from = state.groups.findIndex((group) => group.id === id);
      const to = from + step;
      if (from === -1 || to < 0 || to >= state.groups.length) return state;
      return { groups: state.groups.with(from, state.groups[to]!).with(to, state.groups[from]!) };
    }),
  toggleGroup: (id) =>
    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === id ? { ...group, collapsed: !group.collapsed } : group,
      ),
    })),
  placeSkill: (name, groupId) =>
    set((state) => ({ groups: placeSkill(state.groups, name, groupId) })),
  takeSuggestion: ({ id, groups }) =>
    set((state) => ({
      groups: mergeSuggestedGroups(state.groups, groups),
      suggestion: id,
      view: "groups",
    })),
  setView: (view) => set({ view }),
  setSort: (sort) => set({ sort }),
}));

useSkillGroupsStore.subscribe(({ groups, view, sort, suggestion }) => {
  try {
    window.localStorage.setItem(
      SKILL_GROUPS_STORAGE_KEY,
      JSON.stringify({ groups, view, sort, suggestion } satisfies PersistedSkillGroups),
    );
  } catch {
    // Storage can be full or blocked; the groups still work until the window closes.
  }
});
