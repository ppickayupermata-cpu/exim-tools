-- Opsional: tabel ini otomatis dibuat oleh API saat pertama kali dipanggil.
CREATE TABLE IF NOT EXISTS orders (
  id            BIGSERIAL PRIMARY KEY,
  po_buyer      TEXT NOT NULL,
  buyer         TEXT NOT NULL DEFAULT '',
  so_sap        TEXT NOT NULL,
  qty           INTEGER NOT NULL CHECK (qty >= 0),
  month         TEXT NOT NULL,              -- format YYYY-MM
  sheet         TEXT NOT NULL DEFAULT '',
  seq           INTEGER NOT NULL DEFAULT 0, -- urutan baris di file
  wh_qty        INTEGER NOT NULL DEFAULT 0 CHECK (wh_qty >= 0),
  wh_updated_at TIMESTAMPTZ,
  wh_by         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (po_buyer, so_sap)
);
CREATE INDEX IF NOT EXISTS orders_month_idx ON orders (month, seq);
CREATE TABLE IF NOT EXISTS logs (
  id     TEXT PRIMARY KEY,
  at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  type   TEXT,
  actor  TEXT,
  detail TEXT
);
