import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { useEffect, useId, useState } from "react";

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
import { Label } from "../components/ui/label";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Textarea } from "../components/ui/textarea";
import { useStableCallback } from "../hooks/useStableCallback";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { useEnvironments, usePrimaryEnvironmentId } from "../state/environments";
import { readBotMemory, writeBotMemory, type BotMemoryFile } from "./botMemory";
import { botMemoryFileName } from "./botMessage";
import { isBotInGroup, useBotsStore, type Bot } from "./botsStore";

interface MemoryOption extends BotMemoryFile {
  readonly key: string;
  readonly label: string;
}

function useMemoryOptions(
  bot: Bot,
  groups: readonly SidebarProjectSnapshot[],
): readonly MemoryOption[] {
  const gt = useGT();
  const { environments } = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const members = groups
    .filter((group) => isBotInGroup(bot, group))
    .flatMap((group) =>
      group.memberProjects.map((member) => ({ member, title: group.displayName })),
    );
  const environmentIds = new Set<EnvironmentId>([
    ...(primaryEnvironmentId === null ? [] : [primaryEnvironmentId]),
    ...members.map(({ member }) => member.environmentId),
  ]);
  // Memory lives on the machine a thread runs on, so machines need names once there are two.
  const named = (label: string, machine: string) =>
    environmentIds.size > 1 ? `${label} (${machine})` : label;
  return environments.flatMap((environment): MemoryOption[] => {
    const { environmentId } = environment;
    const root = environment.serverConfig?.scratchWorkspaceRoot;
    if (!environmentIds.has(environmentId) || !root) return [];
    const files = [
      { label: gt`Every project`, project: null },
      ...members
        .filter(({ member }) => member.environmentId === environmentId)
        .map(({ member, title }) => ({ label: title, project: { id: member.id, title } })),
    ];
    return files.map(({ label, project }) => {
      const name = botMemoryFileName(bot, project);
      return {
        environmentId,
        root,
        name,
        key: `${environmentId}:${name}`,
        label: named(label, environment.label),
      };
    });
  });
}

type EditorState =
  | { readonly kind: "loading" }
  | { readonly kind: "failed"; readonly message: string }
  | {
      readonly kind: "ready";
      /** The file as last read, to notice a bot that wrote to it meanwhile. */
      readonly saved: string;
      readonly text: string;
      readonly saving: boolean;
      readonly notice: string | null;
    };

/** Mount it with a key per file: it reads the file once. */
function MemoryEditor({ file, onClose }: { file: MemoryOption; onClose: () => void }) {
  const gt = useGT();
  const m = useMessages();
  const id = useId();
  const [state, setState] = useState<EditorState>({ kind: "loading" });
  const load = useStableCallback(async (isCurrent: () => boolean) => {
    try {
      const saved = await readBotMemory(file);
      if (isCurrent()) {
        setState({ kind: "ready", saved, text: saved, saving: false, notice: null });
      }
    } catch (error) {
      if (!isCurrent()) return;
      setState({
        kind: "failed",
        message: thrownErrorMessage(error, m) ?? gt`Could not read this memory.`,
      });
    }
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the file from the server when the editor opens
  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const save = async () => {
    if (state.kind !== "ready" || state.saving) return;
    const { text, saved } = state;
    if (text === saved) {
      onClose();
      return;
    }
    setState({ ...state, saving: true, notice: null });
    try {
      const latest = await readBotMemory(file);
      if (latest !== saved) {
        setState({
          kind: "ready",
          saved: latest,
          text,
          saving: false,
          notice: gt`The bot changed this file while you were editing. Save again to replace its version, or cancel and reopen to see it.`,
        });
        return;
      }
      await writeBotMemory(file, text);
      onClose();
    } catch (error) {
      setState({
        kind: "ready",
        saved,
        text,
        saving: false,
        notice: thrownErrorMessage(error, m) ?? gt`Could not save this memory.`,
      });
    }
  };
  const ready = state.kind === "ready";
  return (
    <>
      <DialogPanel>
        <div className="flex flex-col gap-2">
          <Label htmlFor={id}>{gt`Notes`}</Label>
          <Textarea
            id={id}
            className="max-h-96 overflow-y-auto"
            rows={12}
            disabled={!ready}
            value={ready ? state.text : ""}
            placeholder={state.kind === "loading" ? gt`Loading…` : gt`Nothing remembered yet`}
            onChange={(event) => {
              const text = event.target.value;
              setState((current) => (current.kind === "ready" ? { ...current, text } : current));
            }}
          />
          <p className="text-xs break-all text-muted-foreground">
            {file.root.replace(/[\\/]+$/, "")}
            {file.root.includes("\\") ? "\\" : "/"}
            {file.name}
          </p>
          {state.kind === "failed" || (ready && state.notice !== null) ? (
            <p role="alert" className="text-sm text-destructive-foreground">
              {state.kind === "failed" ? state.message : state.notice}
            </p>
          ) : null}
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          <T context="button, closes a dialog without saving">Cancel</T>
        </Button>
        <Button
          type="button"
          disabled={!ready || state.saving}
          onClick={() => void save()}
        >{gt`Save`}</Button>
      </DialogFooter>
    </>
  );
}

export function BotMemoryDialog({
  bot,
  groups,
}: {
  bot: Bot;
  groups: readonly SidebarProjectSnapshot[];
}) {
  const gt = useGT();
  const id = useId();
  const setEditor = useBotsStore((state) => state.setEditor);
  const options = useMemoryOptions(bot, groups);
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const file = options.find((option) => option.key === chosenKey) ?? options[0];
  const close = () => setEditor(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogPopup className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{gt`Memory of ${{ name: bot.name }}`}</DialogTitle>
          <DialogDescription>
            <T>The bot reads these notes before it starts and adds to them as it learns.</T>
          </DialogDescription>
        </DialogHeader>
        {file === undefined ? (
          <DialogPanel>
            <p className="text-sm text-muted-foreground">
              <T>Memory needs a connected machine that has a Scratch folder.</T>
            </p>
          </DialogPanel>
        ) : (
          <>
            {options.length > 1 ? (
              <div className="flex flex-col gap-2 px-6 pb-4">
                <Label htmlFor={id}>{gt`About`}</Label>
                <Select value={file.key} onValueChange={(key) => setChosenKey(key)}>
                  <SelectTrigger id={id}>
                    <SelectValue>{file.label}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    {options.map((option) => (
                      <SelectItem key={option.key} value={option.key}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            ) : null}
            <MemoryEditor key={file.key} file={file} onClose={close} />
          </>
        )}
      </DialogPopup>
    </Dialog>
  );
}
