import { useGT } from "gt-react";

import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { isTaskInGroup } from "./tasksStore";

const NO_PROJECT = "none";

/** The key a new task in this group gets: that of the project the group opens threads in. */
export function groupProjectKey(group: SidebarProjectSnapshot): string | null {
  const member =
    group.memberProjects.find(
      (candidate) => candidate.environmentId === group.environmentId && candidate.id === group.id,
    ) ?? group.memberProjects[0];
  return member?.physicalProjectKey ?? null;
}

export function ProjectSelect({
  id,
  label,
  groups,
  projectKey,
  noneLabel,
  onChange,
}: {
  id?: string;
  label?: string;
  groups: readonly SidebarProjectSnapshot[];
  projectKey: string | null;
  /** What picking none means, when it is not "No project". */
  noneLabel?: string;
  onChange: (projectKey: string | null) => void;
}) {
  const gt = useGT();
  const selected = groups.find((group) => isTaskInGroup({ projectKey }, group));
  const noProject = noneLabel ?? gt`No project`;
  return (
    <Select
      value={selected?.projectKey ?? NO_PROJECT}
      onValueChange={(value) => {
        const group = groups.find((candidate) => candidate.projectKey === value);
        onChange(group ? groupProjectKey(group) : null);
      }}
    >
      <SelectTrigger id={id} aria-label={label}>
        <SelectValue>{selected?.displayName ?? noProject}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        <SelectItem value={NO_PROJECT}>{noProject}</SelectItem>
        {groups.map((group) => (
          <SelectItem key={group.projectKey} value={group.projectKey}>
            {group.displayName}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
