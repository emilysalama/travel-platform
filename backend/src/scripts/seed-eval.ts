import * as bcrypt from 'bcrypt';
import { config } from 'dotenv';
import { mkdirSync, writeFileSync } from 'fs';
import mongoose, { Types } from 'mongoose';
import { join } from 'path';
import Stripe from 'stripe';

import {
  BCRYPT_ROUNDS,
  PASSWORD_MESSAGE,
  PASSWORD_REGEX,
} from '../common/constants';
import {
  bigJpeg,
  PALETTES,
  sampleJpeg,
  samplePdf,
  scenePng,
} from './eval/eval-assets';
import {
  ACCOUNTS,
  AIRLINES,
  EMPTY_SEARCH,
  EXTRA_ACCOUNTS,
  EvalBuilder,
  LIVE_EMAILS,
  LIVE_PROVIDERS,
  PaymentGateway,
  type AirportRef,
} from './eval/eval-builder';
import {
  YMD,
  addDays,
  connectEvalDb,
  evalModels,
  referenceCollectionNames,
  refreshFxCache,
  todayIn,
} from './eval/eval-common';
import { reapplyExpiring } from './eval/eval-reapply';
import { seedAdmin } from './seed-admin';
import { parseCsv, seedReferenceData } from './seed-reference';

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- seed rows are built from loosely typed mongoose documents */

/**
 * Final evaluation seed (CMS "Seed List").
 *   npm run seed:eval -- --date YYYY-MM-DD   seeds / resets the eval database for evaluation date D
 *   npm run seed:eval -- --date YYYY-MM-DD --dry-run   builds + validates everything offline (no DB, no Stripe)
 * Only runs against a database whose name contains "eval". Wipes every non-reference collection.
 */

function parseArgs(argv: string[]) {
  const i = argv.indexOf('--date');
  const date = i >= 0 ? argv[i + 1] : undefined;
  if (
    !date ||
    !YMD.test(date) ||
    Number.isNaN(Date.parse(`${date}T00:00:00Z`))
  ) {
    throw new Error(
      'Usage: npm run seed:eval -- --date YYYY-MM-DD   (D = the evaluation date)',
    );
  }
  return { date, dryRun: argv.includes('--dry-run') };
}

function stripeGateway(secretKey: string | undefined): PaymentGateway {
  if (!secretKey || !secretKey.startsWith('sk_test_')) {
    throw new Error(
      'STRIPE_SECRET_KEY in backend/.env must be a Stripe TEST key (sk_test_...).',
    );
  }
  const stripe = new Stripe(secretKey);
  const minor = (amount: number) => Math.round(amount * 100);
  return {
    async pay(amount, metadata) {
      const pi = await stripe.paymentIntents.create({
        amount: minor(amount),
        currency: 'egp',
        payment_method: 'pm_card_visa',
        confirm: true,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata,
        description: `Evaluation seed ${metadata.seed}`,
      });
      if (pi.status !== 'succeeded')
        throw new Error(`PaymentIntent ${pi.id} ended as ${pi.status}`);
      return pi.id;
    },
    async refund(paymentIntentId, amount) {
      const refund = await stripe.refunds.create({
        payment_intent: paymentIntentId,
        amount: minor(amount),
      });
      return refund.id;
    },
    async expire(amount, metadata) {
      const pi = await stripe.paymentIntents.create({
        amount: minor(amount),
        currency: 'egp',
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata,
        description: `Evaluation seed ${metadata.seed} (expired hold)`,
      });
      await stripe.paymentIntents.cancel(pi.id);
      return pi.id;
    },
  };
}

function fakeGateway(): PaymentGateway {
  let n = 0;
  const id = (p: string) => `${p}_dryrun_${String(++n).padStart(3, '0')}`;
  return {
    pay: () => Promise.resolve(id('pi')),
    refund: () => Promise.resolve(id('re')),
    expire: () => Promise.resolve(id('pi')),
  };
}

