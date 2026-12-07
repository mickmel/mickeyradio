// Starting a program prepends it; only explicit queue edits replace/remove items.
export function prependProgram<T extends { id: string }>(queue: T[], program: T[]): T[] {
  const seen = new Set<string>();
  return [...program, ...queue].filter(episode => {
    if (seen.has(episode.id)) return false;
    seen.add(episode.id);
    return true;
  });
}