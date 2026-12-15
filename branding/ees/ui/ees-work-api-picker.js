/* A selection is applied to the workflow draft only when the author confirms. */
function createWorkApiPicker(){
  const esc = value => workUI.esc(String(value ?? ''));
  const fieldTypes = {string:'text', integer:'number', number:'number', boolean:'boolean', array:'list', object:'json_object'};
  const clone = value => JSON.parse(JSON.stringify(value));
  const writable = op => !['GET', 'HEAD', 'OPTIONS'].includes(op.method);
  function address(raw) {
    try { const url = new URL(raw); return url.pathname.replace(/%7B/gi,'{').replace(/%7D/gi,'}') + url.search; }
    catch { return raw || ''; }
  }
  function serviceName(catalog, operation) {
    return catalog.services?.find(service => service.id === operation.service_id)?.name || '';
  }
  const caption=(job,numbers)=>[numbers?.get(job.id),job.name].filter(Boolean).join(' ');
  const fits=(output,input)=>input==='array'||input===output||input==='number'&&output==='integer';
  function linkedOperation(catalog,job){
    const b=job.api_binding;
    return b&&catalog.apis.find(op=>op.id===b.operation_id&&op.version===b.version&&op.can_use!==false);
  }
  function sourceChoices(jobs,node,catalog,target,numbers){
    // A prerequisite can be displayed below its consumer. Conversely an
    // earlier row that depends on this job would create a cycle.
    const children=new Map(),required=new Set();
    for(const job of jobs){
      for(const id of job.prerequisites||job.deps||[]){
        if(job.id===node.id)required.add(id);
        if(!children.has(id))children.set(id,[]);
        children.get(id).push(job.id);
      }
    }
    const blocked=new Set([node.id]);
    for(const id of blocked)for(const dependent of children.get(id)||[])blocked.add(dependent);
    const candidates=[];
    let later=false;
    for(const previous of jobs){
      if(previous.id===node.id)later=true;
      if(blocked.has(previous.id)||(later&&!required.has(previous.id)))continue;
      const op=linkedOperation(catalog,previous);
      for(const field of op?.fields||[]){
        if(!Array.isArray(previous.api_binding.outputs)||!previous.api_binding.outputs.includes(field.path)||!fits(field.type,target.type))continue;
        candidates.push({value:JSON.stringify([previous.id,field.path]), label:caption(previous,numbers)+' · '+(field.label||field.path)});
      }
    }
    return candidates;
  }
  // Include all references, even when a new tool no longer has the old output.
  function receivers(node,jobs,catalog,numbers){
    const original=linkedOperation(catalog,node);
    const uses=[];
    for(const job of jobs){
      for(const [key,src] of Object.entries(job.api_binding?.inputs||{})){
        if(src?.result?.job_id!==node.id)continue;
        const path=src.result.field;
        const input=linkedOperation(catalog,job)?.inputs?.find(f=>f.name===key);
        const label=original?.fields?.find(f=>f.path===path)?.label||path;
        const targetLabel=input?.label||key;
        uses.push({path,label,type:input?.type,jobId:job.id,key,targetLabel,to:caption(job,numbers)+(input?' · '+targetLabel:'')});
      }
    }
    return uses;
  }
  function selectable(operation) { return operation.can_use !== false && operation.state === 'active'; }
  // One reading of a tool job's connection, shared by the job's row in the stage list, the count on its stage and the
  // card on the job page, so the three never disagree. `jobs` is every job in the order the procedure shows them.
  //   state    'review' when the tool is not among those this account may see, 'gone' when a job an input took its
  //            value from is no longer in the procedure, otherwise 'ok'
  //   sources  the jobs it takes results from, in input order; `later` when that job stands after this one in the list
  function describe(node, catalog, jobs) {
    const b = node.api_binding;
    if (!b || !catalog) return null;
    const op = linkedOperation(catalog,node);
    if (!op) return {state:'review', sources:[], inputs:[], outputs:[]};
    const at = jobs.findIndex(job => job.id === node.id), sources = [];
    // a binding that is not whole (an applied proposal can carry one) is read as far as it goes; the server names what is wrong on save
    const inputs = Object.entries(b.inputs && typeof b.inputs === 'object' ? b.inputs : {}).map(([name, value]) => {
      const ref = value && typeof value === 'object' ? value : {};
      const label = op.inputs.find(field => field.name === name)?.label || name;
      if (ref.result) {
        const index = jobs.findIndex(job => job.id === ref.result?.job_id), upstream = jobs[index];
        if (!upstream) return {label, gone:true, text:'결과를 받던 작업이 없어짐'};
        const later = at >= 0 && index > at;
        if (!sources.some(source => source.id === upstream.id)) sources.push({id:upstream.id, name:upstream.name, later});
        const source=linkedOperation(catalog,upstream);
        const field=source?(source.fields.find(f=>f.path===ref.result.field)?.label||ref.result.field):'결과 확인 필요';
        return {label, text:(later ? '뒤' : '앞')+' 작업 ‘'+upstream.name+'’의 '+field};
      }
      if ('constant' in ref) return {label, text:typeof ref.constant === 'string' ? ref.constant : JSON.stringify(ref.constant)};
      if ('context' in ref) return {label, text:'현재 업무의 '+(ref.context === 'system_id' ? '시스템' : '공장')};
      return {label, text:'실행 시 입력'};
    });
    return {state:inputs.some(input => input.gone) ? 'gone' : 'ok', sources, inputs,
      outputs:(Array.isArray(b.outputs) ? b.outputs : []).map(path => op.fields.find(f => f.path === path)?.label || path),
      name:op.name, purpose:op.purpose || '', service:serviceName(catalog, op), address:op.method+' '+address(op.url),
      example:op.can_use !== false && op.example != null};
  }
  function defaultDraft(op, node) {
    const b = node.api_binding;
    const same = b?.operation_id === op.id && b.version === op.version;
    const inputs = same ? clone(b.inputs||{}) : Object.fromEntries(op.inputs.filter(f=>f.required || f.default!==undefined).map(f=>[f.name, f.default!==undefined ? {constant:f.default} : fieldTypes[f.type] ? {input:f.name} : {constant:{}}]));
    return {inputs, outputs:same&&Array.isArray(b.outputs) ? [...b.outputs] : op.fields.map(f=>f.path), raw:{}};
  }
  function constant(value, type) {
    if (type==='string') return value;
    if (value.trim()==='') throw Error('값을 입력해 주세요.');
    let parsed;
    try { parsed = JSON.parse(value); } catch { throw Error('입력 형식에 맞는 값을 입력해 주세요.'); }
    const valid = type==='object' ? parsed!==null && typeof parsed==='object' && !Array.isArray(parsed) : type==='array'?Array.isArray(parsed) : type==='integer'?Number.isSafeInteger(parsed):type==='number'?typeof parsed==='number' && Number.isFinite(parsed):type==='boolean'?typeof parsed==='boolean':true;
    if (!valid) throw Error('입력 형식에 맞는 값을 입력해 주세요.');
    return parsed;
  }
  const option = (value, text, current) => '<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(text)+'</option>';
  function mappingFields(op,draft,node,jobs,catalog,factoryAvailable,numbers){
    return op.inputs.map(field=>{
      const name=field.label||field.name,key=esc(field.name);
      const src=draft.inputs[field.name]||{};
      const sources=sourceChoices(jobs,node,catalog,field,numbers);
      const method='constant' in src?'constant':src.input?'input':src.context?src.context:src.result?'result':'omit';
      const modes=[...(!field.required?[['omit','전달하지 않음']]:method==='omit'?[['omit','출처 선택']]:[]),
        ...(sources.length||src.result?[['result','앞 작업에서 가져오기']]:[]),
        ...(fieldTypes[field.type]?[['input','실행할 때 직접 입력']]:[]),['constant','고정값'],
        ...(field.type==='string'?[['system_id','현재 업무의 시스템'],...(factoryAvailable||src.context==='factory_id'?[['factory_id','현재 업무의 공장']]:[])]:[])];
      const raw=draft.raw[field.name]??(typeof src.constant==='string'?src.constant:JSON.stringify(src.constant)??'');
      const selected=src.result?JSON.stringify([src.result.job_id,src.result.field]):'';
      const many=field.type==='array';
      let value='';
      if(method==='result'){
        const missing=src.result.field&&!sources.some(s=>s.value===selected);
        value=`<select data-api-result="${key}" aria-label="${esc(name)} 결과 필드"><option value="">${missing?'연결을 확인해 주세요':'가져올 결과 선택'}</option>${sources.map(s=>option(s.value,s.label,selected)).join('')}</select>
          <small class="sub47">${many?'확정한 값을 목록으로 가져와요.':'앞 작업에서 한 건만 확정해 주세요.'}</small>`;
      }else if(method==='constant'){
        const hint=many?'예시 ["A","B"]':field.type==='object'?'JSON 객체':'값 입력';
        value=`<input data-api-value="${key}" aria-label="${esc(name)} 고정값" value="${esc(raw)}" placeholder="${esc(hint)}">`;
      }
      const body=`<section class="in47"><div class="row47"><b>${esc(name)}</b><span class="amount47">${field.required?'필수':'선택'} · ${many?'여러 개를 한 번에':'한 개만'}</span></div>
        <select data-api-source="${key}" aria-label="${esc(name)}의 출처">${modes.map(pair=>option(...pair,method)).join('')}</select>${value}</section>`;
      return {key:field.name,label:name,body,issue:method==='omit'||method==='result'&&!sources.some(s=>s.value===selected)};
    });
  }
  function outputIssue(op,outputs,use){
    const field=op.fields.find(f=>f.path===use.path);
    if(!field)return `${use.to}에서 ‘${use.label}’ 값을 사용해요. 이 값이 있는 도구를 선택하거나 받는 작업의 입력을 바꿔 주세요.`;
    if(use.type&&!fits(field.type,use.type))return `${use.to}에서 받을 수 없는 형식이에요. 다른 도구를 선택하거나 받는 작업의 입력을 바꿔 주세요.`;
    if(!outputs.includes(use.path))return `${use.to}에서 사용하는 ‘${field.label||field.path}’ 항목을 결과에 포함해 주세요.`;
    return '';
  }
  function mappingHTML(op,draft,node,jobs,catalog,factoryAvailable,numbers,uses){
    const sources=mappingFields(op,draft,node,jobs,catalog,factoryAvailable,numbers);
    const fields=op.fields.map(f=>({...f,toggle:`data-api-output="${esc(f.path)}" ${draft.outputs.includes(f.path)?'checked':''}`}));
    const targets=uses.map(use=>{
      const field=op.fields.find(f=>f.path===use.path);
      const body=`<div class="send47"><b>${esc(field?.label||use.label)} → ${esc(use.to)}</b><code class="key50">${esc(use.key)}</code></div>`;
      return {path:use.path,body,issue:outputIssue(op,draft.outputs,use)};
    });
    const map=workFlowCanvas({operation:op,version:op.version,sources,fields,uses:targets,edit:true});
    return `<div class="flow47">
      <div class="summary50 tool47"><div><strong>${esc(op.name)}</strong><p>${esc(op.purpose)}</p><small class="sub47">${esc(serviceName(catalog,op)||'미분류')}</small></div>
      <button type="button" class="btn47" data-api-change>도구 변경</button></div>${map}
    </div><details class="api47"><summary>API 상세 보기</summary><p>${esc(op.method)} ${esc(workFlowPath(op))}</p>${op.example!=null?workPreviewCard({operation:op}):''}</details>`;
  }
  function buildNode(node, op, draft, jobs) {
    const inputs = {};
    const oldInputs = node.inputs || [];
    const local = oldInputs.filter(f=>!f.source?.api_operation_id && !f.source?.shared_tool_id);
    const existing = new Map(oldInputs.map(f=>[f.id,f]));
    const manualDeps=new Set((node.deps||[]).filter(id=>!(node.api_generated_deps||[]).includes(id)));
    const publishedDeps = new Set(manualDeps);
    const ids = new Set(Object.keys(draft.inputs));
    for (const field of op.inputs) {
      if (field.required && !ids.has(field.name)) throw Error((field.label||field.name)+' 입력을 지정해 주세요.');
      const ref = draft.inputs[field.name];
      if (!ref) continue;
      if ('constant' in ref) inputs[field.name] = {constant:constant(draft.raw[field.name] ?? (typeof ref.constant==='string'?ref.constant:JSON.stringify(ref.constant)),field.type)};
      else if ('input' in ref) {
        const retain = node.api_binding?.operation_id===op.id && node.api_binding.version===op.version && node.api_binding.inputs?.[field.name]?.input;
        const baseId='api_'+node.id.slice(0,100)+'_'+op.inputs.indexOf(field);
        let id=retain || baseId, suffix=0;
        if(!retain)while(local.some(input=>input.id===id))id=baseId+'_'+(++suffix);
        let input = local.find(f=>f.id===id);
        if (!input) {
          const old = retain && existing.get(retain);
          input = old ? clone(old) : {id, name:field.label||field.name, type:fieldTypes[field.type], scope:'run',required:!!field.required,source:{api_operation_id:op.id}};
          local.push(input);
        }
        inputs[field.name] = {input:id};
      } else if (ref.context) inputs[field.name] = {context:ref.context};
      else if (ref.result?.field && jobs.some(n=>n.id===ref.result.job_id)) {
        inputs[field.name] = clone(ref);
        publishedDeps.add(ref.result.job_id);
      } else throw Error((field.label||field.name)+'에 연결할 앞 작업의 결과를 선택해 주세요.');
    }
    const next = clone(node);
    for (const key of ['shared_tool_id','shared_tool_generated','tool_contract_id','tool_contract_revision','tool_reference','argument_bindings','execution']) delete next[key];
    next.inputs = local;
    next.mode = 'tool';
    next.deps = [...publishedDeps];
    const generated=[...publishedDeps].filter(id=>!manualDeps.has(id));
    if(generated.length)next.api_generated_deps=generated;else delete next.api_generated_deps;
    if(node.api_binding?.operation_id!==op.id||node.api_binding.version!==op.version){
      delete next.read_retry;
      next.result_block = writable(op) ? 'change_request' : (op.result_path || Array.isArray(op.example) ? 'list_confirm' : 'human_confirm');
      next.human_confirmation = true;
    }
    next.api_binding = {operation_id:op.id,version:op.version,inputs,outputs:[...draft.outputs]};
    return next;
  }
  async function open({node,catalog,jobs,numbers,factoryAvailable=true,needsFirstSave=false,confirm,initial={},restoreFocus}){
    const drafts=initial.drafts||new Map(),choices=catalog.apis.filter(selectable);
    const uses=receivers(node,jobs,catalog,numbers);
    let query=initial.query||'',selected=initial.id||linkedOperation(catalog,node)?.id||'';
    const getOp=()=>choices.find(x=>x.id===selected);
    const getDraft=()=>{
      const op=getOp();
      if(!op)return null;
      if(!drafts.has(op.id))drafts.set(op.id,defaultDraft(op,node));
      return drafts.get(op.id);
    };
    const label=!catalog.can_manage?'':needsFirstSave
      ? '<p class="ew-author-muted">새 API 명세를 등록하려면 업무 절차를 먼저 저장하세요.</p>'
      : '<button type="button" class="ew-author-link" data-api-register>API 명세 등록</button>';
    const pending=confirm({title:'작업에 도구 연결',confirmLabel:'작업에 적용',restoreFocus,
      html:`<div class="ew-api-picker"><p><strong>${esc(caption(node,numbers))}</strong></p>
        <div class="ew-api-search-row"><label>도구 검색<input type="search" data-api-search placeholder="이름, 용도, 서비스 또는 주소로 검색" value="${esc(query)}"></label>${label}</div>
        <div data-api-choices></div><section data-api-config></section>
        <p role="alert" id="ees-picker-error" class="problem47" data-api-picker-error hidden></p>
        <p class="sub47">작업에 적용한 뒤 업무절차에서 저장해 주세요.</p></div>`});
    const dialog=workUI.$('#ees-work-dialog');
    if(!dialog)return null;
    dialog.classList.add('ew-workflow-tool-dialog','ew-api-picker-dialog');
    const el=s=>dialog.querySelector(s);
    const results=el('[data-api-choices]'),config=el('[data-api-config]'),apply=el('[data-dialog-confirm]');
    const search=el('[data-api-search]'),error=el('[data-api-picker-error]');
    let choosing=!!initial.choosing||!getOp(),next=null,registering=false;
    function report(message='',target=null,focus=false){
      const old=el('[aria-describedby="ees-picker-error"]');
      old?.removeAttribute('aria-invalid');old?.removeAttribute('aria-describedby');
      error.hidden=!message;error.textContent=message;
      if(message&&target){
        target.setAttribute('aria-invalid','true');target.setAttribute('aria-describedby','ees-picker-error');
        (target.closest('label')||target).after(error);
        if(focus){target.focus({preventScroll:true});target.scrollIntoView({block:'center'});}
      }
    }
    const control=(key,value)=>Array.from(config.querySelectorAll('['+key+']')).find(e=>e.getAttribute(key)===value);
    function verifyOutputs(focus=false){
      const op=getOp(),draft=getDraft();
      for(const use of uses){
        const message=outputIssue(op,draft.outputs,use);
        if(message){report(message,control('data-api-output',use.path)||el('[data-api-change]'),focus);return false;}
      }
      if(op.fields.length&&!draft.outputs.length){
        report('받을 결과를 하나 이상 선택해 주세요.',el('[data-api-output]'),focus);return false;
      }
      return true;
    }
    function validate(){
      const op=getOp(),draft=getDraft();
      for(const field of op.inputs){
        const name=field.name,label=field.label||name,src=draft.inputs[name];
        if(!src&&field.required){report(label+'의 출처를 선택해 주세요.',control('data-api-source',name),true);return false;}
        if(src?.result){
          const ref=JSON.stringify([src.result.job_id,src.result.field]);
          if(!sourceChoices(jobs,node,catalog,field,numbers).some(s=>s.value===ref)){
            report(label+'에 연결할 앞 작업의 결과를 선택해 주세요.',control('data-api-result',name),true);return false;
          }
        }else if(src&&'constant'in src){
          const input=control('data-api-value',name);
          try{
            if(field.required&&!input.value.trim())throw Error('값을 입력해 주세요.');
            constant(input.value,field.type);
          }catch(e){report(label+' · '+e.message,input,true);return false;}
        }
      }
      return verifyOutputs(true);
    }
    function drawList(){
      const term=query.trim().toLocaleLowerCase();
      const matches=choosing?choices.filter(op=>[op.name,op.purpose,op.method,op.url,serviceName(catalog,op)].join(' ').toLocaleLowerCase().includes(term)):[getOp()];
      const url=catalog.development_url;
      const request=url&&/^https?:\/\//i.test(url)?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">EES Web에 개발 요청</a>':'EES Web에서 서비스 개발을 요청한 뒤 공개된 API를 등록할 수 있습니다.';
      results.innerHTML=(getOp()?'<button type="button" class="btn47" data-api-return>편집하던 도구로 돌아가기 · '+esc(getOp().name)+'</button>':'')+
        (matches.map(op=>`<button type="button" data-api-candidate="${esc(op.id)}" aria-pressed="${op.id===selected}"><strong>${esc(op.name)}</strong><small>${esc(op.purpose)}</small><small>${esc(serviceName(catalog,op)||'미분류')} · ${esc(op.method)} ${esc(address(op.url))}</small></button>`).join('')||
        '<p role="status">사용할 API를 찾을 수 없습니다. '+(choices.length?'다른 이름으로 검색해 주세요.':request)+'</p>');
    }
    function draw(){
      const op=getOp();
      choosing=choosing||!op;
      apply.disabled=choosing;results.hidden=!choosing;config.hidden=choosing;
      report();config.after?.(error);
      drawList();
      config.innerHTML=choosing?'':mappingHTML(op,getDraft(),node,jobs,catalog,factoryAvailable,numbers,uses);
      workFlowMount(config);
      if(!choosing)verifyOutputs();
    }
    function events(event){
      const target=event.target,data=target.dataset||{};
      if(event.type==='input'){
        if(data.apiSearch!==undefined){query=target.value;choosing=true;draw();}
        if(data.apiValue!==undefined){getDraft().raw[data.apiValue]=target.value;if(target.hasAttribute('aria-invalid'))report();}
        return;
      }
      if(event.type==='change'){
        if(choosing)return;
        const draft=getDraft();
        if(data.apiOutput!==undefined){
          draft.outputs=getOp().fields.filter(f=>f.path===data.apiOutput?target.checked:draft.outputs.includes(f.path)).map(f=>f.path);
          draw();control('data-api-output',data.apiOutput)?.focus({preventScroll:true});return;
        }
        if(data.apiResult!==undefined){
          const [job_id,field]=target.value?JSON.parse(target.value):['',''];
          draft.inputs[data.apiResult]={result:{job_id,field,confirmed:true}};
          draw();control('data-api-result',data.apiResult)?.focus({preventScroll:true});
          return;
        }
        if(data.apiSource!==undefined){
          const name=data.apiSource,mode=target.value;
          const previous=draft.inputs[name];
          if(previous&&'constant' in previous)draft.raw[name]??=typeof previous.constant==='string'?previous.constant:JSON.stringify(previous.constant);
          if(mode==='omit')delete draft.inputs[name];
          else if(mode==='constant')draft.inputs[name]={constant:''};
          else if(mode==='input')draft.inputs[name]={input:name};
          else if(mode==='result')draft.inputs[name]={result:{job_id:'',field:'',confirmed:true}};
          else draft.inputs[name]={context:mode};
          draw();control('data-api-source',name)?.focus({preventScroll:true});
        }
        return;
      }
      if(target.closest?.('[data-api-register]')){registering=true;dialog.eesClose();return;}
      if(target.closest?.('[data-api-change]')){
        choosing=true;query='';search.value='';draw();search.focus();return;
      }
      const candidate=target.closest?.('[data-api-candidate]');
      if(candidate||target.closest?.('[data-api-return]')){
        if(candidate)selected=candidate.dataset.apiCandidate;
        choosing=false;draw();
        (el('[data-api-source]')||el('[data-api-output]')||el('[data-api-change]'))?.focus();
        return;
      }
      if(target.closest?.('[data-dialog-confirm]')){
        try{
          if(!choosing&&getOp()&&validate()){next=buildNode(node,getOp(),getDraft(),jobs);return;}
        }catch(e){report(e.message,el('[data-api-change]'),true);}
        event.preventDefault();event.stopImmediatePropagation();
      }
    }
    const pointEvents=['mouseover','mouseout','focusin','focusout'];
    pointEvents.forEach(name=>dialog.addEventListener(name,workFlowHighlight));
    const handlers=['input','change','click'];
    handlers.forEach(type=>dialog.addEventListener(type,events,type==='click'));draw();
    try{const accepted=await pending;return registering?{register:{drafts,query,id:selected,choosing}}:accepted&&next?{node:next}:null;}
    finally{
      pointEvents.forEach(name=>dialog.removeEventListener(name,workFlowHighlight));
      workFlowUnmount(config);
      handlers.forEach(type=>dialog.removeEventListener(type,events,type==='click'));}
  }
  return {describe,open,buildNode,sourceChoices,receivers,outputIssue};
}
const workApiPicker=createWorkApiPicker();
