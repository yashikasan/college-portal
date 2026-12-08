-- CreateTable
CREATE TABLE "Marksheet" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "semester" INTEGER NOT NULL,
    "sgpa" DOUBLE PRECISION NOT NULL,
    "totalCredits" DOUBLE PRECISION NOT NULL,
    "weightedPoints" DOUBLE PRECISION NOT NULL,
    "courses" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Marksheet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Marksheet_studentId_semester_idx" ON "Marksheet"("studentId", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "Marksheet_studentId_academicYear_semester_key" ON "Marksheet"("studentId", "academicYear", "semester");

-- AddForeignKey
ALTER TABLE "Marksheet" ADD CONSTRAINT "Marksheet_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
