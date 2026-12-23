import { ProjectId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { skillSwitchPatch } from "./catalogWrites";
import { parseSkillFacts, parseSuggestedGroups } from "./skillFacts";
import {
  arrangeSkills,
  mergeSuggestedGroups,
  parseSkillGroups,
  placeSkill,
  skillSections,
} from "./skillGroupsStore";
import {
  authorSections,
  callersToWrite,
  hasLabel,
  labelSkill,
  skillLabels,
  skillMatches,
  skillsToUpdate,
} from "./skillLabels";
import { parseSkillTags, readTags } from "./skillTagsStore";
import { findSkillUse, parseSkillUsage } from "./skillUsage";
import {
  isSkillName,
  saveSkillPrompt,
  skillCallersPrompt,
  skillFile,
  updateSkillsPrompt,
} from "./skillSource";

const PROJECT = ProjectId.make("project");

it("switches a skill everywhere, ignoring case", () => {
  const settings = { disabledSkills: ["Impeccable", "pr"], projectSettingsOverrides: {} };
  expect(skillSwitchPatch(settings, null, "impeccable", true)).toEqual({ disabledSkills: ["pr"] });
  expect(skillSwitchPatch(settings, null, "council", false)).toEqual({
    disabledSkills: ["Impeccable", "pr", "council"],
  });
});

it("switches a skill in one project and keeps the project's other settings", () => {
  const settings = {
    disabledSkills: ["pr"],
    projectSettingsOverrides: { [PROJECT]: { enableAgentBrowserAccess: true } },
  };
  const on = skillSwitchPatch(settings, PROJECT, "pr", true);
  expect(on).toEqual({
    projectSettingsOverrides: {
      [PROJECT]: { enableAgentBrowserAccess: true, disabledSkills: { pr: false } },
    },
  });
  // Back to what every project has, it follows them again.
  expect(skillSwitchPatch({ ...settings, ...on }, PROJECT, "pr", false)).toEqual({
    projectSettingsOverrides: { [PROJECT]: { enableAgentBrowserAccess: true } },
  });
});

it("writes a SKILL.md that any description fits in", () => {
  const draft = {
    name: "notes",
    description: 'Use for: "notes"',
    instructions: "Do\n```sh\nx\n```",
  };
  expect(skillFile(draft)).toBe(
    '---\nname: notes\ndescription: "Use for: \\"notes\\""\n---\n\nDo\n```sh\nx\n```\n',
  );
  expect(saveSkillPrompt(draft)).toContain("\n````markdown\n---\nname: notes\n");
  expect(["a-b", "a1"].every(isSkillName)).toBe(true);
  expect(["A", "a--b", "../x", "", "a b"].some(isSkillName)).toBe(false);
});

it("reads the counts file and refuses one it does not know", () => {
  const use = { byUser: 2, byAgent: 1, lastUsedAt: "2026-12-18T00:00:00.000Z" };
  const file = (skills: unknown, version = 1) =>
    JSON.stringify({ version, scannedAt: "2026-12-23T00:00:00.000Z", skills });
  const usage = parseSkillUsage(file({ PR: use, broken: { byUser: "2" } }))!;
  expect(findSkillUse(usage, "pr")).toEqual(use);
  expect(findSkillUse(usage, "broken")).toBeNull();
  expect(parseSkillUsage(file({}, 2))).toBeNull();
  expect(parseSkillUsage("")).toBeNull();
  expect(parseSkillUsage("{")).toBeNull();
});

const named = (...names: string[]) => names.map((name) => ({ name }));
const namesOf = (skills: readonly { name: string }[]) => skills.map(({ name }) => name);

it("sorts and filters skills by use, name and switch", () => {
  const usage = parseSkillUsage(
    JSON.stringify({
      version: 1,
      scannedAt: "2026-12-23T00:00:00.000Z",
      skills: {
        b: { byUser: 1, byAgent: 0, lastUsedAt: "2026-12-20T00:00:00.000Z" },
        c: { byUser: 0, byAgent: 4, lastUsedAt: "2026-12-18T00:00:00.000Z" },
      },
    }),
  );
  const list = (options: Partial<Parameters<typeof arrangeSkills>[1]>) =>
    namesOf(
      arrangeSkills(named("d", "c", "b", "a"), {
        usage,
        facts: null,
        sort: "name",
        filter: "all",
        isOn: (skill) => skill.name !== "a",
        ...options,
      }),
    );
  expect(list({})).toEqual(["a", "b", "c", "d"]);
  expect(list({ sort: "most" })).toEqual(["c", "b", "a", "d"]);
  expect(list({ sort: "recent" })).toEqual(["b", "c", "a", "d"]);
  expect(list({ filter: "unused" })).toEqual(["a", "d"]);
  expect(list({ filter: "used" })).toEqual(["b", "c"]);
  expect(list({ filter: "off" })).toEqual(["a"]);
  expect(list({ filter: "on" })).toEqual(["b", "c", "d"]);
  // Without counts nothing disappears.
  expect(list({ usage: null, sort: "most", filter: "unused" })).toEqual(["a", "b", "c", "d"]);
});

it("keeps a skill in one group, whatever its case, and the rest in none", () => {
  const { groups } = parseSkillGroups(
    JSON.stringify({
      groups: [
        { id: "design", name: "Design", skills: ["impeccable", "animate"] },
        { id: "code", name: "Code", skills: ["animate", "pr"] },
        { name: "broken" },
      ],
    }),
  );
  expect(groups.map((group) => group.skills)).toEqual([["impeccable", "animate"], ["pr"]]);
  const moved = placeSkill(groups, "Impeccable", "code");
  const sections = skillSections(named("Impeccable", "animate", "pr", "council"), moved);
  expect(sections.map((section) => [section.group?.name ?? null, namesOf(section.skills)])).toEqual(
    [
      ["Design", ["animate"]],
      ["Code", ["Impeccable", "pr"]],
      [null, ["council"]],
    ],
  );
  expect(placeSkill(groups, "pr", null).map((group) => group.skills)).toEqual([
    ["impeccable", "animate"],
    [],
  ]);
});

const FACTS = parseSkillFacts(
  JSON.stringify({
    version: 1,
    checkedAt: "2026-12-23T00:00:00.000Z",
    checker: "C:/skill-updates.mjs",
    skills: {
      animate: {
        folder: "animate",
        manual: false,
        author: "emil",
        source: "emil/s",
        state: "behind",
      },
      "st::x": { folder: "st-x", manual: true, author: "google", source: "g/st", state: "edited" },
      "st-x": { folder: "st-x", manual: true, author: "google", source: "g/st", state: "edited" },
      gone: { folder: "gone", manual: true, author: "emil", source: "emil/s", state: "gone" },
      docs: { folder: "docs", author: "openai" },
      broken: { author: "nobody" },
    },
  }),
)!;
const SAVED = parseSkillTags(
  JSON.stringify({
    tags: { animate: ["Motion"], gone: [3] },
    authors: { mine: "Ana" },
    callers: { animate: "me", "st-x": "agents", "st::x": "agents", gone: "me", docs: "me", x: 1 },
  }),
);
const labeled = (...names: string[]) =>
  names.map((name) =>
    labelSkill(
      { name, description: `About ${name}`, providers: [], settingsEnabled: true, enabled: true },
      FACTS,
      SAVED,
    ),
  );

it("finds skills by author, repository and tag", () => {
  const skills = labeled("animate", "st-x", "docs", "mine", "broken", "Gone");
  const search = (query: string) =>
    namesOf(skills.filter((candidate) => skillMatches(candidate, query)));
  expect(search("emil")).toEqual(["animate", "Gone"]);
  expect(search("g/st")).toEqual(["st-x"]);
  expect(search("#motion")).toEqual(["animate"]);
  expect(search("ana")).toEqual(["mine"]);
  expect(skillLabels(skills).map(({ label }) => label)).toEqual([
    "Ana",
    "emil",
    "google",
    "openai",
    "#Motion",
  ]);
  expect(namesOf(skills.filter((candidate) => hasLabel(candidate, "tag:motion")))).toEqual([
    "animate",
  ]);
  // A skill without an author is not by an author of that name.
  expect(hasLabel(labeled("broken")[0]!, "author:undefined")).toBe(false);
  expect(
    authorSections(skills).map((section) => [section.author, namesOf(section.skills)]),
  ).toEqual([
    ["Ana", ["mine"]],
    ["emil", ["animate", "Gone"]],
    ["google", ["st-x"]],
    ["openai", ["docs"]],
    [null, ["broken"]],
  ]);
  expect(readTags(" #a, b,,A , c d")).toEqual(["a", "b", "c d"]);
});

it("asks for each folder once, and only for changes not in the files yet", () => {
  const skills = labeled("animate", "st::x", "st-x", "gone", "docs");
  expect(skillsToUpdate(skills)).toEqual([
    { folder: "animate", source: "emil/s", edited: false },
    { folder: "st-x", source: "g/st", edited: true },
  ]);
  const prompt = updateSkillsPrompt(skillsToUpdate(skills), FACTS.checker);
  expect(prompt).toContain("- https://github.com/g/st: st-x (edited here)\n");
  expect(prompt).toContain('run: node "C:/skill-updates.mjs"');
  expect(callersToWrite(skills)).toEqual({ agents: ["st-x"], onlyUser: ["animate"] });
  expect(skillCallersPrompt({ agents: ["st-x"], onlyUser: [] }, null)).not.toContain("only when");
});

it("filters by new version and by who calls the skill", () => {
  const list = (filter: "updates" | "agents" | "me", facts: typeof FACTS | null = FACTS) =>
    namesOf(
      arrangeSkills(named("animate", "docs", "gone", "st-x"), {
        usage: null,
        facts,
        sort: "name",
        filter,
        isOn: () => true,
      }),
    );
  expect(list("updates")).toEqual(["animate", "st-x"]);
  expect(list("agents")).toEqual(["animate"]);
  expect(list("me")).toEqual(["gone", "st-x"]);
  expect(list("me", null)).toHaveLength(4);
});

it("adds suggested groups around the user's own", () => {
  const { groups } = parseSkillGroups(
    JSON.stringify({ groups: [{ id: "design", name: "Design", skills: ["pr"] }], grouped: false }),
  );
  const suggested = parseSuggestedGroups(
    JSON.stringify({
      version: 1,
      id: "one",
      groups: [
        { name: "design", skills: ["Impeccable"] },
        { name: "Git", skills: ["pr"] },
        { name: "Text", skills: ["unslop", "impeccable"] },
      ],
    }),
  )!;
  expect(
    mergeSuggestedGroups(groups, suggested.groups).map(({ name, skills }) => [name, skills]),
  ).toEqual([
    ["Design", ["pr", "impeccable"]],
    ["Text", ["unslop"]],
  ]);
  expect(parseSkillGroups(JSON.stringify({ groups: [], grouped: false })).view).toBe("list");
  expect(parseSkillGroups(null).view).toBe("groups");
});
