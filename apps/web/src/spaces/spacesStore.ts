import { create } from "zustand";
import type { ProjectIconColor } from "@t3tools/contracts";

import { randomUUID } from "../lib/utils";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";

export const SPACES_STORAGE_KEY = "t3code:spaces:v1";

export const SPACE_COLORS = [
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
] as const satisfies readonly ProjectIconColor[];
export type SpaceColor = (typeof SPACE_COLORS)[number];

export interface Space {
  readonly id: string;
  readonly name: string;
  readonly color: SpaceColor;
  /**
   * Physical project keys (environment and path). Group keys change with the project grouping
   * setting, so storing those would empty every space when it changes.
   */
  readonly projectKeys: readonly string[];
}

export type SpaceDraft = Omit<Space, "id">;

interface PersistedSpaces {
  readonly spaces: readonly Space[];
  readonly activeSpaceId: string | null;
}

/** The open editor: an existing space, or a new one that starts with these projects. */
export type SpaceEditor =
  | { readonly kind: "edit"; readonly spaceId: string }
  | { readonly kind: "create"; readonly projectKeys: readonly string[] };

type GroupMembers = Pick<SidebarProjectSnapshot, "memberProjects">;

export function parseSpaces(raw: string | null): PersistedSpaces {
  const empty: PersistedSpaces = { spaces: [], activeSpaceId: null };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const { spaces: rawSpaces, activeSpaceId } = parsed as Record<string, unknown>;
  if (!Array.isArray(rawSpaces)) return empty;
  const spaces = rawSpaces.flatMap((value: unknown): Space[] => {
    if (typeof value !== "object" || value === null) return [];
    const { id, name, color, projectKeys } = value as Record<string, unknown>;
    if (typeof id !== "string" || typeof name !== "string" || name.trim() === "") return [];
    return [
      {
        id,
        name,
        color: SPACE_COLORS.find((candidate) => candidate === color) ?? SPACE_COLORS[0],
        projectKeys: Array.isArray(projectKeys)
          ? projectKeys.filter((key): key is string => typeof key === "string")
          : [],
      },
    ];
  });
  return {
    spaces,
    activeSpaceId: spaces.some((space) => space.id === activeSpaceId)
      ? (activeSpaceId as string)
      : null,
  };
}

export function isGroupInSpace(group: GroupMembers, space: Pick<Space, "projectKeys">): boolean {
  return group.memberProjects.some((member) =>
    space.projectKeys.includes(member.physicalProjectKey),
  );
}

/** Every group when no space is active. */
export function groupsInSpace<T extends GroupMembers>(
  groups: readonly T[],
  space: Pick<Space, "projectKeys"> | null,
): readonly T[] {
  return space === null ? groups : groups.filter((group) => isGroupInSpace(group, space));
}

/** `environment:project` keys, the form thread lists are scoped by. */
export function scopedKeysOfGroups(
  groups: readonly Pick<SidebarProjectSnapshot, "memberProjectRefs">[],
): ReadonlySet<string> {
  return new Set(
    groups.flatMap((group) =>
      group.memberProjectRefs.map((ref) => `${ref.environmentId}:${ref.projectId}`),
    ),
  );
}

/** Keeps the active space when it lists the project, else picks the first space that does. */
export function resolveSpaceForProject(input: {
  readonly spaces: readonly Space[];
  readonly activeSpace: Space | null;
  readonly groups: readonly SidebarProjectSnapshot[];
  readonly projectKey: string;
}): Space | null {
  const { spaces, activeSpace, groups, projectKey } = input;
  if (activeSpace === null) return null;
  const group = groups.find((candidate) => scopedKeysOfGroups([candidate]).has(projectKey));
  if (!group) return null;
  if (isGroupInSpace(group, activeSpace)) return activeSpace;
  return spaces.find((space) => isGroupInSpace(group, space)) ?? null;
}

