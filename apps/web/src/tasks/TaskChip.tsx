import { Link } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { SquareCheckBigIcon } from "lucide-react";

import { ContextChip, ContextChipLabel } from "../components/ContextChip";
import { ContextChipShell, UnresolvedChip } from "../components/contextChipParts";
import { formatComposerContextReference } from "@t3tools/shared/composerContextReferences";
import type { ComposerContextId } from "@t3tools/contracts";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { findTaskByContextId, TASK_CONTEXT_KIND } from "./taskReference";
import { useTasksStore } from "./tasksStore";

interface TaskChipProps {
  readonly contextId: string;
  readonly label: string;
}

const TOOLTIP_NOTES = 300;

function useTaskDetails({ contextId }: TaskChipProps): string | null {
  const task = useTasksStore((state) => findTaskByContextId(state.tasks, contextId));
  if (!task) return null;
  const notes =
    task.notes.length > TOOLTIP_NOTES ? `${task.notes.slice(0, TOOLTIP_NOTES)}…` : task.notes;
  return notes === "" ? task.title : `${task.title}\n\n${notes}`;
}

/** A task in the message being written. `inert` is for a preview that is itself a button. */
export function TaskContextChip(props: TaskChipProps & { readonly inert?: boolean }) {
  const gt = useGT();
  const details = useTaskDetails(props);
  if (details === null) {
    return props.inert ? (
      <ContextChipShell state="unresolved" icon={<SquareCheckBigIcon />} label={props.label} />
    ) : (
      <UnresolvedChip
        label={props.label}
        tooltip={gt`This task was deleted. The agent will get only its name.`}
      />
    );
  }
  return (
    <ContextChipShell
      kind="skill"
      icon={<SquareCheckBigIcon />}
      label={props.label}
      tooltip={props.inert ? undefined : details}
    />
  );
}

/** A task in a sent message. The message keeps its own copy, so a deleted task still reads well. */
export function SentTaskChip(props: TaskChipProps) {
  const gt = useGT();
  const details = useTaskDetails(props);
  return (
    <SharedTooltipTrigger
      className="whitespace-pre-wrap"
      label={details ?? props.label}
      render={
        <ContextChip
          kind="skill"
          className="no-underline"
          aria-label={gt`Task, ${{ title: props.label }}`}
          data-markdown-copy={formatComposerContextReference({
            kind: TASK_CONTEXT_KIND,
            contextId: props.contextId as ComposerContextId,
            label: props.label,
          })}
          render={<Link to="/tasks" draggable={false} />}
        />
      }
    >
      <SquareCheckBigIcon />
      <ContextChipLabel>{props.label}</ContextChipLabel>
    </SharedTooltipTrigger>
  );
}
