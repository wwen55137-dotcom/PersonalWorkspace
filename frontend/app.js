const brand='<div class="brand">'+icon('layers')+'<b>Personal Workspace</b></div>'
let previousPage=''
function render(){
 paint()
 const content={diary,finance,home,study:records,work:records,task:records,event:calendar,stats,settings}[page]()
 root.innerHTML=shell(content)
 if(previousPage!==page)$('.wrap').classList.add('enter')
 previousPage=page
 refresh();mountReader();decorateSettings();mountDiary()
}
function updateList(){$('#results').innerHTML=listBody();refresh();mountReader()}
document.oninput=e=>{
 if(e.target.closest('#filter')){if(!allowNoteChange('filter')){e.target.value=filters[e.target.name]||'';return}filters[e.target.name]=e.target.value;updateList()}
}
document.onchange=async e=>{
 let t=e.target
 if(t.dataset.step){let [id,i]=t.dataset.step.split(' '),x=structuredClone(A.find(r=>r.id==id));x.steps[i].done=t.checked;await save(x)}
 if(t.name==='anchor'&&t.value){anchor=t.value;render()}
 if(t.id==='import'&&t.files[0]&&confirm('备份后覆盖所有业务记录与偏好，继续？'))await post('restore',JSON.parse(await t.files[0].text()))
}
document.onsubmit=async e=>{
 e.preventDefault()
 let f=e.target,v=Object.fromEntries(new FormData(f))
 if(f.id==='appearance')return storeAppearance(v)
 if(f.id==='login'){await api('/auth/'+f.dataset.mode,v);await sync()}
 if(f.id==='prefs'){if(!!v.dark!==isDark())rememberMode(v.dark?'dark':'light');view=v.view;await post('settings',{...S,...v,dark:!!v.dark,hideMoney:!!v.hideMoney})}
 if(f.id==='password')await post('password',v)
}
document.onclick=async e=>{
 let b=e.target.closest('[data-act]');if(!b)return
 let [a,k,j]=b.dataset.act.split(' '),x=A.find(r=>r.id==k)
 if(!allowNoteChange(a))return
 if(a.startsWith("fin"))return financeAction(a,k,j)
 switch(a){
 case 'folder':filters.group=k==='all'?'':groups('study')[+k];render();return
 case 'read':selectedNote=+k;updateList();if(innerWidth<960)$('#reader')?.scrollIntoView({block:'start'});return
 case 'focusNote':document.body.classList.toggle('reading');return
 case 'writeNote':return writeNote(x)
 case 'diaryDay':anchor=k;filters={};break
 case 'diaryAll':filters={history:!filters.history};break
 case 'diaryNew':return diaryEditor()
 case 'diaryEdit':return diaryEditor(x)
 case 'diaryDelete':if(confirm('确定删除这条日记及附图？'))await post('delete/'+k,{},'日记已删除');return
 case 'widget':window.chrome.webview.postMessage('widget');return
 case 'keys':return keyHelp()
 case 'mini':miniAnchor=k;break
 case 'pickDay':page='event';view='日';anchor=k;scrollTo(0,0);break
 case 'toggle':document.body.classList.toggle('fold');return
 case 'go':page=k;filters={};anchor=today();view=S.view;if(innerWidth<=800)document.body.classList.remove('fold');scrollTo(0,0);return sync()
 case 'theme':return setMode(isDark()?'light':'dark')
 case 'logout':await api('/api/logout',{});location.reload();return
 case 'new':return editor(k,{},j||(k==='event'?anchor:today()))
 case 'edit':editor(x.kind,x);if(x.kind==='event')$('#edit footer').insertAdjacentHTML('afterbegin',btn('删除日程','del '+k,'danger'));return
 case 'copy':return editor(x.kind,{...x,id:undefined,created:undefined,...(x.kind==='study'?{pictures:{files:await getPictures(x)}}:{})})
 case 'convert':return editor('task',{title:x.title,group:x.group,priority:x.priority,body:x.plan||x.issues||x.body})
 case 'del':if(confirm('确认删除「'+x.title+'」？重复日程将删除整个系列。'))await post('delete/'+k,{},'已删除');return
 case 'done':await save({...x,status:done(x)?'待完成':'已完成'});if(!done(x))toast('已完成 · '+x.title);return
 case 'cycle':return save({...x,status:statusList[(statusList.indexOf(x.status)+1)%3]})
 case 'fav':return save({...x,favorite:!x.favorite})
 case 'preview':return preview()
 case 'close':return modal.close()
 case 'bell':return pop('截止与日程提醒',notices())
 case 'mode':filters.mode=k;break
 case 'cards':cards=!cards;break
 case 'reset':filters={};break
 case 'today':anchor=today();break
 case 'period':if(page==='stats')period=k;else view=k;break
 case 'shift':{let [s,t]=span(anchor,page==='stats'?period:view);anchor=k==='1'?add(t,1):add(s,-1);break}
 case 'category':{let v=prompt('新增名称')?.trim();if(v&&!S[k].includes(v))await post('settings',{...S,[k]:[...S[k],v]});return}
 case 'remove':if(confirm('删除此分类？已有记录将保留原名称。'))await post('settings',{...S,[k]:S[k].filter((_,i)=>i!=j)});return
 case 'backup':return post('backup',{},'已创建备份')
 case 'recover':if(confirm('恢复此备份？当前数据将自动备份后覆盖。'))await post('recover/'+k);return
 case 'export':return download(k,j)
 }
 render()
}
async function boot(){
 let ready=await api('/ready')
 if(ready==="active"){try{await sync();return}catch(e){if(e.message!=='请登录')throw e}}
 root.innerHTML='<div class="auth"><section>'+brand+'<h1>'+(ready?'欢迎回来':'创建个人账户')+'</h1><p>'+(ready?'登录后将在此设备保持登录':'仅首次设置 · 数据保存在本机')+'</p><form id="login" data-mode="'+(ready?'login':'setup')+'">'+(ready?'':field('昵称','name','','text','required maxlength="50"'))+field(ready?'密码':'设置密码（至少 10 位）','password','','password','required minlength="10" maxlength="256"')+'<button class="primary">'+(ready?'登录':'创建并进入')+'</button></form></section></div>'
 refresh();mountReader();decorateSettings();mountDiary()
}
boot()
setInterval(()=>{
 if(!S||modal.open)return
 let n=reminders().length
 if(n>Number($('#count').textContent))toast('有新的提醒，请点击右上角铃铛查看')
 $('#count').textContent=n||''
 if(page==='home'||page==='finance'&&!document.activeElement.matches('input,select,textarea'))sync()
},30000)

