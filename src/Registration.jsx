import React, { useEffect, useState } from 'react'
import { api, PasswordField } from './shared'

export default function Registration({ onBack, refresh }) {
  const today = new Date()
  const [year, setYear] = useState(String(today.getFullYear()))
  const [half, setHalf] = useState(today.getMonth() < 6 ? 1 : 2)
  const [courseId, setCourseId] = useState('')
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const admissionTerm = Number(year) * 2 + half - 1
  const validYear = /^2[01]\d{2}$/.test(year)

  useEffect(() => {
    let active = true
    setError('')
    setList(null)
    if (validYear) api('/registration/courses?term=' + admissionTerm)
      .then(courses => { if (active) setList({ term:admissionTerm, courses }) })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [admissionTerm, validYear])
  const courses = list?.term === admissionTerm ? list.courses : []
  const choice = courses.find(c=>c.id===Number(courseId))

  async function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      await api('/register', 'POST', { ...fields, courseId:Number(courseId), admissionTerm })
      await refresh()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <>
    <h1>Cadastro de estudante</h1>
    <form className="form" onSubmit={submit}>
      <label>Nome completo<input name="name" autoComplete="name" required maxLength={120}/></label>
      <label>E-mail<input name="email" autoComplete="email" type="email" required maxLength={120}/></label>
      <PasswordField label="Senha (mínimo de 8 caracteres)" name="password" autoComplete="new-password" required minLength={8}/>
      <label>Ano de ingresso<input type="number" value={year} onChange={e=>setYear(e.target.value)} min="2000" max="2199" required/></label>
      <label>Semestre de ingresso<select value={half} onChange={e=>setHalf(Number(e.target.value))}><option value="1">1º semestre</option><option value="2">2º semestre</option></select></label>
      <label>Curso em Monte Carmelo<select value={courseId} onChange={e=>setCourseId(e.target.value)} required>
        <option value="">Selecione seu curso</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      {choice && <p aria-live="polite">{choice.matrix ? 'Sua matriz: '+choice.matrix.name : 'Ainda não há matriz cadastrada para esse semestre de ingresso.'}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || !choice?.matrix}>Criar conta e entrar</button>
      <button type="button" onClick={onBack}>Voltar ao login</button>
    </form>
  </>
}
