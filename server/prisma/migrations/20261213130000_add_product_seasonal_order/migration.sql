-- Admin-controlled position of a product inside the homepage seasonal section.
ALTER TABLE "Product" ADD COLUMN "seasonalOrder" INTEGER NOT NULL DEFAULT 0;
