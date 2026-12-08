import test from 'node:test'
import assert from 'node:assert/strict'
import { forecast, overlaps } from '../domain/academic.js'

const course = {
  subjects: [{ id: 1 }, { id: 2 }],
  requirements: [{ subjectId: 2, requiredId: 1 }],
  offers: [
    [1, 1, 4053],
    [2, 1, 4054],
    [3, 2, 4054],
    [4, 2, 4056],
  ].map(([id, subjectId, term]) => ({
    id,
    subjectId,
    term,
    start: 480,
    end: 600,
    day: 1,
  })),
  history: [],
  plans: [{ offerId: 1 }],
}
test('Reprovação simulada adia o pré-requisito e preserva o histórico', () => {
  const before = structuredClone(course)
  assert.equal(forecast(course, 4053, 2).finish, 4054)
  assert.equal(forecast(course, 4053, 2, { 1: 'failed' }).finish, 4056)
  assert.deepEqual(course, before)
})
test('Aulas consecutivas cabem no mesmo dia', () => {
  const a = course.offers[0]
  assert.equal(overlaps(a, { ...a, start: 600, end: 630 }), false)
  assert.equal(overlaps(a, { ...a, start: 599, end: 630 }), true)
})
test('Sem oferta suficiente, identifica a disciplina pendente', () => {
  const result = forecast(
    { ...course, offers: course.offers.slice(0, 1) },
    4053,
    2,
  )
  assert.equal(result.finish, null)
  assert.deepEqual(result.pending, [2])
})

test('Conflito no segundo encontro impede selecionar a turma inteira', () => {
  const a = {...course.offers[0],extraMeetings:[{day:3,start:480,end:600}]}
  const b = {...a,id:2,subjectId:2,day:3,extraMeetings:[]}
  assert.equal(overlaps(a,b),true)
  const r = forecast({...course,requirements:[],offers:[a,b]},4053,2)
  assert.deepEqual(r.pending,[2])
  assert.match(r.reasons[2],/Conflito/)
})
test('Correquisito posterior na lista pode ser cursado no mesmo semestre', () => {
  const a = course.offers[0]
  const b = {...a,id:2,subjectId:2,day:2}
  const subjects = [{id:1,curriculum:{corequisite:'BASE'}},{id:2,code:'BASE'}]
  const r = forecast({...course,subjects,requirements:[],offers:[a,b]},4053,2)
  assert.equal(r.finish,4053)
})
