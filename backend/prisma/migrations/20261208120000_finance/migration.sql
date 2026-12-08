-- Dinero por socio: miembros, ciclos, saldos iniciales, gastos y transferencias.
CREATE TABLE "FinanceMember" (
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FinanceMember_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "FinanceCycle" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "closedByName" TEXT,
    CONSTRAINT "FinanceCycle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CycleBalance" (
    "cycleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "opening" DECIMAL(18,2) NOT NULL,
    "closing" DECIMAL(18,2),
    CONSTRAINT "CycleBalance_pkey" PRIMARY KEY ("cycleId","userId")
);

CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MoneyTransfer" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "toName" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MoneyTransfer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FinanceCycle_number_key" ON "FinanceCycle"("number");
-- Solo un ciclo abierto a la vez.
CREATE UNIQUE INDEX "FinanceCycle_one_open" ON "FinanceCycle"((true)) WHERE "closedAt" IS NULL;
CREATE UNIQUE INDEX "Expense_requestKey_key" ON "Expense"("requestKey");
CREATE INDEX "Expense_cycleId_idx" ON "Expense"("cycleId");
CREATE UNIQUE INDEX "MoneyTransfer_requestKey_key" ON "MoneyTransfer"("requestKey");
CREATE INDEX "MoneyTransfer_cycleId_idx" ON "MoneyTransfer"("cycleId");
-- Para sumar ventas y compras por fecha de registro.
CREATE INDEX IF NOT EXISTS "Sale_createdAt_idx" ON "Sale"("createdAt");
CREATE INDEX IF NOT EXISTS "InventoryMovement_type_createdAt_idx" ON "InventoryMovement"("type", "createdAt");

ALTER TABLE "CycleBalance" ADD CONSTRAINT "CycleBalance_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "FinanceCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "FinanceCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "MoneyTransfer_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "FinanceCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD CONSTRAINT "expense_amount_positive" CHECK (amount > 0);
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "transfer_amount_positive" CHECK (amount > 0 AND "fromUserId" <> "toUserId");

-- Privadas: solo el backend (como administrador) las lee y escribe.
ALTER TABLE public."FinanceMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."FinanceCycle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."CycleBalance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Expense" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."MoneyTransfer" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."FinanceMember", public."FinanceCycle", public."CycleBalance", public."Expense", public."MoneyTransfer" FROM anon, authenticated;
