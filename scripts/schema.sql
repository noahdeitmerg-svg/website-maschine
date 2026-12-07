PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS leads (
  id            INTEGER PRIMARY KEY,
  place_id      TEXT UNIQUE NOT NULL,          -- Google allows storing place_id indefinitely
  slug          TEXT UNIQUE NOT NULL,
  owner         TEXT NOT NULL,                 -- noah | partner
  market        TEXT NOT NULL,                 -- BR | US | DE
  category      TEXT,
  name          TEXT,                          -- Places content: cache only, refresh/delete per Google terms
  address       TEXT,
  phone         TEXT,
  website       TEXT,
  website_kind  TEXT CHECK (website_kind IN ('none','social','own')),
  maps_url      TEXT,
  rating        REAL,
  rating_count  INTEGER,
  contact_email TEXT,                          -- only found on website/imprint, never guessed
  email_source  TEXT,
  status        TEXT NOT NULL DEFAULT 'gefunden'
    CHECK (status IN ('gefunden','analysiert','vorschau_gebaut','entwurf','gesendet',
                      'geantwortet','bezahlt','live','uebergeben','abgemeldet','kein_interesse','verworfen')),
  next_action_at TEXT,                         -- e.g. follow-up due date
  notes         TEXT,
  places_fetched_at TEXT,                      -- to enforce cache expiry of Places content
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner);

CREATE TABLE IF NOT EXISTS analyses (
  id            INTEGER PRIMARY KEY,
  lead_id       INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  score         INTEGER CHECK (score BETWEEN 0 AND 100),  -- website need, >= 60 continues
  has_website   INTEGER,
  https         INTEGER,
  lighthouse_perf INTEGER,
  lighthouse_seo  INTEGER,
  mobile_ok     INTEGER,
  has_imprint   INTEGER,
  has_menu_or_services INTEGER,
  has_contact   INTEGER,
  review_issues TEXT,                          -- JSON array
  findings      TEXT,                          -- JSON: top issues used in outreach
  screenshot_mobile  TEXT,
  screenshot_desktop TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS previews (
  id          INTEGER PRIMARY KEY,
  lead_id     INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  url         TEXT,
  project     TEXT,                            -- Cloudflare Pages project name
  kind        TEXT NOT NULL DEFAULT 'preview' CHECK (kind IN ('preview','final')),
  template    TEXT,
  screenshot  TEXT,
  lighthouse_mobile INTEGER,
  expires_at  TEXT,                            -- previews: delete after 30 days
  deleted_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mails (
  id          INTEGER PRIMARY KEY,
  lead_id     INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('erstmail','folgemail','antwort','uebergabe','brief')),
  direction   TEXT NOT NULL CHECK (direction IN ('out','in')),
  to_address  TEXT,
  subject     TEXT,
  body        TEXT,                            -- plain text
  html        TEXT,
  message_id  TEXT,                            -- provider id, for threading/replies
  state       TEXT NOT NULL DEFAULT 'entwurf' CHECK (state IN ('entwurf','freigegeben','gesendet','fehler','empfangen')),
  classification TEXT CHECK (classification IN ('ja','frage','nein','abmelden')),
  approved_by TEXT,
  sent_at     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id          INTEGER PRIMARY KEY,
  lead_id     INTEGER NOT NULL REFERENCES leads(id),
  package     TEXT CHECK (package IN ('basis','plus','pro','hosting')),
  amount_cents INTEGER,
  currency    TEXT,
  stripe_ref  TEXT UNIQUE,
  paid_at     TEXT
);

-- Shared between both people: email or domain blocked forever
CREATE TABLE IF NOT EXISTS sperrliste (
  value       TEXT PRIMARY KEY,                -- lowercase email or @domain
  reason      TEXT,
  added_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage (
  day         TEXT NOT NULL,
  kind        TEXT NOT NULL,                   -- places_call | preview | mail | image
  count       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind)
);

-- Cashflow: every cost and every revenue, per market (see scripts/cashflow.ts)
CREATE TABLE IF NOT EXISTS ledger (
  id          INTEGER PRIMARY KEY,
  day         TEXT NOT NULL DEFAULT (date('now')),
  kind        TEXT NOT NULL CHECK (kind IN ('cost','revenue')),
  market      TEXT NOT NULL,                   -- BR | DE | US | ALL
  channel     TEXT,                            -- brief | email | ads | tools | stripe ...
  amount_cents INTEGER NOT NULL,
  currency    TEXT NOT NULL DEFAULT 'EUR',
  ref         TEXT UNIQUE,                     -- idempotency key (e.g. stripe session id)
  note        TEXT
);

-- Price test: which price variant (A/B) a lead was shown, so conversion per variant can be measured
CREATE TABLE IF NOT EXISTS lead_variant (
  lead_id     INTEGER PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,
  variant     TEXT NOT NULL CHECK (variant IN ('A','B')),
  assigned_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- dashboard city searches ("Cafés in Siegen") and the leads each one returned
CREATE TABLE IF NOT EXISTS searches (
  id         INTEGER PRIMARY KEY,
  city       TEXT NOT NULL,
  category   TEXT NOT NULL,
  owner      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS search_leads (
  search_id INTEGER NOT NULL REFERENCES searches(id) ON DELETE CASCADE,
  lead_id   INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  PRIMARY KEY (search_id, lead_id)
);
