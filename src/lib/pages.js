const reload = () => {
  if (sessionStorage.getItem('kaca_chunk_reload')) return
  sessionStorage.setItem('kaca_chunk_reload', '1')
  window.location.reload()
}

const guard = (load) => () =>
  load().then(
    (m) => {
      sessionStorage.removeItem('kaca_chunk_reload')
      return m
    },
    (e) => {
      reload()
      throw e
    },
  )

export const loaders = {
  dashboard: guard(() => import('../pages/Dashboard.jsx')),
  data: guard(() => import('../pages/Orders.jsx')),
  inputWh: guard(() => import('../pages/InputWH.jsx')),
  revisi: guard(() => import('../pages/RevisiWH.jsx')),
  upload: guard(() => {
    import('xlsx').catch(() => {})
    return import('../pages/Upload.jsx')
  }),
  edit: guard(() => import('../pages/EditData.jsx')),
  hapus: guard(() => import('../pages/DeleteData.jsx')),
  riwayat: guard(() => import('../pages/Riwayat.jsx')),
  rinci: guard(() => import('../pages/Rinci.jsx')),
}

const keyByPath = {
  '': 'dashboard',
  data: 'data',
  'input-wh': 'inputWh',
  revisi: 'revisi',
  upload: 'upload',
  edit: 'edit',
  hapus: 'hapus',
  riwayat: 'riwayat',
}

export const prefetchPath = (path) => {
  const key = keyByPath[path]
  if (key) loaders[key]().catch(() => {})
}

const slowConnection = () => {
  const c = navigator.connection
  return Boolean(c && (c.saveData || /^(slow-2g|2g|3g)$/.test(c.effectiveType || '')))
}

export function prefetchIdle(paths) {
  if (slowConnection()) return () => {}
  let stop = false
  let timer
  const queue = paths.filter((p) => keyByPath[p] && p !== 'upload')
  const next = () => {
    if (stop || !queue.length) return
    prefetchPath(queue.shift())
    timer = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(next) : next()), 1500)
  }
  timer = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(next) : next()), 2500)
  return () => {
    stop = true
    clearTimeout(timer)
  }
}
