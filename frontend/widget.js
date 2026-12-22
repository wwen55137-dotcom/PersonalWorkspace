const channel=new BroadcastChannel('workspace-desktop')
const send=text=>window.chrome?.webview?.postMessage(text)
let selected=today(), follow=true, showAll=false, busy=false, last=''
function drawWidget(){
 const t=today(),d=selected,[a,b]=span(d,'月')
 const tasks=rows('task'),dayTasks=tasks.filter(x=>inRange(x,d,d))
 const list=(showAll?tasks.filter(x=>!done(x)):dayTasks).sort((x,y)=>Number(done(x))-Number(done(y))||Number(!!late(y))-Number(!!late(x))||'高中低'.indexOf(x.priority)-'高中低'.indexOf(y.priority))
 const cells=dates(monday(a),add(monday(b),6)).map(day=>{
 const classes=[day===d?'selected':'',day===t?'today':'',day<a||day>b?'muted':'',A.some(x=>x.kind==='task'?!done(x)&&inRange(x,day,day):occurs(x,day))||moneyAgenda(day)?'marked':'']
 return btn(+day.slice(8),'day '+day,classes.join(' '),day).replace('<button','<button data-drop="'+day+'"')
 }).join('')
 const events=rows('event').filter(x=>occurs(x,d)).sort((a,b)=>a.start.localeCompare(b.start)).map(x=>calendarHandle(x,d,btn(esc((x.full?'全天':x.start.slice(11))+'　'+x.title),'open event '+d,'event'))).join('')+moneyAgenda(d)
 const todo=list.map(x=>'<div class="row">'+btn(icon(done(x)?'circle-check':'circle'),'check '+x.id,done(x)?'checked':'',done(x)?'重新打开':'完成')+calendarHandle(x,showAll?(x.start||x.end||x.day).slice(0,10):d,btn(esc(x.title)+(x.end?'<small>'+esc(x.end.replace('T',' '))+'</small>':''),'open task '+x.id,'task '+(done(x)?'strike':late(x)?'late':'')))+'</div>').join('')
 root.innerHTML='<header><b>'+Number(d.slice(0,4))+' 年 '+Number(d.slice(5,7))+' 月</b>'+btn('今天','today','blue')+btn(icon('chevron-left'),'prev','','上月')+btn(icon('chevron-right'),'next','','下月')+'</header>'+
 '<div class="month">'+[...'一二三四五六日'].map(k=>'<small>'+k+'</small>').join('')+cells+'</div>'+
 '<section><header><b>'+ (t===d?'今天':d.slice(5))+' · 日程</b>'+btn(icon('plus'),'open newEvent '+d,'blue','新增日程')+'</header>'+(events||'<small>暂无日程</small>')+'</section>'+
 '<section><header><b>待办　'+list.filter(x=>!done(x)).length+'</b>'+btn(showAll?'全部未完成':'当日清单','scope','blue','切换清单范围')+btn(icon('plus'),'open newTask '+d,'blue','新增待办')+'</header>'+(todo||'<small>没有待办事项</small>')+'</section>'
 refresh()
}
function lockWidget(text){
 last='';A=[];S=null;F=null
 root.innerHTML='<div class="locked">'+icon('calendar-check')+'<b>'+text+'</b>'+btn('打开工作台','open home','blue')+'</div>'
 refresh()
}
async function updateWidget(){
 if(busy)return
 busy=true
 try{
 if(follow)selected=today()
 const ready=await api('/ready')
 if(ready!=='active'){lockWidget('请在主窗口登录');return}
 const data=await api('/desktop/state')
 let pref={}
 try{pref=JSON.parse(localStorage.getItem('workspace.appearance.v1'))||{}}catch{}
 document.body.classList.toggle('dark',pref.mode==='system'?matchMedia('(prefers-color-scheme: dark)').matches:data.settings.dark)
 const signature=JSON.stringify(data)+now()+selected
 if(signature===last)return
 last=signature;A=data.items;S=data.settings;F={entries:data.finance}
 drawWidget()
 }catch{lockWidget('正在重新连接…')}finally{busy=false}
}
document.onclick=async e=>{
 const control=e.target.closest('[data-act]')
 if(!control)return
 let [action,arg,value]=control.dataset.act.split(' ')
 if(action==='open')return send([arg,value].filter(Boolean).join(' '))
 if(action==='finEdit')return send('event '+selected)
 if(!S)return
 if(action==='check'){
 const task=A.find(x=>x.id==arg)
 control.disabled=true
 try{await api('/desktop/task/'+arg,{completed:!done(task)});channel.postMessage('changed')}
 finally{last='';await updateWidget()}
 return
 }
 if(action==='scope')showAll=!showAll
 else{
 const [a,b]=span(selected,'月')
 selected=action==='today'?today():action==='day'?arg:action==='prev'?add(a,-1):add(b,1)
 follow=selected===today();showAll=false
 }
 drawWidget()
}
channel.onmessage=e=>{if(e.data==='logout')lockWidget('请在主窗口登录');else updateWidget()}
window.addEventListener('focus',updateWidget)
setInterval(updateWidget,10000)
updateWidget()
