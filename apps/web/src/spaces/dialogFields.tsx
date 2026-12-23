import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { T, useGT, useMessages } from "gt-react";
import { CheckIcon, FolderPlusIcon } from "lucide-react";
import { useId } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { cn } from "../lib/utils";
import { PROJECT_ICON_COLORS } from "../projectIconColors";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { SPACE_COLOR_CLASS_NAMES } from "./SpaceBadge";
import { SPACE_COLORS, type SpaceColor } from "./spacesStore";

export function ColorField({
  value,
  onChange,
}: {
  value: SpaceColor;
  onChange: (color: SpaceColor) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">
        {gt({ context: "label, colour of a space or a bot" })`Color`}
      </legend>
      <div className="flex flex-wrap gap-2">
        {SPACE_COLORS.map((color) => (
          <label key={color} className="relative grid size-7 cursor-pointer place-items-center">
            <input
              type="radio"
              name={name}
              className="peer sr-only"
              aria-label={m(PROJECT_ICON_COLORS.find((option) => option.value === color)!.label)}
              checked={value === color}
              onChange={() => onChange(color)}
            />
            <span
              className={cn(
                "grid size-6 place-items-center rounded-full text-white *:opacity-0 peer-checked:*:opacity-100 peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-foreground",
                SPACE_COLOR_CLASS_NAMES[color].swatch,
              )}
            >
              <CheckIcon aria-hidden className="size-3.5" strokeWidth={3} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ProjectsField({
  groups,
  isChecked,
  onToggle,
  onAddProject,
}: {
  groups: readonly SidebarProjectSnapshot[];
  isChecked: (group: SidebarProjectSnapshot) => boolean;
  onToggle: (group: SidebarProjectSnapshot) => void;
  onAddProject?: () => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">
        <T>Projects</T>
      </legend>
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <T>No projects yet</T>
        </p>
      ) : (
        <div className="-mx-2 flex flex-col">
          {groups.map((group) => (
            <label
              key={group.projectKey}
              className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 hover:bg-accent"
            >
              <Checkbox checked={isChecked(group)} onCheckedChange={() => onToggle(group)} />
              <ProjectFavicon
                project={group}
                fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
                className="size-4 shrink-0"
              />
              <span className="min-w-0 flex-1 truncate text-sm">{group.displayName}</span>
            </label>
          ))}
        </div>
      )}
      {onAddProject ? (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onAddProject}>
          <FolderPlusIcon aria-hidden />
          <T>Add project</T>
        </Button>
      ) : null}
    </fieldset>
  );
}
