import type { EnvironmentId, ProjectId, ServerProvider } from "@t3tools/contracts";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";

import { useComposerDraftStore } from "../composerDraftStore";
import type { NewThreadHandler } from "../hooks/useHandleNewThread";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { environmentServerConfigsAtom } from "../state/server";
import { botMessageBlock } from "./botMessage";
import { botThreadGroup, findBotForThreadGroup, useBotsStore, type Bot } from "./botsStore";

interface ProjectTarget {
  readonly environmentId: EnvironmentId;
  readonly id: ProjectId;
}

function canUseModel(providers: readonly ServerProvider[], bot: Bot): boolean {
  return providers.some(
    (provider) => provider.instanceId === bot.modelSelection?.instanceId && provider.enabled,
  );
}

/** Opens the bot's own draft in the project; its thread starts when the user sends. */
export async function openBotThread(
  handleNewThread: NewThreadHandler,
  bot: Bot,
  project: ProjectTarget,
  prompt?: string,
): Promise<void> {
  const opened = await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
    group: botThreadGroup(bot),
    // A project without Git runs in its own folder either way.
    envMode: bot.workspace,
    ...(prompt === undefined ? {} : { prompt }),
  });
  if (!opened) return;
  const drafts = useComposerDraftStore.getState();
  // The composer's own pick wins over the draft's mode, so both are set, as its picker does.
  drafts.setRuntimeMode(opened.draftId, bot.runtimeMode);
  if (bot.runtimeMode !== null) {
    drafts.setDraftThreadContext(opened.draftId, { runtimeMode: bot.runtimeMode });
  }
  const providers =
    appAtomRegistry.get(environmentServerConfigsAtom).get(project.environmentId)?.providers ?? [];
  // Another machine may not have the bot's provider; the project's default stays there.
  if (bot.modelSelection !== null && canUseModel(providers, bot)) {
    drafts.setModelSelection(opened.draftId, bot.modelSelection, { replaceOptions: true });
  }
}

export function readBotMemoryRoot(environmentId: EnvironmentId): string | null {
  return (
    appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId)?.scratchWorkspaceRoot ??
    null
  );
}

/** What to add to the first message of a bot's thread; empty for any other thread. */
export function botBlockForSend(input: {
  readonly group: Parameters<typeof findBotForThreadGroup>[1];
  readonly environmentId: EnvironmentId;
  readonly project: { readonly id: ProjectId; readonly title: string };
}): string {
  const bot = findBotForThreadGroup(useBotsStore.getState().bots, input.group);
  if (!bot) return "";
  return botMessageBlock({
    bot,
    project: input.project,
    memoryRoot: readBotMemoryRoot(input.environmentId),
  });
}
