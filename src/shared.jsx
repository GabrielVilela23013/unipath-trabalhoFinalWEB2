import React, { useEffect, useRef, useId, useState } from 'react'
import { Route, X, ArrowUpRight, Eye, EyeOff } from 'lucide-react'
export function PasswordField({label = 'Senha', ...props}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = visible ? 'Ocultar senha' : 'Mostrar senha'
  const Icon = visible ? EyeOff : Eye
  return <div><label htmlFor={id}>{label}</label><div className="password-control">
    <input {...props} id={id} type={visible ? 'text' : 'password'}/>
    <button type="button" aria-controls={id} aria-label={action} title={action} onClick={()=>setVisible(!visible)}><Icon size={19} aria-hidden="true"/></button>
  </div></div>
}
export const days = [
  '',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
]
export const term = (t) => Math.floor(t / 2) + '/' + ((t % 2) + 1)
export const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') +
  ':' +
  String(t % 60).padStart(2, '0')
export async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const data = res.status === 204 ? null : await res.json()
  if (!res.ok)
    throw Object.assign(new Error(data?.error || 'Falha ao conectar.'), {
      status: res.status,
    })
  return data
}
export function Logo() {
  return (
    <div className="logo">
      <i>
        <Route size={25} />
      </i>
      UniPath
    </div>
  )
}
export function Dialog({ title, onClose, children }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={onClose}>
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label="Fechar" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export const titles = {
  courses: 'Cursos',
  timetables: 'Publicação dos horários',
  matrices: 'Matrizes',
  subjects: 'Disciplinas',
  requirements: 'Pré-requisitos',
  offers: 'Ofertas e horários',
  users: 'Usuários',
  history: 'Histórico',
  plans: 'Planejamentos',
}
const defs = {
  courses: ['name'],
  timetables: ['courseId','term','status'],
  matrices: ['name', 'courseId','effectiveFrom','effectiveUntil'],
  subjects: ['name', 'code', 'matrixId', 'period', 'hours'],
  requirements: ['subjectId', 'requiredId'],
  offers: ['subjectId', 'term', 'day', 'start', 'end'],
  users: ['name', 'email', 'role', 'matrixId', 'password'],
  history: ['userId', 'subjectId', 'term', 'result'],
  plans: ['userId', 'offerId'],
}
const labels = {
  effectiveFrom: 'Vigente para ingressos a partir de',
  effectiveUntil: 'Último ingresso atendido',
  name: 'Nome',
  courseId: 'Curso',
  matrixId: 'Matriz',
  code: 'Código',
  period: 'Período recomendado',
  hours: 'Carga horária (h)',
  subjectId: 'Disciplina',
  requiredId: 'Pré-requisito',
  term: 'Semestre',
  day: 'Dia da semana',
  start: 'Início',
  end: 'Fim',
  email: 'E-mail',
  role: 'Perfil',
  password: 'Senha',
  userId: 'Estudante',
  offerId: 'Oferta',
  result: 'Resultado',
  status: 'Situação do quadro',
}
const refs = {
  courseId: 'courses',
  matrixId: 'matrices',
  subjectId: 'subjects',
  requiredId: 'subjects',
  userId: 'users',
  offerId: 'offers',
}
export const nameOf = (data, k, id) =>
  data[k].find((x) => x.id === id)?.name || '—'
export const meetingLabel = m => days[m.day] + ' ' + clock(m.start) + '–' + clock(m.end)
export const scheduleLabel = o => [o,...(o.extraMeetings || [])].map(meetingLabel).join(' · ')
export function describe(d, k, v) {
  if (k === 'offerId') {
    const o = d.offers.find((x) => x.id === v)
    return o
      ? nameOf(d, 'subjects', o.subjectId) +
          ' · ' +
          term(o.term) +
          ' · ' +
          scheduleLabel(o)
      : '—'
  }
  if (refs[k]) return nameOf(d, refs[k], v)
  if (['term','effectiveFrom','effectiveUntil'].includes(k)) return v == null ? '—' : term(v)
  if (k === 'start' || k === 'end') return clock(v)
  if (k === 'day') return days[v]
  return (
    {
      admin: 'Administrador',
      student: 'Estudante',
      ongoing: 'Em curso', partial:'Parcial', complete:'Completo',
      approved: 'Aprovação',
      failed: 'Reprovação',
    }[v] || v
  )
}
export function RecordForm({
  kind,
  row = {},
  data,
  onSave,
  onClose,
  student = false,
}) {
  const [error, setError] = React.useState(''),
    [busy, setBusy] = React.useState(false)
  const [extra, setExtra] = useState(row.extraMeetings || [])
  function changeMeeting(index,key,value) {
    setExtra(extra.map((m,i)=>i===index ? {...m,[key]:value} : m))
  }
  const keys = defs[kind].filter((k) => !(student && k === 'userId'))
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    for (const k of keys) {
      if (['term','effectiveFrom','effectiveUntil'].includes(k)) {
        if (!fields[k]) { fields[k]=null; continue }
        const [y, h] = fields[k].split('/').map(Number)
        fields[k] = y * 2 + h - 1
      } else if (k === 'start' || k === 'end') {
        const [h, m] = fields[k].split(':').map(Number)
        fields[k] = h * 60 + m
      } else if (refs[k] || ['day', 'period', 'hours'].includes(k))
        fields[k] = fields[k] ? Number(fields[k]) : null
    }
    try {
      if (kind === 'offers') fields.extraMeetings = extra
      await onSave(fields)
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={(row.id ? 'Editar · ' : 'Novo registro · ') + titles[kind]}
      onClose={onClose}
    >
      <form onSubmit={submit} className="form">
        {keys.map((k) => {
          let options
          if (refs[k])
            options = data[refs[k]]
              .filter((x) => k !== 'userId' || x.role === 'student')
              .map((x) => [x.id, describe(data, k, x.id)])
          if (k === 'day') options = days.slice(1).map((v, i) => [i + 1, v])
          if (k === 'role')
            options = [
              ['student', 'Estudante'],
              ['admin', 'Administrador'],
            ]
          if (k==='status') options=[['partial','Parcial'],['complete','Completo']]
          if (k === 'result')
            options = [
              ['approved', 'Aprovação'],
              ['failed', 'Reprovação'],
              ['ongoing', 'Em curso'],
            ]
          const optional =
            ['effectiveFrom','effectiveUntil'].includes(k) || (kind === 'users' && k === 'matrixId') ||
            (row.id && k === 'password')
          let val = row[k] ?? ''
          if (k === 'password') return <PasswordField key={k} label={optional ? 'Senha (opcional)' : 'Senha'} name={k} required={!optional} minLength={8} autoComplete="new-password"/>
          if (['effectiveFrom','effectiveUntil'].includes(k) && val) val=term(val)
          if (k === 'term') val = term(val || 4053)
          if (k === 'start' || k === 'end')
            val = clock(val || (k === 'start' ? 480 : 600))
          return (
            <label key={k}>
              {labels[k]}
              {optional ? ' (opcional)' : ''}
              {options ? (
                <select name={k} required={!optional} defaultValue={val}>
                  <option value="">Selecione</option>
                  {options.map(([v, n]) => (
                    <option key={v} value={v}>
                      {n}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={k}
                  required={!optional}
                  defaultValue={val}
                  type={
                    k === 'email'
                        ? 'email'
                        : ['period', 'hours'].includes(k)
                          ? 'number'
                          : ['start', 'end'].includes(k)
                            ? 'time'
                            : 'text'
                  }
                  pattern={['term','effectiveFrom','effectiveUntil'].includes(k) ? '(20|21)[0-9]{2}/[12]' : undefined}
                  title={
                    k === 'term'
                      ? 'Use ano/semestre, por exemplo 2026/2'
                      : undefined
                  }
                />
              )}
            </label>
          )
        })}
        {kind === 'offers' && <fieldset><legend>Outros encontros da mesma turma</legend>{extra.map((m,i)=><div key={i} className="meeting-row">
          <label>Dia<select value={m.day} onChange={e=>changeMeeting(i,'day',+e.target.value)}>{days.slice(1).map((day,j)=><option key={day} value={j+1}>{day}</option>)}</select></label>
          {['start','end'].map(k=><label key={k}>{labels[k]}<input required type="time" value={Number.isFinite(m[k])?clock(m[k]):''} onChange={e=>{
            const [h,min]=e.target.value.split(':').map(Number)
            changeMeeting(i,k,h*60+min)
          }}/></label>)}
          <button type="button" onClick={()=>setExtra(extra.filter((_,j)=>j!==i))}>Remover encontro</button>
        </div>)}<button type="button" onClick={()=>setExtra([...extra,{day:1,start:480,end:540}])}>Adicionar encontro</button></fieldset>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Salvar registro <ArrowUpRight size={16} />
        </button>
      </form>
    </Dialog>
  )
}
export { defs, labels }
