import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { SidebarProvider } from "~/components/ui/sidebar";
import { render } from "../../test/render";
import { parseCaffeine, useCaffeineStore } from "./caffeine";
import { CaffeineButton } from "./CaffeineButton";

function watchHolds() {
  const connections: RTCPeerConnection[] = [];
  const Original = RTCPeerConnection;
  vi.stubGlobal(
    "RTCPeerConnection",
    class extends Original {
      constructor() {
        super();
        connections.push(this);
      }
    },
  );
  const releaseLock = vi.fn(() => Promise.resolve());
  const request = vi
    .spyOn(navigator.wakeLock, "request")
    .mockImplementation(() =>
      Promise.resolve(
        Object.assign(new EventTarget(), { release: releaseLock }) as unknown as WakeLockSentinel,
      ),
    );
  return {
    connections,
    request,
    releaseLock,
    [Symbol.dispose]: () => {
      useCaffeineStore.getState().turnOff();
      request.mockRestore();
      vi.unstubAllGlobals();
    },
  };
}

it("holds the PC awake while on, and lets it sleep once off", async () => {
  using holds = watchHolds();
  await using _view = await render(
    <SidebarProvider>
      <CaffeineButton />
    </SidebarProvider>,
  );
  const button = page.getByRole("button", { name: "Keep this PC awake" });
  await expect.element(button).toHaveAttribute("aria-pressed", "false");
  expect(holds.connections).toHaveLength(0);

  await button.click();
  await expect.element(button).toHaveAttribute("aria-pressed", "true");
  expect(holds.request).toHaveBeenCalledWith("screen");
  // Chromium keeps the PC awake for connected peers only.
  await vi.waitFor(
    () =>
      expect(holds.connections.map((connection) => connection.connectionState)).toEqual([
        "connected",
        "connected",
      ]),
    { timeout: 10_000 },
  );

  await button.click();
  await expect.element(button).toHaveAttribute("aria-pressed", "false");
  expect(holds.releaseLock).toHaveBeenCalledOnce();
  expect(holds.connections.every((connection) => connection.connectionState === "closed")).toBe(
    true,
  );
});

it("turns itself off at the time limit", async () => {
  using _holds = watchHolds();
  // A limit already behind the clock, as after the PC slept through it.
  useCaffeineStore.setState({ active: true, until: 1 });
  await vi.waitFor(() => expect(useCaffeineStore.getState().active).toBe(false));
});

it("comes back on after a reload unless the time passed", () => {
  expect(parseCaffeine('{"until":null}', 10)).toEqual({ active: true, until: null });
  expect(parseCaffeine('{"until":20}', 10)).toEqual({ active: true, until: 20 });
  expect(parseCaffeine('{"until":5}', 10)).toEqual({ active: false, until: null });
  expect(parseCaffeine("{", 10)).toEqual({ active: false, until: null });
  expect(parseCaffeine(null, 10)).toEqual({ active: false, until: null });
});
