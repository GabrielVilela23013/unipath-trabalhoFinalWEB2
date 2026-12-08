import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, CalendarDays, ChevronRight, LayoutDashboard, LogOut, SlidersHorizontal, Menu, Compass } from 'lucide-react'
import { Logo, Dialog, RecordForm, api, titles } from './shared'
import Catalog from './Catalog'
import Login from './Login'
import Planner from './Planner'
import Dashboard from './Dashboard'
import Admin from './Admin'
import './style.css'

function App() {
  const [state, setState] = useState(null),
    [loading, setLoading] = useState(true),
    [fatal, setFatal] = useState(''),
    [page, setPage] = useState('dashboard'),
    [form, setForm] = useState(null),
    [message, setMessage] = useState(''),
    [menu, setMenu] = useState(false)
  async function refresh() {
    try {
      const next = await api('/state')
      setState(next)
      setFatal('')
    } catch (e) {
      if (e.status !== 401) throw e
      setState(null)
      setForm(null)
      setPage('dashboard')
      setMenu(false)
      setMessage('')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    refresh().catch((e) => setFatal(e.message))
  }, [])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => setMessage(''), 3500)
      return () => clearTimeout(id)
    }
  }, [message])
  if (loading)
    return (
      <main className="loading">
        <Logo />
        Carregando…
      </main>
    )
  if (fatal)
    return (
      <main className="loading">
        <Logo />
        <p role="alert">{fatal}</p>
        <button onClick={() => location.reload()}>Tentar novamente</button>
      </main>
    )
  if (!state) return <Login refresh={refresh} />
  const { user: u, data: d } = state,
    isAdmin = u.role === 'admin'
  const active = page === 'catalog' ? page : isAdmin ? 'admin' : page
  const nav = isAdmin
    ? [['admin', 'Administração', SlidersHorizontal]]
    : [
        ['dashboard', 'Minha graduação', LayoutDashboard],
        ['plan', 'Planejamento', CalendarDays],
      ]
  if (state.catalog?.length) nav.push(['catalog', isAdmin ? 'Matrizes da UFU' : 'Minha matriz', BookOpen])
  const current = nav.find((n) => n[0] === active)?.[1]
  const edit = (kind, row, del = false) => setForm({ kind, row, del })
  async function save(kind, row, fields) {
    await api(
      '/records/' + kind + (row.id ? '/' + row.id : ''),
      row.id ? 'PUT' : 'POST',
      fields,
    )
    await refresh()
    setMessage('Registro salvo.')
  }
  async function remove() {
    try {
      await api('/records/' + form.kind + '/' + form.row.id, 'DELETE')
      await refresh()
      setForm(null)
      setMessage('Registro excluído.')
    } catch (e) {
      setForm({ ...form, error: e.message })
    }
  }
  async function logout() {
    try {
      await api('/logout', 'POST')
      setState(null)
      setPage('dashboard')
      setMenu(false)
      setForm(null)
    } catch (e) {
      setMessage(e.message)
    }
  }
  return (
    <div className="shell">
      <aside className={menu ? 'open' : ''}>
        <Logo />
        <small className="nav-label">ESPAÇO ACADÊMICO</small>
        <nav>
          {nav.map(([k, n, Icon]) => (
            <button
              className={active === k ? 'active' : ''}
              key={k}
              onClick={() => {
                setPage(k)
                setMenu(false)
              }}
            >
              <Icon size={18} />
              {n}
            </button>
          ))}
        </nav>
        <div className="profile">
          <b>
            {u.name
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('')}
          </b>
          <div>
            <strong>{u.name}</strong>
            <small>{isAdmin ? 'Administrador' : 'Estudante'}</small>
          </div>
          <button aria-label="Sair" className="icon" onClick={logout}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <button
            className="mobile icon"
            aria-label="Menu"
            onClick={() => setMenu(!menu)}
          >
            <Menu size={20} />
          </button>
          <Compass size={16} /> UniPath <ChevronRight size={13} />{' '}
          <strong>{current}</strong>
        </header>
        <main className="content">
          {active === 'catalog' ? <Catalog catalog={state.catalog} admin={isAdmin}/> : isAdmin ? (
            <Admin d={d} edit={edit} />
          ) : page === 'plan' ? (
            <Planner d={d} u={u} save={save} edit={edit} />
          ) : (
            <Dashboard catalog={state.catalog?.[0]} targets={state.catalog?.[0]?.targets} refresh={refresh} d={d} u={u} go={setPage} edit={edit} />
          )}
        </main>
      </div>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {form &&
        (form.del ? (
          <Dialog title="Excluir registro?" onClose={() => setForm(null)}>
            <p>
              Confirme a exclusão deste registro de{' '}
              {titles[form.kind].toLowerCase()}.
            </p>
            {form.error && <p role="alert">{form.error}</p>}
            <div className="actions">
              <button onClick={() => setForm(null)}>Cancelar</button>
              <button className="danger" onClick={remove}>
                Excluir
              </button>
            </div>
          </Dialog>
        ) : (
          <RecordForm
            kind={form.kind}
            row={form.row}
            data={d}
            student={!isAdmin}
            onClose={() => setForm(null)}
            onSave={(fields) => save(form.kind, form.row, fields)}
          />
        ))}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
