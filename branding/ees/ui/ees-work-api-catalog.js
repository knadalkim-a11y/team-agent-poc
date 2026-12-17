// The workspace owns storage and authorization. This controller owns the current editor only.
function createWorkApiCatalog({catalog, command, changed, paint, sampleImport=()=>false, returnToJob, contextChanged, focus, newId, wide=()=>false}) {
  const {esc}=workUI;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const blank=()=>({name:'',purpose:'',service_id:'',method:'GET',url:'',inputs:[],result_path:'',fields:[]});
  const screenNames={list:'API 명세 목록',detail:'API 상세',create:'API 명세 등록',edit:'API 명세 편집',import:'서비스 명세 URL',impact:'명세 변경 영향',test:'시험 실행'};
  let screen='list', id='', draft=null, original='', serviceName='', collapsedGroups=new Set();
  let error='', status='', busy=false, advanced=false, missing=false, leave=false;
  let generation=0, serviceEdit=null, importing=null, impact=null, trial=null, example='', fromJob=false;
  let receiptKey='', receiptId='', detailUses=null, detailVersion=0, leaveNext=null;
  // An opened API keeps the list in view when the work area is wide enough for both.
  const split=()=>wide()&&['detail','edit','test'].includes(screen);
  const current=()=>catalog()||{services:[],apis:[],can_manage:false};
  const all=()=>current().apis||[], services=()=>current().services||[];
  const api=()=>all().find(item=>item.id===id);
  const admin=()=>current().can_manage===true;
  const serviceLabel=value=>services().find(item=>item.id===value)?.name||'미분류';
  const snap=()=>JSON.stringify([draft,serviceName,example]);
  const dirty=()=>draft&&snap()!==original;
  const btn=(label,action,kind='',attrs='')=>`<button type="button" data-api-action="${action}" class="ew-api-btn ${kind}" ${attrs}>${esc(label)}</button>`;
  const back=(label,action='cancel')=>btn('‹  '+label,action,'link back');
  const opts=(choices,selected)=>choices.map(([k,v])=>`<option value="${esc(k)}" ${k===selected?'selected':''}>${esc(v)}</option>`).join('');
  const field=(name,label,value,attrs='')=>`<label><span>${esc(label)}</span><input name="api-${name}" value="${esc(value??'')}" ${attrs}></label>`;
  const select=(name,label,pairs,value,attrs='')=>`<label><span>${esc(label)}</span><select name="api-${name}" ${attrs}>${opts(pairs,value)}</select></label>`;
  const json=value=>value===undefined?'':JSON.stringify(value,null,2);
  const methods=['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];
  const types=['string','integer','number','boolean','array','object'];
  const pairs=list=>list.map(s=>[s,s]);
  const addr=value=>{try{const url=new URL(value);return decodeURI(url.pathname+url.search);}catch{return value||'';}};
  const serviceChoices=()=>[['','미분류'],...services().map(x=>[x.id,x.name]),['__new__','새 서비스 추가…']];
  function announce(){contextChanged?.(context());}
  function context(){
    const record=draft||(['detail','test','impact','import'].includes(screen)?api():null);
    let path='';
    try{path=new URL(record?.url).pathname;}catch{}
    return {screen:screen==='test'&&record?trialLabel(record):screenNames[screen],draftName:record?.name||'',api_id:record?.id||'',method:record?.method||'',
      service:record?(record.service_id==='__new__'?serviceName:serviceLabel(record.service_id)):'',purpose:record?.purpose||'',path,
      inputs:(record?.inputs||[]).slice(0,20).map(p=>p.label||p.name),fields:(record?.fields||[]).slice(0,20).map(p=>p.label||p.path)};
  }
  function go(next,focusSelector){
    screen=next;serviceEdit=null;error='';leave=false;leaveNext=null;generation++;busy=false;paint();announce();
    if(focusSelector)focus?.(focusSelector);
  }
  function reset(){
    generation++;screen='list';id='';draft=null;original='';serviceName='';collapsedGroups=new Set();
    error='';status='';busy=false;advanced=false;missing=false;leave=false;fromJob=false;leaveNext=null;
    serviceEdit=null;importing=null;impact=null;trial=null;example='';receiptKey='';receiptId='';detailUses=null;detailVersion=0;
  }
  function start(record=null,job=false){
    fromJob=job;draft=record?clone(record):blank();id=record?.id||'';
    serviceName='';example=draft.example==null?'':json(draft.example);advanced=false;missing=false;original=snap();importing=null;impact=null;status='';
    go(record?'edit':'create','[data-api-catalog] h2[tabindex]');
  }
  async function exitEditor(force=false){
    if(!force&&(dirty()||importing?.source_text||importing?.source_url)){leave=true;paint();focus?.('[data-api-action=stay]');return;}
    const edit=Boolean(draft?.id),job=fromJob;draft=null;original='';serviceName='';importing=null;impact=null;fromJob=false;go(edit?'detail':'list');
    if(job)await returnToJob(null);
    else if(edit&&!detailUses)await loadUses(id);
  }
  function apiRow(x,pane){
    return `<button type="button" class="ew-api-row" data-method="${esc(x.method)}" data-api-action="open" data-id="${esc(x.id)}"${pane&&x.id===id?' aria-current="true"':''}><b class="ew-api-method">${esc(x.method)}</b><span class="ew-api-name"><strong>${esc(x.name)}</strong><span class="ew-api-description">${esc(x.purpose)}</span></span><span class="ew-api-path">${esc(addr(x.url))}</span><i aria-hidden="true">›</i></button>`;
  }
  function serviceForm(mayDelete=false){
    const s=serviceEdit;
    const errorAttrs=s.error?'aria-invalid="true" aria-describedby="ew-service-error"':'';
    const input=field('service_edit',s.id?'서비스 이름':'새 서비스 이름',s.name,`maxlength="80" required placeholder="예: 설비보전" ${errorAttrs}`);
    return `<div class="service-form">${input}${btn('저장','service-save','primary')}${btn('취소','service-cancel')}
      ${mayDelete?btn(s.confirm?'삭제 확정':'서비스 삭제','service-delete','link'):''}
      ${s.error?`<p id="ew-service-error" class="err" role="alert">${esc(s.error)}</p>`:''}</div>`;
  }
  function listHTML(pane=false){
    const records=all();
    const groups=[...services().map(s=>[s.id,s.name]),['','미분류']];
    const managing=admin(), disabled=serviceEdit?'disabled':'';
    const parts=groups.map(([sid,name])=>{
      const members=records.filter(x=>(x.service_id||'')===sid).sort((a,b)=>addr(a.url).localeCompare(addr(b.url))||methods.indexOf(a.method)-methods.indexOf(b.method)||a.name.localeCompare(b.name));
      const editable=Boolean(sid)&&managing;
      const editing=editable&&serviceEdit?.id===sid;
      if(!members.length&&!editable)return '';
      const items=members.map(x=>apiRow(x,pane)).join('');
      const open=!collapsedGroups.has(sid);
      const count=`${members.length}개`;
      if(editing)return `<section class="service-group">${serviceForm(!members.length)}${open?items:''}</section>`;
      const group=!members.length?`<div class="empty-service"><span>${esc(name)}</span><small>${count}</small></div>`
        :`<details class="ew-api-group" data-group="${esc(sid)}" ${open?'open':''}><summary><span>${esc(name)}</span><span>${count}</span></summary>${items}</details>`;
      if(!editable)return group;
      const rename=`<button type="button" data-api-action="service-edit" data-id="${esc(sid)}" class="ew-api-btn link rename" aria-label="${esc(name)} 이름 변경" ${disabled}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m4 20 4.4-1 12-12a2 2 0 0 0-3.4-3.4l-12 12L4 20zM15.6 5l3.4 3.4"/></svg>이름 변경</button>`;
      return `<div class="service-group">${group}${rename}</div>`;
    }).join('');
    const addRow=`<button type="button" class="service-add-row" data-api-action="service-new" ${disabled}><span aria-hidden="true">＋</span><span>서비스 추가</span></button>`;
    const add=managing?(serviceEdit&&!serviceEdit.id?serviceForm():addRow):'';
    return `<div class="ew-api-toolbar"><h2>API 명세 ${records.length}개</h2>${managing?btn('API 명세 등록','create','primary'):''}</div>
      <div class="ew-api-groups" aria-label="서비스별 API 명세">${parts?`<div class="ew-api-thead" aria-hidden="true"><span>방식</span><span>이름 · 용도</span><span>주소</span></div>${parts}`:`<p class="ew-api-empty">등록된 API 명세가 없습니다.</p>`}${add}</div>`;
  }
  function gridCell(list,i,key,value,label,choices){
    const attrs=`name="api-${list}-${i}-${key}" data-map="${list}" data-index="${i}" data-key="${key}" aria-label="${esc(label)} ${i+1}"`;
    return `<label><span>${esc(label)}</span>${choices?`<select ${attrs}>${opts(choices,String(value??''))}</select>`:`<input ${attrs} value="${esc(value??'')}">`}</label>`;
  }
  // One line per parameter or result field. Column names sit once above the lines;
  // each control keeps its own label for assistive technology.
  const mapHead=(kind,labels)=>`<div class="ew-api-map-head" data-map-kind="${kind}" aria-hidden="true">${labels.map(label=>`<span>${esc(label)}</span>`).join('')}<span></span></div>`;
  const removeRow=(list,i,label)=>btn('×','remove-row','link remove',`data-list="${list}" data-index="${i}" aria-label="${label} ${i+1} 삭제" title="삭제"`);
  function mappingHTML(){
    const rows=(draft.inputs||[]).map((p,i)=>`<div class="ew-api-map" data-map-kind="inputs">${gridCell('inputs',i,'name',p.name,'파라미터 이름')}${gridCell('inputs',i,'in',p.in,'전송 위치',pairs(['path','query','header','body']))}${gridCell('inputs',i,'type',p.type,'자료형',pairs(types))}${gridCell('inputs',i,'required',p.required!==false,'필수 여부',[['true','필수'],['false','선택']])}${gridCell('inputs',i,'label',p.label,'업무 입력 이름')}${removeRow('inputs',i,'입력')}</div>`).join('');
    const fields=(draft.fields||[]).map((p,i)=>`<div class="ew-api-map" data-map-kind="fields">${gridCell('fields',i,'path',p.path,'응답 필드')}${gridCell('fields',i,'label',p.label,'표시 이름')}${gridCell('fields',i,'type',p.type||'string','자료형',pairs(types))}${removeRow('fields',i,'결과')}</div>`).join('');
    const request=`<div class="ew-api-subhead"><h3>요청 파라미터</h3>${btn('입력 추가','add-input','link')}</div>${rows?mapHead('inputs',['파라미터 이름','전송 위치','자료형','필수','업무 입력 이름'])+rows:''}`;
    const result=`<div class="ew-api-subhead"><h3>결과에 표시할 항목</h3>${btn('결과 추가','add-field','link')}</div>
      ${field('result_path','응답에서 결과가 있는 위치',draft.result_path,'placeholder="예: items · 비워두면 전체 응답"')}${fields?mapHead('fields',['응답 필드','표시 이름','자료형'])+fields:''}
      <label><span>예시 응답 (JSON, 선택)</span><textarea name="api-example" rows="4" maxlength="20000">${esc(example)}</textarea></label>`;
    // Editing shows what is sent beside what comes back. Registration starts from the address alone.
    if(screen==='edit')return `<div class="ew-api-columns" data-api-mapping><div>${request}</div><div>${result}</div></div>`;
    return `<details class="ew-api-advanced" data-api-advanced ${advanced?'open':''}><summary>입력·결과 설정</summary>${request}${result}</details>`;
  }
  function developmentHelp(){
    let link='';
    try{
      const url=new URL(current().development_url);
      if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)link=` <a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">EES Web 열기</a>`;
    }catch{}
    return `<p role="note">EES Web 담당자에게 필요한 기능 개발을 요청한 뒤, 공개된 API 주소를 등록하세요.${link}</p>`;
  }
  function inferParameters(source,parsed){
    const existing=(source.inputs||[]),seen=new Set(existing.map(x=>x.in+'\n'+(x.wire_name||x.name)));
    const add=(name,where)=>{if(!seen.has(where+'\n'+name)){existing.push({name,in:where,type:'string',label:name,required:true});seen.add(where+'\n'+name);}};
    for(const m of decodeURI(parsed.pathname).matchAll(/\{([\w.-]+)\}/g))add(m[1],'path');
    for(const [key,value] of parsed.searchParams)if(/^\{[\w.-]+\}$/.test(value))add(key,'query');
    source.inputs=existing;
  }
  function previewBody(){
    const op={...draft,inputs:[...(draft.inputs||[])],example:null};
    let exampleError='';
    if(example.trim()){
      try{op.example=JSON.parse(example);}catch{exampleError='예시 응답의 JSON 형식을 확인해 주세요.';}
    }
    // URL placeholders become inputs when saved. Reflect them without mutating
    // the form, especially when the user is still editing the address.
    if(workFlowPath(op))try{inferParameters(op,new URL(op.url,'https://service.invalid'));}catch{}
    return workPreviewCard({operation:op,exampleError});
  }
  function refreshPreview(target){
    const box=target.closest?.('[data-api-catalog]')?.querySelector?.('.preview-content50');
    if(box)box.innerHTML=previewBody();
  }
  function editorHTML(message=''){
    const edit=screen==='edit';
    const actions=btn('취소','cancel')+btn(edit?'저장':fromJob?'등록하고 선택':'등록','save','primary',edit&&!dirty()?'disabled':'');
    const sf=select('service_id','서비스',serviceChoices(),draft.service_id);
    const nf=field('name','API 이름',draft.name,'required maxlength="160" placeholder="예: 설비 알람 조회"');
    const mf=select('method','요청 방식',pairs(methods),draft.method);
    const uf=field('url',draft.url.startsWith('/')?'서비스 기본 주소 뒤의 경로':'API 주소',draft.url,'required spellcheck="false" placeholder="https://ems.example/api/equipment/{equipmentId}/alarms"');
    const added=draft.service_id==='__new__'?field('service_name','새 서비스 이름',serviceName,'maxlength="80" placeholder="예: 사내 백업"'):'';
    const purpose=field('purpose','용도',draft.purpose,'required maxlength="1000" placeholder="예: 설비에서 발생한 알람을 조회합니다."');
    const preview=workPreviewHTML('도구 미리보기',previewBody());
    if(edit)return `<div class="ew-api-body"><div class="pair-grid50"><div class="edit50">${back('API 상세')}<div class="ew-api-head"><h2 tabindex="-1">API 명세 편집</h2></div>
      <div class="ew-api-top">${mf}${uf}${sf}${nf}</div>${added}
      ${purpose}
      ${mappingHTML()}</div>${preview}</div></div><div class="ew-api-end">${message}<div class="ew-api-foot"><small data-api-dirty ${dirty()?'':'hidden'}>저장하지 않은 변경 있음</small>${actions}</div></div>`;
    return `<div class="pair-grid50"><div class="edit50">${back('등록 취소')}<div class="ew-api-head"><h2 tabindex="-1">API 명세 등록</h2></div>
      <div class="ew-api-tabs">${btn('API 주소 직접 등록','direct','active')}${btn('서비스 명세 URL','import','link')}</div>
      <div class="ew-api-request">${mf}${uf}</div>
      <div class="ew-api-pair">${nf+sf}</div>${added}
      ${purpose}
      ${btn('API 주소가 없나요?','missing','link')}${missing?developmentHelp():''}
      ${mappingHTML()}</div>${preview}</div><div class="ew-api-foot">${actions}</div>`;
  }
  const table=(headers,rows)=>rows.length?`<div class="ew-api-table"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v??'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="ew-api-empty">등록된 항목이 없습니다.</p>';
  const readOnly=operation=>['GET','HEAD','OPTIONS'].includes(operation.method);
  const trialLabel=operation=>readOnly(operation)?'조회 테스트':'요청 미리보기';
  const guideChildren=operation=>operation.id==='guide-confluence-children'&&operation.method==='GET'&&operation.url==='/{id}/child/page';
  function inputInfo(operation,input){
    const label=input.label||input.name;
    if(guideChildren(operation)){
      if(input.in==='path'&&input.name==='id'&&label==='페이지 ID')return {label:'기준 문서의 페이지 ID',hint:'Confluence의 ‘페이지 정보’에서 확인할 수 있는 번호'};
      if(input.in==='query'&&input.name==='limit'&&label==='표시할 문서 수')return {label:'가져올 문서 수',hint:'한 번에 조회할 최대 문서 수'};
    }
    const types={string:'텍스트',integer:'정수',number:'숫자',boolean:'참 또는 거짓',array:'목록',object:'여러 항목으로 구성된 값'};
    return {label,hint:input.description||types[input.type]||''};
  }
  function exampleHTML(operation){
    const empty=text=>`<p class="ew-api-empty">${esc(text)}</p>`;
    if(operation.example==null)return empty('등록된 결과 예시가 없습니다.');
    const at=(record,path)=>path?path.split('.').reduce((value,key)=>value!=null&&Object.hasOwn(Object(value),key)?value[key]:undefined,record):record;
    const extracted=at(operation.example,operation.result_path);
    if(extracted===undefined)return empty('등록된 예시에서 결과 위치를 찾을 수 없습니다.');
    const records=Array.isArray(extracted)?extracted:[extracted];
    if(!records.length)return empty('예시 결과가 0건입니다.');
    const fields=operation.fields||[];
    if(!fields.length)return empty('표시할 결과 항목이 없습니다. API 상세 정보에서 응답 예시 원문을 볼 수 있습니다.');
    const rows=records.slice(0,20).map(record=>fields.map(f=>{
      const value=f.root_value&&f.path==='$'?record:at(record,f.path);
      if(guideChildren(operation)&&f.path==='type'&&value==='page')return '페이지';
      return value===undefined?'':typeof value==='object'?JSON.stringify(value):String(value);
    }));
    return table(fields.map(f=>f.label||f.path),rows)+(records.length>20?'<p>처음 20개 결과</p>':'');
  }
  function bindingText(operation,name,source,pinnedVersion){
    const input=pinnedVersion===operation.version&&(operation.inputs||[]).find(p=>p.name===name);
    const label=input?inputInfo(operation,input).label:name;
    if(source.job){
      if(guideChildren(operation)&&label==='기준 문서의 페이지 ID'&&source.field==='id')return `기준 문서의 페이지 ID는 앞 작업 ‘${source.job}’에서 확정한 값을 사용합니다.`;
      return `${label} · 앞 작업 ‘${source.job}’에서 확정한 값${source.field?' ('+source.field+')':''}`;
    }
    if(guideChildren(operation)&&label==='가져올 문서 수'&&Number.isInteger(source.value))return `이 작업에서 가져올 문서 수는 ${source.value}개로 설정되어 있습니다.`;
    if(source.input)return `${label} · 작업에서 입력 (${source.input})`;
    if(source.context)return `${label} · 업무의 ${source.context==='factory_id'?'공장':'시스템'}`;
    return `${label} · 고정값${Object.hasOwn(source,'value')?' '+String(source.value):''}`;
  }
  function usageHTML(operation,uses){
    const jobs=new Map();
    for(const use of uses||[]){
      const key=JSON.stringify([use.workflow_id||use.workflow_name,use.job_id||use.job_name]);
      if(!jobs.has(key))jobs.set(key,new Map());
      const notes=Object.entries(use.input_sources||{}).map(([name,source])=>bindingText(operation,name,source,use.version));
      const workflow=use.workflow_name||use.workflow_id, job=use.job_name||use.job_id;
      const variants=jobs.get(key), variant=JSON.stringify([workflow,job,notes,use.version]);
      if(!variants.has(variant))variants.set(variant,{workflow,job,notes,version:use.version,kinds:new Set()});
      variants.get(variant).kinds.add(({draft:'편집본',published:'게시본',schedule:'예약본'})[use.kind]||'');
    }
    const cards=[];
    for(const variants of jobs.values()){
      for(const {workflow,job,notes,version,kinds} of variants.values()){
        const versionInfo=variants.size>1?' · '+[...kinds].filter(Boolean).join(' · ')+(version?' · API v'+version:''):'';
        cards.push(`<h3>${esc(workflow)}</h3><p>작업 · ${esc(job)}${esc(versionInfo)}</p>${notes.length?`<ul>${notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>`:''}`);
      }
    }
    const message=uses?'연결된 작업이 없습니다.':error?'사용처를 확인하지 못했습니다.':'사용처를 확인하고 있습니다.';
    return `<details class="fold ew-api-advanced" data-detail-uses><summary>연결된 작업${uses?` <span class="count">${jobs.size}개</span>`:''}</summary><div class="inside">${cards.join('')||`<p>${message}</p>`}</div></details>`;
  }
  function detailHTML(){
    const toList=split()?'':back('API 명세 목록','list');
    const x=api();if(!x)return toList+'<p role="status">API를 찾을 수 없거나 접근 권한이 변경되었습니다.</p>';
    const inputs=x.inputs||[],source=x.source_url||x.source?.url;
    const purpose=guideChildren(x)&&x.purpose==='기준 문서 바로 아래에서 읽을 수 있는 페이지를 한 번에 지정한 수만큼 조회합니다.'?'기준 문서 바로 아래에 있는 문서 중 열람 권한이 있는 항목을 보여줍니다.':x.purpose;
    const params=inputs.map(p=>{
      const info=inputInfo(x,p);
      return `<div class="param"><dt>${esc(info.label)} <span class="flag">${p.required?'필수':'선택'}</span></dt><dd>${esc(info.hint)}</dd></div>`;
    }).join('');
    return `${toList}<div id="ew-api-detail"><div class="ew-api-head"><div class="ew-api-title"><div class="service-name">${esc(serviceLabel(x.service_id))}</div><h2>${esc(x.name)}</h2><p>${esc(purpose)}</p></div><div>${admin()?btn('명세 편집','edit')+btn(trialLabel(x),'test','strong'):''}</div></div>
      <div class="ew-api-columns sections"><section class="part"><h3>필요한 값</h3>${params?`<dl class="params">${params}</dl>`:'<p class="ew-api-empty">필요한 입력값이 없습니다.</p>'}</section>
      <section class="part"><h3>${readOnly(x)?'조회 결과 예시':'처리 결과 예시'}</h3>${exampleHTML(x)}</section>
      ${usageHTML(x,detailUses||x.uses)}
      <details class="fold ew-api-advanced" data-detail-api><summary>API 상세 정보</summary><div class="inside"><div class="ew-api-route" data-method="${esc(x.method)}"${x.url.startsWith('/')?` title="서비스 기본 주소 + ${esc(x.url)}"`:''}><b class="ew-api-method">${esc(x.method)}</b><span>${esc(serviceLabel(x.service_id))}</span><strong>${esc(x.url)}</strong></div>
      ${source?`<p class="ew-api-source">서비스 명세　${esc(source)} ${admin()?btn('변경 확인','refresh-import','link'):''}</p>`:''}
      <h3>요청 파라미터</h3>${table(['이름','위치','필수','업무에서 쓰는 값'],inputs.map(p=>[p.wire_name||p.name,p.in,p.required?'필수':'—',p.label||p.name]))}
      <h3>응답 필드</h3><small>결과 위치　${esc(x.result_path||'전체 응답')}</small>${table(['응답 필드','자료형','표시 이름'],(x.fields||[]).map(p=>[p.path,p.type,p.label]))}
      ${x.example==null?'':`<details class="raw"><summary>응답 예시 원문</summary><pre>${esc(json(x.example))}</pre></details>`}</div></details></div></div>`;
  }
  const sampleSpecification=()=>JSON.stringify({openapi:'3.0.3',info:{title:'EMS 설비 이력',version:'1.0.0'},servers:[{url:'https://ems.example/api'}],paths:{
    '/equipment/{equipmentId}/alarms':{
      parameters:[{name:'equipmentId',in:'path',required:true,schema:{type:'string'}}],
      get:{operationId:'listEquipmentAlarms',summary:'설비 알람 조회',description:'설비 번호로 최근 알람 목록을 조회합니다.',responses:{
        '200':{description:'알람 목록',content:{'application/json':{schema:{type:'array',items:{type:'object',properties:{code:{type:'string',title:'알람 코드'},state:{type:'string',title:'알람 상태'}}}},example:[{code:'F101',state:'점검 필요'}]}}}}},
      post:{operationId:'acknowledgeEquipmentAlarm',summary:'알람 확인 등록',description:'설비 알람을 확인한 결과를 기록합니다.',
        requestBody:{required:true,content:{'application/json':{schema:{type:'object',properties:{code:{type:'string',title:'알람 코드'}},required:['code']}}}},
        responses:{'202':{description:'확인 접수',content:{'application/json':{schema:{type:'object',properties:{receipt:{type:'string',title:'접수 번호'}}}}}}}}
    }}},null,2);
  const importable=op=>!op.error&&(fromJob?['new','same','changed'].includes(op.mode)&&op.state!=='withdrawn'&&op.state!=='deprecated':!['blocked','same'].includes(op.mode));
  function importHTML(){
    const m=importing,ops=m.preview?.operations||[];
    const options=ops.map((op,index)=>`<label class="ew-api-choice" data-method="${esc(op.method)}"><input type="checkbox" name="api-operation-${index}" data-op-index="${index}" ${m.selected.includes(index)?'checked':''} ${importable(op)?'':'disabled'}><b class="ew-api-method">${esc(op.method)}</b><span>${esc(addr(op.url))}</span><strong>${esc(op.name)}</strong><small>${esc(op.error||({same:'이미 등록됨',removed:'명세에서 제거됨',changed:'변경 있음'}[op.mode])||'')}</small></label>`).join('');
    if(m.preview){
      const label=m.refresh?'변경 확인':fromJob?'선택한 기능 등록하고 연결':'선택한 기능 등록';
      const selected=ops[m.selected.at(-1)]||ops.find(importable);
      const preview=selected?workPreviewHTML('도구 미리보기',workPreviewCard({operation:selected})):'';
      return `<div class="pair-grid50"><div class="edit50">${back('등록 취소',m.refresh?'cancel-import':'cancel')}<div class="ew-api-head"><h2>등록할 기능 선택</h2></div>
        <strong>${esc(m.preview.service_name||'서비스 명세')}${m.preview.service_version?' · v'+esc(m.preview.service_version):''}</strong>
        <p>서비스에서 사용할 기능을 선택하세요.</p>${options||'<p>가져올 기능이 없습니다.</p>'}
        <details class="ew-api-destination"><summary>소속 서비스 변경</summary>${select('import_service','서비스',serviceChoices(),m.service_id)}${m.service_id==='__new__'?field('import_service_name','새 서비스 이름',m.service_name):''}</details>
        </div>${preview}</div><div class="ew-api-import-end">${btn('다른 명세 선택','import-another','link')}<div>${btn('취소',m.refresh?'cancel-import':'cancel')}${btn(label,'import-confirm','primary',m.selected.length?'':'disabled')}</div></div>`;
    }
    return `${back(m.refresh?'API 상세':'등록 취소',m.refresh?'cancel-import':'cancel')}<div class="ew-api-head"><h2>${m.refresh?'명세 변경 확인':'API 명세 등록'}</h2></div>
      ${m.refresh?'':`<div class="ew-api-tabs">${btn('API 주소 직접 등록','direct','link')}${btn('서비스 명세 URL','import','active')}</div>`}
      ${field('import_url','OpenAPI 명세 URL',m.source_url,'type="url" spellcheck="false" placeholder="https://ems.example/openapi.json"')}
      <details class="ew-api-advanced" ${m.attach?'open':''} data-import-more><summary>파일 업로드 · 붙여넣기</summary>
      <label><span>명세 파일</span><input type="file" name="api-file" accept=".json,.yaml,.yml"></label>
      <label><span>OpenAPI JSON 또는 YAML</span><textarea name="api-import_text" rows="6">${esc(m.source_text)}</textarea></label>${btn('명세 읽기','import-text')}</details>
      <div class="ew-api-import-end">${sampleImport()?btn('예시 명세 불러오기','import-example','link'):''}<div>${btn('취소',m.refresh?'cancel-import':'cancel')}${btn('기능 불러오기','import-url','primary')}</div></div>`;
  }
  function impacted(ops){
    const affected=new Map();
    for(const op of ops){
      const changedPaths=new Set((op.changes||[]).filter(c=>c.kind==='field'&&c.before&&(!c.after||c.before.type!==c.after.type)).map(c=>c.path));
      for(const use of op.uses||[]){
        const key=use.workflow_id+':'+use.kind+':'+(use.version||'')+':'+use.job_id+':'+(op.id||op.key);
        if(!affected.has(key))affected.set(key,{op,use,fields:use.version===op.version?(use.fields||[]).filter(p=>changedPaths.has(p)):[]});
      }
    }
    return [...affected.values()];
  }
  const repairKey=(op,use)=>JSON.stringify([op.id,use.workflow_id]);
  function substitutes(op,path){
    const type=op.changes.find(c=>c.kind==='field'&&c.path===path)?.before?.type;
    return [...(op.fields||[]).filter(f=>!type||f.type===type||type==='number'&&f.type==='integer').map(f=>[f.path,f.label||f.path]),['@manual','결과 표시에서 제외하고 다음 작업에서 직접 입력']];
  }
  function impactHTML(){
    const {operations,values}=impact;
    const kindLabels={input:'입력',field:'결과 필드',state:'사용 상태',operation:'명세'};
    const changeLabels={added:'추가',removed:'삭제',changed:'변경'};
    const uses=impacted(operations);
    return `${back('편집으로 돌아가기','impact-back')}<div class="ew-api-head"><h2 id="ew-api-modal-title" tabindex="-1">명세 변경 영향</h2></div>
      ${operations.map(op=>`<h3>${esc(op.name)}</h3>${table(['변경','항목','차이'],(op.changes||[]).map(c=>[kindLabels[c.kind]||c.kind,c.path,changeLabels[c.change]||c.change]))}`).join('')}
      <h3>영향받는 작업</h3>${uses.map(({use,op,fields},i)=>`<section class="ew-api-card"><strong>${esc([use.workflow_name||use.workflow_id,use.job_name||use.job_id].join(' › '))}</strong>
        <p>${esc(({draft:'초안',published:'게시 버전',schedule:'예약 버전'}[use.kind])||use.kind)}${use.version?' v'+esc(use.version):''}</p>
        ${(use.dependent_inputs||[]).filter(ref=>fields.includes(ref.field)).map(ref=>`<p>${esc(ref.field)} → ${esc(ref.job_name||ref.job_id)} · ${esc(ref.input)}</p>`).join('')}
        ${fields.map(p=>use.kind==='draft'&&use.editable?select('repair-'+i+'-'+fields.indexOf(p),p+'의 새 결과 필드',[['','결과 필드 선택'],...substitutes(op,p)],values[repairKey(op,use)]?.[p]||'',`data-repair-workflow="${esc(repairKey(op,use))}" data-repair-path="${esc(p)}"`):`<p>${esc(p)}</p>`).join('')}</section>`).join('')||'<p>영향받는 작업이 없습니다.</p>'}
      <div class="ew-api-foot">${btn('돌아가기','impact-back')}${btn('변경 적용','impact-apply','primary')}</div>`;
  }
  function trialHTML(){
    const x=api();if(!x)return detailHTML();
    return `${back('API 상세','detail')}<div class="ew-api-head"><h2>시험 실행</h2></div><p>${esc(x.method)}　${esc(x.url)}</p>
      ${(x.inputs||[]).map((p,i)=>field('trial-'+i,inputInfo(x,p).label,trial.values[p.name],`data-trial="${esc(p.name)}" placeholder="${esc(p.type||'string')}"`)).join('')}
      ${btn(trialLabel(x),'test-run','primary')}
      ${trial.result?`<h3>${trial.result.preview?'요청 미리보기':'시험 결과'}</h3><pre>${esc(json(trial.result))}</pre>`:''}`;
  }
  async function loadUses(selected){
    detailUses=null;detailVersion=api()?.version||0;
    const token=generation;
    try{
      const result=await command({action:'api_detail',api_id:selected});
      if(token!==generation||id!==selected||!result)return;
      if(result.ok===false)throw Error(result.error?.message||'사용처를 불러오지 못했습니다.');
      detailUses=result.uses||[];paint();
    }catch(err){if(token===generation){detailUses=null;error=err.message;paint();}}
  }
  function html(){
    const views={list:listHTML,edit:editorHTML,create:editorHTML,detail:detailHTML,import:importHTML,impact:impactHTML,test:trialHTML};
    const message=error?`<p class="ew-api-error" role="alert">${esc(error)}</p>`:status?`<p class="ew-api-status" role="status">${esc(status)}</p>`:'';
    const confirmLeave=`<div class="ew-api-card" role="alert"><h3>저장하지 않은 변경사항</h3><p>이 화면을 떠나면 편집 중인 내용이 사라집니다.</p>${btn('변경 버리고 이동','discard')}${btn('계속 편집','stay','primary')}</div>`;
    const modal=screen==='impact';
    const pinned=screen==='edit'&&!leave;
    const body=modal?`<dialog data-api-modal aria-labelledby="ew-api-modal-title">${views[screen]()} ${message}</dialog>`:pinned?editorHTML(message):(leave?confirmLeave:views[screen]())+message;
    const surface=serviceEdit&&!split()&&screen!=='list'?listHTML()+message:split()?`<div class="ew-api-pane">${listHTML(true)}</div><div class="ew-api-main">${body}</div>`:body;
    return `<section data-api-catalog data-api-screen="${screen}" data-api-split="${split()}" aria-label="${esc(screen==='test'&&api()?trialLabel(api()):screenNames[screen])}" ${busy?'aria-busy="true"':''}><fieldset class="ew-api-controls" ${busy?'disabled':''}>${surface}</fieldset></section>`;
  }
  function recordForSave(){
    const source=clone(draft);
    for(const k of ['name','purpose','url'])if(!source[k]?.trim())throw Error(({name:'API 이름',purpose:'용도',url:'API 주소'}[k])+'를 입력하세요.');
    let parsed;
    try{
      parsed=source.id&&draft.source_path&&/^\/(?!\/)/.test(source.url)?new URL(source.url,'http://relative.invalid'):new URL(source.url);
    }catch{throw Error('HTTP(S) API 주소를 확인하세요.');}
    if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||parsed.hash)throw Error('계정 정보와 # 표시가 없는 HTTP(S) API 주소를 입력하세요.');
    if(source.service_id==='__new__'&&!serviceName.trim())throw Error('새 서비스 이름을 입력하세요.');
    if(source.service_id==='__new__')source.service_id='';
    inferParameters(source,parsed);
    if(example.trim()){try{source.example=JSON.parse(example);}catch{throw Error('예시 응답 JSON을 확인하세요.');}}else source.example=null;
    const allowed=['id','revision','version','name','purpose','service_id','method','url','inputs','result_path','fields','example','state','group_ids','source_url','operation_id'];
    return Object.fromEntries(allowed.filter(k=>Object.hasOwn(source,k)).map(k=>[k,source[k]]));
  }
  async function request(action,body,{write=false}={}){
    const token=generation;
    if(busy)return null;
    const payload={action,...body};
    if(write){
      const key=JSON.stringify(payload);
      if(receiptKey!==key){receiptKey=key;receiptId=newId();}
      payload.request_id=receiptId;
    }
    busy=true;error='';status='';paint();
    try{
      const result=await command(payload);
      if(generation!==token||!result)return null;
      if(result.ok===false)throw Error(result.error?.message||'요청을 완료하지 못했습니다.');
      if(write){receiptKey='';receiptId='';await changed?.();}
      if(generation!==token)return null;
      return result;
    }finally{if(token===generation){busy=false;paint();}}
  }
  function saveBody(record){
    return {api:record,expected_revision:record.revision||0,...(draft.service_id==='__new__'?{service_name:serviceName.trim()}:{})};
  }
  async function save(repairs=[]){
    const record=recordForSave(),payload=saveBody(record);
    if(record.id&&!impact){
      const preview=await request('api_change_preview',payload);if(!preview)return;
      const op=preview.operation;
      if(op?.uses?.length&&op.changes?.length){impact={operations:[op],values:{},from:'edit'};go('impact');return;}
    }
    const result=await request('api_save',{...payload,repairs},{write:true});
    if(!result?.api)return;
    const job=fromJob;fromJob=false;id=result.api.id;draft=null;impact=null;original='';status='API 명세를 저장했습니다.';go('list');
    if(job)await returnToJob(id);
  }
  async function serviceSave(deleting=false){
    const s=serviceEdit;if(!s)return;
    if(deleting&&!s.confirm){s.confirm=true;paint();return;}
    if(!deleting&&!s.name.trim())throw Error('서비스 이름을 입력하세요.');
    const payload=deleting?{service_id:s.id}:{service:{...(s.id?{id:s.id}:{}),name:s.name.trim()}};
    const result=await request(deleting?'api_service_delete':'api_service_save',{...payload,expected_revision:s.revision||0},{write:true});
    if(!result)return;
    const saved=result.service;
    status=deleting?'서비스를 삭제했습니다.':s.id?'서비스 이름을 저장했습니다.':'서비스를 추가했습니다.';
    closeServiceEdit(deleting?'':saved.id);
  }
  function closeServiceEdit(sid){
    serviceEdit=null;
    paint();
    focus?.(sid?`[data-api-action="service-edit"][data-id="${CSS.escape(sid)}"]`:'[data-api-action="service-new"]',true);
  }
  async function previewImport(url,detectService=true){
    const m=importing;
    const input=url?{source_url:m.source_url.trim()}:{source_text:m.source_text};
    if(!Object.values(input)[0])throw Error(url?'명세 URL을 입력하세요.':'파일을 선택하거나 명세를 붙여넣으세요.');
    const result=await request('api_import_preview',{...input,service_id:m.service_id==='__new__'?'':m.service_id,
      ...(m.service_id==='__new__'?{service_name:m.service_name}:{})});
    if(!result)return;
    m.source=input;m.preview=result;m.selected=[];
    if(detectService&&!m.service_id&&result.service_name){
      const found=services().find(s=>s.name===result.service_name);m.service_id=found?.id||'__new__';m.service_name=result.service_name;
      if(found){await previewImport(url,false);return;}
    }
    const enabled=result.operations.map((op,i)=>importable(op)?i:-1).filter(i=>i>=0);
    if(enabled.length===1)m.selected=enabled;
    paint();
  }
  async function applyImport(repairs=[]){
    const m=importing;
    if(!m?.preview||!m.selected.length)throw Error('등록할 기능을 선택하세요.');
    if(fromJob&&m.selected.length!==1)throw Error('작업에서 사용할 기능 하나를 선택하세요.');
    const ops=m.selected.map(i=>m.preview.operations[i]);
    if(!impact&&ops.some(op=>op.uses?.length&&op.changes?.length)){impact={operations:ops,values:{},from:'import'};go('impact');return;}
    const result=await request('api_import_apply',{...m.source,document_hash:m.preview.document_hash,service_id:m.service_id==='__new__'?'':m.service_id,...(m.service_id==='__new__'?{service_name:m.service_name}:{}),selections:ops.map(op=>({key:op.key,expected_revision:op.expected_revision||0})),repairs},{write:true});
    if(!result)return;
    const job=fromJob;fromJob=false;draft=null;impact=null;importing=null;status='선택한 명세를 적용했습니다.';go('list');
    if(job)await returnToJob(result.apis?.[0]?.id||null);
  }
  function repairs(){
    const result=new Map();
    for(const {op,use,fields} of impacted(impact.operations)){
      const key=repairKey(op,use);
      if(use.kind!=='draft'||!use.editable)continue;
      for(const path of fields){
        const dest=impact.values[key]?.[path];
        if(!dest)throw Error('변경된 결과 필드의 연결을 선택하세요.');
        if(!result.has(key))result.set(key,{api_id:op.id,workflow_id:use.workflow_id,expected_revision:use.revision,fields:{}});
        result.get(key).fields[path]=dest;
      }
    }
    return [...result.values()];
  }
  async function testRun(){
    const x=api(),args={};
    for(const p of x.inputs||[]){
      const raw=trial.values[p.name];
      if(raw===undefined||raw===''){if(p.required)throw Error((p.label||p.name)+' 값을 입력하세요.');continue;}
      try{args[p.name]=!p.type||p.type==='string'?raw:JSON.parse(raw);}catch{throw Error((p.label||p.name)+' 자료형을 확인하세요.');}
    }
    const result=await request('api_test',{api_id:x.id,version:x.version,arguments:args,request_id:newId()});
    if(result){trial.result=result.result||result;paint();}
  }
  function importStart(refresh=false){
    if(!importing||refresh){
      const x=refresh?api():null;
      importing={service_id:x?.service_id||draft?.service_id||'',service_name:serviceName,refresh,source_url:x?.source_url||x?.source?.url||'',source_text:'',selected:[],preview:null,attach:false};
    }
    go('import','[name=api-import_url]');
  }
  async function act(action,target){
    if(busy)return;
    const data=target.dataset;
    if(!['open','list','detail','test','test-run'].includes(action)&&!admin())throw Error('도구를 편집할 권한이 없습니다.');
    error='';status='';
    // The list beside an open editor can start another screen; unsaved changes are confirmed first, as with Cancel.
    if(draft&&screen==='edit'&&['open','create'].includes(action)){
      if(dirty()){leave=true;leaveNext={action,id:data.id||''};paint();focus?.('[data-api-action=stay]');return;}
      draft=null;original='';serviceName='';importing=null;impact=null;
    }
    switch(action){
      case 'create':start();break;
      // In the list beside the API the opened row keeps keyboard focus; without that list nothing matches.
      case 'open':id=data.id;detailUses=null;go('detail','.ew-api-pane .ew-api-row[aria-current=true]');await loadUses(id);break;
      case 'list':go('list');break;
      case 'detail':trial=null;go('detail');if(!detailUses)await loadUses(id);break;
      case 'edit':if(api())start(api());break;
      case 'cancel':await exitEditor();break;
      case 'discard':{
        const next=leaveNext;leaveNext=null;
        if(!next){await exitEditor(true);break;}
        draft=null;original='';serviceName='';importing=null;impact=null;leave=false;
        await act(next.action,{dataset:{id:next.id}});break;
      }
      case 'stay':leave=false;leaveNext=null;paint();break;
      case 'save':await save();break;
      case 'missing':missing=!missing;paint();break;
      case 'add-input':draft.inputs.push({name:'',in:'query',type:'string',required:true,label:''});advanced=true;paint();break;
      case 'add-field':draft.fields.push({path:'',type:'string',label:''});advanced=true;paint();break;
      case 'remove-row':if(['inputs','fields'].includes(data.list))draft[data.list].splice(Number(data.index),1);advanced=true;paint();break;
      case 'service-new':
      case 'service-edit':{
        const service=action==='service-new'?{name:''}:services().find(x=>x.id===data.id);
        if(!service||serviceEdit)break;
        serviceEdit=clone(service);
        paint();focus?.('[name=api-service_edit]',true);break;
      }
      case 'service-cancel':if(serviceEdit)closeServiceEdit(serviceEdit.id);break;
      case 'service-save':await serviceSave();break;
      case 'service-delete':await serviceSave(true);break;
      case 'direct':if(!draft)start();else go('create');break;
      case 'import':importStart();break;
      case 'refresh-import':importStart(true);break;
      case 'cancel-import':if(importing.refresh){importing=null;go('detail');}else if(draft)go('create');else go('list');break;
      case 'import-example':if(!sampleImport())break;importing.source_url='';importing.source_text=sampleSpecification();importing.attach=false;await previewImport(false);break;
      case 'import-another':importing.preview=null;importing.selected=[];paint();focus?.('[name=api-import_url]');break;
      case 'import-url':await previewImport(true);break;
      case 'import-text':await previewImport(false);break;
      case 'import-confirm':await applyImport();break;
      case 'impact-back':{const origin=impact.from;impact=null;go(origin);break;}
      case 'impact-apply':{const fixed=repairs();if(impact.from==='import')await applyImport(fixed);else await save(fixed);break;}
      case 'test':if(!admin())break;trial={values:{},result:null};go('test');break;
      case 'test-run':await testRun();break;
    }
  }
  async function fileRead(target){
    const file=target.files?.[0],token=generation,m=importing;if(!file||!m)return;
    if(file.size>2000000)throw Error('2 MB 이내의 명세 파일을 사용하세요.');
    const contents=await file.text();if(token!==generation||m!==importing)return;
    m.source_text=contents;m.preview=null;m.selected=[];m.attach=true;paint();
  }
  function syncSave(target){
    const saveButton=target.closest?.('[data-api-catalog]')?.querySelector?.('[data-api-action=save]');
    if(saveButton&&screen==='edit'){
      saveButton.disabled=!dirty();
      const marker=saveButton.closest('.ew-api-foot')?.querySelector?.('[data-api-dirty]');
      if(marker)marker.hidden=!dirty();
    }
  }
  function input(target){
    const data=target.dataset||{},v=target.value,name=target.name?.replace(/^api-/,'');
    if(data.trial!==undefined&&trial){trial.values[data.trial]=v;return;}
    if(!admin())return;
    if(data.map){
      const row=draft?.[data.map]?.[Number(data.index)];
      if(row){
        if(data.key==='name'&&row.wire_name===row.name)row.wire_name=v;
        row[data.key]=data.key==='required'?v==='true':v;
        if(data.key==='in'&&v==='path'){row.required=true;paint();}
        syncSave(target);refreshPreview(target);announce();
      }
      return;
    }
    if(data.repairWorkflow&&impact){(impact.values[data.repairWorkflow]||={})[data.repairPath]=v;paint();return;}
    if(data.opIndex!==undefined&&importing){const i=Number(data.opIndex);importing.selected=importing.selected.filter(x=>x!==i);if(target.checked)importing.selected.push(i);paint();return;}
    if(name==='service_edit'&&serviceEdit){
      serviceEdit.name=v;
      if(serviceEdit.error){
        delete serviceEdit.error;
        target.removeAttribute('aria-invalid');target.removeAttribute('aria-describedby');
        target.closest('.service-form')?.querySelector('.err')?.remove();
      }
      return;
    }
    if(name==='import_url'||name==='import_text'){
      importing[name==='import_url'?'source_url':'source_text']=v;
      if(importing.preview){importing.preview=null;importing.selected=[];paint();}return;
    }
    if(name==='import_service'){
      if(importing.service_id===v)return;
      const viaUrl=Boolean(importing.source?.source_url);importing.service_id=v;importing.selected=[];
      if(importing.preview)previewImport(viaUrl,false).catch(err=>{error=err.message;paint();});
      else paint();return;
    }
    if(name==='import_service_name'){importing.service_name=v;return;}
    if(draft){
      if(name==='service_name')serviceName=v;
      else if(name==='example')example=v;
      else if(['url','name','method','purpose','service_id','result_path'].includes(name))draft[name]=v;
      if(name==='service_id')paint();
      syncSave(target);refreshPreview(target);
      if(['name','url','method','purpose','service_id','service_name'].includes(name))announce();
    }
  }
  function handle(event){
    const target=event.target;
    if(!target.closest?.('[data-api-catalog]'))return null;
    const buttons=target.closest?.('[data-api-action]');
    const report=(err,token)=>{
      if(generation!==token)return;
      const message=err.message||'요청을 완료하지 못했습니다.';
      if(serviceEdit&&target.closest?.('.service-form')){
        serviceEdit.error=message;
        paint();focus?.('[name=api-service_edit]',true);
      }else{error=message;paint();}
    };
    const token=generation;
    if(event.type==='keydown'&&!busy&&!event.isComposing&&event.keyCode!==229){
      if(serviceEdit&&target.closest?.('.service-form')&&(event.key==='Escape'||(event.key==='Enter'&&target.name==='api-service_edit'))){
        act(event.key==='Escape'?'service-cancel':'service-save',target).catch(err=>report(err,token));
        return {handled:true,preventDefault:true};
      }
      if(event.key==='Escape'&&screen==='impact'){
        act('impact-back',target).catch(err=>report(err,token));return {handled:true,preventDefault:true};
      }
    }
    if(event.type==='click'&&target.matches?.('dialog[data-api-modal]')){
      if(busy)return {handled:true,preventDefault:true};
      const box=target.getBoundingClientRect();
      if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom){
        act('impact-back',target).catch(err=>report(err,token));return {handled:true,preventDefault:true};
      }
    }
    if(event.type==='click'&&buttons){act(buttons.dataset.apiAction,buttons).catch(err=>report(err,token));return {handled:true,preventDefault:true};}
    if(event.type==='toggle'){
      if(target.hasAttribute?.('data-api-advanced'))advanced=target.open;
      if(target.hasAttribute?.('data-import-more')&&importing)importing.attach=target.open;
      if(target.hasAttribute?.('data-group')){if(target.open)collapsedGroups.delete(target.dataset.group);else collapsedGroups.add(target.dataset.group);}
    }else if(event.type==='input'||event.type==='change'){
      if(target.name==='api-file'){if(event.type==='change')fileRead(target).catch(err=>report(err,token));}
      else if(!busy)input(target);
    }
    return {handled:true,preventDefault:false};
  }
  function reconcile(before,after){
    if(detailVersion&&after?.apis?.find(x=>x.id===id)?.version!==detailVersion){
      detailVersion=0;detailUses=null;
      const selected=id;queueMicrotask(()=>{if(id===selected&&screen==='detail'&&api())loadUses(selected);});
    }
    // Loading a different workspace temporarily omits operations before its authenticated read.
    // The designer resets the whole controller on identity changes and read authorization failures.
    if(!after)return;
    if(!after.can_manage&&(before?.can_manage||draft||importing||impact||serviceEdit)){reset();return;}
    if(id&&!after.apis?.some(x=>x.id===id)&&!['create','list'].includes(screen)){reset();}
  }
  function suggest(values,expected){
    if(!admin()||busy||!draft||!['create','edit'].includes(screen)||!expected||JSON.stringify(context())!==JSON.stringify(expected))return false;
    let applied=false;
    for(const [field,limit] of [['name',160],['purpose',1000]]){
      if(typeof values?.[field]==='string'&&values[field].trim()&&values[field].length<=limit){draft[field]=values[field].trim();applied=true;}
    }
    if(applied){paint();announce();}
    return applied;
  }
  function afterPaint(host){
    const dialog=host?.querySelector?.('dialog[data-api-modal]');
    if(dialog&&!dialog.open&&typeof dialog.showModal==='function')dialog.showModal();
  }
  // A deep link must not replace a registration, unsaved edit or test input.
  const canOpenGraphTool=()=>!busy&&!serviceEdit&&!leave&&['list','detail'].includes(screen);
  async function openGraphTool(kind,key,version){
    if(!canOpenGraphTool()||!admin())return;
    if(kind==='register'){start();return;}
    const entry=all().find(item=>item.id===key);
    if(!entry||entry.version!==version){
      error='API 명세가 달라졌습니다. 사용할 버전을 다시 선택해 주세요.';paint();return;
    }
    if(kind==='test'){
      if(!entry.can_use||entry.state!=='active'){error='현재 시험할 수 없는 API입니다.';paint();return;}
      id=key;detailUses=null;await act('test',{dataset:{}});
    }else await act('open',{dataset:{id:key}});
  }
  return {html,handle,start,reset,reconcile,afterPaint,context,suggest,canOpenGraphTool,openGraphTool,pending:()=>busy,signature:()=>[screen,id],showList:()=>go('list')};
}
