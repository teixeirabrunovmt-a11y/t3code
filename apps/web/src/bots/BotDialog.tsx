import type { EnvironmentId, ModelSelection, RuntimeMode } from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { useAtomValue } from "@effect/atom-react";
import { T, useGT, useMessages } from "gt-react";
import { PencilIcon } from "lucide-react";
import { useId, useState } from "react";

import { ProviderModelPicker } from "../components/chat/ProviderModelPicker";
import { runtimeModeConfig, runtimeModeOptions } from "../components/chat/runtimeModeConfig";
import { TraitsPicker } from "../components/chat/TraitsPicker";
import { EmojiPane } from "../components/settings/ProjectIconPickerDialog";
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
import { Switch } from "../components/ui/switch";
import { Textarea } from "../components/ui/textarea";
import { useEnvironmentSettings, usePrimarySettings } from "../hooks/useSettings";
import { getCustomModelOptionsByInstance } from "../modelSelection";
import {
  providerInstanceEntriesFor,
  resolveProjectDefaultProviderModelSelection,
} from "../providerInstances";
import { firstEmoji } from "../projectIconOptions";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { ColorField, ProjectsField } from "../spaces/dialogFields";
import { SPACE_COLORS } from "../spaces/spacesStore";
import { usePrimaryEnvironmentId } from "../state/environments";
import {
  primaryServerProvidersIgnoringCheckedAtAtom,
  providersIgnoringCheckedAtAtom,
} from "../state/server";
import { BotBadge } from "./BotBadge";
import { BOT_EMOJI_CATEGORIES, unusedBotEmoji } from "./botFaces";
import {
  isBotInGroup,
  setBotInGroup,
  useBotsStore,
  type Bot,
  type BotDraft,
  type BotEditor,
} from "./botsStore";

const PROJECT_DEFAULT = "default";

function BotModelPicker({
  environmentId,
  value,
  onChange,
}: {
  environmentId: EnvironmentId;
  value: ModelSelection;
  onChange: (value: ModelSelection) => void;
}) {
  const settings = useEnvironmentSettings(environmentId);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId));
  const entries = providerInstanceEntriesFor(providers, settings, null);
  const entry = entries.find((candidate) => candidate.instanceId === value.instanceId);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ProviderModelPicker
        environmentId={environmentId}
        activeInstanceId={value.instanceId}
        model={value.model}
        lockedProvider={null}
        instanceEntries={entries}
        modelOptionsByInstance={getCustomModelOptionsByInstance(
          settings,
          providers,
          value.instanceId,
          value.model,
        )}
        isComposerOwned={false}
        onInstanceModelChange={(instanceId, model) => {
          if (instanceId === value.instanceId && model === value.model) return;
          onChange(createModelSelection(instanceId, model));
        }}
      />
      {entry ? (
        <TraitsPicker
          provider={entry.driverKind}
          models={entry.models}
          model={value.model}
          modelOptions={value.options ?? []}
          allowPromptInjectedEffort={false}
          onModelOptionsChange={(options) =>
            onChange(createModelSelection(value.instanceId, value.model, options))
          }
        />
      ) : null}
    </div>
  );
}

function ModelField({
  value,
  onChange,
}: {
  value: ModelSelection | null;
  onChange: (value: ModelSelection | null) => void;
}) {
  const gt = useGT();
  const id = useId();
  const environmentId = usePrimaryEnvironmentId();
  const settings = usePrimarySettings();
  const providers = useAtomValue(primaryServerProvidersIgnoringCheckedAtAtom);
  const automatic =
    settings.defaultModelSelection ??
    resolveProjectDefaultProviderModelSelection(providers, settings, null);
  const labels = {
    [PROJECT_DEFAULT]: gt`Project default`,
    chosen: gt`Always the same model`,
  };
  const mode = value === null ? PROJECT_DEFAULT : "chosen";
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{gt`Model`}</Label>
      <Select
        value={mode}
        onValueChange={(next) => onChange(next === "chosen" ? (value ?? automatic) : null)}
      >
        <SelectTrigger id={id}>
          <SelectValue>{labels[mode]}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          <SelectItem value={PROJECT_DEFAULT}>{labels[PROJECT_DEFAULT]}</SelectItem>
          <SelectItem value="chosen" disabled={environmentId === null || automatic === null}>
            {labels.chosen}
          </SelectItem>
        </SelectPopup>
      </Select>
      {value !== null && environmentId !== null ? (
        <BotModelPicker environmentId={environmentId} value={value} onChange={onChange} />
      ) : null}
    </div>
  );
}

function newBotDraft(bots: readonly Bot[], projectKeys: readonly string[]): BotDraft {
  return {
    name: "",
    emoji: unusedBotEmoji(bots.map((bot) => bot.emoji)),
    disc: true,
    color:
      SPACE_COLORS.find((color) => bots.every((bot) => bot.color !== color)) ?? SPACE_COLORS[0],
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
    workspace: "worktree",
    projectKeys,
  };
}

