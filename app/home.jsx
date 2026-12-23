import React,{useEffect,useState,useRef} from 'react'
import {Chats} from './transfer'
import {RequestCard} from './continuation'
import {Photo,Scan} from './photo'
import {Rating} from './rating'
import {Headline,Type} from './motion'
import {createPortal} from 'react-dom'
import {ImagePlus,History,Volume2,VolumeX,MessageSquarePlus,Mic,Send,Square,Wrench,Factory,ChevronDown,ChevronRight,Check,Loader2,BookOpen,AudioLines} from 'lucide-react'
import {useApp,Button,Modal} from './ui'
import {Picker,Field} from './providers'
import {useMic,speak,hush} from './voice'
import {list} from '../core/models.cjs'
export function Effort({model,admin=false}){
 const {t,state:{p},call}=useApp()
 const levels=['low','medium','high'],value=p.efforts[model]||'medium'
 const change=d=>call(admin?'settings':'homeModel',d)
 const disabled=p.restricted&&!admin
 return <div className="efforts">{list(p).find(m=>m.key===model)?.effort&&<div className="slider">
 <input type="range" min="0" max="2" step="1" value={levels.indexOf(value)} aria-label={t('effort')} aria-valuetext={t(value)} disabled={disabled} onChange={e=>change({model,effort:levels[e.target.value]})}/>
 <div>{levels.map(l=><span key={l}>{t(l)}</span>)}</div></div>}
 <Button className="technical" label="technical" aria-pressed={p.technical} icon={Wrench} only disabled={disabled} onClick={()=>change({technical:!p.technical})}/></div>
}
export function Answer({turn,send}){
 const {t,state:{p}}=useApp(),a=turn.answer
 return <article className="card answer"><small>{turn.question}</small>
 {a.warnings.map(x=><div className="warn" key={x}>⚠ {t(x)}</div>)}
 {a.confidence==='low'&&<div className="warn">{t('unverified')}</div>}
 <Headline text={a.headline}/><p><Type text={a.answer_short}/></p>
 <div className="row">{a.sources.map((v,i)=><span className="chip" key={i}><BookOpen size={16}/> {v.file} {v.page&&t('page')+' '+v.page} {v.trust&&t(v.trust)} {v.date}</span>)}</div>
 {a.request&&<RequestCard turn={turn} send={send}/>}{a.options?.length>0&&<div className="row">{a.options.map(v=><button key={v} onClick={()=>send(turn.question,v)}>{v}</button>)}</div>}
 <details open={p.technical}><summary>{t('details')} · {t(a.basis)}<ChevronDown/></summary>
 {a.details.map((v,i)=><div className="note" key={i}>{v.formula&&<strong>{v.formula}</strong>} {v.file} {v.text} {v.output}{v.limits&&<p>{v.raw} rpm · {v.limits.join(' – ')} rpm</p>}{v.steps?.map((x,i)=><p key={i}>{x}</p>)}{v.results?.join(' / ')}</div>)}
 {a.trace.map((v,i)=><details key={i}><summary><Check/>{v.name}</summary><pre>{JSON.stringify(v,null,2)}</pre>{v.name==='run_code'&&<Button label="againRun" onClick={()=>send(turn.question)}/>}</details>)}
 {p.technical&&a.metrics.map((v,i)=><small key={i}>{v.model} · {v.ms} ms · {v.tokens} tok</small>)}</details>
 <Rating turn={turn}/></article>
}
export function Home({historyOpen=false}){
 const {t,state:{p,machines,materials},call,setError}=useApp()
 const [machine,M]=useState(''),[choice,C]=useState(''),[q,Q]=useState(''),[turn,A]=useState(),[busy,B]=useState(false),[phase,F]=useState(''),[events,E]=useState([]),[status,S]=useState('')
 const [photo,Y]=useState(false),[scan,I]=useState()
 const [drawer,D]=useState(historyOpen),[previous,L]=useState([])
 const {navigate,state}=useApp()
 function select(turns){if(turns){L(turns.slice(0,-1));A(turns.at(-1));D(false)}}
 useEffect(()=>{if(p.startup==='lastChat'&&state.chats.length)call('readChat',{id:state.chats[0].id}).then(select)},[])
 const mic=useMic(text=>{if(p.reviewSpeech)Q(text);else send(text)})
 const [mute,U]=useState(false),[focus,H]=useState(false)
 const compact=!!turn||!!q||focus||busy
 const [target,J]=useState()
 useEffect(()=>J(document.getElementById('centerbar')),[])
 const repeat=()=>{if(turn&&!speak(turn.answer.speak,p,t,turn.answer.language))setError('noVoices')}
 const model=p.restricted?p.roles.agent:choice||p.roles.agent
 useEffect(()=>device.subscribe(e=>{
 if(e.type==='phase')F(e.name)
 if(e.type==='tool_start')E(v=>[...v,e])
 if(e.type==='tool_end')E(v=>[...v.slice(0,-1),e])
 if(e.type==='retry')S(t(e.reason)+' '+e.sec+' s')
 if(e.type==='fallbackModel')S(t('backupModel')+' · '+e.model)
 }),[p.lang])
 useEffect(()=>{
 function shortcut({detail:{action,up}}){
 if(action==='tap'&&!busy){if(p.hold){up?mic.stop():mic.start()}else mic.toggle()}
 if(action==='focus')document.querySelector('.entry textarea')?.focus()
 if(action==='stop'){mic.stop();hush();if(busy)call('cancel')}
 if(action==='repeat')repeat()
 if(action==='history')D(true)
 if(action==='photo')Y(true)
 if(action==='mute'){hush();U(!mute)}
 if(action==='technical'&&!p.restricted)call('homeModel',{technical:!p.technical})
 if(action==='picker')document.querySelector('.toolbar .picker')?.click()
 if(action==='newChat')document.querySelector('.bottom>button')?.click()
 if(['fast','quality'].includes(action)&&!p.restricted){
 const x=p.presets[action==='fast'?0:1];if(x){call('homeModel',x);C(x.model)}
 }
 }
 const off=device.subscribe(e=>{if(e.type==='hotkey'&&!busy)mic.toggle()})
 window.addEventListener('action',shortcut)
 return ()=>{off();window.removeEventListener('action',shortcut)}
 })
 async function send(text,option){
 if(!text.trim()||busy)return
 B(true);E([]);S('');F('understand');Q('')
 try{
 let resolved={}
 if(option&&turn){
 const kind=turn.answer.clarify
 resolved={...turn.resolved,[kind]:kind==='machine'?machines.find(v=>v.name===option)?.id:kind==='operation'?['drilling','milling','turning'].find(k=>t(k)===option):materials.find(v=>v.name===option)?.id}
 }
 const r=await call('ask',{question:text,model,machine:machine||turn?.answer.machine,chat:turn?.chat,resolved})
 if(r){if(turn)L(v=>[...v,turn]);A(r);if(!mute&&p.speak)speak(r.answer.speak,p,t,r.answer.language);requestAnimationFrame(()=>document.querySelector('.answer')?.scrollIntoView({block:'nearest'}))}else Q(text)
 }finally{B(false)}
 }
 return <main className={'home center '+(compact?'compact ':'')+(mic.phase?'recording ':'')+(busy?'working ':'')+(mic.reading?'reading':'')}>
 {target&&createPortal(<div className="row toolbar"><div className="machine"><Factory/><select aria-label={t('machine')} value={machine} onChange={e=>M(e.target.value)}><option value="">{t('machine')} · {t('auto')}</option>{machines.map(x=><option key={x.id} value={x.id}>{x.name}{x.sample?' · DEMO':''}</option>)}</select></div>
 <Picker home value={model} on={(model,remember)=>{C(model);call('homeModel',{model,remember})}}/></div>,target)}
 {photo&&<Photo chat={turn?.chat} model={model} question={q} close={()=>Y(false)} complete={r=>{if(turn)L(v=>[...v,turn]);I(r);A(r.turn);Q('');Y(false)}}/>}
 {scan&&turn?.id===scan.turn.id&&<Scan image={scan.image} findings={scan.findings}/>}
 {drawer&&<Chats close={()=>{D(false);if(historyOpen)navigate('home')}} select={select}/>}
 {previous.length>0&&<details className="earlier"><summary>{t('history')} · {previous.length}</summary>{previous.map(x=><Answer key={x.id} turn={x} send={send}/>)}</details>}
 <div className="assistant"><AudioLines/>{t('ai')}</div>
 {busy?<div className="stack work"><div className="row" role="status">{['understand','lookup',...events.some(e=>['calculate','compute_rpm'].includes(e.name))?['compute']:[],'write'].map((k,i,items)=><span key={k} className={'chip '+(k===phase?'shimmer':'')}>{i<items.indexOf(phase)?<Check/>:k===phase?<Loader2 className="spin"/>:null}{t(k)}</span>)} {status}</div><div className="line shimmer"/>{events.map((e,i)=><details key={i}><summary>{e.name} · {Object.values(e.args).join(' · ').slice(0,80)} {e.result?<Check/>:<Loader2 className="spin"/>}</summary><pre>{JSON.stringify(e,null,2)}</pre></details>)}<Button label="stop" icon={Square} onClick={()=>call('cancel')}/></div>:turn?<Answer key={turn.id} turn={turn} send={send}/>:<h1>{t('ask')}</h1>}
 <div className="center composer"><div className="live" aria-live="polite">{mic.phase?t(mic.phase)+' · '+t(mic.engine)+' '+mic.partial:mic.reading?t('speaking'):''}</div>
 <div className="halo"><button className={'primary orb '+(mic.phase||'')} style={{'--level':mic.level}} disabled={busy||mic.phase==='processing'} aria-label={t(mic.phase||'tap')} onPointerDown={e=>{if(p.hold){e.currentTarget.setPointerCapture(e.pointerId);mic.start()}}} onPointerUp={()=>{if(p.hold)mic.stop()}} onPointerCancel={mic.stop} onClick={e=>{if(!p.hold||!e.detail)mic.toggle()}}>{mic.phase?<Square size={64}/>:<Mic size={72}/>}</button></div>
 <form className="entry row" onSubmit={e=>{e.preventDefault();send(q)}}><Button only icon={ImagePlus} label="photo" className="ghost" onClick={()=>Y(true)}/><Button only icon={mute?VolumeX:Volume2} label="mute" className="ghost mute" aria-pressed={mute} onClick={()=>{hush();U(!mute)}}/><textarea onFocus={()=>H(true)} onBlur={()=>H(false)} value={q} aria-label={t('type')} placeholder={t('type')} rows={1} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(q)}}}/><button className="primary" aria-label={t('send')} disabled={!q.trim()||busy}><Send/></button></form>
 <div className="row bottom"><Effort model={model}/><Button only icon={MessageSquarePlus} label="newChat" onClick={()=>{A();L([]);I();Q('');C('');hush()}}/>{p.history&&<Button label="history" icon={History} only onClick={()=>D(true)}/>}</div>
 {!p.restricted&&p.presets.length>0&&<div className="row presets">{p.presets.filter(x=>list(p).some(m=>m.key===x.model)).map((x,i)=><button key={i} aria-pressed={x.model===model} onClick={()=>{C(x.model);call('homeModel',x)}}>{x.name}</button>)}</div>}</div>
 </main>
}
