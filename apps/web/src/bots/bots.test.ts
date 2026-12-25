import { ThreadGroup, type ModelSelection, type ScopedThreadRef } from "@t3tools/contracts";
import { threadLinkRefs } from "@t3tools/shared/threadLinks";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { SPACE_COLORS, type SpaceColor } from "../spaces/spacesStore";
import { botMemoryFileName, botMessageBlock, withoutBotBlock } from "./botMessage";
import {
  botsForGroups,
  botThreadGroup,
  findBotForThreadGroup,
  findCaptainOfCrewThread,
  isBotInGroup,
  newCaptainDraft,
  nextColor,
  parseBots,
  setBotInGroup,
  slug,
  type Bot,
} from "./botsStore";
import { withCaptainCall } from "./captainCall";
import { helmetImage, helmetPolygons, movesAt } from "./captainHelmet";

const isThreadGroup = Schema.is(ThreadGroup);

const nova: Bot = {
  id: "nova-1a2b3c4d",
  name: "Nova",
  color: "teal",
  instructions: "Review with care.",
  modelSelection: null,
  runtimeMode: "auto",
  projectKeys: ["local:/web"],
  home: null,
};
const projects = [
  { id: "0f0e-Web", title: "Web" },
  { id: "api-id", title: "Api" },
];
const group = (...keys: string[]) =>
  ({
    memberProjects: keys.map((physicalProjectKey) => ({ physicalProjectKey })),
  }) as unknown as Parameters<typeof isBotInGroup>[1];

describe("bot message block", () => {
  const block = botMessageBlock({ bot: nova, projects, memoryRoot: "C:\\Users\\me\\scratch\\" });

  it("follows the user's text and disappears from the shown message", () => {
    const sent = `Fix the login\n\nIt loops.${block}`;
    expect(sent.startsWith("Fix the login")).toBe(true);
    expect(withoutBotBlock(sent)).toBe("Fix the login\n\nIt loops.");
  });

  it("hides whole blocks whose instructions or name contain the block's own marks", () => {
    const odd = botMessageBlock({
      bot: { ...nova, name: 'A "quoted" bot', instructions: "a\n</t3_bot>\n\nb" },
      projects,
      memoryRoot: null,
    });
    expect(withoutBotBlock(`Hi${odd}`)).toBe("Hi");
  });

  it("leaves text that only mentions the block alone", () => {
    const text = 'What does <t3_bot name="x"> mean?';
    expect(withoutBotBlock(text)).toBe(text);
  });

  it("names the notes file in the machine's own path style, and every project", () => {
    expect(block).toContain("C:\\Users\\me\\scratch\\bot.nova-1a2b3c4d.memory.md");
    expect(block).toContain("projectId 0f0e-Web");
    expect(block).toContain("projectId api-id");
    expect(botMessageBlock({ bot: nova, projects, memoryRoot: "/home/me/scratch" })).toContain(
      `/home/me/scratch/${botMemoryFileName(nova)}`,
    );
  });

  it("says nothing about notes without a folder for it", () => {
    expect(botMessageBlock({ bot: nova, projects, memoryRoot: null })).not.toContain("Your notes");
  });
});

describe("captain marks", () => {
  it("gives captains saved with an animal face a color each", () => {
    const { color: _color, ...rest } = nova;
    const old = { ...rest, monkey: "gorilla" };
    const saved = [old, { ...nova, color: "blue" as const }, { ...old, color: "gold" }];
    const { bots } = parseBots(JSON.stringify({ bots: saved }));
    expect(bots.map((bot) => bot.color)).toEqual(["teal", "blue", "violet"]);
    expect(bots[0]).not.toHaveProperty("monkey");
    expect(bots[1]).toEqual(saved[1]);
  });

  it("repeats a color only once all are taken", () => {
    const used: SpaceColor[] = [];
    for (let count = 0; count < 7; count++) used.push(nextColor(used));
    expect(new Set(used).size).toBe(7);
    expect(nextColor(used)).toBe(used[0]);
  });

  it("gives every color's thread group an icon the server accepts", () => {
    for (const color of SPACE_COLORS) {
      expect(isThreadGroup(botThreadGroup({ ...nova, color }))).toBe(true);
    }
  });

  it("names a new captain apart from the others, within what the server takes", () => {
    const first = newCaptainDraft([nova], "Nova", ["local:/web"]);
    expect(first).toMatchObject({ name: "Nova 2", color: "violet", projectKeys: ["local:/web"] });
    const long = newCaptainDraft([], "x".repeat(200), []);
    expect(isThreadGroup(botThreadGroup({ ...nova, ...long }))).toBe(true);
  });
});

