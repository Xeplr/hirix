-- The tables the picker lists and adds to: company.
--
-- Deliberately plain — an id and a name. Add what your app needs (an address,
-- a plan) with a later migration. Who may use one is NOT here: that is a
-- membership row in the sign-in database (userTenantsMapping), made for
-- whoever adds it.

-- Company (l1, header x-company-id) — parents: none — the outermost level.
CREATE TABLE IF NOT EXISTS "companies" (
  "id"                  varchar(25) PRIMARY KEY,
  "name"                varchar(200) NOT NULL,
  "isActive"            boolean DEFAULT true,
  "mtId1"               varchar(25),
  "mtId2"               varchar(25),
  "mtId3"               varchar(25),
  "mtId4"               varchar(25),
  "recordCreatedDate"   timestamptz DEFAULT now(),
  "recordModifiedDate"  timestamptz DEFAULT now(),
  "recordCreatedBy"     varchar(25),
  "recordModifiedBy"    varchar(25)
);

