import express from 'express'
import session from 'express-session'
import { Op } from 'sequelize'
import { catalog } from './catalog.js'
import path from 'node:path'
import { connect, hash, matches, secret } from './db.js'
import { forecast } from '../domain/academic.js'
import { reject, validateGraph, validatePlan, validateRemovedCorequisite } from './validation.js'

const { db, models, stop } = await connect()
const app = express()
const api = express.Router()
const port = Number(process.env.PORT || 3000)
app.use(express.json({ limit: '64kb' }))
app.use(
  session({
    name: 'unipath.sid',
    secret: await secret('session-key'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'strict', maxAge: 8 * 3600000 },
  }),
)
const run = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).catch(next)
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  matrixId: u.matrixId,
  admissionTerm: u.admissionTerm,
  complementaryHours: u.complementaryHours,
})
async function startSession(req, user) {
  await new Promise((ok, fail) => req.session.regenerate(e=>e?fail(e):ok()))
  req.session.userId = user.id
}
function checkedTerm(value) {
  if (!Number.isInteger(value) || value < 4000 || value > 4399)
    reject('Informe um semestre de ingresso válido.')
  return value
}
async function enrollmentOptions(term, transaction) {
  const courses = await models.courses.findAll({where:{campusKey:{[Op.ne]:null}}, order:[['name','ASC']],transaction})
  const editions = await models.matrices.findAll({where:{effectiveFrom:{[Op.lte]:term}},order:[['effectiveFrom','DESC']],transaction})
  return courses.filter(c=> term<4054 ? c.campusKey!=='esp' : c.campusKey!=='ea').map(course=>{
    const edition=editions.find(m=>m.courseId===course.id)
    const matrix=edition && (edition.effectiveUntil==null || edition.effectiveUntil>=term) ? edition : null
    return {id:course.id,name:course.name,matrix:matrix && {id:matrix.id,name:matrix.name}}
  })
}
api.get('/registration/courses',run(async(req,res)=>{
  res.json(await enrollmentOptions(checkedTerm(Number(req.query.term))))
}))
api.post('/register', run(async(req,res)=>{
  const {courseId, admissionTerm, password}=req.body
  const name=String(req.body.name??'').trim()
  const email=String(req.body.email??'').trim().toLowerCase()
  checkedTerm(admissionTerm)
  if (!name || !email || typeof password!=='string' || password.length<8)
    reject('Informe seu nome, e-mail e uma senha com pelo menos 8 caracteres.')
  const user=await db.transaction(async transaction=>{
    await db.query('SELECT pg_advisory_xact_lock(512832)',{transaction})
    const choice=(await enrollmentOptions(admissionTerm,transaction)).find(c=>c.id===courseId)
    if (!choice?.matrix) reject('Nenhuma matriz cadastrada para esse curso no semestre informado.')
    return models.users.create({name,email,role:'student',admissionTerm,matrixId:choice.matrix.id,passwordHash:hash(password)},{transaction})
  })
  await startSession(req,user)
  res.status(201).json(publicUser(user))
}))
api.post(
  '/login',
  run(async (req, res) => {
    const { email, password } = req.body
    const user = await models.users.findOne({
      where: { email: String(email).trim().toLowerCase() },
    })
    if (
      !user ||
      typeof password !== 'string' ||
      !matches(password, user.passwordHash)
    )
      reject('E-mail ou senha incorretos.', 401)
    await startSession(req,user)
    res.json(publicUser(user))
  }),
)
api.use(
  run(async (req, res) => {
    const user =
      req.session.userId && (await models.users.findByPk(req.session.userId))
    if (!user) reject('Entre para acessar o UniPath.', 401)
    req.user = publicUser(user)
    req.next()
  }),
)
api.put('/complementary-hours',run(async(req,res)=>{
  const {hours}=req.body
  if (req.user.role!=='student' || !Number.isInteger(hours) || hours<0 || hours>9999) reject('Informe um total de horas válido.')
  await models.users.update({complementaryHours:hours},{where:{id:req.user.id}})
  res.sendStatus(204)
}))
api.post('/logout', (req, res, next) =>
  req.session.destroy((e) =>
    e ? next(e) : res.clearCookie('unipath.sid').sendStatus(204),
  ),
)
async function all(transaction) {
  const data = {}
  for (const [key, model] of Object.entries(models)) {
    data[key] = await model.findAll({
      raw: true, transaction, order: [['id', 'ASC']],
      ...(key === 'users' ? {attributes:{exclude:['passwordHash']}} : {}),
    })
  }
  return data
}
async function academic(user) {
  const rows = (model, where) => model.findAll({where, raw:true, order:[['id','ASC']]})
  const subjects = await rows(models.subjects, {matrixId:user.matrixId})
  const subjectId = subjects.map(subject => subject.id)
  const userId = user.id
  const [requirements, offers, history, plans] = await Promise.all([
    rows(models.requirements, {subjectId}), rows(models.offers, {subjectId}),
    rows(models.history, {userId}), rows(models.plans, {userId}),
  ])
  return {subjects, requirements, offers, history, plans}
}
api.get(
  '/state',
  run(async (req, res) => {
    if (req.user.role === 'admin') return res.json({user:req.user, data:await all(), catalog})
    const [matrix, scoped] = await Promise.all([
      models.matrices.findByPk(req.user.matrixId,{raw:true}), academic(req.user),
    ])
    const course = matrix && await models.courses.findByPk(matrix.courseId,{raw:true})
    const timetables = course ? await models.timetables.findAll({where:{courseId:course.id},raw:true}) : []
    const plans = scoped.plans.map(plan=>{
      try { validatePlan(plan,scoped); return plan }
      catch (error) {
        if (error.status!==400) throw error
        return {...plan,review:error.message}
      }
    })
    const matrices = matrix ? [matrix] : []
    const edition=scoped.subjects.find(s=>s.curriculum)?.curriculum.edition
    const reference=catalog.find(c=>c.key+':'+c.version===edition)
    const refs=new Map(scoped.subjects.map(s=>[s.id,s.curriculum?.ref??String(s.id)]))
    const subjects=scoped.subjects.map(s=>({
      ref:refs.get(s.id), code:s.curriculum?s.curriculum.officialCode:s.code,
      name:s.name, period:s.period, hours:s.hours, kind:s.curriculum?.kind??'Obrigatória',
      rule:s.curriculum?.rule??'',
      requires:scoped.requirements.filter(r=>r.subjectId===s.id).map(r=>refs.get(r.requiredId)),
    }))
    const extras=reference?.subjects.filter(s=>!s.hours || s.slot || /^Disciplina Optativa (I|II)$/.test(s.name))??[]
    res.json({
      user: req.user,
      catalog: course && matrices.length ? [{
        key:String(matrices[0].id), name:course.name, version:reference?.version??matrices[0].name,
        targets:reference?.targets, source:reference?.source, verification:reference?.verification, note:reference?.note, subjects:[...subjects,...extras],
      }] : [],
      data: {
        ...scoped, plans, timetables,
        users: [req.user],
        matrices,
        courses: course ? [course] : [],
      },
    })
  }),
)
api.post(
  '/forecast',
  run(async (req, res) => {
    const { first, limit, outcomes = {} } = req.body
    if (
      !Number.isInteger(first) ||
      first < 4000 ||
      first > 4401 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 12 ||
      !outcomes ||
      typeof outcomes !== 'object' ||
      Object.values(outcomes).some((v) => !['approved', 'failed'].includes(v))
    )
      reject('Parâmetros de simulação inválidos.')
    const data = await academic(req.user)
    res.json({
      baseline: forecast(data, first, limit),
      scenario: forecast(data, first, limit, outcomes),
    })
  }),
)
const permitted = {
  courses: ['name'],
  timetables: ['courseId','term','status'],
  matrices: ['name', 'courseId', 'effectiveFrom','effectiveUntil'],
  subjects: ['name', 'code', 'matrixId', 'period', 'hours'],
  requirements: ['subjectId', 'requiredId'],
  offers: ['subjectId', 'term', 'day', 'start', 'end', 'extraMeetings'],
  users: ['name', 'email', 'role', 'matrixId'],
  history: ['subjectId', 'term', 'result', 'userId'],
  plans: ['offerId', 'userId'],
}
api.all(
  '/records/:key/:id?',
  run(async (req, res) => {
    const { key, id } = req.params
    if (
      !Object.hasOwn(permitted, key) ||
      !['POST', 'PUT', 'DELETE'].includes(req.method) ||
      (req.method === 'POST') === Boolean(id)
    )
      reject('Operação inválida.', 404)
    const isAdmin = req.user.role === 'admin'
    if (!isAdmin && !['history', 'plans'].includes(key))
      reject('Acesso restrito à administração.', 403)
    const result = await db.transaction(async (transaction) => {
      await db.query('SELECT pg_advisory_xact_lock(512832)', { transaction })
      const opts = { transaction }
      const row = id ? await models[key].findByPk(Number(id), opts) : null
      if (id && (!row || (!isAdmin && row.userId !== req.user.id)))
        reject('Registro indisponível.', 404)
      if (
        key === 'users' &&
        row?.id === req.user.id &&
        (req.method === 'DELETE' ||
          (req.body.role && req.body.role !== req.user.role))
      )
        reject('Mantenha a sua conta administrativa ativa.')
      const previousPlan = key === 'plans' && row ? row.get({plain:true}) : null
      let item
      if (req.method === 'DELETE') await row.destroy(opts)
      else {
        const fields = Object.fromEntries(
          permitted[key]
            .filter((k) => Object.hasOwn(req.body, k))
            .map((k) => [
              k,
              typeof req.body[k] === 'string'
                ? req.body[k].trim()
                : req.body[k],
            ]),
        )
        if (!isAdmin) fields.userId = req.user.id
        if (key==='matrices') {
          const next={...row?.get({plain:true}),...fields}
          for (const term of [next.effectiveFrom,next.effectiveUntil]) if (term!=null) checkedTerm(term)
          if (next.effectiveUntil!=null && (next.effectiveFrom==null || next.effectiveUntil<next.effectiveFrom))
            reject('Confira o intervalo de vigência da matriz.')
        }
        if (key === 'users') {
          if (fields.email) fields.email = fields.email.toLowerCase()
          if (!row || req.body.password) {
            if (
              typeof req.body.password !== 'string' ||
              req.body.password.length < 8
            )
              reject('Use uma senha com pelo menos 8 caracteres.')
            fields.passwordHash = hash(req.body.password)
          }
        }
        item = row
          ? await row.update(fields, opts)
          : await models[key].create(fields, opts)
      }
      const data = await all(transaction)
      validateGraph(data)
      if (previousPlan && (!item || item.offerId !== previousPlan.offerId || item.userId !== previousPlan.userId))
        validateRemovedCorequisite(previousPlan, data)
      if (key === 'plans' && item) validatePlan(item, data)
      if (key === 'offers' && item)
        for (const p of data.plans.filter((p) => p.offerId === item.id))
          validatePlan(p, data)
      return item?.id
    })
    res.status(req.method === 'POST' ? 201 : 200).json({ id: result })
  }),
)
app.use('/api', api)
app.use('/api', (_req, res) =>
  res.status(404).json({ error: 'Rota inexistente.' }),
)
app.use(express.static(path.resolve('dist')))
app.get('*', (_req, res) => res.sendFile(path.resolve('dist/index.html')))
app.use((err, req, res, next) => {
  let message = err.message,
    status = err.status || 500
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    status = 409
    message =
      'Registro vinculado a outros dados. Revise os vínculos antes de alterar ou excluir.'
  } else if (err.name === 'SequelizeUniqueConstraintError') {
    status = 409
    message = 'Este registro já existe.'
  } else if (
    err.name?.startsWith('Sequelize') &&
    ['SequelizeValidationError', 'SequelizeDatabaseError'].includes(err.name)
  ) {
    status = 400
    message = 'Confira os campos e os valores informados.'
  }
  if (status === 500) {
    console.error(err)
    message = 'Falha interna ao processar a operação.'
  }
  res.status(status).json({ error: message })
})
const server = app.listen(port, '127.0.0.1', () =>
  console.log('UniPath: http://127.0.0.1:' + port),
)
for (const sig of ['SIGINT', 'SIGTERM'])
  process.once(sig, () =>
    server.close(async () => {
      await stop()
      process.exit(0)
    }),
  )
