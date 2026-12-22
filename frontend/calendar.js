function span(d,p){
 let a=p==='周'?monday(d):p==='日'?d:p==='年'?d.slice(0,4)+'-01-01':d.slice(0,7)+'-01'
 let b=date(a)
 if(p==='周')b.setDate(b.getDate()+6)
 else if(p==='年')b.setMonth(11,31)
 else if(p!=='日')b.setMonth(b.getMonth()+1,0)
 return [a,iso(b)]
}
function dates(a,b){let r=[];for(let d=a;d<=b;d=add(d,1))r.push(d);return r}
function lastOccurrence(x,d){
 let a=x.start.slice(0,10)
 if(d<a)return ''
 if(x.repeat==='每天')return d
 if(x.repeat==='每周')return add(d,-((date(d).getDay()-date(a).getDay()+7)%7))
 if(x.repeat==='不重复')return a
 let monthly=x.repeat==='每月',t=date(d)
 t.setDate(1)
 if(!monthly)t.setMonth(date(a).getMonth())
 for(let i=0;i<10;i++){
 let v=iso(t).slice(0,8)+a.slice(8)
 if(v<=d&&iso(date(v))===v)return v
 t.setMonth(t.getMonth()-(monthly?1:12))
 }
 return a
}
const offset=(a,b)=>Math.round((date(a)-date(b))/86400000)
function occurs(x,d){
 if(x.kind==='task')return inRange(x,d,d)
 if(x.kind!=='event')return false
 let s=lastOccurrence(x,d)
 return s&&offset(d,s)<=offset(x.end.slice(0,10),x.start.slice(0,10))
}
function agenda(d){
 return moneyAgenda(d)+A.filter(x=>occurs(x,d)).sort((a,b)=>a.start.slice(11).localeCompare(b.start.slice(11))).map(x=>{
 let n=x.kind==='task'?5:Math.max(0,S.event.indexOf(x.group))%5
 const time=x.full?'全天':(x.start||x.end).slice(11)
 const label='<span class="chip-name">'+esc(x.title)+'</span>'+(time?'<span class="chip-time">'+esc(time)+'</span>':'')
 return calendarHandle(x,d,btn(label,'edit '+x.id,'event c'+n,'拖动改期 · '+x.title+' '+x.group+' '+x.start+' — '+x.end))
 }).join('')
}
function navigation(p,options){
 return '<div class="tools">'+btn(icon('chevron-left'),'shift -1','','上一期')+field('','anchor',anchor,'date')+btn(icon('chevron-right'),'shift 1','','下一期')+btn('今天','today')+'<div class="grow"></div>'+options.map(v=>btn(v,'period '+v,v===p?'active':'plain')).join('')+'</div>'
}
function calendar(){
 let [a,b]=span(anchor,view),grid=['月','周'].includes(view)
 if(view==='月'){a=monday(a);b=add(monday(b),6)}
 const mobileList=grid?'<div class="mobileAgenda">'+dates(a,b).map(d=>{
 let items=agenda(d)
 return items?'<h4>'+d+'</h4>'+items:''
 }).join('')+'</div>':''
 return navigation(view,views)+'<section class="scroll"><div class="'+(grid?'calendar':'')+'">'+(grid?[...'一二三四五六日'].map(v=>'<center>周'+v+'</center>').join(''):'')+dates(a,b).map(d=>{
 let content=agenda(d)
 return '<div data-drop="'+d+'" class="day '+(d===today()?'current':'')+'">'+btn(grid?(d.endsWith('01')?d.slice(5):Number(d.slice(8))):d,'new event '+d,'plain','点击新增日程')+content+'</div>'
 }).filter((_,i)=>view!=='列表'||agenda(add(a,i))).join('')+(view==='列表'&&!dates(a,b).some(agenda)?empty('本月暂无安排'):'')+'</div>'+mobileList+'</section>'
}
function reminders(){
 let d=today(),n=now()
 return A.filter(x=>{
 if(x.kind==='task')return !done(x)&&x.end&&x.end.slice(0,10)<=add(d,7)
 if(x.kind!=='event'||!x.remind)return false
 let delta=offset(x.start.slice(0,10),x.remind.slice(0,10)),s=lastOccurrence(x,add(d,delta))
 return s&&add(s,-delta)+x.remind.slice(10)<=n&&add(s,offset(x.end.slice(0,10),x.start.slice(0,10)))+x.end.slice(10)>=n
 }).sort((x,y)=>x.end.localeCompare(y.end))
}
function notices(){return reminders().map(x=>btn(esc((x.kind==='event'?'日程提醒':late(x)?'已逾期':'即将截止')+' · '+x.title+' '+(x.kind==='task'?x.end.replace('T',' '):x.start.slice(11))),'edit '+x.id,late(x)?'danger link':'link')).join('')||empty('暂无提醒')}
