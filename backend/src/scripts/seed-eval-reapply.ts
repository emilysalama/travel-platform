import { config } from 'dotenv';
import mongoose from 'mongoose';

import { connectEvalDb, evalModels } from './eval/eval-common';
import { reapplyExpiring } from './eval/eval-reapply';
import { parseCsv } from './seed-reference';

/**
 * Run right before the evaluation slot: U4 lock (15 min), HOLD-F5 (10 min),
 * S1 inactive U2 session, FX1 refresh. Only on a database whose name contains "eval".
 */
async function main() {
  config();
  await connectEvalDb();
  try {
    const currencies = [
      ...new Set(parseCsv('countries.csv').map((r) => r.currency)),
    ].sort();
    for (const line of await reapplyExpiring(evalModels(), currencies))
      console.log(line);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(
      `Re-apply failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  });
}