function loadReference() {
  const airports = new Map<string, AirportRef>(
    parseCsv('airports.csv').map((r) => [
      r.iata_code,
      {
        iata: r.iata_code,
        name: r.name,
        cityId: r.city_id,
        timeZone: r.time_zone,
      },
    ]),
  );
  const cityIds = new Map<string, string>(
    parseCsv('cities.csv').map((r) => [r.name, r.city_id]),
  );
  const currencies = [
    ...new Set(parseCsv('countries.csv').map((r) => r.currency)),
  ].sort();
  return { airports, cityIds, currencies };
}

function writeTestFiles(dir: string): string[] {
  mkdirSync(dir, { recursive: true });
  const files: [string, Buffer][] = [
    ['valid.jpg', sampleJpeg()],
    ['valid.png', scenePng({ kind: 'pyramids', ...PALETTES.dawn })],
    ['doc.pdf', samplePdf()],
    ['big.jpg', bigJpeg()],
    ['image-1.png', scenePng({ kind: 'nile', ...PALETTES.dusk })],
    ['image-2.png', scenePng({ kind: 'temple', ...PALETTES.dawn })],
    ['image-3.png', scenePng({ kind: 'city', ...PALETTES.noon })],
    ['image-4.png', scenePng({ kind: 'pyramids', ...PALETTES.noon })],
    ['image-5.png', scenePng({ kind: 'room', ...PALETTES.sand })],
    ['image-6.jpg', sampleJpeg()],
    [
      'airline-logo.png',
      scenePng({ kind: 'logo', ...PALETTES.teal, width: 256, height: 256 }),
    ],
    [
      'al3-logo.png',
      scenePng({ kind: 'logo', ...PALETTES.dusk, width: 256, height: 256 }),
    ],
    ['h3-photo.png', scenePng({ kind: 'room', ...PALETTES.noon })],
  ];
  for (const [name, data] of files) writeFileSync(join(dir, name), data);
  return files.map(([n, d]) => `${n} (${(d.length / 1024).toFixed(0)} KB)`);
}