export function toggleGroupInSpace(space: Space, group: GroupMembers): Space {
  const members = group.memberProjects.map((member) => member.physicalProjectKey);
  const rest = space.projectKeys.filter((key) => !members.includes(key));
  return { ...space, projectKeys: isGroupInSpace(group, space) ? rest : [...rest, ...members] };
}

/** The space `step` places away in bar order, where "all projects" comes first. It does not wrap. */
export function adjacentSpaceId(
  spaces: readonly Space[],
  activeSpaceId: string | null,
  step: 1 | -1,
): string | null {
  const ids = [null, ...spaces.map((space) => space.id)];
  const index = ids.indexOf(activeSpaceId) + step;
  return ids[Math.min(Math.max(index, 0), ids.length - 1)] ?? null;
}

interface SpacesStore extends PersistedSpaces {
  readonly editor: SpaceEditor | null;
  /** The Inbox covers every project; the active space waits behind it. */
  readonly inboxOpen: boolean;
  setInboxOpen: (open: boolean) => void;
  setActiveSpace: (id: string | null) => void;
  createSpace: (draft: SpaceDraft) => void;
  updateSpace: (space: Space) => void;
  /** Lists a project the user just added in the space they added it from. */
  addProjectToSpace: (spaceId: string, projectKey: string) => void;
  deleteSpace: (id: string) => void;
  moveSpace: (id: string, step: 1 | -1) => void;
  setEditor: (editor: SpaceEditor | null) => void;
}

function readPersistedSpaces(): PersistedSpaces {
  try {
    return parseSpaces(window.localStorage.getItem(SPACES_STORAGE_KEY));
  } catch {
    return parseSpaces(null);
  }
}

export const useSpacesStore = create<SpacesStore>((set) => ({
  ...readPersistedSpaces(),
  editor: null,
  inboxOpen: false,
  setInboxOpen: (open) => set({ inboxOpen: open }),
  setActiveSpace: (id) =>
    set((state) => (state.activeSpaceId === id ? state : { activeSpaceId: id })),
  createSpace: (draft) =>
    set((state) => {
      const space = { ...draft, id: randomUUID() };
      return { spaces: [...state.spaces, space], activeSpaceId: space.id, inboxOpen: false };
    }),
  updateSpace: (space) =>
    set((state) => ({
      spaces: state.spaces.map((candidate) => (candidate.id === space.id ? space : candidate)),
    })),
  addProjectToSpace: (spaceId, projectKey) =>
    set((state) => ({
      spaces: state.spaces.map((space) =>
        space.id === spaceId && !space.projectKeys.includes(projectKey)
          ? { ...space, projectKeys: [...space.projectKeys, projectKey] }
          : space,
      ),
    })),
  deleteSpace: (id) =>
    set((state) => ({
      spaces: state.spaces.filter((space) => space.id !== id),
      activeSpaceId: state.activeSpaceId === id ? null : state.activeSpaceId,
    })),
  moveSpace: (id, step) =>
    set((state) => {
      const from = state.spaces.findIndex((space) => space.id === id);
      const to = from + step;
      const space = state.spaces[from];
      if (!space || to < 0 || to >= state.spaces.length) return state;
      return { spaces: state.spaces.toSpliced(from, 1).toSpliced(to, 0, space) };
    }),
  setEditor: (editor) => set({ editor }),
}));

useSpacesStore.subscribe((state, previous) => {
  if (state.spaces === previous.spaces && state.activeSpaceId === previous.activeSpaceId) return;
  try {
    window.localStorage.setItem(
      SPACES_STORAGE_KEY,
      JSON.stringify({
        spaces: state.spaces,
        activeSpaceId: state.activeSpaceId,
      } satisfies PersistedSpaces),
    );
  } catch {
    // Storage can be full or blocked; the spaces still work until the window closes.
  }
});

/** The space that scopes the list: none while the Inbox is open. */
export function selectActiveSpace(
  state: PersistedSpaces & Pick<SpacesStore, "inboxOpen">,
): Space | null {
  if (state.inboxOpen) return null;
  return state.spaces.find((space) => space.id === state.activeSpaceId) ?? null;
}
