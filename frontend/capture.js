// In the editor, a short local marker stands in for each image.
const picturePattern=/【图片([1-9]\d{0,5})】/g
const hasPictures=x=>/【图片[1-9]\d{0,5}】/.test(x.body||'')
const getPictures=x=>x.pictures?.files??(x.id&&hasPictures(x)?api('/api/pictures/'+x.id):{})
function showPictures(el,files){
 const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),texts=[]
 while(walk.nextNode())if(!walk.currentNode.parentElement.closest('code,pre,.katex'))texts.push(walk.currentNode)
 for(const node of texts){
 const s=node.nodeValue,frag=document.createDocumentFragment()
 let start=0
 for(const hit of s.matchAll(picturePattern)){
 const src=files[hit[1]]
 if(!src)continue
 let img=new Image()
 img.src=src;img.alt=hit[0];img.className='notePic';img.loading='lazy'
 frag.append(s.slice(start,hit.index),img)
 start=hit.index+hit[0].length
 }
 if(start){frag.append(s.slice(start));node.replaceWith(frag)}
 }
}
async function encodePicture(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20971520)throw Error('请选择 20 MB 以内的 PNG、JPEG 或 WebP 图片')
 const image=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),scale=Math.min(1,2560/Math.max(image.width,image.height))
 canvas.width=Math.max(1,Math.round(image.width*scale))
 canvas.height=Math.max(1,Math.round(image.height*scale))
 canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
 image.close()
 return canvas.toDataURL('image/webp',.92)
}
function bindPictures(input,initial={}){
 const bar=document.createElement('div')
 bar.className='picbar wide'
 bar.innerHTML='<div class="line"><button type="button">'+icon('image-plus')+'插入图片</button><small>粘贴截图或拖入图片</small><input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden></div><div class="thumbs"></div>'
 const host=input.closest('label')||input
 host.after(bar)
 const picker=bar.querySelector('input'),thumbs=bar.querySelector('.thumbs')
 let files={...initial},busy=false
 function used(){
 return Object.fromEntries(Array.from(input.value.matchAll(picturePattern),m=>[m[1],files[m[1]]]).filter(([,src])=>src))
 }
 input.payload=()=>{
 if(busy)throw Error('图片正在处理，请稍候')
 return {files:used()}
 }
 function redraw(){
 thumbs.replaceChildren()
 for(const [n,src] of Object.entries(used())){
 const button=document.createElement('button'),img=new Image()
 button.type='button';button.title='移除图片 '+n
 img.src=src;img.alt='图片 '+n;button.append(img,n+' ×')
 button.onclick=()=>{input.value=input.value.replaceAll('【图片'+n+'】','');input.dispatchEvent(new Event('input'));input.focus()}
 thumbs.append(button)
 }
 }
 async function insert(list){
 if(busy||!list.length)return
 busy=true;bar.classList.add('processing')
 try{
 const batch=await Promise.all(Array.from(list,encodePicture))
 const current=Object.values(used())
 if(current.length+batch.length>16||[...current,...batch].reduce((a,v)=>a+v.length,0)>12000000)throw Error('单篇最多 16 张图片，压缩后总计约 9 MB')
 let n=Math.max(0,...Object.keys(files).map(Number))
 let markers=batch.map(src=>{files[++n]=src;return '【图片'+n+'】'}).join('\n')
 input.setRangeText(markers+'\n',input.selectionStart,input.selectionEnd,'end')
 input.dispatchEvent(new Event('input'));input.focus()
 }finally{busy=false;bar.classList.remove('processing');picker.value=''}
 }
 bar.querySelector('button').onclick=()=>picker.click()
 picker.onchange=()=>insert(picker.files)
 input.onpaste=e=>{
 if(e.clipboardData.files.length){e.preventDefault();insert(e.clipboardData.files)}
 }
 input.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}
 input.ondrop=e=>{if(e.dataTransfer.files.length){e.preventDefault();insert(e.dataTransfer.files)}}
 input.addEventListener('input',()=>{redraw();if(modal.open&&$('#preview'))$('#preview').hidden=true})
 redraw();refresh()
}
function quickStudy(x,d,details){
 let fieldGroup=page==='study'?filters.group:''
 let group=x.group||fieldGroup||'随手记'
 let body='<textarea class="capture" name="body" aria-label="随手记内容" placeholder="直接写下想法，或粘贴一张截图…" autofocus>'+esc(x.body)+'</textarea>'
 pop('随手记',body+'<div class="line">'+btn(icon('eye')+'预览','preview')+'<small>Ctrl / ⌘ + Enter 保存</small></div><article id="preview" hidden></article><details class="extra"><summary>标题、分类、时长及更多</summary><div class="grid">'+details+'</div></details>',v=>submitStudy(x,d,v))
 const form=$('#edit')
 form.elements.title.required=false
 form.elements.title.placeholder='留空自动取首行'
 let sel=form.elements.group
 if(!Array.from(sel.options).some(o=>o.value===group))sel.add(new Option(group,group))
 sel.value=group
 bindPictures(form.elements.body,x.pictures?.files)
 form.elements.body.focus()
}
async function submitStudy(x,d,v){
 const body=v.body||'',pics=$('#edit [name=body]').payload()
 const line=body.replace(picturePattern,'').trim().split('\n')[0].replace(/^#+\s*/,'').trim()
 if(!body.trim()&&!v.title.trim())throw Error('先写点内容，或插入图片')
 let title=v.title.trim()||line.slice(0,70)||(Object.keys(pics.files).length?'图片笔记 ':'随手记 ')+now().slice(11)
 let data={...x,...v,kind:'study',day:v.day||d,title,body,pictures:pics,review:!!v.review,favorite:!!v.favorite}
 delete data.id
 const button=$('#edit footer .primary')
 if(button.disabled)return
 button.disabled=true
 try{
 const id=await api('/api/save/'+(x.id||0),data)
 selectedNote=x.id||id
 if(!x.id&&page==='study')filters={}
 modal.close();await sync();toast('已保存')
 }finally{button.disabled=false}
}
const eventIdeas='课程 自习 论文阅读 实验 组会 答辩 项目截止 面试 考试 运动 健康就医 出行 聚会 生日纪念 购物缴费 休息'.split(' ')
function eventPicker(){
 const select=$('#edit [name=group]')
 const area=document.createElement('div')
 area.className='wide typePicker'
 area.innerHTML='<div class="line"><input aria-label="自定义日程类型" placeholder="自定义日程类型" maxlength="32"><button type="button">添加并选用</button></div><div class="suggestions"></div>'
 select.parentElement.after(area)
 const input=area.querySelector('input'),add=area.querySelector('button')
 let pending=Promise.resolve()
 function choose(name){
 pending=pending.catch(()=>{}).then(()=>applyName(name))
 return pending
 }
 area.finish=async()=>{
 if(input.value.trim())await choose(input.value)
 else await pending
 return select.value
 }
 async function applyName(name){
 name=name.trim()
 if(!name)return input.focus()
 if(!S.event.includes(name)){
 const next={...S,event:[...S.event,name]}
 await api('/api/settings',next)
 S=next
 }
 if(!Array.from(select.options).some(o=>o.value===name))select.add(new Option(name,name))
 select.value=name;input.value='';suggest()
 }
 function suggest(){
 const row=area.querySelector('.suggestions')
 row.replaceChildren()
 for(const label of eventIdeas.filter(v=>!S.event.includes(v))){
 const b=document.createElement('button');b.type='button';b.textContent=label
 b.onclick=()=>choose(label);row.append(b)
 }
 }
 add.onclick=()=>choose(input.value)
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();choose(input.value)}}
 suggest()
}
