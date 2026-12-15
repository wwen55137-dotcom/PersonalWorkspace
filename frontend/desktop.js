const desktopBridge=location.port==='18761'&&window.chrome?.webview
if(desktopBridge){
 const updates=window.desktopUpdates=new BroadcastChannel('workspace-desktop')
 const editing=()=>modal.open||dirtyNote()||!!document.activeElement.closest('input,textarea,select')
 updates.onmessage=()=>{if(S&&!editing()&&['home','task','event','stats'].includes(page))sync()}
 desktopBridge.addEventListener('message',async e=>{
 if(!S||e.data==='home')return
 if(editing()){toast('请先完成当前编辑');return}
 const [action,value]=e.data.split(' ')
 if(action==='task'){
 const x=A.find(r=>r.id===Number(value)&&r.kind==='task')
 if(x)editor('task',x)
 else{page='task';filters={};await sync()}
 }else if(/^\d{4}-\d\d-\d\d$/.test(value)){
 if(action==='event'){page='event';anchor=value;view='日';await sync()}
 if(action==='newTask')editor('task',{start:value+'T'+now().slice(11)},value)
 if(action==='newEvent')editor('event',{},value)
 }
 })
}
