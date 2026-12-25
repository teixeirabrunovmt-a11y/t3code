import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import {
  ORCHESTRATION_V2_WS_METHODS,
  ThreadId,
  type OrchestrationV2ThreadLaunchInput,
  type ThreadGroup,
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
  type FakeThread,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { botMemoryFileName } from "./botMessage";
import { botThreadGroup, useBotsStore, type Bot } from "./botsStore";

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

async function openApp(more: readonly FakeThread[] = [], group?: ThreadGroup) {
  await page.viewport(1280, 900);
  const thread = { ...threadWithHistory("thread-first", 1), ...(group ? { group } : {}) };
  const environment = installFakeEnvironment([thread, ...more], {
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

it("creates a captain, starts its conversation, and comes back to it", async () => {
  const launches: OrchestrationV2ThreadLaunchInput[] = [];
  using _launch = answerRpc(
    ORCHESTRATION_V2_WS_METHODS.launchThread,
    (input: OrchestrationV2ThreadLaunchInput) => {
      launches.push(input);
      return Effect.never;
    },
  );
  await using _app = await openApp();
  await expect
    .element(page.getByRole("button", { name: "render", exact: true }).first())
    .toBeVisible();
  // The only project is taken as is, and nothing has to be filled in.
  await page.getByRole("button", { name: "New captain" }).click();
  await expect.element(page.getByText("Tell render captain what to look after")).toBeVisible();
  useBotsStore.getState().setBotHome(useBotsStore.getState().bots[0]!.id, null);

  await page
    .getByRole("region", { name: "Captains" })
    .getByRole("button", { name: "render captain" })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit captain" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Nova");
  await page.getByRole("radio", { name: "Pink" }).click({ force: true });
  await expect.element(page.getByRole("checkbox", { name: "render" })).toBeChecked();
  await page.getByRole("button", { name: "Advanced" }).click();
  await page.getByRole("textbox", { name: "Instructions" }).fill("Review with care.");
  await page.getByRole("combobox", { name: "Permissions" }).click();
  await page.getByRole("option", { name: "Supervised" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Talk to Nova" }).click();

  await expect.element(page.getByText("Tell Nova what to look after")).toBeVisible();
  await expect.element(page.getByText("Supervised").first()).toBeVisible();
  await userEvent.click(page.getByTestId("composer-editor"));
  await userEvent.keyboard("Fix the login");

  // Half a message is not lost by looking elsewhere: the captain has one conversation.
  await vi.waitFor(() => expect(useBotsStore.getState().bots[0]!.home).not.toBeNull());
  await page.getByText("Thread thread-first").first().click();
  await expect.element(page.getByText("Tell Nova what to look after")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Talk to Nova" }).click();
  await userEvent.click(page.getByTestId("composer-editor"));
  await userEvent.keyboard("{Enter}");

  const bot = useBotsStore.getState().bots[0]!;
  await vi.waitFor(() => expect(launches).toHaveLength(1));
  expect(launches[0]).toMatchObject({
    threadId: bot.home!.threadId,
    projectId: PROJECT_ID,
    title: "Fix the login",
    runtimeMode: "approval-required",
    group: {
      id: `bot-${bot.id}`,
      name: "Nova",
      icon: { kind: "lucide", name: "bot", color: "pink" },
    },
  });
  const text = launches[0]!.initialMessage!.text;
  expect(text.startsWith("Fix the login\n\n<t3_bot")).toBe(true);
  expect(text).toContain("Review with care.");
  expect(text).toContain(`${SCRATCH}/${botMemoryFileName(bot)}`);
  expect(text).toContain(`projectId ${PROJECT_ID}`);

  // The chat shows only what the user wrote.
  await expect.element(page.getByText("Fix the login").first()).toBeVisible();
  expect(document.body.textContent).not.toContain("t3_bot");
});

it("shows and saves a captain's notes, without overwriting what it just wrote", async () => {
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
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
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

it("links a captain's conversation and its crew, both ways", async () => {
  const captain: Bot = {
    id: "nova",
    name: "Nova",
    color: "blue",
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
    projectKeys: [],
    home: {
      environmentId: ENVIRONMENT_ID,
      threadId: ThreadId.make("thread-first"),
      openedAt: "2020-01-01T00:00:00.000Z",
    },
  };
  const group = botThreadGroup(captain);
  await using _app = await openApp([{ ...threadWithHistory("thread-crew", 1), group }], group);
  useBotsStore.setState({ bots: [captain] });
  const crew = page.getByRole("navigation", { name: "Crew of Nova" });
  await expect
    .element(crew.getByRole("button", { name: "Nova" }))
    .toHaveAttribute("aria-current", "page");
  const member = crew.getByRole("button", { name: "Thread thread-crew" });
  await member.click();
  await expect.element(member).toHaveAttribute("aria-current", "page");
  await crew.getByRole("button", { name: "Nova" }).click();
  await expect.element(member).not.toHaveAttribute("aria-current");
});

it("hands a thread to a captain it makes on the spot, and to the same one next time", async () => {
  await using _app = await openApp();
  const call = page.getByRole("button", { name: "Call captain" });
  await call.click();
  await page.getByRole("menuitem", { name: "Take this to the end" }).click();
  await expect.element(page.getByText("Tell render captain what to look after")).toBeVisible();
  const composer = page.getByTestId("composer-editor");
  await vi.waitFor(() =>
    expect(composer.element().textContent).toMatch(/Take .*Thread thread-first.* to the end/),
  );
  await expect.element(call).not.toBeInTheDocument();

  await page.getByText("Thread thread-first").first().click();
  await call.click();
  await page.getByRole("menuitem", { name: "Check the result" }).click();
  await vi.waitFor(() =>
    expect(composer.element().textContent).toMatch(/to the end[^]*Check the work in/),
  );
  expect(useBotsStore.getState().bots).toHaveLength(1);
});
