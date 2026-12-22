import { useGT } from "gt-react";
import { ListTodoIcon } from "lucide-react";

import { SidebarPageButton } from "../components/sidebar/SidebarPageButton";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { taskSections, useTasksStore } from "./tasksStore";

/** Opens Tasks, and counts the open ones of the active space. */
export function TasksButton({
  groups,
  spaceGroups,
  activeSpaceId,
}: {
  groups: readonly SidebarProjectSnapshot[];
  spaceGroups: readonly SidebarProjectSnapshot[];
  activeSpaceId: string | null;
}) {
  const gt = useGT();
  const tasks = useTasksStore((state) => state.tasks);
  const count = taskSections({
    tasks: tasks.filter((task) => task.status !== "done"),
    groups,
    listedGroups: spaceGroups,
    activeSpaceId,
  }).reduce((total, section) => total + section.tasks.length, 0);
  return (
    <SidebarPageButton
      to="/tasks"
      keyCode="KeyT"
      icon={<ListTodoIcon aria-hidden />}
      name={gt`Tasks`}
      openLabel={gt`Open Tasks (Alt+T)`}
      closeLabel={gt`Close Tasks (Alt+T)`}
      count={count}
    />
  );
}
