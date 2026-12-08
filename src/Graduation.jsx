import React, {useMemo,useState} from 'react'
import {graduationEstimate} from '../domain/graduation'
import {term} from './shared'

export default function Graduation({data,user,first,targets,catalog}) {
  const [pace,setPace]=useState(5)
  const start=Math.max(first,user.admissionTerm || first)
  const result=useMemo(()=>graduationEstimate(data,start,user.admissionTerm,pace,targets,user.complementaryHours || 0),[data,start,user,pace,targets])
  const n=result.finish===null ? 0 : result.finish-start+1
  const names=new Map(data.subjects.map(s=>[s.id,s.name]))
  return <section className="panel graduation"><h2>Previsão de formatura</h2>
    <label>Disciplinas por semestre <select value={pace} onChange={e=>setPace(Number(e.target.value))}>{Array.from({length:12},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
    <p aria-live="polite"><strong>{!data.subjects.length?'Matriz sem disciplinas cadastradas':result.pending.length?'Ainda há disciplinas sem previsão':n? n+' semestre'+(n===1?'':'s')+' · término estimado das obrigatórias em '+term(result.finish):'Disciplinas obrigatórias concluídas'}</strong></p>
    <p>Projeção a partir de {term(start)}, considerando aprovações. Em quadros parciais, a previsão combina turmas cadastradas com disciplinas estimadas pela matriz. Em quadros completos, usa somente as ofertas cadastradas. Disciplinas estimadas ainda dependem da publicação dos horários.</p>
    {result.steps.length>0 && <details><summary>Ver projeção por semestre</summary>{result.steps.map(s=><p key={s.term}><strong>{term(s.term)} · {{complete:'Quadro completo',partial:'Quadro parcial',none:'Sem dados de oferta'}[s.status]}</strong><br/>{s.items.map(i=>names.get(i.subjectId)+(i.offerId<0?' (estimada)':i.offerId>0?' (turma cadastrada)':i.scenarioKey?' (em curso, aprovação presumida)':' (histórico)')+(i.result==='failed'?' (reprovação)':'')).join(', ') || 'Nenhuma disciplina compatível'}</p>)}</details>}
    {result.pending.length>0 && <p>Sem previsão com os requisitos atuais: {result.pending.map(s=>s.name).join(', ')}.</p>}
    <h3>Condições para a formatura</h3>
    {targets && <p>Ao fim da projeção: {result.elective} h optativas e {result.complementary} h complementares ainda a cumprir.</p>}
    {result.special.length>0 && <p>Prazos individuais a confirmar: {result.special.map(s=>s.name).join(', ')}.</p>}
    {catalog?.subjects.some(s=>/enade/i.test(s.name)) && <p>A regularidade no ENADE também deve ser confirmada com a coordenação.</p>}
    {!targets && <p>Consulte a matriz para confirmar as exigências de integralização.</p>}
  </section>
}
