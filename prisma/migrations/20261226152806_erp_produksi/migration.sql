-- CreateTable
CREATE TABLE "Staff" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "branch" TEXT,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "StaffSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "staffId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffSession_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "number" TEXT NOT NULL,
    "soNumber" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "salesId" TEXT NOT NULL,
    "orderDate" TEXT NOT NULL,
    "deadline" DATETIME NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone" TEXT,
    "orderType" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "shirtSource" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "material" TEXT,
    "mockupApproved" BOOLEAN NOT NULL DEFAULT false,
    "approvalEvidence" TEXT,
    "printPosition" TEXT,
    "printSides" INTEGER NOT NULL DEFAULT 1,
    "designFile" TEXT,
    "dtfMeters" REAL NOT NULL DEFAULT 0,
    "dtfPricePerMeter" INTEGER NOT NULL DEFAULT 0,
    "extraCost" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "paymentMethod" TEXT,
    "creditApprovedBy" TEXT,
    "delivery" TEXT NOT NULL,
    "address" TEXT,
    "notes" TEXT,
    "plannedDate" TEXT,
    "shortagePcs" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'AKTIF',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    CONSTRAINT "JobOrder_salesId_fkey" FOREIGN KEY ("salesId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobOrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "color" TEXT NOT NULL,
    "sleeve" TEXT NOT NULL,
    "sizeCategory" TEXT NOT NULL DEFAULT 'Dewasa',
    "basePrice" INTEGER NOT NULL,
    "s" INTEGER NOT NULL DEFAULT 0,
    "m" INTEGER NOT NULL DEFAULT 0,
    "l" INTEGER NOT NULL DEFAULT 0,
    "xl" INTEGER NOT NULL DEFAULT 0,
    "xxl" INTEGER NOT NULL DEFAULT 0,
    "xxxl" INTEGER NOT NULL DEFAULT 0,
    "xxxxl" INTEGER NOT NULL DEFAULT 0,
    "xxxxxl" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "JobOrderItem_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "ownerId" TEXT,
    "pendingOwnerId" TEXT,
    "since" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" DATETIME,
    CONSTRAINT "JobStep_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobStep_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "JobStep_pendingOwnerId_fkey" FOREIGN KEY ("pendingOwnerId") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT NOT NULL,
    "step" TEXT,
    "type" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "note" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobEvent_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DesignRecord" (
    "jobOrderId" TEXT NOT NULL PRIMARY KEY,
    "approvedAt" DATETIME NOT NULL,
    "fileReadyAt" DATETIME NOT NULL,
    "revisions" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "designerId" TEXT NOT NULL,
    CONSTRAINT "DesignRecord_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DtfOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "noteNumber" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone" TEXT,
    "lengthCm" REAL NOT NULL,
    "total" INTEGER NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "creditApprovedBy" TEXT,
    "delivery" TEXT NOT NULL,
    "address" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "deadline" DATETIME NOT NULL,
    "designApproved" BOOLEAN NOT NULL DEFAULT false,
    "readyToPrint" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ANTRIAN',
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "printedAt" DATETIME
);

-- CreateTable
CREATE TABLE "OrderPayment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT,
    "dtfOrderId" TEXT,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "staffId" TEXT NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderPayment_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "OrderPayment_dtfOrderId_fkey" FOREIGN KEY ("dtfOrderId") REFERENCES "DtfOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Machine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "metersPerHour" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SIAP',
    "statusNote" TEXT
);

