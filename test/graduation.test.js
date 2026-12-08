import test from 'node:test'
import assert from 'node:assert/strict'
import { graduationEstimate } from '../domain/graduation.js'

test('A previsão usa horários cadastrados, projeta períodos futuros e mantém as horas pendentes',()=>{
  const data={
    subjects:[{id:1,name:'Base',period:1},{id:2,name:'Avançada',period:2},{id:3,name:'Optativa',hours:30,curriculum:{kind:'Optativa'}}],
    requirements:[{subjectId:2,requiredId:1}],
    offers:[{id:1,subjectId:1,term:4053,day:2,start:530,end:640}],
    history:[{subjectId:3,term:4052,result:'approved'}],plans:[]
  }
  const r=graduationEstimate(data,4053,4053,5,{elective:120,complementary:65},15)
  assert.equal(r.finish,4054)
  assert.deepEqual(r.steps.map(s=>s.published),[true,false])
  assert.equal(r.elective,90)
  assert.equal(r.complementary,50)
  data.history.push({subjectId:1,term:4053,result:'failed'})
  assert.equal(graduationEstimate(data,4053,4053,5).finish,4055)
})
