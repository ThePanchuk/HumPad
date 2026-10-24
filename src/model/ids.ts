let counter = 0;

/** Kurze, im Projekt eindeutige IDs wie „n_k3x9a_1“. */
export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${rand}${counter.toString(36)}`;
}
