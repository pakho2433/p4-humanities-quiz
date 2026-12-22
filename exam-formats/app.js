'use strict';
const $=s=>document.querySelector(s),main=$('main'),dlg=$('dialog'),menu=$('#menu');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const icon=(n,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths[n]+'</svg>';
const button=(a,t,n='',cls='btn',id='')=>`<button type="button" class="${cls}" data-act="${a}" data-id="${id}" ${cls.split(' ').includes('icon')?'aria-label="'+esc(t)+'" title="'+esc(t)+'"':''}>${n?icon(n):''}${cls.split(' ').includes('icon')?'':esc(t)}</button>`;
const options=(items,value)=>items.map(x=>{let [v,t]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>'}).join('');
const grades=['小一','小二','小三','小四','小五','小六'],terms=['第一學期','第二學期','第三學期','全年'],roles=['學生版','教師複核版'],states=['草稿','待複核','已定稿'],subject='人文科';
const unique=a=>[...new Set(a)],last=d=>d.revs.at(-1),day=d=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d)),year=n=>n+'/'+String(+n+1).slice(-2);
let db,data,view='home',tab=0,q='',filters={},selected=new Set(),compare=[],only=false,sortDesc=true,page=0,rows=[],timer,edit,dirty=false,loading=false;
const documents=()=>data.docs.filter(d=>!d.trash&&(!d.sample||data.samples)),doc=id=>data.docs.find(d=>d.id===id);
const label=r=>r.year+' '+r.grade+' '+r.subject+' '+r.term+' ・ '+r.role;
const version=(d,i=d.revs.length-1)=>'v'+(i+1)+'.0';
const id=()=>crypto.randomUUID();
function demos(){
 return [[4,2,1,1,3,22],[4,2,0,0,2,21],[5,1,1,2,3,18],[5,1,0,2,2,17],[2,1,0,2,1,15],[3,1,1,1,2,14],[4,1,0,2,2,12],[6,2,1,2,2,9],[4,2,0,2,1,5],[2,2,1,2,2,3]].map(([g,t,r,s,n,k],idx)=>{
 const grade=grades[g-1],term=terms[t-1],role=roles[r],yr=idx<7?2026:2025;
 const revs=Array.from({length:n},(_,i)=>{
 let range=g===4&&t===2?'四下第1至4課':grade+'第1至'+(g+3)+'課';
 let full=g>3,body=['考試範圍　'+range,'考試時間　'+(full?45:30)+'分鐘','全卷總分　'+(full?100:50)+'分','',full?'甲部　選擇題　'+(i?'15 題，每題 2 分，共 30 分':'10 題，每題 2 分，共 20 分'):'甲部　選擇題　10 題，每題 2 分，共 20 分',full?'乙部　填充題　10 題，每題 2 分，共 20 分':'乙部　配對題　5 題，每題 2 分，共 10 分',full?'丙部　資料分析題　3 題，每題 10 分，共 30 分':'丙部　短答題　4 題，每題 5 分，共 20 分',full?'丁部　短答題　4 題，每題 5 分，共 20 分':''].filter((x,j)=>x||j===3);
 if(full&&!i)body.push('戊部　配對題　5 題，每題 2 分，共 10 分');
 if(i)body.push('作答指示　請在指定位置作答。');
 if(r)body.push('','教師複核項目','□ 核對各部分題號及分數。',i>=2?'□ 逐題核對參考答案及評分準則。':'□ 核對參考答案。');
 if(i>=2)body.push('□ 核對學生版是否已刪除答案。');
 return {title:grade+subject+term+'考試',grade,term,role,subject,year:year(yr),state:states[i===n-1?s:0],body:body.join('\n'),note:['建立初稿','修訂題型及作答指示','補充教師複核項目'][i],time:Date.UTC(yr,11,k-n+1+i,7)};
 });
 return {id:id(),sample:true,star:[0,3,5].includes(idx),revs};
 });
}
function openDB(){
 return new Promise((resolve,reject)=>{
 const request=indexedDB.open('hk-primary-exam-formats-2026',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('library');
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{db=request.result;const tx=db.transaction('library','readwrite'),st=tx.objectStore('library'),get=st.get('data');
 get.onsuccess=()=>{data=get.result;if(!data){data={rev:1,samples:true,docs:demos()};st.put(data,'data')}};
 tx.oncomplete=resolve;tx.onabort=reject};
 });
}
async function save(change){
 let next=structuredClone(data);change(next);next.rev=data.rev+1;
 return new Promise(resolve=>{
 let conflict=false;
 const tx=db.transaction('library','readwrite'),st=tx.objectStore('library'),read=st.get('data');
 read.onsuccess=()=>{if(read.result.rev!==data.rev){conflict=true;tx.abort()}else st.put(next,'data')};
 tx.oncomplete=()=>{data=next;resolve(true)};
 tx.onabort=()=>{alert(conflict?'另一個分頁已更新資料。請先複製未儲存的內容，再重新整理本頁。':'無法儲存。請檢查瀏覽器的可用空間。');resolve(false)};
 });
}
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3200)}
function close(force=false){
 if(!force&&edit?.saving)return false;
 
 if(!force&&dirty&&!confirm('放棄未儲存的修改？'))return false;
 dirty=false;edit=null;loading=false;dlg.close();return true;
}
function modal(title,content,footer=''){
 menu.hidden=true;dlg.innerHTML='<div class="dochead"><h2>'+esc(title)+'</h2>'+button('close','關閉','X','icon')+'</div><div class="content">'+content+'</div>'+(footer?'<div class="foot">'+footer+'</div>':'');
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
dlg.oncancel=e=>{e.preventDefault();close()};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
function nav(){
 $('nav').innerHTML=[['home','格式庫','LibraryBig'],['compare','版本比較','Columns2'],['history','修訂記錄','History']].map(([a,t,n])=>button(a,t,n,a===view?'active':'')).join('');
 $('#tools').innerHTML=button('storage','本機儲存','HardDrive','')+'<span class="divider"></span>'+button('help','使用說明','CircleHelp','icon');
}
function render(){
 nav();menu.hidden=true;
 if(view==='compare')return showCompare();
 if(view==='history')return historyPage();
 main.innerHTML=`<section class="hero"><div class="wrap"><h1>考試格式庫</h1><p>整理各級人文科考試格式，追蹤修訂並比較版本。</p><div class="actions">${button('new','新增格式','Plus','btn primary')}${button('upload','上載文件','Upload')}</div></div></section>
 <div class="wrap"><section class="panel"><div class="tabbar"><div class="tabs"></div><div class="toolsrow">${data.samples&&documents().some(d=>d.sample)?button('samples','隱藏示例','','smallsample'):''}<label class="search">${icon('Search')}<input aria-label="搜尋格式" id="search" type="search" placeholder="搜尋格式名稱或內容…" value="${esc(q)}"></label></div></div><div class="bar"><div class="filters"></div><div class="actions" id="bulk"></div></div><div id="results"></div></section>
 <div class="note">${icon('ShieldCheck',16)}文件只儲存於此瀏覽器。${button('storage','管理備份','','link')}${data.samples?' · 目前包括示例格式 '+button('samples','隱藏示例','','link'):''}</div></div>`;
 $('#search').oninput=e=>{q=e.target.value;resetList()};list();
}
function resetList(){page=0;selected.clear();list()}
function tag(r){return '<span class="tag '+(r.role===roles[1]?'teacher':'')+'">'+icon(r.role===roles[1]?'UserRound':'GraduationCap',15)+r.role+'</span>'}
function status(r){return '<span class="status s'+states.indexOf(r.state)+'">'+r.state+'</span>'}
function fileIcon(r){return '<span class="docicon c'+(grades.indexOf(r.grade)+1)+'">'+icon('FileText',22)+'</span>'}
function list(){
 const all=documents(),rules=[()=>true,d=>d.star,d=>last(d).state===states[1]];
 $('.tabs').innerHTML=['全部格式','已收藏','待複核'].map((t,i)=>`<button data-act="tab" data-id="${i}" class="${tab===i?'active':''}">${i?icon(i===1?'Star':'Clock3',17):''}${t}${!i?'<b>'+all.length+'</b>':''}</button>`).join('');
 $('.filters').innerHTML=[['subject','科目',unique([subject,...all.map(d=>last(d).subject)])],['grade','級別',grades],['term','學期',terms],['year','學年',unique(all.map(d=>last(d).year)).sort().reverse()],['role','版本',roles]].map(([k,t,a])=>`<label><select aria-label="${t}" data-filter="${k}" class="${filters[k]?'chosen':''}">${options([['','全部'+t],...a],filters[k])}</select></label>`).join('');
 const query=q.trim().toLowerCase().split(/\s+/);
 rows=all.filter(rules[tab]).filter(d=>Object.entries(filters).every(([k,v])=>!v||last(d)[k]===v)&&query.every(t=>Object.values(last(d)).filter(x=>typeof x==='string').join(' ').toLowerCase().includes(t))).sort((a,b)=>(last(b).time-last(a).time)*(sortDesc?1:-1));
 page=Math.min(page,Math.max(0,Math.ceil(rows.length/10)-1));let visible=rows.slice(page*10,page*10+10);
 const filtered=q||Object.values(filters).some(Boolean);
 $('#results').innerHTML=(rows.length?`<table class="list"><thead><tr><th><input type="checkbox" id="all" aria-label="全選本頁"></th><th>格式名稱</th><th>學年</th><th>版本類別</th><th class="version">最新版本</th><th>狀態</th><th class="date"><button data-act="sort">更新日期 ${icon(sortDesc?'ArrowDownWideNarrow':'ArrowUpDown',15)}</button></th><th>操作</th></tr></thead><tbody>${visible.map(d=>{
 const r=last(d);return `<tr data-row="${d.id}"><td><input class="pick" aria-label="選取${esc(r.title+r.role)}" type="checkbox" value="${d.id}" ${selected.has(d.id)?'checked':''}></td><td><button data-act="detail" data-id="${d.id}" class="filetitle">${fileIcon(r)}<span>${esc(r.title)}${!r.title.includes(r.grade)||!r.title.includes(r.subject)||!r.title.includes(r.term)?'<small>'+esc(r.grade+' · '+r.subject+' · '+r.term)+'</small>':''}</span></button></td><td>${r.year}</td><td>${tag(r)}</td><td class="version">${version(d)}</td><td>${status(r)}</td><td class="date">${day(r.time)}</td><td>${button('star',d.star?'取消收藏':'加入收藏','Star','icon star '+(d.star?'on':''),d.id)} ${button('more','更多操作','Ellipsis','icon more',d.id)}</td></tr>`
 }).join('')}</tbody></table>`:`<div class="empty">${icon('FolderOpen',32)}<p>${filtered?'找不到符合條件的格式':tab===1?'尚未收藏格式':tab===2?'暫時沒有待複核的格式':'尚未建立格式'}</p>${filtered||tab?button('reset','顯示全部格式'):button('new','新增格式','Plus')}</div>`)+`<div class="foot"><span>共 ${rows.length} 份格式　${filtered?button('reset','清除篩選','','link'):''}</span><div class="row">${rows.length>10?button('prev','上一頁','ChevronLeft','icon')+(page+1)+' / '+Math.ceil(rows.length/10)+button('next','下一頁','ChevronRight','icon'):''}</div></div>`;
 bulk();
}
function bulk(){
 let inputs=[...document.querySelectorAll('.pick')];inputs.forEach(c=>c.closest('tr').classList.toggle('sel',c.checked));
 if($('#all')){$('#all').checked=inputs.every(c=>c.checked);$('#all').indeterminate=!$('#all').checked&&inputs.some(c=>c.checked)}
 $('#bulk').innerHTML=(selected.size?'<span class="small">已選 '+selected.size+' 份</span>':'')+button('compare','比較版本','Columns2','btn accent')+`<button class="btn" data-act="export">${icon('Download',16)}匯出${icon('ChevronDown',14)}</button>`;
}
function pop(target,items,key=''){
 menu.innerHTML=items.map(([a,t,n])=>button(a,t,n,a==='trash'?'danger':'',key)).join('');menu.hidden=false;
 let rect=target.getBoundingClientRect();menu.style.left=Math.max(6,Math.min(innerWidth-206,rect.right-198))+'px';menu.style.top=Math.max(6,rect.bottom+menu.offsetHeight+8>innerHeight?rect.top-menu.offsetHeight-4:rect.bottom+4)+'px';
}
function detail(key){
 const [uid,idx]=key.split(':'),d=doc(uid),i=idx===undefined?d.revs.length-1:Number(idx),r=d.revs[i],ref=uid+':'+i;
 modal(r.title,`<div class="flex">${tag(r)}${status(r)}<span>${version(d,i)} · ${day(r.time)}</span>${d.sample?'<span class="small">示例格式</span>':''}</div>
 <p style="margin-top:12px">${esc(label(r))}</p><div class="paper">${esc(r.body)}</div><p class="small">修訂摘要　${esc(r.note||'未填寫')}</p>
 <div class="flex" style="margin-top:15px">${button('copy','複製內容','Copy','link',ref)}${button('duplicate','另存為新格式','Files','link',ref)}${button('revisions','修訂記錄（'+d.revs.length+'）','History','link',uid)}${r.file?button('original','下載原檔','Download','link',ref):''}</div>`,
 button('printOne','列印／PDF','Printer','btn',ref)+button('wordOne','匯出 Word','Download','btn',ref)+button('edit',r===last(d)?'編輯格式':'以此版修訂','Pencil','btn primary',ref));
}
function get(key){const [uid,i]=key.split(':');return i===undefined?last(doc(uid)):doc(uid).revs[+i]}
function historyItem(d,i){
 let r=d.revs[i],k=d.id+':'+i;
 return `<div class="history">${fileIcon(r)}<div class="grow">${button('detail',r.title+'　'+version(d,i),'','link',k)}<p class="small">${esc(label(r))} ${d.sample?'（示例）':''}</p><p>${esc(r.note||'修訂內容')}</p></div><div class="small">${day(r.time)}<br>${status(r)}</div>${button('versus','比較','Columns2','btn',k)}</div>`;
}
function historyPage(){
 let a=documents().flatMap(d=>d.revs.map((r,i)=>({d,r,i}))).sort((x,y)=>y.r.time-x.r.time);
 main.innerHTML='<div class="wrap other"><div class="dochead"><h1>修訂記錄</h1><label class="search">'+icon('Search')+'<input id="hq" placeholder="搜尋歷來版本、內容或摘要…" aria-label="搜尋修訂記錄"></label></div><section class="panel" id="log"></section></div>';
 ($('#hq').oninput=()=>{$('#log').innerHTML=a.filter(({r})=>[r.title,label(r),r.note,r.body,r.state].join(' ').toLowerCase().includes($('#hq').value.trim().toLowerCase())).map(({d,i})=>historyItem(d,i)).join('')||'<p class="empty">找不到修訂記錄</p>'})();
}
function editor(mode,key){
 const source=key?get(key):null,updating=mode==='edit',upload=mode==='upload',r=source||{year:'2026/27',subject,grade:'小四',term:terms[1],role:roles[0],state:states[0],title:'',body:''};
 edit={id:updating?key.split(':')[0]:null,file:null,source};
 const field=(k,t,values,attr='')=>'<label>'+t+'<select id="'+k+'" '+attr+'>'+options(values,k==='state'&&!updating?states[0]:r[k])+'</select></label>';
 let subjects=unique([subject,'常識科','科學科','中國語文科','英國語文科','數學科',...data.docs.map(d=>last(d).subject)]);
 modal(updating?'修訂格式':upload?'上載文件':source?'另存為新格式':'新增格式',`<form id="entry" class="grid triple">
 <div class="full"><input id="file" type="file" accept=".docx,.txt,.md,.pdf" hidden><button type="button" data-act="choose" class="drop" id="drop">${icon('CloudUpload',21)}　${updating?'上載修訂文件':'選擇或拖放文件'}<small>支援 Word（.docx）、PDF 及純文字檔，最多 15 MB</small></button><p id="fileInfo" class="small" aria-live="polite"></p></div>
 <label class="full">格式名稱<input class="field" id="title" maxlength="120" placeholder="例如：小四人文科第二學期考試" value="${esc(r.title+(mode==='duplicate'?'（副本）':''))}"></label>
 <label>學年<input id="year" class="field" list="years" value="${r.year}" maxlength="9" placeholder="2026/27"><datalist id="years">${options(Array.from({length:15},(_,i)=>year(2030-i)))}</datalist></label>
 <label>科目<input id="subject" class="field" maxlength="30" list="subjects" value="${esc(r.subject)}"><datalist id="subjects">${options(subjects)}</datalist></label>
 ${field('grade','級別',grades)}${field('term','學期',terms)}${field('role','版本類別',roles,updating?'disabled':'')}${field('state','狀態',states)}
 <div class="full" id="roleWarning" hidden></div>
 <label class="full">格式內容　<span class="small">每項分行輸入，方便比較修訂。</span><textarea class="field" id="body" placeholder="考試範圍&#10;考試時間&#10;全卷總分&#10;甲部　選擇題　10 題，每題 2 分，共 20 分">${esc(r.body)}</textarea></label>
 <label class="full">修訂摘要（選填）<input class="field" id="note" maxlength="240" placeholder="例如：調整甲部題數及配分"></label>
 <div id="error" class="full warn" hidden role="alert"></div></form>`,button('close','取消')+button('save',updating?'儲存為新版本':'儲存格式','Check','btn primary'));
 $('#entry').onsubmit=e=>e.preventDefault();$('#entry').oninput=()=>dirty=true;
 $('#role').onchange=()=>{let warning=$('#roleWarning');warning.hidden=$('#role').value!==roles[0]||source?.role!==roles[1];warning.className='full warn';warning.textContent='已轉為學生版，儲存前請刪除答案、評分準則及教師備註。'};
 $('#file').onchange=e=>readFile(e.target.files[0]);
 $('#drop').ondragover=e=>e.preventDefault();$('#drop').ondrop=e=>{e.preventDefault();readFile(e.dataTransfer.files[0])};
 if(upload)$('#file').click();else if(!source)$('#title').focus();
}
async function readFile(f){
 if(!f||loading)return;
 if(!/\.(docx|pdf|txt|md)$/i.test(f.name)||f.size>15*1024*1024)return errorMsg('請選擇不超過 15 MB 的 .docx、.pdf、.txt 或 .md 文件。');
 if($('#body').value.trim()&&dirty&&!confirm('以文件內容取代目前輸入的文字？'))return;
 const current=edit;loading=true;$('#error').hidden=true;$('#fileInfo').textContent='正在本機讀取文件…';
 try{
 const raw=await originalData(f);let body='';
 try{body=/\.docx$/i.test(f.name)?await readWord(await f.arrayBuffer()):/\.pdf$/i.test(f.name)?await readPDF(await f.arrayBuffer()):await f.text()}catch{}
 if(edit!==current)return;
 edit.file={name:f.name,data:raw};dirty=true;
 $('#body').value=body.trim();
 const title=f.name.replace(/\.[^.]+$/,'');
 if(!$('#title').value)$('#title').value=title.slice(0,120);
 if(!edit.id){
 const g=grades.find(g=>title.includes(g))||grades[Number(title.match(/P([1-6])/i)?.[1])-1],t=terms.find(t=>title.includes(t)),y=title.match(/(?:^|\D)(?:20)?(\d\d)[-_/](?:20)?(\d\d)(?!\d)/);
 if(g)$('#grade').value=g;if(t)$('#term').value=t;if(y&&(+y[1]+1)%100===+y[2])$('#year').value=year(2000+Number(y[1]));
 if(/教師|答案|複核/.test(title))$('#role').value=roles[1];else if(title.includes('學生'))$('#role').value=roles[0];
 }
 $('#fileInfo').textContent='已附加 '+f.name+'。只擷取文字，請核對表格、圖片及分行。';
 if(!body.trim())errorMsg('未能擷取文字。掃描檔或受保護的文件可保留原檔，請手動輸入格式內容。');
 }catch{if(edit===current)errorMsg('讀取失敗，請重新選擇文件。')}
 finally{if(edit===current)loading=false}
}
function errorMsg(t){$('#error').hidden=false;$('#error').textContent=t;$('#error').scrollIntoView({block:'center'})}
async function submit(){
 if(!edit)return;
 if(loading)return errorMsg('正在處理文件，請稍候。');
 const r=Object.fromEntries(['title','year','subject','grade','term','role','state','body','note'].map(k=>[k,$('#'+k).value.trim()]));
 const ym=r.year.match(/^(\d{4})(?:[\/\-](\d{2}|\d{4}))?$/);
 if(!ym||+ym[1]<1900||+ym[1]>9998||ym[2]&&ym[2]!==String(+ym[1]+1)&&ym[2]!==String(+ym[1]+1).slice(-2))return errorMsg('請填寫相連的學年，例如 2026/27。');
 r.year=year(+ym[1]);
 if(!r.subject||!r.body)return errorMsg('請填寫科目及格式內容。');
 r.title||=r.grade+r.subject+r.term+'考試';
 if(r.role===roles[0]&&/參考答案|評分準則|教師複核|教師版|答案[:：]/.test(r.body+' '+(edit.file?.name||''))&&!confirm('內容或檔名可能包含教師資料，確定儲存為學生版？'))return;
 r.time=Date.now();if(edit.file)r.file=edit.file;
 const uid=edit.id,existing=documents().find(d=>!d.sample&&last(d).title===r.title&&label(last(d))===label(r));
 let target=uid;
 if(!target&&existing){
 if(!confirm('已有同名、同分類及同版本類別的格式。按「確定」將本次內容加入該格式的修訂記錄，或按「取消」返回改名。'))return;
 target=existing.id;
 }
 r.note||=target?'更新格式內容':'建立格式';
 loading=true;edit.saving=true;$('[data-act=save]').disabled=true;
 const ok=await save(x=>{if(target){const d=x.docs.find(d=>d.id===target);d.revs.push(r);d.sample=false}else x.docs.push({id:id(),revs:[r],star:false,sample:false})});
 loading=false;
 if(!ok){edit.saving=false;$('[data-act=save]').disabled=false;return}
 close(true);view='home';clearFilters();sortDesc=true;render();toast(target?'已儲存新版本，舊版仍可查閱。':'已儲存格式');
}
function clearFilters(){filters={};tab=page=0;selected.clear();q=''}
function showCompare(){
 const a=documents().flatMap(d=>d.revs.map((r,i)=>[d.id+':'+i,r.title+' · '+r.year+' · '+r.role+' · '+version(d,i)+(d.sample?'（示例）':'')]));
 if(a.length<2){main.innerHTML='<div class="wrap panel empty">請先儲存兩個版本或兩份格式。<p>'+button('new','新增格式','Plus','btn primary')+'</p></div>';return}
 if(compare.length!==2||!compare.every(k=>a.some(([v])=>v===k))){
 const d=documents().find(x=>x.revs.length>1);
 compare=d?[d.id+':'+(d.revs.length-2),d.id+':'+(d.revs.length-1)]:[a[0][0],a[1][0]];
 }
 main.innerHTML=`<div class="wrap other"><div class="dochead"><h1>版本比較</h1><div class="flex">${button('report','列印／PDF','Printer')}${button('reportWord','匯出比較','Download','btn primary')}</div></div>
 <section class="panel"><div class="grid comparepick"><label class="label">舊版<select id="left">${options(a,compare[0])}</select></label>${button('swap','對調版本','ArrowLeftRight','icon')}<label class="label">新版<select id="right">${options(a,compare[1])}</select></label></div>
 <div id="comparison"></div><div class="flex" style="justify-content:flex-end;margin-top:18px">${button('edit','以新版修訂','Pencil','btn',compare[1])}</div></section></div>`;
 $('#left').onchange=$('#right').onchange=()=>{compare=[$('#left').value,$('#right').value];showCompare()};drawDiff();
}
function compared(r){return ['格式名稱　'+r.title,'學年　'+r.year,'級別及科目　'+r.grade+r.subject,'學期　'+r.term,'版本類別　'+r.role,'狀態　'+r.state,'',r.body].join('\n')}
function highlighted(a,b){
 const x=Array.from(a),y=Array.from(b);let i=0,j=0;
 while(i<x.length&&x[i]===y[i])i++;
 while(j<Math.min(x.length,y.length)-i&&x[x.length-1-j]===y[y.length-1-j])j++;
 return esc(x.slice(0,i).join(''))+'<mark>'+esc(x.slice(i,x.length-j).join(''))+'</mark>'+esc(x.slice(x.length-j).join(''));
}
let diffs;
function drawDiff(){
 const [before,after]=compare.map(get),counts={add:0,del:0,change:0};
 diffs=diffLines(compared(before),compared(after));for(const [k] of diffs)if(k!=='same')counts[k]++;
 const visible=diffs.filter(([k])=>!only||k!=='same');
 $('#comparison').innerHTML=`<div class="legend"><span class="add">＋ 新增 ${counts.add}</span><span class="del">－ 刪除 ${counts.del}</span><span class="change">修改 ${counts.change}</span><label><input type="checkbox" id="only" ${only?'checked':''}> 只顯示差異</label></div>
 <div class="diff"><div class="diffline head"><div>舊版　${esc(before.title)}</div><div>新版　${esc(after.title)}</div></div>${visible.map(([k,x,y])=>'<div class="diffline"><div class="'+(k==='add'?'':k)+'">'+(k==='change'?'<b>修改</b>'+highlighted(x,y):k==='del'?'<b>刪除</b><s>'+esc(x)+'</s>':esc(x))+'</div><div class="'+(k==='del'?'':k)+'">'+(k==='change'?'<b>修改</b>'+highlighted(y,x):k==='add'?'<b>新增</b>'+esc(y):esc(y))+'</div></div>').join('')||'<p class="empty">兩個版本的內容相同。</p>'}</div><p class="small" style="margin-top:10px">按欄位及文字行比較，不包括原檔的字體、圖片及版面。</p>`;
 $('#only').onchange=e=>{only=e.target.checked;drawDiff()};
}
function goCompare(key){
 if(key){let [uid,i]=key.split(':'),d=doc(uid);i=i===undefined?d.revs.length-1:+i;
 const ref=uid+':'+i,other=documents().find(m=>m.id!==uid);
 compare=i?[uid+':'+(i-1),ref]:[ref,d.revs.length>1?uid+':1':other?other.id+':'+(other.revs.length-1):ref];
 }else if(selected.size===2)compare=[...selected].map(doc).sort((a,b)=>last(a).time-last(b).time).map(d=>d.id+':'+(d.revs.length-1));
 else if(selected.size===1)return goCompare([...selected][0]);
 else if(selected.size>2)return toast('請只選取兩份格式進行比較。');
 if(dlg.open)close();view='compare';render();window.scrollTo(0,0);
}
function storage(){
 const removed=data.docs.filter(d=>d.trash);
 modal('本機儲存與備份',`<div class="help"><h3>目前有 ${documents().length} 份可見格式</h3><p>所有原檔及修訂只儲存於目前裝置的瀏覽器。清除網站資料、使用私人瀏覽或更換裝置，可能令資料無法取回。建議定期下載備份，並妥善保管內含試卷的檔案。</p><div class="flex">${button('backup','下載完整備份','Download','btn primary')}${button('restore','匯入備份','Upload')}</div>
 <h3 style="margin-top:22px">示例格式</h3><p>示例供試用，並非正式試卷。修訂後的格式會保留在格式庫。</p>${button('samples',data.samples?'隱藏示例':'顯示示例','BookOpen')}
 <h3 style="margin-top:22px">回收筒（${removed.length}）</h3>${removed.map(d=>'<div class="history"><span class="grow">'+esc(last(d).title+' · '+last(d).role)+'</span>'+button('untrash','還原','RotateCcw','btn',d.id)+button('erase','永久刪除','Trash2','icon danger',d.id)+'</div>').join('')||'<p>沒有已移除的格式。</p>'}</div>`);
}
function validDoc(d){
 return d&&/^[a-f0-9-]{36}$/.test(d.id)&&typeof d.id==='string'&&Array.isArray(d.revs)&&d.revs.length>0&&d.revs.every(r=>r&&['title','year','subject','grade','term','role','state','body','note'].every(k=>typeof r[k]==='string')&&/^\d{4}\/\d{2}$/.test(r.year)&&grades.includes(r.grade)&&terms.includes(r.term)&&roles.includes(r.role)&&states.includes(r.state)&&Number.isFinite(new Date(r.time).valueOf())&&(!r.file||typeof r.file.name==='string'&&/\.(pdf|docx|md|txt)$/i.test(r.file.name)&&typeof r.file.data==='string'&&/^[a-zA-Z0-9+/]+=*$/.test(r.file.data)));
}
$('#restore').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value='';
 try{
 const imported=JSON.parse(await f.text());if(imported.type!=='hk-exam-1'||!Array.isArray(imported.docs)||!imported.docs.every(validDoc))throw Error();
 let added=[],skipped=0;
 for(let d of imported.docs){
 if(data.docs.some(a=>JSON.stringify(a.revs)===JSON.stringify(d.revs))){skipped++;continue}
 if(doc(d.id)||added.some(a=>a.id===d.id))d.id=id();added.push(d);
 }
 if(!added.length)return alert('所有格式已存在，毋須再次匯入。');
 if(!confirm('將合併 '+added.length+' 份格式，跳過 '+skipped+' 份重複格式。現有記錄會保留。'))return;
 if(await save(x=>x.docs.push(...added))){close();clearFilters();view='home';render();toast('已匯入備份。')}
 }catch{alert('無法讀取備份，請使用本網站匯出的完整備份檔。')}
};
async function copyText(t){
 try{await navigator.clipboard.writeText(t);if(dlg.open)close();toast('已複製至剪貼簿。')}catch{modal('複製內容','<textarea class="field" readonly id="manual">'+esc(t)+'</textarea><p>請選取文字後按「複製」。</p>');$('#manual').select()}
}
function printable(html){
 if(dlg.open)close();$('#print').innerHTML=html;window.print()
}
function formatted(r,v){return r.title+'\n'+label(r)+' · '+v+' · '+r.state+'\n\n'+r.body}
function exportAll(action){
 const part=selected.size?rows.filter(d=>selected.has(d.id)):rows;
 if(!part.length)return toast('沒有可匯出的格式。');
 if(part.some(d=>last(d).role===roles[1])&&part.some(d=>last(d).role===roles[0])&&!confirm('選取範圍同時包含學生版及教師複核版，確定要一併匯出？'))return;
 const title='人文科考試格式_'+day(Date.now()).replaceAll('/','-');
 let contents=part.map(d=>formatted(last(d),version(d))).join('\n\n──────────────────\n\n');
 if(action==='word')word(contents,title);
 if(action==='txt')download(new Blob(['\uFEFF'+contents],{type:'text/plain;charset=utf-8'}),title+'.txt');
 if(action==='print')printable(esc(contents));
 if(action==='csv'){
 const csv=[['格式名稱','學年','科目','級別','學期','版本類別','最新版本','狀態','更新日期','格式內容','修訂摘要','示例'],...part.map(d=>{const r=last(d);return [r.title,r.year,r.subject,r.grade,r.term,r.role,version(d),r.state,day(r.time),r.body,r.note,d.sample?'是':'否']})].map(line=>line.map(t=>'"'+(/^[\s]*[+=@\-]/.test(t)?"'":'')+t.replaceAll('"','""')+'"').join(',')).join('\r\n');
 download(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),title+'.csv');
 }
}
document.addEventListener('change',e=>{
 const t=e.target;if(t.dataset.filter){filters[t.dataset.filter]=t.value;resetList()}
 if(t.id==='all'||t.matches('.pick')){
 for(let c of t.id==='all'?document.querySelectorAll('.pick'):[t]){
 c.checked=t.checked;c.checked?selected.add(c.value):selected.delete(c.value);
 }bulk();
 }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true});
