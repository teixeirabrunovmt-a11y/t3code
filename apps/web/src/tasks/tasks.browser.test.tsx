import { createMemoryHistory } from "@tanstack/react-router";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import {
  ORCHESTRATION_V2_WS_METHODS,
  ThreadId,
  type OrchestrationV2ThreadLaunchInput,
} from "@t3tools/contracts";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { useComposerDraftStore } from "~/composerDraftStore";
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
import { useSpacesStore } from "../spaces/spacesStore";
import { useTasksStore } from "./tasksStore";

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

async function openApp(path = THREAD_PATH, change = (thread: FakeThread) => thread) {
  await page.viewport(1280, 900);
  const thread = change(threadWithHistory("thread-first", 1));
  const environment = installFakeEnvironment([thread], {
    providers: [CODEX_PROVIDER, CLAUDE_PROVIDER],
    acceptCommands: true,
  });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    boringSidebarEnabled: true,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const tasks = useTasksStore.getState();
  const spaces = useSpacesStore.getState();
  const drafts = useComposerDraftStore.getState();
  // A dialog needs its real stacking order to take clicks.
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  const app = await render(<AppRoot router={router} />, { router: false });
  return {
    [Symbol.asyncDispose]: async () => {
      await app[Symbol.asyncDispose]();
      environment[Symbol.dispose]();
      style.remove();
      useTasksStore.setState(tasks, true);
      useSpacesStore.setState(spaces, true);
      useComposerDraftStore.setState(drafts, true);
    },
  };
}

function watchLaunches() {
  const launches: OrchestrationV2ThreadLaunchInput[] = [];
  const answer = answerRpc(
    ORCHESTRATION_V2_WS_METHODS.launchThread,
    (input: OrchestrationV2ThreadLaunchInput) =>
      Effect.sync(() => {
        launches.push(input);
        return { threadId: input.threadId };
      }),
  );
  return { launches, [Symbol.dispose]: () => answer[Symbol.dispose]() };
}

it("adds a task to a project and starts it in a new thread", async () => {
  using sent = watchLaunches();
  // A draft's first send waits for the project's t3.json.
  using _projectFile = answerRpc("projects.readFile", (input: { relativePath: string }) =>
    Effect.succeed({ ...input, contents: "{}", byteLength: 2, truncated: false }),
  );
  await using _app = await openApp();
  const tasksButton = page.getByRole("button", { name: "Tasks", exact: true });
  const notesButton = page.getByRole("button", { name: "Notes", exact: true });
  // The two pages share a row of the sidebar.
  expect(tasksButton.element().getBoundingClientRect().top).toBe(
    notesButton.element().getBoundingClientRect().top,
  );
  await tasksButton.click();
  await page.getByRole("combobox", { name: "Project of the new task" }).click();
  await page.getByRole("option", { name: "render" }).click();
  await page.getByRole("textbox", { name: "New task" }).fill("Fix the login");
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("heading", { name: "render" })).toBeVisible();

  await page.getByRole("button", { name: /^Fix the login$/ }).click();
  await page.getByRole("textbox", { name: "Notes" }).fill("Only on Safari");
  await page.getByRole("button", { name: "Save" }).click();

  await page.getByRole("button", { name: "Start Fix the login in a new thread" }).click();
  const editor = page.getByTestId("composer-editor");
  await expect.element(editor.getByText("Fix the login")).toBeVisible();
  await userEvent.click(editor);
  await userEvent.keyboard("{Control>}{End}{/Control}please{Enter}");

  await vi.waitFor(() => expect(sent.launches).toHaveLength(1));
  const task = useTasksStore.getState().tasks[0]!;
  expect(sent.launches[0]).toMatchObject({
    projectId: PROJECT_ID,
    title: "Fix the login please",
    initialMessage: {
      text: `[Fix the login](t3-context://v1/task/task_${task.id}) please`,
      context: {
        records: [{ kind: "task", payload: { title: "Fix the login", notes: "Only on Safari" } }],
      },
    },
  });
  await vi.waitFor(() =>
    expect(useTasksStore.getState().tasks[0]).toMatchObject({
      status: "doing",
      thread: { environmentId: ENVIRONMENT_ID, threadId: sent.launches[0]!.threadId },
    }),
  );
});

