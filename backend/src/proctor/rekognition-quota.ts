import type { PrismaService } from '../prisma/prisma.service';

export const TRIAL_SCANS = 15;
// Give visitors time to pause and resume within the same trial.
export const TRIAL_SECONDS = 300;
export const TRIAL_INTERVAL_MS = 3_000;

const CALLS_PER_SCAN = 2;
const DAILY_SCANS = 100;
const MONTHLY_SCANS = 1_000;
const EXTRA_DEMO_DAY = '2026-12-12';
const EXTRA_DEMO_EXPIRES_AT = Date.parse(`${EXTRA_DEMO_DAY}T18:30:00Z`); // Midnight in India.

function sharedScanBuckets(now: Date) {
  const date = now.toISOString();
  const day = date.slice(0, 10);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const extraScans = day === EXTRA_DEMO_DAY && now.getTime() < EXTRA_DEMO_EXPIRES_AT ? TRIAL_SCANS : 0;
  return [
    { key: `month:${date.slice(0, 7)}`, scans: MONTHLY_SCANS, resetAt: new Date(Date.UTC(year, month + 1, 1)) },
    { key: `day:${day}`, scans: DAILY_SCANS + extraScans, resetAt: new Date(Date.UTC(year, month, now.getUTCDate() + 1)) },
  ];
}

export async function getLiveScanResetAt(prisma: PrismaService, now = new Date()) {
  const buckets = sharedScanBuckets(now);
  const usage = await prisma.rekognitionQuota.findMany({
    where: { key: { in: buckets.map((bucket) => bucket.key) } },
    select: { key: true, used: true },
  });

  // If both limits are reached, the end of the month is the first time scans are available again.
  const exhausted = buckets.find((bucket) =>
    (usage.find((row) => row.key === bucket.key)?.used ?? 0) + CALLS_PER_SCAN > bucket.scans * CALLS_PER_SCAN,
  );
  return exhausted?.resetAt.toISOString();
}

class ScanLimitReached extends Error {
  constructor(readonly reason: 'limit' | 'interval') {
    super(reason);
  }
}

export async function reserveRekognitionScan(prisma: PrismaService, trialId?: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const sharedBuckets = sharedScanBuckets(now);
      const buckets = trialId ? [...sharedBuckets, { key: `trial:${trialId}`, scans: TRIAL_SCANS }] : sharedBuckets;

      // Update shared counters in the same order and roll back all updates on rejection.
      for (const bucket of buckets) {
        const isTrial = bucket.key.startsWith('trial:');
        const earliestPreviousScan = new Date(now.getTime() - TRIAL_INTERVAL_MS);
        const [reservation] = await tx.$queryRaw<{ used: number }[]>`
          INSERT INTO "RekognitionQuota" ("key", "used", "lastScanAt")
          VALUES (${bucket.key}, ${CALLS_PER_SCAN}, ${now})
          ON CONFLICT ("key") DO UPDATE
          SET "used" = "RekognitionQuota"."used" + EXCLUDED."used",
              "lastScanAt" = EXCLUDED."lastScanAt"
          WHERE "RekognitionQuota"."used" <= ${bucket.scans * CALLS_PER_SCAN - CALLS_PER_SCAN}
            AND (NOT ${isTrial} OR "RekognitionQuota"."lastScanAt" <= ${earliestPreviousScan})
          RETURNING "used"
        `;
        if (!reservation) {
          if (isTrial) {
            const row = await tx.rekognitionQuota.findUnique({ where: { key: bucket.key } });
            if (row && row.used < TRIAL_SCANS * CALLS_PER_SCAN) {
              throw new ScanLimitReached('interval');
            }
          }
          throw new ScanLimitReached('limit');
        }
      }
      return 'reserved';
    });
  } catch (error) {
    if (error instanceof ScanLimitReached) return error.reason;
    throw error;
  }
}
