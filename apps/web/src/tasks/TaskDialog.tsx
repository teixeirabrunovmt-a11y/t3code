import { T, useGT } from "gt-react";
import { useId, useState } from "react";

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
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Textarea } from "../components/ui/textarea";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { useSpacesStore } from "../spaces/spacesStore";
import { ProjectSelect } from "./ProjectSelect";
import { useTasksStore, type Task, type TaskDraft } from "./tasksStore";

const NO_SPACE = "none";

function SpaceField({
  spaceId,
  onChange,
}: {
  spaceId: string | null;
  onChange: (spaceId: string | null) => void;
}) {
  const gt = useGT();
  const id = useId();
  const spaces = useSpacesStore((state) => state.spaces);
  const selected = spaces.find((space) => space.id === spaceId);
  if (spaces.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{gt`Space`}</Label>
      <Select
        value={selected?.id ?? NO_SPACE}
        onValueChange={(value) => onChange(value === NO_SPACE ? null : value)}
      >
        <SelectTrigger id={id}>
          <SelectValue>{selected?.name ?? gt`No space`}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          <SelectItem value={NO_SPACE}>{gt`No space`}</SelectItem>
          {spaces.map((space) => (
            <SelectItem key={space.id} value={space.id}>
              {space.name}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
}

/** Mount it with a key per task: the form reads its starting values once. */
export function TaskDialog({
  task,
  groups,
  onClose,
}: {
  task: Task;
  groups: readonly SidebarProjectSnapshot[];
  onClose: () => void;
}) {
  const gt = useGT();
  const id = useId();
  const updateTask = useTasksStore((state) => state.updateTask);
  const [draft, setDraft] = useState<TaskDraft>({
    title: task.title,
    notes: task.notes,
    projectKey: task.projectKey,
    spaceId: task.spaceId,
  });
  const update = (change: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...change }));
  const title = draft.title.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            // A portalled picker's own form events bubble here through React.
            if (event.target !== event.currentTarget || title === "") return;
            updateTask(task.id, { ...draft, title });
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{gt`Edit task`}</DialogTitle>
            <DialogDescription>
              <T>The agent gets the title and the notes when you send the task to a thread.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-title`}>{gt`Title`}</Label>
              <Input
                id={`${id}-title`}
                autoFocus
                maxLength={200}
                value={draft.title}
                onChange={(event) => update({ title: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-notes`}>{gt`Notes`}</Label>
              <Textarea
                id={`${id}-notes`}
                className="max-h-80 overflow-y-auto"
                rows={8}
                maxLength={20_000}
                value={draft.notes}
                placeholder={gt`Details, links, how to know it is done`}
                onChange={(event) => update({ notes: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-project`}>{gt`Project`}</Label>
              <ProjectSelect
                id={`${id}-project`}
                groups={groups}
                projectKey={draft.projectKey}
                onChange={(projectKey) => update({ projectKey })}
              />
            </div>
            {draft.projectKey === null ? (
              <SpaceField spaceId={draft.spaceId} onChange={(spaceId) => update({ spaceId })} />
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={title === ""}>
              {gt`Save`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
