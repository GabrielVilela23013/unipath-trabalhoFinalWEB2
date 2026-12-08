import { approvedBefore, timetableStatus } from '../domain/academic.js'
import React, { useState, useEffect } from 'react'
import { CalendarDays, Plus, GitBranch, Trash2, Flag } from 'lucide-react'
import { api, describe, scheduleLabel, nameOf, term } from './shared'

function ScenarioChanges({result, data}) {
  function approvals(projection) {
    return new Map(projection.terms.flatMap(t=>t.items.filter(i=>i.result==='approved').map(i=>[i.subjectId,t.term])))
  }
  const actual = approvals(result.scenario)
  const changed = [...approvals(result.baseline)].filter(([id,was])=>!actual.has(id) || actual.get(id)>was)
  if (!changed.length) return null
  return <section><h3>Impacto da simulação</h3><ul>{changed.map(([id,was])=>
    <li key={id}><strong>{nameOf(data,'subjects',id)}</strong> · {actual.has(id)
      ? 'A aprovação passou de '+term(was)+' para '+term(actual.get(id))+'.'
      : 'Antes prevista para '+term(was)+'. '+result.scenario.reasons[id]}</li>)}</ul></section>
}
export default function Planner({ d, u, save, edit }) {
  const semesterList = [...new Set([...d.offers,...d.history,...(d.timetables || [])].map(o=>o.term))].sort()
  const [semester, setSemester] = useState(semesterList[0] || 4053),
    [limit, setLimit] = useState(2),
    [outcomes, setOutcomes] = useState({}),
    [res, setRes] = useState(null),
    [error, setError] = useState(''),
    [sim, setSim] = useState(false)
  const [choice, setChoice] = useState('')
  useEffect(() => {
    let active = true
    setRes(null)
    setError('')
    api('/forecast', 'POST', { first: semester, limit, outcomes })
      .then((r) => {
        if (active) setRes(r)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [semester, limit, outcomes, d])
  const done = approvedBefore(d.history,semester)
  const selected = d.plans
    .map((p) => ({ ...d.offers.find((o) => o.id === p.offerId), planId: p.id, review:p.review }))
    .filter((o) => o.term === semester)
  const options = d.offers.filter(
    (o) =>
      o.term === semester &&
      !done.has(o.subjectId) &&
      !selected.some((x) => x.id === o.id),
  )
  async function add() {
    try {
      await save('plans', {}, { offerId: Number(choice) })
      setChoice('')
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <>
      <div className="heading">
        <div>
          <h1>Planejamento</h1>
          <p>Organize suas ofertas e compare os caminhos até a conclusão.</p>
        </div>
      </div>
      <div className="switch">
        <button
          className={!sim ? 'selected' : ''}
          onClick={() => setSim(false)}
        >
          <CalendarDays size={16} /> Meu plano
        </button>
        <button className={sim ? 'selected' : ''} onClick={() => setSim(true)}>
          <GitBranch size={16} /> Simulador
        </button>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>{sim ? 'Simular trajetória' : 'Plano do semestre'}</h2>
          <select
            aria-label="Semestre"
            value={semester}
            onChange={(e) => {
              setSemester(+e.target.value)
              setChoice('')
              setOutcomes({})
            }}
          >
            {(semesterList.length ? semesterList : [semester]).map((t) => (
              <option key={t} value={t}>
                {term(t)}
              </option>
            ))}
          </select>
        </div>
        <p>Publicação dos horários · {{none:'Sem dados',partial:'Parcial',complete:'Completa'}[timetableStatus(d.timetables,semester,d.offers.some(o=>o.term===semester))]}</p>
        {!sim ? (
          <>
            {d.subjects.some(s=>s.curriculum?.edition==='si:2022-2') && semester===4053 && <p>Horários de referência · <a href="https://facom.ufu.br/system/files/conteudo/publicar_essa_versao.pdf" target="_blank" rel="noreferrer">Quadro da FACOM de 2026/2</a></p>}
            <div className="add-offer">
              <label>
                Ofertas deste semestre
                <select
                  value={choice}
                  onChange={(e) => setChoice(e.target.value)}
                >
                  <option value="">Escolha uma disciplina</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {describe(d, 'offerId', o.id)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" disabled={!choice} onClick={add}>
                <Plus size={16} /> Adicionar
              </button>
            </div>
            {selected.map((o) => (
              <div key={o.id} className="subject">
                <i className="sub-icon">
                  <CalendarDays size={18} />
                </i>
                <div className="grow">
                  <strong>{nameOf(d, 'subjects', o.subjectId)}</strong>
                  <small>
                    {scheduleLabel(o)}
                  </small>
                  {o.review && <p><strong>Precisa de revisão</strong> · {o.review}</p>}
                </div>
                <button
                  className="icon"
                  aria-label="Remover do plano"
                  onClick={() => edit('plans', { id: o.planId }, true)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            {!selected.length && (
              <p className="empty">Seu plano está vazio neste semestre.</p>
            )}
          </>
        ) : (
          <>
            <p>
              Escolha os resultados esperados. A projeção prioriza suas ofertas
              planejadas e completa as vagas por ordem de cadastro, respeitando
              pré-requisitos e horários.
            </p>
            <label className="inline">
              Máximo de disciplinas por semestre
              <select value={limit} onChange={(e) => setLimit(+e.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            {d.subjects.some(s => s.curriculum) && <p>A projeção considera os componentes obrigatórios e as ofertas cadastradas. Optativas, equivalências, normas de estágio e demais exigências de integralização devem ser conferidas na matriz oficial.</p>}
            {res && (
              <>
                <div className="comparison">
                  {[
                    ['Previsão com aprovações', res.baseline],
                    ['Previsão neste cenário', res.scenario],
                  ].map(([t, r]) => (
                    <div key={t}>
                      <Flag size={19} />
                      <small>{t}</small>
                      <strong>
                        {r.finish ? term(r.finish) : 'Incompleta'}
                      </strong>
                    </div>
                  ))}
                </div>
                <ScenarioChanges result={res} data={d}/>
                {res.scenario.pending.length > 0 && (
                  <details><summary>Por que {res.scenario.pending.length} componente(s) ficaram pendentes?</summary><ul>
                    {res.scenario.pending.map(id=><li key={id}><strong>{nameOf(d,'subjects',id)}</strong> · {res.scenario.reasons[id]}</li>)}
                  </ul></details>
                )}
                {res.scenario.terms.map((t) => (
                  <section key={t.term} className="timeline">
                    <h3>{term(t.term)}</h3>
                    {t.items.map((item) => (
                      <div className="subject" key={item.subjectId}>
                        <span className="grow">
                          {nameOf(d, 'subjects', item.subjectId)}
                        </span>
                        {item.scenarioKey && <small>Em curso · hipótese</small>}
                        {item.offerId || item.scenarioKey ? (
                          <select
                            aria-label={
                              'Resultado simulado de ' +
                              nameOf(d, 'subjects', item.subjectId)
                            }
                            value={item.result}
                            onChange={(e) =>
                              setOutcomes({
                                ...outcomes,
                                [item.scenarioKey || item.offerId]: e.target.value,
                              })
                            }
                          >
                            <option value="approved">Aprovação</option>
                            <option value="failed">Reprovação</option>
                          </select>
                        ) : (
                          <small>
                            Histórico · {describe(d, 'result', item.result)}
                          </small>
                        )}
                      </div>
                    ))}
                  </section>
                ))}
                <button onClick={() => setOutcomes({})}>
                  Limpar simulação
                </button>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  )
}
