import type { Prisma } from "../generated/prisma/client";

/** Next value of a named counter. Call inside the transaction that uses the number; the row lock keeps numbers gap-free. */
export async function nextCounter(tx: Prisma.TransactionClient, key: string): Promise<number> {
  const row = await tx.counter.upsert({ where: { key }, create: { key, last: 1 }, update: { last: { increment: 1 } } });
  return row.last;
}
