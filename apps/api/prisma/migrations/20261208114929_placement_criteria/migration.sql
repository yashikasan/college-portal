-- AlterTable
ALTER TABLE "GradeBand" ADD COLUMN     "passed" BOOLEAN;

-- AlterTable
ALTER TABLE "PlacementOpportunity" ADD COLUMN     "graduationYear" INTEGER,
ADD COLUMN     "maximumBacklogs" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "graduationYear" INTEGER;
