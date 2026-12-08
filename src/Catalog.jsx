import React, {useState} from 'react'
const searchable = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export default function Catalog({catalog, admin}) {
  const [key,setKey]=useState(catalog[0]?.key), [period,setPeriod]=useState(''), [query,setQuery]=useState('')
  const edition=catalog.find(c=>c.key===key)
  const rows=edition.subjects
  const periods=[...new Set(rows.map(s=>s.period).filter(Boolean))].sort((a,b)=>a-b)
  const filtered=rows.filter(s=>(!period || String(s.period??'other')===period) && searchable(s.name+' '+(s.code||'')).includes(searchable(query)))
  return <><div className="heading"><div><div className="eyebrow">UFU · CAMPUS MONTE CARMELO</div><h1>{admin?'Matrizes da UFU':'Minha matriz'}</h1><p>Consulte por período e abra uma disciplina para ver o que ela exige e quais componentes dependem dela.</p></div></div>
    <section className="panel"><div className="filters">{admin && <label>Curso<select value={key} onChange={e=>{setKey(e.target.value);setPeriod('');setQuery('')}}>{catalog.map(c=><option key={c.key} value={c.key}>{c.name}</option>)}</select></label>}<label>Período<select value={period} onChange={e=>setPeriod(e.target.value)}><option value="">Todos</option>{periods.map(n=><option value={n} key={n}>{n}º período</option>)}<option value="other">Sem período definido</option></select></label><label>Disciplina ou código<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar na matriz"/></label></div>
    <div className="panel-head"><h2>{edition.name} · {/^(\d{4})-[12]$/.test(edition.version) ? 'Matriz vigente para ingressos desde '+edition.version.replace('-','/') : 'Matriz '+edition.version}</h2>{edition.source && <a href={edition.source} target="_blank" rel="noreferrer">Documento oficial ↗</a>}</div><p>{edition.note}</p>
    {edition.verification && <p><small>Conferido em {edition.verification.date} · <a href={edition.verification.url} target="_blank" rel="noreferrer">{edition.verification.label}</a></small></p>}
    {[...periods,null].map(n=>{const group=filtered.filter(s=>s.period===n);return group.length>0&&<details key={[key,n,query,period].join('-')} open={Boolean(query || period || n===1)} className="curriculum-group"><summary>{n?n+'º período':'Sem período definido'}</summary>{group.map(s=>{
      const next=rows.filter(other=>other.requires.includes(s.ref))
      return <details key={s.ref}><summary>{s.name}<small>{[s.code,s.hours!=null?s.hours+' h':null,s.kind].filter(Boolean).join(' · ')}</small></summary><p><strong>Pré-requisitos diretos</strong> · {s.requires.map(ref=>rows.find(r=>r.ref===ref).name).join(', ')||'Nenhuma disciplina indicada'}</p>{s.rule&&<p><strong>Condição adicional</strong> · {s.rule}</p>}<p><strong>É pré-requisito de</strong> · {next.map(r=>r.name).join(', ')||'Nenhum componente nesta matriz'}</p></details>
    })}</details>})}{!filtered.length&&<p>Nenhuma disciplina corresponde à busca.</p>}</section></>
}
