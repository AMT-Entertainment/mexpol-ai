const {app,BrowserWindow,ipcMain,session,dialog}=require('electron')
const path=require('node:path'), {pathToFileURL}=require('node:url')
const {Application:Store}=require('./core/application.cjs')
if(!app.isPackaged&&process.env.MEXPOL_TEST)app.setPath('userData',process.env.MEXPOL_TEST)
const url=pathToFileURL(path.join(__dirname,'index.html')).href
app.commandLine.appendSwitch('disable-background-networking')
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 const win=new BrowserWindow({width:1230,height:890,minWidth:760,minHeight:660,backgroundColor:'#f6f8fc',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
 const wc=win.webContents
 const store=new Store(app.getPath('userData'),e=>{if(!wc.isDestroyed())wc.send('progress',e)})
 store.daily();setInterval(()=>store.daily(),3600000).unref()
 wc.setWindowOpenHandler(()=>({action:'deny'}));wc.on('will-navigate',e=>e.preventDefault())
 session.defaultSession.setPermissionRequestHandler((web,p,cb)=>cb(web===wc&&web.getURL()===url&&['media','clipboard-sanitized-write'].includes(p)))
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}))
 ipcMain.handle('command',async(e,op,d)=>{
 if(e.sender!==wc||e.senderFrame!==wc.mainFrame||e.senderFrame.url!==url)return {error:'invalid'}
 try{
 if(op==='saveCode'){store.guard();const r=await dialog.showSaveDialog(win,{defaultPath:'Mexpol.txt'});if(r.filePath){store.guard();require('fs').writeFileSync(r.filePath,String(d.code),{mode:0o600})}return {}}
 return {value:await store.command(op,d)}
 }catch(err){return {error:/^[a-zA-Z]+$/.test(err.message)?err.message:'invalid'}}
 })
 win.loadURL(url)
 app.on('second-instance',()=>{win.restore();win.focus()})
})
app.on('window-all-closed',()=>app.quit())
