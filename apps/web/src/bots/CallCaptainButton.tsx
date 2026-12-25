import { derivePhysicalProjectKey } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT, useMessages, msg } from "gt-react";
import { FlagIcon, ListChecksIcon, PenLineIcon, SplitIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "../components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../components/ui/menu";
import { useQuietThreadShell } from "../state/entities";
import { BotBadge } from "./BotBadge";
import { findBotForThreadGroup, newCaptainDraft, nextColor, useBotsStore } from "./botsStore";
import { withCaptainCall, type CaptainCall } from "./captainCall";
import { useOpenCaptain } from "./captainConversation";

const CALLS: readonly { readonly id: CaptainCall; readonly label: string; Icon: LucideIcon }[] = [
  { id: "finish", label: msg("Take this to the end"), Icon: FlagIcon },
  { id: "check", label: msg("Check the result"), Icon: ListChecksIcon },
  { id: "split", label: msg("Split it into parts"), Icon: SplitIcon },
  { id: "other", label: msg("Something else"), Icon: PenLineIcon },
];

/**
 * Hands the open thread to the project's captain, and makes one the first time. The request waits
 * in the captain's message box for the user to read and send.
 */
export function CallCaptainButton({
  thread,
  title,
  project,
  projectName,
}: {
  thread: ScopedThreadRef;
  title: string;
  project: EnvironmentProject;
  projectName: string;
}) {
  const gt = useGT();
  const m = useMessages();
  const group = useQuietThreadShell(thread)?.group;
  const bots = useBotsStore((state) => state.bots);
  const createBot = useBotsStore((state) => state.createBot);
  const openCaptain = useOpenCaptain();
  const [chosenId, setChosenId] = useState<string | null>(null);
  // A captain's own conversation and its crew already show the way to it.
  if (findBotForThreadGroup(bots, group)) return null;
  const projectKey = derivePhysicalProjectKey(project);
  const captains = bots.filter((bot) => bot.projectKeys.includes(projectKey));
  const captain = captains.find((bot) => bot.id === chosenId) ?? captains[0];
  const call = (kind: CaptainCall) => {
    const bot =
      captain ??
      createBot(newCaptainDraft(bots, gt`${{ project: projectName }} captain`, [projectKey]));
    void openCaptain(bot, {
      fallback: project,
      editPrompt: (prompt) => withCaptainCall(prompt, kind, thread, title),
    });
  };
  return (
    <Menu>
      <MenuTrigger render={<Button size="xs" variant="ghost-muted" className="shrink-0" />}>
        {/* Before the first call, the face the new captain will have. */}
        <BotBadge bot={captain ?? { color: nextColor(bots.map((bot) => bot.color)) }} />
        <span className="max-lg:sr-only">
          <T>Call captain</T>
        </span>
      </MenuTrigger>
      <MenuPopup align="end" className="min-w-56 max-w-80">
        {captains.length > 1 ? (
          <>
            <MenuRadioGroup value={captain?.id} onValueChange={setChosenId}>
              {captains.map((bot) => (
                <MenuRadioItem key={bot.id} value={bot.id} closeOnClick={false}>
                  <span className="flex min-w-0 items-center gap-2">
                    <BotBadge bot={bot} />
                    <span className="truncate">{bot.name}</span>
                  </span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
            <MenuSeparator />
          </>
        ) : null}
        <MenuGroup>
          <MenuGroupLabel>
            <T>Hand over this thread</T>
          </MenuGroupLabel>
          {CALLS.map(({ id, label, Icon }) => (
            <MenuItem key={id} onClick={() => call(id)}>
              <Icon aria-hidden />
              <MenuItemLabel>{m(label)}</MenuItemLabel>
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
