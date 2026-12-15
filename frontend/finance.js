let F, moneyTab='总览', moneyPeriod='月', moneyFilter={}
const kinds={bill:'账单',account:'账户',budget:'预算',goal:'储蓄目标',saving:'储蓄变动',category:'分类'}
const entries=k=>F.entries.filter(x=>x.kind===k)
const findMoney=id=>F.entries.find(x=>x.id===id)
const labelOf=id=>findMoney(id)?.name||''
const bills=()=>entries('bill').sort((a,b)=>b.at.localeCompare(a.at))
const paid=()=>bills().filter(x=>x.at<=F.clock)
const total=(arr,fn)=>arr.reduce((n,x)=>n+fn(x),0)
function cents(raw){
 let v=String(raw).trim().replace(/[￥¥,，\s]/g,'')
 if(!/^-?\d{1,12}(\.\d{1,2})?$/.test(v))throw Error('金额应为数字，最多两位小数')
 let [a,b='']=v.replace('-','').split('.')
 return (v.startsWith('-')?-1:1)*(Number(a)*100+Number(b.padEnd(2,'0')))
}
const yuan=n=>(n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+String(Math.abs(n)%100).padStart(2,'0')
const money=n=>S.hideMoney?'••••':n==null?'未设置':'¥'+yuan(n)
const moneyField=(title,key,n)=>field(title,key,n==null?'':yuan(n),'number','required step="0.01"')
const cardRow=(title,value)=>`<div class="cashrow"><span>${title}</span><b>${value}</b></div>`
const optionsFor=(title,key,arr,v,placeholder='')=>`<label>${title}<select name="${key}" ${placeholder?'':'required'}>${placeholder?'<option value="">'+placeholder+'</option>':''}${arr.map(x=>`<option value="${x.id}" ${v===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`
const mselect=(title,key,arr,v)=>'<label>'+title+select(key,arr,v)+'</label>'
const newMoney=(k,txt)=>btn(icon('plus')+(txt||kinds[k]),'finNew '+k,'primary')
const mActions=x=>btn(icon('pencil'),'finEdit '+x.id,'plain','编辑')+(x.kind==='bill'?btn(icon('copy'),'finCopy '+x.id,'plain','复制'):'')+btn(icon('trash-2'),'finDelete '+x.id,'plain','删除')
const badgeCat=x=>x?`<span class="cashicon" style="background:${x.color}22;color:${x.color}">${esc(x.icon)}</span> ${esc(x.name)}`:''
function flow(d,p){
 const [a,b]=span(d,p),list=paid().filter(x=>x.at.slice(0,10)>=a&&x.at.slice(0,10)<=b)
 const income=total(list,x=>x.type==='收入'?x.amount:0),cost=total(list,x=>F.costs[x.id]||0)
 return {income,cost,net:income-cost,list,a,b}
}
function monthlyLeft(d){
 let [a,b]=span(d,'月'),p=entries('budget').find(x=>x.at===a&&x.until===b&&!x.category)
 return p?p.amount-F.used[p.id]:null
}
function moneyHome(){
 let m=flow(today(),'月')
 return '<div class="moneyhome">'+section(btn('个人记账 →','go finance','link')+newMoney('bill','快速记账'),'<div class="cashstrip">'+[['今日支出',flow(today(),'日').cost],['本月收入',m.income],['本月支出',m.cost],['本月结余',m.net],['剩余预算',monthlyLeft(today())]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+money(v)+'</strong></div>').join('')+'</div>'+budgetWarnings())+'</div>'
}
function moneyAgenda(d){
 if(!F)return ''
 return F.entries.filter(x=>{
 if(x.kind==='account')return x.due&&Math.min(x.due,Number(span(d,'月')[1].slice(-2)))===Number(d.slice(-2))
 if(x.kind!=='bill'||!x.calendar||d<x.at.slice(0,10))return false
 if(['每月','每年'].includes(x.repeat))return (x.repeat==='每月'||x.at.slice(5,7)===d.slice(5,7))&&Math.min(+x.at.slice(8,10),+span(d,'月')[1].slice(8))===+d.slice(8)
 return lastOccurrence({start:x.at,repeat:x.repeat},d)===d
 }).map(x=>btn(esc(x.kind==='account'?x.name+' 还款日':x.at.slice(11,16)+' '+(x.partner||labelOf(x.category)||x.type)),'finEdit '+x.id,'event c1')).join('')
}
function budgetWarnings(){
 return entries('budget').filter(x=>x.at<=today()&&x.until>=today()&&F.used[x.id]*5>=x.amount*4).map(x=>'<p class="danger">'+esc(x.name||labelOf(x.category)||x.type)+' · '+(F.used[x.id]>=x.amount?'预算已用尽或超支':'预算已使用 80% 以上')+'</p>').join('')
}
function progressMoney(n,max){
 return `<progress value="${Math.max(0,n)}" max="${max}"></progress> ${(n*100/max).toFixed(1)}%`
}
function entities(k){
 let list=entries(k)
 let out=list.map(x=>{
 let html=''
 if(k==='account')html=cardRow(x.debt?'信用负债 · 负数为欠款':'资产 · '+esc(x.type),money(F.balances[x.id]))+cardRow('初始'+(x.debt?'欠款':'余额'),money(x.amount))+btn('调整余额','finAdjust '+x.id)
 if(k==='budget'){
 let n=F.used[x.id]
 html=`<small>${x.at} — ${x.until} · ${esc(labelOf(x.category)||'全部支出')}</small>`+cardRow('已用 / 预算',money(n)+' / '+money(x.amount))+progressMoney(n,x.amount)+cardRow(n>x.amount?'超支':'剩余',money(Math.abs(x.amount-n)))
 }
 if(k==='goal'){
 let changes=entries('saving').filter(s=>s.target===x.id),n=total(changes,s=>s.amount)
 html=cardRow('已存 / 目标',money(n)+' / '+money(x.amount))+progressMoney(n,x.amount)+cardRow('每月计划',money(x.plan))+'<small>目标日期 '+x.until+'</small>'+btn('存入或取出','finSaving '+x.id)+changes.map(s=>cardRow(esc(s.at+' '+s.note),money(s.amount)+mActions(s))).join('')
 }
 return section('<span>'+(k==='category'?badgeCat(x)+' · '+x.type:esc(x.name||x.type))+'</span><div>'+mActions(x)+'</div>',html+'<small>'+esc(x.note)+'</small>')
 }).join('')
 return '<div class="tools">'+newMoney(k)+'</div><div class="grid">'+(out||empty('点击上方按钮创建'+kinds[k]))+'</div>'
}
function fileData(file){
 return new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})
}
async function moneyEditor(kind,x={},copy=false){
 if(kind==='bill'&&!entries('account').length){toast('请先建立资金账户');return moneyEditor('account')}
 let newId=crypto.randomUUID().replaceAll('-','')
 let edit=x.id&&!copy, accounts=entries('account'),cats=entries('category')
 let html='',name=field('名称','name',x.name,'text','required maxlength="80"')
 if(kind==='account')html=name+mselect('账户类型','type',['微信钱包','支付宝','银行储蓄卡','信用卡','现金','理财账户','其他账户'],x.type)+moneyField('初始余额（负债填正数欠款）','amount',x.amount||0)+check('负债账户','debt',x.debt)+field('每月还款日（0 不提醒）','due',x.due||0,'number','min="0" max="31" required')
 if(kind==='category')html=name+mselect('方向','type',['支出','收入'],x.type)+field('图标或表情','icon',x.icon||'●','text','required maxlength="6"')+field('颜色','color',x.color||'#5266d7','color')
 if(kind==='budget')html=field('预算名称（选填）','name',x.name)+mselect('周期','type',['月预算','年预算','自定义'],x.type)+field('所属日期 / 自定义开始','at',x.at||anchor,'date','required')+field('自定义结束日期','until',x.until||anchor,'date','required')+optionsFor('预算分类','category',cats.filter(c=>c.type==='支出'),x.category,'全部支出')+moneyField('预算金额','amount',x.amount)
 if(kind==='goal')html=name+moneyField('目标金额','amount',x.amount)+moneyField('每月计划','plan',x.plan||0)+field('计划完成日期','until',x.until,'date','required')+'<small>保存后通过「存入或取出」记录每次变动。</small>'
 if(kind==='saving')html=optionsFor('目标','target',entries('goal'),x.target)+moneyField('存入为正，取出为负','amount',x.amount)+field('日期','at',x.at||today(),'date','required')+'<small>仅记录目标进度，跨账户划转请另记转账。</small>'
 if(kind==='bill'){
 html=mselect('类型','type',['支出','收入','转账','退款','调整'],x.type)+moneyField('金额（调整填有符号增减额）','amount',x.amount)+optionsFor('收付账户 / 转出','account',accounts,x.account)+field('交易时间','at',copy?now():x.at||now(),'datetime-local','required step="1"')+'<div id="cashRelation" class="wide"></div>'+field('交易对象','partner',x.partner)+field('标签','tags',x.tags)+mselect('重复入账','repeat',['不重复','每天','每周','每月','每年'],copy?'不重复':x.repeat)+check('同步到日历','calendar',x.calendar)+'<label>凭证（图片 ≤ 4 MB）<input id="receipt" type="file" accept="image/png,image/jpeg,image/webp"></label>'
 if(x.attached)html+='<img class="proof" alt="本地凭证">'+check('移除原凭证','clear',false)
 }
 pop((edit?'编辑':copy?'复制':'新增')+kinds[kind],'<div class="grid">'+html+area('备注','note',x.note)+'</div>',async v=>{
 let data={...v,kind},keep=false
 if(edit)data.id=x.id
 if(kind==="bill"&&!edit)data.id=newId
 for(let key of ['amount','plan'])if(key in data)data[key]=cents(data[key])
 if(kind==='account')data.debt=!!v.debt
 if(kind==='budget'&&v.type!=='自定义')[data.at,data.until]=span(v.at,v.type[0])
 if(kind==='bill'){
 if(data.at.length===16)data.at+=':00'
 data.calendar=!!v.calendar;delete data.clear
 if(edit)data.external=x.external
 let file=$('#receipt').files[0]
 if(file){
 if(file.size>4194304)throw Error('图片超过 4 MB')
 data.receipt=await fileData(file)
 }else if(x.attached&&!v.clear){
 if(copy)data.receipt=await api('/api/finance/receipt/'+x.id)
 else keep=true
 }
 }
 await post('finance/save?keep='+keep,data)
 })
 if(kind==='bill'){
 const amount=$('#edit [name=amount]')
 amount.inputMode='decimal';amount.focus();amount.select()
 }
 if(kind==='account')$('#edit [name=type]').onchange=e=>$('#edit [name=debt]').checked=e.target.value==='信用卡'
 if(kind==='bill'){
 let type=$('#edit [name=type]')
 function relation(){
 let t=type.value
 $('#cashRelation').innerHTML=t==='转账'?optionsFor('转入账户（还信用卡选信用卡账户）','target',accounts,x.target):t==='退款'?optionsFor('关联原支出','original',bills().filter(y=>y.type==='支出').map(y=>({...y,name:y.at+' '+y.partner+' '+labelOf(y.category)+' '+money(y.amount)})),x.original):t==='调整'?'<small>只调整余额，不计收支。正数增加净资产，负数减少净资产。</small>':optionsFor('收支分类','category',cats.filter(c=>c.type===t),x.category)
 }
 type.onchange=relation;relation()
 if(x.attached){let img=$('.proof');img.src=await api('/api/finance/receipt/'+x.id)}
 }
}
function billList(list){
 let last=''
 return list.map(x=>{
 let d=x.at.slice(0,10),heading=d===last?'':'<h3 class="billday">'+d+'</h3>';last=d
 let cat=findMoney(x.category)
 return heading+`<div class="cashrow"><div class="grow"><b>${badgeCat(cat)||x.type} ${esc(x.partner)}</b><small>${esc([x.at.slice(11),labelOf(x.account),x.target?'→ '+labelOf(x.target):'',x.tags,x.note,x.attached?'凭证':'',x.at>F.clock?'未到期':'',x.repeat==='不重复'?'':x.repeat].filter(Boolean).join(' · '))}</small></div><b class="${x.type==='支出'?'danger':'positive'}">${money(x.amount)}</b><div>${mActions(x)}</div></div>`
 }).join('')||empty('暂无账单')
}
function matching(){
 let f=moneyFilter
 return bills().filter(x=>(!f.from||x.at.slice(0,10)>=f.from)&&(!f.to||x.at.slice(0,10)<=f.to)&&(!f.low||x.amount>=cents(f.low))&&(!f.high||x.amount<=cents(f.high))&&(!f.account||[x.account,x.target].includes(f.account))&&(!f.category||x.category===f.category)&&[x.note,x.partner,x.tags,x.type,labelOf(x.category),labelOf(x.account)].join(' ').toLowerCase().includes((f.q||'').toLowerCase()))
}
function ledgerPage(){
 let f=moneyFilter
 return '<form id="cashFilters" class="tools">'+field('关键词','q',f.q)+field('从','from',f.from,'date')+field('至','to',f.to,'date')+field('最低金额','low',f.low,'number','step=".01"')+field('最高金额','high',f.high,'number','step=".01"')+optionsFor('账户','account',entries('account'),f.account,'全部账户')+optionsFor('分类','category',entries('category'),f.category,'全部分类')+btn('筛选','finFilter')+btn('清空','finClear')+'</form><div class="tools">'+btn('导入账单','finImport')+['CSV','Excel','JSON'].map(t=>btn('导出 '+t,'finExport '+t)).join('')+'</div>'+section('账单 · '+matching().length+' 笔',billList(matching()))
}
function finance(){
 let tabs=['总览','账单','账户','预算','储蓄目标','分类','备份']
 let key=Object.keys(kinds).find(k=>kinds[k]===moneyTab)
 let view=moneyTab==='总览'?moneyOverview():moneyTab==='账单'?ledgerPage():key?entities(key):section('财务备份','<p>包含账户、分类、账单、凭证、预算和储蓄变动。恢复前自动备份整个数据库。</p>'+btn('下载财务 JSON','finArchive')+'<label>选择财务 JSON 恢复<input id="finRestore" type="file" accept=".json"></label>')
 return '<div class="cash"><div class="tools">'+tabs.map(t=>btn(t,'finTab '+t,t===moneyTab?'active':'plain')).join('')+'<div class="grow"></div>'+btn(icon(S.hideMoney?'eye':'eye-off'),'finHide','','切换金额隐藏')+newMoney('bill','快速记账')+'</div>'+view+'</div>'
}
async function financeAction(a,k){
 let x=findMoney(k)
 switch(a){
 case 'finTab':moneyTab=k;break
 case 'finNew':return moneyEditor(k)
 case 'finSaving':return moneyEditor('saving',{target:k})
 case 'finAdjust':return moneyEditor('bill',{type:'调整',account:k})
 case 'finCopy':case 'finEdit':return moneyEditor(x.kind,x,a==='finCopy')
 case 'finDelete':if(confirm('确定删除这条'+kinds[x.kind]+'？已生成的周期流水会保留。'))await post('finance/delete/'+k,{},'已删除');return
 case 'finHide':return post('settings',{...S,hideMoney:!S.hideMoney})
 case 'finFilter':moneyFilter=Object.fromEntries(new FormData($('#cashFilters')));break
 case 'finClear':moneyFilter={};break
 case 'finPeriod':moneyPeriod=k;break
 case 'finMove':{let [s,t]=span(anchor,moneyPeriod);anchor=k==='back'?add(s,-1):add(t,1);break}
 default:return moneyFiles(a,k)
 }
 render()
}
document.addEventListener('submit',e=>{if(e.target.id==='cashFilters')financeAction('finFilter')})
document.addEventListener('change',async e=>{
 if(e.target.id==='finRestore'&&e.target.files.length&&confirm('覆盖所有财务记录？学习、工作及日程不会改变。'))await post('finance/restore',JSON.parse(await e.target.files[0].text()))
})

