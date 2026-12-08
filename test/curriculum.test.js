import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { academicConditions, missing } from '../domain/academic.js'

const catalog = JSON.parse(readFileSync(new URL('../data/ufu.json', import.meta.url)))
for (const edition of catalog) {
  test(edition.name + ': dependências bloqueiam até todas as aprovações', () => {
    const all = new Set(edition.subjects.map(s => s.ref))
    assert.equal(all.size, edition.subjects.length)
    const requirements = edition.subjects.flatMap(s => s.requires.map(ref => ({
      subjectId: s.ref, requiredId: ref,
    })))
    for (const subject of edition.subjects) {
      const passed = new Set(subject.requires)
      assert.deepEqual(missing(subject.ref, requirements, passed), [])
      for (const ref of subject.requires) {
        assert.ok(all.has(ref))
        passed.delete(ref)
        assert.deepEqual(missing(subject.ref, requirements, passed), [ref])
        passed.add(ref)
      }
    }
  })
}

test('Horas aprovadas e correquisito cursado no mesmo semestre', () => {
  const intro = {id:1, code:'A', matrixId:1, hours:60}
  const together = {id:2, code:'B', matrixId:1, hours:30}
  const subject = {matrixId:1, curriculum:{minHours:60, corequisite:'B'}}
  assert.equal(academicConditions(subject,[intro,together],new Set()).length,2)
  assert.deepEqual(academicConditions(subject,[intro,together],new Set([1]),new Set([2])),[])
})
