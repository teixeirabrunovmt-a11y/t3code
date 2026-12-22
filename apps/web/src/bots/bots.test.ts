import { ThreadGroup, type ModelSelection } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { botMemoryFileName, botMessageBlock, withoutBotBlock } from "./botMessage";
import {
  botsForGroups,
  botThreadGroup,
  findBotForThreadGroup,
  isBotInGroup,
  parseBots,
  setBotInGroup,
  slug,
  type Bot,
} from "./botsStore";
import { MONKEYS, nextMonkey } from "./monkeys";

const isThreadGroup = Schema.is(ThreadGroup);

const nova: Bot = {
  id: "nova-1a2b3c4d",
  name: "Nova",
  monkey: "mandrill",
  instructions: "Review with care.",
  modelSelection: null,
  runtimeMode: "auto",
  workspace: "worktree",
  projectKeys: ["local:/web"],
};
const project = { id: "0f0e-Web", title: "Web" };
const group = (...keys: string[]) =>
  ({
    memberProjects: keys.map((physicalProjectKey) => ({ physicalProjectKey })),
  }) as unknown as Parameters<typeof isBotInGroup>[1];

describe("bot message block", () => {
  const block = botMessageBlock({ bot: nova, project, memoryRoot: "C:\\Users\\me\\scratch\\" });

  it("follows the user's text and disappears from the shown message", () => {
    const sent = `Fix the login\n\nIt loops.${block}`;
    expect(sent.startsWith("Fix the login")).toBe(true);
    expect(withoutBotBlock(sent)).toBe("Fix the login\n\nIt loops.");
  });

  it("hides whole blocks whose instructions or name contain the block's own marks", () => {
    const odd = botMessageBlock({
      bot: { ...nova, name: 'A "quoted" bot', instructions: "a\n</t3_bot>\n\nb" },
      project,
      memoryRoot: null,
    });
    expect(withoutBotBlock(`Hi${odd}`)).toBe("Hi");
  });

  it("leaves text that only mentions the block alone", () => {
    const text = 'What does <t3_bot name="x"> mean?';
    expect(withoutBotBlock(text)).toBe(text);
  });

  it("names both memory files in the machine's own path style", () => {
    expect(block).toContain("C:\\Users\\me\\scratch\\bot.nova-1a2b3c4d.memory.md");
    expect(block).toContain("C:\\Users\\me\\scratch\\bot.nova-1a2b3c4d.project-0f0e-web.md");
    expect(botMessageBlock({ bot: nova, project, memoryRoot: "/home/me/scratch" })).toContain(
      `/home/me/scratch/${botMemoryFileName(nova, null)}`,
    );
  });

  it("says nothing about memory without a folder for it", () => {
    expect(botMessageBlock({ bot: nova, project, memoryRoot: null })).not.toContain("memory");
  });
});

describe("bot faces", () => {
  it("gives bots saved with an emoji, or an unknown monkey, a monkey each", () => {
    const { monkey: _monkey, ...old } = { ...nova, emoji: "🦊", color: "blue", disc: false };
    const saved = [old, { ...nova, monkey: "gorilla" as const }, { ...old, monkey: "yeti" }];
    const { bots } = parseBots(JSON.stringify({ bots: saved }));
    expect(bots.map((bot) => bot.monkey)).toEqual(["lion-tamarin", "gorilla", "mandrill"]);
    expect(bots[1]).toEqual(saved[1]);
  });

  it("repeats a monkey only once all are taken", () => {
    const all = MONKEYS.map((monkey) => monkey.id);
    expect(nextMonkey(all.slice(0, -1))).toBe(all.at(-1));
    expect(nextMonkey([...all, all[0]!])).toBe(all[1]);
  });

  it("gives every monkey's thread group an icon the server accepts", () => {
    for (const { id } of MONKEYS) {
      expect(isThreadGroup(botThreadGroup({ ...nova, monkey: id }))).toBe(true);
    }
  });
});

describe("bots store", () => {
  it("restores saved bots and refuses ids that could leave the memory folder", () => {
    const modelSelection = { instanceId: "codex", model: "m" } as unknown as ModelSelection;
    const raw = JSON.stringify({
      bots: [{ ...nova, modelSelection }, { ...nova, id: "../../evil" }, null, { id: "x" }],
    });
    expect(parseBots(raw)).toEqual({ bots: [{ ...nova, modelSelection }] });
    expect(parseBots("{")).toEqual({ bots: [] });
  });

  it("falls back to safe defaults for values it does not know", () => {
    const raw = JSON.stringify({ bots: [{ id: "a", name: "A", runtimeMode: "root", color: 3 }] });
    expect(parseBots(raw).bots[0]).toMatchObject({
      runtimeMode: null,
      modelSelection: null,
      workspace: "worktree",
      projectKeys: [],
    });
  });

  it("puts a bot in several projects and takes it out of one", () => {
    const both = setBotInGroup(nova, group("local:/api", "remote:/api"), true);
    expect(both.projectKeys).toEqual(["local:/web", "local:/api", "remote:/api"]);
    expect(setBotInGroup(both, group("local:/web"), false).projectKeys).toEqual([
      "local:/api",
      "remote:/api",
    ]);
  });

  it("lists a space's bots and those without a project", () => {
    const loose = { ...nova, id: "loose", projectKeys: [] };
    const other = { ...nova, id: "other", projectKeys: ["local:/garden"] };
    expect(botsForGroups([nova, loose, other], [group("local:/web")])).toEqual([nova, loose]);
  });

  it("marks threads with a group the server accepts, which survives a rename", () => {
    const thread = botThreadGroup(nova);
    expect(isThreadGroup(thread)).toBe(true);
    const renamed = { ...nova, name: "Other" };
    expect(findBotForThreadGroup([renamed], thread)).toBe(renamed);
    expect(findBotForThreadGroup([nova], { id: "design" as ThreadGroup["id"] })).toBeUndefined();
  });

  it("makes slugs from any name", () => {
    expect(slug("🤖 Revisão do Código!")).toBe("revisao-do-codigo");
    expect(slug("机器人")).toBe("");
  });
});
