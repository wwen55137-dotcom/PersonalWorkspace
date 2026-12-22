let miniAnchor=''
function miniCalendar(t){
 let m=miniAnchor||t,[a,b]=span(m,'月')
 let cells=dates(monday(a),add(monday(b),6)).map(d=>btn(d.slice(8)*1,'pickDay '+d,[d===t?'selected':'',d<a||d>b?'outside':'',A.some(x=>occurs(x,d))||moneyAgenda(d)?'marked':''].join(' '),d).replace('<button','<button data-drop="'+d+'"')).join('')
 return '<div class="minihead">'+m.slice(0,4)+' 年 '+Number(m.slice(5,7))+' 月<div class="grow"></div>'+btn(icon('chevron-left'),'mini '+add(a,-1),'plain','上月')+btn(icon('chevron-right'),'mini '+add(b,1),'plain','下月')+'</div><div class="mini">'+[...'一二三四五六日'].map(v=>'<small>'+v+'</small>').join('')+cells+'</div>'
}
function weekly(start){
 let points=dates(start,add(start,6)).map(d=>['study','work'].map(k=>sum(rows(k).filter(x=>x.day===d))))
 let max=Math.max(1,...points.flat())
 return '<small class="legend">学习　<span>工作</span> · 分钟</small><div class="weekly">'+points.map((pair,i)=>'<div><div>'+pair.map(n=>'<i title="'+n+' 分钟" style="height:'+Math.max(2,n/max*84)+'px"></i>').join('')+'</div>'+('一二三四五六日'[i])+'</div>').join('')+'</div>'
}
function home(){
 let t=today(),[a,b]=span(t,'周'),hour=new Date().getHours(),part=hour<6?'夜深了':hour<12?'早上好':hour<18?'下午好':'晚上好'
 let shown=(id,html)=>look.hidden?.includes(id)?'':html
 let jump=k=>btn(icon('chevron-right'),'go '+k,'plain','查看'+names[k])
 let block=(id,glyph,title,k,html)=>shown(id,section('<span>'+icon(glyph)+title+'</span>'+jump(k),html))
 let quick=['study','work','task','event'].map((k,i)=>btn(icon(icons[i+1])+['随手记','工作','待办','日程'][i],'new '+k)).join('')+btn(icon('wallet')+'记账','finNew bill')+btn(icon('notebook-pen')+'写日记','diaryNew')
 let hero=`<div class="welcome"><div><small>${new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}</small><h1>${part}，${esc(S.name)}</h1>${shown('quick','<div class="quick">'+quick+'</div>')}</div></div>`
 let tasks=rows('task'),focus=tasks.filter(x=>!done(x)&&inRange(x,t,t)).sort((x,y)=>'高中低'.indexOf(x.priority)-'高中低'.indexOf(y.priority))
 let values=[duration(sum(rows('study').filter(x=>x.day===t))),duration(sum(rows('work').filter(x=>x.day===t))),focus.length+' 项',money(flow(t,'日').cost)]
 let numbers=shown('numbers','<div class="tiles">'+['study','work','task','finance'].map((k,i)=>btn(icon(icons[Object.keys(names).indexOf(k)])+'<div><small>'+['今日学习','今日工作','今日待办','今日支出'][i]+'</small><strong>'+values[i]+'</strong></div>','go '+k,'nav-'+k)).join('')+'</div>')
 let left=shown('diary',daySummary())+block('focus','circle-check-big','今日重点','task','<small>本周任务完成率　'+rate(tasks.filter(x=>inRange(x,a,b)))+'</small>'+(focus.slice(0,5).map(x=>item(x,true)).join('')||blank('今日待办已清空','task')))
 left+=block('week','chart-spline','本周投入','stats',weekly(a))
 left+=shown('recent',['study','work'].map(k=>section('最近'+names[k]+jump(k),rows(k).slice(0,3).map(x=>item(x,true)).join('')||blank('还没有'+names[k],k))).join(''))
 let right=shown('month',section('日历'+jump('event'),miniCalendar(t)+'<h4>今日日程</h4>'+(agenda(t)||btn(icon('plus')+'安排今天','new event','link'))))
 right+=block('due','bell','近期提醒','event',notices())
 let month=flow(t,'月'),plans=entries('budget').filter(x=>x.at<=t&&x.until>=t).map(x=>cardRow(esc(x.name||labelOf(x.category)||x.type),money(F.used[x.id])+' / '+money(x.amount))+progressMoney(F.used[x.id],x.amount)).join('')
 plans+=entries('goal').map(g=>{let n=total(entries('saving').filter(x=>x.target===g.id&&x.at>=month.a&&x.at<=month.b),x=>x.amount);return cardRow(esc(g.name),money(n)+' / '+money(g.plan))+(g.plan?progressMoney(n,g.plan):'')}).join('')
 right+=block('goals','target','本月目标与预算','finance',plans||btn(icon('plus')+'设置月预算','finNew budget','link'))
 return hero+numbers+'<div class="bento">'+(left?'<div>'+left+'</div>':'')+(right?'<div>'+right+'</div>':'')+'</div>'+shown('cash',moneyHome())
}
