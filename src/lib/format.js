export const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

export function monthLabel(ym) {
  if (!ym) return ''
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS_ID[m - 1]} ${y}`
}

export function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const nf = new Intl.NumberFormat('id-ID')
export const num = (n) => nf.format(Number(n) || 0)

// Status berdasarkan qty WH: close (hijau) bila sama dengan QTY, selain itu abu-abu
export function statusOf(o) {
  if (o.wh_qty > o.qty) return 'over' // mis. QTY di Excel diturunkan setelah WH diinput
  if (o.qty > 0 && o.wh_qty === o.qty) return 'close'
  if (o.wh_qty > 0) return 'partial'
  return 'empty'
}

export const STATUS_LABEL = { close: 'Close', partial: 'Sebagian', empty: 'Belum diisi', over: 'Melebihi QTY' }

export function pct(a, b) {
  if (!b) return 0
  return Math.min(100, Math.round((a / b) * 100))
}

export function timeAgo(iso) {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

// ---------- Jadwal & keterlambatan ----------
const TZ = 'Asia/Jakarta'
export const isoDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }) // 'YYYY-MM-DD' waktu Jakarta
export const todayISO = () => isoDay(Date.now())

// selisih hari a - b (keduanya 'YYYY-MM-DD')
export function dayDiff(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000)
}

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export function fmtDate(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${SHORT[m - 1]} ${y}`
}

/**
 * Keterangan di bawah status. Qty WH belum penuh dan hari ini melewati SCHEDULE ABE -> "Telat N hari" (merah).
 * Mengembalikan { text, tone } dengan tone: late | warn | ok | muted
 */
export function scheduleNote(o, today = todayISO()) {
  const st = statusOf(o)
  if (st === 'over') return { text: 'WH melebihi QTY', tone: 'warn' }
  if (st === 'close') {
    if (!o.sched || !o.wh_updated_at) return { text: 'Selesai', tone: 'ok' }
    const late = dayDiff(isoDay(o.wh_updated_at), o.sched)
    return late > 0 ? { text: `Selesai, telat ${late} hari`, tone: 'muted' } : { text: `Selesai ${isoDay(o.wh_updated_at)}`, tone: 'ok' }
  }
  if (!o.sched) return { text: 'Belum ada jadwal', tone: 'muted' }
  const late = dayDiff(today, o.sched)
  if (late > 0) return { text: `Telat ${late} hari`, tone: 'late' }
  if (late === 0) return { text: 'Jadwal hari ini', tone: 'warn' }
  return { text: `${-late} hari lagi`, tone: 'muted' }
}
export const isLate = (o, today) => scheduleNote(o, today).tone === 'late'

// Daftar bulan untuk pilihan (rentang tetap + bulan yang sudah ada datanya)
export function monthChoices(extra = []) {
  const set = new Set(extra.filter(Boolean))
  for (let y = 2025; y <= 2027; y++) for (let m = 1; m <= 12; m++) set.add(`${y}-${String(m).padStart(2, '0')}`)
  return [...set].sort()
}
