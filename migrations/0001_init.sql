-- ─────────────────────────────────────────────────────────────
-- vin_previews: free-preview cache (NHTSA decode + record availability)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE vin_previews (
  vin               TEXT    PRIMARY KEY CHECK (length(vin) = 17),
  decoded_json      TEXT,                                   -- normalized vehicle fields from vPIC; NULL if vPIC failed
  availability_json TEXT    NOT NULL,                       -- §3.4 `availability` object
  has_records       INTEGER NOT NULL CHECK (has_records IN (0,1)),
  provider          TEXT    NOT NULL,                       -- 'mock' | '<broker id>' | 'report_cache'
  fetched_at        INTEGER NOT NULL,
  expires_at        INTEGER NOT NULL
);
CREATE INDEX idx_vin_previews_expires ON vin_previews (expires_at);

-- ─────────────────────────────────────────────────────────────
-- vin_reports: permanent normalized-report cache (1 row per VIN)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE vin_reports (
  vin             TEXT    PRIMARY KEY CHECK (length(vin) = 17),
  schema_version  TEXT    NOT NULL,                         -- e.g. '1.0'
  report_json     TEXT    NOT NULL,                         -- contract §5 WITHOUT `summary` and `meta.order*`
  verdict         TEXT    NOT NULL CHECK (verdict IN ('pass','warn','fail','unknown')),
  title_brand     TEXT,                                     -- denormalized for analytics
  provider        TEXT    NOT NULL,                         -- provider that supplied the history
  provider_ref    TEXT,                                     -- provider's own report/request id
  raw_r2_key      TEXT,                                     -- NULL unless R2 enabled
  summary_km      TEXT    NOT NULL,
  summary_en      TEXT    NOT NULL,
  summary_source  TEXT    NOT NULL CHECK (summary_source IN ('llm','template')),
  summary_model   TEXT,                                     -- e.g. 'claude-opus-5-5'; NULL for template
  fetched_at      INTEGER NOT NULL,                         -- when provider data was pulled ("data as of")
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_vin_reports_verdict    ON vin_reports (verdict);
CREATE INDEX idx_vin_reports_fetched_at ON vin_reports (fetched_at);

-- ─────────────────────────────────────────────────────────────
-- orders: one KHQR payment = one order
-- ─────────────────────────────────────────────────────────────
CREATE TABLE orders (
  id                     TEXT    PRIMARY KEY,               -- 'ord_' + 26 base32 chars
  ref                    TEXT    NOT NULL UNIQUE,           -- 'VL-XXXXXX', shown to user + KHQR bill number
  vin                    TEXT    NOT NULL CHECK (length(vin) = 17),
  status                 TEXT    NOT NULL CHECK (status IN
                           ('PENDING','PAID','FULFILLING','FULFILLED','EXPIRED','FAILED')),
  amount_usd_cents       INTEGER NOT NULL CHECK (amount_usd_cents > 0),
  amount_khr             INTEGER,                           -- display equivalent at time of order
  currency               TEXT    NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD','KHR')),
  payment_mode           TEXT    NOT NULL CHECK (payment_mode IN ('mock','bakong','psp')),
  khqr_payload           TEXT    NOT NULL,
  khqr_md5               TEXT    NOT NULL,
  provider_txn_id        TEXT,                              -- bank/PSP transaction hash once paid
  access_token_hash      TEXT    NOT NULL,                  -- sha256 hex of the bearer token
  lang                   TEXT    NOT NULL DEFAULT 'km' CHECK (lang IN ('km','en')),
  ip_hash                TEXT,
  fulfill_attempts       INTEGER NOT NULL DEFAULT 0,
  last_error             TEXT,                              -- short code only, no PII
  last_payment_check_at  INTEGER,
  created_at             INTEGER NOT NULL,
  expires_at             INTEGER NOT NULL,
  paid_at                INTEGER,
  fulfill_started_at     INTEGER,
  fulfilled_at           INTEGER
);
CREATE INDEX        idx_orders_vin            ON orders (vin);
CREATE INDEX        idx_orders_status_expires ON orders (status, expires_at);
CREATE UNIQUE INDEX idx_orders_khqr_md5       ON orders (khqr_md5);
CREATE UNIQUE INDEX idx_orders_provider_txn   ON orders (provider_txn_id) WHERE provider_txn_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────
-- api_logs: inbound requests + every upstream call (cost/latency audit)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE api_logs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ts               INTEGER NOT NULL,
  request_id       TEXT    NOT NULL,
  kind             TEXT    NOT NULL CHECK (kind IN ('inbound','upstream','payment')),
  route            TEXT    NOT NULL,     -- '/api/preview' | 'nhtsa:decode' | 'broker:<id>:availability'
                                         -- | 'broker:<id>:report' | 'llm:summary' | 'bakong:check' | 'webhook:khqr'
  method           TEXT,
  vin              TEXT,
  order_id         TEXT,
  status           INTEGER,              -- HTTP status (inbound response or upstream response)
  ok               INTEGER NOT NULL CHECK (ok IN (0,1)),
  cache_hit        INTEGER CHECK (cache_hit IN (0,1)),
  duration_ms      INTEGER,
  cost_usd_micros  INTEGER,              -- estimated upstream cost (1 USD = 1,000,000)
  error_code       TEXT,
  ip_hash          TEXT
);
CREATE INDEX idx_api_logs_ts       ON api_logs (ts);
CREATE INDEX idx_api_logs_route_ts ON api_logs (route, ts);
CREATE INDEX idx_api_logs_vin      ON api_logs (vin);
CREATE INDEX idx_api_logs_ip_ts    ON api_logs (ip_hash, ts);   -- rate limiting
