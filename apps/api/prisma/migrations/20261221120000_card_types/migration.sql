-- Cards are recorded as credit or debit. The old "card" value stays for earlier payments.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'credit_card';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'debit_card';
