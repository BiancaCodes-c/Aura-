// maze.ts — a bot gets stuck in a fake pagination loop: page 1 of 9,999,
// every "next" is another door to nowhere, while intruder-log learns its
// fingerprint. Rows are deterministic fakes; nothing real is ever served.
export function nextMazePage(page: number): {
  page: number; totalPages: number; next: string; data: unknown[];
} {
  const safePage = Number.isFinite(page) && page >= 0 ? Math.floor(page) : 0;
  const data = Array.from({ length: 5 }, (_, i) => ({
    id: `rec_${(safePage * 5 + i).toString(36)}_pending`,
    status: "queued",
    note: "record sealed pending review",
  }));
  return { page: safePage + 1, totalPages: 9999,
    next: `?page=${safePage + 1}`, data };
}
