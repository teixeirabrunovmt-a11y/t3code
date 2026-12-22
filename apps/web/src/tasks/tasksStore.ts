import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";

import { randomUUID } from "../lib/utils";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";

export const TASKS_STORAGE_KEY = "t3code:tasks:v1";
/** Marks a dragged task; its data is the task id. */
export const TASK_DRAG_TYPE = "application/x-t3-task";

const STATUSES = ["todo", "doing", "done"] as const;
export type TaskStatus = (typeof STATUSES)[number];

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly notes: string;
  readonly status: TaskStatus;
  /** A physical project key, as in spaces. */
  readonly projectKey: string | null;
  /** Only for a task without a project; one with a project is in that project's spaces. */
  readonly spaceId: string | null;
  /** The thread the task was last sent to. */
  readonly thread: ScopedThreadRef | null;
  readonly createdAt: number;
  readonly doneAt: number | null;
}

export type TaskDraft = Pick<Task, "title" | "notes" | "projectKey" | "spaceId">;

interface PersistedTasks {
  readonly tasks: readonly Task[];
}

type GroupMembers = Pick<SidebarProjectSnapshot, "memberProjects">;

export function parseThread(value: unknown): ScopedThreadRef | null {
  if (typeof value !== "object" || value === null) return null;
  const { environmentId, threadId } = value as Record<string, unknown>;
  if (typeof environmentId !== "string" || typeof threadId !== "string") return null;
  if (environmentId === "" || threadId === "") return null;
  return { environmentId: EnvironmentId.make(environmentId), threadId: ThreadId.make(threadId) };
}

export function parseTasks(raw: string | null): PersistedTasks {
  const empty: PersistedTasks = { tasks: [] };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const { tasks: rawTasks } = parsed as Record<string, unknown>;
  if (!Array.isArray(rawTasks)) return empty;
  const tasks = rawTasks.flatMap((value: unknown): Task[] => {
    if (typeof value !== "object" || value === null) return [];
    const task = value as Record<string, unknown>;
    // The id becomes part of a chat reference, which takes these characters only.
    if (typeof task.id !== "string" || !/^[a-z0-9-]{1,64}$/i.test(task.id)) return [];
    if (typeof task.title !== "string" || task.title.trim() === "") return [];
    return [
      {
        id: task.id,
        title: task.title,
        notes: typeof task.notes === "string" ? task.notes : "",
        status: STATUSES.find((status) => status === task.status) ?? "todo",
        projectKey: typeof task.projectKey === "string" ? task.projectKey : null,
        spaceId: typeof task.spaceId === "string" ? task.spaceId : null,
        thread: parseThread(task.thread),
        createdAt: typeof task.createdAt === "number" ? task.createdAt : 0,
        doneAt: typeof task.doneAt === "number" ? task.doneAt : null,
      },
    ];
  });
  return { tasks };
}

export function isTaskInGroup(task: Pick<Task, "projectKey">, group: GroupMembers): boolean {
  return group.memberProjects.some((member) => member.physicalProjectKey === task.projectKey);
}

/** What places a task or a note in a project or a space. */
type Placed = Pick<Task, "projectKey" | "spaceId">;

export interface TaskSection<TGroup, TItem extends Placed = Task> {
  /** `null` holds the tasks without a project, or whose project is no longer listed. */
  readonly group: TGroup | null;
  readonly tasks: readonly TItem[];
}

/** One section per project that has tasks, in the given order, then the tasks without one. */
export function taskSections<TGroup extends GroupMembers, TItem extends Placed>(input: {
  readonly tasks: readonly TItem[];
  readonly groups: readonly TGroup[];
  /** The groups of the active space, or every group when no space is active. */
  readonly listedGroups: readonly TGroup[];
  readonly activeSpaceId: string | null;
}): readonly TaskSection<TGroup, TItem>[] {
  const { tasks, groups, listedGroups, activeSpaceId } = input;
  const loose = tasks.filter((task) => {
    if (groups.some((group) => isTaskInGroup(task, group))) return false;
    return activeSpaceId === null || task.spaceId === activeSpaceId;
  });
  return [
    ...listedGroups.map((group) => ({
      group,
      tasks: tasks.filter((task) => isTaskInGroup(task, group)),
    })),
    { group: null, tasks: loose },
  ].filter((section) => section.tasks.length > 0);
}

interface TasksStore extends PersistedTasks {
  createTask: (draft: TaskDraft) => void;
  updateTask: (id: string, change: Partial<TaskDraft>) => void;
  setTaskStatus: (id: string, status: TaskStatus) => void;
  /** Links the tasks to the thread that got them. A finished task stays finished. */
  markTasksSent: (ids: ReadonlySet<string>, thread: ScopedThreadRef) => void;
  deleteTask: (id: string) => void;
}

function readPersistedTasks(): PersistedTasks {
  try {
    return parseTasks(window.localStorage.getItem(TASKS_STORAGE_KEY));
  } catch {
    return parseTasks(null);
  }
}

export const useTasksStore = create<TasksStore>((set) => {
  const change = (id: string, next: (task: Task) => Task) =>
    set((state) => ({ tasks: state.tasks.map((task) => (task.id === id ? next(task) : task)) }));
  return {
    ...readPersistedTasks(),
    createTask: (draft) =>
      set((state) => ({
        tasks: [
          ...state.tasks,
          {
            ...draft,
            id: randomUUID(),
            status: "todo",
            thread: null,
            createdAt: Date.now(),
            doneAt: null,
          },
        ],
      })),
    updateTask: (id, draft) => change(id, (task) => ({ ...task, ...draft })),
    setTaskStatus: (id, status) =>
      change(id, (task) => ({ ...task, status, doneAt: status === "done" ? Date.now() : null })),
    markTasksSent: (ids, thread) =>
      set((state) => ({
        tasks: state.tasks.map((task) =>
          ids.has(task.id)
            ? { ...task, thread, status: task.status === "todo" ? "doing" : task.status }
            : task,
        ),
      })),
    deleteTask: (id) => set((state) => ({ tasks: state.tasks.filter((task) => task.id !== id) })),
  };
});

useTasksStore.subscribe((state, previous) => {
  if (state.tasks === previous.tasks) return;
  try {
    window.localStorage.setItem(
      TASKS_STORAGE_KEY,
      JSON.stringify({ tasks: state.tasks } satisfies PersistedTasks),
    );
  } catch {
    // Storage can be full or blocked; the tasks still work until the window closes.
  }
});
