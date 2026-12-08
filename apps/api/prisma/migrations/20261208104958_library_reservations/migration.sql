-- CreateEnum
CREATE TYPE "LibraryReservationStatus" AS ENUM ('WAITING', 'FULFILLED', 'CANCELLED');

-- AlterTable
ALTER TABLE "LibraryLoan" ADD COLUMN     "fineDailyPaise" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "LibraryReservation" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "LibraryReservationStatus" NOT NULL DEFAULT 'WAITING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryPolicy" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "fineDailyPaise" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LibraryPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LibraryReservation_bookId_status_createdAt_idx" ON "LibraryReservation"("bookId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryReservation_bookId_studentId_key" ON "LibraryReservation"("bookId", "studentId");

-- AddForeignKey
ALTER TABLE "LibraryReservation" ADD CONSTRAINT "LibraryReservation_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "LibraryBook"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryReservation" ADD CONSTRAINT "LibraryReservation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
