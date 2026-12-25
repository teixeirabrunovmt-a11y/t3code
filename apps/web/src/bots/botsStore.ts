import type {
  EnvironmentId,
  ModelSelection,
  RuntimeMode,
  ScopedThreadRef,
  ThreadGroup,
  ThreadId,
} from "@t3tools/contracts";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { create } from "zustand";

import { randomUUID } from "../lib/utils";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SPACE_COLORS, type SpaceColor } from "../spaces/spacesStore";

export const BOTS_STORAGE_KEY = "t3code:bots:v1";
/** Marks a dragged bot; its data is the bot id. */
export const BOT_DRAG_TYPE = "application/x-t3-bot";
const BOT_GROUP_PREFIX = "bot-";

const RUNTIME_MODES: readonly RuntimeMode[] = [
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
];

/** A captain's conversation, or the draft it will start from. */
export interface CaptainHome extends ScopedThreadRef {
  readonly openedAt: string;
}

/**
 * The user calls these captains: one lasting conversation that looks after work and runs other
 * threads, its crew. The code, the storage key and the message block keep their first name, bot.
 */
export interface Bot {
  /** Also names its memory files and its thread group, so a rename keeps both. */
  readonly id: string;
  readonly name: string;
  readonly color: SpaceColor;
  /** Standing instructions. Usually empty: a captain writes its own rules from what the user says. */
  readonly instructions: string;
  /** `null` uses the project's default. */
  readonly modelSelection: ModelSelection | null;
  /** `null` uses the project's default. */
  readonly runtimeMode: RuntimeMode | null;
  /** Physical project keys, as in spaces. The conversation opens in the first. */
  readonly projectKeys: readonly string[];
  readonly home: CaptainHome | null;
}

export type BotDraft = Omit<Bot, "id" | "home">;

export type BotEditor =
  | { readonly kind: "edit"; readonly botId: string }
  | { readonly kind: "memory"; readonly botId: string };

interface PersistedBots {
  readonly bots: readonly Bot[];
}

type GroupMembers = Pick<SidebarProjectSnapshot, "memberProjects">;

/** Lowercase ASCII words joined by dashes, safe in a file name and in a thread group id. */
export function slug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/, "");
}

const AUTOMATIC_COLORS = ["teal", "violet", "blue", "pink", "green", "orange", "red"] as const;

/** The color the fewest captains use, so colors repeat only once all are taken. */
export function nextColor(used: readonly SpaceColor[]): SpaceColor {
  const uses = (color: SpaceColor) => used.filter((other) => other === color).length;
  return AUTOMATIC_COLORS.reduce((best, color) => (uses(color) < uses(best) ? color : best));
}

/** A captain ready to work: there is nothing to set up, and everything can change later. */
export function newCaptainDraft(
  bots: readonly Bot[],
  name: string,
  projectKeys: readonly string[],
): BotDraft {
  // The server takes 80 characters for a group's name.
  const base = name.slice(0, 72);
  let free = base;
  for (let count = 2; bots.some((bot) => bot.name === free); count++) free = `${base} ${count}`;
  return {
    name: free,
    color: nextColor(bots.map((bot) => bot.color)),
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
    projectKeys,
  };
}

function newBotId(name: string): string {
  return [slug(name), randomUUID().slice(0, 8)].filter(Boolean).join("-");
}

function parseModelSelection(value: unknown): ModelSelection | null {
  if (typeof value !== "object" || value === null) return null;
  const { instanceId, model } = value as Record<string, unknown>;
  return typeof instanceId === "string" && typeof model === "string"
    ? (value as ModelSelection)
    : null;
}

function parseHome(value: unknown): CaptainHome | null {
  if (typeof value !== "object" || value === null) return null;
  const { environmentId, threadId, openedAt } = value as Record<string, unknown>;
  return typeof environmentId === "string" &&
    typeof threadId === "string" &&
    typeof openedAt === "string"
    ? { environmentId: environmentId as EnvironmentId, threadId: threadId as ThreadId, openedAt }
    : null;
}

