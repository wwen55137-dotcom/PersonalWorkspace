function calendarHandle(item,day,button){
 return button.replace('<button','<button data-move="'+item.id+'" data-from="'+day+'"')
}

;(()=>{
 let drag, saving=false, suppress=false
 const widget=location.pathname.endsWith('widget.html')
 function clear(){
   if(!drag)return
   drag.target?.classList.remove('drop-date')
   drag.source.classList.remove('moving')
   drag.badge?.remove()
   drag=null
 }
 function point(e){
   const d=drag
   if(!d||d.pointer!==e.pointerId)return
   if(!d.badge){
     if(e.type==="pointerup"||Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return
     d.source.setPointerCapture(e.pointerId)
     d.source.classList.add('moving')
     d.badge=document.createElement('div')
     d.badge.className='move-label'
     document.body.append(d.badge)
     suppress=true
   }
   d.target?.classList.remove('drop-date')
   d.target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]')
   d.target?.classList.add('drop-date')
   d.badge.textContent=d.target ? d.item.title+'  →  '+d.target.dataset.drop.slice(5) : '松开取消'
   d.badge.style.left=Math.max(4,Math.min(innerWidth-d.badge.offsetWidth-4,e.clientX-d.badge.offsetWidth/2))+'px'
   d.badge.style.top=Math.max(4,e.clientY-46)+'px'
 }
 document.addEventListener('pointerdown',e=>{
   if(!e.isPrimary)return
   clear()
   suppress=false
   const source=e.target.closest('[data-move]')
   if(!source||saving||e.button!==0||!document.querySelector('[data-drop]'))return
   const item=A.find(x=>x.id===Number(source.dataset.move))
   if(item)drag={source,item,pointer:e.pointerId,x:e.clientX,y:e.clientY}
 })
 document.addEventListener('click',e=>{
   if(suppress&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppress=false}
 },true)
 document.addEventListener('pointermove',point)
 document.addEventListener('pointercancel',clear)
 window.addEventListener('blur',clear)
 document.addEventListener('keydown',e=>{if(e.key==='Escape')clear()})
 document.addEventListener('pointerup',async e=>{
   if(!drag||drag.pointer!==e.pointerId)return
   point(e)
   const {source,item,target}=drag
   const to=target?.dataset.drop,from=source.dataset.from
   clear()
   if(!to||to===from)return
   const {start,end,repeat,id}=item
   if(repeat!=='不重复'&&!confirm('这会移动整个重复系列（包括历史日期），继续吗？'))return
   saving=true
   try{
     await api('/api/move/'+id,{days:offset(to,from),start,end,repeat})
     if(widget){
       selected=to;follow=selected===today();last=''
       channel.postMessage('changed')
       await updateWidget()
     }else await sync()
     toast('已移至 '+to)
   }catch(err){toast(err.message,true)}
   finally{saving=false}
 })
})()
