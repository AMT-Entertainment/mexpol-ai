import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Menu,Lock,LockOpen,ShieldCheck,Mic} from 'lucide-react'
import "@fontsource-variable/inter"
import './style.css'
import {Providers,Roles,Traffic,Picker,Field} from './providers'
import {Context,useApp,translate,Brand,Button,Modal,ErrorBox,Pin,Wizard} from './ui'
function Home(){const {t}=useApp();return <main className="center"><Picker value={useApp().state.p.roles.agent} on={model=>device.call('homeModel',{model,remember:true})}/><h1>{t('ask')}</h1><button className="primary orb"><Mic size={70}/></button><input placeholder={t('type')}/></main>}
function Shell(){
 const {state,t,call,page,navigate}=useApp()
 const [menu,M]=useState(false)
 return <><header><Brand/><div className="row"><Button label={state.open?'lock':'unlock'} only icon={state.open?LockOpen:Lock} onClick={()=>state.open?call('lock'):navigate('settings')}/><Button label="menu" icon={Menu} onClick={()=>M(!menu)}/></div></header>
 {menu&&<Modal close={()=>M(false)}><div className="stack">{['home','machines','knowledge','settings'].map(x=><Button key={x} label={x} onClick={()=>{M(false);navigate(x)}}/>)}</div></Modal>}
 <ErrorBox/>{page==='home'?<Home/>:<main><Button label="home" onClick={()=>navigate('home')}/><h1>{t(page)}</h1>{page==='settings'&&<><Providers/><Roles/></>}</main>}</>
}
function App(){
 const [state,S]=useState(null),[error,setError]=useState(''),[page,G]=useState('home'),[pending,D]=useState('')
 const refresh=async()=>S((await device.call('state')).value)
 async function call(op,data){setError('');const r=await device.call(op,data);await refresh();if(r.error){setError(r.error);return false}return r.value??true}
 useEffect(()=>{refresh();let last=0;function touch(){if(Date.now()-last>5000){device.call('activity');last=Date.now()}}
 window.addEventListener('keydown',touch);window.addEventListener('pointerdown',touch)
 device.subscribe(e=>{if(e.type==='lock')refresh()})},[])
 useEffect(()=>{if(state?.open){const id=setInterval(refresh,2000);return ()=>clearInterval(id)}},[state?.open])
 if(!state)return null
 const {p,step,open}=state,t=(...a)=>translate(p.lang,...a)
 document.documentElement.lang=p.lang;document.documentElement.dataset.theme=p.theme
 const setup=d=>call('setup',{step,...d}),set=d=>call('settings',d)
 const admin=x=>!['home','machines'].includes(x)
 function navigate(x){setError('');if(admin(x)&&!open)return D(x);if(admin(page)&&!admin(x)&&p.leave)call('lock');G(x)}
 const required=!open&&((step<13&&state.pin)||(step===13&&admin(page)))
 return <Context.Provider value={{state,t,call,refresh,setup,set,page,navigate,error,setError}}>
 {required||pending?<main className="wizard"><div><Pin done={()=>{if(pending)G(pending);D('')}} close={step===13?()=>{D('');G('home');setError('')}:null}/><ErrorBox/></div></main>:step<13?<Wizard/>:<Shell/>}
 <Traffic/><footer><ShieldCheck size={18}/>{t('notice')}</footer></Context.Provider>
}
createRoot(document.getElementById('root')).render(<App/>)
