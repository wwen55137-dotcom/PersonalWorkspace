const field=(label,k,v='',type='text',attr='')=>'<label>'+label+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+attr+'></label>'
const area=(label,k,v)=>'<label class="wide">'+label+'<textarea name="'+k+'">'+esc(v)+'</textarea></label>'
const check=(label,k,v)=>'<label class="line"><input type="checkbox" name="'+k+'" '+(v?'checked':'')+'>'+label+'</label>'
const unique=a=>[...new Set(a.filter(Boolean))]
const groups=k=>unique([...(S[k]||[...S.study,...S.work]),...rows(k).map(x=>x.group)])
async function editor(k,x={},d=today()){
 const task=k==='task',ev=k==='event',study=k==='study',rec=!task&&!ev
 let form=field('标题','title',x.title,'text','required maxlength="200" class="title"')
 let list=unique([x.group,...(S[k]||groups(k))])
 form+=task?field('分类或项目','group',x.group):'<label>'+(study?'学习分类':ev?'日程类型':'所属项目')+select('group',list,x.group)+'</label>'
 if(rec)form+=field('日期','day',x.day||d,'date','required')+field('时长（分钟）','minutes',x.minutes??0,'number','required min="0" max="1440"')
 else{
 form+=field(task?'计划开始':'开始时间','start',x.start??(ev?d+'T09:00':''),'datetime-local',ev?'required':'')+field(task?'截止时间':'结束时间','end',x.end??(ev?d+'T10:00':''),'datetime-local',ev?'required':'')
 if(ev)form+=check('全天','full',x.full)+'<label>重复'+select('repeat',['不重复','每天','每周','每月','每年'],x.repeat)+'</label>'+field('提醒时间','remind',x.remind,'datetime-local')
 }
 if(!ev)form+='<label>状态'+select('status',statusList,x.status)+'</label>'
 if(task||k==='work')form+='<label>优先级'+select('priority',['中','高','低'],x.priority)+'</label>'
 const quick=study&&!x.id
 if(!quick)form+=area(rec?'内容 · Markdown':'描述','body',x.body)
 if(rec&&!quick)form+=btn(icon('eye')+' 预览','preview')+'<article id="preview" class="wide" hidden></article>'
 if(rec)form+=area(study?'重点知识':'已完成事项','points',x.points)+area(study?'尚未解决的问题':'当前问题','issues',x.issues)+(study?check('收藏','favorite',x.favorite)+check('需要复习','review',x.review):area('下一步计划','plan',x.plan))+field(study?'参考资料链接':'文件路径及链接','links',x.links)+field('标签（逗号分隔）','tags',x.tags)
 if(task)form+=area('子任务（每行一项，已完成加 [x]）','steps',(x.steps||[]).map(t=>(t.done?'[x] ':'')+t.text).join('\n'))+area('备注','notes',x.notes)+'<small>创建时间 '+esc(x.created?.replace('T',' ')||'保存时生成')+'</small>'
 if(quick)return quickStudy(x,d,form)
 const pics=study?await getPictures(x):null
 pop((x.id?'编辑':'新增')+names[k],'<div class="grid">'+form+'</div>',async v=>{
 if(study)return submitStudy(x,d,v)
 if(ev)v.group=await $('.typePicker').finish()
 let r={day:d,...x,...v,kind:k}
 for(let key of ['review','favorite','full'])r[key]=!!v[key]
 if(task)r.steps=v.steps.split('\n').map(t=>t.trim()).filter(Boolean).map(t=>({done:t.startsWith('[x] '),text:t.replace(/^\[x\] /,'')}))
 if(r.full){r.start=r.start.slice(0,10)+'T00:00';r.end=r.end.slice(0,10)+'T23:59'}
 save(r)
 })
 if(study)bindPictures($('#edit [name=body]'),pics)
 if(ev)eventPicker()
}
function save({id,...data}){return post('save/'+(id||0),data)}
function preview(){
 let el=$('#preview');el.hidden=!el.hidden
 if(el.hidden)return
 const input=$('dialog [name=body]')
 renderMarkdown(el,input.value)
 if(input.payload)showPictures(el,input.payload().files)
}
function renderMarkdown(el,src){
 let math=[]
 src=src.replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g,m=>'MATHSLOT'+(math.push(m)-1)+'END')
 el.innerHTML=DOMPurify.sanitize(marked.parse(src.replaceAll('<','&lt;')),{USE_PROFILES:{html:true},FORBID_TAGS:['style','form','img','input','button','video','audio','source','select','textarea'],FORBID_ATTR:['style','id','name','class','data-act'],ALLOW_DATA_ATTR:false}); let walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);while(walk.nextNode())walk.currentNode.nodeValue=walk.currentNode.nodeValue.replace(/MATHSLOT(\d+)END/g,(_,i)=>math[i]||'')
 renderMathInElement(el,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false})
}
function item(x,compact=false){
 let task=x.kind==='task',id=x.id,steps=x.steps,ct=steps.filter(t=>t.done).length
 let meta=[x.group,task?'':x.day,task?(x.end?'截止 '+x.end.replace('T',' '):''):duration(x.minutes),x.status,x.review?'需复习':'',compact?x.tags:''].filter(Boolean)
 let actions=task?btn(icon('rotate-cw'),'cycle '+id,'plain','切换状态'):x.kind==='study'?btn(icon('star'),'fav '+id,x.favorite?'gold plain':'plain','收藏'):!done(x)?btn(icon('list-plus'),'convert '+id,'plain','转为待办'):''
 let detail=task?'<span class="priority p'+['高','中','低'].indexOf(x.priority)+'">'+x.priority+'</span>':!compact?'<p class="excerpt">'+esc(x.body.slice(0,120))+'</p><div>'+x.tags.split(/[,，]/).filter(Boolean).map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>':''
 return '<div class="entry"><div class="line">'+(task?btn(icon(done(x)?'check-circle-2':'circle'),'done '+id,'plain','完成或重开'):'')+'<div class="grow">'+btn(esc(x.title),'edit '+id,'link '+(task&&done(x)?'strike':''))+'<small class="'+(task&&late(x)?'danger':'')+'">'+esc(meta.join(' · '))+'</small>'+detail+'</div>'+actions+(!compact?(!task?btn(icon('copy'),'copy '+id,'plain','复制'):'')+btn(icon('trash-2'),'del '+id,'plain','删除'):'')+'</div>'+
 (!compact&&steps.length?'<progress max="'+steps.length+'" value="'+ct+'"></progress> '+ct+'/'+steps.length+steps.map((t,i)=>'<label class="line"><input type="checkbox" data-step="'+id+' '+i+'" '+(t.done?'checked':'')+'>'+esc(t.text)+'</label>').join(''):'')+'</div>'
}
function inRange(x,a,b){
 let s=x.start.slice(0,10),e=x.end.slice(0,10)
 return (s||e||x.day)<=b&&(e||s||x.day)>=a
}
const taskViews=['全部任务','今日待办','明日待办','本周待办','已完成任务','已逾期任务','看板视图']
function filtered(){
 const f=filters,t=today(),m=monday(t),q=(f.q||'').toLowerCase()
 return rows(page).filter(x=>Object.values(x).some(v=>String(v).toLowerCase().includes(q))&&(!f.day||x.day===f.day)&&(!f.group||x.group===f.group)&&(!f.tag||x.tags.split(/[,，]/).map(s=>s.trim()).includes(f.tag))&&(!f.status||f.status===x.status)&&(!f.flag||(f.flag==='收藏'?x.favorite:x.review))&&(!f.mode||[true,!done(x)&&inRange(x,t,t),!done(x)&&inRange(x,add(t,1),add(t,1)),!done(x)&&inRange(x,m,add(m,6)),done(x),late(x),true][taskViews.indexOf(f.mode)]))
}
function listBody(){
 let a=filtered()
 if(page==='study'&&!cards)return library(a)
 if(page==='work'&&!cards)return journal(a)
 if(page==='task'&&filters.mode!=='看板视图')return taskGroups(a)
 if(filters.mode==='看板视图')return '<div class="board">'+statusList.map(s=>section(s,a.filter(x=>x.status===s).map(x=>item(x)).join('')||empty())).join('')+'</div>'
 return '<section class="'+(cards&&page!=='task'?'grid':'')+'">'+(a.map(x=>item(x)).join('')||blank(rows(page).length?'没有匹配的记录':'还没有'+names[page],page))+'</section>'
}
function records(){
 let t=today(),m=monday(t),a=rows(page)
 let pick=(key,label,list)=>'<select name="'+key+'"><option value="">'+label+'</option>'+opts(list,filters[key])+'</select>'
 return (page==='task'?smartLists():'<p>今日 '+duration(sum(a.filter(x=>x.day===t)))+'　 本周 '+duration(sum(a.filter(x=>x.day>=m&&x.day<=add(m,6))))+'</p>')+
 '<div class="tools" id="filter"><input name="q" placeholder="搜索历史记录…" value="'+esc(filters.q)+'">'+pick('group','全部分类 / 项目',groups(page))+pick('status','全部状态',statusList)+(page==='task'?'':'<input type="date" name="day" value="'+esc(filters.day)+'">'+pick('tag','全部标签',unique(a.flatMap(x=>x.tags.split(/[,，]/).map(t=>t.trim()))))+ (page==='study'?pick('flag','全部标记',['收藏','需复习']):'')+btn(icon(cards?'list':'grid-2x2'),'cards','','切换视图'))+btn('重置','reset')+'</div><div id="results">'+listBody()+'</div>'
}

