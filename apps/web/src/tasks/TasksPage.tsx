import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  groupIconFallbacks,
  pickableProjectGroups,
} from "@t3tools/client-runtime/state/project-grouping";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { FolderIcon, ListTodoIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import { useOpenCaptain } from "../bots/captainConversation";
import { ProjectFavicon } from "../components/ProjectFavicon";
import { useSettingsProjectGroups } from "../components/settings/useSettingsProjectGroups";
import { Button } from "../components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../components/ui/empty";
import { Input } from "../components/ui/input";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { SidebarInset } from "../components/ui/sidebar";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "../components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "../components/WorkspacePageContainer";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { isElectron } from "../env";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { cn } from "../lib/utils";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SpaceTabs } from "../spaces/SpaceTabs";
import { groupsInSpace, isGroupInSpace, useSpacesStore, type Space } from "../spaces/spacesStore";
import { useThreadSignals } from "../spaces/inbox";
import type { ThreadSignal } from "../spaces/threadSignal";
import {
  useAllEnvironmentProjectSnapshotsReady,
  useDelegatedUnderParent,
  useVisibleThreadShells,
} from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { groupProjectKey, ProjectSelect } from "./ProjectSelect";
import { addTaskToThreadDraft, openTaskThread } from "./sendTask";
import { draggedTask } from "./taskDrop";
import { TaskDialog } from "./TaskDialog";
import { withTaskReference } from "./taskReference";
import { TaskRow, type TaskActions } from "./TaskRow";
import { TASK_DRAG_TYPE, taskSections, useTasksStore, type Task } from "./tasksStore";

function SectionHeader({
  group,
  spaces,
  count,
  onAdd,
}: {
  group: SidebarProjectSnapshot | null;
  /** The spaces that list the project, while every space is shown. */
  spaces: readonly Space[];
  count: number;
  onAdd: () => void;
}) {
  const gt = useGT();
  const name = group?.displayName ?? gt`No project`;
  return (
    <div className="flex h-8 items-center gap-2 px-3">
      {group === null ? (
        <FolderIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ProjectFavicon
          project={group}
          fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
          className="size-4 shrink-0"
        />
      )}
      <h2 className="truncate text-sm font-medium">{name}</h2>
      <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
        {spaces.map((space) => space.name).join(", ")}
      </span>
      <SharedTooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`Add a task to ${{ project: name }}`}
            onClick={onAdd}
          />
        }
        label={gt`Add a task here`}
      >
        <PlusIcon aria-hidden />
      </SharedTooltipTrigger>
    </div>
  );
}

function TaskSectionList({
  group,
  tasks,
  groups,
  spaces,
  activeSpace,
  signalByThread,
  actions,
  onAdd,
}: {
  group: SidebarProjectSnapshot | null;
  tasks: readonly Task[];
  groups: readonly SidebarProjectSnapshot[];
  spaces: readonly Space[];
  activeSpace: Space | null;
  signalByThread: ReadonlyMap<string, ThreadSignal | null>;
  actions: TaskActions;
  onAdd: () => void;
}) {
  const [over, setOver] = useState(false);
  const updateTask = useTasksStore((state) => state.updateTask);
  return (
    <section
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE)) return;
        event.preventDefault();
        setOver(false);
        const task = draggedTask(event);
        // Dropped where it already is, it keeps its exact project.
        if (!task || tasks.some((candidate) => candidate.id === task.id)) return;
        updateTask(task.id, {
          projectKey: group === null ? null : groupProjectKey(group),
          ...(group === null && activeSpace !== null ? { spaceId: activeSpace.id } : {}),
        });
      }}
      className="flex flex-col gap-1"
    >
      <SectionHeader
        group={group}
        spaces={
          group === null || activeSpace !== null
            ? []
            : spaces.filter((space) => isGroupInSpace(group, space))
        }
        count={tasks.filter((task) => task.status !== "done").length}
        onAdd={onAdd}
      />
      <ul
        className={cn(
          "divide-y rounded-lg border bg-card",
          over && "bg-accent outline-2 -outline-offset-2 outline-ring",
        )}
      >
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            group={group}
            groups={groups}
            spaceName={
              group === null && activeSpace === null
                ? (spaces.find((space) => space.id === task.spaceId)?.name ?? null)
                : null
            }
            signal={
              task.thread === null
                ? null
                : (signalByThread.get(scopedThreadKey(task.thread)) ?? null)
            }
            actions={actions}
          />
        ))}
      </ul>
    </section>
  );
}

const STATUS_ORDER = { doing: 0, todo: 1, done: 2 } as const;

