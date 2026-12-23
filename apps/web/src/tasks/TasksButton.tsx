import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useGT } from "gt-react";
import { ListTodoIcon } from "lucide-react";

import { SidebarPageButton } from "../components/sidebar/SidebarPageButton";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SignalCount } from "../spaces/SignalMarks";
import { summarizeSignals, type ThreadSignalEntry } from "../spaces/threadSignal";
import { taskSections, useTasksStore } from "./tasksStore";

/** Opens Tasks, and counts the active space's open ones and those whose thread needs the user. */
export function TasksButton({
  groups,
  spaceGroups,
  activeSpaceId,
  signals,
}: {
  groups: readonly SidebarProjectSnapshot[];
  spaceGroups: readonly SidebarProjectSnapshot[];
  activeSpaceId: string | null;
  signals: readonly ThreadSignalEntry[];
}) {
  const gt = useGT();
  const tasks = useTasksStore((state) => state.tasks);
  const open = taskSections({
    tasks: tasks.filter((task) => task.status !== "done"),
    groups,
    listedGroups: spaceGroups,
    activeSpaceId,
  }).flatMap((section) => section.tasks);
  const signalByThread = new Map(signals.map((entry) => [entry.key, entry.signal]));
  const summary = summarizeSignals(
    open.map((task) =>
      task.thread === null ? null : (signalByThread.get(scopedThreadKey(task.thread)) ?? null),
    ),
  );
  return (
    <SidebarPageButton
      to="/tasks"
      keyCode="KeyT"
      icon={<ListTodoIcon aria-hidden />}
      name={gt`Tasks`}
      openLabel={gt`Open Tasks (Alt+T)`}
      closeLabel={gt`Close Tasks (Alt+T)`}
      count={open.length}
      badge={<SignalCount summary={summary} />}
    />
  );
}
