export const termLabel = (t) => Math.floor(t / 2) + '/' + ((t % 2) + 1)
export const meetings = o => [o, ...(o.extraMeetings || [])]
export const sameTime = (a,b) => a.day === b.day && a.start < b.end && b.start < a.end
export const overlaps = (a, b) =>
  a.term === b.term && meetings(a).some(x=>meetings(b).some(y=>sameTime(x,y)))
export function approvedBefore(history,term) {
  return new Set(history.filter(h=>h.result==='approved' && h.term<term).map(h=>h.subjectId))
}
export function timetableStatus(timetables, term, hasOffers) {
  return timetables?.find(t=>t.term===term)?.status ?? (hasOffers?'partial':'none')
}
export function missing(subjectId, requirements, done) {
  return requirements
    .filter((r) => r.subjectId === subjectId && !done.has(r.requiredId))
    .map((r) => r.requiredId)
}
export function academicConditions(subject, subjects, done, concurrent = new Set()) {
  const rule = subject?.curriculum
  if (!rule) return []
  const unmet = []
  const eligible = rule.hoursScope==='mandatoryCores'
    ? subjects.filter(s=>s.curriculum?.kind==='Obrigatória' && !/^(Atividades |Projeto Final de Curso |Estágio )/.test(s.name))
    : subjects
  if (rule.minHours && eligible.reduce((sum,s)=>sum+(done.has(s.id)?s.hours:0),0)<rule.minHours) {
    unmet.push(rule.minHours + ' h aprovadas')
  }
  if (rule.corequisite || rule.corequisiteRef) {
    const other = subjects.find(s=>s.matrixId===subject.matrixId && (rule.corequisiteRef ? s.curriculum?.ref===rule.corequisiteRef : s.code===rule.corequisite))
    if (!other || (!done.has(other.id) && !concurrent.has(other.id))) unmet.push('Correquisito: ' + (other?.name || rule.corequisite || rule.corequisiteRef))
  }
  return unmet
}
export function forecast(
  { subjects, requirements, offers, history, plans },
  first,
  limit,
  outcomes = {},
  priority = new Map(),
) {
  const done = approvedBefore(history,first)
  const required = subjects.filter(s=>s.curriculum?.kind !== "Optativa")
  const planned = new Set(plans.map((p) => p.offerId))
  const terms = []
  const reasons = {}
  const last = Math.max(first, ...offers.map((o) => o.term), ...history.map(h=>h.term))
  for (let term = first; term <= last && required.some(s=>!done.has(s.id)); term++) {
    const selected = []
    const recorded = history.filter(h=>h.term===term).map(h=>h.result==='ongoing'
      ? {...h, scenarioKey:'history-'+h.id, result:outcomes['history-'+h.id] || 'approved'}
      : h)
    const inTerm = new Set(recorded.map((h) => h.subjectId))
    const choices = offers
      .filter((o) => o.term === term)
      .sort(
        (a, b) =>
          Number(planned.has(b.id)) - Number(planned.has(a.id)) ||
          Number(a.id < 0) - Number(b.id < 0) ||
          (priority.get(a.subjectId) ?? Infinity) - (priority.get(b.subjectId) ?? Infinity) ||
          a.subjectId - b.subjectId,
      )
    let previousCount
    do {
      previousCount = selected.length
      for (const offer of choices) {
        const subject=subjects.find(s=>s.id===offer.subjectId)
        if (subject?.curriculum?.kind==='Optativa' && !planned.has(offer.id)) continue
        if (done.has(offer.subjectId) || inTerm.has(offer.subjectId)) continue
        const blockers = missing(offer.subjectId, requirements, done).map(id=>subjects.find(s=>s.id===id)?.name)
        blockers.push(...academicConditions(subject,subjects,done,inTerm))
        if (blockers.length) {
          reasons[offer.subjectId] = 'Na oferta de ' + termLabel(term) + ', faltava cumprir: ' + blockers.join(', ')
          continue
        }
        const conflict = selected.find(o=>overlaps(o,offer))
        if (conflict || selected.length + recorded.length >= limit) {
          reasons[offer.subjectId] = conflict ? 'Conflito de horário com ' + subjects.find(s=>s.id===conflict.subjectId)?.name : 'Limite de disciplinas atingido em ' + termLabel(term)
          continue
        }
        selected.push(offer)
        inTerm.add(offer.subjectId)
      }
    } while (selected.length > previousCount && selected.length + recorded.length < limit)
    for (const item of [...recorded,...selected]) {
      if ((item.result ?? outcomes[item.id]) === 'failed')
        reasons[item.subjectId] = 'Reprovação em ' + termLabel(term) + '. Falta uma nova oferta viável.'
    }
    for (const h of recorded) if (h.result === 'approved') done.add(h.subjectId)
    for (const o of selected)
      if (outcomes[o.id] !== 'failed') done.add(o.subjectId)
    if (selected.length || recorded.length)
      terms.push({
        term,
        items: [
          ...recorded.map((h) => ({
            subjectId: h.subjectId,
            ...(h.scenarioKey && {scenarioKey:h.scenarioKey}),
            result: h.result,
          })),
          ...selected.map((o) => ({
            subjectId: o.subjectId,
            offerId: o.id,
            result: outcomes[o.id] || 'approved',
          })),
        ],
      })
  }
  const pending = required.filter((s) => !done.has(s.id)).map((s) => s.id)
  return {
    terms,
    pending,
    reasons: Object.fromEntries(pending.map(id=>[id,reasons[id] || 'Sem oferta cadastrada no intervalo simulado.'])),
    finish: pending.length ? null : (terms.at(-1)?.term ?? first - 1),
  }
}
