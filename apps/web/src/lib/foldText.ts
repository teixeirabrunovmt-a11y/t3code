/** Lowercase and without accents, to compare what the user typed. */
export function foldText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
}
