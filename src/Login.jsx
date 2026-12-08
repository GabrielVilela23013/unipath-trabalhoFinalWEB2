import React, { useState } from 'react'
import { ArrowRight, UserRound, ShieldCheck } from 'lucide-react'
import { Logo, PasswordField, api } from './shared'
import Registration from './Registration'

export default function Login({ refresh }) {
  const [register,setRegister]=useState(false)
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  function fill(account) {
    setEmail(account + '@unipath.local')
    setPassword('UniPath2026!')
    setError('')
  }
  async function enter(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/login', 'POST', { email, password })
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <header className="login-header">
        <Logo />
        <span>Planejamento acadêmico</span>
      </header>
      <section className="login-side">
        <div className="login-form">
          <>{register ? <Registration refresh={refresh} onBack={()=>setRegister(false)}/> : <>
          <h1>Acesso ao sistema</h1>
          <p>Informe seu e-mail e sua senha.</p>
          <form className="form" onSubmit={enter}>
            <label>
              E-mail
              <input
                type="email"
                autoComplete="username"
                placeholder="Seu e-mail"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
              <PasswordField
                autoComplete="current-password"
                placeholder="Sua senha"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Entrar <ArrowRight size={17} />
            </button>
          </form>
          <button className="signup-link" onClick={()=>setRegister(true)}>Criar conta de estudante</button>
          <div className="demo">
            <small>Preencher acesso de demonstração</small>
            <div>
              <button onClick={() => fill('ana')}>
                <UserRound size={15} /> Estudante
              </button>
              <button onClick={() => fill('admin')}>
                <ShieldCheck size={15} /> Administrador
              </button>
            </div>
          </div>
          </>}</>
        </div>
      </section>
    </main>
  )
}
