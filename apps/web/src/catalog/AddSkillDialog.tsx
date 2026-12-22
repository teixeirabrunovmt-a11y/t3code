import type { EnvironmentId } from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { T, useGT, useMessages } from "gt-react";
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
import { Textarea } from "../components/ui/textarea";
import { Toggle, ToggleGroup } from "../components/ui/toggle-group";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { ProjectSelect } from "../tasks/ProjectSelect";
import { findCatalogProject } from "./catalogProject";
import { rescanSkills, writeProjectSkill } from "./catalogWrites";
import { installSkillPrompt, isSkillName, saveSkillPrompt } from "./skillSource";

/** Adds a published skill through an agent, or saves one written here. */
export function AddSkillDialog({
  environmentId,
  groups,
  initialProjectKey,
  onClose,
  onSaved,
}: {
  environmentId: EnvironmentId;
  groups: readonly SidebarProjectSnapshot[];
  initialProjectKey: string | null;
  onClose: () => void;
  /** A skill was written in that project. */
  onSaved: (projectKey: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const id = useId();
  const handleNewThread = useNewThreadHandler();
  const { openScratchProject } = useScratchProject();
  const [mode, setMode] = useState<"link" | "write">("link");
  const [projectKey, setProjectKey] = useState(initialProjectKey);
  const [source, setSource] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const project = findCatalogProject(groups, projectKey);
  const draft = { name: name.trim(), description, instructions };
  const badName = draft.name !== "" && !isSkillName(draft.name);
  const ready =
    mode === "link"
      ? source.trim() !== ""
      : isSkillName(draft.name) && description.trim() !== "" && instructions.trim() !== "";
  const writesHere = mode === "write" && project !== null;

  const continueInChat = async (prompt: string) => {
    const target = project ?? (await openScratchProject(environmentId));
    if (target === null) return;
    await handleNewThread(scopeProjectRef(target.environmentId, target.id), { prompt });
    onClose();
  };
  const submit = async () => {
    setSaving(true);
    setProblem(null);
    try {
      if (mode === "link") {
        await continueInChat(installSkillPrompt(source, project !== null));
      } else if (project === null) {
        await continueInChat(saveSkillPrompt(draft));
      } else if (await writeProjectSkill(project, draft)) {
        await rescanSkills(project.environmentId, project);
        onSaved(projectKey!);
      } else {
        setProblem(gt`This project already has a skill with that name.`);
      }
    } catch (error) {
      setProblem(thrownErrorMessage(error, m) ?? gt`Could not add the skill.`);
    }
    setSaving(false);
  };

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
            if (event.target !== event.currentTarget || !ready || saving) return;
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{gt`Add a skill`}</DialogTitle>
            <DialogDescription>
              {writesHere ? (
                <T>Saves the skill in the project, for all its agents.</T>
              ) : (
                <T>
                  Opens a new chat with the request written, for you to review and send. The agent
                  does the installing.
                </T>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <ToggleGroup
              aria-label={gt`How to add it`}
              value={[mode]}
              onValueChange={([next]) => {
                if (next !== "link" && next !== "write") return;
                setMode(next);
                setProblem(null);
              }}
            >
              <Toggle value="link">{gt`From a link`}</Toggle>
              <Toggle value="write">{gt`Write it`}</Toggle>
            </ToggleGroup>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-project`}>{gt`Where`}</Label>
              <ProjectSelect
                id={`${id}-project`}
                groups={groups}
                projectKey={projectKey}
                noneLabel={gt`All projects`}
                onChange={setProjectKey}
              />
            </div>
            {mode === "link" ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-source`}>{gt`Link or repository`}</Label>
                <Input
                  id={`${id}-source`}
                  autoFocus
                  maxLength={2000}
                  placeholder="https://github.com/owner/repo"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-name`}>{gt`Name`}</Label>
                  <Input
                    id={`${id}-name`}
                    autoFocus
                    maxLength={64}
                    placeholder="release-notes"
                    aria-invalid={badName || undefined}
                    aria-describedby={badName ? `${id}-name-help` : undefined}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                  {badName ? (
                    <p id={`${id}-name-help`} className="text-xs text-destructive-foreground">
                      <T>Use lowercase letters, numbers and single hyphens.</T>
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-description`}>{gt`When to use it`}</Label>
                  <Textarea
                    id={`${id}-description`}
                    rows={2}
                    maxLength={1024}
                    placeholder={gt`Use when writing the notes of a release`}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`${id}-instructions`}>{gt`Instructions`}</Label>
                  <Textarea
                    id={`${id}-instructions`}
                    className="max-h-72 overflow-y-auto"
                    rows={7}
                    maxLength={60_000}
                    placeholder={gt`What the agent should do, step by step`}
                    value={instructions}
                    onChange={(event) => setInstructions(event.target.value)}
                  />
                </div>
              </>
            )}
            {problem !== null ? (
              <p role="alert" className="text-sm text-destructive-foreground">
                {problem}
              </p>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={!ready || saving}>
              {writesHere ? gt`Save skill` : gt`Continue in chat`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
