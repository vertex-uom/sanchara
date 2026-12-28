-- A currency is a three-letter ISO 4217 code (LKR, USD), like plans.currency.
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
