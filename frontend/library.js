let selectedNote
function library(list){
 const first=list.find(x=>x.id===selectedNote)||list[0]
 selectedNote=first?.id
 const folders=['',...groups('study')].map((g,i)=>btn(icon(i?'folder':'folders')+'<span>'+esc(g||'全部笔记')+'</span><small>'+rows('study').filter(x=>!g||x.group===g).length+'</small>','folder '+(i?i-1:'all'),(filters.group||'')===g?'active':'plain')).join('')
 const notes=list.map(x=>'<div class="entry '+(x===first?'current':'')+'">'+btn('<b>'+esc(x.title)+'</b><small>'+x.day+'　'+esc(x.body.slice(0,36))+'</small>','read '+x.id,'note-row')+'</div>').join('')
 const actions=first?btn(icon('star'),'fav '+first.id,first.favorite?'gold plain':'plain','收藏')+btn(icon('square-pen'),'edit '+first.id,'plain','编辑全部字段')+btn(icon('copy'),'copy '+first.id,'plain','复制')+btn(icon('trash-2'),'del '+first.id,'plain danger','删除')+btn(icon('maximize-2'),'focusNote','plain','切换专注阅读'):''
 return '<div class="library"><div class="folders"><h3>分类</h3>'+folders+'</div><div class="notelist"><h3>笔记 <small>'+list.length+'</small></h3>'+(notes||empty('没有匹配的笔记'))+'</div><div id="reader">'+(first?'<div class="readtools">'+actions+'<div class="grow"></div>'+btn('编辑正文','writeNote '+first.id,'link')+'</div><div id="paper"></div>':blank('开始你的第一篇笔记','study'))+'</div></div>'
}
function mountReader(){
 const el=$('#paper')
 if(!el){document.body.classList.remove('reading');return}
 const x=A.find(r=>r.id===selectedNote)
 el.innerHTML='<small>'+esc([x.day,x.group,duration(x.minutes),x.status,x.review?'需要复习':''].filter(Boolean).join(' · '))+'</small><h2>'+esc(x.title)+'</h2><article></article>'+
 [['重点知识',x.points],['待解决问题',x.issues],['参考资料',x.links],['标签',x.tags]].filter(([,v])=>v).map(([k,v])=>'<h4>'+k+'</h4><div class="noteExtra">'+esc(v)+'</div>').join('')
 const article=el.querySelector('article')
 renderMarkdown(article,x.body)
 if(hasPictures(x))getPictures(x).then(files=>showPictures(article,files))
}
function dirtyNote(){
 const el=$('#inline-note')
 return el&&el.value!==el.defaultValue
}
function allowNoteChange(a){
 if(!dirtyNote()||['keys','toggle','focusNote','close','bell'].includes(a))return true
 if(!confirm('正文修改尚未保存。放弃修改？'))return false
 mountReader();return true
}
window.addEventListener('beforeunload',e=>{if(dirtyNote()){e.preventDefault();e.returnValue=''}})
async function writeNote(x){
 const pictures=await getPictures(x)
 if(page!=='study'||selectedNote!==x.id)return
 const el=$('#paper')
 el.innerHTML='<h2>'+esc(x.title)+'</h2><form id="inlineForm"><textarea id="inline-note" aria-label="Markdown 正文"></textarea><footer><button type="button">取消</button><button class="primary">保存正文</button></footer></form>'
 const input=$('#inline-note')
 input.defaultValue=x.body;input.value=x.body;input.focus()
 bindPictures(input,pictures)
 $('#inlineForm footer button').onclick=()=>{if(allowNoteChange('cancel'))mountReader()}
 $('#inlineForm').onsubmit=e=>{e.preventDefault();save({...x,body:input.value,pictures:input.payload()})}
 input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('#inlineForm').requestSubmit()}}
}
function grouped(list,key,cls){
 if(!list.length)return section(names[page],blank('暂无匹配记录',page))
 const groups=new Map()
 for(const x of list){let k=key(x);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
 return '<div class="'+cls+'">'+Array.from(groups,([k,v])=>section(esc(k)+'<small>'+v.length+' 项</small>',v.map(x=>item(x)).join(''))).join('')+'</div>'
}
const journal=list=>grouped(list,x=>x.day+'　星期'+'日一二三四五六'[date(x.day).getDay()],'journal')
const taskGroups=list=>grouped(list,x=>x.group||'未分类','reminders')
function smartLists(){
 const glyphs=['inbox','sun','sunrise','calendar-days','check-circle-2','alarm-clock','columns-3']
 return '<div class="smart">'+taskViews.map((v,i)=>btn(icon(glyphs[i])+v,'mode '+v,(filters.mode||taskViews[0])===v?'active':'')).join('')+'</div>'
}
function decorateSettings(){
 if(page!=='settings')return
 const glyphs=['user','lock','book-open','briefcase','calendar','square-arrow-out-up-right','database']
 document.querySelectorAll('.wrap>.grid>section').forEach((panel,i)=>{
  const heading=panel.querySelector('h3')
  const control=heading.querySelector('button')
  const title=heading.firstChild.textContent
  const toggle=document.createElement('button')
  toggle.type='button'
  toggle.className='setting-toggle'
  toggle.innerHTML=icon(glyphs[i])+esc(title)+'<span class="grow"></span>'+icon('chevron-down')
  heading.firstChild.replaceWith(toggle)
  toggle.setAttribute('aria-expanded','true')
  toggle.onclick=()=>{
   const closed=panel.classList.toggle('collapsed')
   toggle.setAttribute('aria-expanded',String(!closed))
   if(control)control.hidden=closed
  }
 })
 document.querySelectorAll('.skin input').forEach((input,i)=>input.onchange=()=>{
  document.querySelector('[name=mode][value="'+(i===4?'dark':'light')+'"]').checked=true
 })
 refresh()
}
