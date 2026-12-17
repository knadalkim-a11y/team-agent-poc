/* Workflow and tool editors occupy the center work area.
 * Browser drafts are private UI state. Only explicit commands persist or publish. */
const workAuthoring = (() => {
  const inputTypes = {text:'텍스트',number:'숫자 · 단위',datetime:'날짜 · 시각',single:'하나 선택',multi:'여러 선택',list:'목록',person:'사람 · 그룹',boolean:'예 / 아니오'};
  const blocks = {values:'사람이 정하는 값',schedule:'예약 안내',checklist:'확인 항목',list_confirm:'목록 확정',item_verdict:'항목별 판정',ai_review:'AI 초안 검토',human_confirm:'사람 확인',change_request:'변경 요청'};
  const clone = value => JSON.parse(JSON.stringify(value));
  const nodes = definition => Array.isArray(definition?.nodes) ? definition.nodes : Object.values(definition?.nodes || {});
  const jobs = definition => nodes(definition).filter(node=>node.type==='j');
  const inputList = definition => [...new Map(nodes(definition).flatMap(node=>node.inputs || []).map(field=>[field.id,field])).values()];
  function putNode(definition,node) {if(Array.isArray(definition.nodes)){const i=definition.nodes.findIndex(n=>n.id===node.id);if(i<0)definition.nodes.push(node);else definition.nodes[i]=node;}else{definition.nodes ||= {};definition.nodes[node.id]=node;}}
  function removeNode(definition,id) {
    const doomed=new Set([id]);let changed=true;
    while(changed){changed=false;for(const n of nodes(definition))if(doomed.has(n.parent_id || n.parent)&&!doomed.has(n.id)){doomed.add(n.id);changed=true;}}
    const stages=nodes(definition).filter(n=>n.type==='t'&&doomed.has(n.id));
    for(const stage of stages)if(definition.schedule?.stage_deadlines)delete definition.schedule.stage_deadlines[stage.id];
    if(Array.isArray(definition.nodes))definition.nodes=definition.nodes.filter(n=>!doomed.has(n.id));else for(const key of doomed)delete definition.nodes[key];
    // Preserve dangling dependencies deliberately: publish validation must reveal
    // affected references, rather than silently changing the work's meaning.
    for(const n of nodes(definition))if(n.children)n.children=n.children.filter(child=>!doomed.has(child));
    return [...doomed];
  }
  function proposal(value,{workflowId,revision,contextId}) {
    if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){throw new Error('AI 제안의 형식을 읽을 수 없습니다. 초안은 바뀌지 않았습니다.');}}
    if(!value||typeof value!=='object'||Array.isArray(value)||value.workflow_id!==workflowId||value.base_revision!==revision||value.context_id!==contextId)throw new Error('현재 절차·저장 버전과 다른 제안입니다. 새 제안을 요청해 주세요.');
    const definition=value.definition;
    if(!definition||definition.id!==workflowId||typeof definition!=='object'||Array.isArray(definition)||!definition.nodes||nodes(definition).some(n=>!n.id||!['p','t','j'].includes(n.type)))throw new Error('절차 구조가 올바르지 않은 제안입니다. 초안은 바뀌지 않았습니다.');
    if(nodes(definition).some(n=>typeof n.instructions==='string'&&/<(?:script|iframe)\b/i.test(n.instructions)))throw new Error('실행 가능한 화면 코드는 절차 제안으로 사용할 수 없습니다.');
    return {definition:clone(definition),summary:String(value.summary || '절차 초안 제안')};
  }
  function proposalChanges(before,after) {
    const previous=new Map(nodes(before).map(node=>[node.id,node])),next=new Map(nodes(after).map(node=>[node.id,node]));
    const changes=[],marks={},other=[];
    const canonical=value=>value&&typeof value==='object'?(Array.isArray(value)?value.map(canonical):Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]))):value;
    const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
    const label=node=>(node.type==='t'?'단계':'작업')+' ‘'+(node.name || node.id)+'’';
    const parentId=node=>node.parent_id || node.parent || '';
    const siblings=(node,map)=>map.get(parentId(node))?.children || [...map.values()].filter(item=>parentId(item)===parentId(node)&&item.type===node.type).map(item=>item.id);
    const position=(node,map)=>({parent:parentId(node),index:siblings(node,map).filter(id=>{const sibling=map.get(id);return sibling?.type===node.type&&parentId(sibling)===parentId(node);}).indexOf(node.id)});
    // Compare only surviving siblings that still share this parent. Insertions,
    // removals and cross-parent moves must not move every following sibling.
    const moved=new Set(),compared=new Set();
    for(const node of next.values()){
      const old=previous.get(node.id);if(!old||!['t','j'].includes(node.type))continue;
      if(parentId(old)!==parentId(node)){moved.add(node.id);continue;}
      const group=JSON.stringify([parentId(node),node.type]);if(compared.has(group))continue;compared.add(group);
      const common=id=>{const a=previous.get(id),b=next.get(id);return a&&b&&a.type===node.type&&b.type===node.type&&parentId(a)===parentId(node)&&parentId(b)===parentId(node);};
      const a=siblings(old,previous).filter(common),b=siblings(node,next).filter(common);
      const lengths=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
      for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)lengths[i][j]=a[i]===b[j]?lengths[i+1][j+1]+1:Math.max(lengths[i+1][j],lengths[i][j+1]);
      const stable=new Set();let i=0,j=0;
      while(i<a.length&&j<b.length){if(a[i]===b[j]){stable.add(a[i]);i++;j++;}else if(lengths[i+1][j]>=lengths[i][j+1])i++;else j++;}
      for(const id of b)if(!stable.has(id))moved.add(id);
    }
    const add=(kind,node,text)=>{changes.push({kind,id:node.id,text});marks[node.id]=kind;};
    for(const node of previous.values())if(!next.has(node.id)){if(['t','j'].includes(node.type))add('removed',node,label(node));else other.push({id:node.id,field:'node',text:(node.name || node.id)+' › 설정'});}
    for(const node of next.values()){
      if(!['t','j'].includes(node.type)){if(!previous.has(node.id))other.push({id:node.id,field:'node',text:(node.name || node.id)+' › 설정'});continue;}
      const old=previous.get(node.id),place=position(node,next),parent=next.get(place.parent);
      if(!old){add('added',node,label(node)+(node.type==='t'?' ('+(place.index+1)+'번째)':' — '+(parent?.name || '')));continue;}
      if(old.name!==node.name)add('changed',node,(node.type==='t'?'단계':'작업')+' 이름 ‘'+(old.name || old.id)+'’ → ‘'+(node.name || node.id)+'’');
      if(moved.has(node.id))add('changed',node,label(node)+' · '+(place.index+1)+'번째'+(parentId(old)!==place.parent?' — '+(parent?.name || ''):''));
    }
    const settings=(a,b,id,prefix,excluded)=>{for(const field of new Set([...Object.keys(a || {}),...Object.keys(b || {})]))if(!excluded.includes(field)&&!same(a?.[field],b?.[field])){other.push({id,field,text:prefix+' › '+({description:'설명',instructions:'수행 안내',inputs:'사람이 정하는 값'}[field] || '설정')});if(id)marks[id] ||= 'changed';}};
    settings(before,after,'','업무 절차',['nodes']);
    for(const [id,node] of next){const old=previous.get(id);if(old)settings(old,node,id,node.name || id,['id',...(node.type==='p'?[]:['name']),'parent','parent_id','children']);}
    for(const id of Object.keys(marks)){const node=next.get(id) || previous.get(id),parent=next.get(parentId(node)) || previous.get(parentId(node));if(parent?.type==='t')marks[parent.id] ||= 'changed';}
    // Rows group related items, but the headline/footer still count each item.
    const count=changes.length+other.length,rows=[];
    const removed=changes.filter(item=>item.kind==='removed'),added=changes.filter(item=>item.kind==='added');
    for(const row of removed){
      const node=previous.get(row.id),parent=previous.get(parentId(node));
      if(node.type==='j'&&parent?.type==='t'&&!next.has(parent.id))continue;
      const children=node.type==='t'?removed.filter(item=>previous.get(item.id)?.type==='j'&&parentId(previous.get(item.id))===node.id):[];
      const deadline=node.type==='t'&&Object.hasOwn(before.schedule?.stage_deadlines || {},node.id);
      rows.push({...row,text:row.text+(children.length?' · 작업 '+children.map(item=>'‘'+(previous.get(item.id).name || item.id)+'’').join(' · '):'')+(deadline?' · 기간 설정도 함께 지웁니다':'')});
    }
    const addedParents=new Set();
    for(const row of added){const node=next.get(row.id),parent=parentId(node);if(node.type!=='j'){rows.push(row);continue;}if(addedParents.has(parent))continue;addedParents.add(parent);const group=added.filter(item=>next.get(item.id)?.type==='j'&&parentId(next.get(item.id))===parent);rows.push({...row,text:'작업 '+group.map(item=>'‘'+(next.get(item.id).name || item.id)+'’').join(' · ')+' — '+(next.get(parent)?.name || '')});}
    rows.push(...changes.filter(item=>item.kind==='changed'));
    if(other.length)rows.push({kind:'changed',id:'',text:'그 밖의 설정 '+other.length+'곳',details:other.map(item=>item.text)});
    return {changes:rows,marks,otherCount:other.length,count};
  }
  function chooseModel(result,current='') {
    const list=Array.isArray(result)?result:(result?.models || []),ids=new Set(list.map(m=>m.id));
    const preferred=Array.isArray(result?.preferred)?result.preferred:result?.default_model?[result.default_model]:[];
    return {models:list,selected:ids.has(current)?current:preferred.find(id=>ids.has(id)) || (list.length===1?list[0].id:'')};
  }
  return Object.freeze({inputTypes,blocks,clone,nodes,jobs,inputList,putNode,removeNode,proposal,proposalChanges,chooseModel});
})();

function createWorkDesigner({callbacks}) {
  const {esc,dialog}=workUI,{clone,nodes,jobs,inputList,putNode}=workAuthoring;
  const icon=(id,label='')=>workUI.icon?.(id,label)||'';
  const summaryEdits=new Map();
  const summaryEdit=()=>summaryEdits.get(key());
  const categories={ops:'운영',setup:'셋업',incident:'장애대응'};
  const judgmentStates={completed:'완료',failed:'실패',unknown:'미확인',action_required:'사람 조치 필요'};
  const defaultJudgments=[{id:'complete',label:'완료',status:'completed'},{id:'failed',label:'실패',status:'failed'},{id:'unknown',label:'미확인',status:'unknown'},{id:'action',label:'사람 조치 필요',status:'action_required'}];
  const toolKinds={read:'정보 읽기',request:'EES에 작업 부탁',direct:'직접 실행 · 예외'};
  const actions={create:'create_workflow',save:'save_draft',validate:'validate_workflow',copy:'copy_workflow',publish:'publish_workflow',unpublish:'unpublish_workflow'};
  const panelPositions=new Map();
  let paintedTarget='',state={},selection={},host=null,actor='',epoch=0,readSerial=0,writeSerial=0,busy=false,loading=false,scopeLoading=false,error='',notice='';
  // From this width of the work area the list stays beside the opened item (workspace design mock 17, revision 2, step 3).
  const splitWidth=1264;let wide=false,paintedWide=false,widthObserver=null,observedHost=null;
  // 2026-11-20, design mock 21 revision 2: 저장 keeps the draft only and 게시 publishes it; the state mark follows the
  // saved record. justPublished is the editor key of the procedure this window just published ('게시함 · 방금').
  let justPublished='';
  // 시험해 보기: this window's try of the saved draft. The server keeps it for this browser window only (its key goes
  // in POST bodies, never in a URL); nothing of it enters the launcher's selection or the account's saved screen.
  // tryView: the try of the open procedure; tryUI: which row is open, the verdict menu, field errors and reasons of
  // that try; tryValues: what this window typed under rows, per procedure and factory (refilled into a new try, T5);
  // tryFailures: failures thrown before an attempt, per try and job; trySaved: the content this window saved last.
  // tryOpening: the try_open or try_restart on its way ({key, promise}); tryPending: the try action that holds the
  // try until it ends ({key}); tryRefused: the start the server last refused, for the saved content it was about;
  // tryModels: the AI model chosen for the try of each procedure in this window.
  let tryView=null,tryReads=0,tryReading=0,tryWork=null,tryOpening=null,tryPending=null,tryRefused=null,trySaved=null,tryWindowKey='';
  const tryUIFor=id=>({id,open:null,record:'',tool:'',attempts:{},menu:'',errors:{},notes:{}});
  let tryUI=tryUIFor('');
  const tryValues=new Map(),tryFailures=new Map(),tryModels=new Map();
  let record=null,editor=null,revision=0,dirty=false,selectedNode='',tab='content',factory='',toolId='',toolDraft=null,toolDirty=false,toolSchemaText='',toolSchemaError='';
  let toolStart=false,toolChanging=false,toolSearch='',reviewerChanging=false,toolSession=0,renderedToolSession=-1,toolAdvancedOpen=false;
  // Classification filters the catalog; execution still uses the approved version.
  let authoredTool=null,authoredDirty=false,authoredView='basic',authoredPart='inputs',authoredCheck=null,authoredChecked='',authoredSession=0,authoredPreview=false,authoredImport=false,authoredSearch='',authoredFilter='all',authoredLatest=null;
  const authoredCache=new Map();
  // Connection tokens live only in this open modal, never in draft/cache/receipt keys.
  let authoredModal=null,authoredSaved=null,authoredTrialValues={},authoredTrialErrors={},authoredEvidence='',authoredTrialPending=false,authoredTrialUncertain=false;
  let authoredEvidenceObserver=null,authoredEvidenceNode=null,authoredEvidenceWidth=null;
  let authoredWorkflows=null,authoredWorkflowLoading=false,authoredWorkflowError='',authoredTargetPending=false,authoredTargetElement=null;
  let procedureStart=false,procedureChoice='',procedureNames={},procedureDescriptions={},procedureScopes={},procedureSession=0,reportedStartContext='null';
  let blankProcedureCategory='ops';
  let resources={skills:[],available:false},resourcesLoaded=false,resourcesLoading=false,resourcesError='';
  let search='',pendingProposal=null,renderedProposal=null;
  let expandedStage='',inlineEdit=null,returnedJob='',jobMenu='',focusRequest=null,moveAnnouncement='';
  let ruleNodeId='',validationCheckedAt='';
  const jobPanels=new Map(),jobFormBaselines=new WeakMap(),jobArgumentDrafts=new Map();
  let jobModePending=false,jobToolSetupPending=false;
  const toolDrafts=new Map(),procedureStarts=new Map(),pendingProcedureDescriptions=new Map(),drafts=new Map(),requests=new Map(),formBaselines=new Map();
  const formSignature=form=>JSON.stringify(Array.from(new FormData(form).entries()));
  const formChanged=form=>{if(!form)return false;const signature=formSignature(form),before=formBaselines.get(form);formBaselines.set(form,signature);return before!==signature;};
  const workflowId=()=>selection.workflow_id || '';
  const isNewProcedure=()=>Boolean(editor&&!workflowId());
  const key=()=>JSON.stringify([actor,selection.system_id || '',workflowId()]);
  const proposalContextKey=()=>JSON.stringify([actor,selection.system_id || '',workflowId(),selection.chat_id || '']);
  const capability=()=>state.capabilities || {};
  let apiJobOrigin=null;
  const guideEnabled=()=>state.confluence_guide===true || state.operations?.confluence_guide===true;
  // Only the isolated pre-migration adapter advertises its retired authoring contract.
  const hasLegacyAuthoring=value=>value.operations?.legacy_tool_authoring===true&&value.confluence_guide!==true&&value.operations.confluence_guide!==true;
  const legacyAuthoring=()=>hasLegacyAuthoring(state);
  let legacyListOpen=false,previousLegacyMode=false;
  const validCatalog=value=>Array.isArray(value?.apis)&&Array.isArray(value.services)&&
    value.apis.every(item=>item&&typeof item.id==='string')&&value.services.every(item=>item&&typeof item.id==='string')?value:null;
  const catalogFeature=()=>validCatalog(state.operations?.api_catalog);
  const catalogActive=()=>tab==='tools'&&Boolean(catalogFeature())&&!(legacyAuthoring()&&legacyListOpen);
  const apiCatalog=createWorkApiCatalog({
    catalog:catalogFeature,command:body=>callbacks.operationsCommand(body),changed:()=>callbacks.changed?.(),paint,
    sampleImport:legacyAuthoring,
    returnToJob:returnToApiJob,contextChanged:value=>callbacks.apiContextChanged?.(value),newId:()=>workUI.newId(),
    focus:(selector,reveal=false)=>{const el=host?.querySelector?.(selector);if(reveal)el?.scrollIntoView?.({block:'nearest'});el?.focus?.({preventScroll:true});},wide:()=>wide
  });
  function readApiContext(){return catalogActive()?apiCatalog.context():null;}
  async function openApiCatalogForJob(onReturn,jobId=selectedNode){
    if(!catalogFeature()?.can_manage||!workflowId()||!jobId)return;
    capture();stash();
    const origin={actor,workflow:workflowId(),system:selection.system_id,job:jobId,overview:!selectedNode,onReturn};
    apiJobOrigin=origin;
    await callbacks.openTools?.();
    if(actor===origin.actor&&tab==='tools'&&apiJobOrigin===origin&&catalogFeature()?.can_manage){legacyListOpen=false;apiCatalog.start(null,true);}
  }
  async function returnToApiJob(apiId){
    const origin=apiJobOrigin;apiJobOrigin=null;
    if(!origin||origin.actor!==actor||tab!=='tools')return;
    await callbacks.openWorkflow?.(origin.workflow,origin.system);
    if(actor!==origin.actor||workflowId()!==origin.workflow||!canAuthor())return;
    const job=nodes(editor).find(item=>item.id===origin.job&&item.type==='j');if(!job)return;
    selectedNode=origin.overview?'':job.id;expandedStage=job.parent_id||job.parent||'';tab='content';paint();
    await origin.onReturn?.(apiId);
  }

  let toolOwner='',toolOperations=null,toolContextLoading=false;
  const toolSystem=()=>toolDraft?.system_id || toolOwner;
  const toolSystems=()=> (state.systems || capability().managed_systems || []).map(item=>typeof item==='string'?{id:item,name:item}:item).filter(item=>capability().is_admin || capability().managed_systems?.includes(item.id));
  const canManageTool=()=>Boolean(capability().is_admin || capability().managed_systems?.includes(toolSystem()));
  const canAuthor=()=>tab==='tools'&&!legacyAuthoring()?catalogFeature()?.can_manage===true:tab==='tools'?(authoredTool||authoredImport||sharedToolId?Boolean(capability().is_admin):toolDraft||toolStart?canManageTool()&&!toolContextLoading:Boolean(capability().is_admin || toolSystems().length)):Boolean(record?.can_edit ?? record?.can_manage ?? capability().can_author ?? capability().can_manage ?? false);
  const allWorkflows=()=>state.workflows || state.procedures || [];
  const allTools=()=>!legacyAuthoring()?[]:tab==='tools'?(state.operations?.all_tools ?? state.tool_contracts ?? state.operations?.tools ?? state.tools ?? []):(state.tool_contracts || state.operations?.tools || state.tools || []);
  const nativeFunctions=()=>legacyAuthoring()?(state.operations?.native_functions || state.native_functions || []):[];
  const referenceKey=ref=>ref?ref.tool_id+':'+ref.function:'';
  const factories=()=>state.factories || [];
  const people=()=>state.people?.map(item=>({id:item.value.kind+':'+item.value.id,name:item.name || item.label || item.id,value:item.value})) || [...(state.native_users || []).map(item=>({id:'user:'+item.id,name:item.name,value:{kind:'user',id:item.id}})),...(state.native_groups || []).map(item=>({id:'group:'+item.id,name:item.name,value:{kind:'group',id:item.id}}))];
  function assigneeHTML(node,label='작업 담당자 · Native 사용자/그룹'){const selected=node.assignee?node.assignee.kind+':'+node.assignee.id:'',choices={'':'담당자 미지정',...optionList(people())};if(selected&&!choices[selected])choices[selected]='기존 담당자 · 현재 접근 확인 필요';return select('assignee',label,selected,choices);}
  function openTool(value){toolSession++;toolAdvancedOpen=false;toolDraft=value?clone(value):null;toolId=toolDraft?.id || '';toolDirty=false;toolSchemaText=toolDraft?.output_schema?JSON.stringify(toolDraft.output_schema,null,2):'';toolSchemaError='';toolStart=false;toolChanging=false;reviewerChanging=false;}
  async function loadToolContext(){
    const system=toolSystem(),session=toolSession,generation=epoch;
    toolOperations=null;toolContextLoading=true;paint();
    try{const result=await callbacks.operationsRead?.({system_id:system});if(session!==toolSession||generation!==epoch||system!==toolSystem())return;toolOperations=result || null;if(!result)error='도구 담당 정보를 받지 못했습니다. 도구를 다시 열어 주세요.';}
    catch(reason){if(session===toolSession&&generation===epoch)error=reason.message || '도구 담당 정보를 받지 못했습니다.';}
    finally{if(session===toolSession&&generation===epoch){toolContextLoading=false;paint();}}
  }
  const toolKey=()=>JSON.stringify([actor,selection.system_id || '']);
  function captureToolAdvanced(){if(renderedToolSession===toolSession){const details=host?.querySelector?.('.ew-tool-advanced');if(details)toolAdvancedOpen=Boolean(details.open);}}
  function stashTool(){captureToolAdvanced();if(actor)toolDrafts.set(toolKey(),{draft:toolDraft?clone(toolDraft):null,toolDirty,toolSchemaText,toolSchemaError,toolStart,toolChanging,toolSearch,reviewerChanging,toolAdvancedOpen});}
  function restoreTool(){const cached=toolDrafts.get(toolKey());openTool(cached?.draft || null);if(cached){toolDirty=cached.toolDirty;toolSchemaText=cached.toolSchemaText;toolSchemaError=cached.toolSchemaError;toolStart=cached.toolStart;toolChanging=cached.toolChanging;toolSearch=cached.toolSearch;reviewerChanging=cached.reviewerChanging;toolAdvancedOpen=Boolean(cached.toolAdvancedOpen);}}
  const toolExamples=()=>state.operations?.tool_examples || state.tool_examples || [];
  const procedureExamples=()=>state.procedure_examples || [];
  const selectedProcedure=()=>procedureExamples().find(item=>item.id===procedureChoice);
  const procedureName=()=>procedureNames[procedureChoice] ?? selectedProcedure()?.name ?? '';
  const procedureDescription=()=>procedureDescriptions[procedureChoice] ?? '';
  function applyCreatedDescription(){const id=editor?.id||record?.id;if(!id||workflowId()!==id)return;const descriptionKey=JSON.stringify([actor,selection.system_id||'',id]);if(!pendingProcedureDescriptions.has(descriptionKey))return;const description=pendingProcedureDescriptions.get(descriptionKey);pendingProcedureDescriptions.delete(descriptionKey);if(editor.description!==description){editor.description=description;dirty=true;stash();}}
  function readStartContext(){return procedureStart&&tab!=='tools'?{screen:'새 업무 절차',draftName:procedureName(),templateId:procedureChoice==='blank'?'':procedureChoice}:null;}
  function reportStartContext(){if(reportedStartContext===null)return;reportedStartContext=null;callbacks.startContextChanged?.(null);}
  function stashProcedure(){if(actor)procedureStarts.set(toolKey(),{open:procedureStart,choice:procedureChoice,names:clone(procedureNames),descriptions:clone(procedureDescriptions),scopes:clone(procedureScopes),category:blankProcedureCategory});}
  function restoreProcedure(){const cached=procedureStarts.get(toolKey());procedureStart=Boolean(cached?.open);procedureChoice=cached?.choice || '';procedureNames=clone(cached?.names || {});procedureDescriptions=clone(cached?.descriptions || {});procedureScopes=clone(cached?.scopes || {});blankProcedureCategory=cached?.category || 'ops';procedureSession++;}
  function captureProcedure(){
    if(!procedureStart||!canAuthor())return;
    const field=host?.querySelector?.('#ew-procedure-name'),description=host?.querySelector?.('#ew-procedure-description');
    const category=procedureChoice==='blank'?host?.querySelector?.('#ew-procedure-category'):null;
    if(field)procedureNames[procedureChoice]=field.value;
    if(description)procedureDescriptions[procedureChoice]=description.value;
    if(category&&Object.hasOwn(categories,category.value))blankProcedureCategory=category.value;
    if(field||description||category)stashProcedure();
  }
  const helpContext=()=>readApiContext() || readStartContext() || (tab==='tools'&&!legacyAuthoring()?{screen:'API 명세 목록'}:tab==='tools'?{screen:toolStart?'새 도구 시작':'도구 작성',draftName:toolDraft?.name || '',kind:toolDraft?.kind || ''}:{screen:'절차 설정',draftName:editor?.name || record?.name || ''});
  const reviewers=()=>tab==='tools'?(toolOperations?.reviewers || []):(state.operations?.reviewers || state.reviewers || []);
  const canDirect=()=>Boolean(tab==='tools'?toolOperations?.can_author_direct:(state.operations?.can_author_direct ?? state.can_author_direct ?? false));
  const functionName=item=>item.function_name || item.description || item.reference?.function || '기능 이름 확인 필요';
  const exampleMatches=example=>example.requires_read_allowlist?[]:nativeFunctions().filter(item=>item.kind===example.kind&&item.reference?.function===example.match?.function&&(!example.match.tool_id||item.reference.tool_id===example.match.tool_id));
  const statusFunctions=()=>nativeFunctions().filter(item=>item.reference?.tool_id===toolDraft?.reference?.tool_id&&item.reference?.function!==toolDraft?.reference?.function);
  const helpButton=(id,label='무슨 뜻인가요?')=>b(esc(label),'help',`data-id="${esc(id)}" class="ew-help-trigger" aria-haspopup="dialog"`);
  const toolQuestions=['정보 읽기 도구와 작업 부탁 도구는 뭐가 달라?','Jira에서 CR 승인 상태를 확인하는 도구를 만들고 싶어','필요한 기능이 목록에 없으면 어떻게 해?'];
  function chooseToolFunction(item){
    const was=referenceKey(toolDraft.reference);toolDraft.reference=clone(item.reference);toolDraft.input_schema=clone(item.schema || item.input_schema || {});
    if(toolDraft.kind!=='direct')toolDraft.kind=item.kind;
    if(was!==referenceKey(item.reference)){delete toolDraft.status_function;delete toolDraft.status_reference;}
    if(toolDraft.kind!=='read'){const candidates=statusFunctions();if(!toolDraft.status_function&&candidates.length===1)toolDraft.status_function=candidates[0].reference.function;if(!toolDraft.responsible_user_id&&reviewers().length===1)toolDraft.responsible_user_id=reviewers()[0].id;}
    toolDirty=true;toolStart=false;toolChanging=false;reviewerChanging=false;
  }
  const toolErrors={guide_required:'담당자가 확인할 가이드 문서의 http 또는 https 주소를 입력해 주세요.',request_contract_incomplete:'상태 확인 기능·가이드·결과 형식·확인할 사람을 모두 채워 주세요.',request_output_schema_invalid:'결과 형식을 확인해 주세요. 담당자나 개발자가 고급 항목에서 지원하는 형식으로 고칠 수 있습니다.',native_schema_mismatch:'연결된 기능의 입력값이 바뀌었습니다. 바꾸기에서 기능을 다시 고른 뒤 저장해 주세요.',native_version_changed:'연결된 기능이 변경되었습니다. 바꾸기에서 기능을 다시 고르고 초안을 저장해 주세요.',tool_function_unconnected:'필요한 기능이 아직 연결되지 않았습니다. 연결된 기능을 고르거나 관리자에게 등록을 요청해 주세요.',responsible_reviewer_required:'지정된 담당자만 확인할 수 있습니다. 확인할 사람에게 검토를 요청해 주세요.',tool_state_conflict:'도구 상태가 바뀌었습니다. 도구 목록에서 최신 상태를 다시 확인해 주세요.'};
  function toolSubmitReason(){
    if(!toolDraft)return '';if(!toolDraft.name?.trim())return '도구 이름을 입력해 주세요.';
    if(!toolDraft.reference||!nativeFunctions().some(item=>referenceKey(item.reference)===referenceKey(toolDraft.reference)&&item.kind===(toolDraft.kind==='direct'?'request':toolDraft.kind)))return '필요한 기능이 아직 연결되지 않았습니다. 연결된 기능을 고르거나 관리자에게 등록을 요청해 주세요.';
    if(toolSchemaError)return '결과 형식을 확인해 주세요. 담당자나 개발자가 고급 항목에서 고칠 수 있습니다.';
    if(toolDraft.kind!=='read'){
      if(!toolDraft.status_function)return '상태 확인 기능을 선택해 주세요. 목록에 없으면 담당자에게 연결을 요청해 주세요.';
      if(!toolDraft.guide_url?.trim())return '가이드 문서 링크를 입력해 주세요. 링크를 모르면 담당자에게 물어보세요.';
      if(!toolDraft.responsible_user_id)return '확인할 사람을 선택해 주세요.';
      if(!toolDraft.output_schema||!Object.keys(toolDraft.output_schema).length)return '결과 형식이 비어 있습니다. 담당자나 개발자가 고급 항목에서 채워 주세요.';
    }
    if(toolDirty||!toolDraft.id)return '초안을 먼저 저장한 뒤 확인 요청을 보내 주세요.';
    if(!['draft','rejected'].includes(toolDraft.state || 'draft'))return '확인 요청할 수 있는 초안 상태가 아닙니다.';
    return '';
  }
  const toolFooterSummary=()=>toolDirty?'저장 안 됨':'저장된 초안';
  const toolFooterReason=()=>toolDraft?.state==='review_requested'?'담당자가 확인 중입니다.':toolSubmitReason() || '보내면 담당자가 도구 목록에서 확인합니다.';
  function updateToolFooter(){
    const summary=host?.querySelector?.('[data-tool-summary]'),reason=host?.querySelector?.('#ew-tool-submit-reason'),nextSummary=toolFooterSummary(),nextReason=toolFooterReason();
    if(summary&&summary.textContent!==nextSummary)summary.textContent=nextSummary;if(reason&&reason.textContent!==nextReason)reason.textContent=nextReason;
    // Preserve the save/review buttons when a field commits on blur.
    setBusy(busy);
  }

  // The launcher exposes the published runtime definition separately. Editing
  // always starts from the saved draft, even when both shapes are present.
  const definitionOf=value=>value?.draft?.definition || value?.draft || value?.definition || null;
  const revisionOf=value=>value?.draft_revision ?? value?.draft?.revision ?? value?.revision ?? 0;
  const commandRevision=()=>revision;
  const unsaved=()=>Boolean(dirty||inlineChanged()||summaryEdit()&&JSON.stringify(summaryEdit().values)!==JSON.stringify({name:editor.name||'',category:editor.category||'ops',description:editor.description||'',execution_scope:editor.execution_scope||''}));
  const savable=()=>isNewProcedure()?Boolean(jobs(editor).length||inlineEdit?.kind==='add_job'&&inlineEdit.values.name.trim()):Boolean(dirty||summaryEdit()||inlineEdit&&!idleInline());
  // 게시 can be pressed while there is something the team does not have yet: an unpublished procedure, saved
  // changes since the last publication, or edits it saves first.
  const canPublish=()=>!isNewProcedure()&&(!record?.published_version||record?.unpublished_changes===true||unsaved());
  const statusState=()=>unsaved()?'dirty':justPublished&&justPublished===key()?'published':'saved';
  const saveStatus=()=>isNewProcedure()?(savable()?'저장하면 미게시 목록에서 다시 열 수 있습니다.':'첫 작업을 입력하세요.'):({dirty:'저장하지 않은 변경 있음',published:'게시함 · 방금',saved:'저장됨'})[statusState()];
  const statusHTML=()=>statusState()==='published'?saveStatus()+b('업무에서 보기','view_in_work','class="ew-text"'):saveStatus();
  const authorTabs=()=>isNewProcedure()?{content:'업무 내용',try:'시험해 보기'}:canAuthor()?{content:'업무 내용',try:'시험해 보기',rules:'판정 단어',history:'게시 기록'}:{content:'업무 내용',rules:'판정 단어',history:'게시 기록'};
  const orderedNodes=()=>{const all=nodes(editor),map=new Map(all.map(n=>[n.id,n])),ordered=[];const walk=id=>{const n=map.get(id);if(!n||ordered.includes(n))return;ordered.push(n);(n.children || []).forEach(walk);};all.filter(n=>n.type==='p').forEach(n=>walk(n.id));return [...ordered,...all.filter(n=>!ordered.includes(n))];};
  const b=(label,action,attrs='')=>editor&&tab!=='tools'&&!canAuthor()&&['delete_node','move_up','move_down','input_add','input_edit','input_delete','summary_edit','edit_workflow','copy','skill_remove','pick_job_tool','job_tool_setup','save','validate','publish','unpublish','factory_settings','schedule_disable','judgment_add','judgment_edit','judgment_delete','suggestion_add','suggestion_edit'].includes(action)?'':`<button type="button" data-author-action="${esc(action)}" ${attrs}>${label}</button>`;
  const textInput=(name,label,value='',attrs='')=>`<label>${esc(label)}<input name="${esc(name)}" value="${esc(value)}" ${attrs}></label>`;
  const area=(name,label,value='',attrs='')=>`<label>${esc(label)}<textarea name="${esc(name)}" ${attrs}>${esc(value)}</textarea></label>`;
  const select=(name,label,value,options,attrs='')=>`<label>${esc(label)}<select name="${esc(name)}" ${attrs}>${Object.entries(options).map(([id,title])=>`<option value="${esc(id)}" ${id===String(value)?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
  const check=(name,label,value)=>`<label class="ew-author-inline"><input type="checkbox" name="${esc(name)}" ${value?'checked':''}>${esc(label)}</label>`;
  const optionList=values=>Object.fromEntries(values.map(item=>[item.id,item.name || item.id]));
  function stash() {if(tab!=='tools'&&editor)drafts.set(key(),{editor:clone(editor),revision,dirty,selectedNode,tab,factory,ruleNodeId,expandedStage,inlineEdit:inlineEdit?clone(inlineEdit):null});}
  function clearProposal(){pendingProposal=null;renderedProposal=null;}
  function accept(value,{discard=false}={}) {
    record=clone(value || {});const cached=!discard&&drafts.get(key());
    if(cached){editor=clone(cached.editor);revision=cached.revision;dirty=cached.dirty;selectedNode=cached.selectedNode;tab=cached.tab;factory=cached.factory;ruleNodeId=cached.ruleNodeId || '';expandedStage=cached.expandedStage || '';inlineEdit=cached.inlineEdit?clone(cached.inlineEdit):null;}
    else{editor=clone(definitionOf(value) || null);revision=revisionOf(value);dirty=false;selectedNode='';tab='content';factory='';ruleNodeId='';expandedStage='';inlineEdit=null;}
    if(!dirty){editor=clone(definitionOf(value) || null);revision=revisionOf(value);}
    tryRemember(record);
    if(selection.tab==='tools')tab='tools';
    applyCreatedDescription();
  }
  async function load(id=workflowId()) {
    const serial=++readSerial,context=key(),generation=epoch,site=selection.factory_id || '';loading=true;error='';paint();
    try{const result=await callbacks.read({system_id:selection.system_id || '',factory_id:site,workflow_id:id,include:'authoring'});if(generation!==epoch||serial!==readSerial||context!==key()||site!==(selection.factory_id || ''))return false;
      if(!result)return false;if(result.capabilities)state={...state,capabilities:result.capabilities};
      const selected=result.workflow || result.procedure || result.workflows?.find(item=>(item.id || item.workflow_id)===id) || result;
      accept(selected);paint();return true;
    }catch(reason){if(generation===epoch&&context===key()){error=reason.message || '절차를 읽지 못했습니다.';if([401,403,404].includes(reason.status)){record={...(record || {}),can_edit:false};clearProposal();}}return false;}
    finally{if(serial===readSerial){loading=false;paint();}}
  }
  function render(value={}) {
    // Capture the outgoing form before changing its actor, workflow or tab.
    const wasTools=tab==='tools';
    capture();
    const next=value.state || state,nextActor=next.actor_id || next.actor?.id || next.capabilities?.actor_id || actor;
    const nextLegacyMode=hasLegacyAuthoring(next);
    // A scope transition can temporarily omit operations. Hide old controls immediately;
    // retain the actor's private drafts until the next authoritative catalog arrives.
    const modeKnown=nextLegacyMode||next.confluence_guide===true||next.operations?.confluence_guide===true||
      next.operations?.legacy_tool_authoring===false||Boolean(validCatalog(next.operations?.api_catalog));
    if(actor&&nextActor!==actor||previousLegacyMode&&modeKnown&&!nextLegacyMode)reset();
    if(modeKnown)previousLegacyMode=nextLegacyMode;
    if(!next.capabilities?.is_admin&&(authoredTool||authoredImport||authoredCache.size)){error='';notice='';authoredTargetElement?.eesClose?.();authoredTargetElement=null;authoredWorkflows=null;authoredWorkflowError='';authoredWorkflowLoading=false;authoredTool=null;authoredImport=false;authoredCheck=null;authoredLatest=null;authoredCache.clear();authoredModal=null;authoredSaved=null;authoredTrialValues={};authoredTrialErrors={};authoredEvidence='';authoredTrialPending=false;authoredTrialUncertain=false;authoredSession++;}
    apiCatalog.reconcile(catalogFeature(),validCatalog(next.operations?.api_catalog));
    const oldScope=JSON.stringify([selection.system_id,selection.factory_id]);rememberAuthored();const oldKey=key(),oldProposalContext=proposalContextKey(),oldToolKey=toolKey(),oldHost=host;stash();stashTool();stashProcedure();state=next;scopeLoading=value.scope_loading===true;actor=nextActor;selection={...selection,...(value.selection || {})};host=value.host || host;
    // '게시함 · 방금' lasts until the next edit or save, or until the editor is left (another procedure, the work side).
    if(oldHost&&oldHost!==host)workFlowUnmount(oldHost);
    if(oldKey!==key()||oldHost&&host!==oldHost)justPublished='';if(oldToolKey!==toolKey()){restoreTool();restoreProcedure();}if(oldProposalContext!==proposalContextKey()){clearProposal();}
    // rememberAuthored() above uses the previous location. Detach on every
    // location change, including changes made while another menu is open.
    if(oldScope!==JSON.stringify([selection.system_id,selection.factory_id])){authoredTargetElement?.eesClose?.();authoredTargetElement=null;authoredTool=null;authoredImport=false;authoredModal=null;authoredSession++;authoredTrialPending=false;sharedToolId='';}
    if(oldKey!==key()){clearProposal();expandedStage='';inlineEdit=null;returnedJob='';jobMenu='';procedureInfoOpen=false;validationCheckedAt='';readSerial++;record=null;editor=null;dirty=false;selectedNode='';const candidate=[state.workflow,...allWorkflows()].find(item=>item&&(item.id || item.workflow_id)===workflowId());if(candidate&&definitionOf(candidate))accept(candidate);else if(workflowId())load();else if(drafts.has(key()))accept(null);}
    else if(state.workflow&&workflowId()===(state.workflow.id || state.workflow.workflow_id)){record=clone(state.workflow);tryRemember(record);if(!dirty)accept(state.workflow);}
    if(selection.tab==='tools'){
      if(tab!=='tools')stash();
      tab='tools';
    }else if(wasTools){
      tab=drafts.get(key())?.tab || 'content';
      authoredModal=null;authoredSession++;authoredTrialPending=false;
    }
    if((workflowId()||isNewProcedure())&&procedureStart){procedureStart=false;procedureSession++;stashProcedure();}
    if(tab==='try'&&!canAuthor())tab='content';
    if(tab==='try'&&editor&&!tryCurrent())loadTry({open:true});
    paint();
  }
  function validationTarget(value){
    const message=typeof value==='string'?value:value.message || '',explicit=typeof value==='object'?value:{};
    const node=nodes(editor).find(item=>item.id===explicit.node_id || message.startsWith(item.id+':') || message.startsWith(item.id+' ') || message.includes(item.name+':'));
    const tab=explicit.tab || (/판정|제안 규칙|송부|미승인/.test(message)?'rules':'content');
    return {message,node,tab};
  }
  function validationHTML(){
    const validation=record?.validation || record?.draft?.validation;if(!validation)return '<p class="ew-author-empty">저장한 절차의 작업 연결·입력·도구 권한을 검사합니다. PC 설치 성공 검사가 아닙니다. 저장한 뒤 메뉴의 내용 확인을 눌러 주세요. 확인 결과와 관계없이 게시할 수 있습니다.</p>';
    const errors=validation.errors || [],warnings=validation.warnings || [],checks=validation.checks || [],checkedAt=validation.checked_at || validationCheckedAt;
    const row=(value,index,kind)=>{const target=validationTarget(value),shown=target.node&&target.message.startsWith(target.node.id+':')?target.message.slice(target.node.id.length+1).trim():target.message;return `<div class="ew-author-validation-row"><span>${icon(kind==='errors'?'44a96':'3dae2')}<span>${target.node?`<small>${esc(target.node.name)}</small>`:''}${esc(shown)}</span></span>${b('열기','validation_open',`data-id="${kind}:${index}" class="ew-author-link"`)}</div>`;};
    return `<section class="ew-author-validation"><div class="ew-author-heading"><h2>내용 확인</h2><small>${esc(checkedAt?(workUI.time?.(checkedAt) || checkedAt):'저장본 r'+revision+' · 저장됨')} · 검사 ${errors.length+warnings.length+checks.length}개</small></div>${dirty || validation.revision!==revision?'<p class="ew-author-warning">내용이 바뀌었습니다. 저장한 뒤 다시 확인해 주세요.</p>':''}<details open><summary>실행 전 보완 ${errors.length}</summary>${errors.map((value,i)=>row(value,i,'errors')).join('')}</details><details open><summary>확인 권장 ${warnings.length}</summary>${warnings.map((value,i)=>row(value,i,'warnings')).join('')}</details><details open><summary>통과 ${checks.length}</summary>${checks.length?'<ul>'+checks.map(value=>'<li>'+esc(typeof value==='string'?value:value.message)+'</li>').join('')+'</ul>':'<p class="ew-author-muted">검사 서비스가 개별 통과 항목을 제공하지 않았습니다.</p>'}</details><p class="ew-author-validation-summary">${errors.length?'실행 전에 보완해 주세요. 게시는 가능합니다.':`확인 권장 ${warnings.length}건은 게시 뒤에도 고칠 수 있습니다.`}</p></section><p class="ew-author-muted">도구 미연결·송부 방식·미승인 CR 처리 미정은 게시를 막지 않습니다. 해당 작업의 실행·보내기·처리는 정할 때까지 막힙니다. 확인을 누를 때마다 저장한 내용을 다시 검사합니다.</p>`;
  }
  function procedureCreateReason(){if(!procedureName().trim())return '업무 절차 이름을 입력해 주세요.';if(procedureChoice==='blank'&&nameInUse(procedureName()))return '같은 이름의 절차가 있습니다. 다른 이름을 입력하세요.';if(procedureName().trim().length>160)return '업무 절차 이름은 160자 이내로 입력해 주세요.';if(procedureChoice!=='blank'&&!selectedProcedure())return '예시를 다시 고르거나 빈 절차로 시작해 주세요.';return '';}
  const procedureSummary=()=>procedureChoice==='blank'?'첫 작업을 적고 저장하세요.':'‘'+procedureName()+'’를 내 초안으로 복사합니다';
  function updateProcedureFooter(){
    const summary=host?.querySelector?.('[data-procedure-summary]'),reason=host?.querySelector?.('#ew-procedure-create-reason'),nextSummary=procedureSummary(),nextReason=procedureName().trim()?procedureCreateReason():'';
    if(summary&&summary.textContent!==nextSummary)summary.textContent=nextSummary;if(reason&&reason.textContent!==nextReason)reason.textContent=nextReason;
    const preview=host?.querySelector?.('.ew-register-start .preview-content50');
    if(preview)preview.innerHTML=procedureStartPreview();
    // A name's change event can run between a footer button's mousedown and
    // click. Keep that button mounted while updating its current validity.
    setBusy(busy);
  }
  function nameInUse(name){
    const match=value=>String(value||'').trim().toLowerCase()===name.trim().toLowerCase();
    return allWorkflows().some(item=>(!item.system_id||item.system_id===selection.system_id)&&
      [item.name,definitionOf(item)?.name,item.published?.name].some(match));
  }
  let previewFocus=null;
  function procedureStartPreview(){
    const title=procedureName().trim()||'업무 절차 이름';
    const description=procedureDescription()?.trim();
    const choice=procedureChoice==='blank';
    return `<div class="preview-title50"><h4>${esc(title)}</h4><small>${esc(categories[blankProcedureCategory])}</small>${description?`<p>${esc(description)}</p>`:''}</div>
      <section><h5>작업 순서</h5><p class="preview-hint50">${choice?'작성을 시작하면 첫 작업을 추가할 수 있습니다.':'복사한 초안에서 작업을 선택하고 연결을 확인할 수 있습니다.'}</p></section>`;
  }
  function procedurePreviewTarget(jobs){
    const selected=previewFocus?.scope===key()&&jobs.find(j=>j.id===previewFocus.id);
    return selected||jobs.find(j=>j.id===returnedJob)||
      jobs.find(j=>parentOf(j)===expandedStage&&j.api_binding)||
      jobs.find(j=>parentOf(j)===expandedStage)||jobs.find(j=>j.api_binding)||jobs[0];
  }
  function procedurePreview(jobs,job,numbers){
    if(!job)return workPreviewHTML('실행 미리보기','<p class="preview-hint50">작업을 추가하면 여기에서 확인할 수 있습니다.</p>');
    const position=jobs.indexOf(job),binding=job.api_binding;
    const op=binding&&catalogFeature()?.apis?.find(o=>o.id===binding.operation_id&&o.version===binding.version&&o.can_use!==false);
    const sourceName=id=>{
      const source=jobs.find(j=>j.id===id);
      return source&&numbers.get(id)+' '+source.name;
    };
    const step=(delta,caption)=>b(delta<0?'‹':'›','preview_job',`data-id="${esc(jobs[position+delta]?.id||'')}" aria-label="${caption}" ${jobs[position+delta]?'':'disabled'}`);
    const controls=`<div class="stepper50">${step(-1,'이전 작업 미리보기')}<span>${position+1} / ${jobs.length}</span>${step(1,'다음 작업 미리보기')}</div>`;
    return workPreviewHTML('실행 미리보기',workPreviewCard({operation:op,job,sourceName}),controls);
  }
  function showProcedurePreview(target){
    const job=apiJobs(orderedNodes()).find(j=>j.id===target.dataset.id);
    if(!job)return;
    previewFocus={scope:key(),id:job.id};
    const direction=target.getAttribute?.('aria-label'),step=target.closest?.('.stepper50');
    if(!inlineEdit&&step)expandedStage=parentOf(job);
    paint();
    const box=host?.querySelector?.('.ew-sequence .preview50');
    if(!box)return;
    box.open=true;
    const row=Array.from(host.querySelectorAll('[data-author-action=preview_job]')).find(el=>el.dataset.id===job.id);
    const next=step&&Array.from(box.querySelectorAll('button')).find(el=>!el.disabled&&el.getAttribute('aria-label')===direction);
    (next||step&&box.querySelector('summary')||row)?.focus({preventScroll:true});
    if(getComputedStyle(box).position!=='sticky')box.scrollIntoView({block:'nearest'});
    else if(step)row?.scrollIntoView({block:'nearest'});
  }


  function procedureCreateHTML(){
    const scope=procedureScopes[procedureChoice]||{factoryName:factories().find(item=>item.id===selection.factory_id)?.name||'전체 공장',system:selection.system_id||'시스템 미지정'};
    const alternatives=[
      procedureExamples().length?b('예시 불러오기','start_example','class="ew-author-link"'):'',
      allWorkflows().some(canCopyProcedure)?b('기존 절차 복사','start_copy','class="ew-author-link"'):''
    ].filter(Boolean).join('');
    return `<section class="ew-register-start" aria-labelledby="ew-new-title"><h3 id="ew-new-title">새 업무 절차</h3>
      <div class="pair-grid50"><form id="ew-procedure-create" class="ew-workflow-create">
        <p class="ew-scope-chip-row"><span class="ew-scope-chip">${esc(scope.factoryName)} · ${esc(scope.system)}</span></p>
        <div class="ew-author-fields">
          <label><span class="ew-job-field-label">업무 절차 이름 <small class="ew-job-field-required">필수</small></span>
            <input id="ew-procedure-name" name="name" value="${esc(procedureName())}" required maxlength="160" autocomplete="off" placeholder="예) 주간 설비 점검" aria-describedby="ew-procedure-create-reason"></label>
          ${select('category','업무 분류',blankProcedureCategory,categories,'id="ew-procedure-category"')}
          <div id="ew-procedure-create-reason" role="alert">${esc(procedureName().trim()?procedureCreateReason():'')}</div>
          <details class="ew-procedure-description"${procedureDescription()?' open':''}><summary>업무 목적 입력 (선택)</summary><textarea id="ew-procedure-description" name="description" aria-label="업무 목적" rows="2" placeholder="예) 매주 설비 상태와 이상 여부를 확인합니다.">${esc(procedureDescription())}</textarea></details>
        </div>
        ${alternatives?`<div class="ew-start-alternatives">기존 내용을 활용하려면 ${alternatives}</div>`:''}
        <div class="ew-procedure-create-actions">${b('취소','procedure_cancel')}${b('작성 시작','procedure_create',`data-mutation class="ew-primary" ${procedureCreateReason()?'disabled':''}`)}</div>
      </form>${workPreviewHTML('실행 미리보기',procedureStartPreview())}</div></section>`;
  }
  async function chooseExisting(example){
    const choices=example?procedureExamples():allWorkflows().filter(canCopyProcedure);
    if(!choices.length||!procedureStart||busy)return;
    const choicesById=Object.fromEntries(choices.map(item=>[item.id||item.workflow_id,item.name||definitionOf(item)?.name]));
    const answer=await formDialog(example?'예시 불러오기':'기존 절차 복사',
      select('source','업무 절차',Object.keys(choicesById)[0],choicesById)+
      textInput('name','새 업무 절차 이름',procedureName(),'maxlength="160" placeholder="비워 두면 원래 이름에 복사를 붙입니다."')+
      '<p>선택한 내용을 미게시 절차로 복사해 저장합니다. 실행 기록과 게시 기록은 복사하지 않습니다.</p>','복사해 저장');
    if(!answer||!procedureStart||!Object.hasOwn(choicesById,answer.source))return;
    const name=answer.name.trim()||(choicesById[answer.source].slice(0,156)+' 복사');
    if(nameInUse(name)){error='이미 있는 이름입니다. 복사할 이름을 바꿔 주세요.';paint();return;}
    const result=example?await command(actions.create,{name,template_id:answer.source},{revision:0}):await copyListProcedure(answer.source,name);
    if(result)closeStart();
  }
  function scopeGuideTemplate(){
    if(!guideEnabled()||scopeLoading||procedureStart||search||!canAuthor())return null;
    if(allWorkflows().some(workflow=>workflow.id==='guide-confluence-documents'))return null;
    if(!capability().is_admin&&!capability().managed_systems?.includes(selection.system_id))return null;
    return procedureExamples().find(item=>item.id==='confluence_documents');
  }
  function procedureStartHTML(){return listHTML();}
  const workflowSystemName=()=>record?.system_id||editor?.system_id||selection.system_id||'시스템 미지정';
  const listStates={all:'전체',draft:'미게시',changed:'수정본 저장됨',published:'게시 완료'};
  let listCategory='',listFilter='all',listScope='',filterNotice=false;
  const listId=item=>item.id||item.workflow_id;
  const listState=item=>!item.published_version?'draft':item.unpublished_changes?'changed':'published';
  const listName=item=>definitionOf(item)?.name||item.name||'';
  const listKind=item=>definitionOf(item)?.category||item.category||'ops';
  const listDescription=item=>definitionOf(item)?.description||item.description||'';
  const listMatches=item=>[listName(item),listDescription(item),categories[listKind(item)],item.published?.name,item.published?.description]
    .join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  function resetProcedureFilters(){
    search='';listCategory='';listFilter='all';filterNotice=false;listScope=toolKey();
  }
  // A saved edit can change the name, category or publication state. Keep filters that still match.
  function revealProcedure(item){
    if(!item||listScope!==toolKey())return;
    if(!listMatches(item)){search='';filterNotice=true;}
    if(listCategory&&listCategory!==listKind(item)){listCategory='';filterNotice=true;}
    if(listFilter!=='all'&&listFilter!==listState(item)){listFilter='all';filterNotice=true;}
  }
  const canCopyProcedure=item=>Boolean(item&&canAuthor()&&(item.can_edit??item.can_manage??true)&&(!item.system_id||!selection.system_id||item.system_id===selection.system_id));
  async function copyListProcedure(id,name){
    const source=allWorkflows().find(item=>listId(item)===id);
    if(!canCopyProcedure(source)||workflowId()||isNewProcedure()||busy||scopeLoading)return null;
    if(!name){
      const answer=await formDialog('절차 복사',textInput('name','업무 절차 이름',listName(source).slice(0,156)+' 복사','required maxlength="160" autocomplete="off"')+
        '<p class="ew-author-muted">저장된 내용만 복사합니다. 게시 기록과 실행 기록, 자동 실행 예약은 복사하지 않습니다.</p>','복사해 저장');
      name=answer?.name;
    }
    if(!name?.trim()||workflowId()||isNewProcedure()||!canCopyProcedure(allWorkflows().find(item=>listId(item)===id)))return null;
    if(nameInUse(name)){error='이미 있는 이름입니다. 복사할 이름을 바꿔 주세요.';paint();return null;}
    return command(actions.copy,{workflow_id:id,system_id:source.system_id||selection.system_id,name:name.trim()},{revision:revisionOf(source)});
  }
  // The workspace already includes the visible published snapshots. Never substitute the current draft.
  function listVersionHTML(version){
    const definition=version.definition,items=nodes(definition),byId=new Map(items.map(node=>[node.id,node]));
    const children=parent=>(parent?.children||[]).map(id=>byId.get(id)).filter(Boolean);
    const stages=children(items.find(node=>node.type==='p'));
    return `<details><summary>게시 v${esc(version.version)} · ${esc(definition?.name||'')} ${esc(workUI.time?.(version.published_at)||'')}</summary>
      ${definition?.description?`<p>${esc(definition.description)}</p>`:''}
      ${stages.map(stage=>`<strong>${esc(stage.name)}</strong><ol>${children(stage).map(job=>`<li>${esc(job.name)}</li>`).join('')}</ol>`).join('')||'<p>표시할 단계가 없습니다.</p>'}</details>`;
  }
  async function listMore(id){
    const item=allWorkflows().find(row=>listId(row)===id);
    if(!item||workflowId()||isNewProcedure()||busy||procedureStart)return;
    const versions=item.versions||[],source=key(),generation=epoch;
    const copy=await dialog({title:'업무 절차 관리',html:`<div class="ew-list-versions"><strong>${esc(listName(item))}</strong>
      <h3>게시 기록</h3>${versions.map(listVersionHTML).join('')||'<p>아직 게시한 기록이 없습니다.</p>'}</div>`,
      confirmLabel:canCopyProcedure(item)?'절차 복사':''});
    if(copy&&source===key()&&generation===epoch&&!procedureStart)await copyListProcedure(id);
  }
  function procedureListEvent(event){
    const target=event.target;
    if(event.type==='change'&&target.id==='ew-author-category'){
      listCategory=target.value;filterNotice=false;paint();
      return {handled:true,preventDefault:false};
    }
    if(event.type==='input'&&target.id==='ew-author-search')filterNotice=false;
    if(event.type!=='click')return;
    const button=target.closest?.('[data-author-action]'),action=button?.dataset.authorAction;
    if(!button||button.disabled)return;
    if(action==='list_more'){
      listMore(button.dataset.id).catch(reason=>{error=reason.message;paint();});
    }else if(action==='list_filter'||action==='list_reset'){
      if(action==='list_reset'){resetProcedureFilters();focusRequest={field:'#ew-author-search'};}
      else{listFilter=button.dataset.id;filterNotice=false;}
      paint();
    }else return;
    return {handled:true,preventDefault:true};
  }
  function listHTML(){
    if(listScope!==toolKey())resetProcedureFilters();
    const all=allWorkflows(),beside=listBeside(),creating=procedureStart&&procedureChoice==='blank';
    const matches=all.filter(item=>(!listCategory||listKind(item)===listCategory)&&listMatches(item));
    const rows=matches.filter(item=>listFilter==='all'||listState(item)===listFilter);
    const filtered=search||listCategory||listFilter!=='all';
    const count=scopeLoading?'':filtered?`${all.length}개 중 ${rows.length}개`:`${rows.length}개`;
    const filters=Object.entries(listStates).map(([id,label])=>{
      const n=id==='all'?matches.length:matches.filter(item=>listState(item)===id).length;
      return b(label+(scopeLoading?'':` <small>${n}</small>`),'list_filter',`data-id="${id}" aria-pressed="${listFilter===id}"`);
    }).join('');
    const row=item=>{
      const definition=definitionOf(item),items=definition?nodes(definition):null;
      const stages=items?items.filter(node=>node.type==='t').length:null,jobs=items?items.filter(node=>node.type==='j').length:null;
      const id=listId(item),name=esc(listName(item)),description=listDescription(item),kind=listKind(item),state=listState(item);
      const label=!canCopyProcedure(item)?'보기':state==='draft'?'이어서 작성':'수정';
      const open=b(`<span class="ew-author-row-main"><strong>${name}</strong>${description?`<small>${esc(description)}</small>`:''}</span><span class="ew-list-cell">${esc(categories[kind]||kind)}</span><span class="ew-list-cell">${stages!==null?'단계 '+stages+' · 작업 '+jobs:''}</span><span class="ew-author-tag" data-state="${state}">${listStates[state]}</span>${beside?'':`<span class="ew-list-edit">${label}</span>`}`,'open',`data-id="${esc(id)}"${item.system_id?` data-system-id="${esc(item.system_id)}"`:''}${workflowId()&&id===workflowId()?' aria-current="true"':''}`);
      if(beside)return open;
      const more=canCopyProcedure(item)||item.versions?.length?b(icon('a953c'),'list_more',`data-id="${esc(id)}" aria-label="${name} 더보기" aria-haspopup="dialog"${creating?' disabled':''}`):'';
      return `${open}<div class="ew-list-actions">${more}</div>`;
    };
    const headings=beside?['이름','분류','구성','게시','']:['업무 절차 이름','업무 분류','구성','상태','관리'];
    const list=scopeLoading?'<p role="status" class="ew-author-muted" data-ees-scope-loading="panel">받는 중</p>'
      :`<div class="ew-author-list">${rows.length?`<div class="ew-list-thead" aria-hidden="true">${headings.map(text=>`<span>${text}</span>`).join('')}</div>`:''}${rows.map(row).join('')}</div>`;
    const empty=!scopeLoading&&!rows.length?(filtered?`<div class="ew-author-empty">일치하는 업무 절차가 없습니다. ${b('전체 보기','list_reset','class="ew-author-link"')}</div>`:'<div class="ew-author-empty">아직 업무 절차가 없습니다.</div>'):'';
    return `<section class="ew-reg-catalog"><div class="ew-list-toolbar">
      ${beside?'':'<div class="ew-reg-heading"><h1>업무 절차</h1><p>업무 순서를 작성하고 팀에 게시하세요.</p></div>'}
      <div class="ew-reg-filters" role="group" aria-label="게시 상태">${filters}</div>
      <div class="ew-reg-query"><select id="ew-author-category" aria-label="업무 분류">${Object.entries({'':'모든 분류',...categories}).map(([id,label])=>`<option value="${id}"${listCategory===id?' selected':''}>${label}</option>`).join('')}</select>
      <input id="ew-author-search" type="search" aria-label="업무 절차 검색" value="${esc(search)}" placeholder="절차 이름 또는 목적 검색"></div>
      <h2 class="ew-list-count">${count}</h2>${canAuthor()&&!creating?b(icon('9ce50')+'새 업무 절차','create','class="ew-new-workflow ew-primary"'):''}</div>
      ${creating?procedureCreateHTML():''}${filterNotice?'<p role="status" class="ew-author-note">저장한 절차가 보이도록 검색 조건을 조정했습니다.</p>':''}${list}${empty}${scopeGuideTemplate()?b('가이드로 시작','guide_create','class="ew-author-link"'):''}</section>`;
  }
  function isJobDetail(){return tab==='content'&&Boolean(editor&&nodes(editor).some(node=>node.id===selectedNode&&node.type==='j'));}

  function breadcrumb(label,title,action){
    return `<nav class="ew-author-breadcrumb" aria-label="현재 위치">${b(esc(label),action,'class="ew-author-back"')}<span aria-hidden="true">›</span><span>${esc(title)}</span></nav>`;
  }
  function publicationBadge(){
    return `<span class="ew-author-tag" data-state="${record?.published_version?'published':'draft'}">${record?.published_version?'게시':'미게시'}</span>`;
  }
  // Every procedure opens in the editing screen. Its name, category and purpose fields are folded into one line
  // until '절차 정보 수정' opens them; a procedure opens with them folded.
  let procedureInfoOpen=false;
  // A tool job's connection is read once (workApiPicker.describe) for its row, the count on its stage and its card:
  //   'unconnected'  no tool yet          'review'  the tool is not among those this account may see
  //   'gone'         a job it took a value from is no longer in the procedure
  const toolStateLabels={unconnected:'도구 연결 전',review:'도구 확인 필요',gone:'입력 확인 필요'};
  function toolStatus(job,orderedJobs){
    if(job.mode!=='tool')return {state:''};
    if(!jobConnected(job))return {state:'unconnected'};
    return (job.api_binding&&catalogFeature()?workApiPicker.describe(job,catalogFeature(),orderedJobs):null)||{state:''};
  }
  const toolChipHTML=state=>toolStateLabels[state]?`<small class="ew-author-tag" data-tool-state="${state}">${toolStateLabels[state]}</small>`:'';
  // Which job a tool job takes its result from: said on its row, set apart from the line before it.
  function toolSourceHTML(status){
    if(status.state==='gone')return ' <span class="ew-job-from" data-from="gone">결과를 받던 작업이 없어짐</span>';
    const first=status.sources?.[0];if(!first)return '';
    return ` <span class="ew-job-from" data-from="${first.later?'later':'earlier'}">${first.later?'뒤':'앞'} 작업 ‘${esc(first.name)}’${status.sources.length>1?' 외 '+(status.sources.length-1)+'개':''} 결과 사용</span>`;
  }
  // The tool of a job on its page: one card. What goes in (and where each value comes from) and what comes back are
  // shown; the address and a result example open under 상세 보기.
  function toolCardHTML(node,status,action){
    if(status.state==='unconnected'||status.state==='review')return `<div class="ew-tool-card" data-tool-state="${status.state}"><p class="ew-tool-card-name">${toolChipHTML(status.state)}</p>${action}${status.state==='review'?'<p class="ew-tool-card-purpose">연결한 도구의 현재 사용 권한을 확인해 주세요.</p>':''}</div>`;
    const gone=status.state==='gone',aloud=text=>`<span class="ew-visually-hidden">${text}</span>`;
    const inputs=status.inputs.map(input=>`<span><b>${esc(input.label)}</b>${aloud(': ')}<span${input.gone?' data-from="gone"':''}>${esc(input.text)}</span>${aloud('. ')}</span>`).join('');
    const io=inputs||status.outputs.length?`<dl class="ew-tool-card-io">${inputs?`<dt>입력</dt><dd>${inputs}</dd>`:''}${status.outputs.length?`<dt>받는 결과</dt><dd>${esc(status.outputs.join(', '))}</dd>`:''}</dl>`:'';
    return `<div class="ew-tool-card"${gone?' data-input-state="gone"':''}><p class="ew-tool-card-name"><span>${esc(status.name)}</span><small>${esc(status.service)}</small>${gone?toolChipHTML('gone'):''}</p>${action}${status.purpose?`<p class="ew-tool-card-purpose">${esc(status.purpose)}</p>`:''}${io}<details${jobPanel(node).tool?' open':''}><summary>상세 보기</summary><dl><dt>주소</dt><dd>${esc(status.address)}</dd>${status.example?`<dt>결과 예시</dt><dd>${b('예시 보기','job_api_example',`data-id="${esc(node.id)}"`)}</dd>`:''}</dl></details></div>`;
  }
  function definitionHeader(){
    const title=editor?.name || record?.name || '업무 절차';
    const published=Boolean(record?.published_version);
    return `${isJobDetail()||listBeside()?'':`<nav class="ew-author-breadcrumb" aria-label="현재 위치">${b(icon('9acc8')+'업무 절차 목록','list','class="ew-author-back"')}</nav>`}<div class="ew-author-definition-head"><div class="ew-author-heading"><h2>${esc(title)}</h2>${publicationBadge()}${canAuthor()?`<details class="ew-procedure-menu"><summary aria-label="업무 절차 메뉴">${icon('cb8e2')}</summary><div>${b('업무 절차 정보·분류 수정','edit_workflow','class="ew-author-link"')}${isNewProcedure()?'':b('다른 이름으로 저장','copy','class="ew-author-link"')}${b('내용 확인','validate',`class="ew-author-link" data-mutation ${unsaved()?'disabled':''}`)}${published?b('게시 내림','unpublish','class="ew-author-link" data-mutation'):''}</div></details>`:''}</div><p class="ew-author-muted">${esc(workflowSystemName())}${published?' · 게시 v'+esc(record.published_version)+(record.unpublished_changes===true?' · 게시 안 한 변경 있음':''):''}</p></div><nav class="ew-author-tabs" role="tablist" aria-label="업무 절차 편집">${Object.entries(authorTabs()).map(([id,label])=>b(label,'tab',`data-tab="${id}" role="tab" aria-selected="${tab===id}" tabindex="${tab===id?'0':'-1'}"`)).join('')}</nav>`;
  }
  function procedureInfoHTML(){
    const category=editor.category || 'ops';
    if(!canAuthor())return `<section class="ew-content-overview"><p>업무 분류 · ${esc(Object.hasOwn(categories,category)?categories[category]:categories.ops)}</p><p class="ew-content-purpose">${esc(editor.description || '업무 목적 없음')}</p></section>`;
    const edit=summaryEdit();
    if(edit&&!edit.overview)return `<section class="ew-content-overview">${summaryEditorHTML()}</section>`;
    const values=edit?.values || editor,purpose=String(values.description || '').trim();
    // the line says the category and the purpose as they will be saved; the name is the title above
    const brief=`<p class="ew-procedure-brief"><span><span class="ew-visually-hidden">업무 분류 </span>${esc(Object.hasOwn(categories,values.category)?categories[values.category]:categories.ops)}</span><span data-empty="${!purpose}">${purpose?'<span class="ew-visually-hidden">업무 목적 </span>'+esc(purpose):'업무 목적 없음'}</span>${b('절차 정보 수정','info_toggle','class="ew-author-link" aria-expanded="false"')}</p>`;
    return `<section class="ew-content-overview" data-info-open="${procedureInfoOpen}">${brief}<form class="ew-procedure-info" id="ew-procedure-info">
      ${textInput('overview_name','업무 절차 이름',values.name,'required maxlength="160"')}
      ${select('overview_category','업무 분류',values.category || 'ops',categories,'id="ew-overview-category"')}
      <label class="ew-procedure-description">업무 목적<textarea name="overview_description" rows="2">${esc(values.description || '')}</textarea></label>
    </form>${procedureInfoOpen?b('접기','info_toggle','class="ew-author-link ew-procedure-brief-close" aria-expanded="true" aria-label="절차 정보 접기"'):''}</section>`;
  }
  function ensureSummaryEdit(){
    if(!summaryEdit())summaryEdits.set(key(),{section:'business',overview:true,revision,values:{name:editor.name||'',category:editor.category||'ops',description:editor.description||'',execution_scope:editor.execution_scope||''}});
    return summaryEdit();
  }
  function summaryEditorHTML(){
    const value=summaryEdit()?.values || {};
    const fields='<div class="ew-summary-fields">'+textInput('name','절차 이름',value.name,'required maxlength="160"')+select('category','분류',value.category,categories)+select('execution_scope','수행 범위',value.execution_scope,{'':'나중에 정하기',factory:'공장별 수행',system:'시스템 공통 수행'})+area('description','목적',value.description,'rows="3" placeholder="예: 개인 PC에서 EES Workflow 개발 환경을 준비합니다."')+'</div><p>분류 변경은 같은 시스템 안에서 목록 위치만 바꿉니다.</p>';
    return '<form id="ew-summary-editor" class="ew-summary-editor" aria-label="무슨 업무 직접 편집">'+fields+'<p>적용: 저장 전 초안에 반영 · 취소: 이 편집만 버림</p><div class="ew-summary-actions">'+b('취소','summary_cancel')+b('적용','summary_apply','class="ew-primary" data-mutation')+'</div></form>';
  }
  function captureSummary(){
    const form=host?.querySelector?.('#ew-summary-editor') || host?.querySelector?.('#ew-procedure-info');
    if(!form||!editor||!canAuthor())return;
    const values=new FormData(form);
    let edit=summaryEdit();
    if(!edit){
      const category=values.get('overview_category'), currentCategory=Object.hasOwn(categories,editor.category)?editor.category:'ops';
      const changed=['name','description'].some(field=>values.has('overview_'+field)&&values.get('overview_'+field)!==(editor[field] || '')) ||
        Object.hasOwn(categories,category)&&category!==currentCategory;
      if(!changed)return;
      edit=ensureSummaryEdit();
    }
    for(const [name,value] of values.entries()){
      const field=edit.overview?name.replace(/^overview_/,''):name;
      if(field==='category'&&(!Object.hasOwn(categories,value)||
        edit.overview&&value==='ops'&&edit.values.category&&!Object.hasOwn(categories,edit.values.category)))continue;
      if(Object.hasOwn(edit.values,field))edit.values[field]=String(value);
    }
  }
  function openSummary(section){
    if(section!=='business')return;
    const previous=summaryEdit(),edit=ensureSummaryEdit();
    if(previous?.overview)edit.beforeDetail=clone(previous.values);
    edit.overview=false;
    tab='content';selectedNode='';paint();host?.querySelector?.('#ew-summary-editor input:not([type=hidden]),#ew-summary-editor select')?.focus?.();
  }
  function applySummary(){
    const edit=summaryEdit();if(!edit||!canAuthor())return;
    let form=host?.querySelector?.(edit.overview?'#ew-procedure-info':'#ew-summary-editor');
    if(edit.overview&&!procedureInfoOpen&&(form?.checkValidity&&!form.checkValidity()||!edit.values.name?.trim())){procedureInfoOpen=true;paint();form=host?.querySelector?.('#ew-procedure-info');}
    if(form?.reportValidity&&!form.reportValidity())return;
    if(edit.revision!==revision){error='저장 버전이 바뀌었습니다. 입력은 유지했습니다. 최신 저장본과 비교한 뒤 다시 편집해 주세요.';paint();return;}
    const value=edit.values,before=JSON.stringify(editor);
    if(!value.name?.trim()){error='절차 이름을 입력해 주세요.';paint();return;}
    editor.name=value.name.trim();
    if(!edit.overview||value.category!==(editor.category || 'ops'))editor.category=value.category;
    if(!edit.overview||value.description!==(editor.description || ''))editor.description=value.description;
    if(!edit.overview){
      if(value.execution_scope)editor.execution_scope=value.execution_scope;
      else delete editor.execution_scope;
    }
    summaryEdits.delete(key());if(before!==JSON.stringify(editor)){dirty=true;}
    notice='저장 전 초안에 적용했습니다. 다른 항목을 작성한 뒤 저장을 눌러 주세요.';stash();paint();
    if(!edit.overview)host?.querySelector?.('.ew-procedure-menu > summary')?.focus?.({preventScroll:true});
  }
  function captureToolCard(){const more=host?.querySelector?.('.ew-tool-card>details'),node=more&&editor&&nodes(editor).find(item=>item.id===selectedNode&&item.type==='j');if(node)jobPanel(node).tool=Boolean(more.open);}
  // A reorder changes only a stage's child IDs. Never rebuild an existing job from its name.
  const sequenceHistory=new WeakMap();
  const parentOf=node=>node?.parent_id || node?.parent;
  const simpleSequence=stages=>stages.length===1&&stages[0].name==='작업 순서'&&!stages[0].description&&!stages[0].instructions&&!stages[0].inputs?.length;
  function sequenceUndo(){
    const history=sequenceHistory.get(editor);
    return history?.revision===revision&&history.after===JSON.stringify(editor)?history:null;
  }
  function rememberSequence(){
    const history=sequenceUndo() || {revision,steps:[]};
    history.steps.push({definition:clone(editor),dirty,expandedStage});
    if(history.steps.length>12)history.steps.shift();
    return ()=>{history.after=JSON.stringify(editor);sequenceHistory.set(editor,history);};
  }
  function sequenceNode(type,parent,name){
    return {id:(type==='t'?'stage-':'job-')+workUI.newId(),type,parent,name,description:'',instructions:'',children:[],mode:'human',inputs:[],result_block:'human_confirm',deps:[],human_confirmation:true,completion:{rule:''}};
  }
  function appendChild(owner,node){
    putNode(editor,node);
    (owner.children ||= []).push(node.id);
    dirty=true;
  }
  function captureInline(){
    const form=host?.querySelector?.('#ew-stage-editor');
    if(!inlineEdit||!form)return;
    const values=new FormData(form);
    for(const name of ['name','description'])if(values.has(name))inlineEdit.values[name]=String(values.get(name));
    if(inlineEdit.kind!=='add_job')return;
    // Update counts without replacing the input in the middle of Korean composition.
    const stage=form.closest?.('[data-stage-id]'),count=stage?.querySelector?.('[data-sequence-count]');
    if(!count)return;
    const pending=inlineEdit.values.name.trim()!=='',total=Number(count.dataset.sequenceCount)+Number(pending);
    const label=total?'작업 '+total+'개':'';
    if(count.textContent!==label)count.textContent=label;
    const order=stage.querySelector('[data-author-action=sequence_order]');
    if(order)order.hidden=total<2;
    const number=form.querySelector('[data-next-job]');
    if(number)number.textContent=pending?String(total):'';
  }
  function sequenceInputHTML(edit,conflict,nameError){
    const stage=nodes(editor).find(item=>item.id===edit.parent),n=stage?.children?.length || 0;
    const placeholder=n&&edit.auto?'다음 작업 이름':stage?.name==='작업 순서'?'예) 서버 접속 확인':'작업 이름 · 예: 설비 외관 확인';
    const warning=conflict || (edit.blocked?'편집 중인 항목을 먼저 적용하거나 취소해 주세요.':'');
    const cancel=conflict||edit.blocked?b('취소','inline_cancel'):'';
    return `<form id="ew-stage-editor" class="ew-stage-editor ew-add-row ew-sequence-entry" novalidate aria-label="새 작업 이름">${warning?`<p id="ew-stage-inline-warning" class="ew-inline-error" role="alert">${esc(warning)}</p>`:''}
      ${!n?'<label for="ew-new-job">할 일을 한 줄에 하나씩 적어 주세요.</label>':`<span class="ew-sequence-no" data-next-job aria-hidden="true">${edit.values.name.trim()?n+1:''}</span>`}
      <input id="ew-new-job" name="name" value="${esc(edit.values.name)}" required maxlength="160" autocomplete="off" aria-label="새 작업 이름" placeholder="${placeholder}"${nameError?' aria-invalid="true" aria-describedby="ew-stage-name-error"':!n&&!conflict?' aria-describedby="ew-first-job-hint"':''}>
      ${conflict?'':b(icon('9ce50')+'작업 추가','inline_apply','data-mutation title="작업 추가 (Enter)"')+`<span class="ew-sequence-paste">${b('여러 줄 붙여넣기','sequence_paste','class="ew-author-link" data-mutation')}</span>`}${cancel}
      ${nameError?`<p id="ew-stage-name-error" class="ew-inline-error" role="alert">${esc(nameError)}</p>`:''}
      ${!n&&!conflict?'<small id="ew-first-job-hint">더 적으려면 ‘작업 추가’를, 다 적었으면 ‘저장’을 누르세요.</small>':''}
    </form>`;
  }
  function pasteSequence(event){
    const text=event.clipboardData?.getData('text/plain') || '';
    if(!/[\r\n]/.test(text)||!canAuthor())return;
    event.preventDefault();
    if(busy||inlineConflict())return;
    const {value,selectionStart:start,selectionEnd:end}=event.target;
    const separator=start===end&&start===value.length&&start?'\n':'';
    handleAction('sequence_paste',{dataset:{},lines:value.slice(0,start)+separator+text+value.slice(end)});
  }
  function mountSequenceOrder(element,list){
    const rows=element.querySelector('[data-order-rows]'),message=element.querySelector('[data-order-notice]');
    function draw(){
      rows.innerHTML=list.map(({name},index)=>{
        const move=(step,label)=>`<button type="button" data-order-index="${index}" data-order-step="${step}" aria-label="${esc(name)} ${label}"${!list[index+step]?' disabled':''}>${label}</button>`;
        return `<li><span>${index+1}</span><strong>${esc(name)}</strong>${move(-1,'위로')}${move(1,'아래로')}</li>`;
      }).join('');
    }
    function move(event){
      const button=event.target.closest('[data-order-step]');
      if(!button||button.disabled)return;
      const i=Number(button.dataset.orderIndex),step=Number(button.dataset.orderStep),to=i+step;
      [list[i],list[to]]=[list[to],list[i]];
      draw();
      const direction=list[to+step]?step:-step;
      rows.querySelector(`[data-order-index="${to}"][data-order-step="${direction}"]`).focus();
      message.textContent=list[to].name+' 작업을 '+(to+1)+'번째로 옮겼습니다.';
    }
    draw();element.addEventListener('click',move);
    return ()=>element.removeEventListener('click',move);
  }
  async function sequenceAction(action,target){
    if(!editor||!canAuthor()||busy||loading||tab!=='content'||selectedNode)return;
    if(inlineEdit&&(inlineEdit.kind!=='add_job'||inlineConflict())){leaveInline(action);return;}
    const all=nodes(editor),node=all.find(item=>item.id===target.dataset.id),pending=inlineEdit?.values.name.trim()||'';
    // A same-revision refresh can replace the draft with an identical copy during a dialog.
    const previous=JSON.stringify(editor);
    const live=id=>nodes(editor).find(item=>item.id===id);
    const current=()=>previous===JSON.stringify(editor)&&tab==='content'&&canAuthor()&&!busy&&!loading;
    const resume=()=>host?.querySelector?.('#ew-new-job')?.focus?.({preventScroll:true});
    if(action==='sequence_undo'){
      const history=sequenceUndo();
      if(!history)return;
      if(pending){leaveInline(action);return;}
      const step=history.steps.pop();
      editor=step.definition;dirty=step.dirty;expandedStage=step.expandedStage;
      if(history.steps.length){history.after=JSON.stringify(editor);sequenceHistory.set(editor,history);}
      moveAnnouncement='마지막 편집을 되돌렸습니다.';
    }else if(action==='sequence_paste'){
      const stage=all.find(item=>item.id===inlineEdit?.parent&&item.type==='t');
      if(!stage)return;
      const split=text=>text.split(/\r\n?|\n/).map(line=>line.trim()).filter(Boolean);
      const value=await formDialog('여러 작업 한 번에 추가',`<label class="ew-sequence-lines">작업 목록<small>엑셀 한 열이나 메모에서 한 줄에 한 작업씩 붙여넣으세요.</small><textarea name="lines" rows="7" required placeholder="서버 접속 확인&#10;디스크 여유 공간 확인&#10;오류 로그 확인">${esc(target.lines??inlineEdit.values.name)}</textarea></label>`,'작업 추가',element=>{
        const field=element.querySelector('textarea');
        const check=()=>{const lines=split(field.value);field.setCustomValidity(!lines.length||lines.some(line=>line.length>160)?'작업 이름을 한 줄에 하나씩 160자 이내로 입력하세요.':all.length+lines.length>250?'이 절차에 추가할 수 있는 작업은 '+(250-all.length)+'개입니다.':'');};
        field.addEventListener('input',check);check();
      },resume);
      if(!value||!current())return;
      const names=split(value.lines),destination=live(stage.id),finish=rememberSequence();
      for(const name of names)appendChild(destination,sequenceNode('j',stage.id,name));
      expandedStage=stage.id;finish();moveAnnouncement=names.length+'개 작업을 추가했습니다.';
    }else if(action==='sequence_order'&&node?.type==='t'){
      const last=pending&&inlineEdit?.parent===node.id?sequenceNode('j',node.id,pending):null;
      if(pending&&!last){leaveInline(action);return;}
      if(last&&all.length>=250){error='절차와 단계, 작업을 합쳐 250개까지 등록할 수 있습니다.';paint();return;}
      const list=(node.children || []).map(id=>all.find(item=>item.type==='j'&&item.id===id));
      if(list.some(item=>!item)){error='단계의 작업 연결을 먼저 확인해 주세요.';paint();return;}
      if(last)list.push(last);
      if(list.length<2)return;
      const before=list.slice();
      const apply=await formDialog('작업 순서 변경','<p>‘위로’와 ‘아래로’를 눌러 작업을 옮기세요.</p><ol data-order-rows></ol><p data-order-notice role="status"></p>','순서 적용',element=>mountSequenceOrder(element,list));
      if(!apply||!current()||list.every((item,i)=>item===before[i]))return;
      // The pending last line belongs to the original ordering, too.
      const stage=live(node.id);
      if(last)appendChild(stage,last);
      const finish=rememberSequence();
      stage.children=list.map(item=>item.id);dirty=true;expandedStage=node.id;finish();
      moveAnnouncement='작업 순서를 변경했습니다.';
    }else if(node?.type==='j'&&(action==='sequence_copy'||action==='sequence_move')){
      if(pending){leaveInline(action);return;}
      const stage=all.find(item=>item.type==='t'&&item.id===parentOf(node)),index=stage?.children?.indexOf(node.id)??-1;
      if(index<0)return;
      if(action==='sequence_copy'){
        if(all.length>=250){error='절차와 단계, 작업을 합쳐 250개까지 등록할 수 있습니다.';paint();return;}
        const finish=rememberSequence(),copy=clone(node);
        copy.id='job-'+workUI.newId();copy.name=node.name.slice(0,157)+' 복사';
        putNode(editor,copy);stage.children.splice(index+1,0,copy.id);finish();
        returnedJob=copy.id;moveAnnouncement='작업을 복제했습니다.';
      }else{
        const options=orderedNodes().filter(item=>item.type==='t'&&item!==stage);
        if(!options.length)return;
        const answer=await formDialog('다른 단계로 옮기기',`<p>${esc(node.name)}</p>`+select('destination','옮길 단계','',optionList(options),'required'),'옮기기');
        if(!answer||!current()||!options.some(item=>item.id===answer.destination))return;
        const destination=live(answer.destination),job=live(node.id),finish=rememberSequence();
        live(stage.id).children.splice(index,1);(destination.children ||= []).push(node.id);
        job.parent=destination.id;if(job.parent_id)job.parent_id=destination.id;
        expandedStage=destination.id;finish();returnedJob=node.id;moveAnnouncement='작업을 옮겼습니다.';
      }
      dirty=true;
    }else return;
    inlineEdit=null;jobMenu='';
    if(action==='sequence_order')focusAction(action,node.id);
    else if(action==='sequence_move'||action==='sequence_copy')focusAction('node',returnedJob);
    else focusRequest={field:'#ew-stage-editor [name=name]',reveal:true};
    stash();paint();
  }
  const inlineChanged=()=>Boolean(inlineEdit&&JSON.stringify(inlineEdit.values)!==JSON.stringify(inlineEdit.initial));
  // A procedure with no stage, or an open stage with no job, shows its name field already open.
  // An empty continuation after adding a job is idle too.
  const idleInline=()=>Boolean(inlineEdit?.auto&&!inlineChanged());
  function syncAutoInline(){
    if(inlineEdit&&!idleInline())return;
    let next=null;
    if(editor&&canAuthor()&&tab==='content'&&!selectedNode&&!procedureStart&&!(summaryEdit()&&!summaryEdit().overview)){
      const all=nodes(editor),stages=all.filter(node=>node.type==='t');
      if(simpleSequence(stages))expandedStage=stages[0].id;
      if(!stages.length)next={kind:'add_stage',id:'',parent:''};
      else if(stages.some(stage=>stage.id===expandedStage)){
        const repeat=inlineEdit?.kind==='add_job'&&inlineEdit.parent===expandedStage&&inlineEdit.repeat;
        if(repeat||!all.some(node=>node.type==='j'&&parentOf(node)===expandedStage)||!['add_job','add_stage','stage_edit'].includes(focusRequest?.action))next={kind:'add_job',id:'',parent:expandedStage,repeat};
      }
    }
    // An empty name submitted from the open row keeps its field error until the row is used or left.
    const error=next&&inlineEdit?.kind===next.kind&&inlineEdit.parent===next.parent?inlineEdit.error:'';
    inlineEdit=next?{...next,revision,values:{name:''},initial:{name:''},error,blocked:false,auto:true}:null;
  }
  function focusAction(action,id='',parent='',reveal=false){focusRequest={action,id,parent,reveal};}
  function nodeMenuAction(id){return nodes(editor).find(node=>node.id===id)?.type==='t'?'stage_menu':'job_menu';}
  function showFactoryView(){return tab==='content'&&!procedureStart&&Boolean(workflowId())&&!selectedNode&&Boolean(editor)&&factories().length>0&&(editor.execution_scope==='factory'||(record?.settings || []).some(item=>Boolean(item.factory_id)));}
  function clearReturnedJob(){returnedJob='';host?.querySelectorAll?.('[data-returned="true"]').forEach(row=>row.setAttribute('data-returned','false'));}
  function inlineConflict(){
    const edit=inlineEdit;if(!edit)return '';
    if(edit.kind!=='add_stage'&&!nodes(editor).some(node=>node.type==='t'&&node.id===(edit.kind==='stage'?edit.id:edit.parent)))return '편집하던 단계가 최신 초안에서 삭제되었습니다. 입력한 내용은 보존했습니다. 필요하면 복사한 뒤 취소해 주세요.';
    return edit.revision!==revision?'저장된 초안이 바뀌었습니다. 입력한 내용은 보존했습니다. 취소한 뒤 최신 내용을 확인하고 다시 편집해 주세요.':'';
  }
  function inlineHTML(){
    const edit=inlineEdit;if(!edit)return '';const existing=edit.kind==='stage',stage=nodes(editor).find(node=>node.type==='t'&&node.id===(existing?edit.id:edit.parent)),addingStage=edit.kind==='add_stage';
    const label=existing?'단계 이름':addingStage?'새 단계 이름':'새 작업 이름',submit=existing?'적용':addingStage?'단계 추가':'작업 추가',conflict=inlineConflict(),nameError=conflict?'':edit.error;
    if(edit.kind==='add_job')return sequenceInputHTML(edit,conflict,nameError);
    const advanced=existing&&stage?`<details class="ew-stage-advanced"><summary>추가 설정 <small>${stage.instructions||stage.inputs?.length?(stage.instructions?'수행 안내 있음':'사람이 정하는 값 있음')+' · 그대로 둡니다':'아직 설정 없음'}</small></summary>${stage.instructions?area('preserved_instructions','수행 안내',stage.instructions,'readonly data-preserve="true"'):''}${stage.inputs?.length?`<div class="ew-advanced-content"><h4>사람이 정하는 값</h4><table><thead><tr><th>값 이름</th><th>형식</th><th>쓰이는 곳</th><th>저장 범위</th></tr></thead><tbody>${stage.inputs.map(input=>`<tr><td>${esc(input.name || input.id)}</td><td>${esc(workAuthoring.inputTypes[input.type] || input.type)}</td><td>${esc(input.tool_argument || input.description || '미연결')}</td><td>${esc({workflow:'업무 설정',factory:'공장별',run:'이번 진행 건'}[input.scope] || '이번 진행 건')}</td></tr>`).join('')}</tbody></table></div>`:''}${b('추가 설정 수정','node',`data-id="${esc(stage.id)}" class="ew-author-link"`)}</details>`:'';
    if(!existing){
      // The concurrent-edit notice stays the first element of the form; a name error belongs to the field.
      const number=addingStage?nodes(editor).filter(node=>node.type==='t').length+1:0;
      return `<form id="ew-stage-editor" class="ew-stage-editor ew-add-row" novalidate aria-label="${label}">${conflict||edit.blocked?`<p id="ew-stage-inline-warning" class="ew-inline-error" role="alert">${esc(conflict || '편집 중인 항목을 먼저 적용하거나 취소해 주세요.')}</p>`:''}${number?`<i aria-hidden="true">${number}</i>`:''}<input name="name" value="${esc(edit.values.name)}" required maxlength="160" autocomplete="off" aria-label="${label}" placeholder="${addingStage?'단계 이름 · 예: 점검':'작업 이름 · 예: 설비 외관 확인'}"${nameError?' aria-invalid="true" aria-describedby="ew-stage-name-error"':''}>${conflict?'':b('추가','inline_apply',`class="ew-primary" data-mutation aria-label="${submit}"`)}${!edit.auto||edit.repeat||inlineChanged()?b('취소','inline_cancel'):''}${nameError?`<p id="ew-stage-name-error" class="ew-inline-error" role="alert">${esc(nameError)}</p>`:''}</form>`;
    }
    return `<form id="ew-stage-editor" class="ew-stage-editor" novalidate aria-label="${label}">${conflict||edit.blocked?`<p id="ew-stage-inline-warning" class="ew-inline-error" role="alert">${esc(conflict || '편집 중인 항목을 먼저 적용하거나 취소해 주세요.')}</p>`:''}${textInput('name',label,edit.values.name,'required maxlength="160" autocomplete="off"'+(nameError?' aria-invalid="true" aria-describedby="ew-stage-name-error"':''))}${nameError?`<p id="ew-stage-name-error" class="ew-inline-error" role="alert">${esc(nameError)}</p>`:''}${area('description','이 단계에서 하는 일 (선택)',edit.values.description,'rows="3"')+advanced}${conflict?'':'<p class="ew-author-muted">적용: 저장 전 초안에 반영 · 취소: 이 편집만 버림</p>'}<div class="ew-summary-actions">${b('취소','inline_cancel')}${conflict?'':b(submit,'inline_apply','class="ew-primary" data-mutation')}</div></form>`;
  }
  function openInline(kind,id='',parent=''){
    const node=nodes(editor).find(item=>item.id===id),values=kind==='stage'?{name:node?.name || '',description:node?.description || ''}:{name:''};
    inlineEdit={kind,id,parent,revision,values,initial:clone(values),error:'',blocked:false};jobMenu='';tab='content';selectedNode='';if(kind==='stage'||kind==='add_job')expandedStage=id || parent;focusRequest={field:'#ew-stage-editor [name=name]',reveal:kind==='add_job'};stash();paint();
  }
  function applyInline(){
    if(!inlineEdit||!canAuthor())return;captureInline();const edit=inlineEdit,name=edit.values.name.trim();
    if(edit.revision!==revision||inlineConflict()){edit.error='';edit.blocked=false;stash();paint();return;}
    if(!name||name.length>160){edit.error=!name?(edit.kind==='add_job'?'작업 이름을 입력해 주세요.':'단계 이름을 입력해 주세요.'):'이름은 160자 이내로 입력해 주세요.';edit.blocked=false;focusRequest={field:'#ew-stage-editor [name=name]'};paint();return;}
    if(edit.kind!=='stage'&&nodes(editor).length>=250){edit.error='절차와 단계, 작업을 합쳐 250개까지 등록할 수 있습니다.';paint();return;}
    const finish=rememberSequence();
    let next=null;
    if(edit.kind==='stage'){const node=nodes(editor).find(item=>item.id===edit.id);if(!node)return;const before=JSON.stringify(node);node.name=name;node.description=edit.values.description;if(before!==JSON.stringify(node))dirty=true;focusAction('stage_edit',node.id);}
    else{const type=edit.kind==='add_stage'?'t':'j',parent=edit.parent || nodes(editor).find(node=>node.type==='p')?.id;
      const owner=nodes(editor).find(item=>item.id===parent);if(!owner)return;
      const node=sequenceNode(type,parent,name);
      appendChild(owner,node);
      if(type==='t'){expandedStage=node.id;focusRequest={field:'#ew-stage-editor [name=name]'};}
      else{
        expandedStage=parent;
        next={kind:'add_job',id:'',parent,revision,values:{name:''},initial:{name:''},error:'',blocked:false,auto:true,repeat:true};
        focusRequest={field:'#ew-stage-editor [name=name]',reveal:true};
      }
    }
    finish();inlineEdit=next;stash();paint();
  }
  function leaveInline(action){
    if(!inlineEdit||['inline_apply','inline_cancel','help','stage_help','info_toggle'].includes(action))return true;
    if(action==='add_stage'&&inlineEdit.kind==='add_job'&&inlineEdit.values.name.trim())applyInline();
    if(inlineChanged()){inlineEdit.blocked=true;focusRequest={field:'#ew-stage-editor [name=name]'};paint();host?.querySelector?.('#ew-stage-editor .ew-inline-error')?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});return false;}
    // The row that is open by itself stays through 저장 and 게시: it is still on screen while the request is on
    // its way, and a name typed into it then must not be lost when the request lands.
    if(['save','publish'].includes(action)&&inlineEdit.auto)return true;
    inlineEdit=null;return true;
  }
  function mutationButtons(node,index,length){const id=esc(node.id);return `${b('위로','move_up',`data-id="${id}" data-mutation ${index===0?'disabled data-fixed-disabled="true"':''}`)}${b('아래로','move_down',`data-id="${id}" data-mutation ${index===length-1?'disabled data-fixed-disabled="true"':''}`)}${b(node.type==='t'?'단계 삭제':'작업 삭제','delete_node',`data-id="${id}" class="ew-danger" data-mutation`)}`;}
  function proposalMark(id,diff){const kind=diff?.marks[id] || '';return kind?`<small class="ew-proposal-mark" data-change="${kind}">${({added:'추가',removed:'삭제',changed:'바뀜'})[kind]}</small>`:'';}

  function settingValueLabel(field, value) {
    if (value === undefined) return '미지정';
    if (value === '') return '빈 값';
    if (Array.isArray(value)) return value.length ? value.map(item => settingValueLabel(field, item)).join(' · ') : '빈 목록';
    if (typeof value === 'boolean') return value ? '예' : '아니요';
    if (field.type === 'person' && value?.id) {
      return people().find(person => person.value.kind === value.kind && person.value.id === value.id)?.name || '기존 지정';
    }
    const option = field.options?.find(item => typeof item === 'object' && item?.id === value);
    return option?.label || option?.name || jobValueText(value);
  }

  function factoryDifferencesHTML(site, preview) {
    if (!site || !editor) return '';
    const settings = record?.settings || [];
    const local = settings.find(item => item.factory_id === site.id)?.values || {};
    const base = settings.find(item => !item.factory_id)?.values || {};
    const fields = inputList(editor).filter(field => (field.scope === 'workflow' || field.scope === 'factory') && Object.hasOwn(local, field.id));
    if (!preview && !fields.length) return '';
    const conditions = preview?.conditions || {};
    const work = jobs(editor);
    const skipped = work.filter(node => conditions[node.id] === false).length;
    const undecided = work.filter(node => conditions[node.id] === null).length;
    const values = fields.map(field => `<div><dt>${esc(field.name || field.id)}</dt><dd>공장별 값 · ${esc(settingValueLabel(field, local[field.id]))}</dd>${Object.hasOwn(base, field.id) ? `<dd>기본값 · ${esc(settingValueLabel(field, base[field.id]))}</dd>` : ''}</div>`).join('');
    const heading = editor.execution_scope === 'system' ? site.name + '에 보관된 업무 설정' : site.name + '에 적용되는 절차';
    return `<section class="ew-factory-differences" aria-label="공장별 적용 내용"><h3>${esc(heading)}</h3>${preview ? `<p>저장한 절차 기준 · 제외 작업 ${skipped}개 · 확인 필요 ${undecided}개</p>` : ''}${values ? `<dl class="ew-factory-values">${values}</dl>` : ''}</section>`;
  }

  // Keep stage prerequisites available to the picker without writing them into the draft.
  function apiJobs(all=orderedNodes()){
    const byId=Object.fromEntries(all.map(n=>[n.id,n]));
    return all.filter(n=>n.type==='j').map(job=>({...job,prerequisites:workJobPrerequisites(job,byId)}));
  }
  function apiJobNumbers(all=orderedNodes()){
    const stages=all.filter(n=>n.type==='t'),numbers=new Map();
    stages.forEach((stage,s)=>all.filter(n=>n.type==='j'&&parentOf(n)===stage.id).forEach((job,i)=>numbers.set(job.id,`${s+1}.${i+1}`)));
    return numbers;
  }
  // The board and picker both edit the procedure draft. Only show the labels
  // of fixed values here, never their contents or historical response samples.
  function apiBoardFlow(node,jobs,numbers){
    const catalog=catalogFeature(),binding=node.api_binding;
    if(!catalog||!binding||node.mode!=='tool')return '';
    const operation=job=>catalog.apis.find(t=>t.id===job.api_binding?.operation_id&&t.version===job.api_binding.version&&t.can_use!==false);
    const op=operation(node);
    if(!op)return '';
    const selectedOutputs=Array.isArray(binding.outputs)?binding.outputs:null;
    const edit=canAuthor()&&op.state==='active'&&!pendingProposal&&!!selectedOutputs;
    const edge=(direction,other,path,input,sourceLabel,targetLabel)=>{
      const number=numbers.get(other.id);
      const endpoints=direction==='from'?[number,numbers.get(node.id)]:[numbers.get(node.id),number];
      const title=`${endpoints[0]} ${sourceLabel} → ${endpoints[1]} ${targetLabel} · ${other.name} 작업으로 이동`;
      return workFlowEdgeHTML({direction,other:other.id,stage:parentOf(other),number,name:other.name,path,input,title,sourceLabel,targetLabel,author:true});
    };
    const parts=op.inputs.map(f=>{
      const name=f.label||f.name,src=binding.inputs?.[f.name],ref=src?.result;
      const previous=ref&&jobs.find(j=>j.id===ref.job_id);
      const output=previous&&operation(previous)?.fields.find(x=>x.path===ref.field&&Array.isArray(previous.api_binding.outputs)&&previous.api_binding.outputs.includes(x.path));
      const label=output?.label||ref?.field;
      const origin=ref?output?edge('from',previous,ref.field,f.name,label,name):'<span class="problem47">앞 작업 연결을 확인해 주세요.</span>':'';
      const current=ref?output?numbers.get(previous.id)+' · '+label:'연결 확인 필요':src?.input?'실행할 때 직접 입력':src?.context==='factory_id'?'현재 업무의 공장':src?.context?'현재 업무의 시스템':src?'고정값':'전달하지 않음';
      const choices=edit?workApiPicker.sourceChoices(jobs,node,catalog,f,numbers):[];
      const selected=ref&&JSON.stringify([ref.job_id,ref.field]);
      const options=choices.filter(c=>c.value!==selected).map(c=>`<option value="${esc(c.value)}">${esc(c.label)}</option>`).join('');
      const source=edit&&choices.length?`<select data-source47="${esc(f.name)}" aria-label="${esc(name)}의 출처"><option value="">${esc(current)}</option>${options}<option value="settings">입력 방식 변경…</option></select>`:ref?'':`<div class="sub47">${esc(current)}</div>`;
      const body=`<section class="in47" data-in47="${esc(f.name)}"><div class="row47"><b>${esc(name)}</b><span class="amount47">${f.type==='array'?'여러 개를 한 번에':'한 개만'}</span></div>${source}${origin}${ref?`<code class="key50">${esc(ref.field)}</code>`:''}</section>`;
      return {key:f.name,label:name,body,issue:ref&&!output};
    });
    const button=canAuthor()&&!pendingProposal?b('도구 변경','job_api_setup',`data-id="${esc(node.id)}" class="btn47" aria-label="${esc(node.name)} 도구 변경" aria-haspopup="dialog"`):'';
    const action=`<div class="summary50 tool47"><div><strong>${esc(op.name)}</strong><p>${esc(op.purpose||node.instructions||'')}</p></div>${button}</div>`;
    const fieldsToShow=op.fields.filter(f=>edit||selectedOutputs?.includes(f.path)).map(f=>({
      ...f,toggle:edit?`data-field47="${esc(f.path)}" ${selectedOutputs.includes(f.path)?'checked':''}`:''
    }));
    const links=workApiPicker.receivers(node,jobs,catalog,numbers).flatMap(use=>{
      const target=jobs.find(j=>j.id===use.jobId);
      if(!target||!operation(target))return [];
      const issue=workApiPicker.outputIssue(op,selectedOutputs||[],use);
      const body=issue?`<div class="problem47">${esc(issue)}</div>`:
        `<div class="send47">${edge('to',target,use.path,use.key,use.label,use.targetLabel)}<code class="key50">${esc(use.key)}</code><div><b>${esc(use.label)}</b> 연결</div></div>`;
      return [{path:use.path,body,issue}];
    });
    const canvas=workFlowCanvas({operation:op,version:binding.version,sources:parts,fields:fieldsToShow,uses:links,edit:true});
    const info=op.inputs.map(f=>esc(f.label||f.name)+' ('+esc(f.name)+')').join(' · ');
    const fields=op.fields.map(f=>esc(f.label||f.path)+' ('+esc(f.path)+')').join(' · ');
    return `<div class="ew-editor-flow" data-flow-job47="${esc(node.id)}" data-flow-number47="${esc(numbers.get(node.id))}"><div class="trace47" hidden></div><div class="flow47">${action}${canvas}</div>
      <div class="problem47" role="alert"></div><details class="api47"><summary>API 상세</summary><div>입력　${info||'없음'}</div><div>결과　${fields||'없음'}</div></details></div>`;
  }
  function updateApiBoard(target){
    const card=target.closest('.ew-editor-flow'),catalog=catalogFeature();
    const jobs=orderedNodes().filter(j=>j.type==='j'),node=jobs.find(j=>j.id===card.dataset.flowJob47);
    const binding=node?.api_binding;
    const op=binding&&catalog?.apis.find(t=>t.id===binding.operation_id&&t.version===binding.version&&t.can_use!==false&&t.state==='active');
    if(!op||!Array.isArray(binding.outputs)||busy||!canAuthor()||pendingProposal){paint();return;}
    const {source47:input,field47:path}=target.dataset;
    const errorBox=card.querySelector('[role=alert]');
    const undo=reason=>{
      if(input)target.value='';else target.checked=binding.outputs.includes(path);
      errorBox.textContent=reason;target.focus({preventScroll:true});errorBox.scrollIntoView({block:'nearest'});
    };
    capture();
    try{
      if(input){
        if(!target.value)return;
        if(target.value==='settings'){target.value='';return openApiJobSetup(node.id);}
        const field=op.inputs.find(f=>f.name===input);
        const source=field&&workApiPicker.sourceChoices(apiJobs(),node,catalog,field).find(c=>c.value===target.value);
        if(!source)return undo('이 작업에 사용할 수 있는 결과를 선택해 주세요.');
        const [job_id,path]=JSON.parse(source.value);
        const inputs={...binding.inputs,[input]:{result:{job_id,field:path,confirmed:true}}};
        const changed=workApiPicker.buildNode(node,op,{inputs,outputs:binding.outputs,raw:{}},jobs);
        node.inputs=changed.inputs;node.deps=changed.deps;
        if(changed.api_generated_deps)node.api_generated_deps=changed.api_generated_deps;
        else delete node.api_generated_deps;
        binding.inputs=inputs;
      }else{
        const outputs=op.fields.filter(f=>f.path===path?target.checked:binding.outputs.includes(f.path)).map(f=>f.path);
        const uses=workApiPicker.receivers(node,jobs,catalog,apiJobNumbers());
        const issue=uses.filter(u=>u.path===path).map(u=>workApiPicker.outputIssue(op,outputs,u)).find(Boolean);
        if(issue)return undo(issue);
        if(op.fields.length&&!outputs.length)return undo('받을 항목을 하나 이상 선택해 주세요.');
        binding.outputs=outputs;
      }
    }catch(e){return undo(e.message);}
    const trace=workFlowVisits.get(card.querySelector('[data-back47]'));
    clearJobArgumentDrafts(node);dirty=true;stash();paint();
    const root=itemScroller(),current=workFlowCard(root,node.id);
    if(trace)workFlowMark(root,trace);
    const next=Array.from(current?.querySelectorAll('[data-source47],[data-field47]')||[]).find(el=>input?el.dataset.source47===input:el.dataset.field47===path);
    next?.focus({preventScroll:true});
  }

  function structureHTML(diff){
    const all=orderedNodes(),stages=all.filter(node=>node.type==='t'),detachedInline=inlineEdit&&inlineEdit.kind!=='add_stage'&&!stages.some(stage=>stage.id===(inlineEdit.kind==='stage'?inlineEdit.id:inlineEdit.parent));
    const selectedSite = !scopeLoading && factories().find(item => item.id === selection.factory_id && (!item.system_id || item.system_id === workflowSystemName()));
    const savedPreview = record?.factory_preview;
    const preview = selectedSite && savedPreview?.factory_id === selectedSite.id && savedPreview.revision === revision && !unsaved() ? savedPreview : null;
    const conditionBadge = id => {
      const result = preview?.conditions?.[id];
      if (result === false) return '<small class="ew-author-tag" data-factory-condition="excluded">이 공장 제외</small>';
      if (result === null) return '<small class="ew-author-tag" data-factory-condition="unknown">공장 조건 확인 필요</small>';
      return '';
    };
    const orderedJobs=apiJobs(all);
    const simple=simpleSequence(stages),grouped=stages.length>1,numbers=apiJobNumbers(all);
    const showStageNumber=orderedJobs.some(job=>job.api_binding);
    const previewJob=procedurePreviewTarget(orderedJobs);
    const stageHTML=(stage,index)=>{
      const children=orderedJobs.filter(node=>parentOf(node)===stage.id),open=simple||expandedStage===stage.id;
      const tool=new Map(children.map(job=>[job.id,toolStatus(job,orderedJobs)]));
      const attention=children.filter(job=>toolStateLabels[tool.get(job.id).state]).length;
      const manual=children.every(item=>!item.mode||item.mode==='human');
      const pending=inlineEdit?.kind==='add_job'&&inlineEdit.parent===stage.id;
      const count=children.length+Number(Boolean(pending&&inlineEdit.values.name.trim()));
      const label=`<span class="ew-stage-name">${esc(stage.name)}${attention?`<small class="ew-author-tag" data-tool-state="count">손볼 작업 ${attention}개</small>`:''}${proposalMark(stage.id,diff)}</span>${conditionBadge(stage.id)}<small class="ew-stage-count" data-sequence-count="${children.length}">${count?'작업 '+count+'개':''}</small>`;
      const toggle=simple?`<div class="ew-sequence-label">${label}${help}</div>`:b(`<span class="ew-author-stage-number">${index+1}</span>${label}${icon(open?'e1049':'f0554')}`,'stage_toggle',`data-id="${esc(stage.id)}" class="ew-stage-toggle" aria-expanded="${open}" aria-controls="ew-stage-body-${esc(stage.id)}"`);
      const order=canAuthor()&&(!inlineEdit||inlineEdit.kind==='add_job')?b('순서 변경','sequence_order',`data-id="${esc(stage.id)}" aria-label="${simple?'':esc(stage.name)+' '}작업 순서 변경" data-mutation ${count>1?'':'hidden'}`):'';
      const menu=grouped&&open&&canAuthor()?b(icon('a953c'),'stage_menu',`data-id="${esc(stage.id)}" class="ew-job-menu-button ew-stage-menu-button" aria-label="${esc(stage.name)} 메뉴" aria-expanded="${jobMenu===stage.id}" aria-haspopup="menu"`):'';
      const options=menu&&jobMenu===stage.id?`<div class="ew-job-menu" role="menu" aria-label="${esc(stage.name)} 메뉴">${mutationButtons(stage,index,stages.length)}</div>`:'';
      const jobRow=(job,i)=>{
        const status=tool.get(job.id),id=esc(job.id);
        const method=status.state==='unconnected'?'도구 사용':jobModeText(job);
        const details=method==='사람이 확인'&&manual?'':`<small class="ew-job-meta">${esc(method)}${toolSourceHTML(status)}</small>`;
        const text=`<span class="ew-sequence-no" aria-hidden="true">${showStageNumber?numbers.get(job.id):i+1}</span><span class="ew-job-row-label"><span>${esc(job.name)}${toolChipHTML(status.state)}</span>${details}</span>${conditionBadge(job.id)}${proposalMark(job.id,diff)}`;
        const openJob=b(text+`<span class="ew-job-edit-label">${canAuthor()?'수정':'보기'}</span>`,'node',`data-id="${id}" class="ew-author-job"`);
        const connect=job.mode==='tool'&&!job.api_binding&&catalogFeature()&&canAuthor()?b('도구 연결','job_api_setup',`data-id="${id}" class="ew-author-link ew-api-row-action" aria-label="${esc(job.name)} 도구 연결"`):'';
        const button=canAuthor()?b(icon('a953c'),'job_menu',`data-id="${id}" class="ew-job-menu-button" aria-label="${esc(job.name)} 메뉴" aria-expanded="${jobMenu===job.id}" aria-haspopup="menu"`):'';
        const actions=button&&jobMenu===job.id?`<div class="ew-job-menu" role="menu" aria-label="${esc(job.name)} 메뉴">${b('작업 복제','sequence_copy',`data-id="${id}" data-mutation`)}${grouped?b('다른 단계로 옮기기','sequence_move',`data-id="${id}" data-mutation`):''}${b('작업 삭제','delete_node',`data-id="${id}" class="ew-danger" data-mutation`)}</div>`:'';
        const preview=b('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>','preview_job',`data-id="${id}" class="preview-job50" aria-label="${esc(job.name)} 미리보기" aria-pressed="${previewJob===job}" title="실행 미리보기"`);
        return `<div class="ew-job-row" data-job-id="${id}" data-returned="${returnedJob===job.id}">${openJob}${preview}${connect}${button}${actions}</div>${apiBoardFlow(job,orderedJobs,numbers)}`;
      };
      const description=inlineEdit?.kind==='stage'&&inlineEdit.id===stage.id?inlineHTML():simple?'':`<div class="ew-stage-description"><p>${esc(stage.description || '')}</p>${canAuthor()?b('단계 정보 수정','stage_edit',`data-id="${esc(stage.id)}" class="ew-author-link"`):''}</div>`;
      const add=canAuthor()&&children.length&&!inlineEdit?b(icon('9ce50')+'작업 추가','add_job',`data-parent="${esc(stage.id)}" class="ew-author-link"`):'';
      const body=open?`<div id="ew-stage-body-${esc(stage.id)}" class="ew-stage-body">${description}<div class="ew-stage-jobs">${children.map(jobRow).join('')}${!children.length&&!canAuthor()?'<p class="ew-author-empty">이 단계에는 아직 작업이 없습니다.</p>':''}${add}</div>${pending?inlineHTML():''}</div>`:'';
      return `<section class="ew-content-stage" data-stage-id="${esc(stage.id)}"><div class="ew-stage-head">${toggle}${simple?undo:''}${order}${menu}${options}</div>${body}</section>`;
    };
    const undo=canAuthor()&&sequenceUndo()?b('되돌리기','sequence_undo','data-mutation title="마지막 편집 되돌리기"'):'';
    const help=b(icon('41b38'),'help','data-id="stages_and_jobs" class="ew-help-trigger" aria-label="단계와 작업 도움말" aria-haspopup="dialog"');
    const heading=simple?'':`<div class="ew-content-heading"><h3>단계와 작업</h3><small>${stages.length}개 단계</small>${help}${undo}</div>`;
    const add=canAuthor()&&stages.length&&(!simple||orderedJobs.length)&&(!inlineEdit||inlineEdit.kind==='add_job')?b(icon('9ce50')+'단계 추가','add_stage','class="ew-author-link ew-stage-add"')+(simple?'<span class="ew-sequence-hint">작업을 나눠서 정리할 때 사용하세요.</span>':''):'';
    return `<section class="ew-work-content ew-sequence" data-simple="${simple}">${proposalHTML(diff)}<div class="pair-grid50"><div class="edit50">${procedureInfoHTML()}${factoryDifferencesHTML(selectedSite,preview)}${heading}<div class="ew-stage-list">${stages.map(stageHTML).join('') || (canAuthor()?'':'<p class="ew-author-empty">아직 단계가 없습니다.</p>')}</div>${add?`<div class="ew-sequence-add">${add}</div>`:''}${inlineEdit?.kind==='add_stage'||detachedInline?inlineHTML():''}${canAuthor()&&inputList(editor).some(input=>input.scope==='workflow')?b('업무 설정 값 편집','factory_settings','class="ew-author-link"'):''}</div>${procedurePreview(orderedJobs,previewJob,numbers)}</div></section>`;
  }
  const jobPanelKey=node=>key()+'/'+node.id;
  function jobPanel(node){const id=jobPanelKey(node);if(!jobPanels.has(id))jobPanels.set(id,{argument:'',completion:false,advanced:false,tool:false});return jobPanels.get(id);}
  const jobBindings=node=>node.argument_bindings ?? node.execution?.argument_bindings ?? {};
  const jobConnected=node=>Boolean(node.api_binding||node.shared_tool_id||node.tool_contract_id||node.tool_reference);
  const jobTool=node=>node.shared_tool_id?sharedTools().find(item=>item.id===node.shared_tool_id):allTools().find(item=>item.id===node.tool_contract_id||node.tool_reference&&JSON.stringify(item.reference||item.tool_reference)===JSON.stringify(node.tool_reference));
  const jobArgumentKey=(node,id)=>jobPanelKey(node)+'/'+id;
  function clearJobArgumentDrafts(node){jobPanel(node).argument='';for(const id of jobArgumentDrafts.keys())if(id.startsWith(jobPanelKey(node)+'/'))jobArgumentDrafts.delete(id);}
  function invalidJobConstant(){for(const node of jobs(editor||{})){const prefix=jobPanelKey(node)+'/';for(const [id,draft] of jobArgumentDrafts)if(id.startsWith(prefix)&&draft.error)return {node,id:id.slice(prefix.length),message:draft.error};}return null;}
  const jobValueText=value=>typeof value==='string'?value:JSON.stringify(value) ?? '';
  function jobArgumentSchema(node){const schema=jobTool(node)?.input_schema;if(schema?.properties)return schema;return {properties:Object.fromEntries(Object.keys(jobBindings(node)).map(id=>[id,{}])),required:[]};}
  function jobArgumentSummary(node,id){const binding=jobBindings(node)[id],field=(node.inputs||[]).find(item=>item.id===binding?.input);if(binding&&Object.hasOwn(binding,'constant'))return '고정값 · '+jobValueText(binding.constant);if(binding?.input)return '실행할 때 입력 · '+(field?.scope==='factory'?'공장별 값':field?.scope==='workflow'?'다음 진행 건에도 쓰기':'담당자가 넣습니다');if(binding?.result)return '앞 작업 결과 · '+(nodes(editor).find(item=>item.id===binding.result.job_id)?.name||binding.result.job_id||'현재 연결');return '입력 방법을 정해 주세요';}
  function jobArgumentError(node,id){const validation=record?.validation||record?.draft?.validation;if(dirty||validation?.revision!==revision)return '';return (validation?.errors||[]).find(value=>value&&typeof value==='object'&&value.node_id===node.id&&value.argument_id===id)?.message||'';}
  function jobArgumentEditorHTML(node,id,schema){
    const binding=jobBindings(node)[id],draft=jobArgumentDrafts.get(jobArgumentKey(node,id)),source=draft?.source||(binding&&Object.hasOwn(binding,'constant')?'constant':binding?.result?'result':binding?.input?'input':''),field=(node.inputs||[]).find(item=>item.id===binding?.input),raw=draft?.constant??(binding&&Object.hasOwn(binding,'constant')?jobValueText(binding.constant):''),shared=Boolean(node.shared_tool_id),currentResult=binding?.result?.job_id||'';
    const results=Object.fromEntries(jobs(editor).filter(item=>item.id!==node.id&&item.result_block==='list_confirm').map(item=>[item.id,item.name+' · 확정한 목록']));if(currentResult&&!results[currentResult])results[currentResult]='기존 연결 · 앞 작업 확인 필요';
    const option=(value,title,description,extra='')=>`<label class="ew-job-source-choice"><input type="radio" name="argument_source" id="ew-job-source-${value}" value="${value}" ${source===value?'checked':''} ${extra}><span><strong>${title}</strong><small>${description}</small></span></label>`;
    return `<div class="ew-job-argument-editor" data-argument-editor="${esc(id)}"><fieldset class="ew-job-source"><legend>이 값은 어디서 가져오나요?</legend>${option('input','실행할 때 입력','진행 건마다 담당자가 넣습니다')}${source==='input'?`<div class="ew-job-source-fields"><input type="hidden" name="argument_input" value="${esc(binding?.input||id)}">${check('argument_scope','다음 진행 건에도 쓰기',field?.scope==='workflow'||field?.scope==='factory').replace('<input ','<input '+(field?.scope==='factory'?'disabled data-preserve="true" ':''))}<p>${field?.scope==='factory'?'공장별로 정한 입력을 그대로 씁니다.':'업무 설정 값이 됩니다. 공장마다 다르게 둘 수 있습니다.'}</p></div>`:''}${option('constant','고정값','이 절차에 적어 둡니다. 바꾸고 저장하면 새 진행 건부터 반영됩니다.')}${source==='constant'?`<div class="ew-job-source-fields">${textInput('argument_constant',sharedTypeNames[schema.type]||'값',raw,`id="ew-job-argument-constant" ${draft?.error?'aria-invalid="true" aria-describedby="ew-job-argument-error"':''}`)}${draft?.error?`<p id="ew-job-argument-error" role="alert" class="ew-job-argument-error">${esc(draft.error)}</p>`:''}<p>형식은 바로 확인합니다. 범위와 길이는 내용 확인에서 한 번 더 검사합니다.</p></div>`:''}${option('result','앞 작업 결과',shared?'이 도구는 아직 앞 작업의 결과를 받을 수 없습니다. 다음 단계에서 지원합니다.':'앞 작업에서 사람이 확정한 목록의 번호만 넘깁니다.',shared?'disabled data-preserve="true"':'')}${source==='result'?`<div class="ew-job-source-fields">${select('argument_result_job','확정한 목록 작업',currentResult,{'':'작업 선택',...results},shared?'disabled data-preserve="true"':'')}<p>목록을 다시 확정하면 이 작업도 다시 확인합니다.</p></div>`:''}</fieldset>${b('닫기','job_argument_close',`data-id="${esc(id)}" class="ew-author-link"`)}</div>`;
  }
  function jobArgumentsHTML(node){
    const schema=jobArgumentSchema(node),entries=Object.entries(schema.properties||{}),panel=jobPanel(node);
    return `<section class="ew-job-card ew-job-arguments"><header><h3>도구에 넣을 값</h3><small>${entries.length}개</small><p>값마다 어디서 가져올지 정합니다.</p></header>${entries.map(([id,field])=>{const required=(schema.required||[]).includes(id),binding=jobBindings(node)[id],missing=required&&(!binding||!Object.keys(binding).length),message=jobArgumentError(node,id),open=panel.argument===id;return `<div class="ew-job-argument" data-argument-id="${esc(id)}">${b(`<span><strong>${esc(field.title||sharedInputNames[id]||id)} ${required?'<small class="ew-author-tag">필수</small>':''}</strong><small>${missing?'':esc(jobArgumentSummary(node,id))}</small></span>${icon(open?'e1049':'f0554')}`,'job_argument',`data-id="${esc(id)}" class="ew-job-argument-toggle" aria-expanded="${open}" aria-controls="ew-job-argument-${esc(id)}"`)}${missing?'<p class="ew-job-argument-required">입력 방법을 정해 주세요</p>':''}${message?`<p class="ew-job-argument-error">${esc(message)}</p>`:''}<div id="ew-job-argument-${esc(id)}" class="ew-job-disclosure" ${open?'':'hidden'}>${open?jobArgumentEditorHTML(node,id,field):''}</div></div>`;}).join('')||'<p class="ew-author-muted">넣을 값이 없습니다.</p>'}</section>`;
  }
  // Presentation metadata adapts confirmed tool schemas; it never defines a tool.
  const jobToolPresentation={
    search_pages:{purpose:'Confluence 문서 검색',fields:{query:{label:'검색어',question:'어떤 내용을 찾을까요?'},space_key:{label:'검색할 공간',question:'어디에서 찾을까요?',hint:'비워 두면 기본 공간에서 찾습니다.'},limit:{label:'최대 결과 수',question:'최대 몇 개까지 찾을까요?',additional:true}}},
    get_page:{purpose:'Confluence 페이지 읽기',automatic:true,fields:{page_id:{label:'페이지 번호',question:'어떤 페이지를 읽을까요?',hint:'페이지 주소가 아닌 페이지 번호를 넣어 주세요.'}}}
  };
  const jobToolFunction=tool=>tool?.function||tool?.reference?.function||tool?.tool_reference?.function||'';
  const jobInputPresentation=(tool,id,schema={})=>{if(tool?.source==='authored'){const ui=tool.input_ui?.[id]||{};return {label:ui.label||schema.title||id,question:ui.question||ui.label||schema.title||id,option_labels:ui.option_labels||{}};}const value=jobToolPresentation[jobToolFunction(tool)]?.fields?.[id]||{};return {label:schema.title||value.label||id,question:value.question||schema.title||id,...value};};
  const jobListResult=node=>jobTool(node)?.source==='authored'?false:jobTool(node)?.output_schema?.kind==='list'||jobToolFunction(jobTool(node))==='search_pages'||node.result_block==='list_confirm';
  const jobRequiresConfirmation=node=>jobTool(node)?.source==='authored'||jobListResult(node)||node.result_block==='item_verdict';
  const jobNullable=schema=>Boolean(schema?.anyOf?.some(item=>item.type==='null'));
  function jobAuthoredInput(tool,id,schema,inputId=id){const type=authoredType(schema),ui=jobInputPresentation(tool,id,schema),options=authoredOptions(schema),settings=tool.input_ui?.[id]||{},value=Object.hasOwn(settings,'default')?settings.default:schema.default;return {id:inputId,name:ui.label,question:ui.question,type:options.length?(type.type==='array'?'multi':'single'):({string:'text',integer:'number',number:'number',boolean:'boolean',array:'list'}[type.type]||'text'),required:(tool.input_schema?.required||[]).includes(id),scope:'run',source:{shared_tool_id:tool.id},authored_schema:clone(schema),...(options.length?{options:options.map(value=>({value:clone(value),label:ui.option_labels[String(value)]??String(value)}))}:{}),...(value!==undefined?{default:clone(value)}:{})};}
  function jobAuthoredValueValid(value,schema){if(value===null)return schema.type==='null'||jobNullable(schema);const type=authoredType(schema),valid=type.type==='array'?Array.isArray(value)&&value.every(item=>jobAuthoredValueValid(item,type.items||{})):type.type==='integer'?Number.isInteger(value):type.type==='number'?typeof value==='number'&&Number.isFinite(value):typeof value===type.type;if(!valid)return false;if(type.enum&&!type.enum.some(item=>JSON.stringify(item)===JSON.stringify(value)))return false;return !(typeof value==='number'&&(type.minimum!==undefined&&value<type.minimum||type.maximum!==undefined&&value>type.maximum)||Array.isArray(value)&&(type.minItems!==undefined&&value.length<type.minItems||type.maxItems!==undefined&&value.length>type.maxItems)||typeof value==='string'&&(type.minLength!==undefined&&value.length<type.minLength||type.maxLength!==undefined&&value.length>type.maxLength));}
  function parseAuthoredJobValue(raw,schema){let value=raw;const type=authoredType(schema);try{if(raw!==null&&type.type==='array'&&!Array.isArray(raw)){const item=authoredType(type.items||{});value=String(raw)===''?[]:String(raw).split(/\r?\n/).map(line=>{if(item.type==='string')return line;if(item.type==='boolean'){if(['예','true'].includes(line.trim()))return true;if(['아니요','false'].includes(line.trim()))return false;throw new Error('boolean');}if(!line.trim())throw new Error('number');return Number(line);});}else if(raw!==null&&type.type!=='string'&&type.type!=='array')value=JSON.parse(raw);}catch(_){return {error:authoredTypeLabel(schema)+' 형식으로 입력해 주세요.'};}return jobAuthoredValueValid(value,schema)?{value}:{error:'입력 형식과 허용 값을 확인해 주세요.'};}
  const jobAutomaticSupported=node=>!jobRequiresConfirmation(node)&&jobToolPresentation[jobToolFunction(jobTool(node))]?.automatic===true&&jobTool(node)?.output_schema?.kind==='evidence';
  const jobResultMode=node=>node.mode==='tool'&&!jobRequiresConfirmation(node)&&node.human_confirmation===false?'automatic':'manual';
  const jobModeText=node=>node.mode==='ai'?'기존 AI 작업':node.mode==='tool'?(jobResultMode(node)==='automatic'?'도구 사용 · 자동 완료':'도구 사용 · 담당자 확인'):'사람이 확인'+(node.result_block==='checklist'&&Array.isArray(node.confirmation_items)&&node.confirmation_items.length?' · 항목 '+node.confirmation_items.length+'개':'');
  function jobGuidance(node){const instructions=String(node.instructions||''),description=String(node.description||'');return !instructions.trim()?description:!description.trim()||instructions.trim()===description.trim()?instructions:instructions+'\n\n'+description;}
  function jobResultHTML(node){const connected=jobConnected(node),mode=jobResultMode(node),automatic=jobAutomaticSupported(node),hint=!connected?'도구를 연결하면 결과 확인 방식을 정할 수 있습니다.':jobListResult(node)?'문서 목록은 담당자가 확인해야 완료됩니다.':node.result_block==='item_verdict'?'항목별 판정은 담당자가 확인해야 완료됩니다.':mode==='automatic'?(automatic?'문서 내용을 정상적으로 받으면 읽기 완료됩니다. 업무 승인과는 별개입니다.':'기존 자동 완료 설정을 유지합니다. 이 도구의 새 자동 완료 설정은 지원하지 않습니다.'):automatic?'담당자가 읽은 내용을 확인하면 완료됩니다.':'담당자가 도구의 결과를 확인하면 완료됩니다.';return `<fieldset class="ew-job-method ew-job-result-confirmation" data-connected="${connected}" role="radiogroup" aria-describedby="ew-job-result-hint"><legend>결과 확인</legend><div>${Object.entries({manual:'담당자가 확인',automatic:'자동으로 완료'}).map(([value,label])=>`<label><input type="radio" name="result_confirmation" value="${value}" ${mode===value?'checked':''} ${!connected||value==='automatic'&&!automatic?'disabled data-preserve="true"':''}><span>${label}</span></label>`).join('')}</div><p class="ew-author-muted" id="ew-job-result-hint">${esc(hint)}</p></fieldset>`;}
  function jobValueSummary(node,id){const binding=jobBindings(node)[id],tool=jobTool(node);if(binding&&Object.hasOwn(binding,'constant')){if(tool?.source==='authored'){const labels=tool.input_ui?.[id]?.option_labels||{},value=binding.constant;return value===null?'값 없음':Array.isArray(value)?value.map(item=>labels[String(item)]??String(item)).join(', ')||'선택하지 않음':labels[String(value)]??(value===''?'빈 텍스트':String(value));}return jobValueText(binding.constant)||'지정하지 않음';}if(binding?.input){const field=(node.inputs||[]).find(input=>input.id===binding.input);return field?.scope==='factory'?'공장별로 정한 값':field?.scope==='workflow'?'업무에 정한 값':'업무를 실행할 때 물어봅니다';}return binding?'기존 연결 방식 유지':'지정하지 않음';}
  function jobValuesHTML(node) {
    const tool = jobTool(node);
    const fields = Object.entries(jobArgumentSchema(node).properties || {});
    const label = jobToolFunction(tool) === 'search_pages' ? '검색 조건' : '입력값';
    const rows = fields.map(([id, field]) => `<div><dt>${esc(jobInputPresentation(tool, id, field).label)}</dt><dd>${esc(jobValueSummary(node, id))}</dd></div>`).join('');
    return `<div class="ew-job-values"><h4>${label} <small>${fields.length}개</small></h4><dl>${rows}</dl>${canAuthor() ? b('설정 변경','job_tool_setup','class="ew-author-link" data-mutation aria-haspopup="dialog"') : ''}</div>`;
  }

  function jobOutputLabel(tool) {
    if (!tool) return '';
    if (tool.source === 'authored') {
      return (tool.output_ui?.fields || []).filter(field => !field.hidden).map(field => field.label || field.path).join(', ');
    }
    const schema = tool.output_schema;
    if (!schema) return '';
    const kind = {list:jobToolFunction(tool) === 'search_pages' ? '문서 목록' : '목록', evidence:'본문 근거'}[schema.kind];
    const labels = Array.isArray(schema.fields)
      ? schema.fields.filter(id => typeof id === 'string').map(id => sharedFieldNames[id] || id)
      : Object.entries(schema.properties || {}).map(([id, field]) => field?.title || id);
    const completeness = {page:'한 번에 한 쪽', partial_possible:'잘리면 일부'}[schema.completeness];
    return [kind, labels.join(', '), completeness].filter(Boolean).join(' · ');
  }
  const jobToolChoiceKey=node=>node.shared_tool_id?'shared:'+node.shared_tool_id:node.tool_contract_id?'legacy:'+node.tool_contract_id:jobTool(node)?'legacy:'+jobTool(node).id:'';
  function jobToolChoices(){if(!legacyAuthoring())return [];return [...sharedTools().filter(item=>item.state==='available'&&item.can_use!==false).map(item=>({key:'shared:'+item.id,shared:true,item})),...allTools().filter(item=>(item.state||item.status)==='approved').map(item=>({key:'legacy:'+item.id,shared:false,item}))];}
  const jobChoiceSchema=choice=>choice?.item?.input_schema||{properties:{},required:[]};
  function putJobBindings(node,bindings){if(node.argument_bindings!==undefined||!node.execution?.argument_bindings)node.argument_bindings=bindings;else node.execution.argument_bindings=bindings;}
  function jobSetupDraft(original,choice){
    if(choice.key===jobToolChoiceKey(original))return {node:clone(original),raw:{},sources:{},errors:{},createdInputs:new Set()};
    const node=clone(original),previous=clone(jobBindings(original)),oldSchema=jobArgumentSchema(original),schema=jobChoiceSchema(choice),oldInputs=clone(original.inputs||[]);
    clearSharedGenerated(node);delete node.shared_tool_id;delete node.tool_contract_id;delete node.tool_contract_revision;delete node.tool_reference;
    if(node.api_binding){delete node.api_binding;node.deps=(node.deps||[]).filter(id=>!(node.api_generated_deps||[]).includes(id));delete node.api_generated_deps;node.inputs=(node.inputs||[]).filter(f=>!f.source?.api_operation_id);node.result_block='human_confirm';}
    const kept={};for(const [id,binding] of Object.entries(previous)){const next=schema.properties?.[id],old=oldSchema.properties?.[id];if(next&&(!old?.type||!next.type||old.type===next.type))kept[id]=binding;}
    putJobBindings(node,kept);
    const existingInputs=new Set(node.inputs||[]);
    if(choice.shared)applySharedTool(node,choice.item);else{node.tool_contract_id=choice.item.id;node.tool_contract_revision=choice.item.revision;node.tool_reference=clone(choice.item.reference||choice.item.tool_reference);}
    const createdInputs=new Set((node.inputs||[]).filter(input=>!existingInputs.has(input)));
    // Keep compatible custom input bindings and their original scope/defaults.
    for(const binding of Object.values(kept)){if(binding.input&&!(node.inputs||[]).some(field=>field.id===binding.input)){const field=oldInputs.find(item=>item.id===binding.input);if(field)(node.inputs||=[]).push(field);}}
    const bindings={...jobBindings(node)};for(const [id,field] of Object.entries(schema.properties||{}))if(!Object.hasOwn(kept,id)){const ui=choice.item.source==='authored'?choice.item.input_ui?.[id]||{}:{},type=choice.item.source==='authored'?authoredType(field):field;if((schema.required||[]).includes(id)||Object.hasOwn(ui,'default')||Object.hasOwn(field,'default'))bindings[id]={constant:Object.hasOwn(ui,'default')?clone(ui.default):Object.hasOwn(field,'default')?clone(field.default):type.type==='boolean'?false:type.type==='array'?[]:''};else delete bindings[id];}
    putJobBindings(node,bindings);node.mode='tool';node.human_confirmation=true;
    return {node,raw:{},sources:{},errors:{},createdInputs};
  }
  function finishJobSetupInputs(draft){
    // Only this dialog's newly generated fields may be removed. Existing or
    // manually authored inputs remain intact, including an identical field ID.
    if(!draft.createdInputs?.size)return;const used=new Set();
    for(const bindings of [draft.node.argument_bindings,draft.node.execution?.argument_bindings])for(const binding of Object.values(bindings||{})){const id=typeof binding==='string'?binding:binding?.input;if(id)used.add(id);}
    draft.node.inputs=(draft.node.inputs||[]).filter(input=>!draft.createdInputs.has(input)||used.has(input.id));
  }
  function jobSetupSource(draft,id){if(draft.sources[id])return draft.sources[id];const binding=jobBindings(draft.node)[id];return binding&&Object.hasOwn(binding,'constant')?'constant':binding?.input?'input':binding?'existing':'constant';}
  function jobSetupValue(draft,id,field){if(Object.hasOwn(draft.raw,id))return draft.raw[id];const binding=jobBindings(draft.node)[id],tool=jobTool(draft.node),ui=tool?.source==='authored'?tool.input_ui?.[id]||{}:{},value=binding&&Object.hasOwn(binding,'constant')?binding.constant:Object.hasOwn(ui,'default')?ui.default:Object.hasOwn(field,'default')?field.default:'';return tool?.source==='authored'&&(value===null||Array.isArray(value))?clone(value):jobValueText(value);}
  function parseJobSetupValue(raw,field,required){
    if(raw===''&&!required)return {remove:true};
    if(raw===''&&required)return {error:'값을 입력해 주세요.'};
    let value=raw;try{if(field.type&&field.type!=='string'){value=JSON.parse(raw);const valid=field.type==='integer'?Number.isInteger(value):field.type==='number'?typeof value==='number'&&Number.isFinite(value):field.type==='array'?Array.isArray(value):field.type==='object'?value!==null&&typeof value==='object'&&!Array.isArray(value):field.type==='null'?value===null:typeof value===field.type;if(!valid)throw new Error('type');}}catch(_){return {error:(sharedTypeNames[field.type]||'값')+' 형식으로 넣어 주세요.'};}
    if(field.enum&&!field.enum.some(item=>JSON.stringify(item)===JSON.stringify(value)))return {error:'목록에서 값을 골라 주세요.'};
    if(typeof value==='number'&&((field.minimum!==undefined&&value<field.minimum)||(field.maximum!==undefined&&value>field.maximum)))return {error:'허용된 숫자 범위를 확인해 주세요.'};
    if(typeof value==='string'&&((field.minLength!==undefined&&value.length<field.minLength)||(field.maxLength!==undefined&&value.length>field.maxLength)))return {error:'입력 길이를 확인해 주세요.'};
    return {value};
  }
  function mutableJobBindings(node){if(!node.argument_bindings&&!node.execution?.argument_bindings)node.argument_bindings={};return jobBindings(node);}
  function jobSetupValueSchema(draft,id,field){const binding=jobBindings(draft.node)[id];if(field.type||!binding||!Object.hasOwn(binding,'constant'))return field;const value=binding.constant;return {...field,type:value===null?'null':Array.isArray(value)?'array':typeof value};}
  function setJobSetupValue(draft,id,field,required,raw){draft.raw[id]=raw;const parsed=jobTool(draft.node)?.source==='authored'?parseAuthoredJobValue(raw,field):parseJobSetupValue(raw,jobSetupValueSchema(draft,id,field),required),bindings=mutableJobBindings(draft.node);draft.errors[id]=parsed.error||'';if(parsed.error)return;if(parsed.remove)delete bindings[id];else bindings[id]={...(Object.hasOwn(bindings[id]||{},'constant')?bindings[id]:{}),constant:parsed.value};}
  function setJobSetupSource(draft,id,field,schema,source){
    if(!['constant','input','existing'].includes(source))return;const binding=jobBindings(draft.node)[id],previous=jobSetupSource(draft,id);draft.bindingMemory ||= {};draft.bindingMemory[id] ||= {};if(binding)draft.bindingMemory[id][previous]=clone(binding);if(previous==='constant'&&binding&&Object.hasOwn(binding,'constant')&&!Object.hasOwn(draft.raw,id))draft.raw[id]=jobTool(draft.node)?.source==='authored'&&(binding.constant===null||Array.isArray(binding.constant))?clone(binding.constant):jobValueText(binding.constant);draft.sources[id]=source;delete draft.errors[id];if(draft.bindingMemory[id][source])mutableJobBindings(draft.node)[id]=clone(draft.bindingMemory[id][source]);
    if(source==='constant'){setJobSetupValue(draft,id,field,(schema.required||[]).includes(id),jobSetupValue(draft,id,field));return;}
    if(source==='input'){const inputId=draft.bindingMemory[id].input?.input||binding?.input||id;let input=(draft.node.inputs||[]).find(item=>item.id===inputId);if(!input){const types={string:'text',integer:'number',number:'number',boolean:'boolean',array:'list',object:'text'};input=jobTool(draft.node)?.source==='authored'?jobAuthoredInput(jobTool(draft.node),id,field,inputId):{id:inputId,name:jobInputPresentation(jobTool(draft.node),id,field).label,type:types[field.type]||'text',required:(schema.required||[]).includes(id),scope:'run',...(draft.node.shared_tool_id?{source:{shared_tool_id:draft.node.shared_tool_id}}:{}),...(Object.hasOwn(field,'default')?{default:clone(field.default)}:{})};(draft.node.inputs||=[]).push(input);draft.createdInputs?.add(input);}mutableJobBindings(draft.node)[id]=draft.bindingMemory[id].input|| (binding?.input===inputId?binding:{input:inputId});}
  }
  function authoredJobQuestionHTML(draft,id,field,schema){
    const tool=jobTool(draft.node),ui=jobInputPresentation(tool,id,field),type=authoredType(field),options=authoredOptions(field),source=jobSetupSource(draft,id),runtime=source==='input',required=(schema.required||[]).includes(id),binding=jobBindings(draft.node)[id],present=source!=='constant'||Boolean(binding&&Object.hasOwn(binding,'constant')),value=jobSetupValue(draft,id,field),isNull=present&&value===null,locked=source!=='constant'||!present||isNull,attrs=`data-job-tool-value="${esc(id)}" aria-label="${esc(ui.question)}" aria-invalid="${Boolean(draft.errors[id])}" ${locked?'disabled':''}`;
    let control;if(type.type==='array'&&options.length){const values=Array.isArray(value)?value:[];control=`<fieldset class="ew-workflow-tool-options" aria-label="${esc(ui.question)}">${options.map((option,index)=>`<label><input type="checkbox" ${attrs} data-job-tool-option="${index}" ${Array.isArray(values)&&values.some(item=>JSON.stringify(item)===JSON.stringify(option))?'checked':''}><span>${esc(ui.option_labels[String(option)]??String(option))}</span></label>`).join('')}</fieldset>`;}
    else if(options.length)control=`<select ${attrs}><option value="" ${value===''?'selected':''}>선택하세요</option>${options.map(option=>`<option value="${esc(jobValueText(option))}" ${value===jobValueText(option)?'selected':''}>${esc(ui.option_labels[String(option)]??String(option))}</option>`).join('')}</select>`;
    else if(type.type==='boolean')control=`<select ${attrs}><option value="" ${value===''?'selected':''}>선택하세요</option><option value="true" ${value==='true'?'selected':''}>예</option><option value="false" ${value==='false'?'selected':''}>아니요</option></select>`;
    else if(type.type==='array')control=`<textarea ${attrs}>${esc(Array.isArray(value)?value.map(item=>typeof item==='boolean'?item?'예':'아니요':item).join('\n'):value)}</textarea><p class="ew-author-muted">${authoredType(type.items).type==='boolean'?'한 줄에 예 또는 아니요를 하나씩 입력해 주세요.':authoredType(type.items).type==='string'?'한 줄에 항목을 하나씩 입력해 주세요.':'한 줄에 숫자를 하나씩 입력해 주세요.'}</p>`;
    else control=`<input ${attrs} value="${esc(value)}" ${['integer','number'].includes(type.type)?'inputmode="decimal"':''}>`;
    return `<div class="ew-workflow-tool-question ew-workflow-authored-question" data-job-tool-question="${esc(id)}"><p class="ew-workflow-question-title">${esc(ui.question)}</p>${!required&&source==='constant'?`<label class="ew-author-inline"><input type="checkbox" data-job-tool-present="${esc(id)}" ${present?'checked':''}>값 지정</label>`:''}${control}${jobNullable(field)&&source==='constant'?`<label class="ew-author-inline"><input type="checkbox" data-job-tool-null="${esc(id)}" ${isNull?'checked':''} ${present?'':'disabled'}>값 없음</label>`:''}<label class="ew-author-inline ew-workflow-runtime-choice"><input type="checkbox" data-job-tool-runtime="${esc(id)}" ${runtime?'checked':''}><span>업무를 실행할 때 물어보기</span></label>${source==='existing'?'<p class="ew-author-muted">기존 연결을 유지합니다. 더보기에서 확인할 수 있습니다.</p>':''}<p class="ew-workflow-tool-error" role="alert" ${draft.errors[id]?'':'hidden'}>${esc(draft.errors[id]||'')}</p></div>`;
  }
  function jobSetupQuestionHTML(draft,id,field,schema){
    if(jobTool(draft.node)?.source==='authored')return authoredJobQuestionHTML(draft,id,field,schema);
    const presentation=jobInputPresentation(jobTool(draft.node),id,field),source=jobSetupSource(draft,id),runtime=source==='input',locked=source!=='constant',required=(schema.required||[]).includes(id),value=jobSetupValue(draft,id,field),attrs=`data-job-tool-value="${esc(id)}" aria-label="${esc(presentation.question)}" aria-invalid="${Boolean(draft.errors[id])}" ${locked?'disabled':''}`,choices=Array.isArray(field.enum)?field.enum:null;
    let control;if(choices)control=`<select ${attrs}><option value="" ${value===''?'selected':''}>선택하세요</option>${choices.map(option=>`<option value="${esc(jobValueText(option))}" ${value===jobValueText(option)?'selected':''}>${esc(jobValueText(option))}</option>`).join('')}</select>`;else if(field.type==='boolean')control=`<select ${attrs}><option value="" ${value===''?'selected':''}>선택하세요</option><option value="true" ${value==='true'?'selected':''}>예</option><option value="false" ${value==='false'?'selected':''}>아니요</option></select>`;else if(['array','object'].includes(field.type))control=`<textarea ${attrs}>${esc(value)}</textarea>`;else control=`<input ${attrs} value="${esc(value)}" ${['integer','number'].includes(field.type)?`inputmode="decimal"`:''}>`;
    return `<div class="ew-workflow-tool-question" data-job-tool-question="${esc(id)}"><label>${esc(presentation.question)} <small>${required?'필수':'선택'}</small>${control}</label>${presentation.hint?`<p class="ew-author-muted">${esc(presentation.hint)}</p>`:''}${presentation.additional&&Object.hasOwn(field,'default')?`<p class="ew-author-muted">새로 설정할 때 기본 ${esc(field.default)}개로 시작합니다.</p>`:''}<label class="ew-author-inline"><input type="checkbox" data-job-tool-runtime="${esc(id)}" ${runtime?'checked':''}><span>업무를 실행할 때 물어보기</span></label>${source==='existing'?'<p class="ew-author-muted">기존 연결을 유지합니다. 더보기에서 확인할 수 있습니다.</p>':''}<p class="ew-workflow-tool-error" role="alert" ${draft.errors[id]?'':'hidden'}>${esc(draft.errors[id]||'')}</p></div>`;
  }
  function jobSetupQuestionsHTML(draft,choice,original){
    const schema=jobChoiceSchema(choice),fields=Object.entries(schema.properties||{}),extra=fields.filter(([id,field])=>jobInputPresentation(choice.item,id,field).additional),main=fields.filter(pair=>!extra.includes(pair)),changed=choice.key!==jobToolChoiceKey(original),oldSchema=jobArgumentSchema(original),removed=Object.keys(jobBindings(original)).filter(id=>!schema.properties?.[id]),conflicts=fields.filter(([id,field])=>oldSchema.properties?.[id]?.type&&field.type&&oldSchema.properties[id].type!==field.type),output=choice.item.output_schema;
    return `<h3>${esc(jobToolPresentation[jobToolFunction(choice.item)]?.purpose||choice.item.name)}</h3>${main.map(([id,field])=>jobSetupQuestionHTML(draft,id,field,schema)).join('')}${extra.length?`<details class="ew-workflow-tool-more" data-job-tool-panel="additional"><summary>추가 옵션</summary>${extra.map(([id,field])=>jobSetupQuestionHTML(draft,id,field,schema)).join('')}</details>`:''}${!fields.length?'<p class="ew-author-muted">이 도구에는 정할 입력값이 없습니다.</p>':''}${changed&&jobListResult(draft.node)?'<p class="ew-workflow-tool-impact">이 도구는 담당자가 문서 목록을 확인해야 완료됩니다. 연결하면 결과 확인이 ‘담당자가 확인’으로 설정됩니다.</p>':''}<details class="ew-workflow-tool-more" data-job-tool-panel="advanced"><summary>더보기</summary>${fields.map(([id,field])=>{const binding=jobBindings(draft.node)[id],source=jobSetupSource(draft,id),input=(draft.node.inputs||[]).find(item=>item.id===binding?.input);return `<label>${esc(jobInputPresentation(choice.item,id,field).label)} · 정하는 방법<select data-job-tool-source="${esc(id)}"><option value="constant" ${source==='constant'?'selected':''}>미리 정하기</option><option value="input" ${source==='input'?'selected':''}>업무를 실행할 때 물어보기</option>${source==='existing'?'<option value="existing" selected>기존 연결 유지</option>':''}</select></label>${source==='input'?`<label class="ew-author-inline"><input type="checkbox" data-job-tool-scope="${esc(id)}" ${input?.scope==='workflow'||input?.scope==='factory'?'checked':''} ${input?.scope==='factory'?'disabled':''}>다음 진행 건에도 쓰기</label>`:''}${source==='existing'?`<p class="ew-author-muted">${esc(binding?.result?'앞 작업 결과 연결을 유지합니다.':'저장된 연결 방식을 유지합니다.')}</p>`:''}`;}).join('')}${Object.keys(jobBindings(draft.node)).some(id=>!schema.properties?.[id])?'<p class="ew-author-muted">현재 도구 정의에 없는 기존 연결도 보존합니다. 내용 확인에서 호환 여부를 확인해 주세요.</p>':''}${choice.item.description?`<h4>도구 정보</h4><p>${esc(choice.item.description)}</p>`:''}${output?`<p>${esc(output.kind==='list'?'문서 목록':output.kind==='evidence'?'본문과 출처 · 길면 일부만 반환될 수 있습니다.':'기존 결과 형식')}</p>`:''}</details>${changed&&jobConnected(original)?`<section class="ew-workflow-tool-impact"><h4>변경 내용을 확인해 주세요</h4>${removed.length?`<p>새 도구에서 쓰지 않는 연결: ${removed.map(id=>esc(jobInputPresentation(jobTool(original),id,oldSchema.properties?.[id]).label)).join(', ')}</p>`:''}${conflicts.length?`<p>형식이 달라 다시 정할 값: ${conflicts.map(([id,field])=>esc(jobInputPresentation(choice.item,id,field).label)).join(', ')}</p>`:''}<p>직접 만든 입력·담당자·작업 안내·확인 기준은 유지됩니다. 아래 버튼을 눌러야 적용됩니다.</p></section>`:''}`;
  }
  async function openJobToolSetup({initialKey=''}={}){
    if(!canAuthor()||busy||jobToolSetupPending)return;capture();const original=nodes(editor).find(node=>node.id===selectedNode);if(original?.type!=='j'||original.mode!=='tool'&&!initialKey)return;
    const boundary={epoch,context:key(),revision,id:original.id,snapshot:JSON.stringify(original)},choices=jobToolChoices(),currentKey=jobToolChoiceKey(original),currentTool=jobTool(original);
    if(currentTool&&currentKey&&!choices.some(choice=>choice.key===currentKey))choices.unshift({key:currentKey,shared:Boolean(original.shared_tool_id),item:currentTool,currentOnly:true});
    let selected=initialKey&&choices.some(choice=>choice.key===initialKey)?initialKey:choices.some(choice=>choice.key===currentKey)?currentKey:'',query='',submitted=false;const drafts=new Map();
    const chosen=()=>choices.find(choice=>choice.key===selected),draft=()=>{if(!chosen())return null;if(!drafts.has(selected))drafts.set(selected,jobSetupDraft(original,chosen()));return drafts.get(selected);};
    jobToolSetupPending=true;let setupElement=null;const restoreSetupFocus=()=>{const currentDialog=workUI.$?.('#ees-work-dialog');if(boundary.epoch===epoch&&boundary.context===key()&&boundary.id===selectedNode&&(!currentDialog||currentDialog===setupElement))host?.querySelector?.('[data-author-action=job_tool_setup]')?.focus?.({preventScroll:true});};
    const phase3=authoredPhase3(),stage=nodes(editor).find(node=>node.id===(original.parent_id||original.parent));const pending=dialog({title:'도구 설정',html:(state.operations?.shared_tools_notice?'<p role="status" class="ew-author-muted">'+esc(state.operations.shared_tools_notice)+'</p>':'')+'<div id="ew-workflow-tool-setup"><p class="ew-author-muted">'+(phase3?esc([editor.name,stage?.name,original.name].filter(Boolean).join(' › '))+'<br>연결하면 작업 편집에 반영됩니다. 업무절차에서 저장해 주세요.':'할 일을 고르고 질문에 답해 주세요.')+'</p><div class="ew-workflow-tool-layout"><div><h3>어떤 일을 할까요?</h3>'+(phase3?'<label for="ew-workflow-tool-search">도구 찾기</label>':'')+'<input id="ew-workflow-tool-search" type="search" aria-label="할 일 또는 도구 찾기" placeholder="할 일 또는 도구 찾기"><div id="ew-workflow-tool-list" class="ew-workflow-tool-list"></div></div><section id="ew-workflow-tool-questions" class="ew-workflow-tool-questions" aria-label="도구 설정 질문"></section></div></div>',confirmLabel:'설정 저장',restoreFocus:restoreSetupFocus});
    const element=workUI.$('#ees-work-dialog');setupElement=element;element?.classList?.add('ew-workflow-tool-dialog');if(phase3)element?.classList?.add('ew-workflow-authored-dialog');
    const paintList=()=>{const list=element?.querySelector?.('#ew-workflow-tool-list');if(list)list.innerHTML=choices.filter(choice=>(choice.item.name+' '+(choice.item.description||'')).toLocaleLowerCase().includes(query)).map(choice=>`<button type="button" data-job-tool-candidate="${esc(choice.key)}" aria-pressed="${selected===choice.key}"><strong>${esc(jobToolPresentation[jobToolFunction(choice.item)]?.purpose||choice.item.name)}</strong><small>${esc(choice.item.source==='authored'?choice.item.description||'':choice.item.name)}</small>${choice.item.source==='authored'&&!choice.currentOnly?'<small class="ew-workflow-tool-available">쓸 수 있음</small>':''}${choice.key===currentKey&&selected===currentKey?'<small class="ew-workflow-tool-connected">연결됨</small>':''}${choice.currentOnly?'<small>도구 확인 필요 · 현재 연결</small>':''}</button>`).join('')||'<p class="ew-author-muted">쓸 수 있는 도구가 없습니다. 관리자에게 요청해 주세요.</p>';};
    let renderedSetupDraft=null;
    const paintQuestions=()=>{const body=element?.querySelector?.('#ew-workflow-tool-questions');if(body){if(renderedSetupDraft)renderedSetupDraft.openPanels=Object.fromEntries(Array.from(body.querySelectorAll?.('[data-job-tool-panel]')||[]).map(item=>[item.dataset.jobToolPanel,Boolean(item.open)]));renderedSetupDraft=draft();body.innerHTML=chosen()?jobSetupQuestionsHTML(renderedSetupDraft,chosen(),original):'<p class="ew-author-muted">할 일을 고르면 필요한 질문이 나타납니다.</p>';for(const details of body.querySelectorAll?.('[data-job-tool-panel]')||[])details.open=Boolean(renderedSetupDraft?.openPanels?.[details.dataset.jobToolPanel]);}const confirm=element?.querySelector?.('[data-dialog-confirm]');if(confirm){confirm.disabled=!chosen();confirm.textContent=selected===currentKey?'설정 저장':currentKey?'변경 내용 적용':'연결하기';}};
    const showError=id=>{const row=Array.from(element?.querySelectorAll?.('[data-job-tool-question]')||[]).find(item=>item.dataset.jobToolQuestion===id),message=draft()?.errors[id]||'';const alert=row?.querySelector?.('.ew-workflow-tool-error');if(alert){alert.textContent=message;alert.hidden=!message;}row?.querySelector?.('[data-job-tool-value]')?.setAttribute?.('aria-invalid',String(Boolean(message)));};
    const onInput=event=>{const target=event.target;if(target.id==='ew-workflow-tool-search'){query=target.value.toLocaleLowerCase();paintList();return;}const id=target.dataset?.jobToolValue;if(id===undefined||!chosen())return;const schema=jobChoiceSchema(chosen()),field=schema.properties?.[id];if(!field||jobSetupSource(draft(),id)!=='constant')return;let raw=target.value;if(target.dataset.jobToolOption!==undefined){const options=authoredOptions(field);raw=Array.from(element.querySelectorAll('[data-job-tool-option]')).filter(item=>item.dataset.jobToolValue===id&&item.checked).map(item=>options[Number(item.dataset.jobToolOption)]);}setJobSetupValue(draft(),id,field,(schema.required||[]).includes(id),raw);if(submitted)showError(id);};
    const onChange=event=>{const target=event.target;if(target.dataset?.jobToolValue!==undefined){onInput(event);return;}if(!chosen())return;const explicit=target.dataset?.jobToolNull??target.dataset?.jobToolPresent;if(explicit!==undefined){const schema=jobChoiceSchema(chosen()),field=schema.properties?.[explicit],current=draft();if(!field||chosen().item.source!=='authored')return;current.nonNull ||= {};if(target.dataset.jobToolPresent!==undefined&&!target.checked){delete mutableJobBindings(current.node)[explicit];delete current.errors[explicit];}else if(target.dataset.jobToolNull!==undefined&&target.checked){current.nonNull[explicit]=jobSetupValue(current,explicit,field);setJobSetupValue(current,explicit,field,false,null);}else{let value=target.dataset.jobToolNull!==undefined?current.nonNull[explicit]:jobSetupValue(current,explicit,field);if(value===null||value===undefined)value=authoredType(field).type==='array'?[]:authoredType(field).type==='boolean'?'false':'';setJobSetupValue(current,explicit,field,(schema.required||[]).includes(explicit),value);}paintQuestions();Array.from(element.querySelectorAll('input')).find(item=>item.dataset?.[target.dataset.jobToolNull!==undefined?'jobToolNull':'jobToolPresent']===explicit)?.focus?.();return;}const schema=jobChoiceSchema(chosen()),runtime=target.dataset?.jobToolRuntime,source=target.dataset?.jobToolSource,scope=target.dataset?.jobToolScope,id=runtime??source??scope,field=schema.properties?.[id];if(!field)return;if(scope!==undefined){const input=(draft().node.inputs||[]).find(item=>item.id===jobBindings(draft().node)[id]?.input);if(input&&input.scope!=='factory')input.scope=target.checked?'workflow':'run';return;}setJobSetupSource(draft(),id,field,schema,runtime!==undefined?(target.checked?'input':'constant'):target.value);paintQuestions();const attribute=runtime!==undefined?'jobToolRuntime':'jobToolSource';Array.from(element?.querySelectorAll?.('input,select')||[]).find(item=>item.dataset?.[attribute]===id)?.focus?.();};
    const onClick=event=>{const candidate=event.target.closest?.('[data-job-tool-candidate]');if(candidate){if(selected===candidate.dataset.jobToolCandidate)return;selected=candidate.dataset.jobToolCandidate;submitted=false;paintList();paintQuestions();Array.from(element?.querySelectorAll?.('[data-job-tool-candidate]')||[]).find(item=>item.dataset.jobToolCandidate===selected)?.focus?.();return;}if(event.target===element){element.eesClose?.();return;}if(!event.target.closest?.('[data-dialog-confirm]'))return;if(!chosen()){event.preventDefault?.();event.stopImmediatePropagation?.();return;}const current=draft();if(selected===currentKey&&JSON.stringify(current.node)===boundary.snapshot&&!Object.values(current.errors).some(Boolean))return;submitted=true;const schema=jobChoiceSchema(chosen());for(const [id,field] of Object.entries(schema.properties||{})){if(jobSetupSource(current,id)==='constant'){const effective=jobSetupValueSchema(current,id,field);current.errors[id]=chosen().item.source==='authored'?(!Object.hasOwn(jobBindings(current.node)[id]||{},'constant')&&!(schema.required||[]).includes(id)?'':parseAuthoredJobValue(jobSetupValue(current,id,field),field).error||''):parseJobSetupValue(jobSetupValue(current,id,field),effective,(schema.required||[]).includes(id)).error||'';}showError(id);}const invalid=Object.keys(current.errors).find(id=>current.errors[id]);if(invalid){event.preventDefault?.();event.stopImmediatePropagation?.();const row=Array.from(element?.querySelectorAll?.('[data-job-tool-question]')||[]).find(item=>item.dataset.jobToolQuestion===invalid);const details=row?.closest?.('details');if(details)details.open=true;row?.querySelector?.('[data-job-tool-value]')?.focus?.();}else finishJobSetupInputs(current);};
    element?.addEventListener?.('input',onInput);element?.addEventListener?.('change',onChange);element?.addEventListener?.('click',onClick,true);paintList();paintQuestions();const firstQuestion=selected===currentKey&&currentKey?Array.from(element?.querySelectorAll?.('[data-job-tool-value],[data-job-tool-runtime]')||[]).find(item=>!item.disabled&&!item.closest?.('details:not([open])')):null;(firstQuestion||element?.querySelector?.('#ew-workflow-tool-search'))?.focus?.();
    try{const accepted=await pending;if(!accepted||!legacyAuthoring()||!canAuthor()||boundary.epoch!==epoch||boundary.context!==key()||boundary.revision!==revision||boundary.id!==selectedNode)return;const node=nodes(editor).find(item=>item.id===boundary.id),choice=chosen(),next=draft()?.node;if(!node||!next||JSON.stringify(node)!==boundary.snapshot)return;const latest=jobToolChoices().find(item=>item.key===choice.key);if((choice.key!==currentKey||choice.item.source==='authored')&&(!latest||JSON.stringify(latest.item)!==JSON.stringify(choice.item))){error='도구 상태가 바뀌었습니다. 다시 열어 확인해 주세요.';paint();return;}if(JSON.stringify(next)===boundary.snapshot)return;Object.assign(node,clone(next));for(const field of ['api_binding','api_generated_deps','shared_tool_id','tool_contract_id','tool_contract_revision','tool_reference','shared_tool_generated'])if(!Object.hasOwn(next,field))delete node[field];clearJobArgumentDrafts(node);dirty=true;stash();paint();}
    finally{jobToolSetupPending=false;element?.removeEventListener?.('input',onInput);element?.removeEventListener?.('change',onChange);element?.removeEventListener?.('click',onClick,true);restoreSetupFocus();}
  }
  async function openApiJobSetup(jobId, initial={}){
    if(!catalogFeature()||!canAuthor()||busy||jobToolSetupPending)return;
    capture();
    const original=nodes(editor).find(job=>job.id===jobId&&job.type==='j');
    if(!original)return;
    const before=JSON.stringify(original),context=key(),atRevision=revision,view=selectedNode;
    jobToolSetupPending=true;
    let result;
    try{
      result=await workApiPicker.open({
        node:original,catalog:catalogFeature(),numbers:apiJobNumbers(),needsFirstSave:isNewProcedure(),jobs:apiJobs(),factoryAvailable:editor.execution_scope!=='system',initial,confirm:dialog,
        restoreFocus:()=>{if(key()===context&&selectedNode===view)(host?.querySelector?.('[data-author-action=job_api_setup][data-id='+JSON.stringify(jobId)+']')||host?.querySelector?.('[data-author-action=job_api_setup]'))?.focus?.({preventScroll:true});}
      });
    }finally{jobToolSetupPending=false;}
    const current=nodes(editor).find(job=>job.id===jobId);
    if(!result||context!==key()||atRevision!==revision||view!==selectedNode||!canAuthor()||JSON.stringify(current)!==before)return;
    if(result.register){
      await openApiCatalogForJob(async id=>{
        if(context===key()&&atRevision===revision&&canAuthor()){
          const retained=nodes(editor).find(job=>job.id===jobId);
          if(JSON.stringify(retained)===before)await openApiJobSetup(jobId,{...result.register,...(id?{id,query:'',choosing:false}:{})});
        }
      },jobId);
      return;
    }
    const next=result.node;
    const approved=catalogFeature()?.apis?.some(op=>op.id===next.api_binding.operation_id&&op.version===next.api_binding.version&&op.state==='active'&&op.can_use!==false);
    if(!approved){error='API 명세 또는 사용 권한이 변경되었습니다. 다시 선택해 주세요.';paint();return;}
    if(JSON.stringify(next)===before)return;
    for(const name of ['api_generated_deps','shared_tool_id','tool_contract_id','tool_contract_revision','tool_reference','shared_tool_generated','execution','read_retry','argument_bindings'])delete current[name];
    Object.assign(current,next);
    // the keyboard stays with the job: in the stage list a connected job's row no longer has the button it was pressed on
    focusRequest={field:'[data-author-action=job_api_setup][data-id='+JSON.stringify(jobId)+']',fallback:'[data-author-action=node][data-id='+JSON.stringify(jobId)+']'};
    clearJobArgumentDrafts(current);dirty=true;stash();paint();
  }
  function jobToolHTML(node){
    if(!legacyAuthoring()||catalogFeature()&&(node.api_binding||!jobConnected(node))){
      if(!catalogFeature())return apiUnavailableHTML();
      const status=toolStatus(node,orderedNodes().filter(item=>item.type==='j')),label=node.api_binding?'도구 변경':'도구 연결';
      const action=(mark='')=>canAuthor()?b(mark+label,'job_api_setup',`data-id="${esc(node.id)}" class="ew-author-link" aria-haspopup="dialog"`):'';
      const legacy=canAuthor()&&jobToolChoices().length?b('기존 도구 선택','job_tool_setup','class="ew-author-link" data-mutation aria-haspopup="dialog"'):'';
      // a job connected the older way keeps what it showed here: the one button, no card
      return `<section class="ew-job-tool-summary"><label>연결된 도구</label>${status.state?toolCardHTML(node,status,action()):action(icon('cb8e2'))}${legacy}</section>`;
    }
    const tool=jobTool(node),messages=state.operations?.shared_tool_messages||{},unavailable=node.shared_tool_id&&(!tool||tool.state!=='available'||tool.can_use===false);
    const reason=unavailable?(!tool?state.operations?.shared_tools_notice||messages.shared_tool_review_required:tool.state==='disabled'?messages.shared_tool_disabled:tool.unavailable_message||messages[tool.can_use===false?'shared_tool_forbidden':'shared_tool_review_required']):'';
    const warning=unavailable?`<div class="ew-job-tool-state" role="status">${icon('676c3')}<div><strong>지금은 이 작업을 실행할 수 없습니다</strong><p>${esc(reason||'관리자가 도구의 상태와 연결 설정을 확인해야 합니다.')}</p>${capability().is_admin?`<div class="ew-job-tool-admin">${b('도구 열기','shared_open',`data-id="${esc(node.shared_tool_id)}" class="ew-author-link"`)}<small>관리자에게만 보임</small></div>`:''}</div></div>`:'';
    const output = unavailable ? '' : jobOutputLabel(tool);
    return `<section class="ew-job-tool-summary">${state.operations?.shared_tools_notice?`<p role="status" class="ew-author-muted">${esc(state.operations.shared_tools_notice)}</p>`:''}<label>연결된 도구</label>${jobConnected(node)?`<div class="ew-job-tool-name"><span>${esc(tool?.name||'현재 연결 · 확인 필요')}</span>${!unavailable&&tool?.version ? `<small class="ew-author-tag">v${esc(tool.version)}</small>` : ''}${unavailable?'<small class="ew-author-tag" data-state="review_required">도구 확인 필요</small>':''}</div>${warning}${output ? `<dl class="ew-job-output"><dt>돌려주는 것</dt><dd>${esc(output)}</dd></dl>` : ''}${jobValuesHTML(node)}`:`${canAuthor()?b('＋ 도구 연결','job_tool_setup','class="ew-author-link ew-job-connect" data-mutation aria-haspopup="dialog"'):''}<p class="ew-procedure-unconnected">할 일을 고르고 질문에 답한 뒤 도구를 연결합니다.</p><p class="ew-author-muted">필요한 도구가 없으면 관리자에게 요청하세요.</p>`}${scopeLoading?'<p role="status">받는 중</p>':''}</section>`;
  }
  // How a person confirms a job: once for the whole job, or item by item with the items typed here.
  // The kinds that take their items from a tool result stay available behind 다른 방식.
  function checkItemRowHTML(item,index,last){
    return `<li><span aria-hidden="true">${index+1}</span><input type="hidden" name="check_item_id" value="${esc(item.id)}"><input id="ew-check-item-${index}" name="check_item_name" value="${esc(item.name)}" maxlength="160" autocomplete="off" aria-label="${last?'새 확인 항목':'확인 항목 '+(index+1)}"${last?' placeholder="항목 추가"':''}>${last?'<i aria-hidden="true"></i>':checkItemRemoveHTML(item,index)}</li>`;
  }
  function checkItemRemoveHTML(item,index){return b('×','check_item_remove',`data-item="${esc(item.id)}" aria-label="확인 항목 ${index+1} 삭제"`);}
  function checkItemsHTML(node){
    const items=Array.isArray(node.confirmation_items)?node.confirmation_items:[];
    return `<div class="ew-check-items"><span class="ew-job-field-label">확인 항목</span><ol>${items.map((item,index)=>checkItemRowHTML(item,index,false)).join('')}${items.length<100?checkItemRowHTML({id:'check-'+workUI.newId(),name:''},items.length,true):''}</ol></div>`;
  }
  // Typing in the last row adds the next empty row. The row in use stays in place: redrawing the input would
  // break a Korean syllable that is still being composed. Without a real list to add to, the caller redraws.
  function growCheckItems(target,index){
    const row=target.closest?.('li'),list=row?.parentElement;if(!row?.insertAdjacentHTML||!list?.insertAdjacentHTML)return false;
    const id=row.querySelector?.('[name=check_item_id]')?.value||'';
    target.removeAttribute('placeholder');target.setAttribute('aria-label','확인 항목 '+(index+1));row.querySelector('i')?.remove();row.insertAdjacentHTML('beforeend',checkItemRemoveHTML({id},index));
    if(index+1<100)list.insertAdjacentHTML('beforeend',checkItemRowHTML({id:'check-'+workUI.newId(),name:''},index+1,true));
    return true;
  }
  function humanConfirmHTML(node,options){
    const block=node.result_block||'human_confirm',main={human_confirm:'한 번에 확인',checklist:'항목마다 체크'},others=Object.entries(options).filter(([value])=>!Object.hasOwn(main,value));
    const radio=(value,label)=>`<label><input type="radio" name="result_block" value="${esc(value)}" ${block===value?'checked':''}><span>${esc(label)}</span></label>`;
    return `<fieldset class="ew-job-method" role="radiogroup"><legend>확인 방식</legend><div>${Object.entries(main).map(([value,label])=>radio(value,label)).join('')}</div></fieldset>${block==='checklist'?checkItemsHTML(node):''}${others.length?`<details class="ew-confirm-more"${others.some(([value])=>value===block)?' open':''}><summary>다른 방식</summary><div class="ew-job-method"><div>${others.map(([value,label])=>radio(value,label)).join('')}</div></div></details>`:''}`;
  }
  function jobHTML(node){
    const stage=nodes(editor).find(item=>item.id===(node.parent_id||node.parent)),siblings=orderedNodes().filter(item=>item.type==='j'&&(item.parent_id||item.parent)===stage?.id),index=siblings.findIndex(item=>item.id===node.id),mode=node.mode||'human',humanOptions={human_confirm:'사람 확인',checklist:'확인 항목 · 항목마다 체크',item_verdict:'항목별 판정',values:'사람이 정하는 값'};if(node.result_block&&!humanOptions[node.result_block])humanOptions[node.result_block]=workAuthoring.blocks[node.result_block]||node.result_block;
    const stageNumber = orderedNodes().filter(item => item.type === 't').findIndex(item => item.id === stage?.id) + 1;
    const assignment = assigneeHTML(node,'담당자 · 선택');
    const ai=`<p class="ew-author-muted">기존 AI 작업 설정을 유지합니다.</p>${area('job_guidance','수행 안내',jobGuidance(node))}${select('result_block','결과 형태',node.result_block||'human_confirm',workAuthoring.blocks)}${node.result_block==='item_verdict'?select('result_source_job_id','항목 목록의 근거 작업',node.result_source_job_id||'',{'':'근거 작업 선택',...Object.fromEntries(jobs(editor).filter(item=>item.id!==node.id).map(item=>[item.id,item.name]))}):''}${node.result_block==='ai_review'?`${select('completion_kind','이 작업의 완료 조건',node.completion?.kind||'review',{review:'초안 검토 완료',delivery:'실제 송부 완료 · 연결 전 차단',...(node.completion?.kind&&!['review','delivery'].includes(node.completion.kind)?{[node.completion.kind]:'기존 기준 · 게시 전 확인 필요'}:{})})}<p class="ew-author-note">본문의 검토 확정과 실제 송부 완료를 구분합니다. 송부 방식이 연결되기 전에는 실제 송부 완료를 확인할 수 없습니다.</p>${select('dependency_policy','보고 초안의 선행 확인',node.dependency_policy||'all_completed',{all_completed:'모두 완료된 근거만 사용',all_resolved:'모든 항목 판정이 기록되면 초안 가능 · 미승인 유지'})}`:''}${check('human_required','실행 후 사람이 확인해야 완료',node.human_confirmation!==false)}${area('completion_rule','완료 기준 설명',node.completion?.rule||'')}`;
    return `<section class="ew-job-detail"><header class="ew-job-detail-header">${b(icon('9acc8')+'단계와 작업','node','data-id="" class="ew-author-back"')}<span>/ ${stageNumber ? stageNumber+' ' : ''}${esc(stage?.name||'')}</span>${canAuthor()?b(icon('cb8e2'),'job_menu',`data-id="${esc(node.id)}" class="ew-job-menu-button" aria-label="${esc(node.name)} 메뉴" aria-expanded="${jobMenu===node.id}" aria-haspopup="menu"`):''}${jobMenu===node.id&&canAuthor()?`<div class="ew-job-menu" role="menu" aria-label="${esc(node.name)} 메뉴">${mutationButtons(node,index,siblings.length)}</div>`:''}</header><form id="ew-author-node"><section class="ew-job-card ew-job-main" data-job-mode="${esc(mode)}">${mode==='human'?'<div class="ew-job-col">':''}<label><span class="ew-job-field-label">작업 이름</span><input name="name" value="${esc(node.name)}" required maxlength="160"></label><fieldset class="ew-job-method" role="radiogroup"><legend>수행 방법</legend><div>${Object.entries({human:'사람이 확인',tool:'도구로 처리'}).map(([value,label])=>`<label><input type="radio" name="mode" id="ew-job-mode-${value}" value="${value}" ${mode===value?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>${mode==='tool'?`${jobToolHTML(node)}${jobResultHTML(node)}${jobConnected(node)&&jobResultMode(node)==='manual'?area('completion_rule','담당자 확인 기준',node.completion?.rule||''):''}`:mode==='human'?`${area('job_guidance','무엇을 확인하나요',jobGuidance(node),'placeholder="예: 설비 외관에 누수나 파손이 없는지 봅니다."')}</div><div class="ew-job-col">${humanConfirmHTML(node,humanOptions)}${area('completion_rule','완료 기준',node.completion?.rule||'','rows="1" class="ew-job-completion-rule" placeholder="예: 이상이 없으면 완료합니다."')}`:ai}${mode==='tool'?area('job_guidance','작업 안내 · 선택',jobGuidance(node)):''}<details class="ew-job-assignment"><summary>담당자 설정${node.assignee?' · 지정됨':''}</summary>${assignment}</details>${mode==='human'?'</div>':''}</section></form></section>`;
  }
  function captureJob(form,node){
    const v=new FormData(form),baseline=jobFormBaselines.get(form)||[],entries=Array.from(v.entries()),before=JSON.stringify(node),values=(list,name)=>list.filter(([key])=>key===name).map(([,value])=>value),changed=name=>JSON.stringify(values(entries,name))!==JSON.stringify(values(baseline,name)),group=names=>names.some(changed);
    for(const name of ['name','description','instructions','result_block','deadline_notes','effect_job_id','result_source_job_id','dependency_policy'])if(v.has(name)&&changed(name))node[name]=String(v.get(name));
    if(v.has('job_guidance')&&changed('job_guidance')&&String(v.get('job_guidance'))!==jobGuidance(node)){node.instructions=String(v.get('job_guidance'));node.description='';}
    if(jobConnected(node)&&v.has('result_confirmation')&&changed('result_confirmation')){const value=String(v.get('result_confirmation'));if(value==='manual'||value==='automatic'&&jobAutomaticSupported(node))node.human_confirmation=value!=='automatic';}
    if(changed('assignee')){const value=String(v.get('assignee')||''),person=people().find(item=>item.id===value);if(person)node.assignee=clone(person.value);else if(!value)delete node.assignee;}
    if(changed('tool_contract_id')){clearJobArgumentDrafts(node);const chosen=allTools().find(item=>item.id===v.get('tool_contract_id'));if(chosen){clearSharedGenerated(node);delete node.shared_tool_id;node.tool_contract_id=chosen.id;node.tool_reference=clone(chosen.reference||chosen.tool_reference);node.tool_contract_revision=chosen.revision;}else if(!v.get('tool_contract_id')){clearSharedGenerated(node);delete node.shared_tool_id;delete node.tool_contract_id;delete node.tool_reference;delete node.tool_contract_revision;}}
    if(group(['deadline_input','deadline_offset','deadline_timezone','deadline_calendar'])){const input=String(v.get('deadline_input')||'');if(input)node.deadline={...(typeof node.deadline==='object'?node.deadline:{}),input,offset_days:Number(v.get('deadline_offset')||0),timezone:String(v.get('deadline_timezone')||''),calendar:String(v.get('deadline_calendar')||'calendar')};else delete node.deadline;}
    if(group(['trigger_kind','trigger_offset','trigger_at'])){const kind=v.get('trigger_kind');if(kind==='offset')node.trigger={offset_seconds:Number(v.get('trigger_offset'))};else if(kind==='at')node.trigger={at:String(v.get('trigger_at')||'')};else delete node.trigger;}
    if(changed('human_required'))node.human_confirmation=v.has('human_required');
    if(changed('completion_rule'))node.completion={...(node.completion||{}),rule:String(v.get('completion_rule')||'')};
    if(changed('completion_kind')){node.completion={...(node.completion||{})};if(v.get('completion_kind')==='review')delete node.completion.kind;else node.completion.kind=String(v.get('completion_kind'));}
    if(changed('depends_on'))node.deps=[...new Set([...(node.deps||[]).filter(id=>!nodes(editor).some(item=>item.id===id)),...v.getAll('depends_on')])];
    if(changed('skills')){const known=new Set((resources.skills||[]).map(item=>item.id));node.skills=[...new Set([...(node.skills||[]).filter(id=>!known.has(id)),...v.getAll('skills')])];}
    if(group(['read_retry_count','read_retry_deadline'])){const count=String(v.get('read_retry_count')||''),deadline=String(v.get('read_retry_deadline')||'');if(count==='0')delete node.read_retry;else node.read_retry={...(node.read_retry||{}),count:count===''?null:Number(count),deadline_seconds:deadline===''?null:Number(deadline)};}
    if(changed('approvals_required'))node.approval_count=Number(v.get('approvals_required')||0);
    if(group(['effect_description','effect_job_id']))node.effect_criterion={...(node.effect_criterion||{}),description:String(v.get('effect_description')||''),...(node.effect_job_id?{job_id:node.effect_job_id}:{})};
    if(group(['condition_kind','condition_field','condition_op','condition_type','condition_value'])){const kind=v.get('condition_kind');if(kind!=='compound'){const raw=String(v.get('condition_value')||''),type=v.get('condition_type');let value=raw;if(type==='number')value=raw===''?null:Number(raw);else if(type==='boolean')value=raw==='true';else if(type==='list')try{value=JSON.parse(raw);}catch(_){}node.condition=kind?{field:kind==='factory'?'factory_id':String(v.get('condition_field')||''),op:String(v.get('condition_op')||'eq'),value}:null;}}
    if(group(['argument_source','argument_input','argument_scope','argument_constant','argument_result_job']))captureJobArgument(node,v,changed);
    if(entries.some(([key])=>key==='check_item_name')){
      // Rows are kept in order; a row left empty is dropped. Items outside a check list are not touched.
      const ids=values(entries,'check_item_id'),next=values(entries,'check_item_name').map((name,index)=>({id:String(ids[index]||''),name:String(name)})).filter(item=>item.name.trim()&&item.id);
      if(JSON.stringify(next)!==JSON.stringify(node.confirmation_items||[]))node.confirmation_items=next;
    }
    jobFormBaselines.set(form,entries);if(JSON.stringify(node)!==before)dirty=true;
  }
  function captureJobArgument(node,v,changed){
    const id=jobPanel(node).argument;if(!id)return;const schema=jobArgumentSchema(node).properties?.[id]||{},current=jobBindings(node)[id],draftKey=jobArgumentKey(node,id),prior=jobArgumentDrafts.get(draftKey)||{},source=String(v.get('argument_source')||prior.source||''),draft={...prior,source,error:''};let next;
    if(source==='input'){
      const inputId=String(v.get('argument_input')||current?.input||id);let field=(node.inputs||[]).find(item=>item.id===inputId);
      if(!field){const types={string:'text',integer:'number',number:'number',boolean:'boolean',array:'list',object:'text'};field={id:inputId,name:schema.title||sharedInputNames[id]||id,type:types[schema.type]||'text',required:(jobArgumentSchema(node).required||[]).includes(id),scope:'run',...(node.shared_tool_id?{source:{shared_tool_id:node.shared_tool_id}}:{})};(node.inputs||=[]).push(field);}
      if(field.scope!=='factory'&&changed('argument_scope'))field.scope=v.has('argument_scope')?'workflow':'run';next=current?.input===inputId?current:{input:inputId};
    }else if(source==='constant'){
      const raw=v.has('argument_constant')?String(v.get('argument_constant')):prior.constant??(current&&Object.hasOwn(current,'constant')?jobValueText(current.constant):'');draft.constant=raw;
      const type=schema.type||(current&&Object.hasOwn(current,'constant')?(current.constant===null?'null':Array.isArray(current.constant)?'array':typeof current.constant):'string');let value=raw;
      try{if(type!=='string'){value=JSON.parse(raw);const valid=type==='integer'?Number.isInteger(value):type==='number'?typeof value==='number'&&Number.isFinite(value):type==='array'?Array.isArray(value):type==='object'?value!==null&&typeof value==='object'&&!Array.isArray(value):type==='null'?value===null:typeof value===type;if(!valid)throw new Error('type');}next={constant:value};}catch(_){draft.error=(sharedTypeNames[type]||'값')+' 형식으로 넣어 주세요.';}
    }else if(source==='result'&&!node.shared_tool_id){const jobId=String(v.has('argument_result_job')?v.get('argument_result_job'):current?.result?.job_id||'');if((changed('argument_result_job')||changed('argument_source'))&&!jobId){const bindings=node.argument_bindings??node.execution?.argument_bindings;if(bindings)delete bindings[id];}else if(jobId&&jobs(editor).some(item=>item.id===jobId&&item.result_block==='list_confirm'))next=current?.result?.job_id===jobId?current:{result:{job_id:jobId,path:['items'],value_field:'id',confirmed:true}};}
    if(next)jobArgumentDrafts.delete(draftKey);else jobArgumentDrafts.set(draftKey,draft);if(draft.error)dirty=true;
    if(next){const bindings=node.argument_bindings??node.execution?.argument_bindings;if(bindings)bindings[id]=next;else node.argument_bindings={[id]:next};}
    const control=host?.querySelector?.('[name=argument_constant]');if(control){control.setAttribute?.('aria-invalid',draft.error?'true':'false');control.setCustomValidity?.(draft.error);}
  }
  async function changeJobMode(value){
    if(jobModePending||!canAuthor()||busy||!['human','tool'].includes(value))return;
    capture();const node=nodes(editor).find(item=>item.id===selectedNode);if(!node||node.type!=='j'||(node.mode||'human')===value)return;
    const context=key(),id=node.id,connection=JSON.stringify([node.shared_tool_id,node.tool_contract_id,node.tool_reference,node.api_binding,node.mode]);let accepted=true;
    if(node.mode==='tool'&&jobConnected(node)){jobModePending=true;try{accepted=await confirmDialog({title:'수행 방법을 바꿀까요?',html:'<p>연결한 도구와 도구가 자동으로 만든 입력·인자 연결·결과 형태를 정리합니다. 직접 만든 입력은 유지합니다.</p>',confirmLabel:'수행 방법 바꾸기'});}finally{jobModePending=false;}}
    const current=nodes(editor).find(item=>item.id===id);if(context!==key()||!canAuthor()||!current||connection!==JSON.stringify([current.shared_tool_id,current.tool_contract_id,current.tool_reference,current.api_binding,current.mode]))return;
    if(accepted){if(current.mode==='tool'&&jobConnected(current)){clearSharedGenerated(current);if(current.api_binding){delete current.api_binding;current.deps=(current.deps||[]).filter(id=>!(current.api_generated_deps||[]).includes(id));delete current.api_generated_deps;current.inputs=(current.inputs||[]).filter(f=>!f.source?.api_operation_id);current.result_block='human_confirm';}delete current.shared_tool_id;delete current.tool_contract_id;delete current.tool_contract_revision;delete current.tool_reference;}current.mode=value;current.human_confirmation=true;clearJobArgumentDrafts(current);dirty=true;stash();}
    focusRequest={field:'[name="mode"][value="'+(current.mode||'human')+'"]'};paint();
  }
  async function toggleJobDisclosure(action,id,{close=false}={}){
    capture();const node=nodes(editor).find(item=>item.id===selectedNode);if(!node||node.type!=='j')return;const panel=jobPanel(node),argument=action==='job_argument',open=argument?panel.argument===id:panel[id],context=key(),targetId=argument?'ew-job-argument-'+id:'ew-job-section-'+id,element=host?.querySelector?.('#'+targetId),reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(open&&element?.animate&&!reduced){const animation=element.animate([{opacity:1,height:element.scrollHeight+'px'},{opacity:0,height:'0px'}],{duration:150,easing:'ease-in',fill:'forwards'});try{await animation.finished;}catch(_){}finally{animation.cancel();}if(context!==key()||selectedNode!==node.id)return;}
    if(argument)panel.argument=open||close?'':id;else if(['completion','advanced'].includes(id))panel[id]=!open&&!close;
    focusAction(action,id);paint();const next=host?.querySelector?.('#'+targetId);if(!open&&!close&&next?.animate&&!reduced)next.animate([{opacity:0,height:'0px'},{opacity:1,height:next.scrollHeight+'px'}],{duration:200,easing:'ease-out'});
  }
  function jobDetailEvent(event){
    const target=event.target,node=editor&&nodes(editor).find(item=>item.id===selectedNode);if(node?.type!=='j')return null;
    if(['input','change'].includes(event.type)&&target.name==='mode'){if(event.type==='change')changeJobMode(target.value).catch(reason=>{error=reason.message;paint();});return {handled:true,preventDefault:false};}
    if(['input','change'].includes(event.type)&&target.name==='result_block'&&target.type==='radio'){if(event.type==='change'){capture();focusRequest={field:'[name="result_block"][value="'+target.value+'"]'};paint();}return {handled:true,preventDefault:false};}
    if(target.name==='check_item_name'){
      const index=Number(String(target.id).slice('ew-check-item-'.length)),next=()=>host.querySelector?.('#ew-check-item-'+(index+1));
      // Enter moves to the next row. While a syllable is being composed the key belongs to the input method.
      if(event.type==='keydown'&&event.key==='Enter'){if(event.isComposing||event.keyCode===229)return {handled:true,preventDefault:false};capture();next()?.focus?.({preventScroll:true});return {handled:true,preventDefault:true};}
      if(event.type==='input'){capture();if(!next()&&String(target.value).trim()&&!growCheckItems(target,index))paint();return {handled:true,preventDefault:false};}
      if(event.type==='change'){capture();return {handled:true,preventDefault:false};}
    }
    if(['input','change'].includes(event.type)&&target.name==='result_confirmation'){if(event.type==='change'){capture();focusRequest={field:'[name="result_confirmation"][value="'+target.value+'"]'};paint();}return {handled:true,preventDefault:false};}
    if(event.type==='change'&&target.name==='tool_contract_id'){capture();paint();return {handled:true,preventDefault:false};}
    if(['input','change'].includes(event.type)&&String(target.name||'').startsWith('argument_')){capture();paint();return {handled:true,preventDefault:false};}
    if(event.type==='keydown'&&event.key==='Escape'&&!target.closest?.('.ew-shared-picker')){const argument=target.closest?.('.ew-job-argument-editor'),section=target.closest?.('.ew-job-section-content'),panel=jobPanel(node);if(argument||String(target.name||'').startsWith('argument_')||target.dataset?.authorAction==='job_argument'&&panel.argument===target.dataset.id){toggleJobDisclosure('job_argument',panel.argument,{close:true});return {handled:true,preventDefault:true};}const id=section?.parentElement?.id?.replace('ew-job-section-','')||(target.dataset?.authorAction==='job_section'?target.dataset.id:target.name==='human_required'&&node.mode==='tool'?'completion':['assignee','description','depends_on','skills','read_retry_count','read_retry_deadline','deadline_notes','deadline_input','deadline_offset','deadline_timezone','deadline_calendar','trigger_kind','trigger_offset','trigger_at','condition_kind','condition_field','condition_op','condition_type','condition_value'].includes(target.name)||target.name==='instructions'&&node.mode==='tool'?'advanced':'');if(id&&panel[id]){toggleJobDisclosure('job_section',id,{close:true});return {handled:true,preventDefault:true};}}
    if(event.type==='click'){const control=target.closest?.('[data-author-action]'),action=control?.dataset?.authorAction;if(control&&!control.disabled&&['job_section','job_argument','job_argument_close'].includes(action)){toggleJobDisclosure(action==='job_argument_close'?'job_argument':action,control.dataset.id,{close:action==='job_argument_close'});return {handled:true,preventDefault:true};}}
    return null;
  }
  function readRetryHTML(node){if(node.mode!=='tool'||node.result_block==='change_request')return '';return `<fieldset><legend>읽기 실패 시 재조회</legend><div class="ew-author-fields">${textInput('read_retry_count','추가 재조회 횟수 · 0이면 사용 안 함',node.read_retry?.count ?? 0,'type="number" min="0" max="3"')}${textInput('read_retry_deadline','전체 조회·재조회 제한 · 초',node.read_retry?.deadline_seconds ?? '','type="number" min="1" max="300"')}</div><p class="ew-author-note">허용된 읽기 기능의 명확한 실패만 첫 조회부터 지정한 시간과 추가 횟수 안에서 재조회합니다. 부분 결과·결과 불명·변경 요청은 자동 재실행하지 않으며 매번 현재 권한을 확인합니다. 각 시도와 기존 결과는 별도로 보존합니다.</p></fieldset>`;}
  function nodeHTML(diff){const node=nodes(editor).find(n=>n.id===selectedNode);if(!node)return structureHTML(diff);if(node.type==='j')return jobHTML(node);const resultBinding=Object.entries(node.argument_bindings || {}).find(([,binding])=>binding.result),deadline=typeof node.deadline==='object'&&node.deadline?node.deadline:{};const matched=allTools().find(t=>JSON.stringify(t.reference || t.tool_reference)===JSON.stringify(node.tool_reference)),toolSelection=node.tool_contract_id || matched?.id || (node.tool_reference?'__existing__':'');const toolOptions={'':'도구 없음',...optionList(allTools().filter(t=>t.state==='approved'||t.status==='approved'))};if(toolSelection&&!toolOptions[toolSelection])toolOptions[toolSelection]='현재 연결 · 재검사 필요';return `${b(icon('eb94a')+'단계와 작업','node','data-id="" class="ew-author-back"')}<h2>${esc(node.name)}</h2>${node.mode==='tool'&&!node.shared_tool_id&&!node.tool_contract_id&&!node.tool_reference?'<p class="ew-author-note ew-procedure-unconnected">도구 연결 전 · 사용하는 도구에서 확인된 도구를 고른 뒤 초안을 저장하고 게시 전 확인을 해 주세요.</p>':''}<form id="ew-author-node"><div class="ew-author-fields">${textInput('name',node.type==='t'?'단계 이름':'작업 이름',node.name,'required maxlength="160"')}${area('description','설명',node.description || '')}${area('instructions','수행 안내',node.instructions || '')}${node.type==='j'?`${assigneeHTML(node)}${select('mode','수행 방식',node.mode || 'human',{human:'사람 확인',tool:'도구 실행',ai:'AI 초안'})}${select('result_block','결과 형태',node.result_block || 'human_confirm',workAuthoring.blocks)}${node.mode==='ai'&&node.result_block==='item_verdict'?select('result_source_job_id','항목 목록의 근거 작업',node.result_source_job_id || '',{'':'근거 작업 선택',...Object.fromEntries(jobs(editor).filter(item=>item.id!==node.id).map(item=>[item.id,item.name]))}):''}${sharedPickerHTML(node,toolSelection,toolOptions)}${check('human_required','실행 후 사람이 확인해야 완료',node.human_confirmation!==false)}<details class="ew-job-advanced"><summary>기한 · 예약 실행</summary><div class="ew-author-fields">${textInput('deadline_notes','기한 설명',node.deadline_notes || (typeof node.deadline==='string'?node.deadline:''))}${select('deadline_input','기한 계산의 날짜 입력',deadline.input || '',{'':'계산 안 함',...Object.fromEntries(inputList(editor).filter(field=>field.type==='datetime').map(field=>[field.id,field.name || field.id]))})}${textInput('deadline_offset','기준 날짜에서 일수',deadline.offset_days ?? '','type="number" min="-3660" max="3660"')}${textInput('deadline_timezone','기한 계산 시간대',deadline.timezone || '','placeholder="예: Asia/Seoul"')}${select('deadline_calendar','날짜 기준',deadline.calendar || 'calendar',{calendar:'달력 날짜',business:'영업일 · 공휴일 달력 필요'})}${select('trigger_kind','예약 실행 시점',node.trigger?.at?'at':node.trigger?.offset_seconds!==undefined?'offset':'',{'':'선행 조건 충족 후',offset:'회차 시작에서 지정 시간 후',at:'지정한 시각'})}${textInput('trigger_offset','회차 시작 후 · 초',node.trigger?.offset_seconds ?? '','type="number" min="0" max="31622400"')}${textInput('trigger_at','예약 시각 · 시간대 포함',node.trigger?.at || '','placeholder="ISO 날짜·시각과 시간대"')}</div></details>`:''}</div><details class="ew-job-advanced"><summary>사람이 정하는 값</summary><div class="ew-advanced-content">${inputTable(node)}${b(icon('7d31f')+'값 추가','input_add','class="ew-author-link"')}</div></details>${node.type==='j'?`<details class="ew-job-advanced"><summary>결과와 완료</summary><div class="ew-advanced-content">${node.mode==='ai'&&node.result_block==='ai_review'?select('completion_kind','이 작업의 완료 조건',node.completion?.kind || 'review',{review:'초안 검토 완료',delivery:'실제 송부 완료 · 연결 전 차단',...(node.completion?.kind&&!['review','delivery'].includes(node.completion.kind)?{[node.completion.kind]:'기존 기준 · 게시 전 확인 필요'}:{})})+'<p class="ew-author-note">본문의 검토 확정과 실제 송부 완료를 구분합니다. 송부 방식이 연결되기 전에는 실제 송부 완료를 확인할 수 없습니다.</p>':''}${node.mode==='ai'&&node.result_block==='ai_review'?select('dependency_policy','보고 초안의 선행 확인',node.dependency_policy || 'all_completed',{all_completed:'모두 완료된 근거만 사용',all_resolved:'모든 항목 판정이 기록되면 초안 가능 · 미승인 유지'}):''}${area('completion_rule','완료 기준 설명',node.completion?.rule || '')}<h4>선행 작업</h4>${jobs(editor).filter(n=>n.id!==node.id).map(n=>check('depends_on',n.name,(node.deps || []).includes(n.id)).replace('name="depends_on"','name="depends_on" value="'+esc(n.id)+'"')).join('')}${!jobs(editor).some(n=>n.id!==node.id)?'<p class="ew-author-muted">다른 작업이 없습니다.</p>':''}</div></details>${node.mode==='tool'&&!node.shared_tool_id?`<details class="ew-job-advanced"><summary>확정 목록에서 도구 인자 연결</summary><div class="ew-advanced-content"><p class="ew-author-muted">완전 조회 후 사람이 확정한 현재 목록의 ID만 전달합니다. 목록을 다시 조회·수정하면 후속 근거를 재확인합니다.</p>${textInput('result_argument','목록을 받을 Native 인자',resultBinding?.[0] || '')}${select('result_job_id','확정한 목록 작업',resultBinding?.[1]?.result?.job_id || '',{'':'연결 안 함',...Object.fromEntries(jobs(editor).filter(item=>item.id!==node.id&&item.result_block==='list_confirm').map(item=>[item.id,item.name]))})}</div></details>`:''}${readRetryHTML(node)}<details class="ew-job-advanced"><summary>적용 조건</summary><div class="ew-advanced-content"><p class="ew-author-muted">속성이 없으면 확인 필요 상태로 남습니다.</p>${conditionHTML(node)}</div></details><details class="ew-job-advanced"><summary>스킬 · 지침 연결</summary><div class="ew-advanced-content">${skillsHTML(node)}</div></details>${node.result_block==='change_request'?`<details class="ew-job-advanced"><summary>EES 변경 요청</summary><div class="ew-advanced-content">${select('approvals_required','요청 승인',String(node.approval_count || 0),{'0':'필요 없음 · 최종 확인 필요','1':'서로 다른 담당자 1명','2':'서로 다른 담당자 2명'})}${textInput('effect_job_id','실행 후 효과 확인 작업 ID',node.effect_job_id || node.effect_criterion?.job_id || '')}${area('effect_description','확인할 효과와 판단 근거',node.effect_criterion?.description || '')}</div></details>`:''}`:''}<div class="ew-author-inline">${b('위로','move_up')}${b('아래로','move_down')}${b('삭제','delete_node')}</div></form>`;}
  function skillsHTML(node,plain=false){
    const selected=node.skills || [],known=new Set((resources.skills || []).map(skill=>skill.id));
    return `<p class="ew-author-muted">현재 ${plain?'':'Native '}권한으로 사용할 수 있는 스킬을 연결합니다. 스킬이 없어도 사람 작업을 작성할 수 있습니다.</p>${resourcesLoading?'<p role="status">스킬 목록을 확인하고 있습니다.</p>':''}${resourcesError?`<p class="ew-author-warning">${esc(plain?resourcesError.replace('Native 스킬','스킬'):resourcesError)}</p>`:''}${(resources.skills || []).map(skill=>check('skills',skill.name || skill.id,selected.includes(skill.id)).replace('name="skills"','name="skills" value="'+esc(skill.id)+'"')).join('')}${selected.filter(id=>!known.has(id)).map(id=>`<p class="ew-author-muted">${esc(id)} · 기존 연결 · 현재 접근 확인 필요 ${b('연결 해제','skill_remove',`data-id="${esc(id)}"`)}</p>`).join('')}${resourcesLoaded&&!(resources.skills || []).length?`<p class="ew-author-muted">사용 가능한 스킬이 없습니다. 기존 ${plain?'':'Native '}스킬 관리에서 작성할 수 있습니다.</p>`:''}`;
  }
  async function loadResources(){const generation=epoch;resourcesLoading=true;resourcesError='';try{const result=await callbacks.resources();if(generation!==epoch)return;capture();resources={skills:result.skills || [],available:result.available!==false};resourcesLoaded=true;if(!resources.available)resourcesError='Native 스킬 목록을 확인하지 못했습니다. 기존 연결은 유지합니다.';}catch(reason){if(generation===epoch){resources={skills:[],available:false};resourcesLoaded=true;resourcesError='Native 스킬 목록을 읽지 못했습니다. 기존 연결은 유지합니다.';}}finally{if(generation===epoch){resourcesLoading=false;paint();}}}
  function inputTable(node){const inputs=node.inputs || [];return `<table><thead><tr><th>값 이름</th><th>형식</th><th>쓰이는 곳</th><th>저장 범위</th><th>편집</th></tr></thead><tbody>${inputs.map(input=>`<tr><td>${canAuthor()?b(esc(input.name || input.title || input.id),'input_edit',`data-id="${esc(input.id)}"`):esc(input.name || input.title || input.id)}</td><td>${esc(workAuthoring.inputTypes[input.type] || input.type)}</td><td>${esc(input.tool_argument || input.description || '미연결')}</td><td>${esc({workflow:'업무 설정',factory:'공장별',run:'이번 진행 건'}[input.scope] || '이번 진행 건')}</td><td>${b('삭제','input_delete',`data-id="${esc(input.id)}" aria-label="${esc(input.name || input.id)} 삭제"`)}</td></tr>`).join('') || '<tr><td colspan="5">선언한 값이 없습니다.</td></tr>'}</tbody></table>`;}
  function conditionHTML(node){const c=node.condition&&typeof node.condition==='object'?node.condition:{};return `<div class="ew-author-fields">${select('condition_kind','조건 종류',c.all||c.any?'compound':c.field==='factory_id'?'factory':c.field?'attribute':'',{'':'모든 공장',attribute:'공장 속성',factory:'특정 공장',...(c.all||c.any?{compound:'기존 복합 조건 유지'}:{})})}${textInput('condition_field','공장 속성 ID',c.field || '')}${select('condition_op','비교',c.op || 'eq',{eq:'같음',ne:'다름',in:'목록에 포함',not_in:'목록에 없음',gt:'초과',gte:'이상',lt:'미만',lte:'이하'})}${textInput('condition_value','비교 값',Array.isArray(c.value)?JSON.stringify(c.value):String(c.value ?? ''))}${select('condition_type','값 형식',Array.isArray(c.value)?'list':typeof c.value==='boolean'?'boolean':typeof c.value==='number'?'number':'text',{text:'문자',number:'숫자',boolean:'예 / 아니오',list:'목록 · JSON 배열'})}</div>`;}
  function definitionFieldEvent(event){
    const target=event.target,key=target.dataset?.definitionField,jobId=target.dataset?.judgmentJobId;
    if(!jobId||!['label','status','consequence'].includes(key))return false;
    if(!canAuthor())return true;
    if(!['input','change'].includes(event.type))return false;
    const node=jobs(editor).find(item=>item.id===jobId),index=Number(target.dataset.judgmentIndex);
    if(!node||!nodeJudgments(node)?.[index]||(nodeJudgments(node)[index][key] ?? '')===target.value)return true;
    if(!node.judgments)node.judgments=clone(nodeJudgments(node));
    node.judgments[index][key]=target.value;dirty=true;justPublished='';stash();updateFooter();return true;
  }
  const ruleJobs=()=>jobs(editor).filter(node=>['checklist','item_verdict'].includes(node.result_block));
  const ruleNode=()=>ruleJobs().find(node=>node.id===ruleNodeId) || ruleJobs()[0];
  const nodeJudgments=node=>node?.judgments || editor.judgments || defaultJudgments;
  function rulesHTML(){
    const node=ruleNode(),words=node?nodeJudgments(node):[],guidance=node?.suggestion_rules || {},rules=guidance.rules || [];
    const jobOptions=Object.fromEntries(ruleJobs().map(job=>{const stage=nodes(editor).find(item=>item.id===(job.parent_id || job.parent));return [job.id,(stage?stage.name+' · ':'')+job.name];}));
    const rows=words.map((word,index)=>{const attrs=`data-judgment-job-id="${esc(node.id)}" data-judgment-index="${index}"`;return `<section class="ew-judgment-definition"><div class="ew-author-heading"><h4>판정 ${index+1}</h4>${b('삭제','judgment_delete',`data-id="${index}" class="ew-author-link" aria-label="${esc(word.label||'판정 '+(index+1))} 삭제"`)}</div><div class="ew-author-fields">${textInput('judgment_label','판정 단어',word.label,`${attrs} data-definition-field="label" maxlength="80"`)}${select('judgment_status','기본 상태',word.status,judgmentStates,`${attrs} data-definition-field="status"`)}${area('judgment_consequence','이 판정이면 · 후속 설명',word.consequence||'',`${attrs} data-definition-field="consequence"`)}</div></section>`;}).join('');
    const legacy=node&&(node.suggestion_rules||node.confirmation_notes)?`<details class="ew-author-legacy-rules"><summary>기존 제안 설정</summary><form id="ew-author-rules">${area('suggestion_description','제안 기준',guidance.description||'')}${check('suggestion_provisional','임시값 · 확인 필요',guidance.provisional!==false)}<ol class="ew-author-rule-list">${rules.map((rule,index)=>`<li><span>${esc(rule.condition)}</span><span>→ ${rule.judgment_id?esc(words.find(word=>word.id===rule.judgment_id)?.label||'판정 연결 확인')+' 제안':'제안 없음 · 사람이 판단'}</span>${b('편집','suggestion_edit',`data-id="${index}" class="ew-author-link"`)}</li>`).join('')}</ol>${b('제안 규칙 추가','suggestion_add','class="ew-author-link"')}<fieldset><legend>사람만 고를 수 있는 판정</legend>${words.map(word=>check('human_only:'+word.id,word.label,(guidance.human_only_judgment_ids||[]).includes(word.id))).join('')}</fieldset>${area('confirmation_notes','확정 후 수정 방법 · 확인 사항',node.confirmation_notes||'')}</form><p class="ew-author-muted">기존 제안 지침을 보존합니다. 판정은 사람이 확정합니다.</p></details>`:'';
    const policy=(title,key,normal,label,notesKey,notesLabel)=>`<section class="ew-author-policy-row"><h4>${title}</h4><p>${esc(!editor[key]||editor[key]===normal?label:'기존 정책 · 지원 여부 확인 필요')}</p>${area(notesKey,notesLabel,editor[notesKey]||'')}</section>`;
    return `<section class="ew-author-rule-card"><h3>판정 규칙</h3><p class="ew-author-muted">확인 항목·항목별 판정 작업에서 사용하는 단어와 뜻을 정합니다. 단순 확인이나 문서 목록 확정에는 만들지 않아도 됩니다.</p>${node?`${select('rule_job_id','작업',node.id,jobOptions)}<div class="ew-author-heading"><h4>판정 단어</h4><small>각 단어를 기본 상태 하나에 연결</small></div>${rows}${b('＋ 판정 단어 추가','judgment_add','class="ew-author-link"')}<p class="ew-author-muted">후속 설명은 안내입니다. 이 설정만으로 다음 작업을 실행하거나 판정을 자동 확정하지 않습니다.</p>${legacy}`:'<div class="ew-author-empty"><p>판정 규칙을 정할 작업이 없습니다.</p><p>작업 상세의 확인 방법에서 ‘확인 항목 · 항목마다 체크’ 또는 ‘항목별 판정’을 선택하면 이곳에서 판정 단어를 정할 수 있습니다.</p></div>'+b('단계와 작업 보기','node','data-id="" class="ew-author-link"')}</section><details class="ew-author-rule-policy"><summary>업무 전체 완료·송부 정책</summary><form id="ew-author-policies">${policy('업무 완료 정책','completion_policy','all_required_approved','모든 필수 항목이 완료 판정이어야 완료','completion_notes','업무 완료 정책 설명')}${policy('미승인 항목 후속 정책','unapproved_policy','hold','보류 · 자동 포함·제외하지 않음','unapproved_notes','미승인 후속 검토 사항')}${policy('결과 송부 정책','delivery_policy','draft_only','결과 초안 저장 · 실제 송부 미연결','delivery_notes','결과 송부 검토 사항')}<p class="ew-author-muted">미승인 항목 처리와 실제 송부는 자동으로 수행하지 않습니다.</p></form></details>`;
  }
  async function editJudgment(index){
    const node=ruleNode();if(!node)return;const words=nodeJudgments(node),existing=index===null?null:words[index];if(index!==null&&!existing)return;
    const value=await formDialog(existing?'판정 단어 편집':'판정 단어 추가',`<div class="ew-author-fields">${textInput('label','판정 단어',existing?.label || '','required maxlength="80"')}${select('status','기본 상태',existing?.status || 'unknown',judgmentStates)}${area('consequence','이 판정이면 · 후속 설명',existing?.consequence || '')}</div><p>후속 설명은 안내입니다. 실제 선행 관계와 완료 정책은 구조에서 정합니다.</p>`);
    if(!value)return;if(!value.label?.trim()){error='판정 단어를 입력해 주세요.';paint();return;}
    node.judgments=clone(words);const judgment={...(existing || {id:'judgment-'+workUI.newId()}),label:value.label.trim(),status:value.status,consequence:value.consequence || ''};if(existing)node.judgments[index]=judgment;else node.judgments.push(judgment);dirty=true;stash();paint();
  }
  async function editSuggestion(index){
    const node=ruleNode();if(!node)return;const guidance=node.suggestion_rules || {},rules=guidance.rules || [],existing=index===null?null:rules[index];if(index!==null&&!existing)return;
    const answer=await formDialog(existing?'AI 제안 규칙 편집':'AI 제안 규칙 추가',`<div class="ew-author-fields">${area('condition','조건',existing?.condition || '','required maxlength="2000"')}${select('judgment_id','제안 결과',existing?.judgment_id || '',{'':'제안 없음 · 사람이 판단',...optionList(nodeJudgments(node).filter(word=>!(guidance.human_only_judgment_ids || []).includes(word.id)).map(word=>({id:word.id,name:word.label})))})}</div><p>위에서부터 차례로 참고하는 제안 지침입니다. 판정을 자동 확정하지 않습니다.</p>`);
    if(!answer)return;if(!answer.condition?.trim()){error='제안 조건을 입력해 주세요.';paint();return;}
    node.suggestion_rules={provisional:true,...guidance,rules:clone(rules)};const rule={...(existing || {id:'rule-'+workUI.newId()}),condition:answer.condition.trim(),outcome:answer.judgment_id?'judgment':'none',judgment_id:answer.judgment_id || ''};if(existing)node.suggestion_rules.rules[index]=rule;else node.suggestion_rules.rules.push(rule);dirty=true;stash();paint();
  }
  function historyHTML(){const versions=record?.versions||state.versions||[];return `<section class="ew-author-history"><div class="ew-author-heading"><h3>게시 기록</h3><small>${versions.length}개</small></div>${versions.length?`<ol>${versions.map(version=>{const at=version.published_at||version.created_at||'',rev=version.draft_revision??version.revision;return `<li><div><strong>게시 v${esc(version.version)}</strong>${rev!==undefined?`<small>저장본 r${esc(rev)}</small>`:''}</div>${at?`<time>${esc(workUI.time?.(at)||at)}</time>`:''}${version.publisher_name||version.publisher||version.published_by?`<p>${esc(version.publisher_name||version.publisher||version.published_by)}</p>`:''}${version.definition?`<details><summary>게시 내용</summary><pre>${esc(JSON.stringify(version.definition,null,2))}</pre></details>`:''}</li>`;}).join('')}</ol>`:'<p class="ew-author-empty">아직 게시한 버전이 없습니다. ‘게시’를 누르면 첫 기록이 생깁니다.</p>'}<p class="ew-author-muted">기존 진행 건은 시작할 때의 게시 버전과 기록을 유지합니다.</p>${legacySchedulesHTML()}</section>`;}
  // ---- 시험해 보기 (2026-11-20, design mock 21 revision 2; docs/mockups/ees-work/TASK.md#try-before-publish-implementation-20261124) ----
  // The rows are the work screen's rows (ees-work-view.js) drawn from this window's try. What the try adds is drawn
  // around them: the bar above, '고치기', '바뀜', '모두 적합' and a failure said under its row.
  const tryStorageKey='ees.work.try.window';
  // One random key per browser window and account, kept in sessionStorage when the browser allows it.
  function tryWindow(){
    if(tryWindowKey)return tryWindowKey;
    let stored=null;try{stored=JSON.parse(sessionStorage.getItem(tryStorageKey) || 'null');}catch(_){}
    if(stored?.actor===actor&&/^[!-~]{16,256}$/.test(stored.key || ''))tryWindowKey=stored.key;
    else{tryWindowKey=workUI.newId();try{sessionStorage.setItem(tryStorageKey,JSON.stringify({actor,key:tryWindowKey}));}catch(_){}}
    return tryWindowKey;
  }
  // A try is of one procedure in one work location: the factory chosen on the left is part of what it is, so the
  // try of another factory is never drawn or acted on while this one is read (PR #157 review).
  const tryKey=()=>JSON.stringify([actor,selection.system_id || '',workflowId(),selection.factory_id || '']);
  const tryCurrent=()=>tryView&&tryView.key===tryKey()?tryView:null;
  const tryBody=()=>({workflow_id:workflowId(),system_id:selection.system_id || '',factory_id:selection.factory_id || '',try_window:tryWindow()});
  // A try command carries this window's key; the launcher sends it without touching the work screen's error line.
  const trySend=(action,body,operations=false)=>callbacks.tryCommand(operations?'operations':'workspace/command',{action,...body,try_window:tryWindow()});
  // The content this window saved last (rule 4). Its hash comes with the save's reply, else with the first record of
  // that revision; publishing and unpublishing keep the content (see command()).
  function tryRemember(value){if(trySaved?.key===key()&&value?.revision===trySaved.revision&&value.draft_hash)trySaved.hash=value.draft_hash;}
  const tryOwnSave=flow=>Boolean(flow&&trySaved?.key===key()&&(trySaved.hash?flow.draft_hash===trySaved.hash:flow.revision===trySaved.revision));
  const tryOutdated=(run,flow)=>Boolean(run?.try?.draft_hash&&flow?.draft_hash&&run.try.draft_hash!==flow.draft_hash);
  // The newer of the record the editor holds and the one the last try read brought.
  const tryFlow=view=>(record?.revision ?? -1)>(view?.workflow?.revision ?? -1)?record:view?.workflow || record || {};
  const tryClock=value=>{const date=new Date(value);return Number.isNaN(date.valueOf())?String(value || ''):new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false}).format(date);};
  // A line under the bar. A command's line belongs to the try it was about and goes when another try arrives; a
  // failed read's line (readError) goes with the next read that works.
  function trySay(message,run=tryCurrent()?.run?.id || ''){const view=tryCurrent();if(view){view.error=message;view.errorRun=run;}}
  // The saved content cannot be tried (decision 3): the server's reason is said in a box under the bar.
  const tryCannot=new Set(['execution_not_ready','factory_required','factory_not_found','invalid_factory']);
  // A job of the try still running, or a run of its stage still waiting: the server keeps such a try.
  const tryRunning=(run,operations={})=>Boolean(run&&(Object.values(run.jobs || {}).some(job=>job.status==='running')||(operations.scope_runs || []).some(scope=>scope.run_id===run.id&&['queued','running','waiting'].includes(scope.status))));
  // The start the server refused for the saved content it has now: try_open is about having no try, try_restart
  // about the try it was to replace.
  function tryRefusal(context,result){
    const refused=tryRefused;
    if(refused?.key!==context||refused.hash!==(result.workflow?.draft_hash || ''))return null;
    return (refused.action==='try_open'?!result.try:result.try?.id===refused.run)?refused:null;
  }
  // What a read asks to send: try_open when there is no try, try_restart when this window saved since (rule 4). A
  // start refused for the same saved content is not sent again; one refused while a job ran goes once nothing runs.
  function tryStartFor(context,result){
    const action=!result.try?'try_open':tryOutdated(result.try,result.workflow)&&tryOwnSave(result.workflow)?'try_restart':'';
    const refused=action?tryRefusal(context,result):null;
    if(refused?.action!==action)return action;
    if(refused.code!=='try_running'||tryRunning(result.try,result.operations))return '';
    tryRefused=null;return action;
  }
  // One start at a time per procedure (a second entry waits for it). It settles with the failure, if any, and keeps
  // a refusal for the saved content it was about. A conflict (another window saved at that moment), a try already gone
  // and a failure that is not the server's answer are not kept.
  function tryStart(context,action,result){
    const generation=epoch,hash=result.workflow?.draft_hash || '',run=result.try?.id || '';
    // A restart takes the procedure, system and factory with the try it replaces.
    const body=action==='try_open'?{...tryBody(),expected_revision:result.workflow?.revision ?? revision}:{...tryBody(),run_id:run,expected_revision:result.try.revision};
    const promise=new Promise(resolve=>resolve(trySend(action,body))).then(()=>null,reason=>reason || new Error('')).then(failure=>{
      if(tryOpening?.promise===promise)tryOpening=null;
      if(failure?.code&&!['revision_conflict','run_not_found','workspace_unavailable'].includes(failure.code)&&generation===epoch&&context===tryKey())
        tryRefused={key:context,action,hash,run,code:failure.code,lines:action==='try_open'||tryCannot.has(failure.code)?String(failure.message || '').split('\n').filter(Boolean):null};
      return failure;
    });
    tryOpening={key:context,promise};
    return promise;
  }
  // Reads this window's try and draws it. open: there being none, one is started; this window having saved the
  // content since, a new one starts (rule 4); a save elsewhere is only announced. focus: 'enter' or 'first', taken
  // only while the person is where the action started (origin).
  async function loadTry({open=false,focus='',origin=null}={}){
    if(!callbacks.tryRead||!workflowId()||!editor||!canAuthor())return false;
    const context=tryKey(),generation=epoch,serial=++tryReads,current=()=>generation===epoch&&context===tryKey()&&serial===tryReads;
    if(!tryCurrent())tryView={key:context,run:null,operations:{},workflow:null,problem:null,error:'',errorRun:'',readError:'',loading:true};
    const read=async()=>{const value=await callbacks.tryRead(tryBody());if(value&&current())tryRemember(value.workflow);return value;};
    tryReading++;
    try{
      // A start already on its way for this procedure is waited for; then the try it made is read and drawn.
      while(tryOpening?.key===context){await tryOpening.promise;if(!current())return false;}
      let result=await read();if(!current()||!result)return false;
      for(let conflicts=0;open;){
        const action=tryStartFor(context,result);if(!action)break;
        const failure=await tryStart(context,action,result);if(!current())return false;
        // Another window saved at that moment, or the try to replace is gone: read again and decide once more.
        if(['revision_conflict','run_not_found'].includes(failure?.code)&&!conflicts){conflicts++;result=await read();if(!current()||!result)return false;continue;}
        // The box says a kept refusal; anything else is the server's line under the bar, for the try on screen.
        if(failure){if(!tryRefusal(context,result)?.lines)trySay(failure.message || '시험을 시작하지 못했습니다.',result.try?.id || '');break;}
        result=await read();if(!current()||!result)return false;
        break;
      }
      acceptTry(context,result);
    }catch(reason){if(!current())return false;tryView={...tryView,loading:false,readError:reason.message || '시험을 읽지 못했습니다.'};}
    finally{tryReading--;}
    paint();
    if(focus&&tryView?.run&&tryMayFocus(origin))tryFocusNext({first:focus==='first'||!tryView.run.try?.started});
    return true;
  }
  function acceptTry(context,result){
    // A try whose replacement the server refused because the saved content cannot be tried is not drawn: its rows are
    // of earlier content, and the box says why (decision 3).
    const lines=tryRefusal(context,result)?.lines || null;
    const run=result.try&&!lines?workNormalizeRun(clone(result.try),result.operations || {}):null;
    if(run&&tryUI.id!==run.id)tryUI=tryUIFor(run.id);
    const previous=tryView?.key===context?tryView:null,id=run?.id || '';
    tryView={key:context,run,operations:result.operations || {},workflow:result.workflow || null,problem:run?null:lines,error:previous?.errorRun===id?previous.error || '':'',errorRun:id,readError:'',loading:false};
  }
  // Entering the tab (click, arrow key or from a job's editor): unsaved edits are saved first, and the tab opens
  // only when that worked (rule 3).
  async function openTry({focus=true}={}){
    if(!canAuthor()||busy||!editor)return;
    const origin=tryFocusOrigin();
    if(unsaved()&&(!await saveProcedure()||unsaved()))return;
    // Entering again may send a start the server refused once more.
    if(tryRefused?.key===tryKey())tryRefused=null;
    // What is on screen is not shown meanwhile when a new try is coming: the box of a refusal, or the rows of earlier
    // content after a save from this window (its restart). '받는 중' until the try is read.
    const view=tryCurrent();
    if(view&&(view.problem||view.run&&trySaved?.key===key()&&!(trySaved.hash&&view.run.try?.draft_hash===trySaved.hash)))Object.assign(view,{run:null,problem:null,loading:true});
    tab='try';selectedNode='';jobMenu='';stash();paint();
    await loadTry({open:true,focus:focus?'enter':'',origin});
  }
  // The launcher's refresh (every 2.5 s while a try job runs, else as usual) re-reads the try on screen.
  function refreshTry(){if(tab==='try'&&canAuthor()&&!tryReading&&!tryWork&&!tryOpening&&!tryLocked())loadTry({open:true});}
  const tryLocked=()=>Boolean(tryPending&&tryPending.key===tryKey());
  // Where the person is when an action starts. Afterwards the cursor moves only while the try is on screen and the
  // person is still there (or on the control a redraw put in its place), on nothing, or inside the try: what arrives
  // while they are in the chat, on another tab or in another field keeps their place (design mock 21 revision 2).
  function tryFocusOrigin(){const element=document.activeElement;return element&&element!==document.body?tryFocusKey(element):null;}
  function tryMayFocus(origin){
    if(tab!=='try'||!host||!tryCurrent())return false;
    const active=document.activeElement;
    if(!active||active===document.body||active.closest?.('#ew-try'))return true;
    return Boolean(origin)&&(active===origin.element||origin.attributes.length>0&&Boolean(host.contains?.(active))&&active.tagName===origin.tag&&origin.attributes.every(([name,value])=>active.getAttribute?.(name)===value));
  }
  // One try action at a time: a held key or a second click does nothing until it ends, and its controls stay off
  // meanwhile. task gets where the action started and gives back where the cursor goes after it, if anywhere.
  async function tryHeld(task){
    if(tryLocked()||tryWork||busy)return false;
    const hold={key:tryKey()},origin=tryFocusOrigin();tryPending=hold;
    let next=null;
    try{next=await task(origin);}
    finally{if(tryPending===hold){tryPending=null;setBusy(busy);}}
    if(typeof next==='function'&&tryMayFocus(origin))next();
    return true;
  }
  const tryActive=()=>tab==='try'&&Boolean(tryWork?.run||Object.values(tryCurrent()?.run?.jobs || {}).some(job=>job.status==='running'));
  function tryData(view=tryCurrent()){return {...state,run:view?.run || null,operations:view?.operations || {},workflow:record || state.workflow,capabilities:capability()};}
  // T10 · T11: what went wrong when a job of the try ran (decision 7). A failure thrown before an attempt is kept in
  // memory for that try and row; a recorded one is read from the attempt.
  const tryUnconnected=new Set(['api_target_forbidden','api_service_unconfigured','api_service_config_invalid','api_auth_required','api_auth_requires_tls','access_denied','api_forbidden']);
  function tryProblem(node,saved,attempt,run){
    const thrown=tryFailures.get(run.id)?.[node.id];
    if(thrown)return {kind:tryUnconnected.has(thrown.code)?'connect':'other',message:thrown.message};
    if(!attempt||!['failed','unknown'].includes(attempt.status)||saved.status==='running')return null;
    const result=attempt.result || {},code=result.error?.code,status=result.http_status ?? result.error?.http_status;
    if(code==='api_http_error'&&status===401)return {kind:'connect'};
    if(code==='api_http_error'&&[403,404].includes(status))return {kind:'open'};
    return {kind:'other',message:result.error?.message || ''};
  }
  // Rule 9: a result belongs to the values it ran with; a value typed since asks for another run.
  function tryRetyped(node,attempt,run,typed){
    if(!['tool','ai'].includes(node.mode)||!attempt||attempt.evidence_access||!['succeeded','partial','waiting_confirmation'].includes(attempt.status))return false;
    const blank=value=>value===undefined||value===null||value===''||Array.isArray(value)&&!value.length;
    return workStageAskFields(node,run.definition || {}).some(field=>{const value=Object.hasOwn(typed,field.id)?typed[field.id]:run.inputs?.[field.id],ran=attempt.inputs?.[field.id];return !(blank(value)&&blank(ran))&&!workValuesEqual(value,ran);});
  }
  // The rows of each stage, in order. A job placed outside every stage has no row, as on the work screen.
  function tryGroups(view,data){
    const run=view.run,definition=run.definition || {},typed=tryValues.get(tryKey()) || {},problems={},failures={},retyped={};
    for(const node of Object.values(definition.nodes || {})){
      if(node?.type!=='j')continue;
      const saved=run.jobs?.[node.id] || {},attempt=(run.attempts || []).find(item=>item.id===(saved.attempt_id || saved.current_attempt));
      const problem=tryWork?.run===node.id?null:tryProblem(node,saved,attempt,run);
      if(problem){problems[node.id]=problem;if(problem.kind!=='other')failures[node.id]=problem.kind==='connect'?'연결 안 됨':'열 수 없음';}
      else if(tryRetyped(node,attempt,run,typed))retyped[node.id]=true;
    }
    const options={try:true,failures,retyped,running:tryWork?.run || ''};
    return workRunGroups(data,options).map(({stage,rows},index)=>({
      stage,number:index+1,rows:rows.map(row=>({...row,problem:problems[row.node.id] || null}))
    }));
  }
  const tryCounted=row=>!row.unsent&&row.state!=='excluded';
  const tryAllFit=groups=>{const rows=groups.flatMap(group=>group.rows).filter(tryCounted);return rows.length>0&&rows.every(row=>row.group==='result'&&row.tone==='ok');};
  // 게시 becomes the main button once this window's try of the current saved content went through (rule 12).
  function tryPassed(){const view=tryCurrent();return Boolean(view?.run?.try?.draft_hash&&view.run.try.draft_hash===record?.draft_hash&&tryAllFit(tryGroups(view,tryData(view))));}
  // The job to do now that asks for a value, is given one or says what went wrong is open, as on the work screen;
  // a name opens or closes another.
  function tryOpenRow(groups,run){
    if(tryUI.open!==null)return tryUI.open;
    const definition=run.definition || {};
    return groups.flatMap(group=>group.rows).find(row=>tryCounted(row)&&row.state!=='completed'&&(row.problem||workStageAskFields(row.node,definition).length||workStageGivenValues(row.node,definition,run).length))?.node.id || '';
  }
  // The row state the work screen keeps in its selection lives here, per try; none of it is saved for the account.
  function trySelection(data,groups){
    const scope=workStageValueScope(data,{factory_id:selection.factory_id});
    return {factory_id:selection.factory_id || '',stage_evidence:tryOpenRow(groups,data.run),stage_record:tryUI.record,stage_tool:tryUI.tool,stage_attempts:tryUI.attempts,stage_verdict_job:tryUI.menu,stage_values:{[scope]:tryValues.get(tryKey()) || {}},stage_value_errors:{[scope]:tryUI.errors},stage_notes:tryUI.notes};
  }
  function tryState(){const view=tryCurrent();if(!view?.run)return null;const data=tryData(view),groups=tryGroups(view,data);return {view,data,groups,selection:trySelection(data,groups)};}
  const tryRowIn=(now,id)=>now?.groups.flatMap(group=>group.rows).find(row=>row.node.id===id) || null;
  const tryRowOf=id=>tryRowIn(tryState(),id);
  function tryService(node){
    const catalog=catalogFeature(),api=catalog?.apis?.find(item=>item.id===node.api_binding?.operation_id),name=catalog?.services?.find(item=>item.id===api?.service_id)?.name || '';
    return {name,confluence:/confluence/i.test(name)||/^guide-confluence-/.test(node.api_binding?.operation_id || '')};
  }
  // One line of what went wrong and the one thing to do (rule 11). No place to set up a connection exists in the
  // product (the operator sets it on the Workflow server), so 'not connected' names who does it (decision 11).
  function tryProblemHTML(problem,node,fields){
    const field=fields[0],label=field?.name || field?.id || '',service=tryService(node);
    if(problem.kind==='connect')return `<div class="ew-try-problem" role="alert"><strong>${esc(service.name || (service.confluence?'Confluence':'서비스'))}에 연결되어 있지 않아요</strong><small>운영자가 Workflow 서버에서 연결을 설정해야 해요.</small></div>`;
    if(problem.kind==='open')return `<div class="ew-try-problem" role="alert"><strong>${service.confluence?(label?'이 '+esc(label)+'의 문서를 열 수 없어요':'이 문서를 열 수 없어요'):'이 값으로 찾을 수 없어요'}</strong><small>${service.confluence?'없는 문서이거나 볼 권한이 없어요.':'없거나 볼 권한이 없어요.'}</small>${label?b(esc(label)+' 고치기','try_refix',`data-id="${esc(node.id)}" data-field="${esc(field.id)}"`):''}</div>`;
    return `<div class="ew-try-problem" role="alert"><strong>실행하지 못했어요</strong>${problem.message?`<small>${esc(problem.message)}</small>`:''}</div>`;
  }
  function tryRowOptions(row,run){
    const {node}=row,fields=workStageAskFields(node,run.definition || {});
    const answered=row.attempts.length||row.saved.decision_history?.length||Object.keys(row.saved.decisions || {}).length;
    const editable=canAuthor()&&nodes(editor || {}).some(item=>item.id===node.id&&item.type==='j');
    return {try:true,changed:(run.try?.changed || []).includes(node.id)&&!answered,problem:row.problem?tryProblemHTML(row.problem,node,fields):'',fix:editable?b('고치기','try_fix',`data-id="${esc(node.id)}" class="ew-try-fix" aria-label="${esc(node.name+' 고치기')}"`):''};
  }
  // The bar stays above the rows: what this is, that the team does not see it, which saved content it tries. A newer
  // save from this window is not announced: its own restart replaces the try (rule 4).
  function tryBarHTML(view){
    const run=view?.run,flow=tryFlow(view),saved=run?run.try?.saved_at:flow.draft_saved_at,newer=Boolean(run)&&tryOutdated(run,flow)&&!tryOwnSave(flow);
    const running=Boolean(tryWork?.run)||Object.values(run?.jobs || {}).some(job=>job.status==='running');
    const reset=run&&(run.try?.started||newer)?b(newer?'새 저장본으로 처음부터':'처음부터','try_reset',`class="ew-text"${running?' aria-disabled="true"':''}`):'';
    return `<div class="ew-try-bar" id="ew-try-bar" role="status"><span class="ew-try-tag">시험</span><span>팀에 안 보임</span>${saved?`<small>${esc(tryClock(saved))} 저장본</small>`:''}${newer?`<span class="ew-try-note">새 저장본 있음 · ${esc(tryClock(flow.draft_saved_at))}</span>`:''}${reset}</div>`;
  }
  // AI jobs run with the model chosen here when more than one is offered: the work screen's control, above each stage
  // that has AI jobs. The choice is this window's for the procedure; nothing of it enters the account's saved screen.
  const tryModelOffer=view=>view?.operations?.error?[]:view?.operations?.models || [];
  function tryModel(view=tryCurrent()){const models=tryModelOffer(view),chosen=tryModels.get(key());return models.length===1?models[0].id:models.some(model=>model.id===chosen)?chosen:'';}
  function tryModelHTML(view,stage,rows){
    if(tryModelOffer(view).length<2||!rows.some(row=>row.node.mode==='ai'))return '';
    // The product's markup under an id of the try's own, so the work screen never reads this choice as its own.
    return `<div class="ew-stage-runtime">${workExecutionModelHTML(view.operations,tryModel(view)).replace('<select id="ees-work-execution-model">',()=>`<select id="ew-try-model-${esc(stage.id)}" data-try-model>`)}</div>`;
  }
  function tryHTML(){
    const view=tryCurrent(),run=view?.run;
    const cannot=view?.problem?`<div class="ew-try-problem" role="alert"><strong>시험을 시작할 수 없어요</strong>${view.problem.map(line=>`<small>${esc(line)}</small>`).join('')}${b('업무 내용에서 고치기','try_edit')}</div>`:'';
    const failed=[view?.readError,view?.error].filter(Boolean).map(line=>`<p role="alert" class="ew-author-error">${esc(line)}</p>`).join('');
    if(!run)return `<div class="ew-vd ew-try-rows" id="ew-try">${tryBarHTML(view)}${cannot}${failed}${!view||view.loading?'<p role="status" class="ew-author-muted">받는 중</p>':''}</div>`;
    const data=tryData(view),groups=tryGroups(view,data),rowsSelection=trySelection(data,groups);
    const stages=groups.map(({stage,number,rows})=>{const {completed,legend}=workStageTally(rows);return `${tryModelHTML(view,stage,rows)}<div class="ew-center-task-heading ew-stage-summary"><h3>${number} ${esc(stage.name)}</h3><span class="ew-stage-completed">${completed} / ${rows.length} 완료</span><div class="ew-center-counts">${legend}</div></div><div class="ew-vd-body ew-center-task-list">${rows.map((row,index)=>workStageRowHTML(row,data,rowsSelection,index+1,tryRowOptions(row,run))).join('') || '<p class="ew-empty">등록된 작업이 없습니다.</p>'}</div>`;}).join('') || '<p class="ew-empty">등록된 작업이 없습니다.</p>';
    const done=tryAllFit(groups)?'<p class="ew-try-done" role="status" tabindex="-1"><i class="ew-vd-dot" data-verdict="ok"></i>모두 적합</p>':'';
    return `<div class="ew-vd ew-try-rows" id="ew-try">${tryBarHTML(view)}${failed}${stages}${done}${workStageMenuHTML(data,rowsSelection,groups.flatMap(group=>group.rows))}</div>`;
  }
  // The product's verdict menu, placed under its control inside the try's frame.
  function placeTryMenu(){
    const frame=host?.querySelector?.('#ew-try'),menu=host?.querySelector?.('#ees-stage-verdict-menu'),trigger=[...(host?.querySelectorAll?.('[data-action="stage_verdict"]') || [])].find(item=>item.dataset?.jobId===tryUI.menu);
    if(frame?.getBoundingClientRect&&menu?.getBoundingClientRect&&trigger?.getBoundingClientRect)workPlaceStageMenu(frame,menu,trigger);
  }
  // Try rows have no data-author-action: a control is followed by the attributes the work screen matches it on.
  const tryFocusAttributes=['id','name','data-action','data-author-action','data-job-id','data-id','data-item-id','data-judgment-id','data-verdict','data-stage-attempt','data-tool-key','data-field','data-tab'];
  function tryFocusKey(element){return {element,tag:element.tagName,attributes:tryFocusAttributes.map(name=>[name,element.getAttribute?.(name) ?? null]).filter(([,value])=>value!==null)};}
  function tryRestoreFocus(saved){
    const matches=item=>item.tagName===saved.tag&&saved.attributes.every(([name,value])=>item.getAttribute?.(name)===value);
    if(saved.element.isConnected!==false&&host.contains?.(saved.element)&&matches(saved.element)){if(document.activeElement!==saved.element)saved.element.focus?.({preventScroll:true});return;}
    [...(host.querySelectorAll?.('[data-action]') || []),...(host.querySelectorAll?.('[data-author-action]') || []),...(host.querySelectorAll?.('input,select,textarea') || [])].find(matches)?.focus?.({preventScroll:true});
  }
  const tryControl=(selector,id='')=>[...(host?.querySelectorAll?.(selector) || [])].find(item=>(!id||item.dataset?.jobId===id||item.dataset?.id===id)&&!item.disabled) || null;
  const tryPanel=id=>[...(host?.querySelectorAll?.('[data-stage-values]') || [])].find(item=>item.dataset?.jobId===id) || null;
  const tryField=(id,fieldId)=>[...(host?.querySelectorAll?.('[data-work-input]') || [])].find(item=>item.id==='ew-stage-'+id+'-'+fieldId) || null;
  function tryFocusField(id){
    const fields=[...(tryPanel(id)?.querySelectorAll?.('[data-work-input]') || [])].filter(field=>!field.disabled&&field.type!=='checkbox');
    (fields.find(field=>field.getAttribute?.('aria-invalid')==='true') || fields.find(field=>!String(field.value || '').trim()) || fields[0])?.focus?.({preventScroll:true});
  }
  function tryFocusVerdict(id){(tryControl('[data-action="stage_verdict"]',id) || tryControl('.ew-vd-confirm-main',id))?.focus?.({preventScroll:true});}
  const tryTake=element=>{if(!element)return false;element.focus?.({preventScroll:false});return true;};
  // The next thing to do on one row: an item to tick, a verdict to give, what went wrong, an empty field, 실행.
  function tryFocusRow(row,now){
    const id=row.node.id;
    if(tryTake(tryControl('[data-stage-check]',id)))return true;
    if(row.canDecide&&tryTake(tryControl('.ew-vd-confirm-main',id) || tryControl('[data-action="stage_verdict"]',id)))return true;
    if(row.problem&&tryTake(tryControl('[data-author-action="try_refix"]',id)))return true;
    const typed=tryValues.get(tryKey()) || {},empty=row.canExecute&&workStageAskFields(row.node,now.data.run.definition || {}).find(field=>{const value=Object.hasOwn(typed,field.id)?typed[field.id]:now.data.run.inputs?.[field.id];return value===undefined||value===null||value==='';});
    if(empty){if(now.selection.stage_evidence!==id){tryUI.open=id;paint();}if(tryTake(tryField(id,empty.id)))return true;}
    return tryTake(tryControl('[data-action="stage_execute"]',id));
  }
  // Where the cursor goes next (design mock 21 revision 2): the next thing to do in row order; at the end 게시 when
  // it can be pressed, else the line that says the try went through. first: the first item to tick, if any.
  function tryFocusNext({first=false}={}){
    const now=tryState();if(!now)return;
    if(first&&tryTake(tryControl('[data-stage-check]')))return;
    for(const row of now.groups.flatMap(group=>group.rows))if(tryCounted(row)&&!(row.group==='result'&&row.tone==='ok')&&tryFocusRow(row,now))return;
    if(tryTake(tryControl('[data-author-action=publish]')))return;
    host?.querySelector?.('.ew-try-done')?.focus?.({preventScroll:false});
  }
  // What is typed under a row is kept for this window and fills the same fields when a new try starts (T5).
  function tryCaptureValues(id){
    const panel=tryPanel(id),run=tryCurrent()?.run,node=run?.definition?.nodes?.[id];if(!panel||!node)return true;
    let read={};try{read=workReadInputs(panel);}catch(_){return false;}
    const kept={...(tryValues.get(tryKey()) || {})},controls=[...panel.querySelectorAll('[data-work-input]')];
    for(const field of workStageAskFields(node,run.definition)){
      if(!controls.some(item=>item.name===field.id)||controls.some(item=>item.name===field.id&&item.disabled))continue;
      const value=read[field.id];kept[field.id]=value===undefined||value===''||Array.isArray(value)&&!value.length?null:value;
    }
    tryValues.set(tryKey(),kept);return true;
  }
  // What is missing or of the wrong kind is said at the field, with the work screen's words.
  function tryCheckValues(row){
    const run=tryCurrent()?.run,typed=tryValues.get(tryKey()) || {},errors={};
    for(const field of workStageAskFields(row.node,run?.definition || {})){
      const value=Object.hasOwn(typed,field.id)?typed[field.id]:run.inputs?.[field.id],empty=value===undefined||value===null||value===''||Array.isArray(value)&&!value.length;
      if(empty){if(field.required)errors[field.id]='값을 넣어 주세요';}
      else if(field.type==='number'&&(typeof value!=='number'||!Number.isFinite(value)))errors[field.id]='숫자만 넣어 주세요';
    }
    tryUI.errors=errors;return !Object.keys(errors).length;
  }
  async function trySaveValues(row){
    const run=tryCurrent()?.run,typed=tryValues.get(tryKey()) || {};if(!run)return false;
    const ids=workStageAskFields(row.node,run.definition || {}).map(field=>field.id).filter(id=>Object.hasOwn(typed,id)&&!workValuesEqual(typed[id]===null?undefined:typed[id],run.inputs?.[id]));
    if(!ids.length)return true;
    const inputs={...(run.inputs || {})};for(const id of ids){if(typed[id]===null)delete inputs[id];else inputs[id]=typed[id];}
    return tryAct('save_inputs',{inputs},{job:row.node.id});
  }
  // One command on the try, then the try is read again and drawn. Failures stay in the try: under their field or
  // row, or in the line under its bar; never on the screen's top error line (decision 7).
  async function tryAct(action,body,{operations=false,job=''}={}){
    const view=tryCurrent();if(!view?.run||tryWork||busy)return false;
    const context=tryKey(),generation=epoch,runId=view.run.id;
    tryWork={action,job,run:action==='execute_job'?job:''};view.error='';view.errorRun='';
    let failure=null;
    try{await trySend(action,{run_id:runId,expected_revision:view.run.revision,...body},operations);}
    catch(reason){failure=reason;}
    finally{tryWork=null;}
    if(generation!==epoch||context!==tryKey())return false;
    if(failure)tryFailed(failure,action,job,runId);
    await loadTry({open:failure?.code==='run_not_found'});
    return !failure;
  }
  function tryFailed(failure,action,job,runId){
    const view=tryCurrent();if(!view)return;
    // A try nobody touched for a day is gone; reading again opens a new one.
    if(failure.code==='run_not_found')return;
    const definition=view.run?.definition || {},fields=new Map(),errors={},rest=[];
    for(const node of Object.values(definition.nodes || {}))if(node?.type==='j')for(const field of workStageAskFields(node,definition))if(!fields.has(field.id)||node.id===job)fields.set(field.id,node.id);
    // The server answers "field id: what is wrong" line by line; a line about a field goes to that field.
    for(const line of String(failure.message || '').split('\n')){const at=line.indexOf(': '),id=at>0?line.slice(0,at):'';if(fields.has(id))errors[id]=line.slice(at+2);else if(line.trim())rest.push(line);}
    if(Object.keys(errors).length){tryUI.errors=errors;tryUI.open=fields.get(Object.keys(errors)[0]);trySay(rest.join('\n'),runId);return;}
    if(action==='execute_job'){
      if(!failure.result?.attempt){if(!tryFailures.has(runId))tryFailures.set(runId,{});tryFailures.get(runId)[job]={code:failure.code || '',message:failure.message || ''};}
      tryUI.open=job;return;
    }
    trySay(failure.message || '변경을 저장하지 못했습니다.',runId);
  }
  // Each action below holds the try until it ends (tryHeld) and moves the cursor only where tryMayFocus allows.
  function tryExecute(id){return tryHeld(async origin=>{
    let row=tryRowOf(id);if(!row||!['tool','ai'].includes(row.node.mode)||!row.canExecute)return null;
    if(!tryCaptureValues(id)){trySay('입력값을 확인해 주세요.');paint();return null;}
    if(!tryCheckValues(row)){tryUI.open=id;paint();tryFocusField(id);return null;}
    if(!await trySaveValues(row))return null;
    row=tryRowOf(id);if(!row?.canExecute)return null;
    const view=tryCurrent(),model=tryModel(view);
    delete tryFailures.get(view.run.id)?.[id];
    tryUI.open=id;tryUI.menu='';
    const pending=tryAct('execute_job',{job_id:id,...(model?{model_id:model}:{})},{operations:true,job:id});
    // While it runs the control keeps the cursor (aria-disabled, not disabled).
    paint();if(tryMayFocus(origin))tryControl('[data-action="stage_execute"]',id)?.focus?.({preventScroll:true});
    await pending;
    // A result does not take the cursor from where the person went meanwhile, inside the try either.
    return ()=>{
      const active=document.activeElement;
      if(active&&active!==document.body&&!(active.dataset?.action==='stage_execute'&&active.dataset?.jobId===id))return;
      const now=tryState(),after=tryRowIn(now,id);
      if(!(after&&tryFocusRow(after,now)))tryFocusNext();
    };
  });}
  function tryDecide(row,judgment){return tryHeld(async()=>{
    if(!row.canDecide)return null;
    const {node,saved}=row,definition=tryCurrent()?.run?.definition || {};
    // The same answer again is nothing to do, as on the work screen.
    if(row.decision?.judgment_id===judgment.id&&row.decision.verdict===judgment.status&&!saved.result_stale&&saved.status!=='review_required'){tryUI.menu='';paint();return ()=>tryFocusVerdict(node.id);}
    if((node.mode || 'human')==='human'&&workStageAskFields(node,definition).length){
      if(!tryCaptureValues(node.id)){trySay('입력값을 확인해 주세요.');paint();return null;}
      if(!tryCheckValues(row)){tryUI.open=node.id;tryUI.menu='';paint();tryFocusField(node.id);return null;}
      if(!await trySaveValues(row))return null;
    }
    const now=tryState(),current=tryRowIn(now,node.id);if(!current?.canDecide)return null;
    const noteKey=workStageNoteKey(now.data,node),note=tryUI.notes[noteKey] || '',limit=workStageNoteLimit(node,definition);
    if(Array.from(note).length>limit){trySay(`판정 사유를 ${limit}자 이내로 줄여 주세요. 사유와 판정은 아직 저장하지 않았습니다.`);paint();return null;}
    tryUI.menu='';
    if(!await tryAct((node.mode || 'human')==='human'?'human_confirm':'decide',{job_id:node.id,item_id:'job',result_revision:current.saved.result_revision,verdict:judgment.status,...(note?{note}:{}),...(!judgment.legacy?{judgment_id:judgment.id}:{})},{job:node.id}))return ()=>tryFocusVerdict(node.id);
    if(tryUI.notes[noteKey]===note)delete tryUI.notes[noteKey];
    // 적합 closes the row and the cursor goes on; another verdict stays on its control to be changed (rule 10).
    if(judgment.status==='completed'){tryUI.open=null;paint();return ()=>tryFocusNext();}
    return ()=>tryFocusVerdict(node.id);
  });}
  function tryTick(row,item){return tryHeld(async()=>{
    if(workStageAskFields(row.node,tryCurrent()?.run?.definition || {}).length){
      if(!tryCaptureValues(row.node.id)){trySay('입력값을 확인해 주세요.');paint();return null;}
      if(!tryCheckValues(row)){tryUI.open=row.node.id;paint();tryFocusField(row.node.id);return null;}
      if(!await trySaveValues(row))return null;
    }
    return await tryAct('human_confirm',{job_id:row.node.id,item_id:item,verdict:'completed'},{job:row.node.id})?()=>tryFocusNext():null;
  });}
  // A list confirmed from its row is confirmed as it came back; changing what is kept needs the work job screen.
  function tryConfirmList(row){return tryHeld(async()=>{
    const run=tryCurrent()?.run,saved=row.saved;if(!run||!workStageCanConfirmList(row.node,saved,run))return null;
    const items=workListItems(saved.result || {}).filter(item=>!item.candidate||item.selected).map(item=>({...clone(item),selected:Boolean(item.selected),required:Boolean(item.selected)}));
    if(!await tryAct('confirm_list',{job_id:row.node.id,attempt_id:saved.attempt_id,result_revision:saved.result_revision,items,reason:''},{job:row.node.id}))return null;
    tryUI.open=null;paint();return ()=>tryFocusNext();
  });}
  async function tryClick(control){
    const action=control.dataset.action,id=control.dataset.jobId,now=tryState(),row=tryRowIn(now,id);if(!row)return;
    if(action==='stage_values'){const open=now.selection.stage_evidence===id;if(open)tryCaptureValues(id);tryUI.open=open?'':id;tryUI.record='';tryUI.tool='';tryUI.menu='';paint();return;}
    if(action==='stage_evidence'){const values=workStageHasValues(row,now.data,{problem:row.problem?'problem':''}),shown=now.selection.stage_evidence===id&&(now.selection.stage_record===id||!values);if(now.selection.stage_evidence===id)tryCaptureValues(id);tryUI.open=shown?'':id;tryUI.record=shown?'':id;tryUI.tool='';tryUI.menu='';paint();return;}
    if(action==='stage_tool'){tryUI.open=id;tryUI.record=id;tryUI.tool=tryUI.tool===control.dataset.toolKey?'':control.dataset.toolKey;paint();return;}
    if(action==='stage_verdict'){if(!row.canDecide)return;tryUI.menu=tryUI.menu===id?'':id;paint();if(tryUI.menu){const options=[...(host?.querySelectorAll?.('[role="menuitemradio"]') || [])];(options.find(item=>item.getAttribute?.('aria-checked')==='true') || options[0])?.focus?.({preventScroll:true});}return;}
    if(action==='stage_decide'){const judgment=workStageJudgments(row.node,now.data.run.definition).find(item=>String(item.id)===(control.dataset.judgmentId || control.dataset.verdict)&&String(item.status)===control.dataset.verdict);if(judgment)await tryDecide(row,judgment);return;}
    if(['stage_execute','stage_start'].includes(action)){await tryExecute(id);return;}
    if(action==='stage_confirm_list')await tryConfirmList(row);
    // Nothing else of the work screen (its job screen, stage tabs, finishing a round) is part of a try.
  }
  // Events inside the try go to the try; the editor's own handling never sees its fields (they are not draft edits).
  function tryEvent(event){
    const target=event.target;if(!target.closest?.('#ew-try'))return null;
    if(event.type==='keydown'&&event.repeat&&target.closest?.('[data-action],[data-mutation]'))return {handled:true,preventDefault:true};
    if(event.type==='keydown'&&tryUI.menu&&(target.closest?.('#ees-stage-verdict-menu')||target.closest?.('[data-action="stage_verdict"]'))){
      // Escape goes back to the control; Tab closes the menu and moves on from the control.
      if(['Escape','Tab'].includes(event.key)){const id=tryUI.menu;tryUI.menu='';paint();tryFocusVerdict(id);return {handled:true,preventDefault:event.key==='Escape'};}
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){const options=[...(host?.querySelectorAll?.('[role="menuitemradio"]') || [])],at=options.indexOf(target.closest?.('[role="menuitemradio"]')),next=event.key==='Home'?0:event.key==='End'?options.length-1:(at+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus?.({preventScroll:true});return {handled:true,preventDefault:true};}
    }
    if(event.type==='click'){
      const control=target.closest?.('button[data-action]');if(!control)return null;
      if(!control.disabled&&control.getAttribute?.('aria-disabled')!=='true')tryClick(control).catch(reason=>{trySay(reason.message || '');paint();});
      return {handled:true,preventDefault:true};
    }
    if(event.type==='change'&&target.matches?.('[data-stage-check]')){
      // A tick is saved at once as that item's record; anything that stops it puts the box back.
      const row=tryRowOf(target.dataset?.jobId),item=target.dataset?.itemId,run=tryCurrent()?.run;
      if(!target.checked||busy||tryWork||tryLocked()||!row||!run||!workStageCanCheck(row.node,row.saved,run)||!workHumanCheckItems(row.node).some(entry=>entry.id===item)||workCheckDecisions(row.saved)[item]){paint();return {handled:true,preventDefault:false};}
      tryTick(row,item).catch(reason=>{trySay(reason.message || '');paint();});
      return {handled:true,preventDefault:false};
    }
    if(event.type==='keydown'&&event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&target.matches?.('input[data-work-input]')){
      // A held key does one thing: it must not answer this job and then run the next one the cursor moved to.
      if(event.repeat)return {handled:true,preventDefault:true};
      // Enter moves to the next field of the job, then does what the row's control does (as on the work screen).
      const panel=target.closest?.('[data-stage-values]'),id=panel?.dataset?.jobId,now=tryState(),row=tryRowIn(now,id);if(!row)return {handled:true,preventDefault:true};
      const fields=[...panel.querySelectorAll('[data-work-input]')].filter(field=>!field.disabled&&field.type!=='checkbox'),next=fields[fields.indexOf(target)+1];
      if(next){next.focus?.({preventScroll:true});return {handled:true,preventDefault:true};}
      tryCaptureValues(id);
      const primary=workStagePrimaryJudgment(row,now.data);
      if(['tool','ai'].includes(row.node.mode))tryExecute(id).catch(reason=>{trySay(reason.message || '');paint();});
      else if(primary)tryDecide(row,primary).catch(reason=>{trySay(reason.message || '');paint();});
      return {handled:true,preventDefault:true};
    }
    // The AI model of the try's AI jobs: kept in this window for the procedure (never in the account's saved screen).
    if(event.type==='change'&&target.matches?.('[data-try-model]')){tryModels.set(key(),String(target.value || ''));paint();return {handled:true,preventDefault:false};}
    if(['input','change'].includes(event.type)&&target.matches?.('[data-work-input]')){
      const id=target.closest?.('[data-stage-values]')?.dataset?.jobId,now=tryState(),row=tryRowIn(now,id);if(!row)return {handled:true,preventDefault:false};
      const node=row.node,before=tryRetyped(node,row.attempt,now.data.run,tryValues.get(tryKey()) || {});
      tryCaptureValues(id);
      let repaint=before!==tryRetyped(node,row.attempt,now.data.run,tryValues.get(tryKey()) || {});
      if(Object.hasOwn(tryUI.errors,target.name)){const errors={...tryUI.errors};delete errors[target.name];tryUI.errors=errors;repaint=true;}
      // The field in use keeps its text and cursor: the repaint patches the row around it.
      if(repaint)paint();
      return {handled:true,preventDefault:false};
    }
    if(event.type==='input'&&target.matches?.('[data-stage-note]')){const now=tryState(),row=tryRowIn(now,target.dataset?.jobId);if(row&&!target.readOnly&&row.canDecide)tryUI.notes[workStageNoteKey(now.data,row.node)]=String(target.value);return {handled:true,preventDefault:false};}
    if(event.type==='change'&&target.matches?.('[data-stage-attempt]')){const row=tryRowOf(target.dataset?.jobId);if(row?.attempts.some(attempt=>attempt.id===target.value)){tryUI.attempts={...tryUI.attempts,[row.node.id]:target.value};tryUI.tool='';paint();}return {handled:true,preventDefault:false};}
    return {handled:true,preventDefault:false};
  }
  async function tryAction(action,target){
    if(!canAuthor())return;
    if(action==='try_edit'){tab='content';selectedNode='';tryUI.menu='';focusRequest={field:'[data-author-action=tab][data-tab="content"]'};stash();paint();return;}
    if(action==='try_refix'){const field=tryField(target.dataset.id,target.dataset.field);field?.focus?.({preventScroll:true});field?.select?.();return;}
    // 처음부터 and 새 저장본으로 처음부터: the server starts the try again from the saved content it has now.
    if(action==='try_reset'){if(!tryCurrent()?.run||target.getAttribute?.('aria-disabled')==='true')return;await tryHeld(async()=>await tryAct('try_restart',tryBody())?()=>tryFocusNext({first:true}):null);return;}
    // 고치기 (T4): the job's own editor, the cursor where such a fix is made.
    const node=nodes(editor || {}).find(item=>item.id===target.dataset.id&&item.type==='j');if(!node)return;
    const items=Array.isArray(node.confirmation_items)?node.confirmation_items:[],name='#ew-author-node [name=name]';
    tab='content';selectedNode=node.id;expandedStage=node.parent_id || node.parent || '';jobMenu='';tryUI.menu='';
    focusRequest=(node.mode || 'human')==='human'&&node.result_block==='checklist'&&items.length<100?{field:'#ew-check-item-'+items.length,fallback:name}:node.mode==='tool'?{field:'[data-author-action=job_api_setup],[data-author-action=job_tool_setup]',fallback:name}:{field:name};
    stash();paint();
  }
  function legacySchedulesHTML(){const schedules=(state.operations?.schedules || []).filter(item=>item.workflow_id===workflowId()&&item.enabled);if(!schedules.length)return '';return `<section class="ew-author-legacy-schedules"><div class="ew-author-heading"><h3>이전에 맡긴 자동 실행</h3><small>${schedules.length}개</small></div><p class="ew-author-muted">자동 실행 설정은 업무 절차 작성에서 뺐습니다. 이미 맡긴 예약은 그대로 실행되며, 여기서 멈출 수 있습니다.</p>${schedules.map(item=>`<div class="ew-author-note"><p>게시 v${esc(item.version)} · ${esc(item.factory_id || '전체 공장')} · 실행 계정 ${esc(item.identity_user_id)}</p>${b('예약 사용 중지','schedule_disable',`data-id="${esc(item.id)}"`)}</div>`).join('')}</section>`;}
  function captureProposalDetails(){if(pendingProposal&&renderedProposal===pendingProposal){const details=host?.querySelector?.('.ew-proposal-other');if(details)pendingProposal.otherOpen=Boolean(details.open);}}
  function proposalHTML(diff){
    if(!pendingProposal)return '';const other=diff.changes.find(item=>item.details);
    return `<section class="ew-author-proposal" aria-label="업무 도우미 제안"><header><strong>업무 도우미 제안 · 반영 전</strong></header><p>대화에서 정리한 수정 제안입니다. 반영 전에는 초안이 바뀌지 않습니다.</p>${proposalCurrent()?'':'<p class="ew-author-warning">지난 제안 · 초안이 바뀌어 이 제안을 반영할 수 없습니다.</p>'}<div class="ew-proposal-changes"><h3>바뀌는 것 ${diff.count}</h3><ul class="ew-proposal-change-list">${diff.changes.filter(item=>!item.details).map(item=>`<li data-change="${item.kind}"><span class="ew-proposal-mark" data-change="${item.kind}">${({added:'추가',removed:'삭제',changed:'바뀜'})[item.kind]}</span><span>${esc(item.text)}</span></li>`).join('')}</ul>${other?`<details class="ew-proposal-other"${pendingProposal.otherOpen?' open':''}><summary>${icon('f0554')}<span>${esc(other.text)}</span><small>${esc(other.details[0] || '')}</small></summary><ul>${other.details.map(text=>'<li>'+esc(text)+'</li>').join('')}</ul></details>`:''}</div></section>`;
  }
  const proposalCurrent=()=>Boolean(pendingProposal&&pendingProposal.context===key()&&pendingProposal.composerContext===proposalContextKey()&&pendingProposal.revision===revision&&pendingProposal.snapshot===JSON.stringify(editor));

  function toolStartHTML(){
    const visible=nativeFunctions().filter(item=>(!toolChanging||toolDraft?.kind!=='direct'||item.kind==='request')&&(functionName(item)+' '+(item.tool_name || item.name || '')+' '+referenceKey(item.reference)).toLocaleLowerCase().includes(toolSearch.toLocaleLowerCase())),groups=new Map();
    for(const item of visible){const id=item.reference?.tool_id;if(!id)continue;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item);}
    return `${b(icon('eb94a')+(toolChanging?'편집 중인 도구':'도구 목록'),'tool_start_back','class="ew-author-back"')}<h2>${toolChanging?'연결된 기능 바꾸기':'새 도구 만들기'}</h2><p class="ew-author-muted">${toolChanging?'지금 초안에 사용할 기능을 선택해 주세요.':'예시나 연결된 기능을 고르면 도구의 하는 일이 정해집니다.'}</p>${!toolChanging?`<section class="ew-tool-section"><h3>예시에서 시작</h3><div class="ew-tool-choices">${toolExamples().map(example=>{const matches=exampleMatches(example);return b(`<span><strong>${esc(example.name)}</strong><small>${esc(example.description)}</small><small>${esc(toolKinds[example.kind])}</small></span><span class="ew-tool-connection" data-connected="${matches.length>0}">${matches.length?'기능 연결됨':'기능 연결 전'}</span>${icon('69549')}`,'tool_example',`data-id="${esc(example.id)}"`);}).join('')}</div></section>`:''}<section class="ew-tool-section"><div class="ew-author-heading"><h3>연결된 기능에서 고르기</h3>${helpButton('connected_function')}</div><label class="ew-tool-search">기능 이름으로 찾기<input id="ew-tool-search" type="search" value="${esc(toolSearch)}" placeholder="기능 이름으로 찾기"></label>${[...groups.values()].map(items=>`<div class="ew-tool-group"><h4>${esc(items[0].tool_name || items[0].name || items[0].reference.tool_id)} <small>${items.length}개</small></h4><div class="ew-tool-choices">${items.map(item=>b(`<span><strong>${esc(functionName(item))}</strong><small>${esc(referenceKey(item.reference))}</small></span><span class="ew-author-tag">${esc(toolKinds[item.kind] || '하는 일 확인 필요')}</span>${icon('69549')}`,'tool_pick',`data-id="${esc(referenceKey(item.reference))}"`)).join('')}</div></div>`).join('') || `<p class="ew-author-empty">${nativeFunctions().length?'찾는 기능이 없습니다. 다른 이름으로 찾아보세요.':'아직 연결된 기능이 없습니다'}</p>${helpButton('connection_request','연결 요청 방법')}`}</section>${!toolChanging?`<section class="ew-tool-section ew-tool-questions"><h3>대화창에서 이렇게 물어보세요</h3><div class="ew-tool-choices">${toolQuestions.map((question,index)=>b(`<span>${esc(question)}</span>${icon('69549')}`,'tool_question',`data-id="${index}"`)).join('')}</div><p class="ew-author-muted">질문을 누르면 업무 도우미가 대화에서 안내합니다.</p></section>`:''}`;
  }
  const sharedTools=()=>legacyAuthoring()?(state.operations?.shared_tools || []):[];
  let sharedToolId='',sharedPickerSearch='';
  const sharedBadgeState=item=>item.state==='review_required'&&!item.version?'unreviewed':item.state;
  const sharedLabel=item=>sharedBadgeState(item)==='unreviewed'?'확인 전':sharedState[item.state] || '확인 필요';
  const sharedState={available:'쓸 수 있음',review_required:'도구 확인 필요',unavailable:'못 씀',disabled:'사용 중지',preparing:'준비 중'};
  const sharedInputNames={query:'찾을 말',space_key:'공간',limit:'개수',page_id:'페이지 번호'};
  const sharedTypeNames={string:'글자',integer:'숫자',number:'숫자',array:'목록',boolean:'예/아니요',object:'항목 묶음'};
  const sharedFieldNames={id:'페이지 번호',title:'제목',url:'주소',data:'본문',evidence:'근거'};
  function sharedInputText(key,value,schema){return `${sharedInputNames[key]||value.title||key} (${sharedTypeNames[value.type]||'형식 확인 필요'}${schema?.required?.includes(key)?' · 꼭 필요':''})`;}
  function sharedChangeSummary(item){
    if(!item.version)return '처음 확인하는 도구입니다.';
    const before=item.reference||{},after=item.observed_reference||{},changed=[];
    if(before.content_hash!==after.content_hash||before.function!==after.function)changed.push('도구 코드');
    if(before.schema_hash!==after.schema_hash||JSON.stringify(item.input_schema)!==JSON.stringify(item.observed_input_schema))changed.push('입력 형식');
    if(JSON.stringify(item.output_schema)!==JSON.stringify(item.observed_output_schema))changed.push('결과 형식');
    if(before.config_hash!==after.config_hash)changed.push('연결 설정');
    if(before.environment!==after.environment)changed.push('실행 환경');
    if(before.tool_id!==after.tool_id)changed.push('연결 대상');
    return changed.length?`바뀐 항목: ${changed.join(' · ')}`:'입력·결과와 연결 내용은 같습니다. 도구 확인 정보를 다시 확인해 주세요.';
  }
  function sharedSchemaComparison(item){
    const before=item.version?item.input_schema:{},after=item.observed_input_schema||{};
    const keys=[...new Set([...Object.keys(before?.properties||{}),...Object.keys(after.properties||{})])];
    const input=(schema,key)=>schema?.properties?.[key]?sharedInputText(key,schema.properties[key],schema):'없음';
    const output=schema=>schema?`${({list:'목록',evidence:'본문 근거'})[schema.kind]||'형식 확인 필요'} · ${(schema.fields||[]).map(key=>sharedFieldNames[key]||key).join(', ')} · ${({page:'한 쪽',partial_possible:'잘리면 일부'})[schema.completeness]||''}`:'없음';
    return `<p class="ew-shared-changes">${esc(sharedChangeSummary(item))}</p><table class="ew-shared-comparison"><caption>입력·결과 항목별 비교</caption><thead><tr><th>항목</th><th>현재</th><th>새 내용</th></tr></thead><tbody>${keys.map(key=>`<tr><th>${esc(sharedInputNames[key]||key)}</th><td>${esc(input(before,key))}</td><td>${esc(input(after,key))}</td></tr>`).join('')}<tr><th>결과</th><td>${esc(output(item.version?item.output_schema:null))}</td><td>${esc(output(item.observed_output_schema))}</td></tr></tbody></table>`;
  }
  function clearSharedGenerated(node){
    node.inputs=(node.inputs||[]).filter(field=>!field.source?.shared_tool_id);
    const generated=node.shared_tool_generated;
    if(generated){
      for(const [key,binding] of Object.entries(generated.argument_bindings||{}))for(const target of [node.argument_bindings,node.execution?.argument_bindings])if(target&&JSON.stringify(target[key])===JSON.stringify(binding))delete target[key];
      if(node.result_block===generated.result_block)node.result_block=generated.previous_result_block||'human_confirm';
      delete node.shared_tool_generated;
    }
  }
  function applySharedTool(node,item){
    const properties=item.input_schema.properties||{};
    const retained=Object.fromEntries(Object.entries(jobBindings(node)).filter(([key])=>Object.hasOwn(properties,key)));
    const bindings=Object.fromEntries(Object.keys(properties).filter(key=>!Object.hasOwn(retained,key)).map(key=>[key,{input:key}]));
    const result=item.source!=='authored'&&item.function==='search_pages'?'list_confirm':'human_confirm';
    node.shared_tool_generated={shared_tool_id:item.id,argument_bindings:clone(bindings),previous_result_block:node.result_block,result_block:result};
    node.shared_tool_id=item.id;node.result_block=result;putJobBindings(node,{...bindings,...retained});
    const types={string:'text',integer:'number',array:'multi'};
    for(const [key,value] of Object.entries(item.input_schema.properties||{})){
      if(Object.hasOwn(bindings,key)&&!(node.inputs||[]).some(field=>field.id===key))(node.inputs ||= []).push(item.source==='authored'?jobAuthoredInput(item,key,value):{id:key,name:sharedInputNames[key]||key,type:types[value.type]||'text',required:(item.input_schema.required||[]).includes(key),scope:'run',source:{shared_tool_id:item.id},...(value.type==='array'?{options:[]}:{}),...(value.default!==undefined?{default:value.default}:{})});
    }
  }
  function sharedPickerHTML(node,selected,options,jobDetail=false){
    if(!legacyAuthoring())return '';
    if(!state.operations?.shared_tools)return select('tool_contract_id','사용하는 도구',selected,options);
    const shared=sharedTools().find(item=>item.id===node.shared_tool_id),current=shared||allTools().find(item=>item.id===selected);
    const name=esc(current?.name || (node.shared_tool_id||node.tool_reference?'현재 연결 · 확인 필요':'도구 고르기')),unavailable=node.shared_tool_id&&(!shared||shared.state!=='available'||shared.can_use===false);
    const summary=jobDetail?`<span class="ew-job-tool-picker-name">${name}</span>${node.shared_tool_id?`<small class="ew-author-tag"${unavailable?' data-state="review_required"':''}>${unavailable?'도구 확인 필요':'조회'}</small>${shared?.version?`<span class="ew-job-tool-picker-version">v${esc(shared.version)}</span>`:''}`:''}${icon('f17e6')}`:name;
    const match=item=>(item.name+' '+(item.description||'')).toLowerCase().includes(sharedPickerSearch.toLowerCase());
    const available=sharedTools().filter(item=>item.state==='available'&&item.can_use!==false&&match(item));
    return `${state.operations?.shared_tools_notice?`<p role="status">${esc(state.operations.shared_tools_notice)}</p>`:''}<label class="ew-shared-picker-label">쓰는 도구</label><details class="ew-shared-picker"><summary${jobDetail?' class="ew-job-tool-picker-summary"':''}>${summary}</summary><div class="ew-shared-picker-options"><input id="ew-shared-picker-search" aria-label="도구 이름이나 하는 일로 찾기" placeholder="도구 이름이나 하는 일로 찾기" value="${esc(sharedPickerSearch)}">${b('도구 없음','pick_job_tool','data-id=""')}${[...new Set(available.map(item=>item.target))].map(target=>`<h4>${esc(target)}</h4>${available.filter(item=>item.target===target).map(item=>b(`<strong>${esc(item.name)} <small class="ew-author-tag">조회</small></strong><small>${esc(item.description)}</small><span>v${item.version}</span>`,'pick_job_tool',`data-id="${esc(item.id)}" data-shared="true"`)).join('')}`).join('')}${allTools().some(item=>item.state==='approved'&&match(item))?`<h4>이전 방식 도구</h4>${allTools().filter(item=>item.state==='approved'&&match(item)).map(item=>b(esc(item.name),'pick_job_tool',`data-id="${esc(item.id)}"`)).join('')}`:''}${!available.length?'<p>쓸 수 있는 공용 도구가 없습니다.</p>':''}<p class="ew-author-muted">필요한 도구가 없으면 관리자에게 요청하세요.</p></div></details>`;
  }
  function sharedToolsHTML(){
    const item=sharedTools().find(item=>item.id===sharedToolId),admin=capability().is_admin===true;
    if(item?.source==='authored')return `${b('도구 목록','shared_list','class="ew-author-back"')}<h2>${esc(item.name)} <small class="ew-author-tag">조회</small></h2><section class="ew-shared-card"><h3>사용 버전 v${esc(item.version)} <span class="ew-author-tag" data-state="${esc(sharedBadgeState(item))}">${sharedLabel(item)}</span></h3>${item.unavailable_message?`<p>${esc(item.unavailable_message)}</p>`:''}<p>${esc(item.description)}</p></section><section class="ew-shared-card"><h3>입력과 결과</h3><dl><dt>입력</dt><dd>${Object.keys(item.input_schema?.properties||{}).map(id=>esc(item.input_ui?.[id]?.label||id)).join(', ')||'없음'}</dd><dt>결과</dt><dd>${(item.output_ui?.fields||[]).filter(field=>!field.hidden).map(field=>esc(field.label||field.path)).join(', ')||'표시 정의 확인 필요'}</dd></dl></section><p class="ew-author-muted">업무절차에서 사용할 수 있는 확인된 버전입니다. 도구 수정과 사용 권한 변경은 관리자가 합니다.</p>`;
    if(item)return `${b('도구 목록','shared_list','class="ew-author-back"')}<h2>${esc(item.name)} <small class="ew-author-tag">조회</small></h2><p class="ew-author-muted">${esc(item.target)} · 기본 제공 · 개인 PAT(기존 방식)</p><section class="ew-shared-card"><h3>지금 버전 ${item.version?'v'+item.version:'확인 전'} <span class="ew-author-tag" data-state="${esc(sharedBadgeState(item))}">${sharedLabel(item)}</span></h3><p>프로그램 갱신으로만 바뀝니다</p>${admin&&!['unavailable','preparing'].includes(item.state)?`${!item.version||item.state==='review_required'||item.review_required?b('입력·결과 확인','shared_review','data-mutation class="ew-primary"'):''}${item.version?b(item.state==='disabled'?'다시 켜기':'사용 중지',item.state==='disabled'?'shared_enable':'shared_disable',item.state==='disabled'&&item.review_required?'disabled':'data-mutation'):''}`:''}${admin&&item.version&&item.state==='unavailable'?b('사용 중지','shared_disable','data-mutation'):''}${item.unavailable_message?`<p>${esc(item.unavailable_message)}</p>${admin?`<small>확인 사유: ${esc(item.unavailable_reason)}</small>`:''}`:''}</section><section class="ew-shared-card"><h3>하는 일</h3><p>${esc(item.description)}</p></section><section class="ew-shared-card"><h3>입력과 결과</h3><dl><dt>입력</dt><dd>${Object.entries(item.input_schema?.properties||item.observed_input_schema?.properties||{}).map(([key,value])=>esc(sharedInputText(key,value,item.input_schema))).join(', ')||'확인 전'}</dd><dt>결과</dt><dd>${item.function==='search_pages'?'목록 · 페이지 번호, 제목, 주소 · 한 쪽':item.function==='get_page'?'근거로만 · 본문 · 잘리면 일부':esc(item.output_schema?.kind || '')}</dd></dl></section><section class="ew-shared-card"><h3>쓰는 곳 ${item.uses?.length || 0}</h3>${(item.uses||[]).map(use=>b(`${esc(use.workflow_name)} › ${esc(use.job_name)}<small>${esc(use.system_id)} · ${use.automatic?'자동 실행':'사람이 시작'}</small>`,'open',`data-id="${esc(use.workflow_id)}" data-system-id="${esc(use.system_id)}"`)).join('')||'<p>아직 쓰는 절차가 없습니다.</p>'}</section>${admin?`<section class="ew-shared-card"><h3>연결 설정 <small>관리자만 봅니다</small></h3>${b('Open WebUI 연결 설정 열기','shared_native','class="ew-author-link"')}<p>담당 · ${esc(state.people?.find(person=>person.value.kind==='user'&&person.value.id===item.responsible_user_id)?.name || '미지정')}</p><p>쓸 수 있는 그룹 · ${esc((item.group_ids||[]).map(id=>state.native_groups?.find(group=>group.id===id)?.name || '그룹 확인 필요').join(', ')||'미지정')}</p>${item.version&&item.state!=='preparing'?b('그룹·담당 변경','shared_access'):''}</section>`:''}<section class="ew-shared-card"><h3>버전 기록</h3>${(item.versions||[]).map(version=>`<p>v${version.version} · ${esc(new Date(version.at*1000).toLocaleDateString('ko-KR'))}${version.version===item.version?' · 지금':''}</p>`).join('')||'<p>확인된 버전이 없습니다.</p>'}<p>새로 시작하는 회차부터 지금 버전을 씁니다. 이미 시작한 회차는 자동으로 바꾸지 않습니다.</p></section>`;
    return `<h2>${state.operations?.shared_tools_notice?'공용 도구':`공용 도구 ${sharedTools().length}개`}</h2>${state.operations?.shared_tools_notice?`<p role="status">${esc(state.operations.shared_tools_notice)}</p>`:''}<p class="ew-author-muted">도구 하나는 업무에서 쓰는 동작 하나입니다. 어느 관리 시스템의 절차에서도 쓸 수 있습니다.</p>${!sharedTools().length&&!state.operations?.shared_tools_notice?'<p class="ew-author-empty">쓸 수 있는 공용 도구가 없습니다. 필요한 도구는 관리자에게 요청하세요.</p>':''}<div class="ew-shared-groups">${[...new Set(sharedTools().map(item=>item.target))].map(target=>`<h3>${esc(target)} <small>기본 제공 · 개인 PAT(기존 방식)</small></h3>${sharedTools().filter(item=>item.target===target).map(item=>b(`<span><strong>${esc(item.name)} <small>조회</small></strong><small>${item.version?'v'+item.version:'확인 전'} · 쓰는 곳 ${item.uses?.length||0}</small></span><span class="ew-author-tag" data-state="${esc(sharedBadgeState(item))}">${sharedLabel(item)}</span>`,'shared_open',`data-id="${esc(item.id)}"`)).join('')}`).join('')}</div>`;
  }
  async function sharedAction(action,target){
    if(action==='shared_open'){if(catalogFeature())legacyListOpen=true;const item=sharedTools().find(tool=>tool.id===target.dataset.id);if(item?.source==='authored'&&capability().is_admin){const owner=actor;capture();stash();if(tab!=='tools')await callbacks.openTools?.();if(actor!==owner||!capability().is_admin)return;tab='tools';sharedToolId='';openTool(null);await authoredAction('draft_open',target);return;}sharedToolId=target.dataset.id;openTool(null);paint();return;}
    if(action==='shared_list'){sharedToolId='';paint();return;}
    if(action==='shared_native'){if(capability().is_admin)await callbacks.openNative?.('tools');return;}
    if(action==='pick_job_tool'){
      if(!canAuthor())return;const node=nodes(editor).find(item=>item.id===selectedNode);if(!node)return;
      const item=(target.dataset.shared?sharedTools():allTools()).find(item=>item.id===target.dataset.id);
      if(target.dataset.id&&!item)return;
      if(target.dataset.shared&&(item.state!=='available'||item.can_use===false))return;
      clearJobArgumentDrafts(node);
      clearSharedGenerated(node);
      delete node.shared_tool_id;delete node.tool_reference;delete node.tool_contract_id;delete node.tool_contract_revision;
      if(item){node.mode='tool';if(target.dataset.shared){applySharedTool(node,item);}else{node.tool_contract_id=item.id;node.tool_contract_revision=item.revision;node.tool_reference=clone(item.reference);}}
      const picker=host?.querySelector?.('.ew-shared-picker');if(picker)picker.open=false;
      dirty=true;sharedPickerSearch='';stash();paint();host?.querySelector?.('.ew-shared-picker summary')?.focus();return;
    }
    if(!capability().is_admin)return;const item=sharedTools().find(item=>item.id===sharedToolId);if(!item)return;
    const restrictive=item.state==='unavailable'&&['shared_disable','shared_access'].includes(action);
    const payload={shared_tool_id:item.id,reference:restrictive?item.reference:item.observed_reference};
    if(action==='shared_review'||action==='shared_access'){
      const groups=(state.native_groups || []).filter(group=>!restrictive||(item.group_ids||[]).includes(group.id)),owners=state.people?.filter(item=>item.value.kind==='user').map(item=>({id:item.value.id,name:item.name||item.label})) || state.native_users || reviewers();
      const answer=await formDialog(action==='shared_review'?'입력·결과 확인':'쓸 수 있는 그룹·담당',`<p>${restrictive?'연결 장애 중에는 기존 그룹의 접근 권한을 줄이거나 모두 해제할 수 있습니다.':'그룹은 직접 선택해야 합니다.'} 개인 PAT를 입력하지 마세요.</p><div class="ew-shared-access"><fieldset><legend>쓸 수 있는 그룹</legend>${groups.map(group=>check('group:'+group.id,group.name||group.id,(item.group_ids||[]).includes(group.id))).join('')}</fieldset>${select('owner','담당',item.responsible_user_id||'',{'':'담당 선택',...optionList(owners)})}</div>${action==='shared_review'?`${sharedSchemaComparison(item)}${area('evidence','코드·시험·환경 확인 근거 (필수)','','minlength="8" maxlength="2000"')}`:''}`,'확인');
      if(!answer)return;payload.group_ids=groups.filter(group=>answer['group:'+group.id]).map(group=>group.id);payload.responsible_user_id=answer.owner;if(action==='shared_review')payload.evidence=answer.evidence;
    }else if(!await confirmDialog({title:action==='shared_disable'?'도구 사용을 중지할까요?':'도구를 다시 켤까요?',html:'<p>이 도구를 쓰는 모든 절차에 적용됩니다.</p>',confirmLabel:'확인'}))return;
    await command('shared_tool_'+action.slice(7),payload,{revision:item.revision,operations:true});
  }

  const authoredEnabled=()=>legacyAuthoring()&&Array.isArray(state.operations?.tool_drafts);
  const authoredPhase3=()=>Number(state.operations?.tool_draft_phase)>=3;
  const authoredConnectable=()=>Boolean(authoredPhase3()&&authoredTool?.id&&sharedTools().some(item=>item.id===authoredTool.id&&item.source==='authored'&&item.state==='available'&&item.can_use!==false));
  const authoredPhase2=()=>state.operations?.tool_draft_phase>=2;
  const authoredFields=()=>Object.entries(authoredCheck?.input_schema?.properties || {});
  const authoredType=schema=>schema?.anyOf?.find(item=>item.type!=='null') || schema || {};
  const authoredOptions=schema=>{const value=authoredType(schema);return value.enum || authoredType(value.items).enum || [];};
  const authoredTypeLabel=schema=>({array:'목록',string:'텍스트',integer:'숫자',number:'숫자',boolean:'예 / 아니오'}[authoredType(schema).type] || '형식 확인 필요');
  const authoredWidget=schema=>{const value=authoredType(schema);return authoredOptions(value).length?(value.type==='array'?'multiselect':'select'):value.type==='boolean'?'boolean':['integer','number'].includes(value.type)?'number':'text';};
  const authoredSnapshot=()=>JSON.stringify(authoredTool?.draft || {});
  const newAuthoredKey=()=>JSON.stringify(['new',selection.system_id || '',selection.factory_id || '']);
  function rememberAuthored(){if(authoredTool)authoredCache.set(authoredTool.id || newAuthoredKey(),{record:clone(authoredTool),dirty:authoredDirty,check:clone(authoredCheck),checked:authoredChecked,view:authoredView,part:authoredPart,saved:clone(authoredSaved),trialValues:clone(authoredTrialValues),evidence:authoredEvidence});}
  function setAuthored(value){authoredTargetElement?.eesClose?.();authoredTargetElement=null;authoredWorkflows=null;authoredWorkflowError='';authoredWorkflowLoading=false;authoredSession++;authoredModal=null;authoredSaved={draft:clone(value.draft || {}),check:clone(value.check || {})};authoredTrialValues=clone(value.trial?.inputs || {});authoredTrialErrors={};authoredEvidence='';authoredTrialPending=false;authoredTrialUncertain=false;authoredTool=clone(value);authoredTool.draft ||= {};authoredTool.draft.input_ui ||= {};authoredTool.draft.output_ui ||= {kind:'list',path:'',fields:[]};if(!Array.isArray(authoredTool.draft.output_ui.fields))authoredTool.draft.output_ui.fields=[];authoredDirty=false;authoredCheck=clone(value.check || null);authoredChecked=authoredSnapshot();authoredView='basic';authoredPart='inputs';authoredPreview=false;authoredImport=false;authoredLatest=null;sharedToolId='';openTool(null);}
  function syncAuthoredInputs(){
    if(!authoredTool)return;const draft=authoredTool.draft;draft.input_ui ||= {};
    if(!draft.function&&authoredCheck?.functions?.length===1)draft.function=authoredCheck.functions[0].name;const selected=authoredCheck?.functions?.find(item=>item.name===draft.function);if(selected?.input_schema)authoredCheck.input_schema=clone(selected.input_schema);
    for(const [id,schema] of authoredFields())if(!Object.hasOwn(draft.input_ui,id)){const type=authoredType(schema);draft.input_ui[id]={label:id,question:schema.description || id,widget:authoredWidget(schema),option_labels:Object.fromEntries(authoredOptions(schema).map(value=>[String(value),String(value)])),...(Object.hasOwn(schema,'default')?{default:clone(schema.default)}:Object.hasOwn(type,'default')?{default:clone(type.default)}:type.type==='array'?{default:[]}:{})};authoredDirty=true;}
  }
  function captureAuthored(){
    if(!authoredTool||!capability().is_admin)return;const form=host?.querySelector?.('#ew-tool-draft-form');if(!form)return;
    const before=authoredSnapshot(),draft=authoredTool.draft,v=new FormData(form);
    for(const name of ['name','description','target','code','function'])if(v.has('draft_'+name))draft[name]=String(v.get('draft_'+name));
    if(v.has('draft_system')){const system=String(v.get('draft_system')),previous=draft.scope?.system_id || '';if(system||draft.scope){draft.scope={system_id:system,factory_id:system&&system===previous?String(v.get('draft_factory') || ''):''};}}
    for(const [index,[id,schema]] of authoredFields().entries()){
      const prefix='draft_input_'+index+'_',ui=draft.input_ui[id];if(!ui||typeof ui!=='object'||Array.isArray(ui))continue;
      for(const name of ['label','question','widget'])if(v.has(prefix+name))ui[name]=String(v.get(prefix+name));
      for(const [i,value] of authoredOptions(schema).entries())if(v.has(prefix+'option_'+i)){ui.option_labels ||= {};ui.option_labels[String(value)]=String(v.get(prefix+'option_'+i));}
      if(v.has(prefix+'default')){const raw=String(v.get(prefix+'default')),type=authoredType(schema);if(raw==='')delete ui.default;else if(type.type==='boolean')ui.default=raw==='true';else if(['integer','number'].includes(type.type))ui.default=Number(raw);else if(type.enum){ui.default=type.enum.find(value=>String(value)===raw) ?? raw;}else ui.default=raw;}
      if(v.has(prefix+'defaults_present'))ui.default=authoredOptions(schema).filter((_,i)=>v.has(prefix+'default_'+i));
    }
    if(v.has('draft_output_path'))draft.output_ui.path=String(v.get('draft_output_path'));
    for(const [i,field] of (draft.output_ui?.fields || []).entries()){for(const name of ['label','path','role'])if(v.has('draft_output_'+i+'_'+name))field[name]=String(v.get('draft_output_'+i+'_'+name));if(v.has('draft_output_'+i+'_present'))field.hidden=v.has('draft_output_'+i+'_hidden');}
    if(before!==authoredSnapshot()){authoredDirty=true;rememberAuthored();}const title=host?.querySelector?.('[data-draft-title]');if(title)title.textContent=draft.name || '새 도구';for(const [i,[id,schema]] of authoredFields().entries()){const binding=host?.querySelector?.('[data-draft-binding="'+i+'"]');if(binding)binding.textContent=(draft.input_ui[id]?.label || id)+' · '+authoredTypeLabel(schema);}const status=host?.querySelector?.('[data-draft-status]');if(status)status.textContent=authoredDirty?'저장하지 않은 변경 있음':'저장됨';
  }
  const authoredTrialFields=()=>Object.entries(authoredSaved?.check?.input_schema?.properties || {});
  const authoredTrialCurrent=()=>Boolean(authoredTool?.trial&&authoredTool.trial.draft_revision===authoredTool.revision&&authoredTool.trial.connection_revision===authoredTool.connection?.revision);
  const authoredTrialHidden=trial=>Boolean(trial?.status==='succeeded'&&trial.eligible_for_activation===false&&trial.raw_result===null&&!trial.rows?.length);
  const authoredCanActivate=()=>Boolean(authoredTool?.connection?.configured&&authoredPhase2()&&!authoredDirty&&!authoredTrialPending&&!authoredTrialUncertain&&authoredTrialCurrent()&&authoredTool.trial.eligible_for_activation);
  const authoredTrialReason=()=>authoredTrialPending?'시험 중입니다. 결과를 기다려 주세요.':authoredTrialUncertain?'이전 요청의 결과를 확인한 뒤 다시 시험해 주세요.':!authoredTool?.id?'먼저 도구를 저장해 주세요.':authoredDirty?'변경 내용을 저장한 뒤 시험해 주세요.':!authoredSaved?.check?.valid?'코드와 입력·결과 정의를 확인하고 저장해 주세요.':!authoredTool.connection?.configured?'주소와 로그인한 계정의 토큰을 설정해 주세요.':authoredTool.trial?.status==='running'?'시험 중입니다. 결과를 확인해 주세요.':'';
  const authoredMessages=items=>(Array.isArray(items)?items:[]).map(item=>`<p>${esc(typeof item==='string'?item:item.message || item.code || '')}</p>`).join('');
  const authoredTime=value=>value?workUI.time?.(value) || new Date(typeof value==='number'?value*1000:value).toLocaleString('ko-KR'):'';
  const authoredPerson=id=>state.native_users?.find(item=>item.id===id)?.name || state.people?.find(item=>item.value?.kind==='user'&&item.value.id===id)?.name || id || '';
  function resetAuthoredTrialDefaults(){for(const [id,schema] of authoredTrialFields())if(!Object.hasOwn(authoredTrialValues,id)){const ui=authoredSaved?.draft?.input_ui?.[id] || {};if(Object.hasOwn(ui,'default'))authoredTrialValues[id]=clone(ui.default);else if(Object.hasOwn(schema,'default'))authoredTrialValues[id]=clone(schema.default);else if(authoredType(schema).type==='array')authoredTrialValues[id]=[];}}
  function captureAuthoredLifecycle(){
    if(!authoredTool||!capability().is_admin)return;
    const connection=host?.querySelector?.('#ew-tool-connection-form');if(connection&&authoredModal?.type==='connection'){const v=new FormData(connection),url=String(v.get('draft_connection_url') || ''),token=String(v.get('draft_connection_token') || '');if(url!==authoredModal.base_url||token!==authoredModal.token)authoredModal.request_id=workUI.newId();authoredModal.base_url=url;authoredModal.token=token;}
    const form=host?.querySelector?.('#ew-tool-trial-form');if(form){const v=new FormData(form);for(const [i,[id,schema]] of authoredTrialFields().entries()){const name='draft_trial_'+i,type=authoredType(schema),options=authoredOptions(schema);if(type.type==='array'&&options.length)authoredTrialValues[id]=options.filter((_,j)=>v.has(name+'_option_'+j));else if(v.has(name)){const raw=String(v.get(name));if(raw==='')delete authoredTrialValues[id];else if(type.type==='array'){try{authoredTrialValues[id]=JSON.parse(raw);}catch(_){authoredTrialValues[id]=raw;}}else if(type.type==='boolean')authoredTrialValues[id]=raw==='true';else if(['integer','number'].includes(type.type))authoredTrialValues[id]=Number(raw);else authoredTrialValues[id]=options.find(value=>String(value)===raw) ?? raw;}}if(v.has('draft_trial_evidence'))authoredEvidence=String(v.get('draft_trial_evidence'));}
    const use=host?.querySelector?.('#ew-tool-use-form');if(use&&authoredModal?.type==='use'){const v=new FormData(use);authoredModal.groups=(state.native_groups || []).filter(group=>v.has('draft_use_group:'+group.id)).map(group=>group.id);authoredModal.evidence=String(v.get('draft_use_evidence') || '');}
  }
  function authoredTrialInputsHTML(){resetAuthoredTrialDefaults();return authoredTrialFields().map(([id,schema],i)=>{const ui=authoredSaved?.draft?.input_ui?.[id] || {},type=authoredType(schema),options=authoredOptions(schema),name='draft_trial_'+i,value=authoredTrialValues[id],required=authoredSaved.check.input_schema.required?.includes(id),label=ui.question || ui.label || id,invalid=authoredTrialErrors[id];let control;
    if(type.type==='array'&&options.length)control=options.map((option,j)=>check(name+'_option_'+j,ui.option_labels?.[String(option)] || String(option),Array.isArray(value)&&value.includes(option))).join('');
    else if(options.length)control=select(name,label,value ?? '',{'':'선택해 주세요',...Object.fromEntries(options.map(option=>[String(option),ui.option_labels?.[String(option)] || String(option)]))});
    else if(type.type==='boolean')control=select(name,label,value ?? '',{'':'선택해 주세요',true:'예',false:'아니오'});
    else if(type.type==='array')control=area(name,label,typeof value==='string'?value:JSON.stringify(value || []),'rows="2" placeholder="[&quot;값&quot;]"');
    else control=textInput(name,label,value ?? '',['number','integer'].includes(type.type)?'type="number" step="'+(type.type==='integer'?'1':'any')+'"':'');
    return `<fieldset class="ew-draft-trial-question" data-input-id="${esc(id)}"><legend>${esc(label)}${required?'<span class="ew-visually-hidden"> 필수</span>':''}</legend>${control}${invalid?`<p class="ew-author-error" role="alert">${esc(invalid)}</p>`:''}</fieldset>`;}).join('');}
  function authoredResultHTML(trial){
    const fields=(authoredSaved?.draft?.output_ui?.fields || []).filter(field=>!field.hidden),atPath=(item,path)=>String(path || '').split('.').filter(Boolean).reduce((value,key)=>value?.[key],item),display=value=>typeof value==='object'?JSON.stringify(value):String(value ?? ''),url=val=>{try{const parsed=new URL(String(val));return ['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password?parsed.href:'';}catch(_){return '';}};
    const rows=(Array.isArray(trial.rows)?trial.rows:[]).map(row=>{const title=fields.find(field=>field.role==='title'),category=fields.find(field=>field.role==='category'),link=fields.find(field=>field.role==='url'),href=link&&url(atPath(row,link.path));return `<div class="ew-draft-trial-row"><div>${title?`<strong>${esc(display(atPath(row,title.path)))}</strong>`:''}${category?`<small>${esc(display(atPath(row,category.path)))}</small>`:''}${fields.filter(field=>!['title','category','url'].includes(field.role)).map(field=>`<small>${esc(field.label || field.path)} · ${esc(display(atPath(row,field.path)))}</small>`).join('')}</div>${href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">열기</a>`:''}</div>`;}).join('');
    return `<section class="ew-draft-trial-result"><div class="ew-draft-trial-meta"><span class="ew-author-tag" data-state="${trial.completeness==='partial'?'warning':'available'}">${trial.completeness==='partial'?'부분 결과':'정상 응답'}</span><span>${esc(trial.count ?? trial.rows?.length ?? 0)}건${Number.isFinite(trial.duration_ms)?' · '+(trial.duration_ms/1000).toFixed(1)+'초':''}</span><time>${esc(authoredTime(trial.finished_at))}</time></div>${rows || '<p>찾은 문서 없음</p>'}${trial.fields_checked===false?'<p class="ew-draft-note">정상적으로 조회했지만 결과가 없어 개별 항목의 표시는 확인하지 못했습니다.</p>':''}${authoredMessages(trial.warnings)}<details class="ew-draft-trial-raw"><summary>전달한 값·원본 결과</summary><h4>전달한 값</h4><pre>${esc(JSON.stringify(trial.inputs || {},null,2))}</pre><h4>원본 결과</h4><pre>${esc(JSON.stringify(trial.raw_result ?? null,null,2))}</pre></details></section>`;
  }
  function authoredTrialHTML(){
    const trial=authoredTool.trial,connection=authoredTool.connection || {},active=authoredTool.use?.active_version || authoredTool.active_version,current=authoredTrialCurrent(),hidden=authoredTrialHidden(trial),stale=Boolean(trial&&!current),failed=!authoredTrialPending&&current&&['failed','unknown'].includes(trial.status),succeeded=!hidden&&!authoredTrialPending&&!authoredTrialUncertain&&current&&trial.status==='succeeded',partial=current&&trial.completeness==='partial',running=authoredTrialPending||current&&trial.status==='running',reason=authoredTrialReason();
    const heading=hidden?'시험 결과를 확인할 수 없습니다':authoredDirty?'변경 내용을 먼저 저장해 주세요':stale?'수정한 도구를 다시 시험해 주세요':failed?'시험 결과를 확인해 주세요':succeeded?'실제 사용 모습으로 확인':'저장한 도구를 시험해 보세요';
    return `<section class="ew-draft-trial" data-trial-status="${esc(running?'running':authoredTrialUncertain?'unknown':trial?.status || 'not_started')}"><h3>${heading}</h3><p class="ew-author-muted">${hidden?'이전 시험의 실행 상태와 지금 표시할 수 있는 결과를 구분합니다.':authoredDirty?'저장한 기능·입력·결과로만 시험합니다.':stale?'저장한 수정본 r'+authoredTool.revision+' · 시험 전':failed?'입력한 값은 그대로 유지됩니다.':succeeded?'저장한 기능·입력·결과로 시험합니다. 수정하면 저장 후 다시 시험해 주세요.':connection.configured?'연결 설정을 저장했습니다.':'기능·입력·결과를 저장했습니다. 연결을 설정하면 첫 시험을 시작할 수 있습니다.'}</p>${stale?'<div class="ew-draft-trial-state" data-tone="warning"><strong>수정 전 시험은 적용되지 않습니다</strong><p>기능·입력·결과 또는 연결 설정이 바뀌면 저장한 수정본을 다시 시험합니다.</p></div>':''}<form id="ew-tool-trial-form" class="ew-draft-trial-form">${authoredTrialInputsHTML()}${hidden?`<div class="ew-draft-trial-state" data-tone="warning"><strong>이 시험 결과를 현재 연결 상태로 표시할 수 없습니다</strong>${authoredMessages(trial.activation_reasons)}</div>`:''}${!connection.configured?`<div class="ew-draft-trial-state" data-tone="warning"><strong>${esc(authoredTool.draft.target || '도구')} 연결이 필요합니다</strong><p>주소와 로그인한 계정의 토큰을 설정해 주세요.</p></div>`:failed?`<div class="ew-draft-trial-state" data-tone="error"><strong>${trial.status==='unknown'?'시험 완료 여부를 확인하지 못했습니다':'조회하지 못했습니다'}</strong>${authoredMessages(trial.errors)}${trial.status==='unknown'?'<p>외부 요청이 처리되지 않았다고 단정할 수 없습니다. 자동으로 다시 실행하지 않습니다.</p>':''}</div>`:!hidden&&!succeeded&&!stale&&!running&&!authoredTrialUncertain&&!reason?'<div class="ew-draft-trial-state" data-tone="ready"><strong>시험할 준비가 됐습니다</strong><p>입력한 값으로 실제 조회를 요청합니다. 연결·입력·결과를 함께 확인합니다.</p></div>':''}<div class="ew-draft-trial-actions" data-connected="${Boolean(connection.configured)}">${succeeded?b(esc(authoredTool.draft.target || '도구')+' 연결됨','draft_connection','class="ew-author-link" aria-label="연결 설정 열기" data-mutation'):b('연결 설정'+(connection.configured?'':' 열기'),'draft_connection','data-mutation')}${b(running||authoredTrialUncertain?'결과 확인':stale?'수정본 시험하기':trial?'다시 시험':'시험하기',running||authoredTrialUncertain?'draft_trial_refresh':'draft_trial_start',`class="${succeeded?'':'ew-primary'}" data-mutation data-fixed-disabled="${!running&&!authoredTrialUncertain&&Boolean(reason)}" ${!running&&!authoredTrialUncertain&&reason?'disabled':''}`)}</div>${reason?`<p class="ew-author-muted">${esc(reason==='주소와 로그인한 계정의 토큰을 설정해 주세요.'?'연결 설정을 저장하면 시험하기가 활성화됩니다.':reason)}</p>`:''}${succeeded?authoredResultHTML(trial):''}${running?'<p role="status">시험 중입니다. 같은 시험의 결과를 확인하며 자동으로 다시 실행하지 않습니다.</p>':''}${partial?'<p class="ew-author-error">부분 결과는 시험이 끝난 것으로 확인할 수 없습니다. 사용 설정할 수 없습니다.</p>':''}${failed?'<p class="ew-author-muted">시험에 실패해 사용 가능으로 설정할 수 없습니다.</p>':''}${succeeded?`<p class="ew-draft-note">시험은 도구 응답을 확인합니다. 업무절차를 실행하거나 작업을 완료 처리하지 않습니다.</p>${textInput('draft_trial_evidence','확인 근거',authoredEvidence,'maxlength="2000"')}`:''}${active&&stale?`<div class="ew-draft-note ew-draft-active-note"><strong>업무에서는 사용 버전 v${esc(active)} 유지</strong><p>수정본 r${authoredTool.revision}을 시험하고 사용 설정하기 전까지 기존 사용 버전을 유지합니다.</p></div>`:''}${trial&&!authoredCanActivate()&&current&&succeeded?authoredMessages(trial.activation_reasons):''}</form></section>`;
  }
  async function loadAuthoredWorkflows(){
    if(!authoredPhase3()||!authoredTool?.id||!capability().is_admin)return null;
    const owner=actor,generation=epoch,session=authoredSession,id=authoredTool.id;authoredWorkflowLoading=true;authoredWorkflowError='';paint();
    try{const result=await callbacks.read({system_id:'',include:'authoring'});if(owner!==actor||generation!==epoch||session!==authoredSession||id!==authoredTool?.id||!capability().is_admin)return null;if(!result)throw new Error('연결할 업무절차를 읽지 못했습니다. 다시 열어 주세요.');if(result.capabilities?.is_admin===false)throw new Error('현재 계정의 도구 관리 권한을 확인해 주세요.');authoredWorkflows=clone(result.workflows||[]);return authoredWorkflows;}
    catch(reason){if(owner===actor&&generation===epoch&&session===authoredSession){authoredWorkflows=null;authoredWorkflowError=reason.message||'연결할 업무절차를 읽지 못했습니다.';}return null;}
    finally{if(owner===actor&&generation===epoch&&session===authoredSession){authoredWorkflowLoading=false;paint();}}
  }
  function authoredWorkflowDefinition(workflow){return drafts.get(JSON.stringify([actor,workflow.system_id||'',workflow.id]))?.editor || definitionOf(workflow);}
  function authoredUsageHTML(){
    if(!authoredPhase3())return '<div class="ew-draft-card"><strong>아직 연결한 업무절차가 없습니다</strong><p>업무절차 연결은 다음 단계에서 지원합니다.</p></div>';
    const uses=sharedTools().find(item=>item.id===authoredTool.id)?.uses||[];
    return uses.length?`<div class="ew-draft-usage-list">${uses.map(use=>`<div><strong>${esc(use.workflow_name||'업무절차')}</strong><p>${esc([use.stage_name,use.job_name].filter(Boolean).join(' › '))}</p><small>${esc(use.definition_state==='draft'?'초안':use.definition_state==='published'?'게시본':use.definition_state==='schedule'?'위임 예약':'연결 기록')}${use.schedule_id?' · '+esc(use.schedule_state==='enabled'?'위임 중':use.schedule_state==='disabled'?'위임 중지':'예약 상태 확인 필요'):''}</small>${b('작업 열기','draft_workflow_open',`data-id="${esc(use.workflow_id)}" data-system-id="${esc(use.system_id||'')}" data-job-id="${esc(use.job_id)}" class="ew-author-link"`)}</div>`).join('')}</div>`:'<div class="ew-draft-card"><strong>아직 연결한 업무절차가 없습니다</strong><p>아래에서 사용할 작업을 선택해 주세요.</p></div>';
  }
  async function openAuthoredWorkflowTarget(){
    if(!authoredConnectable()||authoredTargetPending)return;captureAuthored();rememberAuthored();const boundary={owner:actor,epoch,session:authoredSession,id:authoredTool.id};authoredTargetPending=true;
    const current=()=>actor===boundary.owner&&epoch===boundary.epoch&&authoredSession===boundary.session&&authoredTool?.id===boundary.id&&capability().is_admin;
    let element;const restoreFocus=()=>{if(current())host?.querySelector?.('[data-author-action=draft_workflow_connect]')?.focus?.({preventScroll:true});};
    try{const available=await loadAuthoredWorkflows();if(!current()||!available||!authoredConnectable())return;const choices=available.filter(workflow=>workflow.can_manage&&definitionOf(workflow));let workflow=choices.find(item=>item.id===workflowId()),stageId='',jobId='';
      const definition=()=>workflow?authoredWorkflowDefinition(workflow):null,stages=()=>nodes(definition()).filter(node=>node.type==='t'),workJobs=()=>jobs(definition()).filter(job=>(job.parent_id||job.parent)===stageId);
      const pending=dialog({title:'어느 작업에서 사용할까요?',html:'<div id="ew-tool-workflow-target"></div>',confirmLabel:'이 작업에 연결',restoreFocus});element=workUI.$('#ees-work-dialog');authoredTargetElement=element;element?.classList?.add('ew-workflow-target-dialog');
      const paintTarget=()=>{const body=element?.querySelector?.('#ew-tool-workflow-target');if(body)body.innerHTML=`<p>선택한 작업에서 도구 설정을 이어갑니다.</p><label>업무절차<select data-tool-workflow><option value="">업무절차 선택</option>${choices.map(item=>`<option value="${esc(item.id)}" ${item===workflow?'selected':''}>${esc(item.name)} · ${esc(item.system_id)}</option>`).join('')}</select></label><label>단계<select data-tool-stage ${workflow?'':'disabled'}><option value="">단계 선택</option>${stages().map(node=>`<option value="${esc(node.id)}" ${node.id===stageId?'selected':''}>${esc(node.name)}</option>`).join('')}</select></label><label>작업<select data-tool-job ${stageId?'':'disabled'}><option value="">작업 선택</option>${workJobs().map(node=>`<option value="${esc(node.id)}" ${node.id===jobId?'selected':''}>${esc(node.name)}</option>`).join('')}</select></label>${!choices.length?'<p role="status">편집할 수 있는 업무절차가 없습니다. 업무절차에서 단계와 작업을 만든 뒤 연결해 주세요.</p>':''}<div class="ew-draft-note"><strong>${esc(sharedTools().find(item=>item.id===boundary.id)?.name||authoredTool.draft.name)}</strong><p>이 도구와 입력 질문을 선택한 작업에 연결합니다.</p></div>`;const confirm=element?.querySelector?.('[data-dialog-confirm]');if(confirm){confirm.disabled=!workJobs().some(node=>node.id===jobId);confirm.textContent='이 작업에 연결';}};
      const onChange=event=>{const target=event.target;if(target.dataset?.toolWorkflow!==undefined){workflow=choices.find(item=>item.id===target.value);stageId='';jobId='';}else if(target.dataset?.toolStage!==undefined){stageId=stages().some(node=>node.id===target.value)?target.value:'';jobId='';}else if(target.dataset?.toolJob!==undefined){jobId=workJobs().some(node=>node.id===target.value)?target.value:'';}else return;const attribute=target.dataset.toolWorkflow!==undefined?'data-tool-workflow':target.dataset.toolStage!==undefined?'data-tool-stage':'data-tool-job';paintTarget();element?.querySelector?.('['+attribute+']')?.focus?.();};
      element?.addEventListener?.('change',onChange);paintTarget();element?.querySelector?.('[data-tool-workflow]')?.focus?.();let accepted;try{accepted=await pending;}finally{element?.removeEventListener?.('change',onChange);}if(!accepted||!current()||!authoredConnectable()||!workflow||!workJobs().some(node=>node.id===jobId))return;
      const destination={workflowId:workflow.id,systemId:workflow.system_id,jobId,toolId:boundary.id};await callbacks.openWorkflow?.(destination.workflowId,destination.systemId);if(actor!==boundary.owner||workflowId()!==destination.workflowId||selection.system_id!==destination.systemId||!capability().is_admin)return;if(!editor&&!(await load()))return;if(!canAuthor()||!jobs(editor).some(node=>node.id===destination.jobId))return;if(!jobToolChoices().some(choice=>choice.key==='shared:'+destination.toolId)){error='도구 상태가 바뀌었습니다. 도구를 다시 확인해 주세요.';paint();return;}selectedNode=destination.jobId;expandedStage=nodes(editor).find(node=>node.id===selectedNode)?.parent_id||nodes(editor).find(node=>node.id===selectedNode)?.parent||'';tab='content';paint();await openJobToolSetup({initialKey:'shared:'+destination.toolId});
    }finally{if(authoredTargetElement===element)authoredTargetElement=null;authoredTargetPending=false;restoreFocus();}
  }
  function authoredUseHTML(){const use=authoredTool.use || {},groups=use.groups || [],versions=use.versions || [],active=use.active_version || authoredTool.active_version;return `<section class="ew-draft-use" data-use-state="${esc(use.state || 'draft')}" data-active-version="${esc(active || '')}"><div class="ew-author-heading"><h3>${active?'사용 버전 v'+esc(active):'아직 사용 설정하지 않았습니다'}</h3>${b('수정하기','draft_tab','data-id="basic"')}</div>${active?`<p class="ew-author-muted">${esc(authoredTime(use.confirmed_at))} ${esc(authoredPerson(use.confirmed_by))} 확인 · 시험 결과와 확인 근거가 기록됩니다.</p><dl><dt>쓸 수 있는 그룹</dt><dd>${esc(groups.map(id=>state.native_groups?.find(group=>group.id===id)?.name || '그룹 확인 필요').join(', ') || '없음')}</dd></dl>${b('사용 권한 변경','draft_use_access','class="ew-author-link" data-mutation')}<section class="ew-draft-uses"><h3>쓰는 곳</h3>${authoredUsageHTML()}</section><h3>버전 기록</h3><div class="ew-draft-use-history">${versions.map(version=>`<section><dl><dt>v${esc(version.version)}${version.version===active?' · '+(use.state==='disabled'?'사용 중지':'사용 중'):''}</dt><dd>${esc(authoredTime(version.confirmed_at))} · ${esc(authoredPerson(version.confirmed_by))}</dd><dt>확인 근거</dt><dd>${esc(version.evidence || '')}</dd></dl></section>`).join('')}</div><p class="ew-draft-note">수정하는 동안 사용 버전은 유지됩니다. 새 버전 적용 전에는 영향을 받는 업무절차를 확인합니다.</p>${use.state==='disabled'?'<p class="ew-draft-note">사용을 중지했습니다. 저장하거나 재시험해도 자동으로 다시 켜지지 않습니다.</p>':''}${b(use.state==='disabled'?'사용 재개':'사용 중지',use.state==='disabled'?'draft_use_enable':'draft_use_disable','class="ew-author-link" data-mutation')}`:`<p>저장한 도구를 시험하고 쓸 수 있는 그룹과 확인 근거를 정해 주세요.</p>${b('시험으로','draft_tab','data-id="trial"')}`}</section>`;}
  function authoredModalHTML(){const modal=authoredModal,connection=modal.type==='connection',title=connection?(authoredTool.draft.target || '도구')+' 연결 설정':modal.access?'도구 사용 권한':'도구 사용 설정';return `<div class="ew-draft-modal-backdrop"><section class="ew-draft-modal" data-modal-type="${modal.type}" role="dialog" aria-modal="true" aria-labelledby="ew-draft-modal-title"><h2 id="ew-draft-modal-title">${esc(title)}</h2>${connection?`<p class="ew-author-muted">${esc(authoredTool.draft.name || '이 도구')}에서 사용할 연결입니다.</p><form id="ew-tool-connection-form">${textInput('draft_connection_url',(authoredTool.draft.target || '도구')+' 주소',modal.base_url,'type="url" autocomplete="off" placeholder="https://confluence.example.com"')}${textInput('draft_connection_token','로그인한 계정의 토큰','','type="password" autocomplete="new-password"')}${authoredTool.connection?.token_set?'<p class="ew-author-muted">저장된 토큰이 있습니다. 비워서 저장하면 그대로 유지합니다.</p>':''}<p class="ew-author-muted">기존 도구 설정에 저장합니다. 공유 화면과 실행 기록에는 토큰을 표시하지 않습니다.</p><div class="ew-draft-note"><strong>시험 전에 한 번 설정</strong><p>저장 후 원래 화면으로 돌아옵니다. 연결이 올바른지는 시험 결과로 확인합니다.</p></div></form>`:`<strong>${esc(authoredTool.draft.name)}</strong>${modal.access?'':`<p class="ew-draft-note">시험한 저장본을 업무에서 사용할 수 있게 합니다. 저장 후 수정한 내용이 있으면 다시 시험해 주세요.</p>`}<form id="ew-tool-use-form"><fieldset><legend>쓸 수 있는 그룹</legend>${(state.native_groups || []).map(group=>check('draft_use_group:'+group.id,group.name || group.id,modal.groups.includes(group.id))).join('') || '<p>선택할 그룹이 없습니다.</p>'}</fieldset>${modal.access?'':`${area('draft_use_evidence','확인 근거',modal.evidence,'rows="1" minlength="8" maxlength="2000"')}<p class="ew-author-muted">확인자와 시각을 기록하고 시험한 저장본을 사용합니다.</p>`}</form>`}${modal.error?`<p class="ew-author-error" role="alert">${esc(modal.error)}</p>`:''}<div class="ew-draft-modal-footer">${b('취소','draft_modal_cancel')}${b(connection?'저장하고 돌아가기':modal.access?'권한 저장':'사용 가능으로 설정',connection?'draft_connection_save':'draft_use_confirm','class="ew-primary" data-mutation')}</div></section></div>`;}
  function clearAuthoredEvidenceObserver(){authoredEvidenceObserver?.disconnect();authoredEvidenceObserver=null;authoredEvidenceNode=null;authoredEvidenceWidth=null;}
  function resizeAuthoredEvidence(){
    const field=authoredModal?.type==='use'?host?.querySelector?.('[name=draft_use_evidence]'):null;
    if(field!==authoredEvidenceNode){clearAuthoredEvidenceObserver();if(field?.style){authoredEvidenceNode=field;if(typeof ResizeObserver==='function'){authoredEvidenceObserver=new ResizeObserver(entries=>{const width=entries.find(entry=>entry.target===field)?.contentRect.width;if(authoredEvidenceNode===field&&field.isConnected!==false&&Number.isFinite(width)&&width!==authoredEvidenceWidth){authoredEvidenceWidth=width;resizeAuthoredEvidence();}});authoredEvidenceObserver.observe(field);}}}
    if(field?.style){field.style.height='auto';field.style.height=Math.min(field.scrollHeight,180)+'px';}
  }
  function closeAuthoredModal(){const modal=authoredModal;if(!modal)return;authoredModal=null;focusRequest={field:'[data-author-action='+modal.opener+']'};paint();const container=host?.querySelector?.(authoredView==='code'?'.ew-draft-code':'.ew-author-scroll');if(container)container.scrollTop=modal.scroll || 0;}
  async function authoredLifecycleRequest(action,payload={},requestId){
    if(busy||!authoredPhase2()||!authoredTool?.id||!capability().is_admin)return null;captureAuthored();captureAuthoredLifecycle();const generation=epoch,session=authoredSession,owner=actor,id=authoredTool.id,body={action,tool_id:id,...payload};if(!action.endsWith('_get'))body.request_id=requestId || workUI.newId();busy=true;error='';notice='';if(action==='tool_draft_trial_start'){authoredTrialPending=true;paint();}setBusy(true);
    try{const result=await callbacks.operationsCommand?.(body);if(generation!==epoch||session!==authoredSession||actor!==owner||authoredTool?.id!==id||!capability().is_admin)return null;if(!result||result.ok===false)throw Object.assign(new Error(result?.error?.message || '도구 요청을 완료하지 못했습니다.'),{code:result?.error?.code});captureAuthoredLifecycle();const record=result.tool_draft;
      if(record){for(const name of ['connection','trial','use','active_version'])if(Object.hasOwn(record,name))authoredTool[name]=clone(record[name]);}
      for(const name of ['connection','trial','use'])if(Object.hasOwn(result,name))authoredTool[name]=clone(result[name]);if(result.use)authoredTool.active_version=result.use.active_version;if(authoredTrialHidden(authoredTool.trial)){authoredTrialValues={};authoredEvidence='';}if(action==='tool_draft_trial_start'||action==='tool_draft_trial_get'||action==='tool_draft_get')authoredTrialUncertain=false;rememberAuthored();return result;
    }catch(reason){if(generation===epoch&&session===authoredSession&&actor===owner){if(action==='tool_draft_trial_start')authoredTrialUncertain=true;const message=reason.message || '요청을 완료하지 못했습니다.';if(authoredModal)authoredModal.error=message;else error=message;}return null;}
    finally{delete body.token;if(generation===epoch){if(session===authoredSession&&action==='tool_draft_trial_start')authoredTrialPending=false;busy=false;paint();}}
  }
  async function authoredLifecycleAction(action,target){
    if(!authoredPhase2()||!authoredTool)return false;
    if(action==='draft_modal_cancel'){closeAuthoredModal();return true;}
    if(action==='draft_connection'){if(!authoredTool.id){error='먼저 도구를 저장한 뒤 연결을 설정해 주세요.';paint();return true;}captureAuthored();captureAuthoredLifecycle();const scroll=host?.querySelector?.(authoredView==='code'?'.ew-draft-code':'.ew-author-scroll')?.scrollTop || 0,result=await authoredLifecycleRequest('tool_draft_connection_get');if(result){authoredModal={type:'connection',base_url:result.connection?.base_url || '',token:'',request_id:workUI.newId(),opener:action,scroll};focusRequest={field:'[name=draft_connection_url]'};paint();}return true;}
    if(action==='draft_connection_save'&&authoredModal?.type==='connection'){captureAuthoredLifecycle();const modal=authoredModal;let parsed;try{parsed=new URL(modal.base_url);}catch(_){}if(!parsed||!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||parsed.search||parsed.hash){modal.error='http 또는 https 기본 주소를 입력해 주세요. 계정 정보·쿼리·조각 주소는 사용할 수 없습니다.';paint();return true;}const requestId=modal.request_id,result=await authoredLifecycleRequest('tool_draft_connection_save',{expected_revision:authoredTool.revision,expected_connection_revision:authoredTool.connection?.revision || 0,base_url:modal.base_url,token:modal.token},requestId);if(result&&authoredModal===modal){if(modal.request_id!==requestId){notice='보낸 연결 설정을 저장했습니다. 이후 변경은 아직 저장하지 않았습니다.';modal.error='';paint();}else{notice='연결 설정을 저장했습니다.';closeAuthoredModal();}}return true;}
    if(action==='draft_trial_start'){captureAuthoredLifecycle();const reason=authoredTrialReason();if(reason){error=reason;paint();return true;}authoredTrialErrors={};for(const [id,schema] of authoredTrialFields()){const value=authoredTrialValues[id],type=authoredType(schema);if(authoredSaved.check.input_schema.required?.includes(id)&&(value===undefined||value===null||value===''))authoredTrialErrors[id]='값을 입력해 주세요.';else if(value!==undefined&&((['integer','number'].includes(type.type)&&(!Number.isFinite(value)||type.type==='integer'&&!Number.isInteger(value)))||(type.type==='array'&&!Array.isArray(value))))authoredTrialErrors[id]=authoredTypeLabel(schema)+' 형식으로 입력해 주세요.';}if(Object.keys(authoredTrialErrors).length){paint();return true;}await authoredLifecycleRequest('tool_draft_trial_start',{expected_revision:authoredTool.revision,expected_connection_revision:authoredTool.connection?.revision || 0,inputs:clone(authoredTrialValues)});return true;}
    if(action==='draft_trial_refresh'){if(authoredTrialUncertain)await authoredLifecycleRequest('tool_draft_get');else if(authoredTool.trial?.id)await authoredLifecycleRequest('tool_draft_trial_get',{trial_id:authoredTool.trial.id});return true;}
    if(action==='draft_use_open'||action==='draft_use_access'){captureAuthoredLifecycle();if(action==='draft_use_open'&&!authoredCanActivate()){error='현재 저장본의 성공한 시험을 확인한 뒤 사용 설정해 주세요.';paint();return true;}authoredModal={type:'use',access:action==='draft_use_access',groups:clone(authoredTool.use?.groups || []),evidence:authoredEvidence,opener:action,scroll:host?.querySelector?.('.ew-author-scroll')?.scrollTop || 0};focusRequest={field:'#ew-tool-use-form input'};paint();return true;}
    if(action==='draft_use_confirm'&&authoredModal?.type==='use'){captureAuthoredLifecycle();const modal=authoredModal;if(!modal.access&&!authoredCanActivate()){modal.error='수정한 저장본을 다시 시험해 주세요.';paint();return true;}if(!modal.access&&(!modal.groups.length||modal.evidence.trim().length<8||modal.evidence.length>2000)){modal.error='그룹을 하나 이상 고르고 확인 근거를 8~2,000자로 입력해 주세요.';paint();return true;}const submitted=JSON.stringify([modal.groups,modal.evidence]),result=await authoredLifecycleRequest(modal.access?'tool_draft_use_access':'tool_draft_use_set',{expected_use_revision:authoredTool.use?.revision || 0,groups:modal.groups,...(modal.access?{}:{trial_id:authoredTool.trial.id,expected_revision:authoredTool.revision,expected_connection_revision:authoredTool.connection.revision,evidence:modal.evidence})});if(result&&authoredModal===modal){if(submitted!==JSON.stringify([modal.groups,modal.evidence])){notice='보낸 사용 설정을 저장했습니다. 이후 변경은 아직 저장하지 않았습니다.';modal.error='';paint();return true;}authoredModal=null;authoredView='use';notice=modal.access?'사용 권한을 저장했습니다.':'시험한 저장본의 사용 설정을 저장했습니다.';paint();await callbacks.changed?.();}return true;}
    if(['draft_use_disable','draft_use_enable'].includes(action)){const session=authoredSession,useRevision=authoredTool.use?.revision,disable=action==='draft_use_disable';if(await confirmDialog({title:disable?'도구 사용을 중지할까요?':'도구 사용을 재개할까요?',html:'<p>사용 버전과 기록은 보존합니다.</p>',confirmLabel:disable?'사용 중지':'사용 재개'})&&session===authoredSession&&useRevision===authoredTool.use?.revision){const result=await authoredLifecycleRequest(disable?'tool_draft_use_disable':'tool_draft_use_enable',{expected_use_revision:useRevision});if(result)await callbacks.changed?.();}return true;}
    return false;
  }
  function authoredDiagnostics(){if(!authoredCheck)return '';const stale=authoredChecked!==authoredSnapshot();return `<section class="ew-draft-check" aria-live="polite"><strong>${stale?'변경 뒤 다시 확인해 주세요':authoredCheck.valid?'코드·표시 정의 확인 완료':'확인할 내용 '+(authoredCheck.errors?.length || 0)+'개'}</strong>${(authoredCheck.errors || []).map(item=>`<p>${item.line?esc(item.line)+'행 · ':''}${esc(item.message)}</p>`).join('')}<p>코드를 실행하지 않는 정적 검사입니다. 실제 동작은 아직 시험하지 않았습니다.</p></section>`;}
  function authoredListVersion(item){
    const version=item.authored?item.active_version:item.version;
    if(!version)return item.authored?'작성 중':'확인 전';
    const usage=item.authored?sharedTools().find(tool=>tool.id===item.id)?.uses:item.uses;
    return 'v'+version+(Array.isArray(usage)?' · 쓰는 곳 '+usage.length:'');
  }
  function authoredListHTML(){
    const catalog=workToolCatalog(state,selection),items=catalog.filter(item=>!item.legacy),query=authoredSearch.toLocaleLowerCase(),filtered=items.filter(item=>(authoredFilter==='all'||(item.kind || 'read')===(authoredFilter==='read'?'read':'request'))&&(!query||(item.name+' '+(item.description || '')).toLocaleLowerCase().includes(query)));
    return `<div class="ew-author-heading ew-draft-list-head"><h2>도구 <small>${catalog.length}개</small></h2>${capability().is_admin?b('새 도구','draft_new','class="ew-primary"'):''}</div><p class="ew-draft-intro">선택한 공장·시스템의 도구와 공통 도구를 표시합니다.</p>${state.operations?.shared_tools_notice?`<p role="status">${esc(state.operations.shared_tools_notice)}</p>`:''}<label class="ew-draft-search"><span>도구 찾기</span><input id="ew-draft-search" type="search" aria-label="도구 이름이나 하는 일로 찾기" value="${esc(authoredSearch)}" placeholder="이름이나 하는 일로 찾기"></label><div class="ew-draft-filters" aria-label="도구 동작 필터">${Object.entries({all:'전체',read:'조회',request:'변경'}).map(([id,label])=>b(label,'draft_filter',`data-id="${id}" aria-pressed="${authoredFilter===id}"`)).join('')}</div><div class="ew-draft-list ew-draft-catalog">${filtered.map(item=>b(`<span class="ew-draft-row-text"><strong>${esc(item.name || '이름 없는 도구')}</strong><span>${esc(item.description || '하는 일을 작성해 주세요.')}</span><small>${esc(toolScopeLabel(item))} · ${esc(item.target || '연결 서비스 미지정')} · ${esc(authoredListVersion(item))}</small></span><span class="ew-author-tag" data-state="${item.authored?(item.state==='disabled'?'disabled':item.active_version?'available':'draft'):esc(sharedBadgeState(item))}">${item.authored?(item.state==='disabled'?'사용 중지':item.active_version?'쓸 수 있음':'확인 전'):sharedLabel(item)}</span>${icon('69549')}`,item.authored?'draft_open':'shared_open',`data-id="${esc(item.id)}"`)).join('') || `<p class="ew-author-empty">${query?'찾는 도구가 없습니다. 다른 이름으로 찾아보세요.':'선택한 공장·시스템에 등록된 도구가 없습니다.'}</p>`}</div><p class="ew-draft-note">‘확인 전’ 도구는 저장돼 있지만 업무절차에서 아직 고를 수 없습니다.</p><details class="ew-draft-legacy"><summary>이전 방식 도구 · 관리 시스템별</summary><p class="ew-author-muted">기존 도구의 확인·사용 관리를 계속할 수 있습니다.</p>${canAuthor()?b('이전 방식 도구 만들기','tool_create','class="ew-author-link"'):''}<div class="ew-author-list">${allTools().filter(item=>workToolMatchesScope(item,selection)).map(item=>b(`<strong>${esc(item.name || item.id)}</strong><small>${esc(item.system_id || '')}</small>`,'tool_open',`data-id="${esc(item.id)}"`)).join('') || '<p>등록된 이전 방식 도구가 없습니다.</p>'}</div></details>`;
  }
  function authoredImportHTML(){return `${b(icon('e01ea')+'기본 정보','draft_import_back','class="ew-author-back"')}<h2>기존 도구에서 가져오기</h2><p>읽을 수 있는 도구의 코드와 기능 정의를 새 초안으로 복사합니다. 원본의 설정·개인 토큰은 가져오지 않습니다.</p><div class="ew-draft-list">${(state.operations?.tool_import_sources || []).map(source=>`<section class="ew-draft-card"><h3>${esc(source.name || source.id)}</h3>${(source.functions || []).map(fn=>b(`<span>${esc(fn)}</span>${icon('69549')}`,'draft_import',`data-id="${esc(source.id)}" data-function="${esc(fn)}" data-mutation`)).join('')}</section>`).join('') || '<p class="ew-author-empty">현재 읽을 수 있는 기존 도구가 없습니다.</p>'}</div>`;}
  function toolScopeLabel(item){const scope=item.scope || {};if(!scope.system_id)return '공통';const factory=factories().find(item=>item.id===scope.factory_id);return (scope.factory_id?(factory?.name || scope.factory_id):'전체 공장')+' · '+scope.system_id;}
  function authoredScopeHTML(){const scope=authoredTool.draft.scope || {},systems={'':'공통 · 모든 시스템',...optionList(toolSystems())},options={'':'전체 공장',...optionList((state.operations?.tool_scope_factories || factories()).filter(item=>item.system_id===scope.system_id))};if(scope.system_id&&!systems[scope.system_id])systems[scope.system_id]=scope.system_id;if(scope.factory_id&&!options[scope.factory_id])options[scope.factory_id]=scope.factory_id;return `<div class="ew-draft-scope">${select('draft_system','시스템 분류',scope.system_id || '',systems)}${select('draft_factory','공장 분류',scope.factory_id || '',options,scope.system_id?'':'disabled data-preserve="true"')}</div>`;}
  function authoredBasicHTML(){const draft=authoredTool.draft;return `${textInput('draft_name','도구 이름',draft.name,'maxlength="160" placeholder="도구 이름"')}${area('draft_description','하는 일',draft.description,'rows="1" maxlength="2000" placeholder="무엇을 하는 도구인지 설명해 주세요"')}${authoredScopeHTML()}${textInput('draft_target','연결 서비스',draft.target,'maxlength="160" placeholder="예: Confluence"')}<div class="ew-draft-kind"><span>동작</span><span class="ew-author-tag">조회</span><span>정보를 읽어 옵니다</span></div><section class="ew-draft-function"><h3>실제 동작 만들기</h3><div class="ew-draft-card"><strong>${draft.code?esc(draft.function || '작성 중인 기능'):'아직 작성된 기능이 없습니다'}</strong><p>${draft.code?'작성한 코드와 입력·결과를 이 도구에 저장합니다.':'입력받은 값으로 어떤 일을 할지 코드로 작성합니다.'}</p><p>저장만으로 실행되지는 않습니다.</p>${b(draft.code?'기능 수정':'기능 작성','draft_code','class="ew-primary" data-mutation')}${b('기존 도구에서 가져오기','draft_import_picker','class="ew-author-link" data-mutation')}</div></section><p class="ew-draft-note">기능 작성 → 입력·결과 설정 순서로 만듭니다. 기존 도구의 코드를 가져와 수정할 수도 있습니다.</p>`;}
  function authoredStaleMappings(){
    const draft=authoredTool?.draft,selected=authoredCheck?.functions?.find(item=>item.name===draft?.function);if(!draft||!selected?.input_schema)return [];
    const properties=selected.input_schema.properties || {},stale=[];
    for(const [id,ui] of Object.entries(draft.input_ui || {})){if(!Object.hasOwn(properties,id)){stale.push({id,label:ui?.label || id});continue;}const allowed=new Set(authoredOptions(properties[id]).map(String));for(const value of Object.keys(ui?.option_labels || {}))if(!allowed.has(value))stale.push({id,value,label:ui.option_labels[value] || value});}return stale;
  }
  function authoredStaleHTML(){const stale=authoredStaleMappings();return stale.length?`<section class="ew-draft-card ew-draft-orphans"><h3>이전 입력 설정</h3><p>현재 확인한 기능에 없는 입력과 선택지입니다. 작성한 문구는 삭제하기 전까지 보존됩니다.</p>${stale.map(item=>`<p><strong>${esc(item.label)}</strong> · ${esc(item.id)}${Object.hasOwn(item,'value')?' / '+esc(item.value):' · 입력'}</p>`).join('')}${b('이전 입력 설정 삭제','draft_cleanup','class="ew-author-link" data-mutation')}</section>`:'';}
  function authoredInputHTML(){const draft=authoredTool.draft;return `<h3>업무절차에서 물어볼 질문</h3><p class="ew-author-muted">기능이 받는 값에 질문 문구와 선택지 이름을 붙입니다.</p>${authoredFields().map(([id,schema],i)=>{const ui=draft.input_ui[id] && typeof draft.input_ui[id]==='object'?draft.input_ui[id]:{},type=authoredType(schema),options=authoredOptions(schema),prefix='draft_input_'+i+'_';return `<section class="ew-draft-card"><div class="ew-author-heading"><label class="ew-draft-input-title"><span class="ew-visually-hidden">입력 이름</span><input name="${prefix}label" value="${esc(ui.label || id)}" maxlength="160"></label>${authoredCheck.input_schema.required?.includes(id)?'<span class="ew-author-tag">필수</span>':''}</div>${textInput(prefix+'question','질문 문구',ui.question || '',`placeholder="${esc(id)}"`)}${select(prefix+'widget','입력 방식',ui.widget || authoredWidget(schema),type.type==='array'?{multiselect:'여러 개 선택'}:type.type==='boolean'?{boolean:'예 / 아니오'}:options.length?{select:'하나 선택'}:['number','integer'].includes(type.type)?{number:'숫자'}:{text:'텍스트'})}${options.length?`<p class="ew-author-muted">선택지 이름 · 기능의 허용 값</p><div class="ew-draft-options">${options.map((value,j)=>`<label><span class="ew-visually-hidden">${esc(String(value))} 표시 이름</span><input name="${prefix}option_${j}" value="${esc(ui.option_labels?.[String(value)] ?? String(value))}"><code>${esc(String(value))}</code></label>`).join('')}</div>${b('선택지 변경 · 기능 작성','draft_code','class="ew-author-link"')}`:''}<details class="ew-draft-binding"><summary>기본값 · ${Object.hasOwn(ui,'default')?esc(Array.isArray(ui.default)?ui.default.join(', ') || '선택하지 않음':String(ui.default)):'지정하지 않음'}</summary>${type.type==='array'&&options.length?`<input type="hidden" name="${prefix}defaults_present" value="1">${options.map((value,j)=>check(prefix+'default_'+j,ui.option_labels?.[String(value)] || String(value),Array.isArray(ui.default)&&ui.default.includes(value))).join('')}`:type.type==='array'?'<p>목록의 기본값은 기능의 정의를 유지합니다.</p>':type.type==='boolean'?select(prefix+'default','기본값',ui.default ?? '',{'':'지정하지 않음',true:'예',false:'아니오'}):options.length?select(prefix+'default','기본값',ui.default ?? '',{'':'지정하지 않음',...Object.fromEntries(options.map(value=>[String(value),ui.option_labels?.[String(value)] || String(value)]))}):textInput(prefix+'default','기본값',ui.default ?? '',['number','integer'].includes(type.type)?'type="number"':'')}</details><details class="ew-draft-binding"><summary>실행 입력 연결 <span data-draft-binding="${i}">${esc(ui.label || id)} · ${esc(authoredTypeLabel(schema))}</span></summary><p>함수 인자 <code>${esc(id)}</code>에 연결합니다. 실제 값과 자료형은 기능의 코드에서 바꿉니다.</p></details></section>`;}).join('') || `<div class="ew-draft-card"><p>${authoredCheck?'확인된 업무 입력이 없습니다.':'먼저 기능을 작성하고 코드 확인을 눌러 주세요.'}</p>${b('기능 작성','draft_code','class="ew-author-link"')}</div>`}${authoredStaleHTML()}<p class="ew-draft-note">보이는 이름은 여기서 바꿉니다. 선택값을 추가·삭제하려면 기능을 수정하고 다시 확인합니다.</p>`;}
  function authoredOutputHTML(){
    const output=authoredTool.draft.output_ui,roles={title:'목록의 제목',category:'종류 등 분류',url:'문서 열기',id:'항목 식별',text:'일반 값'};
    return `<label class="ew-draft-result-kind">결과 종류<span><select name="draft_output_kind" aria-label="결과 종류"><option value="list" selected>문서 목록</option></select>${icon('88f2f')}</span></label><div class="ew-author-heading"><h3>사용자가 볼 항목</h3>${b('항목 추가','draft_output_add','class="ew-author-link" data-mutation')}</div><div class="ew-draft-output-list">${output.fields.map((field,i)=>`<details class="ew-draft-output-field" ${!field.path&&!field.label?'open':''}><summary><strong>${esc(field.label || '새 결과 항목')}</strong><span>${esc(roles[field.role] || '일반 값')}${field.hidden?' · 기본 숨김':''}</span></summary><div>${textInput('draft_output_'+i+'_label','보이는 이름',field.label)}${textInput('draft_output_'+i+'_path','결과 값의 경로',field.path,'placeholder="예: title"')}${select('draft_output_'+i+'_role','쓰임',field.role,roles)}<input type="hidden" name="draft_output_${i}_present" value="1">${check('draft_output_'+i+'_hidden','목록에서는 숨기기',field.hidden)}${b('항목 삭제','draft_output_remove',`data-id="${i}" class="ew-author-link" data-mutation`)}</div></details>`).join('') || '<p>아직 정한 결과 항목이 없습니다.</p>'}</div><div class="ew-author-heading ew-draft-preview-heading"><h3>결과 미리보기</h3><small>예시 데이터 · 실행 전</small></div>${authoredResultExampleHTML()}<p class="ew-draft-note">표시 정의 미리보기 · 실제 실행 결과가 아닙니다. 반환값의 필드에 표시 항목을 연결합니다. 실제로 반환되는 값과 형식은 다음 단계의 시험에서 확인합니다.</p><details class="ew-draft-binding"><summary>결과 항목 연결 보기</summary>${textInput('draft_output_path','목록이 있는 경로',output.path,'placeholder="예: documents"')}<p>반환값에서 목록을 찾을 경로입니다. 예: documents</p></details>`;
  }
  function authoredResultExampleHTML(){
    const fields=authoredTool.draft.output_ui.fields.filter(field=>!field.hidden),title=fields.find(field=>field.role==='title'),category=fields.find(field=>field.role==='category'),url=fields.find(field=>field.role==='url'),others=fields.filter(field=>!['title','category','url'].includes(field.role));
    return `<section class="ew-draft-card ew-draft-result-preview" aria-label="표시 정의 미리보기 · 예시 데이터">${fields.length?[1,2].map(index=>`<div class="ew-draft-result-example"><div>${title?`<strong>예시 문서 ${index}</strong>`:'<small>제목 항목이 없습니다</small>'}${category?`<small>예시 분류 ${index}</small>`:''}${others.map(field=>`<small>${esc(field.label || field.path)} · 예시 값 ${index}</small>`).join('')}</div>${url?'<button type="button" class="ew-draft-example-open" disabled aria-label="예시 링크 · 실제 문서를 열지 않습니다">열기</button>':''}</div>`).join(''):'<p>결과 항목을 추가하면 여기에 표시됩니다.</p>'}</section>`;
  }
  function authoredPreviewHTML(){const draft=authoredTool.draft;return `<section class="ew-draft-card ew-draft-preview"><h3>표시 미리보기</h3><p class="ew-author-muted">입력 질문과 결과 항목의 표시 예시입니다. 실행 결과가 아닙니다.</p>${authoredPart==='inputs'?authoredFields().map(([id,schema])=>{const ui=draft.input_ui[id] && typeof draft.input_ui[id]==='object'?draft.input_ui[id]:{};return `<strong>${esc(ui.question || id)}</strong><p>${authoredOptions(schema).map(value=>`<span class="ew-author-tag">${esc(ui.option_labels?.[String(value)] || String(value))}</span>`).join(' ') || '사용자가 값을 입력합니다.'}</p>`;}).join(''):draft.output_ui.fields.filter(field=>!field.hidden).map(field=>`<p><strong>${esc(field.label || field.path)}</strong> · ${esc(field.path)}</p>`).join('') || '<p>보여 줄 결과 항목이 없습니다.</p>'}</section>`;}
  function authoredCodeHTML(){const draft=authoredTool.draft;return `<div class="ew-draft-code-backdrop"><section class="ew-draft-code" role="dialog" aria-modal="true" aria-labelledby="ew-draft-code-title"><div class="ew-author-heading"><h2 id="ew-draft-code-title">기능 작성</h2><span>${esc(draft.name || '새 도구')}</span>${b('기본 정보로','draft_code_close','class="ew-author-link"')}</div><p>도구가 실행할 동작을 코드로 작성합니다. 입력을 받아 조회·처리한 뒤 결과를 돌려줍니다.</p><ol class="ew-draft-steps"><li aria-current="step">1 기능 작성</li><li>2 입력·결과 설정</li><li>3 시험</li></ol><div class="ew-draft-code-columns"><div class="ew-draft-code-main"><div class="ew-draft-code-toolbar"><strong>tools.py</strong><span>Python</span>${b('코드 확인','draft_check','data-mutation')}</div><div class="ew-draft-code-editor"><pre aria-hidden="true">${String(draft.code || '').split('\n').map((_,i)=>i+1).join('\n')}</pre><textarea name="draft_code" aria-label="Python 기능 코드" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${esc(draft.code)}</textarea></div>${select('draft_function','사용할 기능',draft.function,{'':'기능 선택',...Object.fromEntries([...(authoredCheck?.functions || []).map(item=>[item.name,item.name]),...(draft.function?[[draft.function,draft.function]]:[])])})}${authoredDiagnostics()}</div><aside${authoredPhase2()?' class="ew-draft-code-connection"':''}><h3>이곳에서 만드는 것</h3><p>어떤 조건으로 조회할지<br>어느 API를 호출할지<br>응답을 어떻게 가공할지</p><div class="ew-draft-note"><h3>연결 설정</h3>${authoredPhase2()?`<p>주소와 로그인한 계정의 토큰을 설정합니다.</p>${b('연결 설정 열기','draft_connection','data-mutation')}`:'<p>연결 설정과 개인 토큰 설정은 다음 단계에서 지원합니다.</p><button type="button" disabled>연결 설정 열기</button>'}</div><h3>다음: 입력·결과 설정</h3><p>기능의 입력값과 질문을 연결하고, 반환값에 맞춰 결과 항목을 설정합니다.</p><p>값의 종류를 바꾸면 기능도 수정합니다. 저장한 기능·입력·결과를 함께 확인합니다.</p></aside></div><div class="ew-draft-code-footer"><small>저장만으로 실행되지는 않습니다.</small>${b('취소','draft_code_close')}${b('저장하고 입력·결과 설정','draft_save_next','class="ew-primary" data-mutation')}</div></section></div>`;}
  function authoredHTML(){
    if(!capability().is_admin)return '<p class="ew-author-warning">관리자만 도구 초안을 읽고 작성할 수 있습니다.</p>';
    if(authoredImport)return authoredImportHTML();
    if(!authoredTool)return authoredListHTML();
    if(authoredModal)return authoredModalHTML();
    const draft=authoredTool.draft;
    const phase2=authoredPhase2(),status=phase2?(authoredTool.use?.state==='disabled'?'사용 중지':authoredTool.active_version?'쓸 수 있음':'사용 전'):'작성 중';
    const title=draft.name || '새 도구';
    const tabs=[['basic','기본 정보'],['io','입력·결과'],['trial','시험'],['use','사용·기록']];
    const activeTab=authoredView==='code'?'basic':authoredView;
    const tabList=tabs.map(([id,label])=>{
      const selected=id===activeTab;
      const enabled=id==='basic'||id==='io'||phase2;
      return b(label,'draft_tab',`data-id="${id}" role="tab" aria-selected="${selected}" tabindex="${selected?'0':'-1'}" ${enabled?'':'disabled title="다음 단계에서 지원합니다"'}`);
    }).join('');
    return `<div class="ew-author-heading ew-draft-title">${b(icon('e01ea'),'draft_list','class="ew-author-back ew-draft-back" aria-label="도구 목록으로" title="도구 목록으로"')}<h2 data-draft-title>${esc(title)}</h2><span class="ew-author-tag" ${phase2?'data-state="'+(authoredTool.use?.state==='disabled'?'disabled':authoredTool.active_version?'available':'draft')+'"':''}>${status}</span></div><nav class="ew-author-tabs ew-draft-tabs" role="tablist" aria-label="도구 작성">${tabList}</nav>${authoredLatest?`<section class="ew-draft-card"><h3>최신 저장본 r${authoredLatest.revision}</h3><p>내 변경은 아래 편집기에 유지됩니다. 최신본을 열면 내 미저장 변경을 버립니다.</p><details><summary>최신 저장본 보기</summary><pre class="ew-draft-latest">${esc(JSON.stringify(authoredLatest.draft,null,2))}</pre></details>${b('내 변경을 버리고 최신본 열기','draft_use_latest','data-mutation')}</section>`:''}${error&&authoredTool.id?b('최신 저장본과 비교','draft_compare','class="ew-author-link"'):''}${phase2&&['trial','use'].includes(authoredView)?(authoredView==='trial'?authoredTrialHTML():authoredUseHTML()):`<form id="ew-tool-draft-form" class="ew-draft-form${authoredView==='io'&&authoredPart==='outputs'?' ew-draft-output-form':''}">${authoredView==='code'?authoredCodeHTML():authoredView==='basic'?authoredBasicHTML():`<div class="ew-draft-subtabs">${b('입력 '+authoredFields().length+'개','draft_part','data-id="inputs" aria-pressed="'+(authoredPart==='inputs')+'"')}${b('결과 '+draft.output_ui.fields.length+'개','draft_part','data-id="outputs" aria-pressed="'+(authoredPart==='outputs')+'"')}${b('미리보기','draft_preview','class="ew-author-link" aria-expanded="'+authoredPreview+'"')}</div>${authoredPreview?authoredPreviewHTML():''}${authoredPart==='inputs'?authoredInputHTML():authoredOutputHTML()}${authoredDiagnostics()}`}</form>`}`;
  }
  async function authoredRequest(action,payload={},options={}){
    if(busy||!capability().is_admin)return null;captureAuthored();const generation=epoch,session=authoredSession,owner=actor,submitted=authoredSnapshot();
    const body={action,...payload},requestKey=JSON.stringify(body);if(['tool_draft_save','tool_draft_import'].includes(action)){if(!requests.has(requestKey))requests.set(requestKey,workUI.newId());body.request_id=requests.get(requestKey);}busy=true;error='';setBusy(true);
    try{const result=await callbacks.operationsCommand?.(body);if(generation!==epoch||session!==authoredSession||actor!==owner||!capability().is_admin)return null;if(!result||result.ok===false)throw Object.assign(new Error(result?.error?.message || '도구 서비스를 불러오지 못했습니다.'),{code:result?.error?.code});captureAuthored();
      if(result.check){authoredCheck=clone(result.check);authoredChecked=submitted;if(submitted===authoredSnapshot())syncAuthoredInputs();notice='정적 검사를 마쳤습니다. 코드를 실행하지 않았습니다.';}
      if(result.tool_draft){const saved=result.tool_draft;if(options.compare){authoredLatest=clone(saved);return result;}if(action==='tool_draft_save'){const changed=submitted!==authoredSnapshot();authoredTool={...clone(saved),draft:changed?clone(authoredTool.draft):clone(saved.draft)};authoredDirty=changed;authoredCache.delete(newAuthoredKey());authoredCheck=clone(saved.check || null);authoredChecked=JSON.stringify(saved.draft);authoredSaved={draft:clone(saved.draft),check:clone(saved.check || {})};notice=changed?'보낸 내용을 저장했습니다. 이후 변경은 아직 저장하지 않았습니다.':'저장했습니다.';}else{setAuthored(saved);notice=action==='tool_draft_import'?'기존 도구를 새 초안으로 복사했습니다. 원본은 바뀌지 않았습니다.':'';}rememberAuthored();if(action!=='tool_draft_get')await callbacks.changed?.();}
      return result;
    }catch(reason){if(generation===epoch&&session===authoredSession&&actor===owner){error=reason.message || '도구를 저장하지 못했습니다.';if(reason.code==='tool_draft_conflict'||reason.status===409)error+=' 작성 중인 내용은 유지했습니다. 목록에서 최신 저장본과 비교해 주세요.';}return null;}
    finally{if(generation===epoch){busy=false;paint();}}
  }
  async function authoredAction(action,target){
    if(!capability().is_admin&&action!=='draft_filter')return;if(busy)return;
    if(action==='draft_filter'){authoredFilter=target.dataset.id;paint();return;}
    if(action==='draft_new'){rememberAuthored();const cached=authoredCache.get(newAuthoredKey());setAuthored(cached?.record || {id:'',revision:0,active_version:null,draft:{name:'',description:'',target:'',scope:{system_id:selection.system_id || '',factory_id:selection.factory_id || ''},kind:'read',code:'',function:'',input_ui:{},output_ui:{kind:'list',path:'',fields:[]}}});authoredDirty=cached?.dirty ?? true;focusRequest={field:'[name=draft_name]'};paint();return;}
    if(action==='draft_list'){rememberAuthored();authoredTool=null;authoredImport=false;authoredModal=null;authoredSaved=null;authoredTrialValues={};authoredTrialErrors={};authoredEvidence='';authoredTrialPending=false;authoredTrialUncertain=false;authoredSession++;paint();return;}
    if(action==='draft_open'){rememberAuthored();const cached=authoredCache.get(target.dataset.id);if(cached?.dirty){setAuthored(cached.record);authoredDirty=true;authoredCheck=cached.check;authoredChecked=cached.checked;authoredView=cached.view==='code'||cached.view==='connection'?'basic':cached.view;authoredPart=cached.part;authoredSaved=clone(cached.saved || authoredSaved);authoredTrialValues=clone(cached.trialValues || {});authoredEvidence=cached.evidence || '';notice='저장하지 않은 변경을 이어서 편집합니다.';paint();}else{authoredSession++;await authoredRequest('tool_draft_get',{tool_id:target.dataset.id});}return;}
    if(action==='draft_import_picker'){rememberAuthored();authoredImport=true;paint();return;}
    if(action==='draft_import_back'){authoredImport=false;paint();return;}
    if(action==='draft_import'){rememberAuthored();authoredSession++;await authoredRequest('tool_draft_import',{source_tool_id:target.dataset.id,function:target.dataset.function,scope:clone(authoredTool?.draft?.scope || {system_id:selection.system_id || '',factory_id:selection.factory_id || ''}),expected_revision:0});return;}
    if(!authoredTool)return;
    if(action==='draft_workflow_connect'){await openAuthoredWorkflowTarget();return;}
    if(action==='draft_workflow_refresh'){await loadAuthoredWorkflows();return;}
    if(action==='draft_workflow_open'){rememberAuthored();const owner=actor,id=target.dataset.id,jobId=target.dataset.jobId;await callbacks.openWorkflow?.(id,target.dataset.systemId);if(actor===owner&&workflowId()===id&&canAuthor()&&jobs(editor).some(job=>job.id===jobId)){selectedNode=jobId;expandedStage=nodes(editor).find(node=>node.id===jobId)?.parent_id||nodes(editor).find(node=>node.id===jobId)?.parent||'';tab='content';paint();}return;}
    if(await authoredLifecycleAction(action,target))return;
    if(action==='draft_cleanup'){const stale=authoredStaleMappings(),session=authoredSession,snapshot=authoredSnapshot();if(stale.length&&await confirmDialog({title:'이전 입력 설정을 삭제할까요?',html:'<p>현재 기능에 없는 질문과 선택지 표시 이름 '+stale.length+'개를 편집 초안에서 삭제합니다. 저장 전까지 서버의 초안은 바뀌지 않습니다.</p>',confirmLabel:'이전 설정 삭제'})&&session===authoredSession&&snapshot===authoredSnapshot()){for(const item of stale)if(Object.hasOwn(item,'value'))delete authoredTool.draft.input_ui[item.id].option_labels[item.value];else delete authoredTool.draft.input_ui[item.id];authoredDirty=true;rememberAuthored();paint();}return;}if(action==='draft_compare'){await authoredRequest('tool_draft_get',{tool_id:authoredTool.id},{compare:true});return;}if(action==='draft_use_latest'&&authoredLatest){const session=authoredSession,snapshot=authoredSnapshot();if(await confirmDialog({title:'내 변경을 버리고 최신본을 열까요?',html:'<p>저장하지 않은 코드와 입력·결과 변경을 버립니다.</p>',confirmLabel:'최신본 열기'})&&session===authoredSession&&snapshot===authoredSnapshot()){setAuthored(authoredLatest);rememberAuthored();paint();}return;}
    if(action==='draft_tab'){
      const view=target.dataset.id;
      if(!['basic','io'].includes(view)&&!(authoredPhase2()&&['trial','use'].includes(view)))return;
      captureAuthoredLifecycle();
      authoredView=view;
      authoredPreview=false;
      if(view==='basic'||view==='io')syncAuthoredInputs();
      paint();
      return;
    }
    if(action==='draft_part'){authoredPart=target.dataset.id;paint();return;}
    if(action==='draft_preview'){authoredPreview=!authoredPreview;paint();return;}
    if(action==='draft_code'){authoredView='code';focusRequest={field:'[name=draft_code]'};paint();return;}
    if(action==='draft_code_close'){authoredView='basic';focusRequest={field:'[data-author-action=draft_code]'};notice='입력한 코드는 편집 초안에 유지됩니다.';paint();return;}
    if(action==='draft_output_add'){authoredTool.draft.output_ui.fields.push({path:'',label:'',role:'text',hidden:false});authoredDirty=true;paint();return;}
    if(action==='draft_output_remove'){authoredTool.draft.output_ui.fields.splice(Number(target.dataset.id),1);authoredDirty=true;paint();return;}
    if(action==='draft_check'){await authoredRequest('tool_draft_check',{draft:clone(authoredTool.draft)});return;}
    if(action==='draft_save'||action==='draft_save_next'){
      if(action==='draft_save_next'){const checked=await authoredRequest('tool_draft_check',{draft:clone(authoredTool.draft)});if(!checked)return;captureAuthored();}
      const saved=await authoredRequest('tool_draft_save',{...(authoredTool.id?{tool_id:authoredTool.id}:{}),draft:clone(authoredTool.draft),expected_revision:authoredTool.revision || 0});if(saved&&action==='draft_save_next'){authoredView='io';authoredPart='inputs';paint();}return;
    }
  }
  function authoredEvent(event){
    if(tab!=='tools')return null;const target=event.target;if((event.type==='input'||event.type==='change')&&target.id==='ew-draft-search'){authoredSearch=target.value;paint();return {handled:true,preventDefault:false};}
    if((event.type==='input'||event.type==='change')&&['#ew-tool-connection-form','#ew-tool-trial-form','#ew-tool-use-form'].some(selector=>target.closest?.(selector))){captureAuthoredLifecycle();resizeAuthoredEvidence();rememberAuthored();return {handled:true,preventDefault:false};}
    if(event.type==='keydown'&&target.closest?.('[role="tab"][data-author-action=draft_tab]')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      const tabs=Array.from(host.querySelectorAll('[role="tab"][data-author-action=draft_tab]:not(:disabled)'));
      const index=tabs.indexOf(target),step=event.key==='ArrowRight'?1:-1;
      const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs[(index+step+tabs.length)%tabs.length];
      if(next){focusRequest={field:'[role="tab"][data-author-action=draft_tab][data-id="'+next.dataset.id+'"]'};handleAction('draft_tab',next);}
      return {handled:true,preventDefault:true};
    }
    if(event.type==='keydown'&&authoredModal){if(event.key==='Escape'){if(!busy)closeAuthoredModal();return {handled:true,preventDefault:true};}if(event.key==='Tab'){const controls=Array.from(host?.querySelector?.('.ew-draft-modal')?.querySelectorAll?.('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)') || []);if(controls.length&&((event.shiftKey&&target===controls[0])||(!event.shiftKey&&target===controls.at(-1)))){(event.shiftKey?controls.at(-1):controls[0]).focus();return {handled:true,preventDefault:true};}}}
    if((event.type==='input'||event.type==='change')&&target.closest?.('#ew-tool-draft-form')){captureAuthored();if(target.name==='draft_function'){authoredCheck=null;authoredChecked='';}if(target.name==='draft_system')paint();return {handled:true,preventDefault:false};}
    if(event.type==='keydown'&&authoredView==='code'&&authoredTool){if(event.key==='Escape'){authoredAction('draft_code_close',{dataset:{}});return {handled:true,preventDefault:true};}if(event.key==='Tab'){const dialog=host?.querySelector?.('.ew-draft-code'),controls=Array.from(dialog?.querySelectorAll?.('button:not(:disabled),textarea,select') || []);if(controls.length&&((event.shiftKey&&target===controls[0])||(!event.shiftKey&&target===controls.at(-1)))){(event.shiftKey?controls.at(-1):controls[0]).focus();return {handled:true,preventDefault:true};}}}
    return null;
  }

  function apiUnavailableHTML(){
    return scopeLoading?'<p role="status" class="ew-author-empty">API 목록을 불러오는 중입니다.</p>':'<p role="status" class="ew-author-empty">API 목록을 불러오지 못했습니다. <button type="button" class="ew-author-link" data-action="refresh">다시 불러오기</button></p>';
  }
  function toolsHTML(){
    if(catalogActive()){
      const archive=legacyAuthoring()&&apiCatalog.signature()[0]==='list'?
        b('이전 방식 도구','legacy_catalog','class="ew-author-link" data-api-action="legacy"'):'';
      return apiCatalog.html()+archive;
    }
    if(!legacyAuthoring())return apiUnavailableHTML();
    if(authoredTool||authoredImport)return authoredHTML();
    if(sharedToolId){if(sharedTools().some(item=>item.id===sharedToolId))return sharedToolsHTML();sharedToolId='';}
    if(toolStart)return toolStartHTML();
    if(!toolDraft&&authoredEnabled())return authoredListHTML();
    if(!toolDraft)return `${sharedToolsHTML()}<div class="ew-author-heading"><h2>이전 방식 도구(관리 시스템별)</h2>${b('새 도구','tool_create',!canAuthor()?'disabled':'')}</div><p class="ew-author-muted">선택한 시스템의 기존 도구입니다. 확인된 도구만 업무 절차에서 쓸 수 있습니다.</p><div class="ew-author-list">${allTools().filter(tool=>workToolMatchesScope(tool,selection)).map(tool=>b(`<span class="ew-author-row-main"><strong>${esc(tool.name || tool.id)}<span class="ew-author-tag" data-state="${esc(tool.state || tool.status)}">${esc(({draft:'초안 · 확인 전',review_requested:'담당자 확인 대기',approved:'확인 완료',rejected:'반려'})[tool.state || tool.status] || '초안')}</span></strong><small>${esc(toolKinds[tool.kind] || '하는 일 확인 필요')} · ${esc(tool.system_id || '')}</small></span>${icon('69549')}`,'tool_open',`data-id="${esc(tool.id)}"`)).join('') || '<p class="ew-author-empty">등록된 도구가 없습니다.</p>'}</div>`;
    const tool=toolDraft,read=tool.kind==='read',connected=nativeFunctions().find(item=>referenceKey(item.reference)===referenceKey(tool.reference)),candidates=statusFunctions(),statusOptions={'':'상태 확인 기능 선택',...Object.fromEntries(candidates.map(item=>[item.reference.function,functionName(item)]))},person=reviewers().find(item=>item.id===tool.responsible_user_id),personOptions={'':'확인할 사람 선택',...optionList(reviewers())};
    if(tool.status_function&&!statusOptions[tool.status_function])statusOptions[tool.status_function]='기존 기능 · 현재 연결 확인 필요';
    if(tool.responsible_user_id&&!personOptions[tool.responsible_user_id])personOptions[tool.responsible_user_id]='기존 담당자 · 현재 권한 확인 필요';
    return `${b(icon('eb94a')+'도구 목록','tool_list','class="ew-author-back"')}<h2>${esc(tool.name || '새 도구')}<span class="ew-author-tag" data-state="${esc(tool.state || 'draft')}">${esc(({draft:'초안 · 확인 전',review_requested:'담당자 확인 대기',approved:'확인 완료',rejected:'반려'})[tool.state] || '초안')}</span></h2><form id="ew-author-tool">${textInput('name','도구 이름',tool.name || '','required maxlength="160"')}<section class="ew-tool-section"><div class="ew-author-heading"><h3>하는 일: ${esc(toolKinds[tool.kind])}</h3>${helpButton(read?'read_tool':tool.kind==='direct'?'direct_tool':'request_tool')}</div><p class="ew-author-muted">${read?'운영 시스템을 바꾸지 않고 읽기만 합니다':tool.kind==='direct'?'EES 담당자가 검토하는 직접 실행 예외입니다':'운영 시스템을 바꿉니다 · 실제 실행은 EES'}</p>${canDirect()&&tool.kind==='request'?b('직접 실행 · 예외로 작성','tool_direct','class="ew-author-link"'):''}${canDirect()&&tool.kind==='direct'?b('EES에 작업 부탁으로 변경','tool_request','class="ew-author-link"'):''}</section><section class="ew-tool-section"><div class="ew-author-heading"><h3>연결된 기능</h3>${helpButton('connected_function')}</div><div class="ew-tool-selected"><span><strong>${esc(connected?functionName(connected):'필요한 기능이 아직 연결되지 않았습니다')}</strong>${tool.reference?`<small>${esc(referenceKey(tool.reference))}</small>`:''}<small>하위 시스템: ${esc(tool.system_id || selection.system_id)}</small></span>${b('바꾸기','tool_change','class="ew-author-link"')}</div>${!read?select('status_function','상태 확인 기능',tool.status_function || '',statusOptions):''}${!read&&!candidates.length?'<p class="ew-author-muted">상태를 확인할 다른 기능이 없으면 담당자에게 연결을 요청해 주세요.</p>':''}</section><section class="ew-tool-section"><div class="ew-author-heading"><h3>${read?'무엇을 왜 조회하나요':'무엇을 왜 부탁하나요'}</h3>${helpButton('tool_purpose')}</div>${area('description',read?'조회할 내용과 목적':'부탁할 내용과 목적',tool.description || '',`placeholder="${read?'예: 배포 전에 CR 승인 상태를 확인':'예: 서비스 응답이 없을 때 재시작을 요청'}" maxlength="2000"`)}<p class="ew-author-muted">AI가 이 설명을 보고 언제 쓸지 판단합니다</p></section>${!read?`<section class="ew-tool-section"><h3>필요한 입력값</h3><table><thead><tr><th>값 이름</th><th>형식</th></tr></thead><tbody>${Object.entries(tool.input_schema?.properties || {}).map(([id,value])=>`<tr><td>${esc(value.title || id)}</td><td>${esc(value.type || '형식 확인 필요')}</td></tr>`).join('') || '<tr><td colspan="2">확인된 입력값 없음</td></tr>'}</tbody></table><p class="ew-author-muted">연결된 기능에 정의된 입력값입니다. 변경이 필요하면 담당자에게 요청해 주세요.</p></section>`:''}${tool.kind==='direct'&&canDirect()?directToolHTML(tool):''}<section class="ew-tool-section"><h3>${read?'확인과 참고':'EES 확인 정보'}</h3><div class="ew-author-heading"><span>${read?'확인하는 사람':'확인할 사람'}</span>${helpButton('reviewer')}</div>${read?`<p class="ew-author-muted">${esc(tool.system_id || selection.system_id)} 담당자 중 한 명이 확인합니다.</p>`:person&&!reviewerChanging?`<div class="ew-tool-selected"><strong>${esc(person.name || person.id)}</strong>${b('바꾸기','tool_reviewer_change','class="ew-author-link"')}</div>`:select('responsible_user_id','확인할 사람',tool.responsible_user_id || '',personOptions)}<div class="ew-author-heading"><span>가이드 문서 · ${read?'선택':'필수'}</span>${helpButton('guide_url')}</div>${textInput('guide_url','참고 문서 링크',tool.guide_url || '',`type="url" placeholder="${read?'참고할 문서가 있으면 링크를 입력하세요':'가이드 문서 링크를 입력하세요'}"`)}<p class="ew-author-muted">${read?'조회 결과를 이해하는 데 필요한 문서가 있으면 추가해 주세요.':'실패했을 때 따를 EES 가이드입니다. 링크를 모르면 담당자에게 물어보세요.'}</p></section><details class="ew-tool-advanced" ${toolAdvancedOpen?'open':''}><summary>고급 · 개발자용</summary><div class="ew-author-heading"><h3>결과 형식</h3>${helpButton('output_schema')}</div>${area('output_schema_json','출력 JSON Schema · '+(read?'선택':'확인 요청 시 필수'),toolSchemaText,'spellcheck="false" maxlength="32000"')}<p class="ew-author-muted">${read?'정보 읽기 도구에서는 선택입니다.':'담당자나 개발자가 기능 가이드의 응답 구조를 확인해 채워 주세요. 자동으로 채워지지 않습니다.'}</p><p class="ew-author-muted">실행 시간 한도는 작업의 실행 규칙을 따릅니다. 작업 기본값은 60초입니다.</p>${toolSchemaError?`<p class="ew-author-error" role="alert">${esc(toolSchemaError)}</p>`:''}</details></form><p class="ew-author-note">${tool.state==='approved'?'도구 정의가 바뀌면 사용 절차의 재검사가 필요합니다.':'담당자 확인 전에는 도구를 업무 절차에서 고를 수 없습니다.'}</p>${tool.review_note?`<p class="ew-author-warning">${esc(tool.review_note)}</p>`:''}`;
  }
  function directToolHTML(tool){const exception=tool.exception_contract || {};return `<p class="ew-author-warning">API가 없으면 EES 쪽에 API를 먼저 요청합니다. 만들 수 없을 때만 담당자가 소유한 허용 명령을 예외로 등록합니다. 실행 주체는 EES Workflow로 기록됩니다.</p><fieldset><legend>직접 실행 · 예외 조건</legend><div class="ew-author-fields">${area('exception:api_unavailable_reason','API를 만들 수 없는 사유',exception.api_unavailable_reason || '')}${select('exception:owner_user_id','작성·검토·소유한 EES 담당자',exception.owner_user_id || '',{'':'담당자 선택',...optionList(state.operations?.reviewers || state.reviewers || state.native_users || [])})}${area('exception:allowed_commands','허용 명령 ID · 한 줄에 하나', (exception.allowed_commands || []).join('\n'))}${textInput('exception:account_reference','전용 실행 계정 참조',exception.account_reference || '')}${check('exception:least_privilege','전용 계정의 최소 권한을 확인함',exception.least_privilege===true)}</div><p class="ew-author-muted">Native 등록 기능은 계약 확인용입니다. 기능을 선택해도 직접 실행 연결은 구성되지 않습니다.</p><table><thead><tr><th>등록된 입력값 · 여기서 변경할 수 없음</th><th>형식</th></tr></thead><tbody>${Object.entries(tool.input_schema?.properties || {}).map(([id,value])=>`<tr><td>${esc(value.title || id)}</td><td>${esc(value.type)}</td></tr>`).join('') || '<tr><td colspan="2">확인된 기능 정의 없음</td></tr>'}</tbody></table><p class="ew-author-muted">임의 명령과 공용 비밀키는 입력할 수 없습니다. 담당자 확인·실행 전 확인 창·실행 후 효과 확인이 필요합니다. 허용된 실행 연결이 없으면 실제 동작은 차단합니다.</p></fieldset>`;}
  function footerHTML(diff){if(catalogActive()||tab==='tools'&&!legacyAuthoring())return '';if(tab==='tools' &&authoredTool&&!authoredImport&&capability().is_admin)return authoredModal||authoredView==='code'?'':authoredPhase2()&&authoredView==='trial'?`<small>${authoredDirty?'변경 내용 저장 필요':authoredCanActivate()?'저장한 도구 · 시험 확인됨':authoredTool.trial?.status==='failed'?'시험 실패 · 사용 전':'저장본 r'+authoredTool.revision+' · 시험 필요'}</small>${b('사용 설정','draft_use_open',`class="ew-primary" data-mutation data-fixed-disabled="${!authoredCanActivate()}" ${authoredCanActivate()?'':'disabled'}`)}`:authoredPhase2()&&authoredView==='use'?`<small>${authoredTool.use?.active_version?'저장됨 · v'+authoredTool.use.active_version+' '+(authoredTool.use.state==='disabled'?'사용 중지':'사용 중'):'사용 전'}</small>${authoredPhase3()?b('업무절차에서 사용','draft_workflow_connect',`class="ew-primary" data-mutation data-fixed-disabled="${!authoredConnectable()}" ${authoredConnectable()?'':'disabled title="지금 사용할 수 있는 도구만 연결할 수 있습니다"'}`):'<button type="button" class="ew-primary" disabled title="업무절차 연결은 다음 단계에서 지원합니다">업무절차에서 사용</button>'}`:`<small data-draft-status>${authoredDirty?'저장하지 않은 변경 있음':'저장됨'}${authoredTool.revision?' · r'+authoredTool.revision:''}</small>${b('저장','draft_save','class="ew-primary" data-mutation')}`;if(tab==='tools'&&authoredImport)return '';if(readStartContext())return '';if(tab==='tools'){if(sharedToolId||!toolDraft||toolStart)return '';const reason=toolSubmitReason();return `<small data-tool-summary>${esc(toolFooterSummary())}</small>${b('초안 저장','tool_save','data-mutation')}${toolDraft.state==='review_requested'?`${b('반려','tool_reject','data-mutation')}${b('담당 확인','tool_approve','data-mutation class="ew-primary"')}`:b('확인 요청 보내기','tool_review',`data-mutation class="ew-primary" aria-describedby="ew-tool-submit-reason" ${reason?'disabled':''}`)}<p id="ew-tool-submit-reason" class="ew-tool-submit-reason">${esc(toolFooterReason())}</p>`;}if(!editor)return '';if(!canAuthor())return `<small data-author-status data-author-revision="${revision}" data-dirty="${unsaved()}">${saveStatus()}</small>`;if(pendingProposal)return `<div class="ew-proposal-bar"><span>업무 도우미 수정 제안 · ${diff.count}곳 · 반영하거나 버린 뒤 저장합니다</span>${b('버리기','ai_discard')}${b('반영','ai_apply','class="ew-primary" data-mutation')}</div>`;
    // One main button at a time (rule 12): 저장 while there is something to save, 게시 once this window's try of the
    // saved content is all 적합. 게시 itself is never held back by the try.
    const saveMain=unsaved()&&savable(),publishMain=!saveMain&&canPublish()&&tryPassed();
    return `<small data-author-status data-author-revision="${revision}" data-dirty="${unsaved()}" data-status="${statusState()}" tabindex="-1">${statusHTML()}</small>${b('저장','save',`data-mutation${saveMain?' class="ew-primary"':''} ${savable()?'':isNewProcedure()?'disabled title="첫 작업을 입력하세요."':'disabled title="저장됨"'}`)}${isNewProcedure()?'':b('게시','publish',`data-mutation${publishMain?' class="ew-primary"':''}${canPublish()?'':' disabled'}`)}`;}

  const measureWide=()=>{const width=host?.getBoundingClientRect?.().width;return Number.isFinite(width)&&width>=splitWidth;};
  // An opened procedure keeps its list in view when the work area is wide enough for both.
  const listBeside=()=>wide&&tab!=='tools'&&!procedureStart&&Boolean(workflowId());
  function watchWidth(){
    if(observedHost===host||typeof ResizeObserver!=='function')return;
    widthObserver?.disconnect();observedHost=host;
    widthObserver=new ResizeObserver(()=>{if(host===observedHost&&host.isConnected!==false&&measureWide()!==wide){capture();paint();}});
    widthObserver.observe(host);
  }
  const itemScroller=()=>host?.querySelector?.('.ew-api-main')||host?.querySelector?.('.ew-author-scroll');
  function capturePosition(){if(!paintedTarget||!host||host.isConnected===false)return;const box=host.querySelector?.('.ew-author-scroll');if(box)panelPositions.set(paintedTarget,{scroll:itemScroller().scrollTop,details:[...(box.querySelectorAll?.('details:not([data-group]):not(.ew-stage-advanced):not(.ew-tool-advanced):not(.ew-proposal-other):not(.ew-tool-card>details)') || [])].map(item=>item.open)});}
  function paint(){if(!host)return;capturePosition();captureProposalDetails();captureToolAdvanced();const focus=host.contains?.(document.activeElement)?document.activeElement:null,tryFocus=focus?.closest?.('#ew-try')?tryFocusKey(focus):null,focusData=focus?{button:focus.tagName==='BUTTON',name:focus.name,id:focus.id,start:focus.selectionStart,end:focus.selectionEnd,create:focus.dataset?.authorAction==='create',action:focus.dataset?.authorAction,nodeId:focus.dataset?.id,parent:focus.dataset?.parent,tab:focus.dataset?.tab,value:focus.value}:null,scroll=itemScroller()?.scrollTop || 0,paneBefore=host.querySelector?.('.ew-author-pane,.ew-api-pane'),paneScroll=paneBefore?.scrollTop || 0;
    if(!showFactoryView())factory='';
    syncAutoInline();
    wide=measureWide();watchWidth();
    const target=JSON.stringify([key(),selection.factory_id || '',tab,selectedNode,toolId,procedureStart,procedureChoice,toolStart,toolChanging,authoredTool?.id,authoredView,authoredPart,authoredImport,authoredModal?.type,catalogActive()?apiCatalog.signature():null]),sameTarget=paintedTarget===target&&paintedWide===wide;paintedTarget=target;paintedWide=wide;
    const diff=pendingProposal&&editor?workAuthoring.proposalChanges(editor,pendingProposal.definition):null;
    const commonTools=tab==='tools'&&!toolDraft&&!toolStart;
    const html=`<section class="ew-author ${readStartContext()?'ew-author-procedure-start':''}" id="ees-work-designer" data-ees-work aria-label="${tab==='tools'?'도구 작성':'업무 절차 작성'}" data-author-tab="${esc(tab)}" data-api-overview="false" data-author-detail="${isJobDetail()}" data-author-split="${listBeside()}" data-tool-draft="${tab==='tools'&&legacyAuthoring()&&(authoredEnabled()||Boolean(authoredTool))}"><span class="ew-visually-hidden" data-author-live aria-live="polite" aria-atomic="true">${esc(moveAnnouncement)}</span>${listBeside()?`<aside class="ew-author-pane" aria-label="업무 절차 목록">${listHTML()}</aside>`:''}<div class="ew-author-scroll">${error?`<p role="alert" class="ew-author-error">${esc(error)}</p>${editor&&!isNewProcedure()&&!authoredTool?b('최신 저장본과 비교','compare','class="ew-author-link"'):''}`:''}${notice?`<p role="status" class="ew-author-note">${esc(notice)}</p>`:''}${loading?'<p role="status">절차를 읽고 있습니다…</p>':''}${!canAuthor()&&!toolContextLoading&&(!commonTools||toolDraft)?'<p class="ew-author-warning">이 범위를 수정할 담당 권한이 없습니다. 작성 중인 내용은 이 로그인 세션에 보존됩니다.</p>':''}${tab==='tools'?(legacyListOpen&&legacyAuthoring()&&catalogFeature()?b('‹  API 명세 목록','api_catalog_return','class="ew-author-back"'):'')+toolsHTML():procedureStart?procedureStartHTML():!workflowId()&&!editor?listHTML():!editor?'<p class="ew-author-empty">절차를 선택하거나 다시 조회해 주세요.</p>':definitionHeader()+(tab==='validation'?validationHTML():tab==='history'?historyHTML():tab==='rules'?rulesHTML():tab==='try'?tryHTML():selectedNode?nodeHTML(diff):structureHTML(diff))}</div><footer>${footerHTML(diff)}</footer></section>`;
    if(sameTarget&&typeof workPatchContent==='function')workPatchContent(host,html);else host.innerHTML=html;
    host.querySelector?.('#ew-new-job')?.addEventListener?.('paste',pasteSequence);
    workFlowMount(host);
    if(catalogActive())apiCatalog.afterPaint(host);
    if(authoredModal?.type==='connection'){const secret=host.querySelector?.('[name=draft_connection_token]');if(secret)secret.value=authoredModal.token;}
    renderedToolSession=toolSession;renderedProposal=pendingProposal;formBaselines.clear();for(const id of ['ew-author-node','ew-author-rules','ew-author-policies','ew-author-tool']){const form=host.querySelector?.('#'+id);if(form){formBaselines.set(form,formSignature(form));if(id==='ew-author-node')jobFormBaselines.set(form,Array.from(new FormData(form).entries()));}}
    const box=host.querySelector?.('.ew-author-scroll'),position=panelPositions.get(target);if(box){if(position)[...(box.querySelectorAll?.('details:not([data-group]):not(.ew-stage-advanced):not(.ew-tool-advanced):not(.ew-proposal-other):not(.ew-tool-card>details)') || [])].forEach((item,index)=>{if(index<position.details.length)item.open=position.details[index];});itemScroller().scrollTop=position?.scroll ?? (sameTarget?scroll:0);}
    // The list beside the item keeps its place; when it first appears the opened row is brought into view.
    const pane=host.querySelector?.('.ew-author-pane,.ew-api-pane');if(pane){if(paneBefore?.className===pane.className)pane.scrollTop=paneScroll;else pane.querySelector?.('[aria-current=true]')?.scrollIntoView?.({block:'nearest'});}
    if(tryFocus)tryRestoreFocus(tryFocus);else if(focusData){let field=focusData.create?host.querySelector?.('[data-author-action=create]'):focusData.action?Array.from(host.querySelectorAll?.('[data-author-action]') || []).find(item=>item.dataset.authorAction===focusData.action&&item.dataset.id===focusData.nodeId&&item.dataset.parent===focusData.parent&&item.dataset.tab===focusData.tab):Array.from(host.querySelectorAll?.('input,select,textarea') || []).find(item=>focusData.id?item.id===focusData.id:item.name===focusData.name);if(!field&&focusData.button&&inlineConflict())field=host.querySelector?.('[data-author-action=inline_cancel]');field?.focus?.({preventScroll:true});if(typeof focusData.start==='number'&&field?.setSelectionRange&&['text','search','textarea','url',''].includes(field.type || ''))try{field.setSelectionRange(focusData.start,focusData.end);}catch(_){} }
    if(focusRequest){const request=focusRequest;focusRequest=null;const field=request.field?host.querySelector?.(request.field) || (request.fallback?host.querySelector?.(request.fallback):null):Array.from(host.querySelectorAll?.('[data-author-action]') || []).find(item=>item.dataset.authorAction===request.action&&(!request.id||item.dataset.id===request.id)&&(!request.parent||item.dataset.parent===request.parent));const target=field || (['add_stage','add_job'].includes(request.action)?host.querySelector?.('#ew-stage-editor [name=name]'):null);if(request.reveal)target?.scrollIntoView?.({block:'nearest',inline:'nearest'});target?.focus?.({preventScroll:true});}
    // The work rows of the try need the work panel's row scope (the view sets it too when it repaints).
    host.closest?.('#ees-work-panel')?.classList?.toggle?.('ew-vd',tab==='try');
    if(tab==='try')placeTryMenu();
    resizeAuthoredEvidence();setBusy(busy);workUI.reanchorHelp?.(host,helpContext());reportStartContext();if(editor&&!resourcesLoaded&&!resourcesLoading&&callbacks.resources)loadResources();
  }
  function syncHelpState(){const busy=Boolean(callbacks.helpState?.()?.busy);host?.querySelectorAll?.('[data-author-action=tool_question]').forEach(button=>{button.disabled=busy;});}
  // The footer follows edits in place, without a repaint while typing: its status, and which of 저장 and 게시 is the
  // main button.
  function updateFooter(){
    const status=host?.querySelector?.('[data-author-status]');
    if(status){const now=statusState();if(status.dataset.status!==now||isNewProcedure()){if(now==='published')status.innerHTML=statusHTML();else status.textContent=saveStatus();status.dataset.status=now;}status.dataset.authorRevision=String(revision);status.dataset.dirty=String(unsaved());}
    const saveMain=unsaved()&&savable(),controls=Array.from(host?.querySelectorAll?.('[data-author-action]') || []);
    const saveButton=controls.find(item=>item.dataset.authorAction==='save');
    saveButton?.classList?.toggle?.('ew-primary',saveMain);
    if(saveButton)saveButton.title=savable()?'':isNewProcedure()?'첫 작업을 입력하세요.':'저장됨';
    controls.find(item=>item.dataset.authorAction==='publish')?.classList?.toggle?.('ew-primary',!saveMain&&canPublish()&&tryPassed());
    setBusy(busy);
  }
  function setBusy(value){busy=Boolean(value);host?.querySelectorAll?.('[data-mutation]').forEach(el=>{
    // A control that says why it is off keeps that state, as on the work screen whose rows the try reuses.
    if(el.dataset.ownDisabled==='true')return;
    if(el.closest?.('#ew-try')){el.disabled=busy||Boolean(tryWork)||tryLocked()||!canAuthor();return;}
    el.disabled=busy||!canAuthor()||(el.dataset.authorAction==='validate'&&unsaved())||(el.dataset.authorAction==='publish'&&!canPublish())||(el.dataset.authorAction==='procedure_create'&&Boolean(procedureCreateReason()))||(el.dataset.authorAction==='tool_review'&&Boolean(toolSubmitReason()))||(el.dataset.authorAction==='save'&&!savable())||el.dataset.fixedDisabled==='true'||(pendingProposal&&['save','validate','publish','unpublish'].includes(el.dataset.authorAction));});host?.querySelectorAll?.('input,select,textarea').forEach(el=>{if(el.closest?.('#ew-try'))return;if(el.name==='rule_job_id'){el.disabled=false;return;}if(!['ew-author-search','ew-author-category','ew-draft-search'].includes(el.id))el.disabled=el.dataset.preserve==='true'||!canAuthor()||(Boolean(readStartContext())&&busy);});host?.querySelectorAll?.('[data-author-action=procedure_cancel]').forEach(el=>{el.disabled=busy;});syncHelpState();}
  function capture(){captureAuthoredLifecycle();captureAuthored();captureSummary();captureInline();capturePosition();captureToolCard();if(!host||!canAuthor())return;captureProcedure();const form=host.querySelector?.('#ew-author-node');if(form&&editor&&formChanged(form)){const node=nodes(editor).find(n=>n.id===selectedNode);if(node?.type==='j')captureJob(form,node);else if(node){const before=JSON.stringify(node),priorTool=node.tool_contract_id,v=new FormData(form);for(const name of ['name','description','instructions','mode','result_block','tool_contract_id','deadline_notes','effect_job_id','result_source_job_id','dependency_policy'])if(v.has(name))node[name]=String(v.get(name));if(node.type==='j'){if(v.has('assignee')){const value=String(v.get('assignee') || ''),current=node.assignee?node.assignee.kind+':'+node.assignee.id:'';if(value!==current){const person=people().find(item=>item.id===value);if(person)node.assignee=clone(person.value);else if(!value)delete node.assignee;else error='현재 Native 사용자·그룹에서 담당자를 선택해 주세요.';}}const chosen=allTools().find(tool=>tool.id===node.tool_contract_id);if(chosen&&(!node.tool_reference||priorTool!==node.tool_contract_id||node.tool_contract_revision===undefined)){node.tool_reference=clone(chosen.reference || chosen.tool_reference);node.tool_contract_revision=chosen.revision;}else if(v.has('tool_contract_id')&&!node.tool_contract_id){delete node.tool_reference;delete node.tool_contract_revision;}if(node.tool_contract_id==='__existing__')delete node.tool_contract_id;if(v.has('deadline_input')){const input=String(v.get('deadline_input') || '');if(input)node.deadline={input,offset_days:Number(v.get('deadline_offset') || 0),timezone:String(v.get('deadline_timezone') || ''),calendar:String(v.get('deadline_calendar') || 'calendar')};else delete node.deadline;}if(v.has('result_job_id')){const argument=String(v.get('result_argument') || '').trim(),sourceJob=String(v.get('result_job_id') || '');const previous=Object.entries(node.argument_bindings || {}).find(([,binding])=>binding.result);if(!previous||previous[0]!==argument||previous[1].result.job_id!==sourceJob){if(previous)delete node.argument_bindings[previous[0]];if(argument&&sourceJob){node.argument_bindings ||= {};node.argument_bindings[argument]={result:{job_id:sourceJob,path:['items'],value_field:'id',confirmed:true}};}}}const knownSkills=new Set((resources.skills || []).map(skill=>skill.id));node.skills=[...new Set([...(node.skills || []).filter(id=>!knownSkills.has(id)),...v.getAll('skills')])];if(v.has('read_retry_count')){const countText=String(v.get('read_retry_count') || ''),deadlineText=String(v.get('read_retry_deadline') || ''),beforeCount=String(node.read_retry?.count ?? 0),beforeDeadline=String(node.read_retry?.deadline_seconds ?? '');if(countText!==beforeCount||deadlineText!==beforeDeadline){const count=countText===''?null:Number(countText);if(count===0)delete node.read_retry;else node.read_retry={...(node.read_retry || {}),count,deadline_seconds:deadlineText===''?null:Number(deadlineText)};}}node.human_confirmation=v.has('human_required');const triggerKind=String(v.get('trigger_kind') || '');if(triggerKind==='offset')node.trigger={offset_seconds:Number(v.get('trigger_offset'))};else if(triggerKind==='at')node.trigger={at:String(v.get('trigger_at') || '')};else delete node.trigger;node.completion={...(node.completion || {}),rule:String(v.get('completion_rule') || '')};if(v.has('completion_kind')){const kind=String(v.get('completion_kind') || '');if(kind!==(node.completion.kind || 'review')){if(kind==='review')delete node.completion.kind;else node.completion.kind=kind;}}node.deps=[...new Set([...(node.deps || []).filter(id=>!nodes(editor).some(n=>n.id===id)),...v.getAll('depends_on')])];node.approval_count=Number(v.get('approvals_required') || 0);if(v.has('effect_description'))node.effect_criterion={...(node.effect_criterion || {}),description:String(v.get('effect_description') || ''),...(node.effect_job_id?{job_id:node.effect_job_id}:{})};const kind=String(v.get('condition_kind') || '');if(kind!=='compound'){const raw=String(v.get('condition_value') || ''),type=String(v.get('condition_type') || 'text');let value=raw;if(type==='number')value=raw===''?null:Number(raw);else if(type==='boolean')value=raw==='true';else if(type==='list'){try{value=JSON.parse(raw);}catch(_){value=raw;}}node.condition=kind?{field:kind==='factory'?'factory_id':String(v.get('condition_field') || ''),op:String(v.get('condition_op') || 'eq'),value}:null;}}if(JSON.stringify(node)!==before)dirty=true;}}
    const rules=host.querySelector?.('#ew-author-rules');if(rules&&editor&&formChanged(rules)){const node=ruleNode();if(node){const v=new FormData(rules),before=JSON.stringify(node),current=node.suggestion_rules || {};node.suggestion_rules={...current,description:String(v.get('suggestion_description') || ''),provisional:v.has('suggestion_provisional'),rules:clone(current.rules || []),human_only_judgment_ids:nodeJudgments(node).filter(word=>v.has('human_only:'+word.id)).map(word=>word.id)};node.confirmation_notes=String(v.get('confirmation_notes') || '');if(before!==JSON.stringify(node))dirty=true;}}
    const policies=host.querySelector?.('#ew-author-policies');if(policies&&editor&&formChanged(policies)){const v=new FormData(policies),before=JSON.stringify(editor);for(const name of ['completion_policy','unapproved_policy','delivery_policy','completion_notes','unapproved_notes','delivery_notes'])if(v.has(name))editor[name]=String(v.get(name) || '');if(before!==JSON.stringify(editor))dirty=true;}
    const toolForm=host.querySelector?.('#ew-author-tool');if(toolForm&&toolDraft&&formChanged(toolForm)){const before=JSON.stringify(toolDraft),previousSchemaText=toolSchemaText,v=new FormData(toolForm);for(const [name,value] of v.entries())if(name!=='output_schema_json'&&!name.startsWith('exception:'))toolDraft[name]=['timeout_seconds','completion_wait_seconds'].includes(name)?(value?Number(value):null):String(value);if(toolDraft.kind==='direct'&&v.has('exception:api_unavailable_reason')){toolDraft.exception_contract={...(toolDraft.exception_contract || {}),api_unavailable_reason:String(v.get('exception:api_unavailable_reason') || ''),owner_user_id:String(v.get('exception:owner_user_id') || ''),allowed_commands:String(v.get('exception:allowed_commands') || '').split('\n').map(value=>value.trim()).filter(Boolean),account_reference:String(v.get('exception:account_reference') || ''),least_privilege:v.has('exception:least_privilege')};}toolSchemaText=String(v.get('output_schema_json') || '');toolSchemaError='';try{if(toolSchemaText.trim()){const schema=JSON.parse(toolSchemaText);if(!schema||typeof schema!=='object'||Array.isArray(schema))throw new Error('object required');toolDraft.output_schema=schema;}else delete toolDraft.output_schema;}catch(_){toolSchemaError='출력 계약은 올바른 JSON Schema 객체로 입력해 주세요. 입력한 내용은 보존되며 아직 저장하지 않았습니다.';}if(before!==JSON.stringify(toolDraft)||previousSchemaText!==toolSchemaText)toolDirty=true;}
    captureInline();const model=host.querySelector?.('[name=model_id]');if(model&&models.some(m=>m.id===model.value))modelId=model.value;
    if(unsaved())justPublished='';
    stash();updateFooter();
  }
  async function command(action,payload={},options={}){if(busy||!canAuthor())return null;capture();const invalid=invalidJobConstant();if(invalid&&(options.firstSave||[actions.save,actions.validate].includes(action))){error=invalid.message;tab='content';selectedNode=invalid.node.id;jobPanel(invalid.node).argument=invalid.id;focusRequest={field:'#ew-job-argument-constant'};paint();return null;}if(pendingProposal&&[actions.save,actions.validate].includes(action)){error='업무 도우미 제안을 반영하거나 버린 뒤 저장합니다.';paint();return null;}const context=key(),generation=epoch,operation=++writeSerial,submitted=editor?clone(editor):null;const body={action,system_id:tab==='tools'?(action.startsWith('shared_tool_')?'':toolSystem()):selection.system_id || '',workflow_id:workflowId(),expected_revision:options.revision ?? commandRevision(),...payload};const requestKey=JSON.stringify([body,options.requestScope || '']);if(!requests.has(requestKey))requests.set(requestKey,workUI.newId());body.request_id=requests.get(requestKey);busy=true;error='';setBusy(true);
    try{const result=await (options.operations?callbacks.operationsCommand:callbacks.command)(body);if(!result||generation!==epoch||context!==key()||(options.current&&!options.current()))return null;if(result.ok===false)throw Object.assign(new Error(result.error?.message || '요청이 거부되었습니다.'),{code:result.error?.code,status:result.error?.code?.includes('conflict')?409:undefined});if(options.requestScope||action===actions.copy||action===actions.create)requests.delete(requestKey);capture();if(action===actions.save&&submitted){const current=clone(editor);const saved=result.workflow || result,priorRevision=revision;revision=revisionOf(saved);if(inlineEdit?.revision===priorRevision)inlineEdit.revision=revision;dirty=JSON.stringify(current)!==JSON.stringify(submitted);editor=current;trySaved={key:context,revision,hash:saved.draft_hash||result.draft_hash||''};justPublished='';if(payload.publication_state==='published')record={...(record||{}),revision,validation:null,published_version:result.published_version??record?.published_version,unpublished_changes:false};stash();}
      // Publishing and unpublishing keep the content: only the counter and the published version move.
      if([actions.publish,actions.unpublish].includes(action)&&Number.isInteger(result.revision)){if(trySaved?.key===context&&trySaved.revision===revision)trySaved.revision=result.revision;if(inlineEdit?.revision===revision)inlineEdit.revision=result.revision;revision=result.revision;record={...(record||{}),revision,validation:null,published_version:action===actions.publish?result.published_version??result.version??record?.published_version:null,unpublished_changes:false};stash();}
      if(options.firstSave){
        const saved=result.workflow,id=saved?.id||result.workflow_id;
        if(!id)throw new Error('저장 결과를 확인하지 못했습니다. 절차 목록을 확인하세요.');
        const localKey=key(),savedKey=JSON.stringify([actor,selection.system_id||'',id]),savedRevision=revisionOf(saved||result);
        // Edits made after submission belong to the newly assigned workflow, outside its saved definition.
        const pendingSummary=summaryEdits.get(localKey),infoWasOpen=procedureInfoOpen;
        if(pendingSummary)summaryEdits.set(savedKey,{...clone(pendingSummary),revision:savedRevision});
        const changed=JSON.stringify(editor)!==JSON.stringify(submitted);
        const content=changed?{...editor,id}:definitionOf(saved)||{...payload.definition,id};
        if(inlineEdit)inlineEdit.revision=savedRevision;
        drafts.set(savedKey,{editor:clone(content),revision:savedRevision,dirty:changed,selectedNode,tab,factory,ruleNodeId,expandedStage,inlineEdit:inlineEdit?clone(inlineEdit):null});
        if(saved)state={...state,workflow:saved};
        if(options.createDescription)pendingProcedureDescriptions.set(savedKey,options.createDescription);
        trySaved={key:savedKey,revision:savedRevision,hash:saved?.draft_hash||''};
        revealProcedure(saved||{id,name:content.name,draft:content});
        await callbacks.openWorkflow?.(id);
        if(epoch===generation&&key()===savedKey){
          drafts.delete(localKey);summaryEdits.delete(localKey);
          if(pendingSummary?.overview)procedureInfoOpen=infoWasOpen;
          if(!editor&&saved)accept(saved);
          applyCreatedDescription();
          await callbacks.changed?.();
        }
        return result;
      }
      if(result.workflow&&![actions.create,actions.copy].includes(action)){const old=dirty?clone(editor):null;record=clone(result.workflow);if(!old)accept(result.workflow);else{editor=old;stash();}}
      if(action===actions.validate){tab='validation';validationCheckedAt=new Date().toLocaleString('ko-KR');record={...(record || {}),validation:result.validation || result.workflow?.validation || result};notice=!record.validation.errors?.length?'내용 확인을 마쳤습니다.':'실행 전에 보완할 내용을 확인해 주세요. 게시는 가능합니다.';}
      if(action===actions.create||action===actions.copy){
        revealProcedure(result.workflow||{...record,draft:editor});
        const id=result.workflow?.id || result.workflow_id || result.id;
        if(id){if(action===actions.create&&options.createDescription)pendingProcedureDescriptions.set(JSON.stringify([actor,selection.system_id||'',id]),options.createDescription);stash();await callbacks.openWorkflow?.(id);applyCreatedDescription();}
      }
      await callbacks.changed?.();
      // A save receipt may omit the workflow. Only the refreshed draft knows if it differs from publication.
      if(generation===epoch&&context===key()&&[actions.save,actions.publish,actions.unpublish].includes(action)){
        revealProcedure(result.workflow||allWorkflows().find(item=>listId(item)===body.workflow_id)||record);
      }
      return result;
    }catch(reason){if(generation===epoch&&context===key()&&(!options.current||options.current())){error=(options.operations&&action.startsWith('tool_')?toolErrors[reason.code]:'') || reason.message || '변경을 저장하지 못했습니다.';if([401,403,404].includes(reason.status)){record={...(record || {}),can_edit:false};clearProposal();}if(reason.status===409)error+=' 작성 중인 변경을 유지했습니다. 최신 저장본과 비교해 주세요.';}return null;}
    finally{if(operation===writeSerial){busy=false;paint();}}
  }
  async function formDialog(title,html,label='적용',onMount=null,restoreFocus=null){const boundary={epoch,key:key(),revision,selectedNode,toolId,ruleNodeId};let values=null;const promise=dialog({title,html,confirmLabel:label,restoreFocus});const element=workUI.$('#ees-work-dialog');element?.addEventListener('click',event=>{if(event.target.closest('[data-dialog-confirm]')){const entries=Array.from(element.querySelectorAll('input,select,textarea')).filter(input=>!['checkbox','radio'].includes(input.type)||input.checked).map(input=>[input.name,input.type==='checkbox'?true:input.multiple?Array.from(input.selectedOptions).map(option=>option.value):input.value]);values=Object.fromEntries(entries);} },true);const helpClick=event=>{const trigger=event.target.closest?.('[data-author-action=help]');if(!trigger)return;event.preventDefault();event.stopPropagation();workUI.showHelp?.({termId:trigger.dataset.id,help:state.help,context:{...helpContext(),screen:title,draftName:element.querySelector?.('[name=name]')?.value || helpContext().draftName},trigger,onAsk:callbacks.askHelp});};element?.addEventListener('click',helpClick);const cleanup=onMount?.(element);element?.querySelector?.('input:not([type=hidden]):not([readonly]),select,textarea')?.focus?.();const accepted=await promise;element?.removeEventListener?.('click',helpClick);workUI.closeHelp?.({restoreFocus:false});cleanup?.();return accepted&&boundary.epoch===epoch&&boundary.key===key()&&boundary.revision===revision&&boundary.selectedNode===selectedNode&&boundary.toolId===toolId&&boundary.ruleNodeId===ruleNodeId?values:null;}
  async function confirmDialog(options){const boundary={epoch,key:key(),revision,selectedNode,toolId,definition:JSON.stringify(editor)};const accepted=await dialog(options);return Boolean(accepted&&canAuthor()&&boundary.epoch===epoch&&boundary.key===key()&&boundary.revision===revision&&boundary.selectedNode===selectedNode&&boundary.toolId===toolId&&boundary.definition===JSON.stringify(editor));}
  async function compare(){
    const context=key(),generation=epoch;const response=await callbacks.read({system_id:selection.system_id,workflow_id:workflowId(),include:'authoring'});
    if(context!==key()||generation!==epoch||!response)return;
    const latest=response.workflow || response;if(!definitionOf(latest))throw new Error('현재 권한으로 최신 초안을 읽을 수 없습니다.');
    const choice=await formDialog('내 변경과 최신 저장본',`<h3>내 변경 · 저장 전</h3><pre>${esc(JSON.stringify(editor,null,2))}</pre><h3>최신 저장본 r${revisionOf(latest)}</h3><pre>${esc(JSON.stringify(definitionOf(latest),null,2))}</pre>${select('choice','처리','keep',{keep:'내 변경 유지 · 기존 버전으로 저장 차단',discard:'내 변경을 버리고 최신 저장본 열기'})}`,'확인');
    if(context!==key()||generation!==epoch||choice?.choice!=='discard')return;drafts.delete(key());accept(latest,{discard:true});error='';notice='최신 저장본을 열었습니다.';paint();
  }
  function closeStart(){capturePosition();captureProcedure();procedureStart=false;procedureSession++;stashProcedure();reportStartContext();}
  async function create(templateId='blank'){
    const context=toolKey(),generation=epoch;
    if(workflowId())await callbacks.openWorkflow?.('');
    if(context!==toolKey()||generation!==epoch||workflowId())return;
    // Opening the list from a saved procedure can restore a local draft.
    if(isNewProcedure()){
      notice='저장하지 않은 절차를 다시 열었습니다. 이어서 작성하거나 목록으로 돌아가세요.';
      focusRequest={field:'#ew-stage-editor [name=name]',fallback:'[data-author-status]'};
      paint();return;
    }
    procedureChoice=templateId;procedureStart=true;error='';notice='';if(!procedureScopes[templateId])procedureScopes[templateId]={factoryName:factories().find(item=>item.id===selection.factory_id)?.name||'전체 공장',system:selection.system_id||'시스템 미지정'};stashProcedure();if(templateId==='blank'){focusRequest={field:'#ew-procedure-name'};paint();return;}paint();
    const example=selectedProcedure(),copying=templateId!=='blank';
    const value=await formDialog(copying?'다른 이름으로 저장':'새 업무 절차',`<div class="ew-new-procedure">${textInput('name','절차 이름',procedureNames[templateId] ?? (copying?(example?.name || '')+' 복사':''),'required maxlength="160" autocomplete="off"')}<p class="ew-author-note">${copying?`저장 위치 · ${esc(selection.system_id)}<br>절차 정의만 복사합니다. 게시 기록·진행 건·자동 실행 예약·업무 설정 값은 복사하지 않습니다.`:icon('f95ba')+'<span>업무 도우미가 연결되어 있으면 가운데 대화창에서 필요한 내용을 물을 수 있습니다. 대화 없이 오른쪽에서 직접 채워도 됩니다.</span>'}</p>${copying?'':`<p class="ew-author-note">${icon('d73ca')}<span>비슷한 절차가 있으면 목록에서 열어 다른 이름으로 저장하는 편이 빠릅니다.</span></p>`}</div>`,copying?'저장':'만들기',element=>{
      const field=element?.querySelector?.('[name=name]');
      field?.focus?.();field?.select?.();
      const remember=()=>{if(context===toolKey()){procedureNames[templateId]=field.value;stashProcedure();}};
      field?.addEventListener?.('input',remember);
      return ()=>field?.removeEventListener?.('input',remember);
    },()=>{if(context===toolKey()&&generation===epoch&&!workflowId()&&tab!=='tools')host?.querySelector?.('[data-author-action=create]')?.focus?.({preventScroll:true});});
    if(value&&context===toolKey()&&generation===epoch){
      procedureNames[templateId]=value.name || '';stashProcedure();await createProcedure();
    }
    if(context===toolKey()&&generation===epoch){procedureStart=false;stashProcedure();paint();}
  }
  // The empty workflow id is private to this user's current system. Nothing is sent until Save.
  function beginProcedure(name,category,description){
    const root='p-'+workUI.newId(),stage='stage-'+workUI.newId();
    closeStart();
    record=null;revision=0;tab='content';dirty=true;selectedNode='';procedureInfoOpen=false;
    summaryEdits.delete(key());clearProposal();inlineEdit=null;expandedStage=stage;
    editor={id:'new-'+workUI.newId(),name,category,system_id:selection.system_id,...(description?{description}:{}),nodes:{
      [root]:{id:root,name,type:'p',parent:null,children:[stage],deps:[]},
      [stage]:{id:stage,name:'작업 순서',type:'t',parent:root,children:[],deps:[]}
    }};
    delete procedureNames.blank;delete procedureDescriptions.blank;delete procedureScopes.blank;
    blankProcedureCategory='ops';stashProcedure();stash();
    focusRequest={field:'#ew-stage-editor [name=name]'};paint();
  }
  async function saveProcedure(){
    if(!editor||busy||!canAuthor())return null;
    if(!isNewProcedure())return command(actions.save,{definition:clone(editor)});
    if(!jobs(editor).length){error='작업을 하나 이상 입력하세요.';focusRequest={field:'#ew-stage-editor [name=name]'};paint();return null;}
    if(nameInUse(editor.name)){error='같은 이름의 절차가 있습니다. 절차 이름을 변경하세요.';procedureInfoOpen=true;focusRequest={field:'#ew-procedure-info [name=overview_name]'};paint();return null;}
    const definition=clone(editor),root=nodes(definition).find(n=>n.type==='p');
    if(root)root.name=definition.name;
    const {name,category,description}=definition;
    return command(actions.create,{name,category,...(description?{description}:{}),definition},
      {revision:0,requestScope:definition.id,createDescription:description,firstSave:true});
  }
  async function createProcedure(){
    if(busy||!canAuthor()||!procedureStart||workflowId()||isNewProcedure())return;
    captureProcedure();const reason=procedureCreateReason();if(reason){focusRequest={field:'#ew-procedure-name'};error=reason;paint();return;}
    const session=procedureSession,choice=procedureChoice,name=procedureName(),description=procedureDescription(),category=blankProcedureCategory,context=toolKey();
    const current=()=>{captureProcedure();return canAuthor()&&Boolean(readStartContext())&&session===procedureSession&&choice===procedureChoice&&name===procedureName()&&description===procedureDescription()&&(choice!=='blank'||category===blankProcedureCategory)&&context===toolKey();};
    if(choice==='blank'){beginProcedure(name.trim(),category,description.trim());return;}
    const result=await command(actions.create,{name:name.trim(),template_id:choice},{revision:0,requestScope:'procedure-'+session,current});
    if(result&&context===toolKey()){delete procedureNames[choice];delete procedureDescriptions[choice];delete procedureScopes[choice];if(choice==='blank')blankProcedureCategory='ops';procedureStart=false;procedureSession++;stashProcedure();focusRequest={field:'#ew-stage-editor [name=name]'};paint();}
  }
  async function editWorkflow(){openSummary('business');}
  async function editInput(id='',nodeId=selectedNode){capture();let node=nodes(editor).find(n=>n.id===nodeId);if(!node)return;const existing=(node.inputs || []).find(input=>input.id===id),value=existing || {id:'field-'+workUI.newId(),name:'',type:'text',scope:'run',required:false};const legacy=legacyAuthoring(),metadataSources=legacy?nativeFunctions().filter(item=>item.reference?.function==='jira_project_metadata'&&item.kind==='read'):[],sourceOptions=Object.fromEntries(metadataSources.map(item=>[referenceKey(item.reference),(item.name || item.reference.tool_id)+' · 실제 프로젝트/상태/날짜 필드']));const sourceKey=referenceKey(value.options_query?.reference);if(sourceKey&&!sourceOptions[sourceKey])sourceOptions[sourceKey]='기존 Native 연결 · 현재 권한 확인 필요';const result=await formDialog(existing?'값 편집':'값 추가',`<div class="ew-author-fields">${textInput('name','값 이름',value.name || '')}${select('type','형식',value.type,workAuthoring.inputTypes)}${area('description','설명',value.description || '')}${node.type==='p'?'':select('scope','저장 범위',value.scope,{run:'이번 진행 건',workflow:'업무 설정 · 공장별 값 지원'})}${check('required','필수 값',value.required)}</div><details class="ew-input-advanced"><summary>${legacy?'선택지 · 도구 연결 · 식별자':'선택지 · 식별자'}</summary><div class="ew-author-fields">${textInput('id','필드 ID',value.id,existing?'readonly':'')}${textInput('unit','단위 · 숫자 형식',value.unit || '')}${select('options_source','선택지 출처',value.options_source || 'manual',{manual:'직접 정의',...(legacy?{tool:'도구에서 가져옴'}:{}),common:'공통 설정 목록'})}${legacy?`${select('source_reference','선택지 조회 Native 기능',sourceKey,{'':'기능 선택',...sourceOptions})}${select('source_list','Jira에서 가져올 목록',value.options_query?.result_path?.[0] || 'projects',{projects:'실제 프로젝트',statuses:'선택 프로젝트의 상태',date_fields:'실제 날짜 필드'})}`:''}${select('source_common','공통 설정 목록',value.options_query?.kind || 'factories',{factories:'권한 있는 공장',systems:'권한 있는 시스템',groups:'권한 있는 Native 그룹'})}${area('options','직접 정의한 선택지 · 한 줄에 하나',(value.options || []).map(o=>typeof o==='string'?o:o.name || o.id).join('\n'))}${textInput('depends_on','선택지가 의존하는 필드 ID',Array.isArray(value.depends_on)?value.depends_on.join(','):value.depends_on || '')}${legacy?textInput('tool_argument','쓰이는 도구 인자',value.tool_argument || ''):''}</div></details><p>적용하면 입력 항목의 정의만 초안에 넣습니다. 실제 값 입력이나 초안 저장은 하지 않습니다.</p>`);if(!result)return;node=nodes(editor).find(n=>n.id===nodeId);if(!node)return;if(!result.name?.trim()){error='값 이름을 입력해 주세요.';paint();return;}const input={...value,...result,required:result.required===true,options:String(result.options || '').split('\n').map(s=>s.trim()).filter(Boolean)};input.depends_on=String(result.depends_on || '').split(',').map(id=>id.trim()).filter(Boolean);if(input.options_source==='tool'){if(!legacyAuthoring()){error='선택지 출처를 직접 정의 또는 공통 설정 목록에서 선택해 주세요.';paint();return;}const selected=metadataSources.find(item=>referenceKey(item.reference)===result.source_reference);if(selected){input.options_query={reference:clone(selected.reference),argument_bindings:{project_key:result.source_list==='projects'?{constant:''}:{input:input.depends_on[0] || ''}},result_path:[result.source_list],value_field:'id',label_field:'name'};}else if(!value.options_query){error='현재 계정으로 확인한 선택지 조회 기능을 선택해 주세요.';paint();return;}input.options=[];}else if(input.options_source==='common'){input.options_query={kind:result.source_common};input.options=[];}else delete input.options_query;for(const field of ['source_reference','source_list','source_common'])delete input[field];node.inputs ||= [];const i=node.inputs.findIndex(item=>item.id===input.id);if(i>=0)node.inputs[i]=input;else node.inputs.push(input);if(legacyAuthoring()){node.argument_bindings ||= {};for(const [arg,binding] of Object.entries(node.argument_bindings))if(binding.input===input.id)delete node.argument_bindings[arg];if(input.tool_argument)node.argument_bindings[input.tool_argument]={input:input.id};}else{delete input.tool_argument;}dirty=true;stash();paint();}
  function settingControl(input,value){
    const name='value:'+input.id,label=input.name || input.id,options=Object.fromEntries((input.options || []).map(option=>typeof option==='string'?[option,option]:[option.id,option.name || option.id]));
    if(input.type==='boolean')return select(name,label,String(value ?? ''),{'':'선택하세요',true:'예',false:'아니오'});
    if(input.type==='single')return select(name,label,value ?? '',{'':'선택하세요',...options});
    if(input.type==='multi')return `<label>${esc(label)}<select name="${esc(name)}" multiple>${Object.entries(options).map(([id,title])=>`<option value="${esc(id)}" ${(value || []).includes(id)?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
    if(input.type==='list')return area(name,label+' · 한 줄에 하나',(value || []).map(item=>typeof item==='string'?item:JSON.stringify(item)).join('\n'));
    if(input.type==='person'){const people=state.people?.map(item=>({id:item.value.kind+':'+item.value.id,name:item.name || item.label})) || [...(state.native_users || []).map(item=>({id:'user:'+item.id,name:item.name})),...(state.native_groups || []).map(item=>({id:'group:'+item.id,name:item.name}))];const selected=value?value.kind+':'+value.id:'';const choices={'':'사용자·그룹 선택',...optionList(people)};if(selected&&!choices[selected])choices[selected]='기존 지정 · 현재 목록 확인 필요';return select(name,label,selected,choices);}
    return textInput(name,label+(input.unit?' · '+input.unit:''),value ?? '',input.type==='number'?'type="number" step="any"':input.type==='datetime'?'type="datetime-local"':'');
  }
  async function factorySettings(){const settingsFactory=factories().some(item=>item.id===selection.factory_id)?selection.factory_id:'';
    const boundary={key:key(),epoch,revision},selected=record.settings?.find(s=>s.factory_id===settingsFactory),inputs=inputList(editor).filter(input=>input.scope==='workflow'&&(legacyAuthoring()||input.options_source!=='tool')).map(clone),dynamic=inputs.filter(field=>field.options_source&&field.options_source!=='manual'),lookups=new Map();
    if(dynamic.length&&dirty){error='선택지의 입력 정의를 먼저 저장한 뒤 업무 설정을 열어 주세요.';paint();return;}
    const current=()=>boundary.key===key()&&boundary.epoch===epoch&&boundary.revision===revision;
    const load=async(field,values)=>{const node=jobs(editor).find(item=>(item.inputs || []).some(input=>input.id===field.id));if(!callbacks.options||!node)throw new Error('선택지 조회 연결을 확인해 주세요.');const relevant=Object.fromEntries((node.inputs || []).filter(input=>Object.hasOwn(values,input.id)).map(input=>[input.id,values[input.id]]));return callbacks.options({workflow_id:workflowId(),job_id:node.id,field_id:field.id,factory_id:settingsFactory,inputs:relevant});};
    await Promise.all(dynamic.map(async field=>{try{const result=await load(field,selected?.values || {});if(!result?.ok)throw new Error(result?.error?.message || '현재 선택지를 확인하지 못했습니다.');field.options=result.options;lookups.set(field.id,{ready:true});}catch(reason){field.options=[];lookups.set(field.id,{ready:false,error:reason.message});}}));
    if(!current())return;
    const readValues=element=>{const values={};for(const input of inputs){const control=Array.from(element.querySelectorAll('input,select,textarea')).find(item=>item.name==='value:'+input.id);if(!control)continue;const raw=control.multiple?Array.from(control.selectedOptions).map(item=>item.value):control.value;if(raw===''&&!Object.hasOwn(selected?.values || {},input.id))continue;values[input.id]=input.type==='number'?Number(raw):input.type==='boolean'?raw==='true':input.type==='list'?String(raw).split('\n').filter(Boolean):input.type==='person'?{kind:String(raw).slice(0,String(raw).indexOf(':')),id:String(raw).slice(String(raw).indexOf(':')+1)}:raw;}return values;};
    const value=await formDialog(settingsFactory?'공장별 업무 설정':'기본 업무 설정',`<p>이 업무에서 기본으로 사용할 값만 선택하세요. 빈 값이나 0도 지정할 수 있습니다.</p><div class="ew-author-fields">${inputs.map(input=>`${check('override:'+input.id,input.name+' · '+(settingsFactory?'공장별 값':'기본값')+' 지정',Object.prototype.hasOwnProperty.call(selected?.values || {},input.id))}${settingControl(input,selected?.values?.[input.id])}${lookups.has(input.id)?`<small data-setting-options="${esc(input.id)}">${lookups.get(input.id).ready?'현재 권한으로 조회한 선택지':esc(lookups.get(input.id).error)}</small>`:''}`).join('') || '<p>업무 설정으로 선언한 값이 없습니다.</p>'}</div>`,'설정 저장',element=>{
      let active=true;const serials=new Map();element?.addEventListener('change',()=>{const values=readValues(element);for(const field of dynamic){const serial=(serials.get(field.id) || 0)+1;serials.set(field.id,serial);const control=Array.from(element.querySelectorAll('select')).find(item=>item.name==='value:'+field.id),note=element.querySelector?.('[data-setting-options="'+field.id+'"]');if(!control)continue;control.disabled=true;lookups.set(field.id,{ready:false});if(note)note.textContent='현재 선택지를 조회 중입니다.';load(field,values).then(result=>{if(!active||!current()||serial!==serials.get(field.id))return;if(!result?.ok)throw new Error(result?.error?.message || '현재 선택지를 확인하지 못했습니다.');const chosen=values[field.id],ids=new Set(Array.isArray(chosen)?chosen:[chosen]);control.innerHTML=(field.type==='single'?'<option value="">선택하세요</option>':'')+(result.options || []).map(item=>`<option value="${esc(item.id)}" ${ids.has(item.id)?'selected':''}>${esc(item.name)}</option>`).join('');control.disabled=false;lookups.set(field.id,{ready:true});if(note)note.textContent='현재 권한으로 조회한 선택지';}).catch(reason=>{if(!active||!current()||serial!==serials.get(field.id))return;lookups.set(field.id,{ready:false,error:reason.message});control.innerHTML='';if(note)note.textContent=reason.message;});}});return()=>{active=false;};
    });
    if(!value)return;const values={};for(const input of inputs)if(value['override:'+input.id]){if(lookups.has(input.id)&&!lookups.get(input.id).ready){error='현재 선택지를 확인한 뒤 설정을 저장해 주세요.';paint();return;}const raw=value['value:'+input.id];if(input.type==='number'){if(raw===''){error='숫자를 입력하거나 기본값 지정을 해제해 주세요.';paint();return;}values[input.id]=Number(raw);}else if(input.type==='boolean'){if(!['true','false'].includes(raw)){error='예 또는 아니오를 선택해 주세요.';paint();return;}values[input.id]=raw==='true';}else if(input.type==='multi')values[input.id]=Array.isArray(raw)?raw:raw?[raw]:[];else if(input.type==='list')values[input.id]=String(raw || '').split('\n').filter(line=>line!=='');else if(input.type==='person'){const index=String(raw || '').indexOf(':');values[input.id]={kind:String(raw).slice(0,index),id:String(raw).slice(index+1)};}else values[input.id]=raw;}
    await command('save_settings',{factory_id:settingsFactory,values},{revision:selected?.revision || 0});
  }
  async function handleAction(action,target){
    if(action==='legacy_catalog'){
      if(legacyAuthoring()&&catalogActive()){legacyListOpen=true;paint();}
      return;
    }
    if(!legacyAuthoring()&&(/^(?:draft_|tool_|shared_)/.test(action)||['job_tool_setup','pick_job_tool'].includes(action)))return;
    capture();error='';notice='';moveAnnouncement='';
    if(action==='preview_job')return showProcedurePreview(target);
    if(action.startsWith('sequence_'))return sequenceAction(action,target);
    if(action==='start_example'||action==='start_copy')return chooseExisting(action==='start_example');
    if(action==='list'&&isNewProcedure()){
      if(busy)return;
      const discardLocal=()=>{
        drafts.delete(key());summaryEdits.delete(key());clearProposal();editor=inlineEdit=null;dirty=false;selectedNode=expandedStage=jobMenu='';tab='content';error='';
        focusRequest={field:'[data-author-action=create]'};paint();
      };
      if(!canAuthor()){
        const generation=epoch,context=key(),draftId=editor.id;
        const leave=await dialog({title:'작성을 그만둘까요?',html:'<p>작성 권한이 없어 저장할 수 없습니다. 나가면 입력한 내용이 사라집니다.</p>',confirmLabel:'저장하지 않고 나가기'});
        if(leave&&generation===epoch&&context===key()&&tab!=='tools'&&editor?.id===draftId&&!canAuthor())discardLocal();
        return;
      }
      const canSave=savable();
      const outcome=confirmDialog({title:canSave?'작성한 절차를 저장할까요?':'작성을 그만둘까요?',html:canSave?
        '<p>저장하면 미게시 목록에서 다시 작성할 수 있습니다.</p><button type="button" class="ew-text" data-discard-new>저장하지 않고 나가기</button>':
        '<p>작업을 하나 이상 입력해야 저장할 수 있습니다. 나가면 입력한 이름이 사라집니다.</p>',confirmLabel:canSave?'저장 후 이동':'저장하지 않고 나가기'});
      const popup=workUI.$('#ees-work-dialog');
      let discard=!canSave;
      popup?.querySelector?.('[data-discard-new]')?.addEventListener('click',()=>{discard=true;popup.querySelector('[data-dialog-confirm]').click()});
      if(!await outcome)return;
      if(!discard){
        if(inlineEdit&&!idleInline()){applyInline();if(inlineEdit&&!idleInline())return;}
        if(summaryEdit()){applySummary();if(summaryEdit())return;}
        if(await saveProcedure()&&!unsaved())await callbacks.openWorkflow?.('');
        return;
      }
      discardLocal();return;
    }
    // 시험해 보기 tries the saved content: entering it with unsaved edits saves them first, as 저장 and 게시 do.
    const savesFirst=action==='tab'&&target?.dataset?.tab==='try'&&tab!=='try'&&unsaved();
    if((['save','publish'].includes(action)||savesFirst)&&!pendingProposal){if(inlineEdit&&!idleInline()){applyInline();if(inlineEdit&&!idleInline())return;}if(summaryEdit()){applySummary();if(summaryEdit())return;}}
    if(action.startsWith('draft_')){await authoredAction(action,target);return;}if(!leaveInline(action))return;
    clearReturnedJob();
    if(action==='inline_cancel'){const edit=inlineEdit,stage=nodes(editor).find(node=>node.type==='t'&&node.id===(edit?.kind==='stage'?edit.id:edit?.parent));inlineEdit=null;if(!stage)focusAction('add_stage');else if(edit?.kind==='stage')focusAction('stage_edit',edit.id);else focusAction('add_job','',edit.parent,edit.repeat);stash();paint();return;}
    if(action==='inline_apply'){applyInline();return;}
    if(action==='check_item_remove'){const node=nodes(editor).find(item=>item.id===selectedNode),items=Array.isArray(node?.confirmation_items)?node.confirmation_items:[],index=items.findIndex(item=>item.id===target.dataset.item);if(!node)return;if(index>=0){items.splice(index,1);dirty=true;}focusRequest={field:'#ew-check-item-'+(index>=0?Math.min(index,items.length):items.length)};stash();paint();return;}
    if(action==='flow_jump'){
      const job=nodes(editor).find(n=>n.id===target.dataset.id&&n.type==='j');
      if(!job)return;
      const visit=workFlowVisit(target,itemScroller(),{context:key(),stage:expandedStage,preview:previewFocus});
      if(!visit)return;
      previewFocus={scope:key(),id:job.id};expandedStage=parentOf(job);jobMenu='';stash();paint();workFlowMark(itemScroller(),visit);return;
    }
    if(action==='flow_back'){
      const visit=workFlowVisits.get(target);
      if(!visit||visit.state.context!==key())return;
      previewFocus=visit.state.preview;expandedStage=visit.state.stage;jobMenu='';stash();paint();workFlowMark(itemScroller(),visit,true);return;
    }
    if(action==='stage_toggle'){expandedStage=expandedStage===target.dataset.id?'':target.dataset.id;jobMenu='';focusAction('stage_toggle',target.dataset.id);stash();paint();return;}
    if(action==='job_menu'||action==='stage_menu'){if(!canAuthor())return;jobMenu=jobMenu===target.dataset.id?'':target.dataset.id;focusAction(action,target.dataset.id);paint();return;}
    if(action==='api_catalog_return'){legacyListOpen=false;apiCatalog.showList();return;}
    if(action==='info_toggle'){procedureInfoOpen=!procedureInfoOpen;if(procedureInfoOpen)focusRequest={field:'#ew-procedure-info [name=overview_name]'};else focusAction('info_toggle');paint();return;}
    if(action==='job_api_example'){
      const binding=nodes(editor).find(job=>job.id===target.dataset.id)?.api_binding;
      const op=catalogFeature()?.apis.find(api=>api.id===binding?.operation_id&&api.can_use!==false);
      if(op && op.example!=null)await dialog({title:'조회 결과 예시',html:`<p>${esc(op.name)}</p><pre class="ew-api-result-example">${esc(JSON.stringify(op.example,null,2))}</pre>`});
      return;
    }
    if(action==='job_api_setup'){await openApiJobSetup(target.dataset.id||selectedNode);return;}
    if(action==='job_tool_setup'){await openJobToolSetup();return;}
    if(action.startsWith('shared_')||action==='pick_job_tool'){await sharedAction(action,target);return;}
    if(action==='procedure_cancel'){closeStart();focusRequest={field:'[data-author-action=create]'};paint();return;}
    if(action==='open'&&procedureStart&&procedureChoice==='blank'&&(procedureName().trim()||procedureDescription().trim())){error='작성 중인 업무 절차를 추가하거나 취소한 뒤 계속해 주세요.';focusRequest={field:'#ew-procedure-name'};paint();return;}
    if((['save','validate','publish','unpublish','copy','ai_apply'].includes(action)||savesFirst)&&summaryEdit()&&summaryEdit().section!=='inputs'){error='편집 중인 항목을 적용하거나 취소한 뒤 계속해 주세요.';tab='content';
      // the edit this is about may be in the folded procedure fields: open them, so the message points at something
      if(summaryEdit().overview&&!procedureInfoOpen){procedureInfoOpen=true;if(!isJobDetail())focusRequest={field:'#ew-procedure-info [name=overview_name]'};}
      paint();return;}
    if(pendingProposal&&(['save','validate','publish','unpublish'].includes(action)||savesFirst)){error='업무 도우미 제안을 반영하거나 버린 뒤 저장합니다.';paint();return;}
    if(action==='open'){closeStart();stash();clearProposal();await callbacks.openWorkflow?.(target.dataset.id,target.dataset.systemId);return;}
    if(action==='list'){stash();clearProposal();await callbacks.openWorkflow?.('');return;}
    if(action==='validation_open'){const [kind,index]=String(target.dataset.id).split(':'),value=record?.validation?.[kind]?.[Number(index)];if(value!==undefined){const destination=validationTarget(value);tab=['summary','structure'].includes(destination.tab)?'content':destination.tab;selectedNode=tab==='content'?destination.node?.id || '':'';
      // Open the job's stage as the list does, so the row is there to come back to from the job screen.
      if(tab==='content'&&destination.node?.type==='j')expandedStage=destination.node.parent_id || destination.node.parent || expandedStage;
      if(tab==='rules')ruleNodeId=destination.node?.id || '';paint();}return;}
    if(action==='tab'){const next=['summary','structure','schedule'].includes(target.dataset.tab)?'content':target.dataset.tab;if(next==='try'){await openTry({focus:!target.keyboard});return;}tab=next;selectedNode='';jobMenu='';tryUI.menu='';focusRequest={field:'[data-author-action=tab][data-tab="'+tab+'"]'};paint();return;}
    if(action==='view_in_work'){justPublished='';await callbacks.navigate?.('work',{tab:'overview',workflow_id:workflowId(),run_id:'',job_id:'',stage_id:'',stage_overview:false});return;}
    if(['try_fix','try_reset','try_refix','try_edit'].includes(action)){await tryAction(action,target);return;}
    if(action==='factory'){factory=target.dataset.id || '';selectedNode='';paint();return;}
    if(action==='node'){const previous=nodes(editor).find(node=>node.id===selectedNode),next=nodes(editor).find(node=>node.id===target.dataset.id);tab='content';jobMenu='';selectedNode=next?.id || '';if(next){if(next.type==='j')expandedStage=next.parent_id || next.parent;else if(next.type==='t')expandedStage=next.id;}else if(previous?.type==='j'){returnedJob=previous.id;focusAction('node',previous.id);}else if(previous?.type==='t')focusAction('stage_toggle',previous.id);stash();paint();return;}
    if(action==='tool_open'){sharedToolId='';const tool=allTools().find(tool=>tool.id===target.dataset.id);if(!tool)return;openTool(tool);await loadToolContext();return;}
    if(action==='tool_list'){openTool(null);paint();return;}
    if(action==='tool_start_back'){toolStart=false;toolChanging=false;paint();return;}
    if(action==='help'||action==='stage_help'){workUI.showHelp?.({termId:action==='stage_help'?'stages_and_jobs':target.dataset.id,help:state.help,context:helpContext(),trigger:target,onAsk:callbacks.askHelp});return;}
    if(action==='tool_question'){const question=toolQuestions[Number(target.dataset.id)];if(question)await callbacks.askHelp?.(question,{...helpContext(),screen:'새 도구 시작'});return;}
    if(action==='ai_discard'){pendingProposal=null;paint();return;}if(!canAuthor())return;
    if(action==='summary_edit')openSummary(target.dataset.id);
    else if(action==='summary_cancel'){
      const edit=summaryEdit();
      if(edit?.beforeDetail)summaryEdits.set(key(),{section:edit.section,overview:true,revision:edit.revision,values:edit.beforeDetail});
      else summaryEdits.delete(key());
      paint();host?.querySelector?.('.ew-procedure-menu > summary')?.focus?.({preventScroll:true});
    }
    else if(action==='summary_apply')applySummary();
    else if(action==='judgment_delete'){const node=ruleNode(),index=Number(target.dataset.id);if(node&&Number.isInteger(index)&&nodeJudgments(node)[index]){node.judgments=clone(nodeJudgments(node));node.judgments.splice(index,1);dirty=true;stash();paint();}}
    else if(action==='judgment_add'||action==='judgment_edit')await editJudgment(action==='judgment_add'?null:Number(target.dataset.id));
    else if(action==='suggestion_add'||action==='suggestion_edit')await editSuggestion(action==='suggestion_add'?null:Number(target.dataset.id));
    else if(action==='compare')await compare();else if(action==='create')await create();else if(action==='guide_create'){const guide=scopeGuideTemplate();if(guide)await create(guide.id);}else if(action==='procedure_create')await createProcedure();else if(action==='edit_workflow')await editWorkflow();else if(action==='save'){if(await saveProcedure()){focusRequest={field:canPublish()?'[data-author-action=publish]':'[data-author-status]'};paint();}}
    // 게시 publishes the saved content; with unsaved edits it saves and publishes them in one command (rule 2).
    else if(action==='publish'){
      if(!canPublish()||!canAuthor()||busy)return;
      const label=record?.published_version?'다시 게시':'팀에 게시';
      const html=`<p><strong>${esc(editor.name)}</strong> · 단계 ${nodes(editor).filter(n=>n.type==='t').length}개 · 작업 ${jobs(editor).length}개</p><p>${unsaved()?'지금 편집한 내용을 저장하고 게시합니다. ':''}팀원이 업무에서 이 절차를 사용할 수 있습니다.</p>`;
      if(!await confirmDialog({title:label+'할까요?',html,confirmLabel:unsaved()?'저장하고 게시':label}))return;
      if(await (unsaved()?command(actions.save,{definition:clone(editor),publication_state:'published'}):command(actions.publish))){justPublished=key();tab='content';tryUI.menu='';focusRequest={field:'[data-author-action=view_in_work]'};stash();paint();}}
    else if(action==='unpublish'){const boundary={epoch,key:key()};if(await command(actions.unpublish))justPublished='';
      // Done or refused (said on the top line), the cursor goes back to the menu's control.
      if(boundary.epoch===epoch&&boundary.key===key()){const menu=host?.querySelector?.('.ew-procedure-menu');if(menu)menu.open=false;host?.querySelector?.('.ew-procedure-menu>summary')?.focus?.({preventScroll:true});}}else if(action==='validate'){if(unsaved()){error='변경 내용을 저장한 뒤 내용 확인을 해 주세요.';paint();return;}await command(actions.validate);}
    else if(action==='copy'){
      const boundary={epoch,key:key()},restoreCopyFocus=()=>{if(boundary.epoch===epoch&&boundary.key===key())host?.querySelector?.('.ew-procedure-menu > summary')?.focus?.({preventScroll:true});};
      // The copy action closes its menu, so return to its visible trigger.
      const value=await formDialog('다른 이름으로 저장',textInput('name','절차 이름',(editor.name || record.name)+' 복사','required maxlength="160"')+`<p class="ew-author-note">저장 위치 · ${esc(selection.system_id)}<br>저장된 초안의 정의만 복사합니다. 미저장 변경·게시 기록·진행 건·자동 실행 예약·업무 설정 값은 복사하지 않습니다.</p>`,'저장',null,restoreCopyFocus);if(value?.name)await command(actions.copy,{name:value.name});
    }
    else if(action==='stage_edit')openInline('stage',target.dataset.id);
    else if(action==='add_stage'||action==='add_job')openInline(action,'',target.dataset.parent || '');
    else if(action==='delete_node'){
      const id=target.dataset.id || selectedNode,node=nodes(editor).find(item=>item.id===id);if(!node||node.type==='p')return;
      const all=orderedNodes(),stages=all.filter(item=>item.type==='t'),children=all.filter(item=>item.type==='j'&&(item.parent_id || item.parent)===id),stage=node.type==='t',hasDeadline=stage&&Object.hasOwn(editor.schedule?.stage_deadlines || {},id);
      const html=stage?`<p>${stages.findIndex(item=>item.id===id)+1} ${esc(node.name)} · ${children.length}개 작업</p>${children.length?'<p>'+children.map(item=>esc(item.name)).join(' · ')+'</p>':''}<p>이 단계와 작업 ${children.length}개를 편집 초안에서 뺍니다. 저장본에는 ‘저장’ 뒤에 반영됩니다.</p><p>이미 시작한 진행 건과 과거 기록, 게시된 버전은 그대로 남습니다.</p><p>이 작업들을 ‘앞 작업’으로 쓰는 작업이 있으면 내용 확인에서 알려 드립니다.</p>${hasDeadline?'<p>이 단계의 기간 설정도 함께 지웁니다.</p>':''}`:`<p>${esc(node.name)}와 하위 작업을 초안에서 삭제합니다. 이미 시작한 진행 건과 과거 기록은 유지합니다. 이 작업을 참조한 조건은 게시 검사에서 다시 확인합니다.</p>`;
      const menuOrigin=jobMenu===id?{epoch,key:key(),revision,selectedNode}:null;
      const pending=confirmDialog({title:stage?'‘'+node.name+'’ 단계를 초안에서 삭제할까요?':'초안에서 삭제할까요?',html,confirmLabel:'초안에서 삭제'});workUI.$?.('#ees-work-dialog')?.querySelector?.('[data-dialog-cancel]')?.focus?.();
      if(await pending){const finish=rememberSequence();workAuthoring.removeNode(editor,id);finish();if(selectedNode===id||children.some(item=>item.id===selectedNode))selectedNode='';if(expandedStage===id)expandedStage='';jobMenu='';dirty=true;if(stage)focusAction('add_stage');else focusAction('add_job','',node.parent_id || node.parent);stash();paint();}
      else if(menuOrigin&&menuOrigin.epoch===epoch&&menuOrigin.key===key()&&menuOrigin.revision===revision&&menuOrigin.selectedNode===selectedNode&&jobMenu===id&&canAuthor()){jobMenu='';focusAction(nodeMenuAction(id),id);paint();}
    }
    else if(['move_up','move_down'].includes(action)){
      const all=nodes(editor),id=target.dataset.id || selectedNode,node=all.find(item=>item.id===id),parent=all.find(item=>item.id===(node?.parent_id || node?.parent)),list=parent?.children;
      if(list&&node){
        const siblings=list.filter(child=>all.some(item=>item.id===child&&item.type===node.type&&(item.parent_id || item.parent)===parent.id));
        const i=siblings.indexOf(id),j=i+(action==='move_up'?-1:1);
        if(i>=0&&j>=0&&j<siblings.length){
          const finish=rememberSequence();
          const from=list.indexOf(id),to=list.indexOf(siblings[j]);[list[from],list[to]]=[list[to],list[from]];finish();
          dirty=true;moveAnnouncement=(j+1)+'번째로 옮겼습니다';if(node.type==='t')expandedStage=id;
          jobMenu='';
          const focus=selectedNode&&node.type==='t'?(action==='move_up'&&j===0?'move_down':action==='move_down'&&j===siblings.length-1?'move_up':action):nodeMenuAction(id);
          focusAction(focus,id);stash();paint();
        }
      }
    }
    else if(action==='skill_remove'){const node=nodes(editor).find(n=>n.id===selectedNode);if(node){node.skills=(node.skills || []).filter(id=>id!==target.dataset.id);dirty=true;stash();paint();}}else if(action==='input_delete'){const node=nodes(editor).find(item=>item.id===selectedNode),field=node?.inputs?.find(item=>item.id===target.dataset.id);if(field&&await confirmDialog({title:'이 입력을 초안에서 삭제할까요?',html:`<p>${esc(field.name || field.id)} 입력 선언을 삭제합니다. 도구 인자·선택지·기한에서 참조한 연결은 남겨 게시 검사에서 누락을 확인합니다. 과거 실행 입력은 보존됩니다.</p>`,confirmLabel:'입력 삭제'})){node.inputs=node.inputs.filter(item=>item.id!==field.id);dirty=true;stash();paint();}}else if(action==='input_add'||action==='input_edit')await editInput(target.dataset.id || '');else if(action==='factory_settings')await factorySettings();else if(action==='schedule_disable'){const item=(state.operations?.schedules || []).find(value=>value.id===target.dataset.id);if(item&&await confirmDialog({title:'예약 사용을 중지할까요?',html:'<p>새 회차의 예약만 중지합니다. 이미 생성된 진행 건과 실행 기록은 보존합니다.</p>',confirmLabel:'예약 사용 중지'}))await command('schedule_disable',{schedule_id:item.id},{revision:item.revision,operations:true});}else if(action==='ai_apply'){if(proposalCurrent()){editor=clone(pendingProposal.definition);const stages=new Set(nodes(editor).filter(node=>node.type==='t').map(node=>node.id));for(const id of Object.keys(editor.schedule?.stage_deadlines || {}))if(!stages.has(id))delete editor.schedule.stage_deadlines[id];dirty=true;notice='제안을 편집 초안에 반영했습니다. 아직 저장·게시하지 않았습니다.';pendingProposal=null;stash();paint();}else{error='초안이 바뀌어 이 제안을 반영할 수 없습니다.';paint();}}
    else if(action==='tool_create'){const systems=toolSystems();if(!systems.length)return;const answer=await formDialog('기존 방식 도구 만들기',select('system_id','이 도구를 관리할 시스템','',{'':'시스템 선택',...optionList(systems)},'required'),'계속');if(!answer||!systems.some(item=>item.id===answer.system_id))return;openTool(null);toolOwner=answer.system_id;toolStart=true;toolSearch='';tab='tools';await loadToolContext();}
    else if(action==='tool_change'){toolStart=true;toolChanging=true;toolSearch='';paint();}
    else if(action==='tool_pick'){const item=nativeFunctions().find(item=>referenceKey(item.reference)===target.dataset.id);if(!item||toolChanging&&toolDraft?.kind==='direct'&&item.kind!=='request')return;if(!toolChanging)openTool({name:functionName(item),description:'',system_id:toolOwner,kind:item.kind,state:'draft',revision:0});chooseToolFunction(item);paint();}
    else if(action==='tool_example'){const example=toolExamples().find(item=>item.id===target.dataset.id);if(!example)return;openTool({name:example.name,description:example.description,kind:example.kind,system_id:toolOwner,state:'draft',revision:0});const matches=exampleMatches(example);if(matches.length===1)chooseToolFunction(matches[0]);else if(matches.length>1)notice='같은 기능이 여러 곳에 연결되어 있습니다. 바꾸기에서 사용할 기능을 골라 주세요.';toolDirty=true;paint();}
    else if(action==='tool_direct'||action==='tool_request'){if(!canDirect()||!toolDraft)return;toolDraft.kind=action==='tool_direct'?'direct':'request';toolDirty=true;paint();}
    else if(action==='tool_reviewer_change'){reviewerChanging=true;paint();}
    else if(action.startsWith('tool_'))await toolAction(action);
  }
  async function toolAction(action){
    if(!callbacks.operationsCommand){error='도구 등록 서비스에 연결하지 못했습니다.';paint();return;}
    const map={tool_save:'tool_save',tool_review:'tool_submit',tool_approve:'tool_review',tool_reject:'tool_review'};
    if(!map[action])return;if(toolSchemaError){error=toolSchemaError;paint();return;}if(action==='tool_review'&&toolSubmitReason()){error=toolSubmitReason();paint();return;}
    const payload=action==='tool_save'?{tool:clone(toolDraft)}:{tool_contract_id:toolDraft?.id || toolId};
    if(['tool_approve','tool_reject'].includes(action)){const answer=await formDialog(action==='tool_approve'?'도구를 확인할까요?':'도구를 반려할까요?',area('review_note','확인 근거 또는 반려 이유','')+(action==='tool_approve'&&toolDraft.kind==='read'?area('review_evidence','Native 조회 실행 검토 근거 · 코드·시험·환경 위치','')+'<p>비밀값을 포함하지 마세요. 새 Native 자동 실행 허용은 기존 관리자 권한을 별도로 확인합니다.</p>':''),'확인');if(!answer)return;payload.review_note=answer.review_note;if(answer.review_evidence)payload.evidence=answer.review_evidence;payload.decision=action==='tool_approve'?'approve':'reject';}
    const context=key(),generation=epoch,session=toolSession,submitted=JSON.stringify(toolDraft),schemaText=toolSchemaText;const result=await command(map[action],payload,{revision:toolDraft?.revision || 0,operations:true});
    if(result&&generation===epoch&&context===key()&&session===toolSession){const saved=result.tool || toolDraft;if(JSON.stringify(toolDraft)!==submitted||toolSchemaText!==schemaText){toolDraft={...toolDraft,id:saved.id,revision:saved.revision,state:saved.state};toolId=saved.id;toolDirty=true;notice='보낸 내용을 저장했습니다. 그 뒤 입력한 변경은 아직 저장되지 않았습니다.';}else{const advanced=toolAdvancedOpen;openTool(saved);toolAdvancedOpen=advanced;}stashTool();paint();}
  }
  function acceptProposal(payload,{chatId}={}){
    capture();if(!canAuthor()||!editor||!chatId||chatId!==selection.chat_id)throw new Error('현재 개인 대화와 연결된 절차 제안만 확인할 수 있습니다.');
    const checked=workAuthoring.proposal(payload,{workflowId:workflowId(),revision,contextId:payload.context_id});
    if(!payload.context_id||payload.definition.id!==editor.id||payload.definition.system_id!==editor.system_id)throw new Error('현재 절차와 다른 제안입니다.');
    if(!legacyAuthoring()&&nodes(checked.definition).some(node=>
      node.shared_tool_id||node.tool_contract_id||node.tool_contract_revision||node.tool_reference||node.execution?.reference||
      (node.inputs||[]).some(field=>field.options_source==='tool'))){
      throw new Error('등록된 API를 작업에 연결하는 제안만 반영할 수 있습니다.');
    }
    pendingProposal={...checked,snapshot:JSON.stringify(editor),revision,context:key(),composerContext:proposalContextKey()};notice='';paint();return {ok:true,preview:true,saved:false};
  }
  function handleEvent(event){if(!host)return {handled:false,preventDefault:false};if(event.type==='click'&&jobMenu&&!event.target.closest?.('.ew-job-menu,.ew-job-menu-button,#ees-work-dialog')){capture();jobMenu='';paint();}if(event.type==='click'&&tryUI.menu&&!event.target.closest?.('#ees-stage-verdict-menu,[data-action="stage_verdict"]')){tryUI.menu='';paint();}if(!event.target.closest?.('#ees-work-designer'))return {handled:false,preventDefault:false};const target=event.target;
    // A key pressed while a name is still being composed (Korean input) belongs to the input method: Esc there ends
    // the composition, and must not close the row and drop the name.
    if(event.type==='keydown'&&(event.isComposing||event.keyCode===229)&&target.closest?.('#ew-stage-editor'))return {handled:false,preventDefault:false};
    if(event.type==='change'&&(target.dataset?.source47!==undefined||target.dataset?.field47!==undefined)&&target.closest?.('.ew-editor-flow')){
      updateApiBoard(target)?.catch(reason=>{error=reason.message;paint();});return {handled:true,preventDefault:false};
    }
    const listEvent=procedureListEvent(event);if(listEvent)return listEvent;
    if(catalogActive()){const result=apiCatalog.handle(event);if(result)return result;}const tryResult=tryEvent(event);if(tryResult)return tryResult;const authoredResult=legacyAuthoring()&&authoredEvent(event);if(authoredResult)return authoredResult;if(['input','change'].includes(event.type)&&target.closest?.('#ew-procedure-info')&&['overview_name','overview_category','overview_description'].includes(target.name)){
      if(canAuthor()&&editor)capture();
      return {handled:true,preventDefault:false};
    }if(definitionFieldEvent(event))return {handled:true,preventDefault:false};if(event.type==='keydown'&&target.id==='ew-procedure-name'&&event.key==='Enter'&&!event.isComposing&&event.keyCode!==229){handleAction('procedure_create',target);return {handled:true,preventDefault:true};}if(event.type==='keydown'&&target.closest?.('[data-author-action=tab]')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){const tabs=Object.keys(authorTabs()),index=tabs.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;handleAction('tab',{dataset:{tab:tabs[next]},keyboard:true});host?.querySelector?.('[data-author-action=tab][data-tab="'+tabs[next]+'"]')?.focus?.();return {handled:true,preventDefault:true};}const jobEvent=jobDetailEvent(event);if(jobEvent)return jobEvent;if(returnedJob&&['click','keydown','input','change'].includes(event.type))clearReturnedJob();if(event.type==='keydown'&&event.key==='Escape'&&target.closest?.('#ew-procedure-create')){handleAction('procedure_cancel',{dataset:{}});return {handled:true,preventDefault:true};}if(event.type==='keydown'&&event.key==='Escape'&&target.closest?.('#ew-stage-editor')){handleAction('inline_cancel',{dataset:{}});return {handled:true,preventDefault:true};}if(event.type==='keydown'&&event.key==='Escape'&&jobMenu&&target.closest?.('.ew-job-menu,.ew-job-menu-button')){const id=jobMenu;jobMenu='';focusAction(nodeMenuAction(id),id);paint();return {handled:true,preventDefault:true};}if(event.type==='keydown'&&event.key==='Escape'&&target.closest?.('#ew-summary-editor')){handleAction('summary_cancel',{dataset:{}});return {handled:true,preventDefault:true};}if(event.type==='keydown'&&event.key==='Escape'&&target.closest?.('.ew-shared-picker')){const picker=target.closest('.ew-shared-picker');picker.open=false;picker.querySelector('summary')?.focus();return {handled:true,preventDefault:true};}if(event.type==='input'||event.type==='change'){if(target.name==='procedure_template'){if(target.checked&&target.value!==procedureChoice&&canAuthor()&&!busy){captureProcedure();procedureChoice=target.value;procedureSession++;stashProcedure();paint();}}else if(['ew-procedure-name','ew-procedure-category','ew-procedure-description'].includes(target.id)){captureProcedure();updateProcedureFooter();reportStartContext();}else if(target.id==='ew-author-search'){search=target.value;paint();}else if(target.id==='ew-shared-picker-search'){sharedPickerSearch=target.value;paint();const picker=host?.querySelector?.('.ew-shared-picker');if(picker)picker.open=true;host?.querySelector?.('#ew-shared-picker-search')?.focus();}else if(target.id==='ew-tool-search'){if(toolSearch!==target.value){toolSearch=target.value;paint();}}else{capture();if(target.closest?.('#ew-stage-editor')){stash();return {handled:true,preventDefault:false};}if(summaryEdit()&&tab==='content'&&target.closest?.('#ew-summary-editor'))return {handled:true,preventDefault:false};if(target.name==='rule_job_id'){ruleNodeId=target.value;stash();paint();}if(['result_block','mode','frequency'].includes(target.name))paint();else if(tab==='tools')updateToolFooter();}return {handled:true,preventDefault:false};}if(event.type==='submit'){capture();if(target.id==='ew-procedure-create')createProcedure();else if(target.id==='ew-stage-editor')applyInline();else if(target.id==='ew-summary-editor'||target.id==='ew-procedure-info')applySummary();else paint();return {handled:true,preventDefault:true};}if(event.type==='click'){const control=target.closest('[data-author-action]');if(control&&!control.disabled){handleAction(control.dataset.authorAction,control).catch(reason=>{error=reason.message;paint();});return {handled:true,preventDefault:true};}}return {handled:false,preventDefault:false};}
  function closePrivateDialogs(){if(tab==='tools'){authoredTargetElement?.eesClose?.();authoredTargetElement=null;authoredWorkflowLoading=false;clearAuthoredEvidenceObserver();authoredModal=null;authoredSession++;authoredTrialPending=false;}}
  function readDraft(){capture();return {definition:clone(editor),revision,dirty};}
  function reset(){workFlowUnmount(host);previewFocus=null;resetProcedureFilters();widthObserver?.disconnect();widthObserver=null;observedHost=null;wide=false;paintedWide=false;legacyListOpen=false;previousLegacyMode=false;apiCatalog.reset();apiJobOrigin=null;procedureInfoOpen=false;authoredTargetElement?.eesClose?.();authoredTargetElement=null;authoredWorkflows=null;authoredWorkflowError='';authoredWorkflowLoading=false;authoredTargetPending=false;clearAuthoredEvidenceObserver();authoredTool=null;authoredDirty=false;authoredView='basic';authoredPart='inputs';authoredCheck=null;authoredChecked='';authoredSession++;authoredPreview=false;authoredImport=false;authoredSearch='';authoredFilter='all';authoredLatest=null;authoredCache.clear();authoredModal=null;authoredSaved=null;authoredTrialValues={};authoredTrialErrors={};authoredEvidence='';authoredTrialPending=false;authoredTrialUncertain=false;toolOwner='';toolOperations=null;toolContextLoading=false;toolSession++;jobPanels.clear();jobArgumentDrafts.clear();jobModePending=false;summaryEdits.clear();sharedToolId='';sharedPickerSearch='';panelPositions.clear();paintedTarget='';clearProposal();ruleNodeId='';validationCheckedAt='';epoch++;readSerial++;writeSerial++;procedureSession++;procedureStarts.clear();pendingProcedureDescriptions.clear();procedureStart=false;procedureChoice='';procedureNames={};procedureDescriptions={};procedureScopes={};blankProcedureCategory='ops';toolDrafts.clear();drafts.clear();requests.clear();formBaselines.clear();state={};selection={};actor='';record=null;editor=null;revision=0;dirty=false;justPublished='';tryView=null;tryReads++;tryWork=null;tryOpening=null;tryPending=null;tryRefused=null;trySaved=null;tryUI=tryUIFor('');tryValues.clear();tryFailures.clear();tryModels.clear();tryWindowKey='';selectedNode='';tab='content';factory='';toolId='';toolDraft=null;toolDirty=false;toolSchemaText='';toolSchemaError='';toolStart=false;toolChanging=false;toolSearch='';reviewerChanging=false;renderedToolSession=-1;toolAdvancedOpen=false;resources={skills:[],available:false};resourcesLoaded=false;resourcesLoading=false;resourcesError='';expandedStage='';inlineEdit=null;returnedJob='';jobMenu='';focusRequest=null;moveAnnouncement='';busy=false;loading=false;error='';notice='';if(host)host.innerHTML='';reportStartContext();}
  function canLeaveForGraphAction(){
    capture();
    return !procedureStart&&!unsaved()&&!toolDirty&&apiCatalog.canOpenGraphTool();
  }
  function openGraphTool(kind,id,version){
    if(tab!=='tools'||!catalogFeature()?.can_manage)return;
    legacyListOpen=false;
    return apiCatalog.openGraphTool(kind,id,version);
  }
  return Object.freeze({openGraphTool,canLeaveForGraphAction,canOpenGraphTool:apiCatalog.canOpenGraphTool,render,handleEvent,reset,setBusy,refreshTry,tryActive,syncHelpState,readDraft,canNavigate:()=>!busy&&!loading&&!apiCatalog.pending(),canAuthor,load,command,acceptProposal,readStartContext,readApiContext,applyApiSuggestion:(value,expected)=>catalogActive()&&apiCatalog.suggest(value,expected),closeStart,closePrivateDialogs,startProcedure:()=>create('blank')});
}
