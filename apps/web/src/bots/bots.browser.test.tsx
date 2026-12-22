import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import {
  ORCHESTRATION_V2_WS_METHODS,
  type OrchestrationV2ThreadLaunchInput,
} from "@t3tools/contracts";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import appCss from "~/index.css?inline";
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
import { botMemoryFileName } from "./botMessage";
import { useBotsStore } from "./botsStore";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- swaps the socket for the shared fake environment, as in ChatView.bootstrapThreadModel.browser.test.tsx
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const SCRATCH = "/home/me/.t3/scratch";

async function openApp() {
  await page.viewport(1280, 900);
  const thread = threadWithHistory("thread-first", 1);
  const environment = installFakeEnvironment([thread], {
    providers: [CODEX_PROVIDER, CLAUDE_PROVIDER],
    acceptCommands: true,
    settings: { threadGroupsEnabled: true },
    scratchWorkspaceRoot: SCRATCH,
  });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    boringSidebarEnabled: true,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const bots = useBotsStore.getState();
  // A dialog needs its real stacking order to take clicks.
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  const app = await render(<AppRoot router={router} />, { router: false });
  return {
    [Symbol.asyncDispose]: async () => {
      await app[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
      style.remove();
      useBotsStore.setState(bots, true);
    },
  };
}

it("creates a bot in a project and starts a thread as that bot", async () => {
  const launches: OrchestrationV2ThreadLaunchInput[] = [];
  using _launch = answerRpc(
    ORCHESTRATION_V2_WS_METHODS.launchThread,
    (input: OrchestrationV2ThreadLaunchInput) => {
      launches.push(input);
      return Effect.never;
    },
  );
  await using _app = await openApp();
  await page.getByRole("button", { name: "New bot" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Nova");
  await page.getByRole("button", { name: "Choose a face" }).click();
  await page.getByRole("button", { name: "Owl" }).click();
  await page.getByRole("textbox", { name: "Instructions" }).fill("Review with care.");
  await page.getByRole("combobox", { name: "Permissions" }).click();
  await page.getByRole("option", { name: "Supervised" }).click();
  // The fake environment has no branches to start a worktree from.
  await page.getByRole("combobox", { name: "Works in" }).click();
  await page.getByRole("option", { name: "The project folder" }).click();
  await page.getByRole("checkbox", { name: "render" }).click();
  await page.getByRole("button", { name: "Create bot" }).click();

  await page.getByRole("button", { name: "New thread with Nova in render" }).click();
  await expect.element(page.getByText("With Nova")).toBeVisible();
  await expect.element(page.getByText("Supervised").first()).toBeVisible();
  await userEvent.click(page.getByTestId("composer-editor"));
  await userEvent.keyboard("Fix the login{Enter}");

  const bot = useBotsStore.getState().bots[0]!;
  await vi.waitFor(() => expect(launches).toHaveLength(1));
  expect(launches[0]).toMatchObject({
    projectId: PROJECT_ID,
    title: "Fix the login",
    runtimeMode: "approval-required",
    group: { id: `bot-${bot.id}`, name: "Nova", icon: { kind: "emoji", emoji: "🦉" } },
  });
  const text = launches[0]!.initialMessage!.text;
  expect(text.startsWith("Fix the login\n\n<t3_bot")).toBe(true);
  expect(text).toContain("Review with care.");
  expect(text).toContain(`${SCRATCH}/${botMemoryFileName(bot, null)}`);
  expect(text).toContain(`${SCRATCH}/${botMemoryFileName(bot, { id: PROJECT_ID, title: "" })}`);

  // The chat shows only what the user wrote.
  await expect.element(page.getByText("Fix the login").first()).toBeVisible();
  expect(document.body.textContent).not.toContain("t3_bot");
});

it("shows and saves the bot's memory, without overwriting what the bot just wrote", async () => {
  let contents = "2026-01-01: uses pnpm";
  using _read = answerRpc("projects.readFile", (input: { relativePath: string }) =>
    Effect.sync(() => ({
      relativePath: input.relativePath,
      contents,
      byteLength: contents.length,
      truncated: false,
    })),
  );
  using _write = answerRpc(
    "projects.writeFile",
    (input: { relativePath: string; contents: string }) =>
      Effect.sync(() => {
        contents = input.contents;
        return { relativePath: input.relativePath };
      }),
  );
  await using _app = await openApp();
  useBotsStore.getState().createBot({
    name: "Nova",
    color: "blue",
    emoji: null,
    disc: true,
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
    workspace: "worktree",
    projectKeys: [],
  });
  useBotsStore.getState().setEditor({
    kind: "memory",
    botId: useBotsStore.getState().bots[0]!.id,
  });
  const notes = page.getByRole("textbox", { name: "Notes" });
  await expect.element(notes).toHaveValue("2026-01-01: uses pnpm");
  await notes.fill("mine");
  contents = "written by the bot";
  await page.getByRole("button", { name: "Save" }).click();
  await expect.element(page.getByText(/changed this file/)).toBeVisible();
  expect(contents).toBe("written by the bot");
  await page.getByRole("button", { name: "Save" }).click();
  await expect.element(notes).not.toBeInTheDocument();
  expect(contents).toBe("mine");
});
