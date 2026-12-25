-- SMOG: target schema for the rewrite (D1 / SQLite).
-- Once the code starts, Drizzle owns the schema and this file can go.
-- 15 tables: 12 below, and session, account and verification from
-- Better Auth. Search needs no table: the server ranks all gestures itself. Times are epoch ms.
-- Languages are fixed in code: nl, en, fr. Dutch is the fallback.
PRAGMA foreign_keys = ON;

-- PEOPLE. Sign in with an emailed code, Google or Apple. No passwords.
CREATE TABLE user (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','teacher','admin')), -- an admin can do all a teacher can
  locale TEXT NOT NULL DEFAULT 'nl' CHECK (locale IN ('nl','en','fr')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

-- GESTURES
CREATE TABLE gesture (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,                  -- never changes
  legacy_id TEXT UNIQUE,                      -- old links and printed QR codes
  video TEXT,                                 -- R2 key
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
  updated_at INTEGER NOT NULL,
  CHECK (published = 0 OR video IS NOT NULL)
) STRICT;

CREATE TABLE gesture_text (
  gesture_id TEXT NOT NULL REFERENCES gesture (id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('nl','en','fr')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  sort_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',          -- separated by commas
  PRIMARY KEY (gesture_id, locale)
) STRICT;
CREATE INDEX gesture_text_browse ON gesture_text (locale, sort_name, gesture_id);

CREATE TABLE category (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_nl TEXT NOT NULL,
  name_en TEXT,
  name_fr TEXT,
  position INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE gesture_category (
  gesture_id TEXT NOT NULL REFERENCES gesture (id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES category (id) ON DELETE CASCADE,
  PRIMARY KEY (gesture_id, category_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX gesture_category_reverse ON gesture_category (category_id, gesture_id);

-- LISTS. Favorites and lessons are lists too.
CREATE TABLE list (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  notes TEXT NOT NULL DEFAULT '',
  is_favorites INTEGER NOT NULL DEFAULT 0 CHECK (is_favorites IN (0,1)),
  for_teachers INTEGER NOT NULL DEFAULT 0 CHECK (for_teachers IN (0,1)), -- a lesson: every teacher can read it
  share_token TEXT UNIQUE,                    -- view link; NULL = not shared
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX list_owner ON list (owner_id, updated_at);
CREATE UNIQUE INDEX list_one_favorites ON list (owner_id) WHERE is_favorites = 1;
CREATE INDEX list_lessons ON list (updated_at) WHERE for_teachers = 1;

CREATE TABLE list_item (
  list_id TEXT NOT NULL REFERENCES list (id) ON DELETE CASCADE,
  gesture_id TEXT NOT NULL REFERENCES gesture (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (list_id, gesture_id)
) STRICT;
CREATE INDEX list_item_gesture ON list_item (gesture_id);

-- A guest of the old app whose lists went to an account. That happens once.
CREATE TABLE guest (
  id TEXT PRIMARY KEY,                        -- SHA-256 of the guest id
  user_id TEXT NOT NULL REFERENCES user (id) ON DELETE CASCADE
) STRICT;
CREATE INDEX guest_user ON guest (user_id);

-- TEACHING. Private, so never a part of the gesture tables.
CREATE TABLE teacher_note (
  gesture_id TEXT PRIMARY KEY REFERENCES gesture (id) ON DELETE CASCADE,
  handshape TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  orientation TEXT NOT NULL DEFAULT '',
  movement TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  drawing_1 TEXT,                             -- R2 key
  drawing_2 TEXT,
  drawing_credit TEXT NOT NULL DEFAULT '',    -- who made the drawings
  updated_at INTEGER NOT NULL
) STRICT;

-- SPONSORING. One payment buys one year for one or more gestures.
CREATE TABLE payment (
  id TEXT PRIMARY KEY,
  mollie_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN
    ('open','paid','failed','refund_needed','refunded')), -- refund_needed = an admin must act in Mollie
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT,
  invoice_name TEXT,                          -- wants an invoice: all three, or none
  invoice_email TEXT,
  vat_number TEXT,
  locale TEXT NOT NULL CHECK (locale IN ('nl','en','fr')),
  owed_cents INTEGER NOT NULL DEFAULT 0 CHECK (owed_cents >= 0), -- must go back in total, never goes down
  refunded_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0), -- went back, in Mollie and by hand together
  refunded_by_hand_cents INTEGER NOT NULL DEFAULT 0, -- the part that did not go through Mollie
  charged_back_cents INTEGER NOT NULL DEFAULT 0 CHECK (charged_back_cents >= 0), -- the bank did it
  refund_cents INTEGER NOT NULL AS (max(0, owed_cents - refunded_cents - charged_back_cents)), -- left for an admin to give back, can be more than the price
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  marked_paid_at INTEGER,                     -- an admin did it by hand; who is in the log. Same as paid_at = Mollie got nothing yet
  CHECK (status <> 'refund_needed' OR refund_cents > 0),
  CHECK (status NOT IN ('paid','refund_needed','refunded') OR paid_at IS NOT NULL),
  CHECK ((invoice_name IS NULL) = (vat_number IS NULL)
     AND (invoice_email IS NULL) = (vat_number IS NULL))
) STRICT;
CREATE INDEX payment_status ON payment (status, created_at);

CREATE TABLE sponsorship (
  id TEXT PRIMARY KEY,
  payment_id TEXT REFERENCES payment (id) ON DELETE RESTRICT, -- NULL only for old imported ones
  gesture_id TEXT NOT NULL REFERENCES gesture (id) ON DELETE RESTRICT,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 35),
  logo TEXT,                                  -- R2 key
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','review','approved','ended')),
  end_reason TEXT CHECK (end_reason IN ('expired','unpaid','rejected','cancelled')),
  slot TEXT NOT NULL DEFAULT 'current' CHECK (slot IN ('current','next')), -- next = a renewal that waits
  starts_at INTEGER,                          -- a renewal starts when the year before it ends
  ends_at INTEGER,
  reminded_at INTEGER,
  CHECK ((status = 'ended') = (end_reason IS NOT NULL)),
  CHECK (status <> 'approved' OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at))
) STRICT;
CREATE UNIQUE INDEX sponsorship_one_per_slot ON sponsorship (gesture_id, slot) WHERE status <> 'ended';
CREATE INDEX sponsorship_gesture ON sponsorship (gesture_id);
CREATE INDEX sponsorship_payment ON sponsorship (payment_id);
CREATE INDEX sponsorship_due ON sponsorship (status, ends_at);

-- "I withdraw from my contract." Someone can always send it, so it can fit no payment.
CREATE TABLE withdrawal (
  id TEXT PRIMARY KEY,
  payment_id TEXT REFERENCES payment (id) ON DELETE CASCADE, -- from the link in our email, or an admin found it
  name TEXT NOT NULL,
  email TEXT NOT NULL,                        -- where the confirmation went
  about TEXT,                                 -- which contract, in their own words. NULL = they used the link
  created_at INTEGER NOT NULL,
  handled_at INTEGER,
  refunded INTEGER NOT NULL DEFAULT 0 CHECK (refunded IN (0,1)), -- 1 = we gave all money of the payment back
  CHECK (payment_id IS NOT NULL OR about IS NOT NULL),
  CHECK (refunded = 0 OR (handled_at IS NOT NULL AND payment_id IS NOT NULL))
) STRICT;
CREATE INDEX withdrawal_payment ON withdrawal (payment_id);

-- LOG. What admins did.
CREATE TABLE log (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES user (id) ON DELETE SET NULL,
  action TEXT NOT NULL,                       -- sponsorship.approve, gesture.delete, ...
  target_id TEXT,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX log_newest ON log (created_at);
CREATE INDEX log_user ON log (user_id);
