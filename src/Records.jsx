import React from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { describe, scheduleLabel, defs, labels } from './shared'

export default function Records({ kind, d, edit }) {
  const keys = defs[kind].filter(k => k !== 'password' && !(kind==='offers' && ['start','end'].includes(k)))
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{kind==='offers' && k==='day' ? 'Encontros' : labels[k]}</th>
            ))}
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {d[kind].map((r) => (
            <tr key={r.id}>
              {keys.map((k) => (
                <td key={k}>{kind==='offers' && k==='day' ? scheduleLabel(r) : describe(d, k, r[k])}</td>
              ))}
              <td>
                <div className="actions">
                  <button
                    className="icon"
                    aria-label="Editar registro"
                    onClick={() => edit(kind, r)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    className="icon"
                    aria-label="Excluir registro"
                    onClick={() => edit(kind, r, true)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!d[kind].length && <p className="empty">Nenhum registro cadastrado.</p>}
    </div>
  )
}
