import React, { useState } from 'react'
import { BookOpen, CalendarDays, ChevronRight, Plus, LockKeyhole } from 'lucide-react'
import { Dialog, api, nameOf, term } from './shared'
import { academicConditions, approvedBefore } from '../domain/academic.js'
import Graduation from './Graduation'
import Records from './Records'

function currentTerm() {
  const date = new Date()
  return date.getFullYear()*2 + Number(date.getMonth()>=6)
}
export default function Dashboard({ d, u, go, edit, targets, refresh, catalog }) {
  const [filter, setFilter] = useState('Todas'),
    [showHistory, setShowHistory] = useState(false)
  const done = new Set(
    d.history.filter((h) => h.result === 'approved').map((h) => h.subjectId),
  )
  const [viewTerm,setViewTerm] = useState(currentTerm())
  const prior = approvedBefore(d.history, viewTerm)
  const ongoing = new Set(d.history.filter(h=>h.term===viewTerm && h.result==='ongoing').map(h=>h.subjectId))
  const concurrent = new Set(d.plans.map(p=>d.offers.find(o=>o.id===p.offerId)).filter(o=>o?.term===viewTerm).map(o=>o.subjectId))
  const getMissing = (s) =>
    d.requirements
      .filter((r) => r.subjectId === s.id && !prior.has(r.requiredId))
      .map((r) => nameOf(d, 'subjects', r.requiredId)).concat(academicConditions(s, d.subjects, prior, concurrent))
  const status = (s) =>
    prior.has(s.id)
      ? 'Concluída'
      : ongoing.has(s.id) ? 'Em curso' : getMissing(s).length
        ? 'Bloqueada'
        : 'Disponível'
  const required = d.subjects.filter(s => s.curriculum?.kind !== "Optativa")
  const availableTerms = [...new Set([currentTerm(), ...[...d.offers,...d.history,...(d.timetables || [])].map(o=>o.term)])].sort()
  const electiveHours = d.subjects.filter(s=>done.has(s.id) && s.curriculum?.kind==='Optativa').reduce((n,s)=>n+s.hours,0)
  const recordedHours = d.subjects.filter(s=>done.has(s.id) && /atividades.*complementares/i.test(s.name)).reduce((n,s)=>n+s.hours,0)
  const [hoursError,setHoursError] = useState('')
  async function saveHours(e) {
    e.preventDefault()
    try {
      await api('/complementary-hours','PUT',{hours:Number(new FormData(e.currentTarget).get('hours'))})
      await refresh()
      setHoursError('Horas salvas.')
    } catch (error) { setHoursError(error.message) }
  }
  const passed = required.filter(s => done.has(s.id)).length
  const pct = Math.round((passed / (required.length || 1)) * 100)
  return (
    <>
      <div className="heading">
        <div>
          <h1>Minha graduação</h1>
          <p>
            {d.courses[0]?.name} <span> / </span> {d.matrices[0]?.name}
          </p>
        </div>
        <button onClick={() => edit('history', {})}>
          <Plus size={16} /> Registrar resultado
        </button>
      </div>
      <Graduation data={d} user={u} first={currentTerm()} targets={targets} catalog={catalog}/>
      <section className="progress-summary" aria-label="Progresso do curso">
        <h2>Disciplinas obrigatórias concluídas</h2>
        <strong>{pct}%</strong>
        <progress aria-label="Percentual concluído" max="100" value={pct} />
        <p>{passed} de {required.length} componentes obrigatórios concluídos</p>
        {targets && <><p>Horas optativas aprovadas · {electiveHours} de {targets.elective} h</p>
          <p>Horas complementares reconhecidas · {Math.max(recordedHours,u.complementaryHours || 0)} de {targets.complementary} h</p>
          <details><summary>Atualizar horas complementares</summary><form onSubmit={saveHours}><label>Total já reconhecido pela UFU (h)<input type="number" name="hours" min="0" max="9999" required defaultValue={u.complementaryHours || 0}/></label><button>Salvar horas</button></form><p role="status">{hoursError}</p></details>
        </>}
      </section>
      {d.plans.some(p=>p.review) && <p role="status">Há disciplinas no seu plano que precisam de revisão. <button onClick={()=>go('plan')}>Ver planejamento</button></p>}
      <div className="stats">
        {[
          [
            BookOpen,
            'Com requisitos cumpridos',
            d.subjects.filter((s) => status(s) === 'Disponível').length,
          ],
          [
            LockKeyhole,
            'Com pré-requisitos pendentes',
            d.subjects.filter((s) => status(s) === 'Bloqueada').length,
          ],
          [CalendarDays, 'Ofertas no seu plano', d.plans.length],
        ].map(([Icon, label, n]) => (
          <div key={label}>
            <i>
              <Icon size={20} />
            </i>
            <div>
              <strong>{n}</strong>
              <small>{label}</small>
            </div>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Matriz curricular</h2>
          <button className="quiet" onClick={() => setShowHistory(true)}>
            Ver histórico <ChevronRight size={15} />
          </button>
        </div>
        <div className="filters">
          <label>Situação no início do semestre<select value={viewTerm} onChange={e=>setViewTerm(+e.target.value)}>{availableTerms.map(t=><option key={t} value={t}>{term(t)}</option>)}</select></label>
          {['Todas', 'Disponível', 'Bloqueada', 'Concluída', 'Em curso'].map((f, i) => (
            <button
              className={filter === f ? 'selected' : ''}
              onClick={() => setFilter(f)}
              key={f}
            >
              {['Todas', 'Requisitos cumpridos', 'Bloqueadas', 'Concluídas', 'Em curso'][i]}
            </button>
          ))}
        </div>
        <div className="subjects">
          {d.subjects
            .filter((s) => filter === 'Todas' || status(s) === filter)
            .map((s) => (
              <div className="subject" key={s.id}>
                <i className="sub-icon">
                  <BookOpen size={18} />
                </i>
                <div className="grow">
                  <strong>{s.name}</strong>
                  <small>
                    {s.curriculum ? s.curriculum.officialCode : s.code} · {s.period ? s.period+'º período' : 'Sem período definido'} · {s.hours}h {s.curriculum?.kind}
                    {status(s) === 'Bloqueada'
                      ? ' · Requer ' + getMissing(s).join(', ')
                      : ''}
                  </small>
                  <small>{d.offers.some(o=>o.subjectId===s.id && o.term===viewTerm) ? 'Com oferta' : 'Sem oferta cadastrada'} em {term(viewTerm)}</small>
                </div>
                <b className={'badge ' + status(s)}>{status(s)==='Disponível'?'Requisitos cumpridos':status(s)}</b>
              </div>
            ))}
        </div>
        {!d.subjects.some(
          (s) => filter === 'Todas' || status(s) === filter,
        ) && <p className="empty">Nenhuma disciplina nesta seleção.</p>}
      </section>
      {showHistory && (
        <Dialog title="Meu histórico" onClose={() => setShowHistory(false)}>
          <Records
            kind="history"
            d={d}
            edit={(k, r) => {
              setShowHistory(false)
              edit(k, r)
            }}
          />
        </Dialog>
      )}
    </>
  )
}
