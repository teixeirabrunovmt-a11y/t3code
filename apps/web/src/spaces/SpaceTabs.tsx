import { useGT } from "gt-react";

import { Button } from "../components/ui/button";
import { SpaceBadge } from "./SpaceBadge";
import { useSpacesStore, type Space } from "./spacesStore";

export function SpaceTabs({
  spaces,
  activeSpace,
}: {
  spaces: readonly Space[];
  activeSpace: Space | null;
}) {
  const gt = useGT();
  const select = (id: string | null) => {
    const { setActiveSpace, setInboxOpen } = useSpacesStore.getState();
    setInboxOpen(false);
    setActiveSpace(id);
  };
  return (
    <div role="group" aria-label={gt`Spaces`} className="flex flex-wrap items-center gap-1">
      {[null, ...spaces].map((space) => (
        <Button
          key={space?.id ?? "all"}
          size="sm"
          variant={space === activeSpace ? "outline" : "ghost"}
          aria-pressed={space === activeSpace}
          onClick={() => select(space?.id ?? null)}
        >
          {space !== null ? <SpaceBadge space={space} /> : null}
          <span className="max-w-40 truncate">{space?.name ?? gt`All projects`}</span>
        </Button>
      ))}
    </div>
  );
}
