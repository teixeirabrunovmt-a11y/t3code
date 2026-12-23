import type { EnvironmentId } from "@t3tools/contracts";

import { useScratchFile } from "./useScratchFile";

/** Written to the machine's Scratch folder by `mata/skills/skill-usage.mjs`. */
const SKILL_USAGE_FILE = "skill-usage.json";

export interface SkillUse {
  readonly byUser: number;
  readonly byAgent: number;
  readonly lastUsedAt: string;
}

export interface SkillUsage {
  readonly scannedAt: string;
  /** By lowercase skill name. */
  readonly skills: ReadonlyMap<string, SkillUse>;
}

function isSkillUse(value: unknown): value is SkillUse {
  if (typeof value !== "object" || value === null) return false;
  const { byUser, byAgent, lastUsedAt } = value as Record<string, unknown>;
  return (
    typeof byUser === "number" && typeof byAgent === "number" && typeof lastUsedAt === "string"
  );
}

export function parseSkillUsage(contents: string): SkillUsage | null {
  let file: unknown;
  try {
    file = JSON.parse(contents);
  } catch {
    return null;
  }
  if (typeof file !== "object" || file === null) return null;
  const { version, scannedAt, skills } = file as Record<string, unknown>;
  if (version !== 1 || typeof scannedAt !== "string") return null;
  if (typeof skills !== "object" || skills === null) return null;
  return {
    scannedAt,
    skills: new Map(
      Object.entries(skills).flatMap(([name, use]) =>
        isSkillUse(use) ? [[name.toLowerCase(), use] as const] : [],
      ),
    ),
  };
}

export function findSkillUse(usage: SkillUsage, name: string): SkillUse | null {
  return usage.skills.get(name.toLowerCase()) ?? null;
}

export function skillUses(use: SkillUse): number {
  return use.byUser + use.byAgent;
}

/** `null` usage on a machine where nothing has counted yet. */
export function useSkillUsage(environmentId: EnvironmentId): {
  readonly usage: SkillUsage | null;
  readonly refresh: () => void;
} {
  const { contents, refresh } = useScratchFile(environmentId, SKILL_USAGE_FILE);
  return { usage: contents === null ? null : parseSkillUsage(contents), refresh };
}
