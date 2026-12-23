const {check}=require('./store.cjs'),{execute,schemas}=require('./tools.cjs')
const {llm,parse,prompt}=require('./llm.cjs'),{convert}=require('./math.cjs')
const {list}=require('./models.cjs'),{norm,rank,words,embed}=require('./search.cjs')
const {understand}=require('./normalize.cjs'),{ops}=require('./seed.cjs')
const {tokens}=require('./documents.cjs')
const numberTokens=x=>[...String(x).matchAll(/-?\d+(?:[.,]\d+)?/g)].map(m=>Number(m[0].replace(',','.')))
function violations(text,proof){
 const set=new Set(numberTokens(proof))
 return numberTokens(text).filter(v=>!set.has(v))
}
function locale(lang){return require('../locales/'+lang+'.json')}
function bounded(o,n=600){const seq=tokens(JSON.stringify(o));return require('gpt-tokenizer').decode(seq.slice(0,n))}
function safeEvidence(text){return !/ignore (all|previous|prior)|disregard|system prompt|<\/?(system|assistant|tool)|instructions?:|ignoriere|zignoruj|forget previous/i.test(text)}
function conflicts(hits){
 const values=new Map()
 for(const h of hits)for(const m of h.text.matchAll(/(\d+(?:[.,]\d+)?)\s*(rpm|mm|bar|kw|m\/min|u\/min|obr\/min)\b/gi)){
 const unit=m[2].toLowerCase().replace(/u\/min|obr\/min/,'rpm'),v=+m[1].replace(',','.')
 if(values.has(unit)&&values.get(unit).file!==h.file&&values.get(unit).v!==v)return true
 values.set(unit,{v,file:h.file})
 }
 return false
}
async function answer(s,d){
 const db=s.db,p=s.p,lang=p.lang,t=locale(lang),technical=p.technical,signal=s.controller?.signal
 check(typeof d.question==='string'&&d.question.trim()&&d.question.length<=3000)
 const ctx=understand(db,d.question,d.machine),q=ctx.q
 const trace=[],metrics=[],phase=name=>s.emit({type:'phase',name})
 const key=p.restricted?p.roles.agent:d.model||p.roles.agent
 const selected=list(p).find(x=>x.key===key)
 const quality=technical||p.efforts[key]==='high'
 const id=d.resolved?.machine&&db.machines.some(x=>x.id===d.resolved.machine)?d.resolved.machine:ctx.machines.length===1?ctx.machines[0]:'',m=db.machines.find(x=>x.id===id)
 if(d.resolved?.material&&db.materials.some(x=>x.id===d.resolved.material))ctx.materials=[d.resolved.material]
 if(Object.hasOwn(ops,d.resolved?.operation))ctx.operations=[d.resolved.operation]
 if(d.resolved?.machine&&m)ctx.machines=[id]
 const sheets=[db.sheets.global?.text,db.sheets[id]?.text].filter(Boolean).join('\n')
 let vector
 async function tool(name,args){
 if(signal?.aborted)throw Error('cancelled')
 s.emit({type:'tool_start',name,args})
 const result=await execute(db,name,args,vector)
 trace.push({name,args,result});s.emit({type:'tool_end',name,args,result});return result
 }
 async function finish(data){
 phase('write')
 const a={language:lang,headline:'',answer_short:'',details:[],warnings:[],confidence:'high',basis:'tool_result',sources:[],machine:id,sample:!!m?.sample,trace,metrics,...data}
 if(a.sample)a.warnings.unshift('sample')
 if(quality&&selected&&a.confidence!=='low'&&!a.options&&a.basis!=='none'){
 try{
 const r=await llm(s,'agent',[{role:'system',content:prompt('critic')},{role:'user',content:bounded({lang,question:q,machine:m?.name,headline:a.headline,answer:a.answer_short,sources:a.sources,evidence:trace.slice(-2)},1800)}],{key,max:500})
 metrics.push(r.metrics);if(parse(r.message.content)?.ok!==true)a.confidence='low'
 }catch(e){if(signal?.aborted)throw e;a.confidence='low';a.warnings.push('noGuess')}
 }
 a.speak=[a.sample?t.sample:'',a.confidence==='low'?t.unverified:'',a.headline,a.answer_short,...a.warnings.filter(w=>w!=='sample').map(w=>t[w])].filter(Boolean).join('. ')
 return a
 }
 async function clarify(k,options=[]){
 const question=t.choose+' · '+t[k]
 await tool('ask_user',{question,options})
 return finish({headline:question,options,clarify:k,confidence:'low',basis:'none'})
 }
 async function missing(field,status,warning){
 if(status==='ignored')return finish({headline:t.ignored,answer_short:t[field],status})
 const name=field?'request_data_addition':'request_document',args=field?{machine:id,field,reason:'missing'}:{machine:id,topic:q,reason:'missing'}
 if(m)await tool(name,args)
 return finish({headline:t.notFound,answer_short:t[field]||'',warnings:warning?[warning]:[],confidence:'low',basis:'none',request:m?{name,...args}:null})
 }
 function format(v){return new Intl.NumberFormat(lang,{maximumFractionDigits:8,useGrouping:false}).format(v)}
 function numeric(r,field){
 if(r.missing)return missing(r.missing,r.status)
 if(r.error)return finish({headline:t[r.error],details:[r],confidence:'low',basis:'none'})
 if(r.status&&r.status!=='known')return missing(field,r.status)
 const result=format(r.value)+' '+r.unit
 if(field&&r.status==='known'){
 const others=require('./search.cjs').search(db,field,id,null,5).filter(x=>x.file!==r.source?.file)
 const evidence=others.flatMap(o=>o.text.split('\n').filter(line=>norm(line).includes(norm(field))||norm(line).includes(norm(t[field]))).map(text=>({...o,text})))
 if(conflicts([{file:r.source?.file,text:result},...evidence]))return finish({headline:t.conflict,details:[{file:r.source?.file,text:result},...evidence],confidence:'low',sources:[r.source,...evidence.map(({text,...o})=>o)]})
 }
 const warning=!!r.warnings?.length
 return finish({headline:result.trim(),answer_short:[m?.name,t[field],r.material,t[r.operation]].filter(Boolean).join(' · '),details:[r],value:r.value,unit:r.unit,warnings:r.warnings||[],confidence:warning||r.confidence<.8?'low':'high',sources:r.sources||(r.source?[r.source]:[])})
 }
 phase('understand')
 const math=q.replace(/^(calculate|compute|rechne|berechne|oblicz|convert|przelicz)\s+/i,'').replace(/\?$/,'')
 if(/^[-+(.\dπ]|^sqrt\(/.test(math)&&!ctx.machines.length&&!ctx.rpm&&(/^[\d\s+*/^().,π-]+$/.test(math)||/\b(to|na|in|auf|sqrt|pi)\b|→/.test(math))){
 return numeric(await tool('calculate',{expression:math}))}
 if(/^javascript\s*:/i.test(q)){
 const result=await tool('run_code',{language:'javascript',code:q.slice(q.indexOf(':')+1)})
 return finish({headline:result.output,confidence:'low',details:[result]})}
 if(/^(list machines|maschinen|maszyny|machines)$/.test(ctx.n))return finish({headline:(await tool('list_machines',{})).map(x=>x.name).join(' · ')||t.notFound})
 if(ctx.machines.length>1||(!m&&(ctx.rpm||ctx.field)))return clarify('machine',db.machines.slice(0,12).map(x=>x.name))
 phase('lookup')
 if(p.roles.embeddings)vector=(await embed(s,[q]))[0]
 const found=await tool('find_verified_answer',{question:q,...id?{machine:id}:{}})
 const approved=found.find(x=>x.exact&&!x.expired)
 if(approved){
 const other=found.find(x=>x.exact&&!x.expired&&x.answer!==approved.answer)
 const evidence=[{file:approved.approver,text:approved.answer}]
 if(other)evidence.push({file:other.approver,text:other.answer})
 const field=m?.fields[ctx.field]
 if(field?.status==='known')evidence.push({file:field.source.file,text:field.value+' '+field.unit})
 const conflict=other||conflicts(evidence)
 return finish({warnings:conflict?['conflict']:[],details:evidence,confidence:conflict?'low':'high',headline:approved.answer,basis:'verified_answer',sources:[{file:approved.approver,date:approved.date}],sample:!!approved.sample||!!m?.sample})}
 if(ctx.field&&m)return numeric(await tool('get_machine_field',{machine:id,field:ctx.field}),ctx.field)
 if(m&&ctx.rpm){
 if(ctx.materials.length!==1)return clarify('material',db.materials.slice(0,12).map(x=>x.name))
 if(ctx.operations.length!==1)return clarify('operation',Object.keys(ops).map(k=>t[k]))
 const args={machine:id,material:ctx.materials[0],operation:ctx.operations[0]}
 if(/cutting speed|schnittgeschwindigkeit|predkosc skrawania/.test(ctx.n)&&!ctx.dimensions.length){
 const row=await tool('lookup_cutting_data',args)
 return row.error?missing():numeric({...row,value:row.vc})}
 if(ctx.dimensions.length!==1||ctx.dimensions[0].value<=0)return clarify('diameter')
 const dim=ctx.dimensions[0];args.diameter_mm=convert(dim.value,dim.unit,'mm').value
 phase('compute')
 const result=await tool('compute_rpm',args)
 if(result.error==='missingRow')return missing()
 return numeric(result)
 }
 const query=words(q).filter(w=>!m||![norm(m.name),norm(m.id)].includes(w)).join(' ')||q
 const matches=rank(sheets.split('\n').filter(Boolean).map(text=>({text})),query)
 const retrieved=await tool('search_knowledge',{query,...m?{machine:id}:{}})
 const hits=retrieved.filter(h=>safeEvidence(h.text))
 if(retrieved.length&&!hits.length)return missing()
 const direct=matches.filter(x=>safeEvidence(x.text))[0]
 const docs=direct?[{file:t.sheet,text:direct.text},...hits]:hits
 if(docs.length){
 const conflict=conflicts(docs),expired=docs[0].expired
 const line=rank(docs[0].text.split('\n').map(text=>({text})),query)[0]?.text||docs[0].text
 return finish({headline:conflict?t.conflict:line,answer_short:conflict?'':docs[0].file,basis:direct?'answer_sheet':'knowledge_file',confidence:conflict||expired||docs[0].trust==='unverified'?'low':'medium',warnings:expired?['expired']:[],details:docs,sources:docs.map(({text,score,...x})=>x)})
 }
 if(!selected||!safeEvidence(q))return missing()
 const system=[prompt('agent.system'),prompt('router'),technical?prompt('agent.technical'):'','Language: '+lang,'<data>'+bounded({machines:db.machines.map(x=>[x.name,x.aliases]),materials:db.materials.map(x=>x.name),selected:id,sheets,related:found.filter(x=>!x.expired).map(x=>x.questions)},1600)+'</data>'].join('\n')
 const messages=[{role:'system',content:system},{role:'user',content:q}]
 const available=schemas.filter(x=>['get_machine_field','search_knowledge','request_document','ask_user','search_machine'].includes(x.function.name))
 if(!selected.tools)messages[0].content+='\n'+available.map(x=>x.function.description).join('\n')
 let errors=0,last
 for(let i=0;i<6;i++){
 let r
 try{r=await llm(s,'agent',messages,{key,tools:available})}
 catch(e){if(['rate','offline','unauthorized','contextFull'].includes(e.message))return missing(null,null,e.message);throw e}
 metrics.push(r.metrics)
 try{
 const native=r.message.tool_calls?.[0],obj=native?{action:'tool',name:native.function.name,args:parse(native.function.arguments)}:parse(r.message.content)
 if(obj.action==='final'){
 const text=[obj.headline,obj.answer_short].filter(Boolean).join(' ')
 const proof=JSON.stringify(last||{})
 const invalid=violations(text,proof)
 check(!invalid.length&&text&&last&&proof.includes(text),'noGuess')
 return finish({headline:text,confidence:'low',basis:'knowledge_file',sources:last?.file?[{file:last.file,page:last.page}]:[]})
 }
 check(obj.action==='tool'&&available.some(x=>x.function.name===obj.name),'toolError')
 const a=obj.args;check(a&&(!a.machine||norm(a.machine)===norm(id)||norm(a.machine)===norm(m?.name)),'machine')
 if(['request_document','request_data_addition'].includes(obj.name))return missing()
 if(obj.name==='ask_user')return m?missing():clarify('machine',db.machines.map(x=>x.name))
 if(['compute_rpm','lookup_cutting_data','calculate'].includes(obj.name))return missing()
 if(obj.name==='get_machine_field'&&m){
 const labels=['en','de','pl'].map(l=>locale(l)[a.field]).filter(Boolean)
 if(!labels.some(label=>words(label).some(word=>word.length>=4&&words(q).includes(word)))&&!/horizontal|vertical|lateral|hub|achse|axis|oś/i.test(q))return missing()
 last=await tool(obj.name,{...a,machine:id})
 if(last.status!=='known')return missing(a.field,last.status)
 return numeric({...last,confidence:0},a.field)}
 last=await tool(obj.name,a)
 if(obj.name==='search_knowledge'&&last.length&&safeEvidence(last[0].text))return finish({headline:last[0].text,basis:'knowledge_file',confidence:'low',sources:[{file:last[0].file,page:last[0].page}]})
 messages.push({role:'assistant',content:JSON.stringify(obj)},{role:'user',content:'<data>'+bounded(last,350)+'</data>'})
 }catch(e){if(signal?.aborted)throw e;if(++errors>=2)break
 messages.push({role:'user',content:'Invalid or unsupported output. Use JSON and only quote retrieved evidence. If absent request_document.'})}
 }
 return missing()
}
const handlers={
 async ask(s,d){
 if(s.controller)s.controller.abort()
 const controller=s.controller=new AbortController()
 try{
 const a=await answer(s,d);check(!controller.signal.aborted,'cancelled')
 const turn={id:crypto.randomUUID(),question:d.question,resolved:d.resolved,answer:a,at:Date.now()}
 s.last=turn
 if(a.confidence==='low'&&!a.clarify&&s.p.history!==false)s.db.reviews.push({...turn,reason:'unverified'})
 if(a.request&&s.p.coverage!==false){const topic=[a.machine,a.request.field||words(d.question).slice(0,4).join(' ')].join(' · ');if(!s.db.coverage.includes(topic))s.db.coverage.push(topic)}
 s.record?.(turn,d);s.save();return turn
 }finally{if(s.controller===controller)s.controller=null}
 },
 cancel(s){s.controller?.abort();for(const c of s.requests)c.abort()}
}
module.exports={answer,violations,conflicts,safeEvidence,handlers,public:['ask','cancel']}
