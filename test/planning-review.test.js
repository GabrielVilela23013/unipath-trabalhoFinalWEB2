import test from 'node:test'
import assert from 'node:assert/strict'
import { approvedBefore, forecast } from '../domain/academic.js'
import { graduationEstimate } from '../domain/graduation.js'
import { validatePlan } from '../server/validation.js'

const term=4053
function fixture() {
  return {
    subjects:[{id:1,name:'Base',period:1},{id:2,name:'Avançada',period:1}],
    offers:[{id:1,subjectId:1,term},{id:2,subjectId:2,term:term+1}],
    requirements:[{subjectId:2,requiredId:1}], plans:[{id:1,offerId:2,userId:7}],
    history:[{id:8,userId:7,subjectId:1,term,result:'approved'}],
  }
}
test('Plano mantém identidade ao perder e recuperar um pré-requisito',()=>{
  const d=fixture()
  validatePlan(d.plans[0],d)
  d.history[0].result='failed'
  assert.throws(()=>validatePlan(d.plans[0],d),/Base/)
  d.history[0].result='approved'
  validatePlan(d.plans[0],d)
  assert.equal(d.plans[0].id,1)
})
test('Aprovação só libera no semestre seguinte, em curso só libera na hipótese simulada',()=>{
  const d=fixture()
  assert.equal(approvedBefore(d.history,term).size,0)
  assert.equal(approvedBefore(d.history,term+1).size,1)
  d.history[0].result='ongoing'
  assert.throws(()=>validatePlan(d.plans[0],d),/Base/)
  assert.equal(forecast(d,term,2).finish,term+1)
  assert.equal(forecast(d,term,2,{'history-8':'failed'}).finish,null)
  assert.equal(d.history[0].result,'ongoing')
})
test('Quadro parcial combina origens, completo limita as turmas e sem dados estima',()=>{
  const d=fixture()
  d.history=[]; d.requirements=[]; d.plans=[]; d.offers.pop()
  const run=()=>graduationEstimate(d,term,term,2)
  assert.deepEqual(run().steps[0].items.map(i=>i.offerId),[1,-2])
  d.timetables=[{term,status:'complete'}]
  assert.equal(run().finish,term+1)
  assert.deepEqual(run().steps[0].items.map(i=>i.offerId),[1])
  d.offers=[]
  assert.deepEqual(run().steps[0].items,[])
  d.timetables=[]
  assert.equal(run().steps[0].status,'none')
  assert.equal(run().finish,term)
})
