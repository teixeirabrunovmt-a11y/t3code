import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import {
  CircleDashedIcon,
  CirclePlayIcon,
  EllipsisIcon,
  FolderInputIcon,
  LoaderIcon,
  MessageSquarePlusIcon,
  MessagesSquareIcon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
} from "lucide-react";

import { BotBadge } from "../bots/BotBadge";
import { botsForGroups, useBotsStore, type Bot } from "../bots/botsStore";
import { ThreadContextChip } from "../components/ThreadContextChip";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import {
  Menu,
  MenuItem,
  MenuItemLabel,
  MenuPopup,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "../components/ui/menu";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { openThreads } from "../spaces/inbox";
import { scopedKeysOfGroups } from "../spaces/spacesStore";
import type { ThreadSignal } from "../spaces/threadSignal";
import { useDelegatedUnderParent, useVisibleThreadShells } from "../state/entities";
import { useUiStateStore } from "../uiStateStore";
import { groupProjectKey } from "./ProjectSelect";
import { TASK_DRAG_TYPE, useTasksStore, type Task } from "./tasksStore";

const MAX_THREADS = 12;

export interface TaskActions {
  readonly startThread: (task: Task, group: SidebarProjectSnapshot, bot: Bot | null) => void;
  readonly addToThread: (task: Task, thread: ScopedThreadRef) => void;
  readonly edit: (task: Task) => void;
}

/** Open threads of these projects, the latest first. */
export function ThreadItems({
  groups,
  onPick,
}: {
  groups: readonly SidebarProjectSnapshot[];
  onPick: (thread: ScopedThreadRef) => void;
}) {
  const threads = useVisibleThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const lastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const keys = scopedKeysOfGroups(groups);
  const listed = openThreads({ threads, delegatedUnderParent, lastVisitedAtById })
    .filter((thread) => keys.has(`${thread.environmentId}:${thread.projectId}`))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_THREADS);
  if (listed.length === 0) {
    return (
      <MenuItem disabled>
        <T>No open threads</T>
      </MenuItem>
    );
  }
  return listed.map((thread) => (
    <MenuItem
      key={`${thread.environmentId}:${thread.id}`}
      onClick={() => onPick(scopeThreadRef(thread.environmentId, thread.id))}
    >
      <MenuItemLabel>{thread.title}</MenuItemLabel>
    </MenuItem>
  ));
}

function TaskMenu({
  task,
  group,
  groups,
  actions,
}: {
  task: Task;
  group: SidebarProjectSnapshot | null;
  groups: readonly SidebarProjectSnapshot[];
  actions: TaskActions;
}) {
  const gt = useGT();
  const allBots = useBotsStore((state) => state.bots);
  const updateTask = useTasksStore((state) => state.updateTask);
  const setTaskStatus = useTasksStore((state) => state.setTaskStatus);
  const deleteTask = useTasksStore((state) => state.deleteTask);
  const bots = group === null ? [] : botsForGroups(allBots, [group]);
  const confirmDelete = async () => {
    const confirmed = await readLocalApi()?.dialogs.confirm(
      gt`Delete the task "${{ title: task.title }}"?`,
      { variant: "destructive" },
    );
    if (confirmed) deleteTask(task.id);
  };
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`Actions for ${{ title: task.title }}`}
          />
        }
      >
        <EllipsisIcon aria-hidden />
      </MenuTrigger>
      <MenuPopup align="end" className="max-w-80">
        {group !== null ? (
          <MenuItem onClick={() => actions.startThread(task, group, null)}>
            <MessageSquarePlusIcon />
            <T>New thread</T>
          </MenuItem>
        ) : null}
        {group !== null && bots.length > 0 ? (
          <MenuSub>
            <MenuSubTrigger>
              <CirclePlayIcon />
              <T>New thread with a bot</T>
            </MenuSubTrigger>
            <MenuSubPopup>
              {bots.map((bot) => (
                <MenuItem key={bot.id} onClick={() => actions.startThread(task, group, bot)}>
                  <BotBadge bot={bot} size="sm" />
                  <MenuItemLabel>{bot.name}</MenuItemLabel>
                </MenuItem>
              ))}
            </MenuSubPopup>
          </MenuSub>
        ) : null}
        <MenuSub>
          <MenuSubTrigger>
            <MessagesSquareIcon />
            <T>Add to an open thread</T>
          </MenuSubTrigger>
          <MenuSubPopup className="max-w-80">
            <ThreadItems
              groups={group === null ? groups : [group]}
              onPick={(thread) => actions.addToThread(task, thread)}
            />
          </MenuSubPopup>
        </MenuSub>
        <MenuSeparator />
        <MenuItem onClick={() => actions.edit(task)}>
          <PencilIcon />
          <T>Edit</T>
        </MenuItem>
        {task.status === "todo" ? (
          <MenuItem onClick={() => setTaskStatus(task.id, "doing")}>
            <CirclePlayIcon />
            <T>Mark in progress</T>
          </MenuItem>
        ) : (
          <MenuItem onClick={() => setTaskStatus(task.id, "todo")}>
            <CircleDashedIcon />
            <T>Back to to-do</T>
          </MenuItem>
        )}
        <MenuSub>
          <MenuSubTrigger>
            <FolderInputIcon />
            <T>Move to</T>
          </MenuSubTrigger>
          <MenuSubPopup className="max-w-80">
            {groups
              .filter((candidate) => candidate.projectKey !== group?.projectKey)
              .map((candidate) => (
                <MenuItem
                  key={candidate.projectKey}
                  onClick={() => updateTask(task.id, { projectKey: groupProjectKey(candidate) })}
                >
                  <MenuItemLabel>{candidate.displayName}</MenuItemLabel>
                </MenuItem>
              ))}
            {task.projectKey !== null ? (
              <MenuItem onClick={() => updateTask(task.id, { projectKey: null })}>
                <T>No project</T>
              </MenuItem>
            ) : null}
          </MenuSubPopup>
        </MenuSub>
        <MenuSeparator />
        <MenuItem variant="destructive" onClick={() => void confirmDelete()}>
          <Trash2Icon />
          <T>Delete</T>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function StartButton({
  task,
  group,
  groups,
  actions,
}: {
  task: Task;
  group: SidebarProjectSnapshot | null;
  groups: readonly SidebarProjectSnapshot[];
  actions: TaskActions;
}) {
  const gt = useGT();
  const label = gt`Start ${{ title: task.title }} in a new thread`;
  const content = (
    <>
      <PlayIcon aria-hidden />
      <T context="button, starts work on a task in a new thread">Start</T>
    </>
  );
  if (group !== null) {
    return (
      <Button
        size="xs"
        variant="outline"
        aria-label={label}
        onClick={() => actions.startThread(task, group, null)}
      >
        {content}
      </Button>
    );
  }
  // A thread needs a project, so a task without one asks which and stays in it.
  return (
    <Menu>
      <MenuTrigger render={<Button size="xs" variant="outline" aria-label={label} />}>
        {content}
      </MenuTrigger>
      <MenuPopup align="end" className="max-w-80">
        {groups.length === 0 ? (
          <MenuItem disabled>
            <T>No projects yet</T>
          </MenuItem>
        ) : (
          groups.map((candidate) => (
            <MenuItem
              key={candidate.projectKey}
              onClick={() => actions.startThread(task, candidate, null)}
            >
              <MenuItemLabel>{candidate.displayName}</MenuItemLabel>
            </MenuItem>
          ))
        )}
      </MenuPopup>
    </Menu>
  );
}