export function parseBots(raw: string | null): PersistedBots {
  const empty: PersistedBots = { bots: [] };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const { bots: rawBots } = parsed as Record<string, unknown>;
  if (!Array.isArray(rawBots)) return empty;
  const savedColor = (value: unknown) =>
    SPACE_COLORS.find((color) => color === (value as { color?: unknown } | null)?.color);
  const used = rawBots.flatMap((value: unknown) => savedColor(value) ?? []);
  const bots = rawBots.flatMap((value: unknown): Bot[] => {
    if (typeof value !== "object" || value === null) return [];
    const bot = value as Record<string, unknown>;
    // The id becomes part of a file name, so anything but a slug is refused.
    if (typeof bot.id !== "string" || !/^[a-z0-9-]{1,48}$/.test(bot.id)) return [];
    if (typeof bot.name !== "string") return [];
    let color = savedColor(bot);
    if (color === undefined) {
      // Saved when captains had animal faces.
      color = nextColor(used);
      used.push(color);
    }
    return [
      {
        id: bot.id,
        name: bot.name,
        color,
        instructions: typeof bot.instructions === "string" ? bot.instructions : "",
        modelSelection: parseModelSelection(bot.modelSelection),
        runtimeMode: RUNTIME_MODES.find((mode) => mode === bot.runtimeMode) ?? null,
        projectKeys: Array.isArray(bot.projectKeys)
          ? bot.projectKeys.filter((key): key is string => typeof key === "string")
          : [],
        home: parseHome(bot.home),
      },
    ];
  });
  return { bots };
}

export function isBotInGroup(bot: Pick<Bot, "projectKeys">, group: GroupMembers): boolean {
  return group.memberProjects.some((member) => bot.projectKeys.includes(member.physicalProjectKey));
}

export function setBotInGroup<T extends Pick<Bot, "projectKeys">>(
  bot: T,
  group: GroupMembers,
  included: boolean,
): T {
  const members = group.memberProjects.map((member) => member.physicalProjectKey);
  const rest = bot.projectKeys.filter((key) => !members.includes(key));
  return { ...bot, projectKeys: included ? [...rest, ...members] : rest };
}

/** The bots of the listed projects, and those in no project at all. */
export function botsForGroups(
  bots: readonly Bot[],
  groups: readonly GroupMembers[],
): readonly Bot[] {
  return bots.filter(
    (bot) => bot.projectKeys.length === 0 || groups.some((group) => isBotInGroup(bot, group)),
  );
}

/** The thread group that marks a bot's threads. The server stores it with each thread. */
export function botThreadGroup(bot: Pick<Bot, "id" | "name" | "color">): ThreadGroup {
  return {
    id: `${BOT_GROUP_PREFIX}${bot.id}` as ThreadGroup["id"],
    name: bot.name,
    icon: { kind: "lucide", name: "bot", color: bot.color },
  };
}

export function findBotForThreadGroup(
  bots: readonly Bot[],
  group: Pick<ThreadGroup, "id"> | null | undefined,
): Bot | undefined {
  if (!group?.id.startsWith(BOT_GROUP_PREFIX)) return undefined;
  const id = group.id.slice(BOT_GROUP_PREFIX.length);
  return bots.find((bot) => bot.id === id);
}

/**
 * The captain whose crew this thread is in. The server puts a thread that an agent launches in the
 * launching thread's group; threads from before the conversation belong to an earlier one.
 */
export function findCaptainOfCrewThread(
  bots: readonly Bot[],
  thread: Pick<EnvironmentThreadShell, "id" | "group" | "createdAt">,
): Bot | undefined {
  const bot = findBotForThreadGroup(bots, thread.group);
  if (!bot?.home || bot.home.threadId === thread.id) return undefined;
  return Date.parse(thread.createdAt) >= Date.parse(bot.home.openedAt) ? bot : undefined;
}

interface BotsStore extends PersistedBots {
  readonly editor: BotEditor | null;
  createBot: (draft: BotDraft) => Bot;
  updateBot: (bot: Bot) => void;
  setBotHome: (id: string, home: CaptainHome | null) => void;
  deleteBot: (id: string) => void;
  setEditor: (editor: BotEditor | null) => void;
}

function readPersistedBots(): PersistedBots {
  try {
    return parseBots(window.localStorage.getItem(BOTS_STORAGE_KEY));
  } catch {
    return parseBots(null);
  }
}

export const useBotsStore = create<BotsStore>((set) => ({
  ...readPersistedBots(),
  editor: null,
  createBot: (draft) => {
    const bot: Bot = { ...draft, id: newBotId(draft.name), home: null };
    set((state) => ({ bots: [...state.bots, bot] }));
    return bot;
  },
  updateBot: (bot) =>
    set((state) => ({
      bots: state.bots.map((candidate) => (candidate.id === bot.id ? bot : candidate)),
    })),
  setBotHome: (id, home) =>
    set((state) => ({ bots: state.bots.map((bot) => (bot.id === id ? { ...bot, home } : bot)) })),
  deleteBot: (id) => set((state) => ({ bots: state.bots.filter((bot) => bot.id !== id) })),
  setEditor: (editor) => set({ editor }),
}));

useBotsStore.subscribe((state, previous) => {
  if (state.bots === previous.bots) return;
  try {
    window.localStorage.setItem(
      BOTS_STORAGE_KEY,
      JSON.stringify({ bots: state.bots } satisfies PersistedBots),
    );
  } catch {
    // Storage can be full or blocked; the bots still work until the window closes.
  }
});
