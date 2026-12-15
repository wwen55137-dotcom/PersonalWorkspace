const mapLabels={at:'交易时间',amount:'金额',type:'收支类型',account:'账户',category:'分类',partner:'交易对方',note:'备注',tags:'标签',external:'交易单号',target:'转入账户',original:'原账单编号',status:'交易状态',id:'账单编号'}
const hints={at:/交易时间|付款时间|创建时间|日期|^at$/,amount:/金额|^amount$/,type:/^收支类型$|收.支|^收支$|^类型$|^type$/,account:/^账户$|支付方式|付款方式|支付账户|^account$/,category:/^分类$|交易分类|交易类型|^category$/,partner:/对方|交易对象|^partner$/,note:/备注|商品说明|商品名称|^商品$|^note$/,tags:/标签|^tags$/,external:/交易单号|交易订单号|交易号|^external$/,target:/转入账户|^target$/,original:/原账单编号|^original$/,status:/交易状态|当前状态/,id:/^账单编号$|^id$/}
function saveFile(data,file){
 let a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data]));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function moneyFiles(action,fmt){
 if(action==='finArchive')return saveFile(JSON.stringify(await api('/api/finance/archive')),'财务备份-'+today()+'.json')
 if(action==='finImport'){
 if(!entries('account').length)return toast('请先建立收付账户')
 pop('导入账单','<p>选择微信支付、支付宝或自制账单。请先解压文件。逐个工作表导入。</p><input type="file" id="billFile" accept=".csv,.xlsx,.xls,.json"><div id="mapping"></div>')
 $('#billFile').onchange=async e=>{
 let file=e.target.files[0]
 if(!file)return
 $('#mapping').textContent='正在本机解析…'
 let ext=file.name.split('.').pop().toLowerCase(),sheets
 if(ext==='json'){
 let data=JSON.parse(await file.text())
 if(!Array.isArray(data)||!data.length)throw Error('请选择导出的账单 JSON')
 sheets={JSON:[Object.keys(data[0]),...data.map(x=>Object.keys(data[0]).map(k=>String(x[k]??'')))]}
 }else sheets=await api('/api/finance/parse',{ext,file:(await fileData(file)).split(',')[1]})
 showMapping(sheets)
 }
 return
 }
 if(action!=='finExport')return
 moneyFilter=Object.fromEntries(new FormData($('#cashFilters')))
 let list=matching(),keys=Object.keys(mapLabels).filter(k=>k!=='status')
 let rows=[keys.map(k=>mapLabels[k]),...list.map(x=>keys.map(k=>k==='amount'?yuan(x.amount):['account','target','category'].includes(k)?labelOf(x[k]):x[k]))]
 let name='账单-'+today()+'.'
 if(fmt==='JSON')saveFile(JSON.stringify(rows.slice(1).map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]]))),null,2),name+'json')
 if(fmt==='CSV')saveFile('\ufeff'+rows.map(row=>row.map(s=>'"'+(/^[\s]*[=+@-]/.test(s)&&!/^-[0-9.]+$/.test(s)?"'":"")+s.replaceAll('"','""')+'"').join(',')).join('\r\n'),name+'csv')
 if(fmt==='Excel'){
 let r=await fetch('/api/finance/excel',{method:'POST',headers:{'Content-Type':'application/json','X-Workspace':'1'},body:JSON.stringify(rows)})
 if(!r.ok)throw Error('导出失败')
 saveFile(await r.blob(),name+'xlsx')
 }
 render()
}
function showMapping(sheets){
 let keys=Object.keys(sheets)
 $('#mapping').innerHTML=mselect('工作表','sheet',keys)+'<div id="headers"></div>'
 function sheet(){
 let rows=sheets[$('[name=sheet]').value],i=rows.findIndex(row=>row.some(s=>hints.amount.test(s))&&row.some(s=>hints.at.test(s)))
 if(!rows.length){$('#headers').innerHTML=empty('空工作表');return}
 $('#headers').innerHTML=field('表头行号（此行以前的内容不会导入）','header',Math.max(1,i+1),'number','min="1" max="'+rows.length+'"')+'<div id="columns"></div>'
 function columns(){
 let start=Number($('[name=header]').value),names=rows[start-1]
 if(!names)return
 let html=Object.keys(mapLabels).map(k=>{
 let idx=names.findIndex(s=>s===mapLabels[k])
 if(idx<0)idx=names.findIndex(s=>hints[k].test(s))
 return '<label>'+mapLabels[k]+'<select name="'+k+'"><option value="">不映射</option>'+names.map((s,j)=>`<option value="${j}" ${idx===j?'selected':''}>${j+1} · ${esc(s)}</option>`).join('')+'</select></label>'
 }).join('')
 $('#columns').innerHTML='<div class="mapgrid">'+html+optionsFor('未匹配时使用账户','fallback',entries('account'),'','不自动指定')+mselect('缺少方向时','direction',['待确认','支出','收入','转账','退款'])+optionsFor('转入账户（未匹配时）','dest',entries('account'),'','请选择')+optionsFor('退款原单（未匹配时）','source',bills().filter(x=>x.type==='支出').map(x=>({...x,name:x.at+' '+x.partner+' '+money(x.amount)})),'','请选择')+'</div><p>未匹配的分类归入其他收入或其他支出。请核对平台退款、还款和内部划转。仅提交勾选行。</p><button type="button" id="review">生成预览</button><div id="rows"></div>'
 $('#review').onclick=()=>reviewRows(rows.slice(start),start,Object.fromEntries(new FormData($('#edit'))))
 $('#columns').onchange=e=>{if(!e.target.closest('#rows'))$('#rows').innerHTML=''}
 }
 $('[name=header]').onchange=columns;columns()
 }
 $('[name=sheet]').onchange=sheet;sheet()
}
function reviewRows(rows,start,mapping){
 let accounts=entries('account'),cats=entries('category'),known=new Set(),refs=new Set(),items=[]
 const sig=x=>JSON.stringify([x.at,x.type,x.amount,x.account,x.partner.trim(),x.target||'',x.original||''])
 for(let x of bills()){known.add(sig(x));if(x.external)refs.add(x.external)}
 let html=rows.map((row,i)=>{
 let reason='',x={},duplicate=false
 let get=k=>mapping[k]===''?'':String(row[mapping[k]]??'').trim()
 try{
 let dt=get('at').replaceAll('/','-').match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/)
 if(!dt)throw Error('时间无法识别')
 let [,y,mo,d,h='0',mi='0',s='0']=dt,pad=t=>t.padStart(2,'0')
 let at=y+'-'+pad(mo)+'-'+pad(d)+'T'+pad(h)+':'+pad(mi)+':'+pad(s)
 if(!Number.isFinite(+new Date(at))||iso(new Date(at))!==at.slice(0,10))throw Error('时间无效')
 let type=get('type')||mapping.direction
 if(/关闭|失败|撤销/.test(get('status')))throw Error('非成功交易，请核实')
 if(/退款/.test(get('category'))||type.includes('退款')||type==='收入'&&/退款成功/.test(get('status')))type='退款'
 if(/信用卡还款|账户互转/.test(get('category')))type='转账'
 if(!['支出','收入','转账','退款','调整'].includes(type))throw Error('方向不明确，请重新映射')
 let amount=cents(get('amount'))
 if(type!=='调整')amount=Math.abs(amount)
 if(!amount)throw Error('零金额')
 let account=accounts.find(a=>a.name===get('account'))?.id||mapping.fallback
 if(!account)throw Error('请选择账户')
 x={kind:'bill',at,type,account,amount,external:get('external'),partner:get('partner'),tags:get('tags'),note:get('note')}
 let externalId=get('id')
 if(externalId&&/^[a-f0-9]{32}$/.test(externalId))x.id=externalId
 if(type==='转账'){
 x.target=accounts.find(a=>a.name===get('target'))?.id||mapping.dest
 if(!x.target||x.target===account)throw Error('请指定不同的转入账户')
 }else if(type==='退款'){
 x.original=get('original')||mapping.source
 if(!x.original)throw Error('请关联退款原单')
 }else if(type!=='调整'){
 let c=cats.find(c=>c.type===type&&c.name===get('category'))||cats.find(c=>c.name==='其他'+type)
 if(!c)throw Error('分类未匹配')
 x.category=c.id
 }
 duplicate=known.has(sig(x))||!!(x.external&&refs.has(x.external))||!!findMoney(x.id)
 if(duplicate)reason='疑似重复'
 known.add(sig(x));if(x.external)refs.add(x.external)
 }catch(e){reason=e.message}
 items.push(reason?null:x)
 return `<tr><td><input type="checkbox" data-row="${i}" ${reason?'disabled':'checked'}></td><td>${start+i+1}</td><td class="${reason?'danger':''}">${esc(reason||'可导入')}</td><td>${esc(x.at)}</td><td>${esc(x.type)}</td><td>${money(x.amount)}</td><td>${esc(labelOf(x.account))}</td><td>${esc(labelOf(x.category)||labelOf(x.target))}</td><td>${esc(row.join(' | '))}</td></tr>`
 }).join('')
 $('#rows').innerHTML='<p>共 '+rows.length+' 行，待处理或重复 '+items.filter(x=>!x).length+' 行。右滑核对原始列。</p><div class="previewRows"><table><tr><th>选</th><th>行</th><th>检查</th><th>日期</th><th>方向</th><th>金额</th><th>账户</th><th>分类 / 转入</th><th>原始行</th></tr>'+html+'</table></div><button id="commitBills" class="primary" type="button">导入已选</button>'
 $('#commitBills').onclick=async()=>{
 let selected=Array.from(document.querySelectorAll('[data-row]:checked'),el=>items[+el.dataset.row])
 if(selected.length&&confirm('确认导入 '+selected.length+' 笔，其余 '+(rows.length-selected.length)+' 行不导入？'))await post('finance/batch',selected,'已导入 '+selected.length+' 笔')
 }
 $('#rows').scrollIntoView()
}
