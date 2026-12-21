-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "retailerId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ORDER_STATUS',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "orderId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_retailerId_createdAt_idx" ON "Notification"("retailerId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_retailerId_readAt_idx" ON "Notification"("retailerId", "readAt");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_retailerId_fkey" FOREIGN KEY ("retailerId") REFERENCES "Retailer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
