import { T, useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../components/ui/input-group";
import { Label } from "../components/ui/label";
import { foldText } from "../lib/foldText";
import { findSkillGroup, useSkillGroupsStore } from "./skillGroupsStore";

export interface SkillGroupEditor {
  /** `null` makes a new group. */
  readonly id: string | null;
  readonly name: string;
  readonly skills: readonly string[];
}

/** Mount it per editor: the form reads its starting values once. */
export function SkillGroupDialog({
  editor,
  names,
  onClose,
}: {
  editor: SkillGroupEditor;
  /** Every skill in view. */
  names: readonly string[];
  onClose: () => void;
}) {
  const gt = useGT();
  const id = useId();
  const groups = useSkillGroupsStore((state) => state.groups);
  const saveGroup = useSkillGroupsStore((state) => state.saveGroup);
  const [name, setName] = useState(editor.name);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(editor.skills.map((skill) => skill.toLowerCase())),
  );
  const [query, setQuery] = useState("");
  const wanted = foldText(query.trim());
  const shown = names.filter((skill) => foldText(skill).includes(wanted));
  const toggle = (skill: string) => {
    const next = new Set(chosen);
    if (!next.delete(skill)) next.add(skill);
    setChosen(next);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() === "") return;
            saveGroup({ id: editor.id, name: name.trim(), skills: [...chosen] });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editor.id === null ? gt`New skill group` : gt`Edit skill group`}
            </DialogTitle>
            <DialogDescription>
              <T>Groups only organize this list. They change nothing for your agents.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-name`}>{gt({
                context: "label, name of a group of skills",
              })`Name`}</Label>
              <Input
                id={`${id}-name`}
                autoFocus
                maxLength={40}
                placeholder={gt`Design`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">
                {gt`Skills (${{ count: chosen.size }})`}
              </legend>
              <InputGroup>
                <InputGroupAddon>
                  <SearchIcon aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  aria-label={gt`Find skills to add`}
                  placeholder={gt`Find skills to add`}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter here picks from the search instead of saving the group.
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    if (shown.length === 1) toggle(shown[0]!.toLowerCase());
                  }}
                />
              </InputGroup>
              <div className="-mx-2 h-64 overflow-y-auto">
                {shown.map((skill) => {
                  const key = skill.toLowerCase();
                  const other = findSkillGroup(groups, skill);
                  return (
                    <label
                      key={skill}
                      className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 hover:bg-accent"
                    >
                      <Checkbox checked={chosen.has(key)} onCheckedChange={() => toggle(key)} />
                      <span className="min-w-0 flex-1 truncate text-sm">{skill}</span>
                      {other && other.id !== editor.id ? (
                        <span className="max-w-32 truncate text-xs text-muted-foreground">
                          {other.name}
                        </span>
                      ) : null}
                    </label>
                  );
                })}
                {shown.length === 0 ? (
                  <p role="status" className="px-2 py-6 text-center text-sm text-muted-foreground">
                    <T>No skill matches</T>
                  </p>
                ) : null}
              </div>
            </fieldset>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={name.trim() === ""}>
              {editor.id === null ? gt`Create group` : gt`Save`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
