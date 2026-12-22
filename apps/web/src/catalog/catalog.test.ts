import { ProjectId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { skillSwitchPatch } from "./catalogWrites";
import { isSkillName, saveSkillPrompt, skillFile } from "./skillSource";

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
