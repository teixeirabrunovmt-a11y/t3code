import { T, useGT } from "gt-react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  DownloadIcon,
  EllipsisIcon,
  FolderPlusIcon,
  PencilIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";

import { Button } from "../components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../components/ui/menu";
import { cn } from "../lib/utils";
import { readLocalApi } from "../localApi";
import type { SkillGroupEditor } from "./SkillGroupDialog";
import { findSkillGroup, useSkillGroupsStore, type SkillGroup } from "./skillGroupsStore";
import type { LabeledSkill } from "./skillLabels";
import { useSkillTagsStore, type SkillCaller } from "./skillTagsStore";

const NO_GROUP = "";

/** What can be done with one skill, besides its switch. */
export function SkillMenu({
  skill: { name, facts, callerToWrite },
  onEditGroup,
  onEditTags,
  onUpdate,
}: {
  skill: LabeledSkill;
  onEditGroup: (editor: SkillGroupEditor) => void;
  onEditTags: () => void;
  onUpdate: () => void;
}) {
  const gt = useGT();
  const groups = useSkillGroupsStore((state) => state.groups);
  const placeSkill = useSkillGroupsStore((state) => state.placeSkill);
  const setCaller = useSkillTagsStore((state) => state.setCaller);
  const written = facts?.onlyUser === undefined ? null : facts.onlyUser ? "me" : "agents";
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button size="icon-xs" variant="ghost-muted" aria-label={gt`Actions for ${{ name }}`} />
        }
      >
        <EllipsisIcon aria-hidden />
      </MenuTrigger>
      <MenuPopup align="end" className="max-w-72">
        {facts?.update ? (
          <MenuItem onClick={onUpdate}>
            <DownloadIcon />
            <T>Update in chat</T>
          </MenuItem>
        ) : null}
        <MenuItem onClick={onEditTags}>
          <TagIcon />
          <T>Edit tags and author</T>
        </MenuItem>
        <MenuSeparator />
        {written !== null ? (
          <>
            <MenuGroup>
              <MenuGroupLabel>{gt`Who calls it`}</MenuGroupLabel>
              <MenuRadioGroup
                value={callerToWrite ?? written}
                onValueChange={(caller: SkillCaller) =>
                  setCaller(name, caller === written ? null : caller)
                }
              >
                <MenuRadioItem closeOnClick value="agents">
                  <T>You, and agents on their own</T>
                </MenuRadioItem>
                <MenuRadioItem closeOnClick value="me">
                  <T>Only you</T>
                </MenuRadioItem>
              </MenuRadioGroup>
            </MenuGroup>
            <MenuSeparator />
          </>
        ) : null}
        {groups.length > 0 ? (
          <>
            <MenuGroup>
              <MenuGroupLabel>{gt`Group`}</MenuGroupLabel>
              <MenuRadioGroup
                value={findSkillGroup(groups, name)?.id ?? NO_GROUP}
                onValueChange={(id: string) => placeSkill(name, id === NO_GROUP ? null : id)}
              >
                {groups.map((group) => (
                  <MenuRadioItem closeOnClick key={group.id} value={group.id}>
                    {group.name}
                  </MenuRadioItem>
                ))}
                <MenuRadioItem closeOnClick value={NO_GROUP}>
                  <T>No group</T>
                </MenuRadioItem>
              </MenuRadioGroup>
            </MenuGroup>
            <MenuSeparator />
          </>
        ) : null}
        <MenuItem onClick={() => onEditGroup({ id: null, name: "", skills: [name] })}>
          <FolderPlusIcon />
          <T>New group with this skill</T>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function FoldButton({
  title,
  count,
  expanded,
  onToggle,
}: {
  title: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <h3 className="min-w-0 flex-1">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ChevronDownIcon
          aria-hidden
          className={cn("size-3.5 shrink-0 transition-transform", !expanded && "-rotate-90")}
        />
        <span className="min-w-0 truncate">{title}</span>
        <span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>
      </button>
    </h3>
  );
}

export function AuthorHeader({
  author,
  count,
  updates,
  expanded,
  onToggle,
  onUpdate,
}: {
  author: string;
  count: number;
  /** How many have a new version. */
  updates: number;
  expanded: boolean;
  onToggle: () => void;
  onUpdate: () => void;
}) {
  const gt = useGT();
  return (
    <div className="flex items-center gap-1 pr-3">
      <FoldButton title={author} count={count} expanded={expanded} onToggle={onToggle} />
      {updates > 0 ? (
        <Button
          size="xs"
          variant="ghost"
          aria-label={gt`Update ${{ count: updates }} by ${{ author }} in chat`}
          onClick={onUpdate}
        >
          <DownloadIcon aria-hidden />
          {gt`Update ${{ count: updates }}`}
        </Button>
      ) : null}
    </div>
  );
}

export function SkillGroupHeader({
  group,
  count,
  expanded,
  onEditGroup,
}: {
  group: SkillGroup;
  count: number;
  expanded: boolean;
  onEditGroup: (editor: SkillGroupEditor) => void;
}) {
  const gt = useGT();
  const groups = useSkillGroupsStore((state) => state.groups);
  const toggleGroup = useSkillGroupsStore((state) => state.toggleGroup);
  const moveGroup = useSkillGroupsStore((state) => state.moveGroup);
  const deleteGroup = useSkillGroupsStore((state) => state.deleteGroup);
  const confirmDelete = async () => {
    const confirmed = await readLocalApi()?.dialogs.confirm(
      gt`Delete the group "${{ name: group.name }}"? Its skills stay installed.`,
      { variant: "destructive" },
    );
    if (confirmed) deleteGroup(group.id);
  };
  return (
    <div className="flex items-center gap-1 pr-3">
      <FoldButton
        title={group.name}
        count={count}
        expanded={expanded}
        onToggle={() => toggleGroup(group.id)}
      />
      <Menu>
        <MenuTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Actions for the group ${{ name: group.name }}`}
            />
          }
        >
          <EllipsisIcon aria-hidden />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={() => onEditGroup(group)}>
            <PencilIcon />
            <T>Edit name and skills</T>
          </MenuItem>
          <MenuItem disabled={groups[0] === group} onClick={() => moveGroup(group.id, -1)}>
            <ArrowUpIcon />
            <T>Move up</T>
          </MenuItem>
          <MenuItem disabled={groups.at(-1) === group} onClick={() => moveGroup(group.id, 1)}>
            <ArrowDownIcon />
            <T>Move down</T>
          </MenuItem>
          <MenuSeparator />
          <MenuItem variant="destructive" onClick={() => void confirmDelete()}>
            <Trash2Icon />
            <T>Delete group</T>
          </MenuItem>
        </MenuPopup>
      </Menu>
    </div>
  );
}
