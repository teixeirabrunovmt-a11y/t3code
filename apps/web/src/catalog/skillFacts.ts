/** Written to the machine's Scratch folder by `mata/skills/skill-updates.mjs`. */
export const SKILL_FACTS_FILE = "skill-updates.json";
/** Groups an agent proposed, for the user to take with one click. */
export const SUGGESTED_GROUPS_FILE = "skill-groups.json";

export interface SkillFacts {
  /** The skill's folder, which is how a request to an agent names it. */
  readonly folder: string;
  readonly author?: string;
  /** The author's GitHub repository, as `owner/repo`. */
  readonly source?: string;
  /** Agents may not call it on their own. Missing where that can't be changed. */
  readonly onlyUser?: boolean;
  /** The author has another version than the one installed. */
  readonly update?: { readonly edited: boolean; readonly updatedAt?: string };
}

export interface SkillCatalogFacts {
  readonly checkedAt: string;
  /** The script to run again after a change. */
  readonly checker: string | null;
  /** By lowercase skill name. */
  readonly skills: ReadonlyMap<string, SkillFacts>;
}

export interface SuggestedGroups {
  readonly id: string;
  readonly groups: ReadonlyArray<{ readonly name: string; readonly skills: readonly string[] }>;
}

function parseRecord(contents: string): Record<string, unknown> | null {
  try {
    const file: unknown = JSON.parse(contents);
    return typeof file === "object" && file !== null ? (file as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function parseFacts(value: unknown): SkillFacts | null {
  if (typeof value !== "object" || value === null) return null;
  const { folder, author, source, manual, state, updatedAt } = value as Record<string, unknown>;
  if (typeof folder !== "string") return null;
  return {
    folder,
    ...(typeof author === "string" ? { author } : {}),
    ...(typeof source === "string" ? { source } : {}),
    ...(typeof manual === "boolean" ? { onlyUser: manual } : {}),
    ...(typeof source === "string" && (state === "behind" || state === "edited")
      ? {
          update: {
            edited: state === "edited",
            ...(typeof updatedAt === "string" ? { updatedAt } : {}),
          },
        }
      : {}),
  };
}

export function parseSkillFacts(contents: string): SkillCatalogFacts | null {
  const file = parseRecord(contents);
  if (file === null || file.version !== 1 || typeof file.checkedAt !== "string") return null;
  if (typeof file.skills !== "object" || file.skills === null) return null;
  return {
    checkedAt: file.checkedAt,
    checker: typeof file.checker === "string" ? file.checker : null,
    skills: new Map(
      Object.entries(file.skills).flatMap(([name, value]) => {
        const facts = parseFacts(value);
        return facts === null ? [] : [[name.toLowerCase(), facts] as const];
      }),
    ),
  };
}

export function findSkillFacts(facts: SkillCatalogFacts, name: string): SkillFacts | undefined {
  return facts.skills.get(name.toLowerCase());
}

export function parseSuggestedGroups(contents: string): SuggestedGroups | null {
  const file = parseRecord(contents);
  if (file === null || file.version !== 1 || typeof file.id !== "string") return null;
  if (!Array.isArray(file.groups)) return null;
  const groups = file.groups.flatMap((value: unknown) => {
    if (typeof value !== "object" || value === null) return [];
    const { name, skills } = value as Record<string, unknown>;
    if (typeof name !== "string" || !Array.isArray(skills)) return [];
    const names = skills.filter((skill): skill is string => typeof skill === "string");
    return [{ name, skills: names.map((skill) => skill.toLowerCase()) }];
  });
  return { id: file.id, groups };
}
