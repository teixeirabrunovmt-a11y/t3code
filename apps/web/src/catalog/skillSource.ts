/* oxlint-disable t3code/no-untranslated-copy -- the agent reads these, not the user interface */
export interface SkillDraft {
  readonly name: string;
  readonly description: string;
  readonly instructions: string;
}

/** What agents accept as a skill's name, which is also its folder's. */
export function isSkillName(name: string): boolean {
  return name.length <= 64 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
}

/** The skill's SKILL.md. A JSON string is also a YAML one, so any description stays one value. */
export function skillFile(draft: SkillDraft): string {
  return `---
name: ${draft.name}
description: ${JSON.stringify(draft.description.trim())}
---

${draft.instructions.trim()}
`;
}

/** Where agents look in a project: Claude in the last one, the others in the first. */
export const PROJECT_SKILL_FOLDERS = [".agents/skills", ".claude/skills"] as const;

const placeSteps = (inProject: boolean) => {
  const [shared, claude] = PROJECT_SKILL_FOLDERS;
  const root = inProject ? "" : "~/";
  return `Put its folder in ${root}${shared} and link it from ${root}${claude}, or copy it there if a link is not possible. If a skill with that name already exists, ask me before you replace it.`;
};

/** Asks an agent to install a published skill, which can have scripts and more files. */
export function installSkillPrompt(source: string, inProject: boolean): string {
  return `Install this skill for ${inProject ? "the agents in this project" : "all my agents"}: ${source.trim()}

First read its SKILL.md and its scripts, and tell me in a few lines what it does. Stop and ask me if anything in it looks unsafe.

${placeSteps(inProject)}`;
}

/** Asks an agent to save a written skill in the home folder, where this app can't write. */
export function saveSkillPrompt(draft: SkillDraft): string {
  const file = skillFile(draft);
  const longest = Math.max(2, ...[...file.matchAll(/`+/g)].map(([run]) => run.length));
  const fence = "`".repeat(longest + 1);
  return `Save this skill for all my agents, as ${draft.name}/SKILL.md with exactly this text:

${fence}markdown
${file}${fence}

${placeSteps(false)}`;
}