window.addEventListener('scroll',()=>menu.hidden=true);window.addEventListener('resize',()=>menu.hidden=true);
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]'),row=e.target.closest('[data-row]');
 const was=menu.hidden;menu.hidden=true;
 if(!b){if(row&&!e.target.matches('input'))detail(row.dataset.row);return}
 const a=b.dataset.act,k=b.dataset.id||'',uid=k.split(':')[0],d=doc(uid),v=d?version(d,k.includes(':')?+k.split(':')[1]:undefined):'';
 if(['more','export'].includes(a)&&!was&&menu.anchor===b)return;
 menu.anchor=b;
 switch(a){
 case 'home':case 'history':view=a;render();break;
 case 'compare':goCompare();break;
 case 'versus':goCompare(k);break;
 case 'swap':compare.reverse();showCompare();break;
 case 'report':printable('<h2>版本比較</h2>'+esc('舊版　'+$('#left').selectedOptions[0].textContent+'\n新版　'+$('#right').selectedOptions[0].textContent)+$('.diff').outerHTML);break;
 case 'reportWord':word('版本比較\n舊版　'+$('#left').selectedOptions[0].textContent+'\n新版　'+$('#right').selectedOptions[0].textContent+'\n\n'+diffs.filter(([t])=>t!=='same').map(([t,x,y])=>t==='add'?'新增　'+y:t==='del'?'刪除　'+x:'修改前　'+x+'\n修改後　'+y).join('\n')+(diffs.every(([t])=>t==='same')?'兩個版本的內容相同。':''),'版本差異摘要');break;
 case 'tab':tab=+k;resetList();break;
 case 'prev':page=Math.max(0,page-1);list();break;
 case 'next':page++;list();break;
 case 'sort':sortDesc=!sortDesc;page=0;list();break;
 case 'reset':clearFilters();render();break;
 case 'close':close();break;
 case 'new':case 'upload':case 'duplicate':case 'edit':editor(a,k);break;
 case 'choose':$('#file').value='';$('#file').click();break;
 case 'save':await submit();break;
 case 'detail':detail(k);break;
 case 'revisions':modal('修訂記錄',d.revs.map((r,i)=>historyItem(d,i)).reverse().join(''));break;
 case 'star':if(await save(x=>x.docs.find(m=>m.id===k).star=!d.star)){if(tab===1)selected.delete(k);list()}break;
 case 'more':pop(b,[['detail','查看格式','FileText'],['edit','修訂格式','Pencil'],['revisions','修訂記錄','History'],['versus','比較版本','Columns2'],['duplicate','另存為新格式','Files'],['copy','複製內容','Copy'],['wordOne','匯出 Word','Download'],['trash','移至回收筒','Trash2']],k);break;
 case 'export':pop(b,[['word','Word 文件','FileText'],['csv','試算表（CSV）','List'],['txt','純文字檔','FileDown'],['print','列印／另存 PDF','Printer']]);break;
 case 'word':case 'csv':case 'txt':case 'print':exportAll(a);break;
 case 'copy':copyText(get(k).body);break;
 case 'original':original(get(k).file);break;
 case 'wordOne':word(formatted(get(k),v),get(k).year+'_'+get(k).title+'_'+get(k).role+'_'+v);break;
 case 'printOne':printable(esc(formatted(get(k),v)));break;
 case 'trash':case 'untrash':case 'erase':
 if(a==='erase'&&!confirm('永久刪除這份格式、各次修訂及原檔？此操作無法復原。'))return;
 if(await save(x=>{if(a==='erase')x.docs=x.docs.filter(m=>m.id!==k);else x.docs.find(m=>m.id===k).trash=a==='trash'})){
 selected.delete(k);filters={};render();if(a==='trash')toast('已移至回收筒，可在「本機儲存」還原。');else storage()
 }break;
 case 'storage':storage();break;
 case 'samples':if(await save(x=>x.samples=!x.samples)){if(dlg.open)close();clearFilters();view='home';compare=[];render()}break;
 case 'backup':download(new Blob([JSON.stringify({type:'hk-exam-1',docs:data.docs})],{type:'application/json'}),'考試格式庫_完整備份_'+day(Date.now()).replaceAll('/','-')+'.json');break;
 case 'restore':$('#restore').click();break;
 case 'help':modal('使用說明',`<div class="help"><h3>一、建立或上載格式</h3><p>按「新增格式」手動輸入，或上載 Word（.docx）、PDF 或純文字檔。核對學年、科目、級別及學期，再逐項分行整理題型、題數及配分。原檔可從上載當次的修訂記錄下載。</p>
 <h3>二、分開學生版與教師複核版</h3><p>在「更多操作」選「另存為新格式」，修改版本類別及內容，便可分開記錄。請先刪除學生不應看見的答案及教師備註。修訂同一份文件時，請用「修訂格式」。</p>
 <h3>三、核對版本</h3><p>勾選兩份格式後按「比較版本」，或在修訂記錄中選擇舊版與新版。系統會按行標示文字差異，請另行核對原檔的排版及圖片。</p>
 <h3>四、匯出與備份</h3><p>匯出適用於已勾選的格式。如沒有勾選，則匯出所有符合篩選條件的最新版本。Word 會重新排版文字。請在「本機儲存」下載完整備份，以保留修訂記錄、原檔及回收筒。</p></div>`,button('close','明白','Check','btn primary'));break;
 }
});
openDB().then(render).catch(()=>{main.innerHTML='<div class="wrap panel empty">無法開啟本機資料庫。請容許瀏覽器儲存網站資料後重新整理。<p>'+button('reload','重新整理','RefreshCw')+'</p></div>';$('[data-act=reload]').onclick=()=>location.reload()});
