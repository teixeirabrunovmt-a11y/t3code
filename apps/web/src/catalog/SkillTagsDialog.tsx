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
import { readTags, useSkillTagsStore } from "./skillTagsStore";

/** Mount it per skill: the form reads its starting values once. */
export function SkillTagsDialog({
  name,
  knownAuthor,
  onClose,
}: {
  name: string;
  /** The author found on the machine. */
  knownAuthor: string | undefined;
  onClose: () => void;
}) {
  const gt = useGT();
  const id = useId();
  const key = name.toLowerCase();
  const savedTags = useSkillTagsStore((state) => state.tags.get(key));
  const savedAuthor = useSkillTagsStore((state) => state.authors.get(key));
  const saveTags = useSkillTagsStore((state) => state.saveTags);
  const [tags, setTags] = useState(savedTags?.join(", ") ?? "");
  const [author, setAuthor] = useState(savedAuthor ?? knownAuthor ?? "");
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
            const written = author.trim();
            saveTags(
              name,
              readTags(tags),
              written === "" || written === knownAuthor ? null : written,
            );
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{gt`Tags of ${{ name }}`}</DialogTitle>
            <DialogDescription>
              <T>Search and filter by them. They change nothing for your agents.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-tags`}>{gt`Tags, separated by commas`}</Label>
              <Input
                id={`${id}-tags`}
                autoFocus
                maxLength={200}
                placeholder={gt`favorite, mobile`}
                value={tags}
                onChange={(event) => setTags(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-author`}>{gt`Author`}</Label>
              <Input
                id={`${id}-author`}
                maxLength={60}
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
              />
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit">{gt`Save`}</Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
