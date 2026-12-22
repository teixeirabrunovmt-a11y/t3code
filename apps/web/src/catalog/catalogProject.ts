import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import type { CatalogProject } from "./catalogWrites";

export function findCatalogProject(
  groups: readonly SidebarProjectSnapshot[],
  projectKey: string | null,
): CatalogProject | null {
  if (projectKey === null) return null;
  for (const group of groups) {
    const member = group.memberProjects.find(
      (candidate) => candidate.physicalProjectKey === projectKey,
    );
    if (member) return member;
  }
  return null;
}
