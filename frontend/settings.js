function settings(){
 return appearance()+'<div class="grid">'+section('个人偏好','<form id="prefs">'+field('昵称','name',S.name,'text','required maxlength="50"')+'<label>默认日历视图'+select('view',views,S.view)+'</label>'+check('深色模式','dark',isDark())+check('隐藏首页及记账金额','hideMoney',S.hideMoney)+'<button class="primary">保存偏好</button></form>')+
 section('账户安全','<form id="password">'+field('当前密码','old','','password','required')+field('新密码','password','','password','required minlength="10" maxlength="256"')+'<button>修改密码</button></form>')+
 ['study','work','event'].map((k,i)=>section(['学习分类','工作项目','日程类型'][i]+btn(icon('plus'),'category '+k,'','新增'),S[k].map((x,j)=>btn(esc(x)+' ×','remove '+k+' '+j,'chip','删除分类')).join(''))).join('')+
 section('数据导出','<div class="tools">'+btn('全部数据 JSON','export json')+['study','work','diary'].map(k=>['CSV','Markdown'].map(f=>btn(names[k]+' '+f,'export '+f+' '+k)).join('')).join('')+'</div>')+
 section('备份与恢复',btn('创建数据库备份','backup')+'<label>导入 JSON（覆盖现有数据）<input type="file" accept=".json" id="import"></label>'+window.copies.map(x=>btn('恢复 '+esc(x),'recover '+x,'link')).join(''))+'</div>'
}
async function download(f,k){
 let a=[]
 for(const {id,...r} of A){
 if(['study','diary'].includes(r.kind)&&hasPictures(r)&&(!k||k===r.kind)){
 const files=await getPictures({id,...r})
 if(!k)r.pictures={files}
 if(f==='Markdown')r.body=r.body.replace(picturePattern,(s,n)=>files[n]?'![图片'+n+']('+files[n]+')':s)
 }
 a.push(r)
 }
 let content=JSON.stringify({settings:S,items:a,finance:k?undefined:await api("/api/finance/archive")},null,2),ext='json'
 if(k){
 let keys=['title','day','group','minutes','body','points','issues','plan','status','priority','tags','links','favorite','review','created']
 if(k==='diary')keys=['title','day','moment','mood','body','created']
 let data=a.filter(x=>x.kind===k)
 if(f==='CSV'){
 ext='csv'
 content='\ufeff'+[keys,...data.map(r=>keys.map(key=>String(r[key])))].map(row=>row.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(',')).join('\r\n')
 }else{
 ext='md';content=data.map(x=>'# '+x.title+'\n\n'+keys.slice(1).map(key=>'## '+key+'\n\n'+x[key]).join('\n\n')).join('\n\n---\n\n')
 }
 }
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([content]));link.download=(k||'workspace')+'-'+today()+'.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
