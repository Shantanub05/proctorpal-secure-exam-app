import type { PrismaService } from '../prisma/prisma.service';

export const TRIAL_SCANS = 15;
// Allow time for the guided checks before the visitor starts automatic scans.
export const TRIAL_SECONDS = 300;
export const TRIAL_INTERVAL_MS = 3_000;

const CALLS_PER_SCAN = 2;
const DAILY_SCANS = 100;
const MONTHLY_SCANS = 1_000;

class ScanLimitReached extends Error {
  constructor(readonly reason: 'limit' | 'interval') {
    super(reason);
  }
}

export async function reserveRekognitionScan(prisma: PrismaService, trialId?: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const now = new Date();
      const date = now.toISOString();
      const buckets = [
        { key: `month:${date.slice(0, 7)}`, scans: MONTHLY_SCANS },
        { key: `day:${date.slice(0, 10)}`, scans: DAILY_SCANS },
      ];
      if (trialId) buckets.push({ key: `trial:${trialId}`, scans: TRIAL_SCANS });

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
