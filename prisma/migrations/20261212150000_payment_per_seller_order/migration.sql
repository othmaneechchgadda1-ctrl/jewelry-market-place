-- COD payments are collected per boutique shipment
ALTER TABLE "Payment" ADD COLUMN "sellerOrderId" TEXT;
CREATE UNIQUE INDEX "Payment_sellerOrderId_key" ON "Payment"("sellerOrderId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_sellerOrderId_fkey" FOREIGN KEY ("sellerOrderId") REFERENCES "SellerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
