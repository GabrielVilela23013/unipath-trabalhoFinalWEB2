import test from 'node:test'
import assert from 'node:assert/strict'
import {validateRemovedCorequisite} from '../server/validation.js'

test('Remover um correquisito exige retirar a dependente ou ter aprovação anterior',()=>{
  const oldPlan={userId:7,offerId:1}
  const data={
    subjects:[{id:1,code:'A',name:'Base'},{id:2,curriculum:{corequisite:'A'}}],
    offers:[{id:1,subjectId:1,term:4053},{id:2,subjectId:2,term:4053}],
    plans:[{id:2,userId:7,offerId:2}], history:[], requirements:[]
  }
  assert.throws(()=>validateRemovedCorequisite(oldPlan,data),/Correquisito: Base/)
  data.history.push({userId:7,subjectId:1,term:4052,result:'approved'})
  assert.doesNotThrow(()=>validateRemovedCorequisite(oldPlan,data))
})
