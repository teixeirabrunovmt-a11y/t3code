import type { EnvironmentId } from "@t3tools/contracts";

import { useEnvironment } from "../state/environments";
import { projectEnvironment } from "../state/projects";
import { useEnvironmentQuery } from "../state/query";

/** A file that a script leaves in the machine's Scratch folder, or `null` without one. */
export function useScratchFile(
  environmentId: EnvironmentId,
  relativePath: string,
): { readonly contents: string | null; readonly refresh: () => void } {
  const root = useEnvironment(environmentId)?.serverConfig?.scratchWorkspaceRoot;
  const file = useEnvironmentQuery(
    root
      ? projectEnvironment.readFile({
          environmentId,
          input: { cwd: root, relativePath, allowMissing: true },
        })
      : null,
  );
  return {
    contents: file.data === null || file.data.truncated ? null : file.data.contents,
    refresh: file.refresh,
  };
}
