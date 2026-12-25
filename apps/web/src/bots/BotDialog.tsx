import type { EnvironmentId, ModelSelection, RuntimeMode } from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { useAtomValue } from "@effect/atom-react";
import { T, useGT, useMessages } from "gt-react";
import { ChevronRightIcon } from "lucide-react";
import { useId, useState } from "react";

import { ProviderModelPicker } from "../components/chat/ProviderModelPicker";
import { runtimeModeConfig, runtimeModeOptions } from "../components/chat/runtimeModeConfig";
import { TraitsPicker } from "../components/chat/TraitsPicker";
import { Button } from "../components/ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../components/ui/collapsible";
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
import { useEnvironmentSettings, usePrimarySettings } from "../hooks/useSettings";
import { getCustomModelOptionsByInstance } from "../modelSelection";
import {
  providerInstanceEntriesFor,
  resolveProjectDefaultProviderModelSelection,
} from "../providerInstances";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { ColorField, ProjectsField } from "../spaces/dialogFields";
import { usePrimaryEnvironmentId } from "../state/environments";
import {
  primaryServerProvidersIgnoringCheckedAtAtom,
  providersIgnoringCheckedAtAtom,
} from "../state/server";
import { BotBadge } from "./BotBadge";
import { isBotInGroup, setBotInGroup, useBotsStore, type Bot, type BotDraft } from "./botsStore";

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

/** Mount it with a key per captain: the form reads its starting values once. */
export function BotDialog({
  bot,
  groups,
}: {
  bot: Bot;
  groups: readonly SidebarProjectSnapshot[];
}) {
  const gt = useGT();
  const m = useMessages();
  const threadGroupsEnabled = usePrimarySettings((settings) => settings.threadGroupsEnabled);
  const id = useId();
  const setEditor = useBotsStore((state) => state.setEditor);
  const updateBot = useBotsStore((state) => state.updateBot);
  const [draft, setDraft] = useState<BotDraft>(bot);
  const update = (change: Partial<BotDraft>) => setDraft((current) => ({ ...current, ...change }));
  const name = draft.name.trim();
  const permissionLabel = (mode: RuntimeMode | null) =>
    mode === null ? gt`Project default` : m(runtimeModeConfig[mode].label);
  const isIncomplete = name === "";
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
            if (event.target !== event.currentTarget || isIncomplete) return;
            setEditor(null);
            updateBot({ ...draft, id: bot.id, home: bot.home, name });
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <T>Edit captain</T>
            </DialogTitle>
            <DialogDescription>
              <T>A conversation keeps the settings it started with. Notes apply right away.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex items-end gap-3">
              <BotBadge bot={draft} size="xl" motion="lively" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor={`${id}-name`}>{gt({
                  context: "label, name of a captain",
                })`Name`}</Label>
                <Input
                  id={`${id}-name`}
                  autoFocus
                  maxLength={40}
                  value={draft.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </div>
            </div>
            <ColorField value={draft.color} onChange={(color) => update({ color })} />
            <ProjectsField
              groups={groups}
              isChecked={(group) => isBotInGroup(draft, group)}
              onToggle={(group) =>
                setDraft((current) => setBotInGroup(current, group, !isBotInGroup(current, group)))
              }
            />
            {threadGroupsEnabled ? null : (
              <p className="text-sm text-muted-foreground">
                <T>Turn on Thread groups in Settings, under Labs, to follow the crew.</T>
              </p>
            )}
            <Collapsible>
              <CollapsibleTrigger
                render={<Button type="button" size="sm" variant="ghost" className="group -ml-2" />}
              >
                <ChevronRightIcon
                  aria-hidden
                  className="transition-transform group-data-panel-open:rotate-90"
                />
                <T>Advanced</T>
              </CollapsibleTrigger>
              <CollapsiblePanel>
                <div className="flex flex-col gap-4 px-0.5 pt-2 pb-1">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`${id}-instructions`}>{gt`Instructions`}</Label>
                    <Textarea
                      id={`${id}-instructions`}
                      className="max-h-64 overflow-y-auto"
                      rows={4}
                      maxLength={20_000}
                      value={draft.instructions}
                      placeholder={gt`Rules that always hold. Leave empty to let the captain write its own.`}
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
                        update({
                          runtimeMode: runtimeModeOptions.find((mode) => mode === value) ?? null,
                        })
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
                  <p className="text-xs text-muted-foreground">
                    <T>The crew uses the same model and permissions.</T>
                  </p>
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditor(null)}>
              <T context="button, closes a dialog without saving">Cancel</T>
            </Button>
            <Button type="submit" disabled={isIncomplete}>
              <T>Save</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