-- CreateTable
CREATE TABLE "PrintRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT,
    "dtfOrderId" TEXT,
    "machineId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "meterOk" REAL NOT NULL DEFAULT 0,
    "meterReject" REAL NOT NULL DEFAULT 0,
    "rejectCause" TEXT,
    "notes" TEXT,
    CONSTRAINT "PrintRun_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PrintRun_dtfOrderId_fkey" FOREIGN KEY ("dtfOrderId") REFERENCES "DtfOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PrintRun_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PrintRun_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PressRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT NOT NULL,
    "operatorId" TEXT NOT NULL,
    "shift" TEXT NOT NULL,
    "process" TEXT NOT NULL,
    "sides" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "pcsOk" INTEGER NOT NULL DEFAULT 0,
    "pcsReject" INTEGER NOT NULL DEFAULT 0,
    "rejectCause" TEXT,
    CONSTRAINT "PressRun_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PressRun_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QcRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT NOT NULL,
    "inspectorId" TEXT NOT NULL,
    "inspected" INTEGER NOT NULL,
    "defect" INTEGER NOT NULL DEFAULT 0,
    "defectType" TEXT,
    "defectFrom" TEXT,
    "notes" TEXT,
    "action" TEXT NOT NULL,
    "category" TEXT,
    "deciderId" TEXT,
    "decidedAt" DATETIME,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QcRecord_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "QcRecord_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "Staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "QcRecord_deciderId_fkey" FOREIGN KEY ("deciderId") REFERENCES "Staff" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobOrderId" TEXT,
    "dtfOrderId" TEXT,
    "channel" TEXT NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "trackingNo" TEXT,
    "issue" TEXT,
    "onTime" BOOLEAN NOT NULL,
    "staffId" TEXT NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Delivery_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Delivery_dtfOrderId_fkey" FOREIGN KEY ("dtfOrderId") REFERENCES "DtfOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "sleeve" TEXT,
    "sizeCategory" TEXT,
    "size" TEXT,
    "unit" TEXT NOT NULL,
    "quantity" REAL NOT NULL DEFAULT 0,
    "reorderPoint" REAL NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "StockTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT,
    "jobOrderId" TEXT,
    "type" TEXT NOT NULL,
    "lineKey" TEXT,
    "quantity" REAL NOT NULL,
    "document" TEXT NOT NULL,
    "occurredOn" TEXT NOT NULL,
    "notes" TEXT,
    "staffId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockTransaction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StockItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "StockTransaction_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StockCount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "systemQty" REAL NOT NULL,
    "physicalQty" REAL NOT NULL,
    "cause" TEXT,
    "status" TEXT NOT NULL,
    "countedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "countedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" DATETIME,
    CONSTRAINT "StockCount_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StockItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyPlan" (
    "date" TEXT NOT NULL PRIMARY KEY,
    "operatorsPresent" INTEGER NOT NULL,
    "loadMinutes" REAL NOT NULL,
    "dtfMeters" REAL NOT NULL,
    "issues" TEXT,
    "lockedById" TEXT NOT NULL,
    "lockedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DailyPlanItem" (
    "planDate" TEXT NOT NULL,
    "jobOrderId" TEXT NOT NULL,

    PRIMARY KEY ("planDate", "jobOrderId"),
    CONSTRAINT "DailyPlanItem_planDate_fkey" FOREIGN KEY ("planDate") REFERENCES "DailyPlan" ("date") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DailyPlanItem_jobOrderId_fkey" FOREIGN KEY ("jobOrderId") REFERENCES "JobOrder" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyControl" (
    "date" TEXT NOT NULL PRIMARY KEY,
    "socForms" INTEGER NOT NULL,
    "unpaidOut" INTEGER NOT NULL,
    "filledById" TEXT NOT NULL,
    "filledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedById" TEXT,
    "checkedAt" DATETIME
);

-- CreateTable
CREATE TABLE "ActionLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "foundOn" TEXT NOT NULL,
    "point" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "rootCause" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "picId" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DIBUKA',
    "result" TEXT,
    "createdById" TEXT NOT NULL,
    "verifiedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" DATETIME
);

-- CreateTable
CREATE TABLE "ErpSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" REAL NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "staffId" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "detail" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Staff_username_key" ON "Staff"("username");

-- CreateIndex
CREATE INDEX "Staff_role_active_idx" ON "Staff"("role", "active");

-- CreateIndex
CREATE INDEX "StaffSession_staffId_idx" ON "StaffSession"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "JobOrder_number_key" ON "JobOrder"("number");

-- CreateIndex
CREATE INDEX "JobOrder_status_deadline_idx" ON "JobOrder"("status", "deadline");

-- CreateIndex
CREATE INDEX "JobOrder_plannedDate_idx" ON "JobOrder"("plannedDate");

-- CreateIndex
CREATE INDEX "JobOrderItem_jobOrderId_idx" ON "JobOrderItem"("jobOrderId");

-- CreateIndex
CREATE INDEX "JobStep_key_status_idx" ON "JobStep"("key", "status");

-- CreateIndex
CREATE UNIQUE INDEX "JobStep_jobOrderId_key_key" ON "JobStep"("jobOrderId", "key");

-- CreateIndex
CREATE INDEX "JobEvent_jobOrderId_at_idx" ON "JobEvent"("jobOrderId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "DtfOrder_noteNumber_key" ON "DtfOrder"("noteNumber");

-- CreateIndex
CREATE INDEX "DtfOrder_status_deadline_idx" ON "DtfOrder"("status", "deadline");

-- CreateIndex
CREATE INDEX "DtfOrder_createdAt_idx" ON "DtfOrder"("createdAt");

-- CreateIndex
CREATE INDEX "OrderPayment_jobOrderId_idx" ON "OrderPayment"("jobOrderId");

-- CreateIndex
CREATE INDEX "OrderPayment_dtfOrderId_idx" ON "OrderPayment"("dtfOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Machine_name_key" ON "Machine"("name");

-- CreateIndex
CREATE INDEX "PrintRun_jobOrderId_idx" ON "PrintRun"("jobOrderId");

-- CreateIndex
CREATE INDEX "PrintRun_dtfOrderId_idx" ON "PrintRun"("dtfOrderId");

-- CreateIndex
CREATE INDEX "PrintRun_machineId_endedAt_idx" ON "PrintRun"("machineId", "endedAt");

-- CreateIndex
CREATE INDEX "PrintRun_endedAt_idx" ON "PrintRun"("endedAt");

-- CreateIndex
CREATE INDEX "PressRun_jobOrderId_idx" ON "PressRun"("jobOrderId");

-- CreateIndex
CREATE INDEX "PressRun_endedAt_idx" ON "PressRun"("endedAt");

-- CreateIndex
CREATE INDEX "QcRecord_jobOrderId_idx" ON "QcRecord"("jobOrderId");

-- CreateIndex
CREATE INDEX "QcRecord_at_idx" ON "QcRecord"("at");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_jobOrderId_key" ON "Delivery"("jobOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_dtfOrderId_key" ON "Delivery"("dtfOrderId");

-- CreateIndex
CREATE INDEX "Delivery_at_idx" ON "Delivery"("at");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_code_key" ON "StockItem"("code");

-- CreateIndex
CREATE INDEX "StockItem_category_idx" ON "StockItem"("category");

-- CreateIndex
CREATE INDEX "StockTransaction_jobOrderId_idx" ON "StockTransaction"("jobOrderId");

-- CreateIndex
CREATE INDEX "StockTransaction_itemId_createdAt_idx" ON "StockTransaction"("itemId", "createdAt");

-- CreateIndex
CREATE INDEX "StockCount_status_idx" ON "StockCount"("status");

-- CreateIndex
CREATE INDEX "ActionLog_status_dueOn_idx" ON "ActionLog"("status", "dueOn");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");
