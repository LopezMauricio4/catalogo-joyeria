CREATE TABLE "InventoryPurchaseBatch" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryPurchaseBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InventoryPurchaseLine" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "itemId" TEXT,
    "itemName" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(18,6) NOT NULL,
    "unitCost" DECIMAL(18,2) NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "InventoryPurchaseLine_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "InventoryMovement" ADD COLUMN "purchaseBatchId" TEXT;

CREATE UNIQUE INDEX "InventoryPurchaseBatch_requestKey_key" ON "InventoryPurchaseBatch"("requestKey");
CREATE INDEX "InventoryPurchaseBatch_createdAt_idx" ON "InventoryPurchaseBatch"("createdAt");
CREATE INDEX "InventoryPurchaseLine_batchId_position_idx" ON "InventoryPurchaseLine"("batchId", "position");
CREATE INDEX "InventoryMovement_purchaseBatchId_idx" ON "InventoryMovement"("purchaseBatchId");

ALTER TABLE "InventoryPurchaseLine" ADD CONSTRAINT "InventoryPurchaseLine_batchId_fkey"
    FOREIGN KEY ("batchId") REFERENCES "InventoryPurchaseBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryPurchaseLine" ADD CONSTRAINT "InventoryPurchaseLine_itemId_fkey"
    FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_purchaseBatchId_fkey"
    FOREIGN KEY ("purchaseBatchId") REFERENCES "InventoryPurchaseBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "InventoryPurchaseLine" ADD CONSTRAINT "inventory_purchase_line_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "InventoryPurchaseLine" ADD CONSTRAINT "inventory_purchase_line_unit_cost_nonnegative" CHECK ("unitCost" >= 0);

ALTER TABLE public."InventoryPurchaseBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."InventoryPurchaseLine" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."InventoryPurchaseBatch", public."InventoryPurchaseLine" FROM anon, authenticated;
