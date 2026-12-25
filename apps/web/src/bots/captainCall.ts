import type { ScopedThreadRef } from "@t3tools/contracts";
import { formatThreadLink } from "@t3tools/shared/threadLinks";

import { withNoteText } from "../notes/sendNote";

export type CaptainCall = "finish" | "check" | "split" | "other";

const REQUESTS: Record<CaptainCall, (link: string) => string> = {
  finish: (link) =>
    `Take ${link} to the end. Read it, tell me in two or three lines what is left and how you will know it is done, then carry on until it is.`,
  check: (link) =>
    `Check the work in ${link}. Compare what was asked with what was done, test it where you can, and tell me what is right, what is wrong and what is missing. Change nothing yet.`,
  split: (link) =>
    `Split what is left in ${link} into parts that can run on their own. Show me the parts in a short list, then start them and bring the results together.`,
  other: (link) => `About ${link}: `,
};

/** The captain's message box with the request after what is already written; nothing is sent. */
export function withCaptainCall(
  prompt: string,
  call: CaptainCall,
  thread: ScopedThreadRef,
  title: string,
): string {
  const request = REQUESTS[call](formatThreadLink(thread, title));
  const next = withNoteText(prompt, request);
  // The user goes on writing on the same line.
  return call === "other" ? `${next} ` : next;
}
