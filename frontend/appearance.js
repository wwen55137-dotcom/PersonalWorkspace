const presets=['奶油治愈风','多彩马卡龙风','清新蓝紫风','极简白色风','深色夜间模式']
const widgets={diary:'生活日记',quick:'快捷操作',numbers:'今日概览',focus:'重点任务',month:'月历和日程',week:'本周趋势',recent:'最近记录',due:'截止提醒',goals:'目标和预算',cash:'财务概览'}
const styleKey='workspace.appearance.v1'
let look={}
try{look=JSON.parse(localStorage.getItem(styleKey))||{}}catch{}
const mediaDark=matchMedia('(prefers-color-scheme: dark)')
const mode=()=>look.mode||(S?.dark?'dark':'light')
const isDark=()=>mode()==='system'?mediaDark.matches:mode()==='dark'
function rememberMode(m){
 look.mode=m
 localStorage.setItem(styleKey,JSON.stringify(look))
}
async function setMode(m){
 rememberMode(m)
 if(m==='system'){paint();return}
 await post('settings',{...S,dark:m==='dark'})
}
mediaDark.addEventListener('change',()=>{if(S&&mode()==='system'){paint();if($('#prefs [name=dark]'))$('#prefs [name=dark]').checked=isDark()}})
function paint(){
 const b=document.body
 if(page!=='study'||cards)b.classList.remove('reading')
 b.dataset.page=page
 b.dataset.skin=isDark()?4:Math.max(0,presets.indexOf(look.skin))
 b.classList.toggle('dark',isDark())
 b.classList.toggle('still',!!look.still)
 b.classList.toggle('compact',look.density==='紧凑')
 b.style.setProperty('--radius',Math.min(20,Math.max(12,+look.radius||18))+'px')
 b.style.removeProperty('--custom')
 if(/^#[0-9a-f]{6}$/i.test(look.color))b.style.setProperty('--custom',look.color)
}
function appearance(){
 const modes=['浅色','深色','跟随系统'].map((name,i)=>{
 const value=['light','dark','system'][i]
 return '<label><input type="radio" name="mode" value="'+value+'" '+(mode()===value?'checked':'')+'>'+name+'</label>'
 }).join('')
 const skins=presets.map((name,i)=>`<label class="skin"><input type="radio" required name="skin" value="${name}" ${(S.dark?4:Math.max(0,presets.indexOf(look.skin)))===i?'checked':''}><i></i>${name}</label>`).join('')
 return section('<span>'+icon('palette')+' 外观设置</span>',`<form id="appearance">
 <div class="segments">${modes}</div><h4>强调色预设</h4><div class="skins">${skins}</div><div class="preferences">
 ${mselect('页面密度','density',['舒适','紧凑'],look.density)}
 ${field('卡片圆角（像素）','radius',+look.radius||18,'number','min="12" max="20" required')}
 ${field('强调色','color',look.color||'#9774bd','color')}
 ${check('使用自定义色','custom',look.color)}${check('减少动画','still',look.still)}</div>
 <h4>首页显示</h4><div class="preferences">${Object.entries(widgets).map(([id,title])=>check(title,id,!look.hidden?.includes(id))).join('')}</div>
 <div class="line"><button class="primary">保存外观</button><small>外观偏好保存在此浏览器</small></div></form>`)
}
async function storeAppearance(v){
 const dark=v.mode==='system'?S.dark:v.mode==='dark'
 const next={mode:v.mode,skin:v.skin===presets[4]?look.skin:v.skin,color:v.custom?v.color:null,density:v.density,radius:v.radius,still:v.still,hidden:Object.keys(widgets).filter(id=>!v[id])}
 if(dark!==S.dark)await api('/api/settings',{...S,dark})
 localStorage.setItem(styleKey,JSON.stringify(next))
 look=next;S.dark=dark;render();toast('外观已保存')
}
paint()
function keyHelp(){
 pop('键盘快捷键',[['Alt + J','写生活日记'],['Alt + N','学习随手记'],['N','新建当前类型的记录，首页新建待办'],['/','搜索当前列表'],['Ctrl / ⌘ + Enter','保存弹窗'],['Esc','关闭弹窗'],['?','查看快捷键']].map(([key,text])=>cardRow(text,'<kbd>'+key+'</kbd>')).join(''))
}
document.addEventListener('keydown',e=>{
 if(e.isComposing||!S)return
 if(modal.open){
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&$('#edit footer .primary')){e.preventDefault();$('#edit').requestSubmit()}
 return
 }
 if(e.key==='Escape'&&document.body.classList.contains('reading')){document.body.classList.remove('reading');return}
 if(e.altKey&&e.code==='KeyJ'&&allowNoteChange('new')){e.preventDefault();diaryEditor();return}
 if(e.altKey&&e.code==='KeyN'&&allowNoteChange('new')){e.preventDefault();editor('study');return}
 if(e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,select,textarea,[contenteditable]'))return
 if(e.key==='?')keyHelp()
 if(e.key==='/'){e.preventDefault();$('[name=q]')?.focus()}
 if(e.key.toLowerCase()==='n'&&allowNoteChange('new')){
 e.preventDefault()
 if(page==='diary')diaryEditor()
 else if(page==='finance')moneyEditor('bill')
 else if(page==='home')editor('task')
 else if(['study','work','event','task'].includes(page))editor(page,{},page==='event'?anchor:today())
 }
})
document.addEventListener('invalid',e=>toast(e.target.validationMessage,true),true)
function shell(content){
 let nav=Object.keys(names).map((k,i)=>btn(icon(icons[i])+'<span>'+names[k]+'</span>','go '+k,(page===k?'active ':'')+'nav-'+k,names[k])).join('')
 let avatar='<b class="avatar">'+esc(Array.from(S.name)[0])+'</b>'
 let day=new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})
 let head=page==='home'?'':`<div class="page-title line"><div class="grow"><h1>${names[page]}</h1><small>${day}</small></div>${['study','work','task','event'].includes(page)?btn(icon('plus')+(page==='study'?'随手记':'新增'+names[page]),'new '+page,'primary'):''}</div>`
 return `<aside>${brand}<nav>${nav}</nav><div class="profile">${avatar}<span>${esc(S.name)}</span>${btn(icon('log-out'),'logout','plain','退出登录')}</div></aside>
 <main><header>${btn(icon('panel-left'),'toggle','plain','展开或折叠导航')}<span>${names[page]}</span><div class="grow"></div>${desktopBridge?btn(icon('panels-top-left')+' 浮窗','widget','plain','显示桌面浮窗'):''}${btn(icon('keyboard'),'keys','plain','快捷键 ?')}${btn(icon(isDark()?'sun':'moon'),'theme','plain','切换主题')}${btn(icon('bell')+'<span id="count">'+(reminders().length||'')+'</span>','bell','plain','提醒')}</header>
 <div class="wrap">${head}${content}</div></main>`
}
