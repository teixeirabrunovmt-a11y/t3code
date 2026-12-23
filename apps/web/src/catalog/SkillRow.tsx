import type { AgentToolsSkill, EnvironmentId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { part, plural, T, useGT, useMessages } from "gt-react";
import { useState, type ReactNode } from "react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Badge } from "../components/ui/badge";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { cn } from "../lib/utils";
import { serverEnvironment } from "../state/server";
import { formatRelativeTimeLabel } from "../timestampFormat";
import { CatalogRow } from "./CatalogRow";
import type { LabeledSkill } from "./skillLabels";
import { findSkillUse, skillUses, type SkillUsage, type SkillUse } from "./skillUsage";

function SkillAgents({
  skill,
  environmentId,
}: {
  skill: AgentToolsSkill;
  environmentId: EnvironmentId;
}) {
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? [];
  const agents = providers.filter((provider) => skill.providers.includes(provider.instanceId));
  if (agents.length === 0) return null;
  const names = agents.map((agent) => agent.displayName ?? agent.instanceId).join(", ");
  return (
    <SharedTooltipTrigger
      render={
        <span
          role="img"
          aria-label={names}
          className="flex shrink-0 items-center gap-1 @max-[26rem]:hidden"
        />
      }
      label={names}
    >
      {agents.map((agent) => (
        <ProviderInstanceIcon
          key={agent.instanceId}
          driverKind={agent.driver}
          displayName={agent.displayName ?? agent.instanceId}
          badgeContent="none"
          iconClassName="size-3.5"
        />
      ))}
    </SharedTooltipTrigger>
  );
}

function SkillDescription({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
      className={cn(
        "w-full cursor-pointer rounded-sm text-left text-xs/5 text-muted-foreground outline-none wrap-anywhere focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        !open && "line-clamp-2",
      )}
    >
      {text}
    </button>
  );
}

function SkillUseLabel({ use }: { use: SkillUse }) {
  const gt = useGT();
  const m = useMessages();
  const uses = skillUses(use);
  return (
    <SharedTooltipTrigger
      render={<span className="shrink-0 text-xs text-muted-foreground tabular-nums" />}
      label={gt`${{ user: use.byUser }} by you, ${{ agent: use.byAgent }} by agents. Last ${{ when: formatRelativeTimeLabel(use.lastUsedAt, undefined, m) }}`}
    >
      {gt`${plural(
        { count: uses },
        { one: part`${{ count: uses }} use`, other: part`${{ count: uses }} uses` },
      )}`}
    </SharedTooltipTrigger>
  );
}

function SkillUseOf({ usage, name }: { usage: SkillUsage | null; name: string }) {
  const use = usage === null ? null : findSkillUse(usage, name);
  return use === null ? null : <SkillUseLabel use={use} />;
}

/** What is known about a skill. An author or a tag filters the list. */
function SkillLabels({
  skill: { author, facts, tags, callerToWrite },
  onPickLabel,
}: {
  skill: LabeledSkill;
  onPickLabel: (label: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const update = facts?.update;
  if (author === undefined && tags.length === 0 && !facts?.onlyUser && callerToWrite === null) {
    return null;
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {author === undefined ? null : (
        <Badge
          variant="secondary"
          render={
            <button
              type="button"
              aria-label={gt`Show the skills by ${{ author }}`}
              onClick={() => onPickLabel(`author:${author.toLowerCase()}`)}
            />
          }
        >
          {author}
        </Badge>
      )}
      {tags.map((tag) => (
        <Badge
          key={tag}
          variant="outline"
          render={
            <button
              type="button"
              aria-label={gt`Show the skills tagged ${{ tag }}`}
              onClick={() => onPickLabel(`tag:${tag.toLowerCase()}`)}
            />
          }
        >
          #{tag}
        </Badge>
      ))}
      {callerToWrite !== null ? (
        <span>
          {callerToWrite === "agents" ? (
            <T>Agents will be able to call it</T>
          ) : (
            <T>Will run only when you call it</T>
          )}
        </span>
      ) : facts?.onlyUser ? (
        <span>
          <T>Only you call it</T>
        </span>
      ) : null}
      {update === undefined ? null : (
        <span className="text-foreground">
          {update.updatedAt === undefined
            ? gt`New version`
            : gt`New version, ${{ when: formatRelativeTimeLabel(update.updatedAt, undefined, m) }}`}
        </span>
      )}
    </div>
  );
}

export function SkillRow({
  skill,
  environmentId,
  usage,
  groupName,
  actions,
  on,
  canSwitch,
  onSwitch,
  onPickLabel,
}: {
  skill: LabeledSkill;
  environmentId: EnvironmentId;
  usage: SkillUsage | null;
  /** Where the list doesn't already say it. */
  groupName: string | undefined;
  actions: ReactNode;
  on: boolean;
  canSwitch: boolean;
  onSwitch: (on: boolean) => void;
  onPickLabel: (label: string) => void;
}) {
  const gt = useGT();
  return (
    <CatalogRow
      name={skill.name}
      detail={
        <>
          <SkillUseOf usage={usage} name={skill.name} />
          {groupName === undefined ? null : (
            <span className="max-w-32 truncate text-xs text-muted-foreground">{groupName}</span>
          )}
        </>
      }
      agents={<SkillAgents skill={skill.skill} environmentId={environmentId} />}
      actions={actions}
      switchLabel={gt`Skill ${{ name: skill.name }}`}
      on={on}
      canSwitch={canSwitch}
      onSwitch={onSwitch}
    >
      {skill.skill.description ? <SkillDescription text={skill.skill.description} /> : null}
      <SkillLabels skill={skill} onPickLabel={onPickLabel} />
    </CatalogRow>
  );
}
