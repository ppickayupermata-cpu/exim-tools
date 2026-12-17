import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { currentMonth, todayISO } from '../lib/format.js'
import { ROLES } from '../config.js'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const KEY = 'kaca.month'
const readMonth = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

// Data disimpan di database server, jadi PPIC, Warehouse, dan Read Only melihat data yang sama.
// Data dimuat ulang tiap 15 detik dan setiap tab dibuka kembali.
export function AppProvider({ user, token, onUnauthorized, children }) {
  const [data, setData] = useState({ orders: [], logs: [], archive: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [month, setMonthState] = useState(readMonth() || currentMonth())
  const [toasts, setToasts] = useState([])
  const seq = useRef(0) // hanya hasil request terbaru yang dipakai
  const role = ROLES[user.role]
  const unauth = useRef(onUnauthorized)
  unauth.current = onUnauthorized // supaya polling tidak diulang dari awal tiap App dirender

  const fail = useCallback((e) => (e.status === 401 ? unauth.current() : setError(e.message || 'Terjadi kesalahan.')), [])

  const refresh = useCallback(async () => {
    const my = ++seq.current
    try {
      const d = await api('/api/data', { token })
      if (my === seq.current) {
        setData(d)
        setError('')
      }
    } catch (e) {
      fail(e.status ? e : new Error('Tidak bisa terhubung ke server.'))
    } finally {
      setLoading(false)
    }
  }, [token, fail])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 15000)
    const onVis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh])

  const toast = useCallback((message, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])

  // kirim aksi ke server. Mengembalikan { ok, data } atau { ok:false, error, status, data }
  const act = useCallback(
    async (action, payload = {}) => {
      try {
        const d = await api('/api/act', { token, body: { action, ...payload } })
        return { ok: true, data: d }
      } catch (e) {
        if (e.status === 401) unauth.current()
        return { ok: false, error: e.status ? e.message : 'Tidak bisa terhubung ke server.', status: e.status, data: e.data }
      }
    },
    [token],
  )

  const patchOrder = (order) => {
    seq.current++ // abaikan data lama yang masih di perjalanan
    setData((d) => ({ ...d, orders: d.orders.map((o) => (o.id === order.id ? { ...o, ...order } : o)) }))
  }

  // ---- aksi ----
  const setWh = async (id, mode, qty) => {
    const r = await act('setWh', { id, mode, qty })
    if (r.ok) {
      patchOrder(r.data.order)
      return { ok: true, order: r.data.order }
    }
    if (r.status === 409 && r.data?.code === 'OVER') {
      patchOrder(r.data.order)
      return { over: { order: r.data.order, attempted: r.data.attempted, cap: r.data.cap } }
    }
    return { error: r.error }
  }
  const setBroken = async (id, qty, date, note) => {
    const r = await act('setBroken', { id, qty, date, note })
    if (r.ok) {
      patchOrder(r.data.order)
      return { ok: true }
    }
    return { error: r.error }
  }
  const moveBroken = async (id, from, qty, date, note) => {
    const r = await act('moveBroken', { id, from, qty, date, note })
    if (r.ok) {
      patchOrder(r.data.order)
      return { ok: true }
    }
    return { error: r.error }
  }
  const noteBroken = async (id, stage, date, note) => {
    const r = await act('noteBroken', { id, stage, date, note })
    if (r.ok) {
      patchOrder(r.data.order)
      return { ok: true }
    }
    return { error: r.error }
  }
  const downloadTemplate = async (kind) => {
    const r = await act('getTemplate', { kind })
    if (!r.ok) return { error: r.error }
    const bin = atob(r.data.b64)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const a = document.createElement('a')
    a.href = url
    a.download = r.data.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    return { ok: true }
  }
  const getRinci = async (t) => {
    const r = await act('getRinci', { t })
    return r.ok ? { ok: true, po: r.data.po, so: r.data.so, rows: r.data.rows } : { error: r.error }
  }
  const setRinciWh = async (id, mode, qty) => {
    const r = await act('setRinciWh', { id, mode, qty })
    if (r.ok) return { ok: true, row: r.data.row }
    return { error: r.error, row: r.data?.row }
  }
  const importRinci = async (rows) => {
    const r = await act('importRinci', { rows })
    return r.ok ? { ok: true, ...r.data } : { error: r.error }
  }
  const importRows = async (rows, fileName) => {
    const r = await act('importRows', { rows, fileName })
    if (r.ok) await refresh()
    return r
  }
  const updateOrder = async (id, fields) => {
    const r = await act('updateOrder', { id, fields })
    if (r.ok) patchOrder(r.data.order)
    return r
  }
  const addOrder = async (fields) => {
    const r = await act('addOrder', { fields })
    if (r.ok) await refresh()
    return r
  }
  const removeOrders = async (ids, reason) => {
    const r = await act('removeOrders', { ids, reason })
    await refresh()
    return r
  }
  const removeMonth = async (m) => {
    const r = await act('removeMonth', { month: m })
    await refresh()
    return r
  }
  const deleteRinci = async (payload) => {
    const r = await act('deleteRinci', payload)
    await refresh()
    return r
  }
  const removeLogs = async (ids) => {
    const r = await act('removeLogs', { ids })
    await refresh()
    return r
  }

  const months = useMemo(() => {
    const m = new Map()
    for (const o of data.orders) {
      const x = m.get(o.month) || { month: o.month, orders: 0, qty: 0 }
      x.orders++
      x.qty += o.qty
      m.set(o.month, x)
    }
    // bulan yang semua PO-nya sudah dihapus tetap muncul bila masih punya arsip Return Revisi
    for (const a of data.archive || []) if (!m.has(a.month)) m.set(a.month, { month: a.month, orders: 0, qty: 0 })
    return [...m.values()].sort((a, b) => a.month.localeCompare(b.month))
  }, [data.orders, data.archive])

  // jika bulan terpilih belum punya data, pindah ke bulan terdekat yang ada datanya
  const effectiveMonth = useMemo(() => {
    if (!months.length || months.some((x) => x.month === month)) return month
    return (months.find((x) => x.month >= month) || months[months.length - 1]).month
  }, [months, month])

  const setMonth = useCallback((m) => {
    setMonthState(m)
    try {
      localStorage.setItem(KEY, m)
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, [])

  const value = {
    user, role,
    orders: data.orders, logs: data.logs, archive: data.archive || [], loading, error, clearError: () => setError(''), refresh,
    months, month: effectiveMonth, setMonth,
    toasts, toast,
    setWh, setBroken, moveBroken, noteBroken, downloadTemplate, getRinci, setRinciWh, importRinci, importRows, updateOrder, addOrder, removeOrders, removeMonth, removeLogs, deleteRinci,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
