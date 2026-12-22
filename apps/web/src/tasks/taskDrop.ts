import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import type { DragEvent } from "react";

import { TASK_DRAG_TYPE, useTasksStore, type Task } from "./tasksStore";

const OVER_ATTRIBUTE = "data-task-over";

function threadRowAt(event: DragEvent<HTMLElement>): HTMLElement | null {
  if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE) || !(event.target instanceof Element)) {
    return null;
  }
  return event.target.closest<HTMLElement>("[data-thread-item]");
}

export function draggedTask(event: DragEvent<HTMLElement>): Task | undefined {
  const id = event.dataTransfer.getData(TASK_DRAG_TYPE);
  return useTasksStore.getState().tasks.find((task) => task.id === id);
}

/** Lets a task be dropped on any thread row inside the element that gets these handlers. */
export function threadTaskDropHandlers(onDrop: (task: Task, thread: ScopedThreadRef) => void) {
  const clear = (list: HTMLElement) => {
    for (const row of list.querySelectorAll(`[${OVER_ATTRIBUTE}]`)) {
      row.removeAttribute(OVER_ATTRIBUTE);
    }
  };
  return {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      const row = threadRowAt(event);
      if (row?.hasAttribute(OVER_ATTRIBUTE) !== true) clear(event.currentTarget);
      if (!row) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      row.setAttribute(OVER_ATTRIBUTE, "");
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      clear(event.currentTarget);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      const row = threadRowAt(event);
      clear(event.currentTarget);
      if (!row) return;
      event.preventDefault();
      const thread = parseScopedThreadKey(row.dataset.threadItem ?? "");
      const task = draggedTask(event);
      if (thread && task) onDrop(task, thread);
    },
  };
}
