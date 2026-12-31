export const DB_BATCH_INSERT_SIZE = 100;
export const DB_IN_CLAUSE_SIZE = 400;
export const WA_CONCURRENCY = 5;

/**
 * Splits an array into fixed-size chunks for bounded DB batching or API concurrency.
 */
export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) throw new Error("Chunk size must be positive");
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Executes async work over items in sequential fixed-size concurrent chunks.
 */
export async function runInChunks<T, R>(
  items: readonly T[],
  chunkSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (const chunk of chunkArray(items, chunkSize)) {
    const chunkResults = await Promise.all(chunk.map(worker));
    results.push(...chunkResults);
  }
  return results;
}
