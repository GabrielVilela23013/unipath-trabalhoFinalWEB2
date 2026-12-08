import { approvedBefore, missing, overlaps, academicConditions, meetings, sameTime } from '../domain/academic.js'

export function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}
export function validateGraph(d) {
  const byId = Object.fromEntries(
    Object.entries(d).map(([k, list]) => [
      k,
      new Map(list.map((x) => [x.id, x])),
    ]),
  )
  for (const u of d.users)
    if (u.role === 'student' && !u.matrixId)
      reject('Selecione uma matriz para o estudante.')
  if (!d.users.some((u) => u.role === 'admin'))
    reject('É necessário manter um administrador.')
  const graph = new Map()
  for (const r of d.requirements) {
    if (
      byId.subjects.get(r.subjectId).matrixId !==
      byId.subjects.get(r.requiredId).matrixId
    )
      reject('O pré-requisito deve pertencer à mesma matriz.')
    graph.set(r.subjectId, [...(graph.get(r.subjectId) || []), r.requiredId])
  }
  const seen = new Set(),
    active = new Set()
  function visit(id) {
    if (active.has(id)) reject('Esse pré-requisito cria um ciclo.')
    if (seen.has(id)) return
    active.add(id)
    for (const next of graph.get(id) || []) visit(next)
    active.delete(id)
    seen.add(id)
  }
  for (const id of graph.keys()) visit(id)
  for (const o of d.offers) {
    if (o.extraMeetings != null && !Array.isArray(o.extraMeetings)) reject('Lista de encontros inválida.')
    const slots = meetings(o)
    slots.forEach((m,i)=>{
      if (!m || ![m.day,m.start,m.end].every(Number.isInteger) || m.day<1 || m.day>7 || m.start<0 || m.end>1440 || m.start>=m.end)
        reject('Confira o dia e o intervalo de cada encontro.')
      if (slots.slice(0,i).some(other=>sameTime(other,m))) reject('Dois encontros da turma se sobrepõem.')
    })
  }
  for (const h of d.history)
    if (
      byId.users.get(h.userId).matrixId !==
      byId.subjects.get(h.subjectId).matrixId
    )
      reject('Histórico e estudante precisam pertencer à mesma matriz.')
  for (const p of d.plans) {
    const o = byId.offers.get(p.offerId)
    if (
      byId.users.get(p.userId).matrixId !==
      byId.subjects.get(o.subjectId).matrixId
    )
      reject('Oferta incompatível com a matriz do estudante.')
  }
}
export function validatePlan(plan, data) {
  const offer = data.offers.find((o) => o.id === plan.offerId)
  const done = approvedBefore(data.history.filter(h=>h.userId===plan.userId),offer.term)
  if (done.has(offer.subjectId)) reject('A disciplina já foi concluída.')
  const concurrent = new Set(data.plans.filter(p=>p.userId===plan.userId).map(p=>data.offers.find(o=>o.id===p.offerId)).filter(o=>o.term===offer.term).map(o=>o.subjectId))
  const extra = academicConditions(data.subjects.find(s=>s.id===offer.subjectId), data.subjects, done, concurrent)
  if (extra.length) reject(extra.join(" · "))
  const absent = missing(offer.subjectId, data.requirements, done)
  if (absent.length)
    reject(
      'Pré-requisito pendente: ' +
        data.subjects
          .filter((s) => absent.includes(s.id))
          .map((s) => s.name)
          .join(', '),
    )
  for (const other of data.plans.filter(
    (p) => p.userId === plan.userId && p.id !== plan.id,
  )) {
    const prev = data.offers.find((o) => o.id === other.offerId)
    if (prev.term === offer.term && prev.subjectId === offer.subjectId)
      reject('Disciplina já incluída neste semestre.')
    if (overlaps(prev, offer))
      reject(
        'Conflito de horário com ' +
          data.subjects.find((s) => s.id === prev.subjectId).name +
          '.',
      )
  }
}

// A plan edit can remove the course that makes another planned course eligible.
export function validateRemovedCorequisite(previous, data) {
  const removed = data.offers.find(o=>o.id===previous.offerId)
  const base = data.subjects.find(s=>s.id===removed.subjectId)
  for (const plan of data.plans.filter(p=>p.userId===previous.userId)) {
    const offer = data.offers.find(o=>o.id===plan.offerId)
    if (offer.term!==removed.term) continue
    const rule = data.subjects.find(s=>s.id===offer.subjectId)?.curriculum
    if ((rule?.corequisite && rule.corequisite===base.code) ||
        (rule?.corequisiteRef && rule.corequisiteRef===base.curriculum?.ref))
      validatePlan(plan,data)
  }
}
