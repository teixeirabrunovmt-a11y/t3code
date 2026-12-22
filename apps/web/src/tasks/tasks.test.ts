import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { detectComposerTrigger } from "../composer-logic";
import {
  formatTaskReference,
  matchTasks,
  referencedTasks,
  taskContextRecords,
  withTaskReference,
} from "./taskReference";
import { parseTasks, taskSections, type Task, type TaskSection } from "./tasksStore";

const task = (id: string, change: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: "",
  status: "todo",
  projectKey: null,
  spaceId: null,
  thread: null,
  createdAt: 0,
  doneAt: null,
  ...change,
});
const group = (...keys: string[]) =>
  ({ memberProjects: keys.map((physicalProjectKey) => ({ physicalProjectKey })) }) as never;

describe("parseTasks", () => {
  it("keeps what it wrote and drops what it cannot read", () => {
    const thread = {
      environmentId: EnvironmentId.make("local"),
      threadId: ThreadId.make("thread-1"),
    };
    const kept = task("a", { status: "doing", projectKey: "local:/repo", thread });
    const raw = JSON.stringify({
      tasks: [kept, { ...kept, id: "no/slash" }, { ...kept, id: "b", title: " " }, null],
    });
    expect(parseTasks(raw).tasks).toEqual([kept]);
    expect(parseTasks("{").tasks).toEqual([]);
  });
});

describe("taskSections", () => {
  const web = group("web");
  const api = group("api");
  const tasks = [
    task("in-web", { projectKey: "web" }),
    task("in-api", { projectKey: "api" }),
    task("loose"),
    task("loose-work", { spaceId: "work" }),
    task("gone", { projectKey: "removed" }),
  ];
  const ids = (sections: readonly TaskSection<unknown>[]) =>
    sections.map((section) => section.tasks.map((entry) => entry.id));

  it("lists every task without a space, also one whose project is gone", () => {
    expect(
      ids(
        taskSections({ tasks, groups: [web, api], listedGroups: [web, api], activeSpaceId: null }),
      ),
    ).toEqual([["in-web"], ["in-api"], ["loose", "loose-work", "gone"]]);
  });

  it("lists only a space's projects and its own loose tasks", () => {
    expect(
      ids(taskSections({ tasks, groups: [web, api], listedGroups: [web], activeSpaceId: "work" })),
    ).toEqual([["in-web"], ["loose-work"]]);
  });
});

describe("task references", () => {
  it("sends each referenced task once, with its notes", () => {
    const login = task("login", { title: "Fix [login]", notes: "On Safari" });
    const prompt = `Do ${formatTaskReference(login)} and ${formatTaskReference(login)}`;
    expect(taskContextRecords(prompt, [login, task("other")])).toEqual([
      {
        version: 1,
        kind: "task",
        contextId: "task_login",
        label: "Fix login",
        payload: { title: "Fix [login]", notes: "On Safari" },
      },
    ]);
    expect(referencedTasks("nothing", [login])).toEqual([]);
  });

  it("adds a task to a draft once, after what is written", () => {
    const login = task("login");
    const once = withTaskReference("Please do", login);
    expect(once).toBe(`Please do ${formatTaskReference(login)} `);
    expect(withTaskReference(once, login)).toBe(once);
  });

  it("puts the open tasks of the thread's project first and ignores accents", () => {
    const tasks = [
      task("a", { title: "Revisão geral" }),
      task("b", { title: "revisao do login", projectKey: "web" }),
      task("c", { title: "Revisão antiga", status: "done" }),
    ];
    expect(matchTasks(tasks, "revisao", "web").map((entry) => entry.id)).toEqual(["b", "a"]);
  });
});

describe("the ! trigger", () => {
  const at = (text: string) => detectComposerTrigger(text, text.length);

  it("opens at the start of a line, and with a letter anywhere", () => {
    expect(at("!")).toEqual({ kind: "task", query: "", rangeStart: 0, rangeEnd: 1 });
    expect(at("one\n!")).toMatchObject({ kind: "task", rangeStart: 4 });
    expect(at("please do !log")).toEqual({
      kind: "task",
      query: "log",
      rangeStart: 10,
      rangeEnd: 14,
    });
  });

  it("stays closed for punctuation and code", () => {
    for (const text of ["Done!", "Bonjour !", "a != b", "![", "!!", "x!y"]) {
      expect(at(text), text).toBeNull();
    }
  });

  it("leaves the other triggers alone", () => {
    expect(at("@src")?.kind).toBe("path");
    expect(at("#12")?.kind).toBe("pull-request");
    expect(at("$review")?.kind).toBe("skill");
  });
});
