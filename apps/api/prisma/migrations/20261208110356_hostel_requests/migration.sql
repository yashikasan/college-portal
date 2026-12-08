-- CreateEnum
CREATE TYPE "HostelRequestKind" AS ENUM ('MAINTENANCE', 'ROOM_CHANGE');

-- CreateEnum
CREATE TYPE "HostelRequestStatus" AS ENUM ('OPEN', 'RESOLVED', 'REJECTED');

-- CreateTable
CREATE TABLE "HostelRequest" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "allocationId" TEXT NOT NULL,
    "kind" "HostelRequestKind" NOT NULL,
    "description" TEXT NOT NULL,
    "status" "HostelRequestStatus" NOT NULL DEFAULT 'OPEN',
    "response" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "HostelRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HostelRequest_studentId_createdAt_idx" ON "HostelRequest"("studentId", "createdAt");

-- AddForeignKey
ALTER TABLE "HostelRequest" ADD CONSTRAINT "HostelRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostelRequest" ADD CONSTRAINT "HostelRequest_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "HostelAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