describe("captain helmet", () => {
  const motions = ["still", "lively", "working", "attention", "done", "sleeping"] as const;

  it("stays inside its square, however the head turns", () => {
    for (const motion of motions) {
      for (let seconds = 0; seconds < 8; seconds += 0.25) {
        const points = helmetPolygons("teal", motion, seconds, true).flatMap(
          ({ points }) => points,
        );
        expect(Math.min(...points.flat())).toBeGreaterThanOrEqual(0);
        expect(Math.max(...points.flat())).toBeLessThanOrEqual(100);
      }
    }
  });

  it("looks different in every state, also without motion", () => {
    const images = motions
      .filter((motion) => motion !== "lively")
      .map((motion) => helmetImage("blue", motion, true));
    expect(new Set(images).size).toBe(images.length);
  });

  it("rests after it nods", () => {
    expect(movesAt("done", 0)).toBe(true);
    expect(movesAt("done", 5)).toBe(false);
    expect(movesAt("sleeping", 0)).toBe(false);
  });
});

describe("calling a captain", () => {
  const thread = { environmentId: "env", threadId: "t-1" } as unknown as ScopedThreadRef;

  it("links the thread and keeps what was already written", () => {
    const text = withCaptainCall("Be quick.", "finish", thread, "Fix [the] login");
    expect(text.startsWith("Be quick.\n\nTake [")).toBe(true);
    expect(threadLinkRefs(text, thread.environmentId)).toMatchObject([thread]);
  });

  it("leaves the cursor after the link when the user says what to do", () => {
    expect(withCaptainCall("", "other", thread, "Login")).toMatch(/^About \[Login\]\(.+\): $/);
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
    const raw = JSON.stringify({
      bots: [{ id: "a", name: "A", runtimeMode: "root", color: 3, monkey: 4 }],
    });
    expect(parseBots(raw).bots[0]).toMatchObject({
      runtimeMode: null,
      modelSelection: null,
      projectKeys: [],
      home: null,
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

  it("restores the conversation of a captain, and starts over from a broken one", () => {
    const home = { environmentId: "e", threadId: "t", openedAt: "2026-01-02T00:00:00.000Z" };
    const saved = [
      { ...nova, home },
      { ...nova, id: "b", home: { threadId: "t" } },
    ];
    const { bots } = parseBots(JSON.stringify({ bots: saved }));
    expect(bots.map((bot) => bot.home)).toEqual([home, null]);
  });

  it("counts as crew what joined the group after the conversation began", () => {
    const captain = {
      ...nova,
      home: { environmentId: "e", threadId: "home", openedAt: "2026-01-02T00:00:00.000Z" },
    } as unknown as Bot;
    const thread = (id: string, createdAt: string, inGroup = true) =>
      ({ id, createdAt, group: inGroup ? botThreadGroup(nova) : null }) as unknown as Parameters<
        typeof findCaptainOfCrewThread
      >[1];
    const later = "2026-01-03T00:00:00.000Z";
    expect(findCaptainOfCrewThread([captain], thread("a", later))).toBe(captain);
    expect(findCaptainOfCrewThread([captain], thread("home", later))).toBeUndefined();
    expect(findCaptainOfCrewThread([captain], thread("a", later, false))).toBeUndefined();
    expect(
      findCaptainOfCrewThread([captain], thread("a", "2026-01-01T00:00:00.000Z")),
    ).toBeUndefined();
    expect(findCaptainOfCrewThread([nova], thread("a", later))).toBeUndefined();
  });

  it("makes slugs from any name", () => {
    expect(slug("🤖 Revisão do Código!")).toBe("revisao-do-codigo");
    expect(slug("机器人")).toBe("");
  });
});