it("mentions a task with ! in a chat", async () => {
  await using _app = await openApp();
  useTasksStore
    .getState()
    .createTask({ title: "Fix the login", notes: "", projectKey: null, spaceId: null });
  const editor = page.getByTestId("composer-editor");
  await userEvent.click(editor);
  await userEvent.keyboard("Look at !log");
  await expect.element(page.getByRole("option", { name: /Fix the login/ })).toBeVisible();
  await userEvent.keyboard("{Enter}");
  await expect.element(editor.getByText("Fix the login")).toBeVisible();
  await expect.element(editor).not.toHaveTextContent("!log");
});

it("drops a task on a thread in the sidebar", async () => {
  await using _app = await openApp("/tasks");
  useTasksStore
    .getState()
    .createTask({ title: "Fix the login", notes: "", projectKey: null, spaceId: null });
  const row = document.querySelector(`[data-thread-item="${ENVIRONMENT_ID}:thread-first"]`);
  await expect.element(page.getByRole("button", { name: /^Fix the login$/ })).toBeVisible();
  const source = page
    .getByRole("button", { name: /^Fix the login$/ })
    .element()
    .closest("li")!;
  const dataTransfer = new DataTransfer();
  source.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
  for (const type of ["dragover", "drop"]) {
    row!.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
  }
  const editor = page.getByTestId("composer-editor");
  await expect.element(editor.getByText("Fix the login")).toBeVisible();
});

it("shows one space at a time and brings a finished task back", async () => {
  await using _app = await openApp("/tasks");
  useSpacesStore.getState().createSpace({ name: "Work", color: "blue", projectKeys: [] });
  const work = useSpacesStore.getState().spaces.at(-1)!;
  const { createTask } = useTasksStore.getState();
  createTask({ title: "At work", notes: "", projectKey: null, spaceId: work.id });
  createTask({ title: "At home", notes: "", projectKey: null, spaceId: null });
  const home = page.getByRole("button", { name: /^At home$/ });
  await expect.element(page.getByRole("button", { name: /^At work$/ })).toBeVisible();
  await expect.element(home).not.toBeInTheDocument();
  await page.getByRole("button", { name: "All projects" }).first().click();
  await expect.element(home).toBeVisible();
  const box = page.getByRole("checkbox", { name: "Done: At home" });
  await box.click();
  expect(useTasksStore.getState().tasks[1]!.status).toBe("done");
  await box.click();
  expect(useTasksStore.getState().tasks[1]!.status).toBe("todo");
});

it("tells when a task's thread needs the user", async () => {
  await using _app = await openApp("/tasks", (thread) => ({ ...thread, woke: true }));
  const { createTask, markTasksSent } = useTasksStore.getState();
  createTask({ title: "Fix the login", notes: "", projectKey: null, spaceId: null });
  markTasksSent(new Set([useTasksStore.getState().tasks[0]!.id]), {
    environmentId: ENVIRONMENT_ID,
    threadId: ThreadId.make("thread-first"),
  });
  await expect.element(page.getByText("Needs you")).toBeVisible();
  await expect.element(page.getByRole("button", { name: /^Tasks 1 needs you/ })).toBeVisible();
});

it("creates a project from a new space and lists it there", async () => {
  using _create = answerRpc("projects.mutate", (project: { projectId: string }) =>
    Effect.succeed({ ...project, id: project.projectId, workspaceRoot: "/workspace/side" }),
  );
  await using _app = await openApp();
  await page.getByRole("button", { name: "New space" }).click();
  await page.getByRole("button", { name: "Add project" }).click();
  // Without a name there is no space to add it to.
  await expect.element(page.getByRole("dialog", { name: "New space" })).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Side");
  await page.getByRole("button", { name: "Add project" }).click();
  await expect.element(page.getByRole("dialog", { name: "New space" })).not.toBeInTheDocument();
  const palette = document.querySelector("[data-command-palette]");
  expect(palette).not.toBeNull();
  await vi.waitFor(() => expect(palette!.contains(document.activeElement)).toBe(true));
  await page.getByText("Local folder", { exact: true }).click();
  await page.getByRole("combobox").fill("/workspace/side");
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() =>
    expect(useSpacesStore.getState().spaces.at(-1)).toMatchObject({
      name: "Side",
      projectKeys: [`${ENVIRONMENT_ID}:/workspace/side`],
    }),
  );
});
