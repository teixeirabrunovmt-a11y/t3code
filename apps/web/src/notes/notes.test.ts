import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { noteSummary, parseNotes, type Note } from "./notesStore";

it("keeps the notes it wrote and drops blank or broken ones", () => {
  const note: Note = {
    id: "a",
    text: "Login\n\nOnly on Safari",
    projectKey: "local:/repo",
    spaceId: null,
    thread: { environmentId: EnvironmentId.make("local"), threadId: ThreadId.make("thread-1") },
    createdAt: 1,
    updatedAt: 2,
  };
  const raw = JSON.stringify({ notes: [note, { ...note, id: "b", text: " \n" }, { id: "c" }, 1] });
  expect(parseNotes(raw).notes).toEqual([note]);
  expect(parseNotes("{").notes).toEqual([]);
});

it("titles a note with its first line that has text", () => {
  expect(noteSummary("\n  Login \n\nOnly on\nSafari")).toEqual({
    title: "Login",
    rest: "Only on Safari",
  });
});
