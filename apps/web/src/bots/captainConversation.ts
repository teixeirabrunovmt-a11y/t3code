import type { EnvironmentId, ProjectId, ScopedThreadRef, ServerProvider } from "@t3tools/contracts";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { derivePhysicalProjectKey } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useRouter } from "@tanstack/react-router";

import { useComposerDraftStore, type DraftId } from "../composerDraftStore";
import { createNewThreadHandler } from "../hooks/useHandleNewThread";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProjects, readThreadShell } from "../state/entities";
import { readUnloadedThreadCount } from "../state/olderSettledShelf";
import { environmentServerConfigsAtom } from "../state/server";
import { allEnvironmentShellsBootstrappedAtom } from "../state/shell";
import { buildThreadRouteParams } from "../threadRoutes";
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

function botProjects(bot: Pick<Bot, "projectKeys">): readonly EnvironmentProject[] {
  const projects = readProjects().filter((project) => project.archivedAt == null);
  return bot.projectKeys.flatMap(
    (key) => projects.find((project) => derivePhysicalProjectKey(project) === key) ?? [],
  );
}

type Conversation =
  | { readonly kind: "draft"; readonly draftId: DraftId }
  | { readonly kind: "thread"; readonly threadRef: ScopedThreadRef };

/** The captain's conversation, or `null` once it was archived, deleted or never started. */
function findConversation(home: ScopedThreadRef | null): Conversation | null {
  if (home === null) return null;
  const thread = { kind: "thread", threadRef: home } as const;
  const shell = readThreadShell(home);
  if (shell !== null) return shell.archivedAt === null ? thread : null;
  const draftId = useComposerDraftStore.getState().getDraftIdByRef(home);
  if (draftId !== null) return { kind: "draft", draftId };
  // Threads that are still loading, or left out as old and settled, look deleted from here.
  const members = readProjects().filter((project) => project.environmentId === home.environmentId);
  return !appAtomRegistry.get(allEnvironmentShellsBootstrappedAtom) ||
    readUnloadedThreadCount(members, []) > 0
    ? thread
    : null;
}

/**
 * Opens a captain's one conversation, or its draft when it has none. `fallback` is where to start
 * for a captain whose own projects are not on any connected machine. Resolves to `false` when there
 * is nowhere to start.
 */
export function useOpenCaptain() {
  const router = useRouter();
  const handleNewThread = createNewThreadHandler(router);
  return async (
    bot: Bot,
    options: {
      readonly fallback?: ProjectTarget;
      /** Changes what waits in the composer; nothing is sent. */
      readonly editPrompt?: (prompt: string) => string;
    } = {},
  ): Promise<boolean> => {
    const drafts = useComposerDraftStore.getState();
    const editPrompt = (target: ScopedThreadRef | DraftId) => {
      if (!options.editPrompt) return;
      drafts.setPrompt(target, options.editPrompt(drafts.getComposerDraft(target)?.prompt ?? ""));
    };
    const conversation = findConversation(bot.home);
    if (conversation?.kind === "thread") {
      editPrompt(conversation.threadRef);
      await router.navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(conversation.threadRef),
      });
      return true;
    }
    if (conversation?.kind === "draft") {
      editPrompt(conversation.draftId);
      await router.navigate({
        to: "/draft/$draftId",
        params: { draftId: conversation.draftId },
      });
      return true;
    }
    const project = botProjects(bot)[0] ?? options.fallback;
    if (!project) return false;
    const openedAt = new Date().toISOString();
    const opened = await handleNewThread(scopeProjectRef(project.environmentId, project.id), {
      group: botThreadGroup(bot),
      // A captain changes no files itself; its crew takes the worktrees.
      envMode: "local",
    });
    if (!opened) return false;
    useBotsStore.getState().setBotHome(bot.id, {
      environmentId: project.environmentId,
      threadId: opened.threadId,
      openedAt,
    });
    editPrompt(opened.draftId);
    // The composer's own pick wins over the draft's mode, so both are set, as its picker does.
    drafts.setRuntimeMode(opened.draftId, bot.runtimeMode);
    if (bot.runtimeMode !== null) {
      drafts.setDraftThreadContext(opened.draftId, { runtimeMode: bot.runtimeMode });
    }
    const providers =
      appAtomRegistry.get(environmentServerConfigsAtom).get(project.environmentId)?.providers ?? [];
    // Another machine may not have the captain's provider; the project's default stays there.
    if (bot.modelSelection !== null && canUseModel(providers, bot)) {
      drafts.setModelSelection(opened.draftId, bot.modelSelection, { replaceOptions: true });
    }
    return true;
  };
}

/** What to add to the first message of a captain's thread; empty for any other thread. */
export function botBlockForSend(input: {
  readonly group: Parameters<typeof findBotForThreadGroup>[1];
  readonly environmentId: EnvironmentId;
  readonly project: { readonly id: ProjectId; readonly title: string };
}): string {
  const { environmentId, project } = input;
  const bot = findBotForThreadGroup(useBotsStore.getState().bots, input.group);
  if (!bot) return "";
  const others = botProjects(bot).filter(
    (candidate) => candidate.environmentId === environmentId && candidate.id !== project.id,
  );
  return botMessageBlock({
    bot,
    projects: [project, ...others],
    memoryRoot:
      appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId)?.scratchWorkspaceRoot ??
      null,
  });
}
