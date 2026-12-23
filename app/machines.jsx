import {Scan} from './photo'
import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft,Plus,FileText,Check,Factory,Trash,MousePointer2,Mic,Lock,Download,Edit3,Settings2} from 'lucide-react'
import {Button,Intro,Modal,useApp} from './ui'
import {Field,Notice} from './providers'
import {Drop,Transfer} from './transfer'
import {useMotion,Type} from './motion'
import {useMic} from './voice'
import {catalog,ops} from '../core/seed.cjs'
import {list} from '../core/models.cjs'
const groups={spindle:['spindle_rpm_min','spindle_rpm_max','motor_power'],dimensions:['max_tool_diameter','travel_x','travel_y','travel_z','coolant_pressure']}
const blank=name=>({name,id:crypto.randomUUID(),manufacturer:'',type:'',notes:[],aliases:[],rows:[],fields:Object.fromEntries(Object.entries(catalog).map(([k,unit])=>[k,{status:'unknown',unit,value:null}]))})
export function recipients(p,roles){
 const ids=new Set(roles.flatMap(role=>[role,role+'Fallback']).map(k=>list(p).find(x=>x.key===p.roles[k])?.pid))
 return p.providers.filter(x=>ids.has(x.id))
}
export function Consent({roles,proceed,close}){
 const {state:{p,step},t,navigate,call}=useApp()
 const providers=recipients(p,roles)
 return <Modal close={close}><div className="modelList stack"><h2>{t('permission')}</h2><p>{t('rights')}</p>
 {providers.map(x=><Notice key={x.id} p={x}/>)}
 <Button label="changeProvider" icon={Settings2} onClick={()=>step===13?navigate('settings'):call('step',{step:5})}/>
 <Button className="primary" label="next" onClick={()=>proceed(providers.map(x=>x.id))}/></div></Modal>
}
function Cursor({queue,locked,apply}){
 const move=useMotion(),ref=useRef(),fn=useRef()
 fn.current=apply
 useEffect(()=>{
 let alive=true,processing=false
 const delay=ms=>new Promise(r=>setTimeout(r,move?ms:0))
 async function run(){
 if(processing)return
 processing=true
 while(alive&&queue.current.length){
 const event=queue.current.shift(),k=event.field
 if(locked.current.has(k))continue
 const target=document.getElementById('field-'+k)
 if(target&&move){
 const r=target.getBoundingClientRect()
 const el=ref.current
 el.style.opacity=1;el.style.transform='translate('+Math.min(innerWidth-140,r.left+r.width*.6)+'px,'+Math.min(innerHeight-70,Math.max(15,r.top+18))+'px)'
 await delay(380);if(!alive)return
 el.animate([{scale:1},{scale:.92},{scale:1}],{duration:160})
 target.animate([{boxShadow:'0 0 0 4px #2056e5'},{boxShadow:'0 0 0 14px transparent'}],{duration:440})
 }
 if(alive&&!locked.current.has(k))fn.current(event)
 await delay(100)
 }
 if(ref.current)ref.current.style.opacity=0
 processing=false
 }
 const id=setInterval(run,50);return ()=>{alive=false;clearInterval(id)}
 },[move])
 return <div ref={ref} className="cursor"><MousePointer2 fill="currentColor"/><b>Mexpol</b></div>
}
function Source({source}){
 const {call,t}=useApp(),[image,I]=useState()
 if(!source)return null
 if(!source.id)return <small>{source.file==='manual'?t('manual'):source.file} {source.page}</small>
 return <><Button icon={FileText} onClick={async()=>I(await call('page',source))}>{source.file} · {t('page')} {source.page}</Button>
 {image&&<Modal close={()=>I()}><img className="pdfPage" src={image} alt={source.file}/></Modal>}</>
}
function FieldCard({k,f,edit,update,all}){
 const {t,state:{p}}=useApp(),input=useRef()
 function change(text){
 const v=String(text).replace(',','.').match(/-?\d+(?:\.\d+)?/)?.[0]
 update(v!=null?{value:+v,status:'known',confidence:1,source:{file:'manual'}}:{value:null,status:'unknown',confidence:undefined,source:undefined})
 }
 const mic=useMic(change)
 return <div className={'fieldCard stack '+(f.confidence<.8?'uncertain':'')} id={'field-'+k}>
 <div className="spread"><strong>{t(k)}</strong><small>{t(f.status)} {f.confidence!=null&&Math.round(f.confidence*100)+'%'}</small></div>
 {edit?<div className="row"><input aria-label={t(k)} ref={input} type="number" step="any" min={0} value={f.value??''} onFocus={()=>update({})} onChange={e=>change(e.target.value)}/><b>{f.unit}</b>
 <Button label={mic.phase||'tap'} icon={Mic} only onClick={mic.toggle}/></div>:f.value!=null&&<h2>{Number(f.value).toLocaleString(p.lang)} {f.unit}</h2>}
 {edit&&f.status==='unknown'&&<small>{t('unknownHelp')}</small>}
 {edit&&<div className="row">{f.status!=='known'&&<Button label="provide" onClick={()=>input.current.focus()}/>}
 {['later','ignore'].map((l,i)=><Button label={l} key={l} aria-pressed={f.status===(i?'ignored':'deferred')} onClick={()=>update({status:i?'ignored':'deferred',value:null,confidence:undefined,source:undefined,conflicts:undefined},all)}/>)}</div>}
 <Source source={f.source}/>
 {f.conflicts?.map((x,i)=><div key={i}>{x.value} {f.unit}<Source source={x.source}/></div>)}
 {edit&&f.confidence<.8&&<Field type="checkbox" label="confirmed" value={f.confirmed} on={confirmed=>update({confirmed})}/>}
 </div>
}
function Rows({m,edit,update}){
 const {t,state:{materials}}=useApp()
 function change(i,d){update(m.rows.map((r,j)=>i===j?{...r,...d,...Object.hasOwn(d,'confirmed')?{}:{source:{file:'manual'},confidence:1}}:r))}
 return <div className="stack" id="field-rows"><h2>{t('rows')}</h2>
 {m.rows.map((r,i)=><div className="card stack" key={i}>
 {edit?<><div className="grid"><Field label="material" options={materials} value={r.material} on={material=>change(i,{material})}/>
 <Field label="operation" options={Object.keys(ops)} value={r.operation} on={operation=>change(i,{operation})}/>
 <Field label="vc" type="number" value={r.vc||''} on={vc=>change(i,{vc})}/><Field label="units" options={['m/min','ft/min'].map(id=>({id,name:id}))} value={r.unit} on={unit=>change(i,{unit})}/></div>
 <Button label="delete" only icon={Trash} onClick={()=>{if(confirm(t('confirmDelete')))update(m.rows.filter((_,j)=>i!==j))}}/>
 {r.confidence<.8&&<Field label="confirmed" type="checkbox" value={r.confirmed} on={confirmed=>change(i,{confirmed})}/>}</>:<strong>{materials.find(x=>x.id===r.material)?.name} · {t(r.operation)} · {r.vc} {r.unit}</strong>}
 <Source source={r.source}/></div>)}
 {edit&&<Button icon={Plus} label="add" onClick={()=>update([...m.rows,{material:materials[0]?.id,operation:'drilling',vc:0,unit:'m/min',source:{file:'manual'},confidence:1}])}/>}</div>
}
export function Editor({initial,close,readOnly=false,after,review}){
 const {state:{machines,step,changes},t,call,navigate,setError}=useApp()
 const [m,M]=useState(initial||blank('')),[files,D]=useState([]),[form,F]=useState(!!initial),[busy,B]=useState(false),[allow,C]=useState(false),[info,S]=useState(''),[all,H]=useState(false),[saved,A]=useState(''),[scan,I]=useState()
 const queue=useRef([]),locked=useRef(new Set())
 const duplicate=machines.find(x=>x.name.trim().toLowerCase()===m.name.trim().toLowerCase()&&x.id!==m.id)
 const edit=!readOnly
 const change=delta=>M(x=>({...x,...delta}))
 function update(k,d,bulk=false){
 locked.current.add(k)
 M(x=>({...x,fields:Object.fromEntries(Object.entries(x.fields).map(([key,f])=>[key,k===key||bulk&&f.status==='unknown'?{...f,...d}:f]))}))
 }
 function apply(e){
 if(e.field==='rows')change({rows:e.data})
 else M(x=>({...x,fields:{...x.fields,[e.field]:e.data}}))
 }
 useEffect(()=>device.subscribe(e=>{
 if(e.type==='group')S(t(e.group))
 if(e.type==='scan')I(e.image)
 if(e.type==='field_filled')queue.current.push(e)
 if(e.type==='index')S(t('index')+' · '+e.name)
 }),[])
 async function start(allowed){
 C(false);B(true);F(true)
 try{
 const documents=await Promise.all(files.map(async file=>({name:file.name,data:await file.arrayBuffer()})))
 const result=await call('extract',{name:m.name,documents,allowed})
 if(result)M(x=>({...x,id:result.id}))
 else F(false)
 }finally{B(false);S('')}
 }
 async function save(merge=false){
 if(Object.values(m.fields).some(f=>f.status==='unknown')){setError('review');document.querySelector('.fieldCard input:placeholder-shown')?.focus();return}
 if(!confirm(t('review')+'?'))return
 let machine=m
 if(merge&&duplicate)machine={...duplicate,...m,fields:{...duplicate.fields,...Object.fromEntries(Object.entries(m.fields).filter(([k,f])=>f.status==='known'||duplicate.fields[k].status!=='known'))},rows:[...duplicate.rows.filter(r=>!m.rows.some(x=>x.material===r.material&&x.operation===r.operation)),...m.rows]}
 const id=await call('commitMachine',{machine,manual:!files.length,merge,overwrite:!!initial,review})
 if(id){A(id);after?.(id)}
 }
 if(saved)return <div className="center card"><Intro title="machineSaved" icon={Check}/>{step===13&&<><Button label="draft" onClick={()=>{sessionStorage.setItem('sheetMachine',saved);navigate('knowledge')}}/><Button label="addFiles" onClick={()=>{sessionStorage.setItem('fileMachine',saved);navigate('knowledge')}}/></>}<Button label="back" onClick={close}/></div>
 return <div className="stack">
 <div className="spread"><Button label="back" icon={ArrowLeft} onClick={()=>{if(edit){call('cancel');call('discard')}close()}}/><h1>{readOnly?m.name:initial?t('edit'):t('addMachine')}</h1></div>
 {m.sample&&<strong className="warn">{t('sample')}</strong>}
 {!form&&<><p>{t('importHelp')}</p><Field label="name" value={m.name} on={name=>change({name})}/><Drop accept=".pdf" multiple on={D}/><small>{files.map(f=>f.name).join(' · ')}</small>
 <Button className="primary" label="extract" disabled={!files.length} onClick={()=>C(true)}/><Button label="manualForm" onClick={()=>{D([]);F(true)}}/></>}
 {allow&&<Consent roles={['extractor','vision','embeddings']} close={()=>C(false)} proceed={start}/>}
 {form&&<>
 {busy&&<div className="spread note sticky"><Type text={info}/><Button label="stop" onClick={()=>call('cancel')}/></div>}
 {scan&&<Scan image={scan} busy/>}
 {edit?<><div className="grid">{['name','manufacturer','type','aliases','notes'].map(k=><Field key={k} label={k==='type'?'typeName':k} value={Array.isArray(m[k])?m[k].join(','):m[k]} on={v=>change({[k]:Array.isArray(m[k])?v.split(','):v})}/>)}</div>
 <Field label="allUnknown" type="checkbox" value={all} on={H}/></>:<p>{m.manufacturer} · {m.type} {m.notes.join(' ')}</p>}
 {Object.entries(groups).map(([k,fields])=><section className="stack" key={k}><h2>{t(k)}</h2><div className="grid fields">{fields.map(field=><FieldCard key={field} k={field} edit={edit} f={m.fields[field]} all={all} update={(d,bulk)=>update(field,d,bulk)}/>)}</div></section>)}
 <Rows m={m} edit={edit} update={rows=>{locked.current.add('rows');change({rows})}}/>
 {edit&&duplicate?<div className="card stack"><h3>{t('exists')}</h3>{Object.keys(catalog).map(k=><div key={k} className="spread">{t(k)}<span>{duplicate.fields[k].value??t(duplicate.fields[k].status)} → {m.fields[k].value??t(m.fields[k].status)}</span></div>)}
 <Button label="merge" disabled={busy} onClick={()=>save(true)}/><Button label="newVersion" onClick={()=>change({name:m.name+' · '+(machines.length+1)})}/></div>:edit&&<Button label="save" className="primary" disabled={busy||!m.name.trim()} onClick={()=>save()}/>}
 {changes&&<details><summary>{t('changes')}</summary>{changes.filter(x=>x.machine===m.id).map((v,i)=><p key={i}>{new Date(v.at).toLocaleString()} · {t('admin')} · {t(v.field)} · {v.old?.value??'—'} → {v.next.value??t(v.next.status)}</p>)}</details>}
 <Cursor queue={queue} locked={locked} apply={apply}/></>}
 </div>
}
export function Machines({admin=false}){
 const {state:{machines},call,t,navigate}=useApp(),[q,Q]=useState(''),[selected,S]=useState(),[show,F]=useState(false)
 return <main className="stack">
 {selected?<Editor initial={selected===true?undefined:selected} readOnly={!admin} close={()=>S()}/>:<>
 <div className="spread"><Button label="home" onClick={()=>navigate('home')}/><h1>{t('machines')}</h1><Button label={admin?'addMachine':'admin'} icon={admin?Plus:Lock} onClick={()=>admin?S(true):navigate('manageMachines')}/></div>
 <input placeholder={t('search')} value={q} onChange={e=>Q(e.target.value)}/>
 {!machines.length&&<p>{t('empty')}</p>}
 <div className="grid">{machines.filter(x=>[x.name,x.manufacturer,...x.aliases].join(' ').toLowerCase().includes(q.toLowerCase())).map(x=>{
 const count=Math.round(100*Object.values(x.fields).filter(f=>f.status==='known').length/Object.keys(x.fields).length)
 return <div className="stack card" key={x.id}><button className="spread" onClick={()=>S(x)}><Factory/><h2>{x.name}</h2><span className="ring" style={{'--value':count+'%'}}>{count}%</span></button>
 {x.sample&&<small>{t('sample')}</small>}
 {admin&&<div className="row"><Button label="edit" icon={Edit3} onClick={()=>S(x)}/><Button only label="export" icon={Download} onClick={()=>call('export',{single:x.id,machines:true,sources:true})}/><Button label="delete" only icon={Trash} onClick={()=>{if(confirm(t('deleteMachine')))call('deleteMachine',{id:x.id})}}/></div>}</div>
 })}</div>
 {admin&&<><Button label="import" onClick={()=>F(true)}/>{show&&<Transfer/>}</>}</>}
 </main>
}
