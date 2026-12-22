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
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- swaps the socket for the shared fake environment, as in ChatView.bootstrapThreadModel.browser.test.tsx
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const THREAD_PATH = `/${ENVIRONMENT_ID}/thread-first`;
const THREAD = { environmentId: ENVIRONMENT_ID, threadId: ThreadId.make("thread-first") };

async function openApp() {
  await page.viewport(1280, 900);
  const thread = threadWithHistory("thread-first", 1);
  const environment = installFakeEnvironment([thread], {
    providers: [CODEX_PROVIDER, CLAUDE_PROVIDER],
    acceptCommands: true,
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
    answerRpc(WS_METHODS.serverRefreshProviders, () => Effect.succeed({ providers: [] })),
    answerRpc(WS_METHODS.projectsReadFile, (input: { relativePath: string }) =>
      Effect.succeed({
        relativePath: input.relativePath,
        contents: "",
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