/** Mount it with a key per editor: the form reads its starting values once. */
export function BotDialog({
  editor,
  groups,
}: {
  editor: Exclude<BotEditor, { kind: "memory" }>;
  groups: readonly SidebarProjectSnapshot[];
}) {
  const gt = useGT();
  const m = useMessages();
  const id = useId();
  const bots = useBotsStore((state) => state.bots);
  const setEditor = useBotsStore((state) => state.setEditor);
  const createBot = useBotsStore((state) => state.createBot);
  const updateBot = useBotsStore((state) => state.updateBot);
  const [draft, setDraft] = useState<BotDraft>(
    () =>
      (editor.kind === "edit" ? bots.find((bot) => bot.id === editor.botId) : undefined) ??
      newBotDraft(bots, editor.kind === "create" ? editor.projectKeys : []),
  );
  const [choosingFace, setChoosingFace] = useState(false);
  const update = (change: Partial<BotDraft>) => setDraft((current) => ({ ...current, ...change }));
  const name = draft.name.trim();
  const permissionLabel = (mode: RuntimeMode | null) =>
    mode === null ? gt`Project default` : m(runtimeModeConfig[mode].label);
  const workspaceLabels = {
    worktree: gt`A separate worktree for each thread`,
    local: gt`The project folder`,
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) setEditor(null);
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            // A portalled picker's own form events bubble here through React.
            if (event.target !== event.currentTarget || name === "") return;
            if (editor.kind === "edit") updateBot({ ...draft, id: editor.botId, name });
            else createBot({ ...draft, name });
            setEditor(null);
          }}
        >
          <DialogHeader>
            <DialogTitle>{editor.kind === "edit" ? gt`Edit bot` : gt`New bot`}</DialogTitle>
            <DialogDescription>
              {editor.kind === "edit" ? (
                <T>Changes apply to new threads. Open threads keep what they started with.</T>
              ) : (
                <T>A bot starts threads with its own instructions and memory.</T>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex items-end gap-3">
              <button
                type="button"
                aria-label={gt`Choose a face`}
                aria-expanded={choosingFace}
                onClick={() => setChoosingFace(!choosingFace)}
                className="relative shrink-0 cursor-pointer rounded-full outline-none hover:brightness-105 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <BotBadge bot={draft} size="xl" />
                <span className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border bg-popover text-muted-foreground">
                  <PencilIcon aria-hidden className="size-3" />
                </span>
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor={`${id}-name`}>{gt({
                  context: "label, name of a bot",
                })`Name`}</Label>
                <Input
                  id={`${id}-name`}
                  autoFocus
                  maxLength={40}
                  value={draft.name}
                  placeholder={gt`Reviewer`}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </div>
            </div>
            {choosingFace ? (
              <EmojiPane
                draft={{ emoji: draft.emoji ?? "" }}
                categories={BOT_EMOJI_CATEGORIES}
                pickedEmoji={draft.emoji ?? ""}
                onPickedEmojiChange={() => setChoosingFace(false)}
                // Text that is not an emoji yet keeps the face the bot has.
                onDraftChange={({ emoji }) => update({ emoji: firstEmoji(emoji) ?? draft.emoji })}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  setChoosingFace(false);
                }}
              />
            ) : null}
            <ColorField value={draft.color} onChange={(color) => update({ color })} />
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`${id}-disc`}>{gt`Color behind the emoji`}</Label>
              <Switch
                id={`${id}-disc`}
                checked={draft.disc}
                onCheckedChange={(disc) => update({ disc })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-instructions`}>{gt`Instructions`}</Label>
              <Textarea
                id={`${id}-instructions`}
                className="max-h-64 overflow-y-auto"
                rows={6}
                maxLength={20_000}
                value={draft.instructions}
                placeholder={gt`What this bot does, how it should work, and what it must not do`}
                onChange={(event) => update({ instructions: event.target.value })}
              />
            </div>
            <ModelField
              value={draft.modelSelection}
              onChange={(modelSelection) => update({ modelSelection })}
            />
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-permission`}>{gt`Permissions`}</Label>
              <Select
                value={draft.runtimeMode ?? PROJECT_DEFAULT}
                onValueChange={(value) =>
                  update({ runtimeMode: runtimeModeOptions.find((mode) => mode === value) ?? null })
                }
              >
                <SelectTrigger id={`${id}-permission`}>
                  <SelectValue>{permissionLabel(draft.runtimeMode)}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  {[null, ...runtimeModeOptions].map((mode) => (
                    <SelectItem key={mode ?? PROJECT_DEFAULT} value={mode ?? PROJECT_DEFAULT}>
                      {permissionLabel(mode)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-workspace`}>{gt`Works in`}</Label>
              <Select
                value={draft.workspace}
                onValueChange={(value) =>
                  update({ workspace: value === "local" ? "local" : "worktree" })
                }
              >
                <SelectTrigger id={`${id}-workspace`}>
                  <SelectValue>{workspaceLabels[draft.workspace]}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="worktree">{workspaceLabels.worktree}</SelectItem>
                  <SelectItem value="local">{workspaceLabels.local}</SelectItem>
                </SelectPopup>
              </Select>
              <p className="text-xs text-muted-foreground">
                <T>Projects without Git always use the project folder.</T>
              </p>
            </div>
            <ProjectsField
              groups={groups}
              isChecked={(group) => isBotInGroup(draft, group)}
              onToggle={(group) =>
                setDraft((current) => setBotInGroup(current, group, !isBotInGroup(current, group)))
              }
            />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditor(null)}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={name === ""}>
              {editor.kind === "edit" ? gt`Save` : gt`Create bot`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
