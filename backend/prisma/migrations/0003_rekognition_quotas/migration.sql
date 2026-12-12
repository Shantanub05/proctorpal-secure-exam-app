CREATE TABLE "RekognitionQuota" (
    "key" TEXT NOT NULL,
    "used" INTEGER NOT NULL,
    "lastScanAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RekognitionQuota_pkey" PRIMARY KEY ("key")
);
