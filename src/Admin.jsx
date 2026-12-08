import React, { useState } from 'react'
import { Plus } from 'lucide-react'
import { titles } from './shared'
import Records from './Records'

export default function Admin({ d, edit }) {
  const [kind, setKind] = useState('subjects')
  return (
    <>
      <div className="heading">
        <div>
          <h1>Administração</h1>
          <p>Gerencie o catálogo acadêmico e as trajetórias dos estudantes.</p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <label className="inline">
            Cadastro
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(titles).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => edit(kind, {})}>
            <Plus size={15} /> Novo registro
          </button>
        </div>
        <Records kind={kind} d={d} edit={edit} />
      </section>
    </>
  )
}
