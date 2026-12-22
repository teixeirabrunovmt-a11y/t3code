import { create } from "zustand";

/** Session storage: a reload keeps the PC awake, while a new launch of the app starts off. */
const STORAGE_KEY = "t3code:caffeine:v1";

export const CAFFEINE_HOURS = [1, 4] as const;

interface CaffeineStore {
  readonly active: boolean;
  /** When it turns itself off; `null` waits for the user. */
  readonly until: number | null;
  readonly turnOn: (hours: number | null) => void;
  readonly turnOff: () => void;
}

export function parseCaffeine(raw: string | null, now: number) {
  const off = { active: false, until: null };
  if (raw === null) return off;
  try {
    const { until } = JSON.parse(raw) as { until?: unknown };
    if (until === null) return { active: true, until: null };
    return typeof until === "number" && until > now ? { active: true, until } : off;
  } catch {
    return off;
  }
}

function readPersisted() {
  try {
    return parseCaffeine(window.sessionStorage.getItem(STORAGE_KEY), Date.now());
  } catch {
    return parseCaffeine(null, 0);
  }
}

export const useCaffeineStore = create<CaffeineStore>((set) => ({
  ...readPersisted(),
  turnOn: (hours) =>
    set({ active: true, until: hours === null ? null : Date.now() + hours * 3_600_000 }),
  turnOff: () => set({ active: false, until: null }),
}));

let release: (() => void) | null = null;

// Held here and not in a component, so hiding the sidebar does not let the PC sleep.
function applyCaffeine() {
  const { active, until, turnOff } = useCaffeineStore.getState();
  release?.();
  release = active ? keepAwake(until, turnOff) : null;
}

useCaffeineStore.subscribe(({ active, until }) => {
  applyCaffeine();
  try {
    if (active) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ until }));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Blocked storage only means a reload turns it off.
  }
});

/** Keeps the screen on, and so the PC. The browser drops it whenever the window is hidden. */
function holdScreen(): () => void {
  let released = false;
  let requesting = false;
  let lock: WakeLockSentinel | null = null;
  const request = async () => {
    if (released || requesting || lock !== null || document.visibilityState !== "visible") return;
    requesting = true;
    try {
      const next = await navigator.wakeLock.request("screen");
      if (released) return void next.release();
      lock = next;
      next.addEventListener("release", () => {
        lock = null;
      });
    } catch {
      // Refused, as on a low battery; the next time the window shows asks again.
    } finally {
      requesting = false;
    }
  };
  const onVisible = () => void request();
  document.addEventListener("visibilitychange", onVisible);
  onVisible();
  return () => {
    released = true;
    document.removeEventListener("visibilitychange", onVisible);
    void lock?.release();
  };
}

/**
 * Keeps the PC from sleeping while the window is hidden. Chromium blocks app suspension while a
 * WebRTC connection is open, so this opens one from the page to itself, with no server involved.
 */
function holdSystem(): () => void {
  if (typeof RTCPeerConnection === "undefined") return () => {};
  const caller = new RTCPeerConnection();
  const callee = new RTCPeerConnection();
  const relay = (from: RTCPeerConnection, to: RTCPeerConnection) =>
    from.addEventListener("icecandidate", (event) => {
      if (event.candidate) void to.addIceCandidate(event.candidate).catch(() => {});
    });
  relay(caller, callee);
  relay(callee, caller);
  caller.createDataChannel("keep-awake");
  void (async () => {
    await caller.setLocalDescription();
    await callee.setRemoteDescription(caller.localDescription!);
    await callee.setLocalDescription();
    await caller.setRemoteDescription(callee.localDescription!);
  })().catch(() => {
    // Closed before it connected, or WebRTC is off; the screen hold still works.
  });
  return () => {
    caller.close();
    callee.close();
  };
}

const TIMER_STEP_MS = 60_000;

/** Holds the PC awake until the returned function runs or `until` passes. */
function keepAwake(until: number | null, onExpire: () => void): () => void {
  const releases = [holdScreen(), holdSystem()];
  if (until !== null) {
    // Checked against the clock, as a timer stands still while the PC sleeps.
    const check = () => {
      if (Date.now() >= until) onExpire();
    };
    const timer = window.setInterval(
      check,
      Math.max(0, Math.min(TIMER_STEP_MS, until - Date.now())),
    );
    releases.push(() => window.clearInterval(timer));
  }
  return () => {
    for (const release of releases) release();
  };
}

applyCaffeine();
