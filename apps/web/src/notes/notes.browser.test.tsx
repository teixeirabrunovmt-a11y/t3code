import { createMemoryHistory } from "@tanstack/react-router";
import { ThreadId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import appCss from "~/index.css?inline";
import { getRouter } from "~/router";
import {
  CLAUDE_PROVIDER,
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";
import { useComposerDraftStore } from "~/composerDraftStore";
import { useNotesStore } from "./notesStore";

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

async function openApp(path = THREAD_PATH) {
  await page.viewport(1440, 900);
  const thread = threadWithHistory("thread-first", 1);
  const environment = installFakeEnvironment([thread], {
    providers: [CODEX_PROVIDER, CLAUDE_PROVIDER],
    acceptCommands: true,
  });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    boringSidebarEnabled: true,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const notes = useNotesStore.getState();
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
      useNotesStore.setState(notes, true);
      useComposerDraftStore.setState(drafts, true);
    },
  };
}

const texts = () => useNotesStore.getState().notes.map((note) => note.text);

it("keeps a thread's note in its details and on the Notes page", async () => {
  await using _app = await openApp();
  const field = page.getByRole("textbox", { name: "Note about this thread" });
  await userEvent.click(field);
  await userEvent.keyboard("Safari only{Enter}Ask Ana");
  expect(texts()).toEqual(["Safari only\nAsk Ana"]);

  await page.getByRole("button", { name: "Open in Notes" }).click();
  const editor = page.getByRole("textbox", { name: "Note", exact: true });
  await expect.element(editor).toHaveValue("Safari only\nAsk Ana");
  await expect.element(page.getByRole("heading", { name: "render" })).toBeVisible();
  await editor.fill("Safari 18 only");
  await page.getByRole("link", { name: /Thread/ }).click();
  await expect.element(field).toHaveValue("Safari 18 only");

  // Emptied, it goes once the field is left.
  await field.fill("");
  expect(texts()).toEqual([""]);
  await userEvent.keyboard("{Tab}");
  expect(texts()).toEqual([]);
});

it("writes, finds and opens notes on the page", async () => {
  await using _app = await openApp("/notes");
  const editor = page.getByRole("textbox", { name: "Note", exact: true });
  await userEvent.click(editor);
  await userEvent.keyboard("Revisão do login");
  await page.getByRole("button", { name: "New note" }).click();
  await expect.element(editor).toHaveValue("");
  await userEvent.keyboard("Buy milk");
  expect(texts()).toEqual(["Revisão do login", "Buy milk"]);

  await page.getByRole("searchbox", { name: "Search notes" }).fill("revisao");
  await expect.element(page.getByRole("button", { name: /Buy milk/ })).not.toBeInTheDocument();
  await page.getByRole("button", { name: /Revisão do login/ }).click();
  await expect.element(editor).toHaveValue("Revisão do login");
});

const composerText = () => useComposerDraftStore.getState().getComposerDraft(THREAD)?.prompt ?? "";

it("adds a thread's note to its message box without sending it", async () => {
  await using _app = await openApp();
  const composer = page.getByTestId("composer-editor");
  await userEvent.click(composer);
  await userEvent.keyboard("Fix the login.");
  await page.getByRole("textbox", { name: "Note about this thread" }).fill("Safari only\nAsk Ana");
  await page.getByRole("button", { name: "Add to chat" }).click();
  await expect.element(composer).toHaveFocus();
  await userEvent.keyboard(" today");
  await expect.poll(composerText).toBe("Fix the login.\n\nSafari only\nAsk Ana today");
  // The note stays as it was.
  expect(texts()).toEqual(["Safari only\nAsk Ana"]);
});

it("adds a note from the page to an open thread or to a new one", async () => {
  await using _app = await openApp("/notes");
  const editor = page.getByRole("textbox", { name: "Note", exact: true });
  await userEvent.click(editor);
  await userEvent.keyboard("Safari only");
  await page.getByRole("button", { name: "Add to chat" }).click();
  await page.getByRole("menuitem", { name: "Add to an open thread" }).click();
  await page.getByRole("menuitem", { name: /thread-first/i }).click();
  const composer = page.getByTestId("composer-editor");
  await expect.element(composer).toHaveTextContent("Safari only");
  expect(composerText()).toBe("Safari only");

  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByRole("button", { name: "Add to chat" }).click();
  await page.getByRole("menuitem", { name: "New thread in" }).click();
  await page.getByRole("menuitem", { name: "render" }).click();
  await expect
    .poll(() =>
      Object.values(useComposerDraftStore.getState().draftsByThreadKey).filter(
        (draft) => draft.prompt === "Safari only",
      ),
    )
    .toHaveLength(2);
  await expect.element(composer).toHaveTextContent("Safari only");
});