function buildSheet(
  b: EvalBuilder,
  D: string,
  password: string,
  adminEmail: string,
  notes: string[],
  files: string[],
): string {
  const r = b.refs;
  const id = (k: string) => String(r[k]._id);
  const lines: string[] = [];
  const p = (s = '') => lines.push(s);
  p(`# Evaluation sheet (D = ${D})`);
  p();
  p(
    `Generated ${new Date().toISOString()} by npm run seed:eval. Not committed (gitignored).`,
  );
  p();
  p('## Accounts');
  p();
  p(
    `Password for every seeded test account: \`${password}\` (admin: the ADMIN_PASSWORD in backend/.env).`,
  );
  p();
  p('| Seed ID | Email | Name | Role / notes |');
  p('|---|---|---|---|');
  p(`| A1 | ${adminEmail} | Platform Admin | Admin |`);
  for (const [k, a] of Object.entries(ACCOUNTS))
    p(`| ${k} | ${a.email} | ${a.name} | ${a.note} |`);
  for (const x of EXTRA_ACCOUNTS)
    p(
      `| ${x.id} | ${x.email} | ${x.name} | Extra traveler (RV1 reviews, P4-P14 author)${x.id === 'X01' ? '; holds HOLD-F5' : ''} |`,
    );
  p();
  p(
    `Unused emails for live scenarios: moderator ${LIVE_EMAILS.newModerator} (spare ${LIVE_EMAILS.newModerator2}), registration ${LIVE_EMAILS.registration} (spare ${LIVE_EMAILS.registration2}). Temporary password for the live moderator: choose e.g. \`Welcome2026\`.`,
  );
  p();
  p('## Providers');
  p();
  p(
    `- AL1 ${AIRLINES.AL1.name} (${AIRLINES.AL1.code}) ${id('AL1')}: tiers 7 days 100% / 3 days 50% / 1 day 20%, extra bag 200 EGP, max 2`,
  );
  p(
    `- AL2 ${AIRLINES.AL2.name} (${AIRLINES.AL2.code}) ${id('AL2')}; AL4 ${AIRLINES.AL4.name} (${AIRLINES.AL4.code}) ${id('AL4')}`,
  );
  p(
    `- AL3 (create live): ${LIVE_PROVIDERS.AL3.name}, code ${LIVE_PROVIDERS.AL3.code}, logo backend/${LIVE_PROVIDERS.AL3.file}`,
  );
  p(
    `- H1 Nile View Hotel ${id('H1')} (Cairo), H2 Garden City Inn ${id('H2')} (Cairo), H4 Karnak Palace Hotel ${id('H4')} (Luxor)`,
  );
  p(
    `- H3 (create live): ${LIVE_PROVIDERS.H3.name}, ${LIVE_PROVIDERS.H3.address}, ${LIVE_PROVIDERS.H3.city}, ${LIVE_PROVIDERS.H3.country}, photo backend/${LIVE_PROVIDERS.H3.file}`,
  );
  p();
  p('## Flights (local times at the departure airport)');
  p();
  p('| Seed ID | Flight | Route | Departs (local) | ID |');
  p('|---|---|---|---|---|');
  for (const k of [
    'F1',
    'F2',
    'F3',
    'F4',
    'F5',
    'F6',
    'F7',
    'F8',
    'F9',
    'F10',
    'F11',
  ]) {
    const f = r[k];
    p(
      `| ${k} | ${f.flightNumber} | ${f.departureAirport} -> ${f.arrivalAirport} | ${f.departureLocalDate} | ${f._id} |`,
    );
  }
  p();
  for (const s of b.sheet) p(`- ${s}`);
  p(
    `- EMPTY search: ${EMPTY_SEARCH.from} -> ${EMPTY_SEARCH.to} on ${addDays(D, EMPTY_SEARCH.offset)} (no flights)`,
  );
  p();
  p('## Bookings');
  p();
  p('| Seed ID | Reference | Owner | Status | Total (EGP) |');
  p('|---|---|---|---|---|');
  const owner = (uid: any) =>
    Object.entries(b.users).find(
      ([, u]) => String(u._id) === String(uid),
    )?.[0] ?? '?';
  for (const k of ['FB1', 'FB2', 'FB3', 'FB4', 'FB5', 'FB6', 'FB7'])
    p(
      `| ${k} | ${r[k].bookingReference} | ${owner(r[k].user)} | ${r[k].status} | ${r[k].totalAmount} |`,
    );
  for (const k of ['HB1', 'HB2', 'HB3', 'HB4', 'HB5', 'HB6'])
    p(
      `| ${k} | ${r[k].reference ?? '(hold, no reference)'} | ${owner(r[k].userId)} | ${r[k].status} | ${r[k].totalPrice} |`,
    );
  p();
  p(
    'HOLD-F5, U4 lock and S1 expire: run `npm run seed:eval:reapply` right before the slot (log U2 in on the S1 browser >= 15 min before).',
  );
  p();
  p('## Itineraries and blog');
  p();
  for (const k of ['I1', 'I2', 'I3', 'I3c', 'I4', 'I5', 'I6', 'I7'])
    p(
      `- ${k} "${r[k].title}" ${r[k].isPublic ? 'public' : 'private'} ${id(k)}`,
    );
  for (const k of ['P1', 'P2', 'P3', 'P5', 'P6', 'P13', 'P14', 'P15', 'P16'])
    p(`- ${k} "${r[k].title}" ${id(k)}`);
  p(
    '- Reports: REP1 post P5, REP2 comment C2 on P2, REP3 a review in RV1, REP4 itinerary I7. MOD1: post P6 + comment C3 (on P3), not reported.',
  );
  p();
  p('## FX');
  p();
  for (const n of notes) p(`- ${n}`);
  p(
    '- FXF: set FXRATES_API_URL=https://invalid.example.invalid/latest in backend/.env and restart the backend; the budget summary then uses the cached rates (fromCache). Remove the line afterwards.',
  );
  p();
  p('## Test files (backend/eval-files)');
  p();
  for (const f of files) p(`- ${f}`);
  return lines.join('\n') + '\n';
}

