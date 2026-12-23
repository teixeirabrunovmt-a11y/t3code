import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { derivePhysicalProjectKey } from "@t3tools/client-runtime/state/project-grouping";
import { DEFAULT_CLIENT_SETTINGS, EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { act, render } from "../../test/render";
import { BOT_DRAG_TYPE, botThreadGroup, useBotsStore, type Bot } from "../bots/botsStore";
import Sidebar from "../components/Sidebar";
import type { SidebarRouteReveal } from "../components/sidebar/routeReveal";
import { SharedTooltipProvider } from "../components/ui/shared-tooltip";
import { SidebarProvider } from "../components/ui/sidebar";
import { __setClientSettingsForTests, getClientSettings } from "../hooks/useSettings";
import { useThreadRouteTarget } from "../hooks/useThreadRouteTarget";
import appCss from "../index.css?inline";
import {
  useAllEnvironmentProjectSnapshotsReady,
  useProjects,
  useQuietThreadShells,
} from "../state/entities";
import { makeThreadFixture } from "../test-fixtures";
import type { Project } from "../types";
import { useUiStateStore } from "../uiStateStore";
import { SPACES_STORAGE_KEY, useSpacesStore, type Space } from "./spacesStore";

/* oxlint-disable t3code/no-mock-soup-in-tests -- the sidebar reads its data from app-wide atoms, as in Sidebar.browser.test.tsx */
vi.mock("../state/entities", { spy: true });
vi.mock("../hooks/useThreadRouteTarget", { spy: true });
/* oxlint-enable t3code/no-mock-soup-in-tests */

const environmentId = EnvironmentId.make("local");

function project(id: string): Project {
  return {
    id: ProjectId.make(id),
    environmentId,
    title: id,
    workspaceRoot: `/projects/${id}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
}

function thread(owner: Project): EnvironmentThreadShell {
  return makeThreadFixture({
    environmentId,
    id: ThreadId.make(`thread-${owner.id}`),
    projectId: owner.id,
    title: `${owner.title} thread`,
  });
}

const web = project("web");
const api = project("api");
const garden = project("garden");

function space(id: string, name: string, color: Space["color"], projects: Project[]): Space {
  return { id, name, color, projectKeys: projects.map(derivePhysicalProjectKey) };
}

const work = space("work", "Work", "red", [web, api]);
const home = space("home", "Personal", "orange", [garden]);

function setUp(): DisposableStack {
  const stack = new DisposableStack();
  const settings = getClientSettings();
  const ui = useUiStateStore.getState();
  const spaces = useSpacesStore.getState();
  const bots = useBotsStore.getState();
  const style = document.createElement("style");
  style.textContent = appCss;
  document.head.append(style);
  stack.defer(() => {
    style.remove();
    __setClientSettingsForTests(settings);
    useUiStateStore.setState(ui, true);
    useSpacesStore.setState(spaces, true);
    useBotsStore.setState(bots, true);
  });
  __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, boringSidebarEnabled: true });
  useUiStateStore.setState({ sidebarProjectScopeKeys: [], sidebarExcludedEnvironmentIds: [] });
  useSpacesStore.setState({
    spaces: [work, home],
    activeSpaceId: null,
    editor: null,
    inboxOpen: false,
  });
  vi.mocked(useProjects).mockReturnValue([web, api, garden]);
  vi.mocked(useQuietThreadShells).mockReturnValue([thread(web), thread(api), thread(garden)]);
  vi.mocked(useAllEnvironmentProjectSnapshotsReady).mockReturnValue(true);
  vi.mocked(useThreadRouteTarget).mockReturnValue(null);
  return stack;
}

function tree(routeReveal: SidebarRouteReveal) {
  return (
    <SharedTooltipProvider>
      <SidebarProvider>
        <Sidebar routeReveal={routeReveal} />
      </SidebarProvider>
    </SharedTooltipProvider>
  );
}

const renderSidebar = () => render(tree({ observedKey: null, pendingKey: null }));

it("lists only the active space's projects, by click, shortcut and swipe", async () => {
  using _setUp = setUp();
  await using screen = await renderSidebar();
  const webThread = screen.getByText("web thread").first();
  const gardenThread = screen.getByText("garden thread").first();
  await expect.element(webThread).toBeVisible();
  await expect.element(gardenThread).toBeVisible();

  await screen.getByRole("button", { name: "Work" }).click();
  await expect.element(gardenThread).not.toBeInTheDocument();
  await expect.element(webThread).toBeVisible();
  expect(JSON.parse(localStorage.getItem(SPACES_STORAGE_KEY)!).activeSpaceId).toBe("work");

  await userEvent.keyboard("{Alt>}2{/Alt}");
  await expect.element(gardenThread).toBeVisible();
  await expect.element(webThread).not.toBeInTheDocument();

  // One swipe moves one space, however many wheel events it sends.
  const sidebar = screen.getByRole("group", { name: "Spaces" }).element();
  for (let index = 0; index < 6; index += 1) {
    sidebar.dispatchEvent(new WheelEvent("wheel", { deltaX: -50, bubbles: true }));
  }
  await expect.element(webThread).toBeVisible();
  expect(useSpacesStore.getState().activeSpaceId).toBe("work");

  await userEvent.keyboard("{Alt>}0{/Alt}");
  await expect.element(gardenThread).toBeVisible();
  await expect.element(webThread).toBeVisible();
});

it("creates a space with chosen projects and enters it", async () => {
  using _setUp = setUp();
  await using screen = await renderSidebar();
  await screen.getByRole("button", { name: "New space" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Side");
  await page.getByRole("checkbox", { name: "api" }).click();
  await page.getByRole("button", { name: "Create space" }).click();
  await expect.element(screen.getByText("api thread").first()).toBeVisible();
  await expect.element(screen.getByText("web thread").first()).not.toBeInTheDocument();
  expect(useSpacesStore.getState().spaces.at(-1)).toMatchObject({
    name: "Side",
    projectKeys: [derivePhysicalProjectKey(api)],
  });
});

it("offers to choose projects in an empty space", async () => {
  using _setUp = setUp();
  useSpacesStore.setState({ spaces: [{ ...work, projectKeys: [] }], activeSpaceId: "work" });
  await using screen = await renderSidebar();
  await screen.getByRole("button", { name: "Choose projects" }).click();
  await page.getByRole("checkbox", { name: "web" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.element(screen.getByText("web thread").first()).toBeVisible();
});

it("follows an opened thread to its space, and lets the user leave again", async () => {
  using _setUp = setUp();
  useSpacesStore.setState({ activeSpaceId: "work" });
  const reveal: SidebarRouteReveal = { observedKey: null, pendingKey: null };
  await using screen = await render(tree(reveal));
  await expect.element(screen.getByText("web thread").first()).toBeVisible();

  const threadRef = scopeThreadRef(environmentId, thread(garden).id);
  vi.mocked(useThreadRouteTarget).mockReturnValue({ kind: "server", threadRef });
  await screen.rerender(tree({ ...reveal }));
  await expect.element(screen.getByText("garden thread").first()).toBeVisible();
  expect(useSpacesStore.getState().activeSpaceId).toBe("home");

  await screen.getByRole("button", { name: "Work" }).click();
  await expect.element(screen.getByText("web thread").first()).toBeVisible();
  expect(useSpacesStore.getState().activeSpaceId).toBe("work");
  await act(async () => {});
  expect(useSpacesStore.getState().activeSpaceId).toBe("work");
});

it("shows only threads that need the user, from every space, until they move on", async () => {
  using _setUp = setUp();
  useSpacesStore.setState({ activeSpaceId: "work" });
  const run = { ...thread(api).latestRun!, status: "completed" as const };
  const done = {
    ...thread(api),
    latestRun: { ...run, completedAt: "2026-01-02T00:00:00.000Z" },
    lastVisitedAt: "2026-01-01T00:00:00.000Z",
  };
  const waiting = { ...thread(garden), hasPendingUserInput: true };
  vi.mocked(useQuietThreadShells).mockReturnValue([thread(web), done, waiting]);
  await using screen = await render(tree({ observedKey: null, pendingKey: null }));
  const inbox = screen.getByRole("button", { name: "Inbox 2" });
  const webThread = screen.getByText("web thread").first();
  const apiThread = screen.getByText("api thread").first();
  const gardenThread = screen.getByText("garden thread").first();
  await expect.element(gardenThread).not.toBeInTheDocument();
  await inbox.click();
  await expect.element(gardenThread).toBeVisible();
  await expect.element(apiThread).toBeVisible();
  await expect.element(webThread).not.toBeInTheDocument();
  await expect.element(screen.getByText("Settled", { exact: true })).not.toBeInTheDocument();

  // Opening the finished thread marks it seen; it stays listed while it is open.
  const seen = { ...done, lastVisitedAt: "2026-01-03T00:00:00.000Z" };
  vi.mocked(useQuietThreadShells).mockReturnValue([thread(web), seen, waiting]);
  const open = (owner: Project) =>
    vi.mocked(useThreadRouteTarget).mockReturnValue({
      kind: "server",
      threadRef: scopeThreadRef(environmentId, thread(owner).id),
    });
  open(api);
  await screen.rerender(tree({ observedKey: null, pendingKey: null }));
  await expect.element(screen.getByRole("button", { name: "Inbox 1" })).toBeVisible();
  await expect.element(apiThread).toBeVisible();
  open(garden);
  await screen.rerender(tree({ observedKey: null, pendingKey: null }));
  await expect.element(apiThread).not.toBeInTheDocument();
  await expect.element(gardenThread).toBeVisible();

  // Closing the Inbox returns to the space the user was in.
  await userEvent.keyboard("{Alt>}i{/Alt}");
  await expect.element(webThread).toBeVisible();
  await expect.element(gardenThread).not.toBeInTheDocument();
  expect(useSpacesStore.getState().activeSpaceId).toBe("work");
});

it("spins while a thread works and counts the ones that finished, per space", async () => {
  using _setUp = setUp();
  const runtime = (status: "running" | "idle") => ({
    ...thread(web),
    runtime: { ...thread(web).runtime!, status },
  });
  const done = {
    ...thread(garden),
    latestRun: {
      ...thread(garden).latestRun!,
      status: "completed" as const,
      completedAt: "2026-01-02T00:00:00.000Z",
    },
    lastVisitedAt: "2026-01-01T00:00:00.000Z",
  };
  vi.mocked(useQuietThreadShells).mockReturnValue([runtime("running"), done]);
  await using screen = await renderSidebar();
  const bar = screen.getByRole("group", { name: "Spaces" });
  await expect.element(bar.getByRole("button", { name: "Work working" })).toBeVisible();
  await expect.element(bar.getByRole("button", { name: "Personal 1 done" })).toBeVisible();
  // Every project here is in a space, so All projects repeats nothing.
  await expect
    .element(bar.getByRole("button", { name: "All projects", exact: true }))
    .toBeVisible();

  // A turn parked on background work is not working.
  vi.mocked(useQuietThreadShells).mockReturnValue([
    runtime("idle"),
    { ...done, lastVisitedAt: "2026-01-03T00:00:00.000Z" },
  ]);
  await screen.rerender(tree({ observedKey: null, pendingKey: null }));
  await expect.element(bar.getByRole("button", { name: "Work", exact: true })).toBeVisible();
  await expect.element(bar.getByRole("button", { name: "Personal", exact: true })).toBeVisible();
  expect(bar.element().querySelector("[data-signal]")).toBeNull();
});

it("says so when nothing needs the user", async () => {
  using _setUp = setUp();
  await using screen = await render(tree({ observedKey: null, pendingKey: null }));
  await screen.getByRole("button", { name: "Inbox" }).click();
  await expect.element(screen.getByText("Nothing needs you right now")).toBeVisible();
});

it("marks a bot's threads and takes a bot dropped on a project", async () => {
  using _setUp = setUp();
  const bot: Bot = {
    id: "nova-1",
    name: "Nova",
    monkey: "gorilla",
    instructions: "",
    modelSelection: null,
    runtimeMode: null,
    projectKeys: [derivePhysicalProjectKey(web)],
    home: null,
  };
  useBotsStore.setState({
    bots: [bot, { ...bot, id: "gardener", name: "Gardener", monkey: "howler" }],
  });
  const own = { ...thread(web), group: botThreadGroup(bot) };
  vi.mocked(useQuietThreadShells).mockReturnValue([own, thread(api), thread(garden)]);
  await using screen = await renderSidebar();
  await expect.element(screen.getByRole("img", { name: "Nova" })).toBeVisible();

  // One face on each folder of the captain, besides the one in the row of captains.
  const talk = screen.getByRole("button", { name: "Talk to Nova" });
  expect(talk.elements()).toHaveLength(1);
  const dataTransfer = new DataTransfer();
  dataTransfer.setData(BOT_DRAG_TYPE, bot.id);
  const folder = screen.getByRole("button", { name: "api", exact: true }).element();
  folder.dispatchEvent(
    new DragEvent("dragover", { dataTransfer, bubbles: true, cancelable: true }),
  );
  folder.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(talk.elements()).toHaveLength(2));
  expect(useBotsStore.getState().bots[0]!.projectKeys).toEqual(
    [web, api].map(derivePhysicalProjectKey),
  );

  // Another space lists only its own bots.
  await screen.getByRole("button", { name: "Personal" }).click();
  await expect
    .element(screen.getByRole("button", { name: "Gardener", exact: true }))
    .not.toBeInTheDocument();
});
