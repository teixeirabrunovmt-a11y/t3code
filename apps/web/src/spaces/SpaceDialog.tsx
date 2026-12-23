import { T, useGT } from "gt-react";
import { useId, useRef, useState } from "react";

import { openCommandPalette } from "../commandPaletteBus";
import { Button } from "../components/ui/button";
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
import { Label } from "../components/ui/label";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { ColorField, ProjectsField } from "./dialogFields";
import {
  isGroupInSpace,
  SPACE_COLORS,
  toggleGroupInSpace,
  useSpacesStore,
  type Space,
  type SpaceEditor,
} from "./spacesStore";

/** Mount it with a key per editor: the form reads its starting values once. */
export function SpaceDialog({
  editor,
  groups,
  onSelectSpace,
}: {
  editor: SpaceEditor;
  groups: readonly SidebarProjectSnapshot[];
  onSelectSpace: (id: string) => void;
}) {
  const gt = useGT();
  const id = useId();
  const spaces = useSpacesStore((state) => state.spaces);
  const setEditor = useSpacesStore((state) => state.setEditor);
  const createSpace = useSpacesStore((state) => state.createSpace);
  const updateSpace = useSpacesStore((state) => state.updateSpace);
  const [draft, setDraft] = useState<Space>(
    () =>
      (editor.kind === "edit"
        ? spaces.find((space) => space.id === editor.spaceId)
        : undefined) ?? {
        id: "",
        name: "",
        color:
          SPACE_COLORS.find((color) => spaces.every((space) => space.color !== color)) ??
          SPACE_COLORS[0],
        projectKeys: editor.kind === "create" ? editor.projectKeys : [],
      },
  );
  const name = draft.name.trim();
  const nameRef = useRef<HTMLInputElement>(null);
  const save = () => {
    if (editor.kind === "edit") updateSpace({ ...draft, name });
    else createSpace({ name, color: draft.color, projectKeys: draft.projectKeys });
    setEditor(null);
  };
  const saveAndAddProject = () => {
    if (name === "") {
      nameRef.current?.reportValidity();
      return;
    }
    save();
    // A new project joins the active space; creating a space already enters it.
    if (editor.kind === "edit") onSelectSpace(editor.spaceId);
    openCommandPalette({ open: "add-project" });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) setEditor(null);
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (name !== "") save();
          }}
        >
          <DialogHeader>
            <DialogTitle>{editor.kind === "edit" ? gt`Edit space` : gt`New space`}</DialogTitle>
            <DialogDescription>
              <T>The sidebar shows only the projects of the space you are in.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-name`}>{gt({
                context: "label, name of a space",
              })`Name`}</Label>
              <Input
                id={`${id}-name`}
                ref={nameRef}
                autoFocus
                required
                maxLength={40}
                value={draft.name}
                placeholder={gt`Work, Personal, or start with an emoji`}
                onChange={(event) => {
                  const next = event.target.value;
                  setDraft((current) => ({ ...current, name: next }));
                }}
              />
            </div>
            <ColorField
              value={draft.color}
              onChange={(color) => setDraft((current) => ({ ...current, color }))}
            />
            <ProjectsField
              groups={groups}
              isChecked={(group) => isGroupInSpace(group, draft)}
              onToggle={(group) => setDraft((current) => toggleGroupInSpace(current, group))}
              onAddProject={saveAndAddProject}
            />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditor(null)}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={name === ""}>
              {editor.kind === "edit" ? gt`Save` : gt`Create space`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
