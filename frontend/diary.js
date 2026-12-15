const moods=['开心','平静','期待','疲惫','焦虑','难过','生气']
const diaryRows=()=>rows('diary').sort((a,b)=>b.day.localeCompare(a.day)||b.moment.localeCompare(a.moment)||b.id-a.id)
function feeling(text){
 if(!text)return ''
 const i=moods.indexOf(text)
 return '<span class="feeling">'+icon(['smile','leaf','sunrise','moon','waves','cloud-rain','flame'][i]||'heart')+esc(text)+'</span>'
}
function daySummary(){
 const list=diaryRows().filter(x=>x.day===today())
 return section('<span>'+icon('notebook-pen')+'今天的故事</span>'+btn(icon('chevron-right'),'go diary','plain','打开生活日记'),
 '<div class="line"><small class="grow">'+(list.length?'今天已经记录 '+list.length+' 次':'今天过得怎么样？')+'</small>'+btn(icon('plus')+'记一刻','diaryNew','link')+'</div>')
}
async function diaryEditor(x={}){
 const files=await getPictures(x)
 const day=x.day||(page==='diary'&&!filters.history?anchor:today())
 const choices=moods.map((m,i)=>'<button type="button" aria-pressed="'+(m===x.mood)+'">'+feeling(m)+'</button>').join('')
 const html='<textarea class="capture" name="body" aria-label="日记内容" autofocus placeholder="刚刚发生了什么？也可以只记下此刻的心情。">'+esc(x.body)+'</textarea>'+
 '<div class="moodChoices">'+choices+'</div>'+field('此刻心情（可直接填写）','mood',x.mood,'text','maxlength="24" placeholder="例如：松了一口气"')+
 '<div class="diaryTime">'+field('日期','day',day,'date','required')+field('时间','moment',x.moment||now().slice(11),'time','required')+'</div>'
 pop(x.id?'编辑日记':'记下这一刻',html,async v=>{
 const pictures=input.payload(),mood=v.mood.trim()
 if(!v.body.trim()&&!mood)throw Error('写一句话、贴张图或选个心情就好')
 const title=v.body.replace(picturePattern,'').trim().split('\n')[0].slice(0,70)||mood||'图片日记'
 const submit=$('#edit footer .primary')
 if(submit.disabled)return
 submit.disabled=true
 try{
 const {id,...old}=x
 await api('/api/save/'+(id||0),{...old,...v,title,kind:'diary',pictures,mood})
 if(page==='diary'){anchor=v.day;filters={}}
 modal.close();await sync();toast('已记下这一刻')
 }finally{submit.disabled=false}
 })
 const input=$('#edit [name=body]'),mood=$('#edit [name=mood]')
 const buttons=Array.from(document.querySelectorAll('.moodChoices button'))
 mood.oninput=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',mood.value===moods[i]))
 buttons.forEach((b,i)=>b.onclick=()=>{mood.value=mood.value===moods[i]?'':moods[i];mood.oninput()})
 bindPictures(input,files);input.focus()
}
function diary(){
 const all=diaryRows(),list=filters.history?all:all.filter(x=>x.day===anchor)
 const start=monday(anchor),counts=new Map()
 for(const x of all)counts.set(x.day,(counts.get(x.day)||0)+1)
 const week=dates(start,add(start,6)).map((d,i)=>btn('<small>周'+'一二三四五六日'[i]+'</small><b>'+Number(d.slice(-2))+'</b><small>'+(counts.has(d)?counts.get(d)+' 条':'·')+'</small>','diaryDay '+d,d===anchor&&!filters.history?'selected':'',d)).join('')
 let prev=''
 const timeline=list.map(x=>{
 let head=prev===x.day?'':'<h3>'+x.day+'　星期'+'日一二三四五六'[date(x.day).getDay()]+'</h3>'
 prev=x.day
 return head+'<div class="moment"><div class="line"><time>'+esc(x.moment)+'</time>'+feeling(x.mood)+'<div class="grow"></div>'+btn(icon('pencil'),'diaryEdit '+x.id,'plain','编辑日记')+btn(icon('trash-2'),'diaryDelete '+x.id,'plain','删除日记')+'</div><div class="story" data-story="'+x.id+'">'+esc(x.body)+'</div></div>'
 }).join('')
 return '<div class="diary"><div class="tools">'+btn('今天','diaryDay '+today())+field('','anchor',anchor,'date')+btn(filters.history?'返回当天':'全部日记','diaryAll')+'<div class="grow"></div>'+btn(icon('plus')+'写日记','diaryNew','primary')+'</div>'+
 '<section class="diaryWeek">'+btn(icon('chevron-left'),'diaryDay '+add(anchor,-7),'plain','上一周')+week+btn(icon('chevron-right'),'diaryDay '+add(anchor,7),'plain','下一周')+'</section>'+
 section(filters.history?'全部日记':'这一天','<small>'+list.length+' 条记录 · 按时间从晚到早</small>'+(timeline||'<div class="empty">'+icon('notebook-pen')+'还没有记录'+btn('记下第一件小事','diaryNew','link')+'</div>'))+'</div>'
}
function mountDiary(){
 if(page!=='diary')return
 const picker=$('.diary [name=anchor]')
 picker.onchange=()=>{filters={}}
 const map=new Map(rows('diary').map(x=>[x.id,x]))
 document.querySelectorAll('[data-story]').forEach(async el=>{
 const x=map.get(Number(el.dataset.story))
 if(hasPictures(x))showPictures(el,await getPictures(x))
 })
}
