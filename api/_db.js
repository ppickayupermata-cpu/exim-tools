import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
export const sql = url ? neon(url) : null

let ready
export function ensureSchema() {
  if (!sql) throw new Error('DATABASE_URL belum diatur')
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS orders (
        id BIGSERIAL PRIMARY KEY,
        po_buyer TEXT NOT NULL,
        buyer TEXT NOT NULL DEFAULT '',
        so_sap TEXT NOT NULL,
        qty INTEGER NOT NULL CHECK (qty >= 0),
        month TEXT NOT NULL,
        sheet TEXT NOT NULL DEFAULT '',
        seq INTEGER NOT NULL DEFAULT 0,
        wh_qty INTEGER NOT NULL DEFAULT 0 CHECK (wh_qty >= 0),
        wh_updated_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (po_buyer, so_sap)
      )`
      await sql`CREATE INDEX IF NOT EXISTS orders_month_idx ON orders (month, seq)`
    })().catch((e) => {
      ready = undefined
      throw e
    })
  }
  return ready
}

// Bungkus handler: pastikan skema ada, tangkap error jadi JSON
export function route(handler) {
  return async (req, res) => {
    try {
      await ensureSchema()
      await handler(req, res)
    } catch (e) {
      console.error(e)
      res.status(500).json({ error: e.message || 'Terjadi kesalahan di server' })
    }
  }
}

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
