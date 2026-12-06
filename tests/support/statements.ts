import { authPrisma } from '@gym/db';

/**
 * How many statements a piece of work actually sends to the database.
 *
 * Round trips are the whole cost of this application's slow pages. The
 * production database answers from Singapore at ~350 ms a trip, so a block
 * of eight queries that reads as concurrent -- and is not, because a
 * transaction is pinned to one connection -- is three seconds of waiting
 * that no profiler on the server will show you.
 *
 * Prisma emits one query event per statement that reaches the database, so
 * subscribing to them counts exactly what a round trip costs. The listener
 * cannot be removed (Prisma has no `$off`), so a flag does the same job.
 */

/** BEGIN, COMMIT and the context statement are not the work; the rest is. */
const BOOKKEEPING = /^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET\b)/i;

export const isWork = (sql: string): boolean =>
  !BOOKKEEPING.test(sql) && !sql.includes('set_config');

export interface Counted<T> {
  result: T;
  /** Every statement sent, the bookkeeping removed. */
  statements: string[];
  /** Statements including the per-transaction context statement. */
  all: string[];
}

export async function statementsDuring<T>(fn: () => Promise<T>): Promise<Counted<T>> {
  const seen: string[] = [];
  const all: string[] = [];
  let listening = true;

  // The client is typed without the 'query' event unless logging is declared
  // at construction; it is (outside production) in packages/db/src/client.ts.
  (
    authPrisma as unknown as {
      $on: (event: 'query', cb: (e: { query: string }) => void) => void;
    }
  ).$on('query', (event) => {
    if (!listening) return;
    all.push(event.query);
    if (isWork(event.query)) seen.push(event.query);
  });

  try {
    // Drain stragglers first. An event is emitted after its statement
    // returns, so a query issued just before this call can land inside the
    // window and make the count one too high -- intermittently, which is
    // the worst way for a test to be wrong.
    await new Promise((resolve) => setTimeout(resolve, 60));
    seen.length = 0;
    all.length = 0;

    const result = await fn();
    // The event is emitted after the statement returns, but not necessarily
    // before the promise settles. One turn of the loop lets it land.
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { result, statements: seen, all };
  } finally {
    listening = false;
  }
}
