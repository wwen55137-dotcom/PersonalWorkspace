function metrics(data){
 return '<div class="metrics">'+data.map(([i,title,value],n)=>'<section><span class="badge c'+n+'">'+icon(i)+'</span><small>'+title+'</small><strong>'+value+'</strong></section>').join('')+'</div>'
}
function shares(k,a){
 let arr=a.filter(x=>x.kind===k)
 return section(k==='study'?'学习分类占比':'工作项目占比',unique(arr.map(x=>x.group||'未分类')).map(g=>{
 let n=sum(arr.filter(x=>(x.group||'未分类')===g)),p=Math.round(n*100/(sum(arr)||1))
 return '<p>'+esc(g)+' · '+duration(n)+' ('+p+'%)</p><progress max="100" value="'+p+'"></progress>'
 }).join('')||empty())
}
function stats(){
 let [a,b]=span(anchor,period),items=A.filter(x=>x.day>=a&&x.day<=b),tasks=rows('task').filter(x=>inRange(x,a,b))
 let study=items.filter(x=>x.kind==='study'),work=items.filter(x=>x.kind==='work')
 let points=unique(dates(a,b).map(d=>period==='年'?d.slice(0,7):d)).map(d=>[d,sum(study.filter(x=>x.day.startsWith(d))),sum(work.filter(x=>x.day.startsWith(d)))])
 let max=Math.max(1,...points.flatMap(x=>x.slice(1)))
 let heat=dates(...span(anchor,'年')).map(d=>{
 let n=sum(A.filter(x=>['study','work'].includes(x.kind)&&x.day===d))
 return '<i class="h'+Math.min(4,Math.ceil(n/60))+'" title="'+d+' '+duration(n)+'"></i>'
 }).join('')
 return navigation(period,['日','周','月','年'])+metrics([['book-open','学习时长',duration(sum(study))],['briefcase','工作时长',duration(sum(work))],['circle-check','完成率 · 已完成',rate(tasks)+' · '+tasks.filter(done).length+' 项'],['clock','逾期任务',tasks.filter(late).length+' 项']])+
 section('学习与工作趋势','<small>'+a+' 至 '+b+'</small><p class="legend">学习　<span>工作</span> · 分钟</p><div class="chart">'+points.map(([d,s,w])=>'<div><div class="bars">'+[s,w].map(n=>'<b style="height:'+130*n/max+'px" ><em>'+n+'</em></b>').join('')+'</div>'+d.slice(5)+'</div>').join('')+'</div>')+
 '<div class="grid">'+shares('study',items)+shares('work',items)+'</div>'+section(anchor.slice(0,4)+' 年投入热力图 · 每级 1 小时','<div class="heat">'+heat+'</div>')
}

