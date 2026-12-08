import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export const catalog = JSON.parse(await readFile(new URL('../data/ufu.json', import.meta.url), 'utf8'))

// Install each edition once. A later startup must preserve edits made by administrators.
export async function installCatalog(db, models) {
  await db.transaction(async transaction => {
    const options = { transaction }
    await db.query('SELECT pg_advisory_xact_lock(512832)', options)
    await db.query('CREATE TABLE IF NOT EXISTS curriculum_imports (edition TEXT PRIMARY KEY)', options)
    await db.query('ALTER TABLE subjects ADD COLUMN IF NOT EXISTS curriculum JSONB', options)
    await db.query('ALTER TABLE subjects ALTER COLUMN period DROP NOT NULL', options)
    for (const edition of catalog) {
      const key = edition.key + ':' + edition.version
      const [inserted] = await db.query('INSERT INTO curriculum_imports VALUES (:key) ON CONFLICT DO NOTHING RETURNING edition', { ...options, replacements: { key } })
      if (!inserted.length) continue
      const [course] = await models.courses.findOrCreate({ where: { name: edition.name }, ...options })
      if (edition.effectiveFrom) await course.update({campusKey:edition.key},options)
      const matrix = await models.matrices.create({ courseId: course.id, effectiveFrom:edition.effectiveFrom, name: edition.name + ' · ' + edition.version + ' · UFU/MC' }, options)
      const subjects = edition.subjects.filter(s => s.hours > 0 && !s.slot && !/^Disciplina Optativa (I|II)$/.test(s.name))
      const records = await models.subjects.bulkCreate(subjects.map(s => ({
        matrixId: matrix.id, name: s.name, hours: s.hours, period: s.period,
        code: s.code || 'REF-' + createHash('sha256').update(key + s.ref).digest('hex').slice(0,10),
        curriculum: { edition:key, ref:s.ref, officialCode:s.code, kind:s.kind, rule:s.rule, minHours:s.minHours || 0, hoursScope:s.hoursScope, corequisiteRef:s.corequisiteRef, corequisite:s.corequisite || null }
      })), {...options, returning:true})
      const ids = new Map(records.map(s => [s.curriculum.ref, s.id]))
      await models.requirements.bulkCreate(subjects.flatMap(s => s.requires.map(ref => {
        if (!ids.has(ref)) throw new Error('Dependência ausente: ' + key + '/' + ref)
        return { subjectId:ids.get(s.ref), requiredId:ids.get(ref) }
      })), options)
    }
    const [schedule] = await db.query("INSERT INTO curriculum_imports VALUES ('si:offers:2026-2') ON CONFLICT DO NOTHING RETURNING edition", options)
    if (schedule.length) {
      const scheduleData = JSON.parse(await readFile(new URL('../data/si-2026-2.json', import.meta.url), 'utf8'))
      for (const [code, [first, ...extraMeetings]] of Object.entries(scheduleData)) {
        // The timetable uses the earlier code for TCC I.
        const ref = code === 'FACOM31703' ? 'FACOM33701' : code
        const subject = await models.subjects.findOne({where:{curriculum:{edition:'si:2022-2',ref}}, ...options})
        if (!subject) throw new Error('Disciplina ausente na importação de horários: ' + ref)
        await models.offers.findOrCreate({where:{subjectId:subject.id, term:4053, day:first.day, start:first.start}, defaults:{end:first.end,extraMeetings}, ...options})
      }
    }
    const [published] = await db.query("INSERT INTO curriculum_imports VALUES ('si:timetable:2026-2') ON CONFLICT DO NOTHING RETURNING edition",options)
    if (published.length) {
      const subject = await models.subjects.findOne({where:{curriculum:{edition:'si:2022-2'}},...options})
      if (subject) {
        const matrix = await models.matrices.findByPk(subject.matrixId,options)
        const count = await models.offers.count({...options,
          // Check the imported subject set before marking an existing installation complete.
          where:{term:4053,subjectId:(await models.subjects.findAll({where:{matrixId:matrix.id},...options})).map(s=>s.id)}})
        await models.timetables.findOrCreate({where:{courseId:matrix.courseId,term:4053},defaults:{status:count===45?'complete':'partial'},...options})
      }
    }
    const [review] = await db.query("INSERT INTO curriculum_imports VALUES ('review:2026-12-08') ON CONFLICT DO NOTHING RETURNING edition", options)
    if (review.length) {
      for (const [edition,ref,oldName,newName] of [
        ['si:2022-2','FACOM39002','Introdução a Robótica','Introdução à Robótica'],
        ['fl:PPC · Resolução 14/2014','ICIAG32707','TCC I','Trabalho de Conclusão de Curso I'],
        ['fl:PPC · Resolução 14/2014','ICIAG32001','TCC II','Trabalho de Conclusão de Curso II'],
      ]) await models.subjects.update({name:newName},{...options,where:{name:oldName,curriculum:{edition,ref}}})
      const libras=await models.subjects.findOne({...options,where:{curriculum:{edition:'si:2022-2',ref:'linguabrasileiradesinaislibrasi'}}})
      if (libras?.code.startsWith('REF-')) await libras.update({code:'LIBRAS01',curriculum:{...libras.curriculum,officialCode:'LIBRAS01'}},options)
    }
    const [mark] = await db.query("INSERT INTO curriculum_imports VALUES ('registration:initial-editions') ON CONFLICT DO NOTHING RETURNING edition", options)
    if (mark.length) {
      const starts = { 'si:2022-2':4045, 'ag:2022-2':4045, 'ge:2022-1A':4044, 'ea:2016-1':4032, 'fl:PPC · Resolução 14/2014':4030 }
      for (const [edition, effectiveFrom] of Object.entries(starts)) {
        const subject = await models.subjects.findOne({where:{curriculum:{edition}}, ...options})
        if (!subject) continue
        const matrix = await models.matrices.findByPk(subject.matrixId,options)
        const key = edition.split(':')[0]
        await matrix.update({effectiveFrom, effectiveUntil:key==='ea'?4053:null},options)
        await models.courses.update({campusKey:key},{where:{id:matrix.courseId},...options})
      }
    }
  })
}
