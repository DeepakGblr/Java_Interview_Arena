/** Test seam: tests swap fetch, sleep and clock. Separate module so client.ts and models.ts can share it without a cycle. */
type FetchLike = typeof fetch

export const transport = {
  fetch: ((...a: Parameters<FetchLike>) => fetch(...a)) as FetchLike,
  sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  now: () => Date.now(),
}

