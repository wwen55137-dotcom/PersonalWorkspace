const $=s=>document.querySelector(s),root=$('#root'),modal=$('dialog')
let S,A=[],page='home',filters={},cards=false,view,anchor,period='周',timer
const names={home:'首页概览',study:'学习记录',work:'工作记录',task:'待办事项',event:'日程管理',finance:'个人记账',diary:'生活日记',stats:'数据统计',settings:'系统设置'}
const icons=['layout-dashboard','book-open','briefcase-business','circle-check-big','calendar-days','wallet','notebook-pen','chart-no-axes-column','settings-2']
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const icon=n=>'<i data-lucide="'+n+'"></i>'
const btn=(label,action,cls='',title='')=>'<button type="button" class="'+cls+'" data-act="'+esc(action)+'" title="'+esc(title)+'">'+label+'</button>'
const opts=(a,v)=>a.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')
const select=(key,a,v)=>'<select name="'+key+'">'+opts(a,v)+'</select>'
const statusList=['待完成','进行中','已完成'],views=['月','周','日','列表']
const date=d=>new Date(d+'T00:00'),iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const today=()=>iso(new Date()),add=(d,n)=>{let t=date(d);t.setDate(t.getDate()+n);return iso(t)}
const monday=d=>add(d,-((date(d).getDay()+6)%7))
const rows=k=>A.filter(x=>x.kind===k),done=x=>x.status==='已完成',now=()=>today()+'T'+new Date().toTimeString().slice(0,5)
const late=x=>!done(x)&&x.end&&x.end<now()
const sum=a=>a.reduce((n,x)=>n+x.minutes,0),duration=n=>(n>=60?Math.floor(n/60)+' 小时 ':'')+(n%60||!n?n%60+' 分钟':'')
const rate=a=>a.length?Math.round(100*a.filter(done).length/a.length)+'%':'—'
const empty=(s='暂无记录')=>'<div class="empty">'+s+'</div>'
const section=(title,html)=>'<section><h3>'+title+'</h3>'+html+'</section>'
function blank(message,k){
 return '<div class="empty">'+icon(icons[Object.keys(names).indexOf(k)])+'<small>'+message+'</small>'+btn(icon('plus')+'新增'+names[k],'new '+k,'link')+'</div>'
}
function toast(message,error=false){
 let el=$('output')
 ;(modal.open?modal:document.body).append(el)
 el.classList.toggle('error',error)
 el.classList.toggle('completed',String(message).startsWith('已完成 ·'))
 el.textContent=message;el.hidden=false;clearTimeout(timer)
 timer=setTimeout(()=>el.hidden=true,3500)
}
let requests=0
async function api(path,data){
 requests++;document.body.classList.add('busy')
 try{return await requestData(path,data)}
 finally{if(!--requests)document.body.classList.remove('busy')}
}
async function requestData(path,data){
 let r=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Workspace':'1'},body:JSON.stringify(data)})
 if(r.status===401){if(S)location.reload();throw Error('请登录')}
 if(r.ok&&data!==undefined&&window.desktopUpdates)window.desktopUpdates.postMessage(path.endsWith('/logout')?'logout':'changed')
 let v=await r.json()
 if(!r.ok)throw Error(v.detail||'操作失败')
 return v
}
async function sync(){let r=await api('/api/state');F=await api("/api/finance");S=r.settings;A=r.items;window.copies=r.backups;view??=S.view;anchor??=today();render()}
async function post(path,data={},msg='已保存'){await api('/api/'+path,data);modal.close();await sync();toast(msg)}
function refresh(){
 document.querySelectorAll('button[title]:not([title=""])').forEach(el=>{if(!el.textContent.trim())el.setAttribute('aria-label',el.title)})
 lucide.createIcons()
}
function pop(title,html,submit){
 if(modal.querySelector('output'))document.body.append($('output'))
 modal.innerHTML='<form id="edit"><h2>'+title+btn(icon('x'),'close','plain','关闭')+'</h2>'+html+(submit?'<footer>'+btn('取消','close')+'<button class="primary">保存</button></footer>':'')+'</form>'
 if(submit)$('#edit').onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(e.target)))}
 modal.onclose=()=>{if(modal.querySelector('output'))document.body.append($('output'))}
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;refresh()
}
window.addEventListener('unhandledrejection',e=>{
 toast(e.reason?.message||'操作未成功，请重试',true)
})

