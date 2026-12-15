function lineChart(points){
 const min=Math.min(0,...points.map(v=>v[1])),max=Math.max(1,...points.map(v=>v[1]))
 let xy=points.map(([,v],i)=>[10+480*i/Math.max(1,points.length-1),130-115*(v-min)/(max-min)])
 return `<svg class="moneyline" viewBox="0 0 500 145" role="img"><path d="M10 15 H490 M10 72 H490 M10 130 H490" stroke="var(--line)"/><polyline points="${xy.join(' ')}" stroke="var(--chart-green)" stroke-width="2.5" fill="none"/>${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${xy.length>60?2:4}" fill="var(--chart-green)"><title>${points[i][0]} · ${money(points[i][1])}</title></circle>`).join('')}</svg>`+cardRow(points[0][0]+' → '+points.at(-1)[0],money(min)+' ~ '+money(max))
}
function comparison(points){
 let max=Math.max(1,...points.flatMap(p=>p.slice(1)))
 return '<small>绿色收入 · 橙色支出</small><div class="cashbars">'+points.map(([label,i,c])=>`<div title="${label} 收入 ${money(i)} 支出 ${money(c)}"><div><i style="height:${120*i/max}px"></i><i style="height:${120*c/max}px"></i></div>${label}</div>`).join('')+'</div>'
}
function moneyOverview(){
 let d=today(),m=flow(d,'月'),prev=flow(add(m.a,-1),'月'),year=flow(d,'年'),day=flow(d,'日')
 let balances=Object.values(F.balances),assets=total(balances,v=>Math.max(v,0)),debt=total(balances,v=>Math.max(-v,0))
 const figure=(label,n)=>'<div><small>'+label+'</small><strong>'+money(n)+'</strong></div>'
 const summary='<div class="landscape">'+
   '<div class="wealth"><small>净资产 · CNY</small><strong>'+money(assets-debt)+'</strong></div>'+
   '<div class="holdings">'+figure('总资产',assets)+figure('总负债',debt)+'</div></div>'
 const movement=(glyph,label,value)=>'<div class="movement">'+icon(glyph)+figure(label,value)+'</div>'
 const monthPanel='<section class="monthpanel"><h3>本月收支'+btn('查看账单 →','finTab 账单','link')+'</h3>'+
   '<div class="holdings">'+movement('arrow-down-left','本月收入',m.income)+movement('arrow-up-right','本月支出',m.cost)+'</div>'+
   cardRow('本月结余',money(m.net))+cardRow('今日消费',money(day.cost))+
   cardRow('剩余预算',monthlyLeft(d)==null?btn('设置预算 →','finNew budget','link'):money(monthlyLeft(d)))+'</section>'
 let header='<div class="cashhero">'+summary+monthPanel+'</div>'+budgetWarnings()
 if(!entries('account').length)header+='<div class="firstwallet">'+icon('wallet')+'<div class="grow"><b>从第一个账户开始</b><small>添加现金、银行卡或电子钱包，记录每一笔收支。</small></div>'+btn('添加账户','finNew account')+'</div>'
 const yearStrip='<div class="yearstrip">'+figure('年度收入',year.income)+figure('年度支出',year.cost)+figure('年度结余',year.net)+figure('月均消费',Math.round(year.cost/Number(d.slice(5,7))))+'</div>'
 let range=flow(anchor,moneyPeriod),all=paid(),daily={},delta={},cats={},monthly={},annual={}
 for(let x of all){
 let day=x.at.slice(0,10),month=day.slice(0,7),y=day.slice(0,4),cost=F.costs[x.id]||0,inc=x.type==='收入'?x.amount:0
 daily[day]=(daily[day]||0)+cost
 delta[day]=(delta[day]||0)+(x.type==='转账'?0:x.type==='支出'?-x.amount:x.amount)
 for(let [obj,key] of [[monthly,month],[annual,y]]){
 obj[key]??=[0,0];obj[key][0]+=inc;obj[key][1]+=cost
 }
 if(day>=range.a&&day<=range.b&&cost)cats[x.category]=(cats[x.category]||0)+cost
 }
 let rank=Object.entries(cats).sort((a,b)=>b[1]-a[1]),percent=0
 let segments=rank.map(([id,n])=>{let start=percent;percent+=n/range.cost*100;return findMoney(id).color+' '+start+'% '+percent+'%'}).join(',')
 let ring=segments?`<div class="ring" style="background:conic-gradient(${segments})"><b>${money(range.cost)}</b></div>`+rank.map(([id,n],i)=>cardRow((i+1)+'　'+badgeCat(findMoney(id)),money(n)+' · '+(100*n/range.cost).toFixed(1)+'%')).join(''):empty('暂无消费')
 let days=dates(range.a,range.b),worth=assets-debt-total(Object.keys(delta).filter(t=>t>=range.a),t=>delta[t])
 let net=days.filter(t=>t<=d).map(t=>[t,worth+=delta[t]||0])
 let yr=anchor.slice(0,4),months=Array.from({length:12},(_,i)=>[i+1,...(monthly[yr+'-'+String(i+1).padStart(2,'0')]||[0,0])])
 let ys=unique([...Object.keys(annual),yr]).sort().map(y=>[y,...(annual[y]||[0,0])])
 let heat=dates(...span(anchor,'年')),peak=Math.max(1,...heat.map(t=>daily[t]||0))
 let info=cardRow('收入 / 支出',money(range.income)+' / '+money(range.cost))+cardRow('结余',money(range.net))+cardRow('日均消费',money(Math.round(range.cost/Math.max(1,days.filter(t=>t<=d).length))))+cardRow('最大单笔净支出',money(range.list.reduce((v,x)=>Math.max(v,F.costs[x.id]||0),0)))+cardRow('消费最多',esc(labelOf(rank[0]?.[0])||'—'))+cardRow('本月储蓄率',m.income?(m.net/m.income*100).toFixed(1)+'%':'—')+cardRow('本月支出较上月',prev.cost?((m.cost/prev.cost-1)*100).toFixed(1)+'%':'—')
 let distribution=entries('account').map(x=>cardRow(esc(x.name),money(F.balances[x.id]))+progressMoney(Math.abs(F.balances[x.id]),assets+debt||1)).join('')
 let budgets=entries('budget').filter(x=>x.at<=range.b&&x.until>=range.a).map(x=>cardRow(esc(x.name||labelOf(x.category)||x.type),money(F.used[x.id])+' / '+money(x.amount))+progressMoney(F.used[x.id],x.amount)).join('')
 let nav='<div class="tools">'+btn('‹','finMove back')+field('','anchor',anchor,'date')+btn('›','finMove next')+btn('今天','today')+['日','周','月','年'].map(t=>btn(t,'finPeriod '+t,t===moneyPeriod?'active':'plain')).join('')+'</div>'
 const trend=days.some(t=>daily[t])?lineChart(days.map(t=>[t,daily[t]||0])):'<div class="blankchart">'+icon('chart-spline')+'<b>本期暂无消费</b><small>记录支出后，这里会显示每日变化</small></div>'
 return header+'<div class="trendhead"><h2>收支分析</h2>'+nav+'</div><div class="grid">'+section('每日消费趋势',trend)+section('消费占比与排行',segments?ring:'<div class="blankchart"><div class="emptycircle"></div>暂无分类支出</div>')+section(range.a+' 至 '+range.b,info)+section('净资产趋势',net.length?lineChart(net):empty())+'</div>'+yearStrip+'<div class="grid">' +section(yr+' 月度收支',comparison(months))+section('年度收支',comparison(ys))+section('账户余额分布',distribution||empty('请先添加账户'))+section('预算执行',budgets||empty('本期未设置预算'))+'</div>'+section(yr+' 消费热力图','<div class="heat">'+heat.map(t=>`<i class="h${Math.ceil(4*(daily[t]||0)/peak)}" title="${t} ${money(daily[t]||0)}"></i>`).join('')+'</div>')+section('近期收支',billList(all.slice(0,8)))
}

