import { expect, it } from "vite-plus/test";

import { nameBesideMark } from "./SpaceBadge";
import { adjacentSpaceId, parseSpaces, type Space } from "./spacesStore";

const spaces: Space[] = ["a", "b"].map((id) => ({ id, name: id, color: "red", projectKeys: [] }));

it("keeps the valid spaces of a damaged save and drops an active space that is gone", () => {
  expect(parseSpaces("not json")).toEqual({ spaces: [], activeSpaceId: null });
  expect(
    parseSpaces(
      JSON.stringify({
        spaces: [{ id: "a", name: "A", color: "nope", projectKeys: ["k", 1] }, { id: 2 }, null],
        activeSpaceId: "gone",
      }),
    ),
  ).toEqual({
    spaces: [{ id: "a", name: "A", color: "red", projectKeys: ["k"] }],
    activeSpaceId: null,
  });
});

it("steps through all projects and the spaces without wrapping", () => {
  expect(adjacentSpaceId(spaces, null, 1)).toBe("a");
  expect(adjacentSpaceId(spaces, "a", -1)).toBeNull();
  expect(adjacentSpaceId(spaces, null, -1)).toBeNull();
  expect(adjacentSpaceId(spaces, "b", 1)).toBe("b");
});

it("drops only a leading emoji from the name beside the mark", () => {
  expect(["🚀 Labs", "Work", "3D", "🚀"].map(nameBesideMark)).toEqual(["Labs", "Work", "3D", ""]);
});
