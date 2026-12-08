import { forecast, timetableStatus } from './academic.js'

const complementary = s => /atividades.*complementares/i.test(s.name)
const special = s => /^(estágio|trabalho de conclusão|projeto final de curso|tcc\b)/i.test(s.name)

// Use a real timetable wherever one exists. Elsewhere, period order is a
// planning assumption. No days, times or enrollments are generated in storage.
export function graduationEstimate(data, first, admission, limit, targets, recognized = 0) {
  const { subjects, requirements, offers, history, plans } = data
  const required = subjects.filter(s => s.curriculum?.kind !== 'Optativa' && !complementary(s))
  const ordered = [...required].sort((a,b) => (a.period || Infinity)-(b.period || Infinity) || a.id-b.id)
  const rank = new Map(ordered.map((s,i)=>[s.id,i]))
  const completed = new Set(history.filter(h=>h.term<first && h.result==='approved').map(h=>h.subjectId))
  const steps = []
  const lastKnown = Math.max(first,...(data.timetables || []).map(t=>t.term),...offers.map(o=>o.term),...history.map(h=>h.term))
  // Allow for recommended periods and at least one semester per remaining subject.
  const end = Math.max(lastKnown, (admission ?? first) + Math.max(0,...required.map(s=>s.period || 0))) + required.length + 1
  let lastApproval = null
  for (let term=first; term<=end && required.some(s=>!completed.has(s.id)); term++) {
    const published = offers.filter(o=>o.term===term)
    const records = history.filter(h=>h.term===term)
    const status = timetableStatus(data.timetables,term,published.length>0)
    const known = new Set(published.map(o=>o.subjectId))
    const estimated = status==='complete' ? [] : ordered.filter(s=>!known.has(s.id))
      .filter(s=>!completed.has(s.id) && (!admission || !s.period || admission+s.period-1<=term))
      .map(s=>({id:-s.id,subjectId:s.id,term}))
    const candidates = [...published,...estimated]
    const prior = [...completed].map(subjectId=>({subjectId,term:term-1,result:'approved'}))
    const result = forecast({subjects,requirements,offers:candidates,history:[...prior,...records],plans},term,limit,{},rank)
    const items = result.terms[0]?.items || []
    for (const item of items) {
      if (item.result==='approved') {
        completed.add(item.subjectId)
        if (rank.has(item.subjectId)) lastApproval=term
      }
    }
    if (items.length || status!=='none') steps.push({term,status,published:published.length>0,items})
  }
  const pending = required.filter(s=>!completed.has(s.id))
  const actual = new Set(history.filter(h=>h.result==='approved').map(h=>h.subjectId))
  const hours = predicate => subjects.filter(predicate).reduce((n,s)=>n+s.hours,0)
  return {steps,pending,finish:pending.length?null:lastApproval,
    special:required.filter(s=>special(s) && !actual.has(s.id)),
    elective:Math.max(0,(targets?.elective || 0)-hours(s=>s.curriculum?.kind==='Optativa' && completed.has(s.id))),
    complementary:Math.max(0,(targets?.complementary || 0)-Math.max(recognized,hours(s=>complementary(s) && actual.has(s.id))))}
}
