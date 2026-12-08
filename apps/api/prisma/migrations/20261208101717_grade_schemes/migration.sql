-- CreateTable
CREATE TABLE "GradeScheme" (
    "id" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GradeScheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradeBand" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "minimumPercent" DOUBLE PRECISION NOT NULL,
    "grade" TEXT NOT NULL,
    "points" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "GradeBand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GradeScheme_academicYear_key" ON "GradeScheme"("academicYear");

-- CreateIndex
CREATE UNIQUE INDEX "GradeBand_schemeId_minimumPercent_key" ON "GradeBand"("schemeId", "minimumPercent");

-- AddForeignKey
ALTER TABLE "GradeBand" ADD CONSTRAINT "GradeBand_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "GradeScheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