export function TasksPage() {
  const gt = useGT();
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  const openCaptain = useOpenCaptain();
  const allGroups = useSettingsProjectGroups();
  const projectsReady = useAllEnvironmentProjectSnapshotsReady();
  const tasks = useTasksStore((state) => state.tasks);
  const createTask = useTasksStore((state) => state.createTask);
  const spaces = useSpacesStore((state) => state.spaces);
  const activeSpaceId = useSpacesStore((state) => state.activeSpaceId);
  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? null;
  const signals = useThreadSignals({
    threads: useVisibleThreadShells(),
    delegatedUnderParent: useDelegatedUnderParent(),
  });
  const signalByThread = new Map(signals.map((entry) => [entry.key, entry.signal]));
  const [showDone, setShowDone] = useState(false);
  // A task finished on this visit stays in place, so a wrong click can be undone.
  const [openedAt] = useState(() => Date.now());
  const [editing, setEditing] = useState<Task | null>(null);
  const [title, setTitle] = useState("");
  const [chosenProjectKey, setChosenProjectKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const groups = pickableProjectGroups(allGroups);
  const spaceGroups = groupsInSpace(groups, activeSpace);
  // A project picked in another space does not carry over to one that lacks it.
  const projectKey = spaceGroups.some((group) =>
    group.memberProjects.some((member) => member.physicalProjectKey === chosenProjectKey),
  )
    ? chosenProjectKey
    : null;
  const listed = tasks
    .filter((task) => showDone || task.status !== "done" || (task.doneAt ?? 0) >= openedAt)
    .toSorted((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  const sections = taskSections({
    tasks: listed,
    groups: allGroups,
    listedGroups: groupsInSpace(allGroups, activeSpace),
    activeSpaceId: activeSpace?.id ?? null,
  });

  const actions: TaskActions = {
    startThread: (task, group, bot) => {
      const project =
        group.memberProjects.find((member) => member.physicalProjectKey === task.projectKey) ??
        group;
      if (task.projectKey === null) {
        useTasksStore.getState().updateTask(task.id, { projectKey: groupProjectKey(group) });
      }
      if (bot === null) void openTaskThread(handleNewThread, task, project);
      else {
        void openCaptain(bot, {
          fallback: project,
          editPrompt: (prompt) => withTaskReference(prompt, task),
        });
      }
    },
    addToThread: (task, thread) => {
      addTaskToThreadDraft(task, thread);
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
    },
    edit: setEditing,
  };

  return (
    <SidebarInset
      {...workspaceAreaProps("tasks", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt`Tasks breadcrumb`} className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">{gt`Tasks`}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <Button
            size="sm"
            variant={showDone ? "secondary" : "ghost"}
            aria-pressed={showDone}
            onClick={() => setShowDone(!showDone)}
          >
            <T>Show done</T>
          </Button>
        </WorkspacePageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer>
            {spaces.length > 0 ? <SpaceTabs spaces={spaces} activeSpace={activeSpace} /> : null}
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (event.target !== event.currentTarget || title.trim() === "") return;
                createTask({
                  title: title.trim(),
                  notes: "",
                  projectKey,
                  spaceId: activeSpace?.id ?? null,
                });
                setTitle("");
              }}
            >
              <div className="min-w-60 flex-1">
                <Input
                  ref={inputRef}
                  aria-label={gt`New task`}
                  placeholder={gt`What needs to be done?`}
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <div className="w-48">
                <ProjectSelect
                  label={gt`Project of the new task`}
                  groups={spaceGroups}
                  projectKey={projectKey}
                  onChange={setChosenProjectKey}
                />
              </div>
              <Button type="submit" disabled={title.trim() === ""}>
                <T context="button, adds the typed task">Add</T>
              </Button>
            </form>
            {allGroups.length === 0 && !projectsReady ? null : sections.length === 0 ? (
              <Empty size="compact">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ListTodoIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    <T>Nothing to do here</T>
                  </EmptyTitle>
                  <EmptyDescription>
                    <T>
                      Add a task above. Start it in a new thread, drag it onto a thread in the
                      sidebar, or type ! in any chat to mention it.
                    </T>
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              sections.map((section) => (
                <TaskSectionList
                  key={section.group?.projectKey ?? "none"}
                  group={section.group}
                  tasks={section.tasks}
                  groups={groups}
                  spaces={spaces}
                  activeSpace={activeSpace}
                  signalByThread={signalByThread}
                  actions={actions}
                  onAdd={() => {
                    setChosenProjectKey(
                      section.group === null ? null : groupProjectKey(section.group),
                    );
                    inputRef.current?.focus();
                  }}
                />
              ))
            )}
          </WorkspacePageContainer>
        </div>
      </div>
      {editing !== null ? (
        <TaskDialog
          key={editing.id}
          task={editing}
          groups={groups}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </SidebarInset>
  );
}
