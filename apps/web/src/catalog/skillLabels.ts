import type { AgentToolsSkill } from "@t3tools/contracts";

import { foldText } from "../lib/foldText";
import { findSkillFacts, type SkillCatalogFacts, type SkillFacts } from "./skillFacts";
import type { SkillToUpdate } from "./skillSource";
import { callerToWrite, type SkillCaller, type useSkillTagsStore } from "./skillTagsStore";

/** A skill with what the machine's files and the user say about it. */
export interface LabeledSkill {
  readonly name: string;
  readonly skill: AgentToolsSkill;
  readonly facts: SkillFacts | undefined;
  readonly author: string | undefined;
  readonly tags: readonly string[];
  readonly callerToWrite: SkillCaller | null;
}

export function labelSkill(
  skill: AgentToolsSkill,
  facts: SkillCatalogFacts | null,
  saved: Pick<ReturnType<typeof useSkillTagsStore.getState>, "tags" | "authors" | "callers">,
): LabeledSkill {
  const key = skill.name.toLowerCase();
  const own = facts === null ? undefined : findSkillFacts(facts, skill.name);
  return {
    name: skill.name,
    skill,
    facts: own,
    author: saved.authors.get(key) ?? own?.author,
    tags: saved.tags.get(key) ?? [],
    callerToWrite: callerToWrite(saved.callers, skill.name, own),
  };
}

export function skillMatches(
  { name, skill, author, facts, tags }: LabeledSkill,
  foldedQuery: string,
): boolean {
  const text = [name, skill.description, author, facts?.source, ...tags.map((tag) => `#${tag}`)];
  return foldText(text.filter(Boolean).join(" ")).includes(foldedQuery);
}

/** A label is `author:<name>` or `tag:<name>`, in lowercase. */
export function hasLabel({ author, tags }: LabeledSkill, label: string): boolean {
  return (
    (author !== undefined && label === `author:${author.toLowerCase()}`) ||
    tags.some((tag) => label === `tag:${tag.toLowerCase()}`)
  );
}

/** Every author, then every tag, each once and by name. */
export function skillLabels(
  skills: readonly LabeledSkill[],
): ReadonlyArray<{ readonly value: string; readonly label: string }> {
  const collect = (kind: string, prefix: string, names: readonly string[]) =>
    [...new Map(names.map((name) => [`${kind}:${name.toLowerCase()}`, `${prefix}${name}`]))]
      .map(([value, label]) => ({ value, label }))
      .toSorted((a, b) => a.label.localeCompare(b.label));
  return [
    ...collect(
      "author",
      "",
      skills.flatMap(({ author }) => author ?? []),
    ),
    ...collect(
      "tag",
      "#",
      skills.flatMap(({ tags }) => tags),
    ),
  ];
}

/** One section per author, and the skills without one last. */
export function authorSections(
  skills: readonly LabeledSkill[],
): ReadonlyArray<{ readonly author: string | null; readonly skills: readonly LabeledSkill[] }> {
  const sections = new Map<string, { author: string | null; skills: LabeledSkill[] }>();
  for (const skill of skills) {
    const key = skill.author?.toLowerCase() ?? "";
    const section = sections.get(key) ?? { author: skill.author ?? null, skills: [] };
    section.skills.push(skill);
    sections.set(key, section);
  }
  return [...sections.values()].toSorted((a, b) => {
    if (a.author === null || b.author === null) return a.author === null ? 1 : -1;
    return a.author.localeCompare(b.author);
  });
}

/** Agents can list one folder under two names, so each folder counts once. */
export function skillsToUpdate(skills: readonly LabeledSkill[]): readonly SkillToUpdate[] {
  const folders = new Map<string, SkillToUpdate>();
  for (const { facts } of skills) {
    if (facts?.update === undefined || facts.source === undefined) continue;
    folders.set(facts.folder, {
      folder: facts.folder,
      source: facts.source,
      edited: facts.update.edited,
    });
  }
  return [...folders.values()];
}

export function callersToWrite(skills: readonly LabeledSkill[]) {
  const wanting = (caller: SkillCaller) => [
    ...new Set(
      skills.flatMap((skill) =>
        skill.callerToWrite === caller && skill.facts ? [skill.facts.folder] : [],
      ),
    ),
  ];
  return { agents: wanting("agents"), onlyUser: wanting("me") };
}
