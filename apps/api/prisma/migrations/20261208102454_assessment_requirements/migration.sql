-- CreateTable
CREATE TABLE "AssessmentRequirement" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maximum" INTEGER NOT NULL,

    CONSTRAINT "AssessmentRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentRequirement_subjectId_academicYear_name_key" ON "AssessmentRequirement"("subjectId", "academicYear", "name");

-- AddForeignKey
ALTER TABLE "AssessmentRequirement" ADD CONSTRAINT "AssessmentRequirement_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
