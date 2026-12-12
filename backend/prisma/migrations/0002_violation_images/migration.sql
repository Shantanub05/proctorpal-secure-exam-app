BEGIN;

-- CreateTable
CREATE TABLE "ViolationImage" (
    "id" TEXT NOT NULL,
    "violationLogId" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "ViolationImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ViolationImage_violationLogId_key" ON "ViolationImage"("violationLogId");

-- AddForeignKey
ALTER TABLE "ViolationImage" ADD CONSTRAINT "ViolationImage_violationLogId_fkey" FOREIGN KEY ("violationLogId") REFERENCES "ViolationLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