function TaskSignalBadge({ signal }: { signal: ThreadSignal }) {
  switch (signal) {
    case "working":
      return (
        <Badge size="sm" variant="info">
          <LoaderIcon aria-hidden className="motion-safe:animate-signal-orbit" />
          <T>Working</T>
        </Badge>
      );
    case "done":
      return (
        <Badge size="sm" variant="success">
          <T>Ready to review</T>
        </Badge>
      );
    case "failed":
      return (
        <Badge size="sm" variant="error">
          <T>Failed</T>
        </Badge>
      );
    case "attention":
      return (
        <Badge size="sm" variant="warning">
          <T>Needs you</T>
        </Badge>
      );
  }
}

export function TaskRow({
  task,
  group,
  groups,
  spaceName,
  signal,
  actions,
}: {
  task: Task;
  group: SidebarProjectSnapshot | null;
  /** Projects the task can move to or start in. */
  groups: readonly SidebarProjectSnapshot[];
  /** The space of a task without a project, while every space is listed. */
  spaceName: string | null;
  /** What the task's thread is telling the user. */
  signal: ThreadSignal | null;
  actions: TaskActions;
}) {
  const gt = useGT();
  const setTaskStatus = useTasksStore((state) => state.setTaskStatus);
  const done = task.status === "done";
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
        event.dataTransfer.effectAllowed = "copyMove";
      }}
      className="group/task flex min-h-11 items-center gap-3 px-3 py-1.5"
    >
      <Checkbox
        checked={done}
        aria-label={gt`Done: ${{ title: task.title }}`}
        onCheckedChange={(checked) => setTaskStatus(task.id, checked ? "done" : "todo")}
      />
      <button
        type="button"
        onClick={() => actions.edit(task)}
        className="flex min-w-0 flex-1 cursor-pointer flex-col rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span
          className={cn(
            "max-w-full truncate text-sm",
            done ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {task.title}
        </span>
        {task.notes !== "" ? (
          <span className="max-w-full truncate text-xs text-muted-foreground">{task.notes}</span>
        ) : null}
      </button>
      {spaceName !== null ? (
        <span className="max-w-32 truncate text-xs text-muted-foreground">{spaceName}</span>
      ) : null}
      {!done && signal !== null ? (
        <TaskSignalBadge signal={signal} />
      ) : task.status === "doing" ? (
        <Badge size="sm" variant="secondary">
          <T>In progress</T>
        </Badge>
      ) : null}
      {task.thread !== null ? (
        <span className="max-w-52 min-w-0 text-xs">
          <ThreadContextChip record={{ ...task.thread, title: gt`Thread` }} />
        </span>
      ) : null}
      {task.thread === null && !done ? (
        <StartButton task={task} group={group} groups={groups} actions={actions} />
      ) : null}
      <TaskMenu task={task} group={group} groups={groups} actions={actions} />
    </li>
  );
}
