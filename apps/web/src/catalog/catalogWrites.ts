import {
  executeAtomQuery,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentRpcInput } from "@t3tools/client-runtime/rpc";
import type { EnvironmentId, ProjectId, ServerSettings, WS_METHODS } from "@t3tools/contracts";
import { isSkillDisabled } from "@t3tools/shared/agentTools";

import { appAtomRegistry } from "../rpc/atomRegistry";
import { projectEnvironment } from "../state/projects";
import { serverEnvironment } from "../state/server";
import { PROJECT_SKILL_FOLDERS, skillFile, type SkillDraft } from "./skillSource";

export interface CatalogProject {
  readonly environmentId: EnvironmentId;
  readonly id: ProjectId;
  readonly workspaceRoot: string;
}

type SkillSettings = Pick<ServerSettings, "disabledSkills" | "projectSettingsOverrides">;
type SkillPatch = Partial<SkillSettings>;

/** Turns one skill on or off, for every project or only for one. */
export function skillSwitchPatch(
  settings: SkillSettings,
  projectId: ProjectId | null,
  name: string,
  on: boolean,
): SkillPatch {
  const same = (other: string) => other.toLowerCase() === name.toLowerCase();
  if (projectId === null) {
    const others = settings.disabledSkills.filter((other) => !same(other));
    return { disabledSkills: on ? others : [...others, name] };
  }
  const entry = settings.projectSettingsOverrides[projectId];
  const switches = Object.entries(entry?.disabledSkills ?? {}).filter(([other]) => !same(other));
  // A project that agrees with the environment follows it.
  if (isSkillDisabled(settings.disabledSkills, name) === on) switches.push([name, !on]);
  const { disabledSkills: _replaced, ...rest } = entry ?? {};
  return {
    projectSettingsOverrides: {
      [projectId]:
        switches.length === 0 ? rest : { ...rest, disabledSkills: Object.fromEntries(switches) },
    },
  };
}

const writing = new Map<EnvironmentId, SkillSettings>();

/**
 * The lists are replaced whole and the settings stream lags a write, so each switch builds on
 * this window's previous one until that settles.
 */
export async function switchSkill(
  target: { environmentId: EnvironmentId; projectId: ProjectId | null; name: string; on: boolean },
  current: SkillSettings,
  write: (patch: SkillPatch) => Promise<unknown>,
): Promise<void> {
  const base = writing.get(target.environmentId) ?? current;
  const patch = skillSwitchPatch(base, target.projectId, target.name, target.on);
  const next = {
    disabledSkills: patch.disabledSkills ?? base.disabledSkills,
    projectSettingsOverrides: {
      ...base.projectSettingsOverrides,
      ...patch.projectSettingsOverrides,
    },
  };
  writing.set(target.environmentId, next);
  try {
    await write(patch);
  } finally {
    if (writing.get(target.environmentId) === next) writing.delete(target.environmentId);
  }
}

/** Writes a new skill in the project. Returns false, and writes nothing, when the name is taken. */
export async function writeProjectSkill(
  project: CatalogProject,
  draft: SkillDraft,
): Promise<boolean> {
  const { environmentId, workspaceRoot: cwd } = project;
  const paths = PROJECT_SKILL_FOLDERS.map((folder) => `${folder}/${draft.name}/SKILL.md`);
  for (const relativePath of paths) {
    const found = await executeAtomQuery(
      appAtomRegistry,
      projectEnvironment.readFile({
        environmentId,
        input: { cwd, relativePath, allowMissing: true },
      }),
      { label: "Look for the skill", reportFailure: false, refresh: true },
    );
    if (found._tag === "Failure") throw squashAtomCommandFailure(found);
    if (found.value.exists !== false) return false;
  }
  for (const relativePath of paths) {
    const written = await runAtomCommand(
      appAtomRegistry,
      projectEnvironment.writeFile,
      { environmentId, input: { cwd, relativePath, contents: skillFile(draft) } },
      { label: "Save skill", reportFailure: false },
    );
    if (written._tag === "Failure") throw squashAtomCommandFailure(written);
  }
  return true;
}

export const skillsQuery = (environmentId: EnvironmentId, projectId: ProjectId | null) =>
  serverEnvironment.toolsList({ environmentId, input: projectId === null ? {} : { projectId } });

/** Has the agents look for skills again: the machine's, or those of one project. */
export async function rescanSkills(
  environmentId: EnvironmentId,
  project: CatalogProject | null,
): Promise<void> {
  const refresh = (input: EnvironmentRpcInput<typeof WS_METHODS.serverRefreshProviders>) =>
    runAtomCommand(
      appAtomRegistry,
      serverEnvironment.refreshProviders,
      { environmentId, input },
      { label: "Look for skills", reportFailure: false },
    );
  if (project === null) {
    await refresh({ omitProviders: true });
  } else {
    const providers = appAtomRegistry.get(serverEnvironment.providersValueAtom(environmentId));
    await Promise.all(
      (providers ?? [])
        .filter((provider) => provider.enabled)
        .map(({ instanceId }) => refresh({ instanceId, cwd: project.workspaceRoot, fresh: true })),
    );
  }
  appAtomRegistry.refresh(skillsQuery(environmentId, project?.id ?? null));
}
