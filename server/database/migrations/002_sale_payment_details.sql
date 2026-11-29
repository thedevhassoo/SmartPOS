-- Preserve historical sales. Unknown historical tender and change remain NULL.
-- New checkout requests record integer PKR minor units in the same sale transaction.
ALTER TABLE smartpos.sales
    ADD COLUMN "cashReceived" bigint,
    ADD COLUMN "changeDue" bigint,
    ADD CONSTRAINT sales_payment_details_consistent CHECK (
        ("cashReceived" IS NULL AND "changeDue" IS NULL)
        OR (
            "cashReceived" IS NOT NULL AND "changeDue" IS NOT NULL
            AND "cashReceived" >= "total"
            AND "changeDue" >= 0
            AND "cashReceived" - "changeDue" = "total"
        )
    );