async function main() {
  config();
  const { date: D, dryRun } = parseArgs(process.argv.slice(2));
  const today = todayIn('Africa/Cairo');
  if (D < today)
    throw new Error(
      `The evaluation date ${D} is in the past (today is ${today} in Cairo).`,
    );

  const password = process.env.EVAL_PASSWORD ?? '';
  if (!PASSWORD_REGEX.test(password))
    throw new Error(
      `EVAL_PASSWORD in backend/.env is missing or invalid. ${PASSWORD_MESSAGE}`,
    );
  const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';
  if (
    !/^\S+@\S+\.\S+$/.test(adminEmail) ||
    !PASSWORD_REGEX.test(adminPassword)
  ) {
    throw new Error(
      'ADMIN_EMAIL / ADMIN_PASSWORD in backend/.env are missing or invalid.',
    );
  }
  const gateway = dryRun
    ? fakeGateway()
    : stripeGateway(process.env.STRIPE_SECRET_KEY?.trim());
  const ref = loadReference();
  const m = evalModels();
  const now = new Date();

  if (!dryRun) await connectEvalDb();
  try {
    let adminId = new Types.ObjectId();
    if (!dryRun) {
      const db = mongoose.connection.db!;
      console.log(`Database: ${db.databaseName}`);
      const keep = new Set(referenceCollectionNames());
      for (const c of await db
        .listCollections({}, { nameOnly: true })
        .toArray()) {
        if (c.name.startsWith('system.') || keep.has(c.name)) continue;
        await db.collection(c.name).deleteMany({});
      }
      console.log('Wiped all non-reference collections.');
      await seedReferenceData();
      await seedAdmin(m.user, { email: adminEmail, password: adminPassword });
      adminId = (
        (await m.user
          .findOne({ email: adminEmail })
          .select('_id')
          .lean()
          .exec()) as any
      )._id;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const builder = new EvalBuilder(m, {
      date: D,
      now,
      passwordHash,
      adminId,
      airports: ref.airports,
      cityIds: ref.cityIds,
    });
    builder.build();
    console.log(
      `Creating ${builder.payments.length} Stripe test payments${dryRun ? ' (dry run: fake IDs)' : ''}...`,
    );
    await builder.settlePayments(gateway);
    await builder.validateAll();

    let notes: string[] = ['dry run: FX not fetched'];
    if (!dryRun) {
      for (const [model, docs] of builder.rows) {
        const Model = m[model];
        await Model.init();
        await Model.collection.insertMany(
          docs.map((d: any) =>
            d.toObject({ flattenMaps: true, depopulate: true }),
          ),
        );
      }
      notes = await refreshFxCache(m, ref.currencies);
      for (const line of await reapplyExpiring(m, ref.currencies))
        console.log(`  ${line}`);
    }

    const files = writeTestFiles(join(process.cwd(), 'eval-files'));
    const sheetPath = join(
      process.cwd(),
      dryRun ? 'eval-sheet.dry-run.md' : 'eval-sheet.md',
    );
    writeFileSync(
      sheetPath,
      buildSheet(builder, D, password, adminEmail, notes, files),
    );

    console.log('Seeded:', JSON.stringify(builder.counts()));
    for (const n of notes) console.log(`  ${n}`);
    console.log(`Sheet for the TA: ${sheetPath}`);
    console.log('Test files: eval-files/');
  } finally {
    if (!dryRun) await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(
      `Evaluation seed failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  });
}
