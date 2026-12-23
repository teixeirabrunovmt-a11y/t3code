import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS, DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { ThreadId, WS_METHODS } from "@t3tools/contracts";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import appCss from "~/index.css?inline";
import { useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import {
  answerRpc,
  CLAUDE_PROVIDER,
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  installFakeEnvironment,
  PROJECT_ID,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { SKILL_GROUPS_STORAGE_KEY, useSkillGroupsStore } from "./skillGroupsStore";
import { useSkillTagsStore } from "./skillTagsStore";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- swaps the socket for the shared fake environment, as in ChatView.bootstrapThreadModel.browser.test.tsx
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const USAGE = JSON.stringify({
  version: 1,
  scannedAt: "2026-12-23T00:00:00.000Z",
  skills: { "release-notes": { byUser: 3, byAgent: 1, lastUsedAt: "2026-12-18T00:00:00.000Z" } },
});
const FILES: Readonly<Record<string, string>> = {
  "skill-usage.json": USAGE,
  "skill-updates.json": JSON.stringify({
    version: 1,
    checkedAt: "2026-12-23T00:00:00.000Z",
    checker: "/skill-updates.mjs",
    skills: {
      council: { folder: "council", manual: true, author: "t3dotgg", source: "t3dotgg/tstack" },
      "release-notes": {
        folder: "release-notes",
        manual: false,
        author: "emil",
        source: "emil/skills",
        state: "behind",
      },
    },
  }),
  "skill-groups.json": JSON.stringify({
    version: 1,
    id: "first",
    groups: [{ name: "Writing", skills: ["release-notes"] }],
  }),
};
const THREAD_PATH = `/${ENVIRONMENT_ID}/thread-first`;
const THREAD = { environmentId: ENVIRONMENT_ID, threadId: ThreadId.make("thread-first") };

async function openApp() {
  await page.viewport(1280, 900);
  const thread = threadWithHistory("thread-first", 1);
  const environment = installFakeEnvironment([thread], {
    providers: [CODEX_PROVIDER, CLAUDE_PROVIDER],
    acceptCommands: true,
    scratchWorkspaceRoot: "/scratch",
    settings: {
      disabledSkills: ["council"],
      mcpServers: { linear: { transport: { type: "http", url: "https://mcp.linear.app/mcp" } } },
    },
  });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    boringSidebarEnabled: true,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const drafts = useComposerDraftStore.getState();
  const panels = useRightPanelStore.getState();
  const skillGroups = useSkillGroupsStore.getState();
  const skillTags = useSkillTagsStore.getState();
  // A dialog needs its real stacking order to take clicks.
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  const router = getRouter(createMemoryHistory({ initialEntries: [THREAD_PATH] }));
  await router.load();
  const app = await render(<AppRoot router={router} />, { router: false });
  return {
    [Symbol.asyncDispose]: async () => {
      await app[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
      style.remove();
      useComposerDraftStore.setState(drafts, true);
      useRightPanelStore.setState(panels, true);
      useSkillGroupsStore.setState(skillGroups, true);
      useSkillTagsStore.setState(skillTags, true);
    },
  };
}

const skill = (name: string, description: string, enabled = true) => ({
  name,
  description,
  providers: ["claudeAgent", "codex"],
  settingsEnabled: enabled,
  enabled,
});

function answerCatalog() {
  const patches: unknown[] = [];
  const saved = Promise.withResolvers<void>();
  const files: Array<{ relativePath: string; contents: string }> = [];
  const answers = [
    answerRpc(WS_METHODS.toolsList, () =>
      Effect.succeed({
        mcpServers: [],
        skills: [
          skill("council", "Ask three models the same question.", false),
          skill("release-notes", "Use when writing the notes of a release."),
        ],
      }),
    ),
    answerRpc(WS_METHODS.toolsAgentMcpServers, () =>
      Effect.succeed({
        servers: [
          {
            name: "playwright",
            transport: { type: "stdio", command: "npx", args: ["@playwright/mcp"], env: [] },
            valuesToEnter: [],
            dropped: [],
            sources: [{ agent: "Claude", driver: "claudeAgent", file: "~/.claude.json" }],
          },
        ],
      }),
    ),
    answerRpc(WS_METHODS.serverUpdateSettings, (input: { patch: unknown }) =>
      Effect.suspend(() => {
        patches.push(input.patch);
        return Effect.as(
          Effect.promise(() => saved.promise),
          DEFAULT_SERVER_SETTINGS,
        );
      }),
    ),
    answerRpc(WS_METHODS.projectsEnsureScratch, () => Effect.succeed({ projectId: PROJECT_ID })),
    answerRpc(WS_METHODS.serverRefreshProviders, () => Effect.succeed({ providers: [] })),
    answerRpc(WS_METHODS.projectsReadFile, (input: { relativePath: string }) =>
      Effect.succeed({
        relativePath: input.relativePath,
        contents: FILES[input.relativePath] ?? "",
        byteLength: 0,
        truncated: false,
        exists: input.relativePath.includes("/taken/"),
      }),
    ),
    answerRpc(WS_METHODS.projectsWriteFile, (input: { relativePath: string; contents: string }) =>
      Effect.sync(() => {
        files.push(input);
        return { relativePath: input.relativePath };
      }),
    ),
  ];
  return {
    patches,
    files,
    confirmSaves: saved.resolve,
    [Symbol.dispose]: () => {
      for (const answer of answers) answer[Symbol.dispose]();
    },
  };
}

it("lists skills and MCP servers and switches them", async () => {
  using catalog = answerCatalog();
  await using _app = await openApp();
  // From the panel's own list of surfaces.
  useRightPanelStore.getState().show(THREAD);
  await page
    .getByRole("group", { name: "Open a surface" })
    .getByRole("button", { name: /Skills & MCPs/ })
    .click();
  await expect.element(page.getByText("2 skills, 1 off")).toBeVisible();
  await expect.element(page.getByRole("switch", { name: "Skill council" })).not.toBeChecked();

  // A second switch builds on the first one, which the server has not confirmed yet.
  await page.getByRole("switch", { name: "Skill release-notes" }).click();
  await page.getByRole("switch", { name: "Skill council" }).click();
  catalog.confirmSaves();
  await expect.poll(() => catalog.patches).toHaveLength(2);
  expect(catalog.patches).toEqual([
    { disabledSkills: ["council", "release-notes"] },
    { disabledSkills: ["release-notes"] },
  ]);

  await page.getByRole("searchbox", { name: "Search skills" }).fill("notes");
  await expect.element(page.getByRole("switch", { name: "Skill council" })).not.toBeInTheDocument();
  await page.getByRole("searchbox", { name: "Search skills" }).fill("");

  await page.getByRole("button", { name: "MCP servers" }).click();
  await page.getByRole("switch", { name: "MCP server linear" }).click();
  await page.getByRole("switch", { name: "MCP server playwright" }).click();
  await expect.poll(() => catalog.patches).toHaveLength(4);
  expect(catalog.patches.slice(2)).toMatchObject([
    { mcpServers: { linear: { enabled: false } } },
    { disabledAgentMcpServers: ["playwright"] },
  ]);
});

it("shows how often each skill was used, and which were not", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  await expect.element(page.getByText("4 uses")).toBeVisible();
  const switches = page.getByRole("switch", { name: /^Skill / });
  const listed = () => switches.elements().map((element) => element.getAttribute("aria-label"));
  expect(listed()).toEqual(["Skill council", "Skill release-notes"]);
  const choose = async (menu: string, option: string) => {
    await page.getByRole("combobox", { name: menu }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  await choose("Sort skills", "Most used");
  await expect.poll(listed).toEqual(["Skill release-notes", "Skill council"]);
  await choose("Filter skills", "Not used");
  await expect.poll(listed).toEqual(["Skill council"]);
});

it("groups skills by the user's own themes", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  await page.getByRole("button", { name: "New group" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name" }).fill("Writing");
  await dialog.getByRole("searchbox", { name: "Find skills to add" }).fill("notes");
  await dialog.getByRole("checkbox", { name: "release-notes" }).click();
  await dialog.getByRole("button", { name: "Create group" }).click();
  await expect.element(dialog).not.toBeInTheDocument();

  const header = page.getByRole("button", { name: "Writing 1", exact: true });
  await expect.element(header).toHaveAttribute("aria-expanded", "true");
  await header.click();
  const notes = page.getByRole("switch", { name: "Skill release-notes" });
  await expect.element(notes).not.toBeInTheDocument();
  // A search looks inside folded groups too.
  await page.getByRole("searchbox", { name: "Search skills" }).fill("notes");
  await expect.element(notes).toBeVisible();
  await page.getByRole("searchbox", { name: "Search skills" }).fill("");
  await expect.element(notes).not.toBeInTheDocument();

  await page.getByRole("button", { name: "Actions for council" }).click();
  await page.getByRole("menuitemradio", { name: "Writing" }).click();
  await expect.element(page.getByRole("button", { name: "Writing 2", exact: true })).toBeVisible();
  expect(JSON.parse(localStorage.getItem(SKILL_GROUPS_STORAGE_KEY)!).groups[0]).toMatchObject({
    name: "Writing",
    skills: ["release-notes", "council"],
  });
});

it("tags skills and finds them by author or tag", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  const council = page.getByRole("switch", { name: "Skill council" });
  const notes = page.getByRole("switch", { name: "Skill release-notes" });
  await page.getByRole("button", { name: "Show the skills by emil" }).click();
  await expect.element(council).not.toBeInTheDocument();
  await expect.element(notes).toBeVisible();
  await page.getByRole("combobox", { name: "Author or tag" }).click();
  await page.getByRole("option", { name: "All authors and tags" }).click();

  await page.getByRole("button", { name: "Actions for council" }).click();
  await page.getByRole("menuitem", { name: "Edit tags and author" }).click();
  const dialog = page.getByRole("dialog");
  await expect.element(dialog.getByRole("textbox", { name: "Author" })).toHaveValue("t3dotgg");
  await dialog.getByRole("textbox", { name: "Tags, separated by commas" }).fill("favorite");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("searchbox", { name: "Search skills" }).fill("favorite");
  await expect.element(notes).not.toBeInTheDocument();
  await expect
    .element(page.getByRole("button", { name: "Show the skills tagged favorite" }))
    .toBeVisible();
});

it("takes the suggested groups once", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  const suggested = page.getByRole("button", { name: "Use the suggested groups" });
  await suggested.click();
  await expect.element(page.getByRole("button", { name: "Writing 1", exact: true })).toBeVisible();
  await expect.element(suggested).not.toBeInTheDocument();
});

it("hands an author's new versions to an agent", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  await expect.element(page.getByText("1 skill has a new version")).toBeVisible();
  await page.getByRole("button", { name: "Show them" }).click();
  await expect.element(page.getByRole("switch", { name: "Skill council" })).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Update 1 by emil in chat" }).click();
  await expect
    .element(page.getByTestId("composer-editor").getByText(/Update these skills to their authors/))
    .toBeVisible();
});

it("collects changes in who calls skills, for an agent to write", async () => {
  using _catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  const choose = async (name: string, caller: string) => {
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitemradio", { name: caller, exact: true }).click();
  };
  await choose("council", "You, and agents on their own");
  await choose("release-notes", "Only you");
  await expect.element(page.getByText(/^2 changes in who calls skills/)).toBeVisible();
  // Back to what the file says, there is nothing left to write.
  await choose("release-notes", "You, and agents on their own");
  await expect.element(page.getByText(/^1 change in who calls skills/)).toBeVisible();
  await page.getByRole("button", { name: "Apply in chat" }).click();
  await expect
    .element(
      page.getByTestId("composer-editor").getByText(/call these skills on their own: council/),
    )
    .toBeVisible();
});

it("saves a written skill in a project, and hands a link to an agent", async () => {
  using catalog = answerCatalog();
  await using _app = await openApp();
  useRightPanelStore.getState().open(THREAD, "catalog");
  await page.getByRole("button", { name: "Add skill" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Write it" }).click();
  await dialog.getByRole("combobox", { name: "Where" }).click();
  await page.getByRole("option", { name: "render" }).click();
  const name = dialog.getByRole("textbox", { name: "Name" });
  await name.fill("taken");
  await dialog.getByRole("textbox", { name: "When to use it" }).fill("Use for changelogs");
  await dialog.getByRole("textbox", { name: "Instructions" }).fill("List the changes.");
  await dialog.getByRole("button", { name: "Save skill" }).click();
  await expect
    .element(dialog.getByText("This project already has a skill with that name."))
    .toBeVisible();
  expect(catalog.files).toEqual([]);

  await name.fill("changelog");
  await dialog.getByRole("button", { name: "Save skill" }).click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(catalog.files.map((file) => file.relativePath)).toEqual([
    ".agents/skills/changelog/SKILL.md",
    ".claude/skills/changelog/SKILL.md",
  ]);
  expect(catalog.files[0]!.contents).toContain("List the changes.");

  await page.getByRole("button", { name: "Add skill" }).click();
  await dialog
    .getByRole("textbox", { name: "Link or repository" })
    .fill("https://github.com/owner/repo");
  await userEvent.keyboard("{Enter}");
  await expect
    .element(
      page
        .getByTestId("composer-editor")
        .getByText(/Install this skill for the agents in this project/),
    )
    .toBeVisible();
});
