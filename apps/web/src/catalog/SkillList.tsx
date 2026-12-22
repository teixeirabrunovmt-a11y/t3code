import {
  AuthSettingsWriteScope,
  type AgentToolsSkill,
  type EnvironmentId,
} from "@t3tools/contracts";
import { isSkillDisabled } from "@t3tools/shared/agentTools";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useAtomValue } from "@effect/atom-react";
import { part, plural, T, useGT } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { Spinner } from "../components/ui/spinner";
import { foldText } from "../lib/foldText";
import { cn } from "../lib/utils";
import { useEnvironmentQuery } from "../state/query";
import { serverEnvironment } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import { useAtomCommand } from "../state/use-atom-command";
import { CatalogNotice, CatalogRow } from "./CatalogRow";
import { rescanSkills, skillsQuery, switchSkill, type CatalogProject } from "./catalogWrites";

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

/** The skills agents find on this machine, or in one project, each with its switch. */
export function SkillList({
  environmentId,
  project,
  query,
}: {
  environmentId: EnvironmentId;
  /** Without one, the switches count for every project. */
  project: CatalogProject | null;
  query: string;
}) {
  const gt = useGT();
  const projectId = project?.id ?? null;
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings);
  const [scanning, setScanning] = useState(false);
  const tools = useEnvironmentQuery(skillsQuery(environmentId, projectId));
  const rescan = async () => {
    setScanning(true);
    await rescanSkills(environmentId, project);
    setScanning(false);
  };

  if (tools.data === null || settings === null) {
    return (
      <CatalogNotice>
        {tools.error ?? (
          <span className="inline-flex items-center gap-2">
            <Spinner size="sm" tone="muted" />
            <T>Looking for skills</T>
          </span>
        )}
      </CatalogNotice>
    );
  }
  const off = resolveProjectSettings(settings, projectId).settings.disabledSkills;
  const wanted = foldText(query.trim());
  const skills = tools.data.skills.filter((skill) =>
    foldText(`${skill.name} ${skill.description ?? ""}`).includes(wanted),
  );
  const offCount = tools.data.skills.filter((skill) => isSkillDisabled(off, skill.name)).length;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex h-7 items-center justify-between gap-2 px-3 text-xs text-muted-foreground tabular-nums">
        <span>
          {gt`${plural(
            { count: tools.data.skills.length },
            {
              one: part`${{ count: tools.data.skills.length }} skill, ${{ off: offCount }} off`,
              other: part`${{ count: tools.data.skills.length }} skills, ${{ off: offCount }} off`,
            },
          )}`}
        </span>
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Look for new skills`}
              aria-busy={scanning}
              disabled={scanning}
              onClick={() => void rescan()}
            />
          }
          label={gt`Look for new skills`}
        >
          {scanning ? <Spinner size="sm" tone="muted" /> : <RefreshCwIcon aria-hidden />}
        </SharedTooltipTrigger>
      </div>
      {skills.length === 0 ? (
        <CatalogNotice>
          {wanted === "" ? <T>Your agents have no skills yet.</T> : <T>No skill matches</T>}
        </CatalogNotice>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {skills.map((skill) => (
            <CatalogRow
              key={skill.name}
              name={skill.name}
              agents={<SkillAgents skill={skill} environmentId={environmentId} />}
              switchLabel={gt`Skill ${{ name: skill.name }}`}
              on={!isSkillDisabled(off, skill.name)}
              canSwitch={canWrite}
              onSwitch={(on) =>
                void switchSkill(
                  { environmentId, projectId, name: skill.name, on },
                  settings,
                  (patch) => updateSettings({ environmentId, input: { patch } }),
                )
              }
            >
              {skill.description ? <SkillDescription text={skill.description} /> : null}
            </CatalogRow>
          ))}
        </ul>
      )}
    </section>
  );
}
