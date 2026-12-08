import { Sequelize, DataTypes as T } from 'sequelize'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdir, access, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { installCatalog } from './catalog.js'

const folder = path.resolve('.local')
export async function secret(name) {
  await mkdir(folder, { recursive: true })
  const file = path.join(folder, name)
  try {
    await writeFile(file, randomBytes(32).toString('hex'), {
      flag: 'wx',
      mode: 0o600,
    })
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  return readFile(file, 'utf8')
}
export function hash(password) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + scryptSync(password, salt, 64).toString('hex')
}
export function matches(password, encoded) {
  const [salt, key] = encoded.split(':')
  return timingSafeEqual(
    Buffer.from(key, 'hex'),
    scryptSync(password, salt, 64),
  )
}
export async function connect() {
  let instance, db
  if (process.env.DATABASE_URL)
    db = new Sequelize(process.env.DATABASE_URL, { logging: false })
  else {
    const { default: EmbeddedPostgres } = await import('embedded-postgres')
    const dir = path.join(folder, 'postgres')
    const password = await secret('database-key')
    const port = Number(process.env.PG_LOCAL_PORT || 55432)
    instance = new EmbeddedPostgres({
      databaseDir: dir,
      user: 'unipath',
      password,
      port,
      persistent: true,
      postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
      onLog: () => {},
    })
    try {
      await access(path.join(dir, 'PG_VERSION'))
    } catch {
      await instance.initialise()
    }
    await instance.start()
    db = new Sequelize('postgres', 'unipath', password, {
      host: '127.0.0.1',
      port,
      dialect: 'postgres',
      logging: false,
    })
  }
  const models = {}
  const str = (size = 120) => ({
    type: T.STRING(size),
    allowNull: false,
    validate: { notEmpty: true },
  })
  const num = (min, max) => ({
    type: T.INTEGER,
    allowNull: false,
    validate: { min, max, isInt: true },
  })
  function define(key, fields, indexes = []) {
    models[key] = db.define(key, fields, {
      timestamps: false,
      freezeTableName: true,
      indexes: indexes.map((fields) => ({ unique: true, fields })),
    })
  }
  function fk(key, optional = false) {
    return {
      type: T.INTEGER,
      allowNull: optional,
      references: { model: models[key], key: 'id' },
      onDelete: 'RESTRICT',
    }
  }
  define('courses', { name: { ...str(), unique: true }, campusKey: T.STRING(16) })
  define('matrices', { name: str(), courseId: fk('courses'), effectiveFrom: T.INTEGER, effectiveUntil: T.INTEGER }, [
    ['courseId', 'name'],
  ])
  define('timetables', {
    courseId: fk('courses'), term: num(4000,4401),
    status: {type:T.ENUM('partial','complete'), allowNull:false},
  }, [['courseId','term']])
  define('users', {
    name: str(),
    email: { ...str(), unique: true, validate: { isEmail: true } },
    passwordHash: str(256),
    role: { type: T.ENUM('student', 'admin'), allowNull: false },
    matrixId: fk('matrices', true),
    admissionTerm: T.INTEGER,
    complementaryHours: T.INTEGER,
  })
  define(
    'subjects',
    {
      name: str(),
      code: str(24),
      matrixId: fk('matrices'),
      period: { ...num(1, 24), allowNull: true },
      curriculum: { type: T.JSONB, allowNull: true },
      hours: num(1, 1000),
    },
    [['matrixId', 'code']],
  )
  define(
    'requirements',
    { subjectId: fk('subjects'), requiredId: fk('subjects') },
    [['subjectId', 'requiredId']],
  )
  define(
    'offers',
    {
      subjectId: fk('subjects'),
      term: num(4000, 4401),
      day: num(1, 7),
      start: num(0, 1439),
      end: num(1, 1440),
      extraMeetings: T.JSONB,
    },
    [['subjectId', 'term', 'day', 'start']],
  )
  define(
    'history',
    {
      userId: fk('users'),
      subjectId: fk('subjects'),
      term: num(4000, 4401),
      result: { type: T.ENUM('approved', 'failed', 'ongoing'), allowNull: false },
    },
    [['userId', 'subjectId', 'term']],
  )
  define('plans', { userId: fk('users'), offerId: fk('offers') }, [
    ['userId', 'offerId'],
  ])
  await db.sync()
  await db.transaction(async transaction => {
    for (const sql of [
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "complementaryHours" integer',
      'ALTER TABLE offers ADD COLUMN IF NOT EXISTS "extraMeetings" jsonb',
      'ALTER TABLE courses ADD COLUMN IF NOT EXISTS "campusKey" varchar(16)',
      'ALTER TABLE matrices ADD COLUMN IF NOT EXISTS "effectiveFrom" integer, ADD COLUMN IF NOT EXISTS "effectiveUntil" integer',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS "admissionTerm" integer',
      'CREATE UNIQUE INDEX IF NOT EXISTS matrix_start_per_course ON matrices ("courseId","effectiveFrom")',
    ]) await db.query(sql, {transaction})
  })
  await seed(db, models)
  await installCatalog(db, models)
  return {
    db,
    models,
    stop: async () => {
      await db.close()
      if (instance) await instance.stop()
    },
  }
}
async function seed(db, m) {
  await db.transaction(async (transaction) => {
    const opts = { transaction }
    if (await m.courses.count(opts)) return
    const course = await m.courses.create(
      { name: 'Ciência da Computação' },
      opts,
    )
    const matrix = await m.matrices.create(
      { courseId: course.id, name: 'Matriz demonstrativa · 2026' },
      opts,
    )
    const people = []
    for (const [name, email, role] of [
      ['Ana Martins', 'ana', 'student'],
      ['Pedro Lima', 'pedro', 'student'],
      ['Clara Souza', 'admin', 'admin'],
    ]) {
      people.push(
        await m.users.create(
          {
            name,
            email: email + '@unipath.local',
            passwordHash: hash('UniPath2026!'),
            role,
            matrixId: role === 'student' ? matrix.id : null,
          },
          opts,
        ),
      )
    }
    const subjects = []
    const titles = [
      'Introdução à Computação',
      'Matemática Discreta',
      'Programação I',
      'Arquitetura de Computadores',
      'Estruturas de Dados',
      'Banco de Dados',
      'Projeto Integrador',
      'Engenharia de Software',
    ]
    for (const [i, name] of titles.entries())
      subjects.push(
        await m.subjects.create(
          {
            name,
            code: 'CC' + (101 + i),
            matrixId: matrix.id,
            period: 1 + Math.floor(i / 2),
            hours: 60,
          },
          opts,
        ),
      )
    for (const [i, j] of [
      [2, 0],
      [4, 2],
      [6, 4],
      [7, 5],
    ])
      await m.requirements.create(
        { subjectId: subjects[i].id, requiredId: subjects[j].id },
        opts,
      )
    for (const i of [0, 1])
      await m.history.create(
        {
          userId: people[0].id,
          subjectId: subjects[i].id,
          term: 4052,
          result: 'approved',
        },
        opts,
      )
    for (let term = 4053; term <= 4059; term++) {
      for (let i = 0; i < subjects.length; i++) {
        if (i === 4 && term % 2 === 1) continue
        const day = [4, 5, 1, 1, 2, 3, 4, 5][i]
        const offer = await m.offers.create(
          { subjectId: subjects[i].id, term, day, start: 480, end: 600 },
          opts,
        )
        if (term === 4053 && i === 2)
          await m.plans.create(
            { userId: people[0].id, offerId: offer.id },
            opts,
          )
      }
    }
  })
}
