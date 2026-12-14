import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider } from './components/AppContext.jsx'
import Layout from './components/Layout.jsx'
import Login from './components/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Orders from './pages/Orders.jsx'
import InputWH from './pages/InputWH.jsx'
import RevisiWH from './pages/RevisiWH.jsx'
import Upload from './pages/Upload.jsx'
import DeleteData from './pages/DeleteData.jsx'
import EditData from './pages/EditData.jsx'
import Riwayat from './pages/Riwayat.jsx'
import Rinci from './pages/Rinci.jsx'

export default function App() {
  const [user, setUserState] = useState(() => {
    try {
      const u = JSON.parse(sessionStorage.getItem('kaca_user'))
      if (u?.token) return u
      // tab baru (mis. Data Rinci): ambil sesi yang dititipkan tab asal (berlaku <= 60 detik, langsung dihapus)
      const h = JSON.parse(localStorage.getItem('kaca_handoff'))
      localStorage.removeItem('kaca_handoff')
      if (h?.user?.token && Date.now() - h.at < 60000) {
        sessionStorage.setItem('kaca_user', JSON.stringify(h.user))
        return h.user
      }
      return null
    } catch {
      return null
    }
  })
  const [notice, setNotice] = useState('')
  const setUser = (u, n = '') => {
    u ? sessionStorage.setItem('kaca_user', JSON.stringify(u)) : sessionStorage.removeItem('kaca_user')
    setUserState(u)
    setNotice(n)
  }

  if (!user) return <Login onLogin={(u) => setUser(u)} notice={notice} />
  return (
    <AppProvider key={user.username} user={user} token={user.token} onUnauthorized={() => setUser(null, 'Sesi habis. Silakan login lagi.')}>
      <Routes>
        <Route element={<Layout onLogout={() => setUser(null)} />}>
          <Route index element={<Navigate to="/kaca" replace />} />
          <Route path="kaca">
            <Route index element={<Dashboard />} />
            <Route path="data" element={<Orders />} />
            <Route path="input-wh" element={<InputWH />} />
            <Route path="revisi" element={<RevisiWH />} />
            <Route path="upload" element={<Upload />} />
            <Route path="edit" element={<EditData />} />
            <Route path="hapus" element={<DeleteData />} />
            <Route path="riwayat" element={<Riwayat />} />
            <Route path="rinci" element={<Rinci />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppProvider>
  )
}
