import {
  executeAtomQuery,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";

import { appAtomRegistry } from "../rpc/atomRegistry";
import { projectEnvironment } from "../state/projects";

export interface BotMemoryFile {
  readonly environmentId: EnvironmentId;
  readonly root: string;
  readonly name: string;
}

export async function readBotMemory(file: BotMemoryFile): Promise<string> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId: file.environmentId,
      input: { cwd: file.root, relativePath: file.name, allowMissing: true },
    }),
    { label: "Read bot memory", reportFailure: false, refresh: true },
  );
  if (result._tag === "Failure") throw squashAtomCommandFailure(result);
  // Saving a cut-off read would drop the rest of the file.
  if (result.value.truncated) throw new Error("This memory file is too large to edit here.");
  return result.value.contents;
}

export async function writeBotMemory(file: BotMemoryFile, contents: string): Promise<void> {
  const write = () =>
    runAtomCommand(
      appAtomRegistry,
      projectEnvironment.writeFile,
      {
        environmentId: file.environmentId,
        input: { cwd: file.root, relativePath: file.name, contents },
      },
      { label: "Save bot memory", reportFailure: false },
    );
  let result = await write();
  if (result._tag === "Failure") {
    // The server writes only inside known folders, and Scratch is one once its project exists.
    const opened = await runAtomCommand(
      appAtomRegistry,
      projectEnvironment.openScratch,
      { environmentId: file.environmentId, input: {} },
      { label: "Create Scratch folder", reportFailure: false },
    );
    if (opened._tag === "Success") result = await write();
  }
  if (result._tag === "Failure") throw squashAtomCommandFailure(result);
}
