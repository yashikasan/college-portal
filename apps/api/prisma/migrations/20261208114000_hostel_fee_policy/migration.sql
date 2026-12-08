CREATE TABLE "HostelFeePolicy" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "amountPaise" INTEGER NOT NULL DEFAULT 0,
    "dueDays" INTEGER NOT NULL DEFAULT 30,
    CONSTRAINT "HostelFeePolicy_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "FeeInvoice" ADD COLUMN "hostelAllocationId" TEXT;
CREATE UNIQUE INDEX "FeeInvoice_hostelAllocationId_key" ON "FeeInvoice"("hostelAllocationId");
ALTER TABLE "FeeInvoice" ADD CONSTRAINT "FeeInvoice_hostelAllocationId_fkey" FOREIGN KEY ("hostelAllocationId") REFERENCES "HostelAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
