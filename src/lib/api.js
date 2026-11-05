// Pemanggil API server. Semua request membawa token login.
export async function api(path, { token, body } = {}) {
  const r = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new Error(d.error || (r.status === 404 ? 'API tidak ditemukan. Jalankan dengan npm run dev atau deploy ke Vercel.' : `Permintaan gagal (${r.status})`))
    e.status = r.status
    e.data = d
    throw e
  }
  return d
}
