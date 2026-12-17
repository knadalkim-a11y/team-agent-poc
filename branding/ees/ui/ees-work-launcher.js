/* Authenticated workspace controller. Native owns chat, attachments and models.
 * Display selection is private UI state, never a shared run mutation. */
(() => {
  'use strict';
  if(window.__eesNativeWork)return;
  const {$,clone,esc,button,dialog,closeDialog}=workUI;
  const token=()=>{try{return localStorage.getItem('token') || '';}catch(_){return '';}};
  const blankChatPath=path=>/^\/(?:folders\/[^/]+\/?)?$/.test(String(path || '').split('?')[0]);
  const chatId=()=>{
    const current=screen();
    if(current.native)return current.chatId ?? window.__eesNativeDraftV1?.activeChatId?.() ?? '';
    const match=location.pathname.match(/^\/c\/([^/]+)\/?$/);
    return match?decodeURIComponent(match[1]):'';
  };
  function nativeSkillUses(workflows) {
    const uses = new Map();
    for (const workflow of workflows || []) {
      const definitions = [workflow.published];
      if (workflow.can_manage) definitions.push(workflow.draft);
      for (const definition of definitions) {
        const nodes = definition?.nodes;
        if (!nodes) continue;
        for (const [id, job] of Object.entries(nodes)) {
          if (job?.type !== 'j' || !Array.isArray(job.skills)) continue;
          for (const skillId of job.skills) {
            if (typeof skillId !== 'string' || !skillId) continue;
            const key = JSON.stringify([workflow.id, id, skillId]);
            if (!uses.has(key)) {
              uses.set(key, {system_id: workflow.system_id, workflow: definition.name || workflow.name,
                stage: nodes[job.parent]?.name || '', job: job.name || '', skill_id: skillId});
            }
          }
        }
      }
    }
    return [...uses.values()];
  }
  const source=()=>window.__eesSourceShellV1;
  const screen=()=>source()?.screen?.() || {};
  const available=()=>{const current=screen();return Boolean(token()&&current.active&&!current.native&&(current.workReady ?? current.chatReady));};
  let state=null,identity='',epoch=0,serial=0,busy=false,scheduled=false,error='',commandError='',route='',readyRoute='',refreshTimer=null,uiTimer=null,uiRevision=0,restored=false,initialSelectionPatch=null;
  let savedUIState={},accountGeneration=0;
  let procedureStart=null,nativeCapabilities=null,nativeScope=null,stateKey='',targetLoading=false,scopeLoading=false,evidenceUnavailable=false;
  // stageValueBases keeps, per typed value, the saved value it was typed over: a value someone else saves in between
  // is shown before it is overwritten, as the job screen does with its drafts.
  const workspaceCache=new Map(),stageNotes=new Map(),stageValues=new Map(),stageValueErrors=new Map(),stageValueBases=new Map();
  const pendingInputMessage='업무 도우미 입력 제안을 먼저 반영하거나 버려 주세요.';
  let nativeTicket=null,nativeNavigationBusy=false,pendingNativeAction=null;
  const initialSelection=()=>({mode:'work',tab:'overview',panel_open:true,system_id:'',factory_id:'',workflow_id:'',run_id:'',job_id:'',collapsed:[]});
  let selection=initialSelection(),lastLocalSelection=initialSelection();
  const receipts=new Map(),optionCache=new Map(),chatCreations=new Map(),chatAliases=new Map();let workEpoch=0;let referenceChat='',referenceTimer=null,referenceRead=0,messageReferences=new Map();let uiWrites=Promise.resolve(),optionTimer=null,pendingInputProposal=null,inputProposalApplied=null,reviewTimer=null,reviewSaving=null;
  let apiContextGeneration=0, apiContextSignature="", purposeRequest=null;
  const context=()=>JSON.stringify([epoch,token()===identity,location.pathname,location.search,selection.system_id,selection.factory_id,selection.workflow_id,selection.run_id,selection.job_id]);
  const view=createWorkView({callbacks:{panelWidth:width=>{if(!restored)initialSelectionPatch={...initialSelectionPatch,panel_width:width};selection.panel_width=width;remember(width);}}});
  const designer=createWorkDesigner({callbacks:{command,read,openNative,models:models,askHelp,apiContextChanged:syncApiContext,helpState:()=>source()?.helpState?.(),startContextChanged:value=>{procedureStart=value;if(state&&available()&&chatPrepared())view.sync(snapshot());},openTools:async()=>select({mode:'author',tab:'tools',workflow_id:'',run_id:'',job_id:''}),openWorkflow:async(id,systemId)=>select({...(systemId&&systemId!==selection.system_id?{system_id:systemId,factory_id:''}:{}),workflow_id:id,run_id:'',job_id:'',mode:'author',tab:'overview'}),changed:refresh,navigate:(mode,patch={})=>select({mode,...patch}),operationsRead,operationsCommand,tryRead:async body=>{const at=context();const result=await api('workspace/try',body);return at===context()?result:null;},tryCommand:(path,body)=>sendCommand(path,body,{quiet:true}),options:async body=>{const at=context();const result=await api('workspace/options',body);if(at!==context())throw new Error('작업 위치가 바뀌어 선택 목록을 적용하지 않았습니다.');return result;},resources:async()=>{const at=context();const result=await api('resources');return at===context()?result:null;}}});
  function currentApiContext(){
    if(selection.mode!=='author'||selection.tab!=='tools'||nativePage()||nativeReturnPreview()||targetLoading||evidenceUnavailable)return null;
    return designer.readApiContext?.() || null;
  }
  function syncApiContext(){
    const value=currentApiContext(), signature=JSON.stringify([actor(),value]);
    if(apiContextSignature!==signature){apiContextSignature=signature;apiContextGeneration++;purposeRequest=null;}
    if(state&&available()&&chatPrepared())view.sync(snapshot());
  }
  function apiAssistantState(){
    const value=currentApiContext();
    if(!value||!available()||!chatPrepared())return null;
    const edit=['API 명세 등록','API 명세 편집'].includes(value.screen);
    const questions=edit?(value.screen==='API 명세 등록'?['등록 항목 확인','작성 중인 요청 요약','용도 설명 제안']:['현재 요청 · 응답 요약','용도 설명 제안']):[];
    return {questions,requestId:purposeRequest?.id || '',screen:value.screen};
  }
  function helpContextId(){return currentApiContext()?context()+'#api-'+apiContextGeneration:context();}
  function draftDescription(value){
    // Describe the open form only. Omit hosts, query values, headers, raw examples and credentials.
    return {name:value.draftName,service:value.service,method:value.method,path:value.path,
      purpose:value.purpose,inputs:value.inputs,fields:value.fields};
  }
  async function askApiQuestion(label){
    const ui=apiAssistantState(),value=currentApiContext();
    if(!ui?.questions.includes(label)||!value)return;
    const purpose=label==='용도 설명 제안';
    const target=JSON.stringify(value);
    const request=purpose?{id:workUI.newId(),target,actor:actor(),generation:apiContextGeneration}:null;
    if(request){purposeRequest=request;view.sync(snapshot());}
    const question=(purpose?'이 API의 업무 용도를 한 문장으로 제안해 주세요. 답에는 반영할 문장만 써 주세요.':label+'을 해 주세요.')+
      '\n현재 양식의 참고 데이터: '+JSON.stringify(draftDescription(value));
    let sent=false;
    try{
      sent=await askHelp(question,{...value,term_id:'api_specification',api_draft_request:request?.id});
    }finally{
      if(request&&purposeRequest===request&&(!sent||!available()||JSON.stringify(currentApiContext())!==target)){
        purposeRequest=null;view.sync(snapshot());
      }
    }
  }
  function applyApiPurpose(requestId,text){
    const value=currentApiContext(),current=purposeRequest;
    if(!value||!current||current.id!==requestId||actor()!==current.actor||current.generation!==apiContextGeneration||
       current.target!==JSON.stringify(value)||typeof text!=='string'||!text.trim()||text.trim().length>1000)return false;
    if(!designer.applyApiSuggestion?.({purpose:text.trim()},value))return false;
    purposeRequest=null;view.sync(snapshot());return true;
  }
  const capabilities=()=>nativeCapabilities ?? state?.capabilities;
  const nativeReturnPreview=()=>pendingNativeAction?.patch&&!pendingNativeAction.same&&pendingNativeAction.auth===token()&&pendingNativeAction.actor===actor()&&(nativePage()||pendingNativeAction.path===location.pathname+location.search)?navigationPatch(pendingNativeAction.dataset):null;
  function currentReferenceLabel(){
    const ref=reference();
    if(ref.kind==='help')return [ref.screen,ref.title].filter(Boolean).join(' · ') || (selection.tab==='tools'?'도구':'업무 절차');
    if(ref.kind!=='workspace')return '';
    const definition=workOperationDefinition(state || {});
    const workflow=definition?.name || state?.run?.workflow_name || state?.workflow?.name || '';
    const job=definition?.nodes?.[ref.job_id]?.name;
    return [workflow,job,ref.reference_kind==='historical'?'실행 기록':''].filter(Boolean).join(' / ');
  }
  const snapshot=()=>{const destination=nativeReturnPreview();return {state:state?{...state,input_proposal:pendingInputProposal?{values:pendingInputProposal.values,warnings:pendingInputProposal.warnings}:null,input_proposal_applied:inputProposalApplied}:null,native_capabilities:nativeCapabilities,native_scope:nativeScope,target_loading:targetLoading||Boolean(destination),scope_loading:scopeLoading,evidence_unavailable:evidenceUnavailable,selection:{...clone(selection),stage_notes:Object.fromEntries(stageNotes),stage_values:Object.fromEntries(stageValues),stage_value_errors:Object.fromEntries(stageValueErrors),...(destination?{mode:destination.mode,tab:destination.tab}:{}),chat_id:chatId()},chat_reference_label:currentReferenceLabel(),api_assistant:apiAssistantState(),native_return_pending:Boolean(destination),native_shell:nativePage()&&!destination,native_id:nativePage()&&!destination?(workNativeTargets.find(item=>location.pathname===item.path||location.pathname.startsWith(item.path+'/'))?.id || (adminNativePage()?'admin':'native')):'',busy,error:error || commandError,procedure_start:destination?null:procedureStart};};
  // The last successful workspace remains visible during route validation.
  // References and queued actions still wait for the current route and Chat.
  const chatPrepared=()=>screen().chatReady && readyRoute===route&&(!route||route===location.pathname+location.search+'#chat')&&(!nativeTicket||nativeTicket.phase==='leaving');
  function render(){bindHosts();const value=snapshot();view.render(value);positionStageMenu();if(available()&&!value.target_loading&&!evidenceUnavailable&&!(scopeLoading&&error)&&state&&selection.mode==='author'&&workCanCreate(capabilities()))designer.render({state:{...state,capabilities:capabilities()},scope_loading:scopeLoading,selection:{...clone(selection),chat_id:chatId()},host:view.authoringHost()});}
  function setBusy(value){busy=value;view.setBusy(value);designer.setBusy?.(value);if(value){clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,250);}}
  const adminNativePage=()=>Boolean(screen().admin);
  const nativePage=()=>Boolean(screen().native);
  const chatKeptInMemory=()=>Boolean(screen().temporary || screen().readOnly);
  const shellAvailable=()=>Boolean(token()&&screen().active&&nativePage());
  const screenAvailable=()=>available()||shellAvailable();
  const actor=()=>capabilities()?.actor_id || '';
  const nativeTicketIdentity=ticket=>ticket&&ticket===nativeTicket&&ticket.auth===token()&&ticket.auth===identity;
  const nativeTicketCurrent=ticket=>nativeTicketIdentity(ticket)&&Boolean(actor())&&ticket.actor===actor();
  function clearNativeTicket(){nativeTicket=null;}
  function nativeAnchor(path){return source()?.navigate?.(path);}
  async function openNative(id){
    const target=workNativeTargets.find(item=>item.id===id);
    if(!screenAvailable()||!actor()||!target||!workNativeAllowed(capabilities(),id))return;
    if(busy||helpWriting||reviewSaving||nativeNavigationBusy||designer.canNavigate?.()===false)throw new Error('저장 또는 화면 준비가 끝난 뒤 다시 열어 주세요. 작성 중인 내용은 유지됩니다.');
    if(nativePage()){
      if(nativeTicketCurrent(nativeTicket)){nativeTicket.target=id;nativeTicket.adminSeen=false;nativeTicket.phase='native';}
      nativeAnchor(target.path);return;
    }
    const bridge=window.__eesNativeDraftV1,at=context(),auth=token(),owner=actor();
    const persistentDraft=!chatKeptInMemory();
    if(persistentDraft){
      if(bridge?.persistent!==true||!bridge.ready?.()||typeof bridge.flush!=='function')throw new Error('대화 입력창을 준비한 뒤 다시 열어 주세요. 작성 중인 내용은 유지됩니다.');
      const draft=bridge.read();
      if(!draft||typeof draft!=='object'||Array.isArray(draft))throw new Error('작성 중인 대화 내용을 확인하지 못했습니다. 현재 화면에서 다시 시도해 주세요.');
    }
    view.capture();designer.readDraft?.();workUI.closeHelp({restoreFocus:false});
    const navigationOperation={};nativeNavigationBusy=navigationOperation;
    try{
      if(persistentDraft&&await bridge.flush()===false)throw new Error('작성 중인 대화를 보존하지 못했습니다. 현재 화면에서 다시 시도해 주세요.');
      if(at!==context()||auth!==token()||owner!==actor()||bridge!==window.__eesNativeDraftV1||(persistentDraft&&!bridge.ready()))return;
      designer.readDraft?.();view.capture();
      // The Native flush owns persistence. The return ticket and authoring
      // drafts stay in this document only; no token or new draft store is written.
      nativeTicket={auth,actor:owner,boundary:chatBoundary(),path:location.pathname+location.search,target:id,name:target.name,phase:'leaving',adminSeen:false};
      nativeAnchor(target.path);
    }finally{if(nativeNavigationBusy===navigationOperation)nativeNavigationBusy=false;}
  }
  function navigationPatch(dataset){
    const action=dataset.action;
    if(action==='mode')return ['work','author'].includes(dataset.mode)&&(dataset.mode!=='author'||workCanWorkspace(capabilities()))?{mode:dataset.mode,tab:'overview',...(dataset.mode==='work'?{job_id:'',stage_id:'',stage_overview:false,...(selection.mode==='author'?{run_id:'',stage_tab:'work'}:{})}:{})}:null;
    if(action==='procedures'||action==='tools')return workCanCreate(capabilities())?{mode:'author',tab:action==='tools'?'tools':'overview',workflow_id:'',run_id:'',job_id:''}:null;
    if(action==='records')return {mode:'work',tab:action,panel_open:true,workflow_id:'',run_id:'',job_id:'',records_workflow:''};
    if(action==='chats')return {mode:'work',tab:'chats'};
    return null;
  }
  async function returnFromNative(target){
    if(!shellAvailable()||!actor())return;
    const ticket=nativeTicketCurrent(nativeTicket)?nativeTicket:null;
    // A menu click returns through Native's route, then applies its destination.
    // Keep the exact unsaved editor when it is the section the user left.
    const action=target.dataset.action;
    const same=ticket&&(action==='mode'&&target.dataset.mode===selection.mode||
      action==='procedures'&&selection.mode==='author'&&selection.tab!=='tools'||
      action==='tools'&&selection.mode==='author'&&selection.tab==='tools');
    const returnPath=source()?.returnChatPath?.(ticket?.path || '/') ?? ticket?.path ?? '/';
    if(ticket)ticket.path=returnPath;
    pendingNativeAction={auth:token(),actor:actor(),path:returnPath,dataset:{...target.dataset},patch:navigationPatch(target.dataset),same};
    // Prepare the hidden EES panel before Native reveals it. Keep run/job keys
    // until select's review-save guard finishes; only the destination is shown.
    if(!same&&pendingNativeAction.patch)render();
    source()?.closeSettings?.();
    if(ticket)ticket.phase='returning';
    const pending=pendingNativeAction;
    try{await nativeAnchor(returnPath);}
    catch(_){
      if(pendingNativeAction!==pending||pending.auth!==token()||pending.actor!==actor()||!nativePage())return;
      pendingNativeAction=null;
      if(nativeTicket===ticket&&ticket)ticket.phase='native';
      error='화면으로 돌아가지 못했습니다. 현재 화면에서 메뉴를 다시 눌러 주세요.';render();
    }
  }
  async function resumeNativeAction(){
    const pending=pendingNativeAction;
    if(!pending||pending.running||!available()||readyRoute!==route||(!chatKeptInMemory()&&!chatPrepared())||nativeTicket)return;
    if(pending.auth!==token()||pending.actor!==actor()||pending.path!==location.pathname+location.search||pending.same){pendingNativeAction=null;return;}
    if(pending.applied){if(readyRoute!==route)return;pendingNativeAction=null;render();return;}
    pending.running=true;
    try{
      if(pending.patch){
        const validate=()=>pendingNativeAction===pending&&pending.auth===token()&&pending.actor===actor()&&pending.path===location.pathname+location.search&&Boolean(navigationPatch(pending.dataset));
        const patch=navigationPatch(pending.dataset);if(patch)await select(patch,{fetch:pending.dataset.action!=='chats',validate});
      }else await handleClick({dataset:pending.dataset});
    }
    finally{if(pendingNativeAction===pending){pendingNativeAction=null;render();}}
  }
  function applyNativeDestination(){
    const pending=pendingNativeAction;
    if(!pending||pending.same||pending.running||!available()||nativeTicket||pending.auth!==token()||pending.actor!==actor()||pending.path!==location.pathname+location.search)return;
    const patch=navigationPatch(pending.dataset);
    if(!patch)return;
    // Dirty reviews use the existing guarded select path after validation.
    if(state?.run?.definition?.nodes?.[selection.job_id]?.result_block==='ai_review'&&view.readReview?.().dirty)return;
    workUI.closeHelp({restoreFocus:false});designer.closeStart?.();procedureStart=null;view.capture();
    commitSelection(patch);pending.applied=true; // Keep the placeholder until fresh workspace and operations access succeed.
  }
  function resumeNativeView(ticket){
    if(!nativeTicketCurrent(ticket)||location.pathname+location.search!==ticket.path)return;
    const bridge=window.__eesNativeDraftV1;
    // Source retains the same Chat instance. Flush only supports Native reload
    // recovery; menu round trips never reimport or reconstruct its draft.
    if(!available()||(!chatKeptInMemory()&&(bridge?.persistent!==true||!bridge.ready?.())))return;
    clearNativeTicket();
  }
  function syncNativeReturn(){
    const ticket=nativeTicket;
    if(!ticket)return;
    if(!nativeTicketIdentity(ticket)||actor()&&ticket.actor!==actor()){clearNativeTicket();return;}
    // A failed capability read is not an identity change. Keep the private
    // ticket, but do not use it until the current actor is confirmed again.
    if(!actor())return;
    if(nativePage()){
      if(ticket.phase==='leaving')ticket.phase='native';
      if(adminNativePage())ticket.adminSeen=true;
      return;
    }
    if(ticket.adminSeen&&ticket.phase!=='returning'){
      ticket.phase='returning';
      ticket.path=source()?.returnChatPath?.(ticket.path) ?? ticket.path;
      nativeAnchor(ticket.path);
      return;
    }
    if(location.pathname+location.search!==ticket.path){clearNativeTicket();return;}
    if(ticket.phase==='leaving')return;
    if(ticket.phase==='native')ticket.phase='returning'; // Browser Back is also an explicit return.
    // The same SPA document kept private selection and designer state. Avoid
    // select(), whose normal work navigation deliberately closes the C starter.
    resumeNativeView(ticket);
  }
  async function api(path,body,signal){
    const bridge=source();
    if(typeof bridge?.request!=='function')throw new Error('업무 화면 연결을 준비한 뒤 다시 시도해 주세요.');
    return bridge.request(path,body,signal);
  }
  async function operationsRead(query={}){const at=context();const result=await api('operations?'+new URLSearchParams(query));return at===context()?result:null;}
  async function operationsCommand(body){return sendCommand('operations',body);}
  let helpWriting=null;
  function syncHelpState(){workUI.syncHelpState?.();designer.syncHelpState?.();}
  async function askHelp(question,visible={}){
    const bridge=source(),at=helpContextId(),auth=token();
    if(helpWriting||bridge?.helpState?.()?.busy)throw new Error('앞선 답변을 마친 뒤 질문을 보내 주세요.');
    if(typeof question!=='string'||!question.trim()||question.length>8000)throw new Error('대화에 보낼 질문을 확인해 주세요.');
    if(!available()||!chatPrepared()||nativeReturnPreview()||typeof bridge?.askHelp!=='function')throw new Error('업무 도우미 연결을 준비한 뒤 다시 시도해 주세요. 작성 중인 내용은 그대로입니다.');
    const reference={kind:'help',system_id:selection.system_id || '',context_id:at};
    for(const [name,value,limit] of [['screen',visible.screen,200],['term_id',visible.term_id,100],['api_draft_request',visible.api_draft_request,40],['title',visible.title ?? visible.draftName,200]]){
      if(value===undefined||value==='')continue;
      if(typeof value!=='string'||value.length>limit)throw new Error('질문의 참고 정보를 확인해 주세요.');
      reference[name]=value;
    }
    if(auth!==token()||at!==helpContextId()||bridge!==source())return false;
    const operation={};helpWriting=operation;
    try{
      // Source Chat owns one real send. Never read, replace or restore the live
      // composer; its text, attachments and selected assets stay untouched.
      const result=await bridge.askHelp({question:question.trim(),reference:Object.freeze(reference)});
      if(auth!==token()||at!==helpContextId()||bridge!==source())return false;
      if(result?.accepted===false)return false; // Source already owns the one-line notice.
      if(result?.accepted!==true)throw new Error('질문을 보내지 못했습니다. 업무 도우미 연결을 확인해 주세요.');
      return true;
    }finally{if(helpWriting===operation)helpWriting=null;syncHelpState();}
  }
  async function read(query={}){const at=context();const result=await api('workspace?'+new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined&&value!==null)));if(at!==context())return null;return result;}
  function normalized(result){
    const next=clone(result),workflow=next.workflow;
    const rank={failed:0,missed:1,running:2,succeeded:3};for(const workflow of next.workflows || []){const candidates=(next.operations?.automatic_statuses || []).filter(item=>item.workflow_id===workflow.id&&(!selection.factory_id||item.factory_id===selection.factory_id)).sort((a,b)=>rank[a.status]-rank[b.status]);if(candidates.length)workflow.last_auto_status=candidates[0].status;}
    if(workflow){workflow.definition=workflow.published?.definition || workflow.published || workflow.definition || workflow.draft;workflow.name=workflow.name || workflow.draft?.name;}
    const settings=next.settings || workflow?.settings || [];
    if(Array.isArray(settings)){
      const factoryId=next.run?.factory_id ?? selection.factory_id,common=settings.find(item=>!item.factory_id),specific=settings.find(item=>item.factory_id===factoryId);
      next.settings={values:{...(common?.values || {}),...(specific?.values || {})},base_values:common?.values || {},overrides:specific?.values || {},revision:specific?.revision || 0,factory_id:factoryId};
    }
    if(next.run)workNormalizeRun(next.run,next.operations);
    return next;
  }
  const workspaceKey=()=>JSON.stringify([selection.system_id || '',selection.factory_id || '',selection.workflow_id || '',selection.run_id || '']);
  function cacheWorkspace(){
    if(!state||targetLoading||scopeLoading||evidenceUnavailable||!stateKey)return;
    workspaceCache.delete(stateKey);workspaceCache.set(stateKey,state);
    // Private snapshots live only in this authenticated document. Retain each
    // visited target until account changes or access failures discard them.
  }
  function changeWorkspace(previous){
    const key=workspaceKey();if(key===stateKey)return;
    const cached=workspaceCache.get(key);stateKey=key;
    if(cached){state=cached;targetLoading=false;scopeLoading=false;return;}
    const sameScope=previous.system_id===selection.system_id&&previous.factory_id===selection.factory_id;
    // A list is known after any successful target read in that exact scope.
    // Keep its received rows when returning without the old selected target.
    const scopeKey=JSON.stringify([selection.system_id || '',selection.factory_id || '']);
    const received=!sameScope&&[...workspaceCache].reverse().find(([key])=>JSON.stringify(JSON.parse(key).slice(0,2))===scopeKey)?.[1];
    // Operations' requests and scope_runs belong to one run; the other
    // received values describe this actor/system's tools, models and schedules.
    const operations=received?{...received.operations,requests:[],scope_runs:[]}:{};
    if(state||received)state={...(received || state),workflow:null,run:null,settings:{values:{},revision:0},legacy:null,operations,...(!sameScope&&!received?{workflows:[],runs:[]}: {})};
    if(!sameScope)scopeLoading=!received;
    targetLoading=Boolean(selection.workflow_id||selection.run_id);
  }
  function invalidateWorkspace(){
    workspaceCache.clear();state=null;stateKey='';targetLoading=false;scopeLoading=false;pendingInputProposal=null;inputProposalApplied=null;optionCache.clear();
    view.reset();designer.reset();
  }
  function acceptWorkspace(next){
    const previous=state;
    if(previous&&JSON.stringify(previous.capabilities)!==JSON.stringify(next.capabilities))workspaceCache.clear();
    // Unchanged sections retain their identity; renderers can update a changed
    // section without remounting unrelated menus, forms or their scroll areas.
    if(previous)for(const key of Object.keys(next))if(JSON.stringify(previous[key])===JSON.stringify(next[key]))next[key]=previous[key];
    if(inputProposalApplied&&next.run?.id===selection.run_id){
      for(const [key,value] of Object.entries(inputProposalApplied.values))if(workValuesEqual(value,next.run.inputs?.[key]))delete inputProposalApplied.values[key];
      if(!Object.keys(inputProposalApplied.values).length)inputProposalApplied=null;
    }
    state=next;stateKey=workspaceKey();targetLoading=false;scopeLoading=false;evidenceUnavailable=false;nativeCapabilities=null;cacheWorkspace();
  }
  const accessFailure=failure=>[401,403,404].includes(failure.status)||['auth_required','unauthorized','scope_forbidden','run_forbidden','access_denied','workflow_manage_forbidden','admin_required','workflow_not_found','run_not_found'].includes(failure.code);
  async function workspaceOperations(workspace){
    const authoring=workspace.confluence_guide===true&&selection.mode==='author';
    const catalogOnly=authoring&&selection.tab==='tools';
    const path=catalogOnly?'api-catalog':'operations?'+new URLSearchParams({system_id:selection.system_id,run_id:selection.run_id});
    try{
      return await api(path);
    }catch(failure){
      if(accessFailure(failure))throw failure;
      // Procedure editors still need API bindings if execution or model state is unavailable.
      if(authoring&&!catalogOnly){
        try{
          const {api_catalog}=await api('api-catalog');
          return {api_catalog,error:failure.message};
        }catch(catalogFailure){
          if(accessFailure(catalogFailure))throw catalogFailure;
        }
      }
      return {error:failure.message};
    }
  }
  async function refresh(){
    if(!screenAvailable())return null;clearTimeout(refreshTimer);const at=context(),n=++serial;
    try{
      // Native navigation needs current capabilities, not a possibly revoked
      // EES run. The normal chat path validates the saved selection on return.
      const result=await api('workspace?'+new URLSearchParams(nativePage()?{}:{system_id:selection.system_id,factory_id:selection.factory_id,workflow_id:selection.workflow_id,run_id:selection.run_id}));
      if(at!==context()||n!==serial||!screenAvailable())return null;
      const previousActor=state?.capabilities?.actor_id || nativeCapabilities?.actor_id;
      if(previousActor&&result.capabilities?.actor_id&&previousActor!==result.capabilities.actor_id){reset();nativeCapabilities=result.capabilities;return refresh();}
      observeSavedUI(result.ui_state);
      if(!restored){
        restored=true;
        const saved=savedUIState.selection || {},explicit=initialSelectionPatch;
        initialSelectionPatch=null;
        const retired=saved.tab==='active_runs'?{tab:'overview',stage_tab:'work',run_id:'',job_id:''}:['my_work','workspace_admin'].includes(saved.tab)?{tab:'overview',workflow_id:'',run_id:'',job_id:'',stage_id:'',stage_overview:false}:{};
        lastLocalSelection={...initialSelection(),...clone(saved),...retired};
        if(!lastLocalSelection.system_id)lastLocalSelection.system_id=result.systems?.[0]?.id || result.systems?.[0] || '';
        selection={...selection,...saved,...retired,...explicit,stage_open:null};
        if(!selection.system_id)selection.system_id=result.systems?.[0]?.id || result.systems?.[0] || '';
        if(explicit){
          const chat=chatPreferences(explicit);
          if(Object.keys(chat).length)saveChatPreferences(chat);
          if(Object.keys(explicit).some(key=>!(key in chat)))remember(explicit.panel_width ?? null);
        }
        // Use the first verified identity. Loading a previously selected draft
        // or run can be slow and must not gate entry to the new workspace.
        if(available()&&!actor())nativeCapabilities=result.capabilities;
        showLanding();
        if(at!==context())return refresh();
      }
      if(nativePage()){nativeCapabilities=result.capabilities || {};nativeScope={systems:result.systems || [],factories:result.factories || [],scope_options:result.scope_options,skill_uses:nativeSkillUses(result.workflows)};error='';render();refreshTimer=setTimeout(refresh,30000);return state;}
      // Drafts remain available to authors, but a saved operations selection
      // must not reopen one. Existing runs keep their own published snapshot.
      if((selection.mode!=='author'||!workCanWorkspace(result.capabilities))&&selection.workflow_id&&!selection.run_id&&result.workflow?.id===selection.workflow_id&&result.workflow.published_version==null){
        return select({workflow_id:'',run_id:'',job_id:'',tab:['overview','start','run_details','current'].includes(selection.tab)?'overview':selection.tab});
      }
      if(!graphWindow&&selection.mode==='author'&&selection.tab!=='tools'&&result.initial_procedures_ready===false&&(result.capabilities?.managed_systems || []).includes(selection.system_id)){
        await command({action:'initialize_procedures',system_id:selection.system_id,expected_revision:0});
        if(at!==context()||n!==serial||!screenAvailable())return null;
        return refresh();
      }
      const operations=await workspaceOperations(result);
      if(at!==context()||n!==serial)return null;
      let legacy;if(selection.tab==='records'){try{legacy=await api('legacy');}catch(failure){legacy={error:failure.message};}if(at!==context()||n!==serial)return null;}acceptWorkspace(normalized({...result,operations,legacy}));pinStageOpen();if(selection.mode==='author'&&!workCanWorkspace(state.capabilities)){selection={...selection,mode:'work',tab:'overview'};}error='';readyRoute=route;syncNativeReturn();render();loadOptions();
      if(selection.mode==='author')designer.refreshTry?.();
      showLanding();
      const active=Object.values(state.run?.jobs || {}).some(job=>job.status==='running')||(state.operations?.scope_runs || []).some(scope=>['queued','running'].includes(scope.status))||(state.operations?.requests || []).some(request=>['requested','accepted','running','reported_complete'].includes(request.state))||selection.mode==='author'&&Boolean(designer.tryActive?.());refreshTimer=setTimeout(refresh,active||busy?2500:30000);
      return state;
    }catch(failure){if(at!==context()||n!==serial)return null;error=failure.message;if(!nativePage()&&pendingNativeAction?.applied){pendingNativeAction=null;invalidateWorkspace();}if(nativePage()){nativeCapabilities={};nativeScope=null;}if(accessFailure(failure)){invalidateWorkspace();nativeCapabilities={};nativeScope=null;}
      else if(!nativePage()&&(selection.mode!=='author'||['history','records','historical_reference'].includes(selection.tab))){
        // Previously displayed attempts and their private inputs require a
        // successful current lookup. Preserve editor drafts and navigation,
        // but never expose old results after a failed work-state read.
        evidenceUnavailable=true;workspaceCache.delete(stateKey);
        if(state?.run?.id)for(const [key,value] of workspaceCache)if(value.run?.id===state.run.id)workspaceCache.delete(key);
      }targetLoading=false;render();return null;}
  }
  function revisionFor(action){if(['save_draft','validate_workflow','publish_workflow','unpublish_workflow','start_run','run_start'].includes(action))return state?.workflow?.revision || 0;if(action==='save_settings')return state?.settings?.revision || 0;if(action==='save_ui')return uiRevision;return state?.run?.revision || 0;}
  async function command(body){return sendCommand('workspace/command',body);}
  async function sendCommand(path,body,{quiet=false}={}){
    if(!available())throw new Error('로그인을 확인해 주세요.');
    const at=context(),auth=token(),payload={...body,expected_revision:body.expected_revision ?? revisionFor(body.action)};
    // Connection secrets and one-time confirmation tokens must never become receipt keys.
    const privateConnection=path==='operations'&&['tool_draft_connection_save','request_dispatch'].includes(payload.action);
    if(privateConnection&&!payload.request_id)payload.request_id=workUI.newId();
    const key=privateConnection?path+':'+payload.action+':'+payload.request_id:path+JSON.stringify(payload);if(!payload.request_id)payload.request_id=receipts.get(key) || workUI.newId();receipts.set(key,payload.request_id);
    let result;
    try{result=await api(path,payload);receipts.delete(key);}
    catch(failure){if(failure.status&&failure.status<500)receipts.delete(key);if(!quiet&&auth===token()&&at===context()){commandError=failure.message;render();}throw failure;}
    if(auth!==token()||at!==context())return null;
    if(!quiet)commandError='';return result;
  }
  function observeSavedUI(value){
    if(value && Number.isInteger(value.revision) && value.revision>=uiRevision){
      uiRevision=value.revision;
      savedUIState=value.state || {};
    }
  }
  function chatPreferences(values){
    const result={};
    if(typeof values.chat_open==='boolean')result.chat_open=values.chat_open;
    if(Number.isFinite(values.chat_width))result.chat_width=Math.max(420,Math.min(720,Math.round(values.chat_width)));
    return result;
  }
  // Chat display changes share the existing private revision queue with
  // work edits. Only the explicitly changed display field(s) are written.
  function saveChatPreferences(patch){
    const auth=token(),owner=actor(),generation=accountGeneration;
    const current=()=>Boolean(generation===accountGeneration && auth && auth===token() && identity===auth && (!owner||owner===actor()) && screenAvailable());
    const write=async()=>{
      for(let attempt=0;attempt<2 && current();attempt++){
        const next={...savedUIState,selection:{...savedUIState.selection,...patch}};
        try{
          const result=await api('workspace/command',{action:'save_ui',expected_revision:uiRevision,request_id:workUI.newId(),state:next});
          if(current()){
            observeSavedUI({state:next,revision:result.ui_state?.revision ?? result.revision ?? uiRevision+1});
            if(commandError.startsWith('대화 표시 설정을 저장하지 못했습니다.')){commandError='';view.sync(snapshot());}
          }
          return;
        }catch(failure){
          if(failure.code!=='revision_conflict'||attempt)throw failure;
          if(!current())return;
          const latest=await api('workspace?');
          if(current())observeSavedUI(latest.ui_state);
        }
      }
    };
    uiWrites=uiWrites.catch(()=>{}).then(write).catch(failure=>{
      if(current()){commandError='대화 표시 설정을 저장하지 못했습니다. '+failure.message;view.sync(snapshot());}
    });
    return uiWrites;
  }
  function setChatPreference(patch){
    if(!screenAvailable() || Object.entries(patch).every(([key,value])=>selection[key]===value))return;
    selection={...selection,...patch};
    view.sync(snapshot());
    if(!restored){initialSelectionPatch={...initialSelectionPatch,...patch};return;}
    return saveChatPreferences(patch);
  }
  // Compare to this tab's last local edit, not the most recent server read.
  // A refreshed revision may contain drafts from another tab. Keep those
  // fields and merge independent edits inside the per-job draft dictionaries.
  function mergeLocalUI(previous,local,stored,draft=false){
    const next={...stored};
    const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    for(const key of new Set([...Object.keys(previous),...Object.keys(local)])){
      const before=previous[key],after=local[key],latest=stored[key];
      if(same(before,after))continue;
      const protect=draft || ['start_inputs','verdict_drafts','request_reasons'].includes(key);
      if(object(after) && (before===undefined||object(before)) && (latest===undefined||object(latest))){
        next[key]=mergeLocalUI(before || {},after,latest || {},protect);
      }else{
        if(protect && !same(before,latest) && !same(after,latest))throw new Error('다른 창에서 같은 초안을 변경했습니다.');
        if(after===undefined)delete next[key];else next[key]=after;
      }
    }
    return next;
  }
  function remember(panelWidth=null){
    delete selection.start_groups;
    clearTimeout(uiTimer);const at=context(),auth=token(),generation=accountGeneration,saved=clone(selection);
    const sameAccount=()=>generation===accountGeneration && auth===token();
    uiTimer=setTimeout(()=>{uiWrites=uiWrites.catch(()=>{}).then(async()=>{
      if(at!==context()||!sameAccount()||!available())return;
      try{
        // A queued work edit must not roll back subsequent display changes.
        const {chat_open,chat_width,show_active_runs,flow50,...workSelection}=saved;
        const {chat_open:priorOpen,chat_width:priorWidth,flow50:priorFlow,...previous}=lastLocalSelection;
        let next={...savedUIState,selection:mergeLocalUI(previous,workSelection,savedUIState.selection || {})},result;
        let widthOnly=false;
        if(JSON.stringify(next).length>39000)throw new Error('개인 초안 저장 범위를 초과했습니다. 현재 판정 선택을 확정한 뒤 다시 시도해 주세요.');
        try{result=await api('workspace/command',{action:'save_ui',expected_revision:uiRevision,request_id:workUI.newId(),state:next});}
      catch(failure){
        if(failure.code!=='revision_conflict'||panelWidth===null)throw failure;
        if(!sameAccount()||at!==context()||!available())return;
        const current=await api('workspace?');if(!sameAccount()||at!==context()||!available())return;
        observeSavedUI(current.ui_state);const stored=savedUIState,revision=uiRevision;
        // A concurrent tab's private drafts stay intact. Only the explicit
        // width preference is merged once, never a shared business command.
        widthOnly=true;next={...stored,selection:{...(stored.selection || {}),panel_width:panelWidth}};delete next.selection.start_groups;
        result=await api('workspace/command',{action:'save_ui',expected_revision:revision,request_id:workUI.newId(),state:next});
      }if(sameAccount()){lastLocalSelection=widthOnly?{...lastLocalSelection,panel_width:panelWidth}:workSelection;observeSavedUI({state:next,revision:result.ui_state?.revision ?? result.revision ?? uiRevision+1});if(commandError.startsWith('작성한 선택의 자동 저장 실패')){commandError='';render();}}}
      catch(failure){if(sameAccount()&&at===context()&&(panelWidth!==null||Object.keys(saved.verdict_drafts || {}).length||Object.keys(saved.start_inputs || {}).length||Object.keys(saved.request_reasons || {}).length)){commandError='작성한 선택의 자동 저장 실패 · '+failure.message+' 화면의 값은 보존했습니다. 저장을 다시 시도해 주세요.';render();}}
    });},400);
  }
  async function setPanelOpen(open){
    if((selection.panel_open!==false)===open)return state;
    // Visibility does not change the selected work, help context or chat epoch.
    if(!open){workUI.closeHelp({restoreFocus:false});designer.closePrivateDialogs?.();}
    view.capture();designer.readDraft?.();
    if(!restored)initialSelectionPatch={...initialSelectionPatch,panel_open:open};
    selection={...selection,panel_open:open};remember();render();
    await source()?.focusPanel?.(open);
    if(open)loadOptions();
    return state;
  }
  function commitSelection(patch){
    designer.closePrivateDialogs?.();
    if(pendingNativeAction?.applied)pendingNativeAction=null;clearTimeout(reviewTimer);
    const previous={...selection},before=context(),next={...selection,chat_reference:null,...patch};
    delete next.show_active_runs;
    const reopen=patch.workflow_id&&patch.tab==='overview'&&patch.run_id==='';
    if(reopen||['system_id','factory_id','workflow_id','run_id'].some(key=>previous[key]!==next[key]))Object.assign(next,{start_stage_id:previous.workflow_id===next.workflow_id&&previous.system_id===next.system_id&&next.tab==='start'?previous.start_stage_id || '':'',stage_id:'',stage_overview:false,stage_tab:'work',stage_open:null,stage_evidence:[],stage_record:[],stage_tool:'',stage_attempts:{},stage_verdict_job:'',flow50:undefined});
    const sameInputTarget=token()===identity&&previous.run_id&&previous.job_id&&
      ['mode','system_id','factory_id','workflow_id','run_id','job_id'].every(key=>previous[key]===next[key])&&
      Object.keys(patch).every(key=>key==='tab'||JSON.stringify(patch[key])===JSON.stringify(previous[key]));
    if(state&&!stateKey)stateKey=workspaceKey();cacheWorkspace();
    if(!restored)initialSelectionPatch={...initialSelectionPatch,chat_reference:null,...patch};
    selection=next;changeWorkspace(previous);
    // A publication or its active runs may have changed while another procedure was open.
    if(reopen&&next.mode==='work')targetLoading=true;
    // Record previews contain historical inputs. Reauthorize the selected target before painting even a cached detail.
    if(next.tab==='records' && next.run_id && (previous.tab!=='records' || previous.run_id!==next.run_id))targetLoading=true;
    epoch++;workEpoch++;chatCreations.clear();chatAliases.clear();
    // A tab visit changes request epochs, but the same job's unsaved proposal
    // remains reviewable. Never revive one invalidated before this navigation.
    if(sameInputTarget){if(pendingInputProposal?.context===before)pendingInputProposal.context=context();else pendingInputProposal=null;}
    else{pendingInputProposal=null;inputProposalApplied=null;}
    error='';commandError='';clearTimeout(refreshTimer);remember();
  }
  async function select(patch,{fetch=true,validate=null,preserveAuthorStart=false}={}){workUI.closeHelp({restoreFocus:false});if(!preserveAuthorStart){designer.closeStart?.();procedureStart=null;}view.capture();const before=context();while(state?.run?.definition?.nodes?.[selection.job_id]?.result_block==='ai_review'&&view.readReview?.().dirty){if(!await saveReviewDraft()||before!==context())return null;view.capture();}if(validate&&!validate())return null;commitSelection(patch);render();if(fetch)return refresh();refreshTimer=setTimeout(refresh,2500);loadOptions();return state;}
  async function mutate(body,{refreshAfter=true,accept=null}={}){
    if(busy)return null;const at=context();setBusy(true);
    try{
      const result=await command(body);if(result&&accept)accept(result);
      if(result&&refreshAfter&&!await refresh())return null;
      return at===context()?result:null;
    }catch(failure){
      if(at===context()){
        commandError=failure.message;render();
        // Another person started it after our last read. Refresh the choices without entering their run.
        if(body.action==='start_run'&&['factory_run_active','system_run_active'].includes(failure.code))await refresh();
      }
      return null;
    }finally{setBusy(false);}
  }
  async function models(){
    const auth=token(),headers={Accept:'application/json',Authorization:'Bearer '+auth};
    const response=await fetch('/api/models',{headers,credentials:'same-origin',cache:'no-store'});if(!response.ok)throw new Error('사용 가능한 모델을 조회하지 못했습니다.');
    const result=await response.json();if(auth!==token()||auth!==identity)return [];
    const list=(result.data || []).filter(model=>model.id&&!model.direct&&model.type!=='embedding').map(model=>({id:model.id,name:model.name || model.id}));
    source()?.modelCount?.(list.length);return list;
  }
  function optionContext(){
    const run=state?.run,node=run?.definition?.nodes?.[selection.job_id];
    if(!node||selection.mode==='author'||!['current','settings'].includes(selection.tab))return null;
    const draft=view.readInputs(),values={...(run.jobs?.[node.id]?.effective_inputs || {}),...(state.settings?.values || {})};
    for(const field of node.inputs || [])if((['workflow','factory'].includes(field.scope))===(selection.tab==='settings'))delete values[field.id];Object.assign(values,draft.inputs || {});
    const inputs=Object.fromEntries((node.inputs || []).filter(field=>Object.hasOwn(values,field.id)).map(field=>[field.id,values[field.id]]));
    return {node,inputs,marker:context()+JSON.stringify([run.revision,state.settings?.revision,inputs,node.inputs])};
  }
  async function loadOptions(forceField=''){
    const current=optionContext();if(!current)return;
    const fields=(current.node.inputs || []).filter(field=>['single','multi'].includes(field.type)&&field.options_source&&field.options_source!=='manual'&&(['workflow','factory'].includes(field.scope))===(selection.tab==='settings'));
    if(!fields.length)return;const at=context();state.input_options ||= {};
    const pending=[];
    for(const field of fields){
      const key=selection.run_id+'/'+selection.job_id+'/'+field.id,marker=current.marker;
      const cached=optionCache.get(key);if(cached?.marker===marker&&forceField!==field.id){state.input_options[field.id]=cached;continue;}
      const entry={marker,status:'loading',options:[]};optionCache.set(key,entry);state.input_options[field.id]=entry;
      const body={workflow_id:selection.workflow_id,run_id:selection.run_id,job_id:selection.job_id,field_id:field.id,factory_id:state.settings?.factory_id ?? selection.factory_id,inputs:current.inputs};
      pending.push((async()=>{
        try{const result=await api('workspace/options',body);if(at!==context()||optionContext()?.marker!==marker||optionCache.get(key)!==entry)return;
          Object.assign(entry,{status:'ready',options:result.options || [],source:result.source,source_context:result.context});
        }catch(failure){if(at!==context()||optionContext()?.marker!==marker||optionCache.get(key)!==entry)return;Object.assign(entry,{status:'failed',options:[],error:failure.message});}
      })());
    }
    if(!pending.length)return;render();await Promise.all(pending);if(at===context()&&optionContext()?.marker===current.marker)render();
  }
  async function saveInputs(){if(busy)return;const form=$('#ees-work-inputs');if(form?.querySelectorAll&&[...form.querySelectorAll('input,select,textarea')].some(field=>!field.reportValidity()))return;const draft=view.readInputs(),applied=inputProposalApplied;if(pendingInputProposal&&!draft.settings){error=pendingInputMessage;render();return;}if(draft.conflict){error='다른 사람이 바꾼 값과 먼저 비교해 주세요.';render();return;}const body=draft.settings?{action:'save_settings',workflow_id:selection.workflow_id,factory_id:state.settings?.factory_id ?? selection.factory_id,values:state.settings?.factory_id?workSettingsOverrides(state.settings,draft.inputs,state.run?.definition?.nodes?.[selection.job_id]?.inputs):draft.inputs}:{action:'save_inputs',run_id:selection.run_id,inputs:draft.inputs};await mutate({...body,expected_revision:draft.revision},{accept:result=>{view.clearInputs(draft.key,draft.serial,result.revision || draft.revision+1,draft.inputs);if(!draft.settings&&inputProposalApplied===applied)inputProposalApplied=null;}});}
  function executionModel(){const available=state?.operations?.error?[]:state?.operations?.models || [];return available.length===1?available[0].id:$('#ees-work-execution-model')?.value;}
  function inputsSaved(all=false){if(pendingInputProposal){error=pendingInputMessage;render();return false;}const draft=view.readInputs();if(draft.dirty||(all&&view.hasPendingInputs?.())){error='변경한 입력을 먼저 저장해 주세요. 저장하지 않은 값으로 실행하거나 판정하지 않았습니다.';render();return false;}return true;}
  async function requestIntent(){
    if(!inputsSaved())return;
    const at=context(),run=state?.run,node=run?.definition?.nodes?.[selection.job_id];if(!node)return;
    setBusy(true);
    try{
      let request=(state.operations?.requests || []).filter(item=>item.job_id===node.id&&!['cancelled','failed','rejected'].includes(item.state)).at(-1);
      const reason=selection.request_reasons?.[run.id+'/'+node.id] || '';
      if(request&&request.actor===state.capabilities?.actor_id&&['ready','approval_pending'].includes(request.state)&&(request.request_reason || '')!==reason){await operationsCommand({action:'request_cancel',external_request_id:request.id,expected_revision:request.revision});if(at!==context())return;request=null;}
      if(!request){const prepared=await operationsCommand({action:'request_prepare',run_id:run.id,job_id:node.id,tool_contract_id:node.tool_contract_id || node.tool_reference?.contract_id,request_reason:selection.request_reasons?.[run.id+'/'+node.id] || '',expected_revision:run.revision});if(!prepared||at!==context())return;request=prepared.request;}
      if(request.state==='approval_pending'){await refresh();return;}
      const intent=await operationsCommand({action:'request_intent',external_request_id:request.id,expected_revision:request.revision});if(!intent||at!==context())return;
      const info=intent.request || request,requestValues=Object.fromEntries((workRequestFields(node,state.operations?.tools) || []).map(field=>[field.name,field.constant?field.value:run.jobs[node.id].effective_inputs?.[field.id]]));
      const approved=await confirmDialog({title:node.request_contract?.confirmation_title || (info.execution_actor==='EES Work'?'직접 실행 · 예외 내용을 확인할까요?':'EES에 요청할까요?'),html:`<div class="ew-confirm-target"><strong>${esc(node.name)}</strong><pre>${esc(JSON.stringify(info.inputs || requestValues,null,2))}</pre></div><p>${esc(info.impact || '등록된 EES 기능이 대상 시스템의 상태를 변경합니다.')}</p><p>${esc(workUI.executionActorLabel(info.execution_actor || 'EES'))} 완료 보고 뒤 효과를 따로 확인합니다.</p><p>요청 사유 · ${esc(info.request_reason || '미기재')}</p><p>요청한 사람·시각·사유가 기록에 남습니다.</p>`,confirmLabel:node.request_contract?.button_label || '요청 보내기'});
      if(!approved||at!==context())return;
      await operationsCommand({action:'request_dispatch',external_request_id:request.id,intent_token:intent.intent_token,expected_revision:info.revision});await refresh();
    }catch(failure){if(at===context()){error=failure.message;render();}}finally{setBusy(false);}
  }
  async function amendItems(){
    if(busy||!inputsSaved())return;const at=context(),run=state?.run,job=run?.jobs?.[selection.job_id],original=job?.result?.items || [];let items=original.map(item=>({id:item.id,name:item.name || item.title || item.id,note:item.note || ''})),reason='';
    const rows=()=>items.map((item,index)=>`<fieldset class="ew-amend-row" data-index="${index}"><label>항목 ID<input data-amend-field="id" value="${esc(item.id)}" required></label><label>이름<input data-amend-field="name" value="${esc(item.name)}" required></label><label>보완 내용<input data-amend-field="note" value="${esc(item.note)}"></label><button type="button" data-amend-remove="${index}">목록에서 제외</button></fieldset>`).join('');
    const pending=dialog({title:'목록 수정 · 다시 검토',note:'이전 근거와 판정은 남깁니다. 바뀐 목록으로 새 시도를 기록하고 후속 확인을 다시 검토합니다.',html:`<div id="ees-amend-list">${rows()}</div><button type="button" id="ees-amend-add">항목 추가</button><label>변경 이유<input id="ees-amend-reason" required></label>`,confirmLabel:'수정한 목록 저장'}),element=$('#ees-work-dialog');
    element.addEventListener('input',event=>{if(event.target.id==='ees-amend-reason')reason=event.target.value;const row=event.target.closest('[data-index]');if(row&&event.target.dataset.amendField)items[Number(row.dataset.index)][event.target.dataset.amendField]=event.target.value;});
    element.addEventListener('click',event=>{if(event.target.id==='ees-amend-add'){items.push({id:'',name:'',note:''});$('#ees-amend-list').innerHTML=rows();}if(event.target.dataset.amendRemove!==undefined){items.splice(Number(event.target.dataset.amendRemove),1);$('#ees-amend-list').innerHTML=rows();}});
    if(await pending&&at===context())await mutate({action:'amend_items',run_id:run.id,job_id:selection.job_id,result_revision:job.result_revision,expected_revision:run.revision,items,reason});
  }
  async function addListItem(){
    if(busy)return;const at=context();let id='',name='';const pending=dialog({title:'번호로 항목 추가',note:'사람이 추가한 항목으로 기록합니다. 실제 원본 조회나 AI 판정을 대신하지 않습니다.',html:'<label>항목 번호<input id="ees-list-add-id" required></label><label>이름<input id="ees-list-add-name" required></label>',confirmLabel:'검토 목록에 추가'});
    $('#ees-work-dialog').addEventListener('input',()=>{id=$('#ees-list-add-id').value.trim();name=$('#ees-list-add-name').value.trim();});
    if(await pending&&at===context())view.addListItem({id,name});
  }
  async function confirmList(confirm=true,rowJob=''){
    if(busy||!inputsSaved())return;const at=context(),run=state?.run,jobId=rowJob || selection.job_id,saved=run?.jobs?.[jobId];
    // From a row of the stage screen the list is confirmed as it came back; choosing what to keep stays on the job screen.
    const draft=rowJob?{items:workListItems(saved?.result || {}),attempt_id:saved?.attempt_id,result_revision:saved?.result_revision}:view.readList();
    if(!saved||saved.can_decide===false||draft.attempt_id!==saved.attempt_id||draft.result_revision!==saved.result_revision)throw new Error('현재 목록의 근거와 처리 권한을 다시 확인해 주세요.');
    const selected=draft.items.filter(item=>item.selected),sharedSearch=Boolean(run.definition?.nodes?.[jobId]?.shared_tool_id)&&saved.result?.scope==='single_page',emptyConfirmation=confirm&&!selected.length;
    const apiEmpty=Boolean(run.definition?.nodes?.[jobId]?.api_binding)&&saved.result?.completeness==='empty'&&saved.result?.items?.length===0;
    if(emptyConfirmation&&!sharedSearch&&!apiEmpty)throw new Error('포함할 항목이 없습니다. 빈 목록의 완료 정책을 먼저 확인해 주세요.');
    const source=workListSourceAttempt(run,saved.attempt_id),noResults=emptyConfirmation&&Array.isArray(source?.result?.items)&&source.result.items.length===0;
    let reason=noResults?'0건 확인':emptyConfirmation?'맞는 문서 없음 · 0개 선택':'';
    const pending=noResults?Promise.resolve(true):dialog({title:emptyConfirmation?'맞는 문서가 없는 것으로 확정할까요?':confirm?'이 목록으로 확정할까요?':'선택한 목록을 저장할까요?',note:confirm?'선택한 포함·제외와 사람의 확인을 함께 저장합니다. AI 후보를 자동 확정하지 않습니다.':'새 검토 시도로 선택 상태를 저장합니다. 업무 완료로 확정하지 않습니다.',html:`<p>포함 ${selected.length}건 · 제외 ${draft.items.filter(item=>!item.selected).length}건</p>${emptyConfirmation?'':'<label>확인·변경 이유<input id="ees-list-confirm-reason" required></label>'}`,confirmLabel:confirm?'목록 확정':'선택 목록 저장'});
    if(!emptyConfirmation)$('#ees-list-confirm-reason').addEventListener('input',event=>{reason=event.target.value;});
    if(await pending&&at===context())await mutate({action:confirm?'confirm_list':'amend_items',run_id:run.id,job_id:jobId,attempt_id:draft.attempt_id,result_revision:draft.result_revision,expected_revision:run.revision,items:draft.items.filter(item=>!item.candidate||item.selected).map(item=>({...clone(item),selected:Boolean(item.selected),required:Boolean(item.selected)})),reason});
  }
  function saveReviewDraft(){if(reviewSaving)return reviewSaving;const pending=performSaveReviewDraft().finally(()=>{if(reviewSaving===pending)reviewSaving=null;});reviewSaving=pending;return pending;}
  async function performSaveReviewDraft(){
    clearTimeout(reviewTimer);if(busy||!state?.run||!selection.job_id)return false;
    const draft=view.readReview(),run=state.run,jobId=selection.job_id,saved=run.jobs[jobId];if(!draft.dirty)return true;
    if(draft.conflict)throw new Error('검토 본문이 다른 곳에서 변경되었습니다. 작성한 값을 보존하고 최신 기록을 먼저 확인해 주세요.');
    if(saved.can_decide===false||draft.attempt_id!==saved.attempt_id)throw new Error('초안의 실행 근거와 저장 권한을 다시 확인해 주세요.');
    const result=await mutate({action:'save_review_draft',run_id:run.id,job_id:jobId,attempt_id:draft.attempt_id,result_revision:draft.result_revision,expected_revision:run.revision,review_revision:draft.revision,text:draft.inputs.text},{accept:result=>{const savedReview=result.run?.jobs?.[jobId]?.review_draft;if(!savedReview)throw new Error('저장된 검토 초안의 버전을 확인하지 못했습니다.');view.clearReview(draft.key,draft.serial,savedReview.revision,savedReview.text);}});
    return Boolean(result);
  }
  function scheduleReviewSave(){const at=context();clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>{if(at!==context())return;if(busy){scheduleReviewSave();return;}saveReviewDraft().catch(failure=>{if(at===context()){error=failure.message;render();}});},600);}
  async function confirmDialog(options){const at=context();const accepted=await dialog(options);return accepted&&at===context();}
  function previewInputProposal(payload){
    const values=workInputProposal(payload,state?.run,selection.job_id,state?.operations?.tools || []),draft=view.readInputs({runInputs:true});
    const fields=state.run.definition.nodes[selection.job_id]?.inputs || [],reasons={options_dependency_required:'선행 입력을 먼저 보완해 주세요.',options_unconfigured:'선택 목록 연결을 먼저 설정해 주세요.',options_unavailable:'현재 권한의 선택 목록을 조회하지 못했습니다.'};
    const warnings=[...(payload.warnings || []),...(payload.unresolved_fields || []).map(item=>`${fields.find(field=>field.id===item.field_id)?.name || item.field_id} · ${reasons[item.reason] || '현재 선택 목록을 먼저 확인해 주세요.'} 이 항목은 AI 초안에 포함하지 않았습니다.`)];
    pendingInputProposal={values,warnings,context:context(),run_id:selection.run_id,job_id:selection.job_id,revision:state.run.revision,draft:JSON.stringify(draft.inputs)};render();return {ok:true,preview:true,saved:false,executed:false};
  }
  function applyInputProposal(){
    const pending=pendingInputProposal,draft=view.readInputs({runInputs:true});
    if(!pending||pending.context!==context()||pending.run_id!==selection.run_id||pending.job_id!==selection.job_id||pending.revision!==state?.run?.revision||pending.draft!==JSON.stringify(draft.inputs))throw new Error('제안 이후 입력이나 저장 상태가 바뀌었습니다. 현재 값을 보존하고 새 제안을 요청해 주세요.');
    workInputProposal({proposal_kind:'inputs',workflow_id:state.run.workflow_id,run_id:pending.run_id,job_id:pending.job_id,base_revision:pending.revision,proposal:pending.values},state.run,selection.job_id,state.operations?.tools || []);
    // A later preview does not erase an earlier accepted draft. Attribute only
    // actual changes that remain different from the saved run values.
    const previous=inputProposalApplied,saved=state.run.inputs || {};
    const changes=Object.fromEntries(Object.entries(pending.values).filter(([key,value])=>!workValuesEqual(value,draft.inputs[key])));
    const values=Object.fromEntries(Object.entries(previous?.values || {}).filter(([key,value])=>workValuesEqual(value,draft.inputs[key])&&!workValuesEqual(value,saved[key])));
    for(const [key,value] of Object.entries(changes)){delete values[key];if(!workValuesEqual(value,saved[key]))values[key]=clone(value);}
    pendingInputProposal=null;if(error===pendingInputMessage)error='';
    if(Object.keys(changes).length)view.applyInputValues(changes);
    inputProposalApplied=Object.keys(values).length?(previous&&workValuesEqual(values,previous.values)?previous:{values,at:new Date().toISOString()}):null;
    render();if(Object.keys(changes).length)loadOptions();
  }
  async function downloadRun(format,jobId=''){
    const at=context(),runId=state?.run?.id;if(!runId)return;
    const result=await api('export?'+new URLSearchParams({run_id:runId}));if(at!==context())return;
    if(result.format!=='ees-work-run'||result.run?.id!==runId)throw new Error('내보낼 기록의 대상과 형식을 확인하지 못했습니다.');
    const document=clone(result);
    if(jobId){const job=document.run.jobs?.[jobId];if(!job)throw new Error('내보낼 결과를 확인하지 못했습니다.');document.run.attempts=(document.run.attempts || []).filter(attempt=>attempt.id===job.current_attempt&&attempt.job_id===jobId);document.run.jobs={[jobId]:job};}
    const contents=format==='json'?JSON.stringify(document,null,2):workExportText(document),blob=new Blob([contents],{type:format==='json'?'application/json;charset=utf-8':'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),link=window.document.createElement('a');
    link.href=url;link.download='ees-work-'+runId.replace(/[^a-zA-Z0-9_-]/g,'_')+(jobId?'-result':'')+(format==='json'?'.json':'.txt');source()?.hosts?.()?.overlays?.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function openLegacy(id){
    const at=context(),legacy=await api('legacy?'+new URLSearchParams({case_id:id}));if(at!==context())return;
    if(!legacy.read_only||legacy.record?.id!==id)throw new Error('읽기 전용 과거 기록을 확인하지 못했습니다.');
    const record=legacy.record;
    return dialog({title:record.process_name || '이전 기록',note:legacy.notice || '사용 중지된 이전 버전의 기록입니다. 여기에서 다시 실행하지 않습니다.',readOnlyDetail:true,html:`${record.simulation?'<p class="ew-warning">시뮬레이션 기록 · 실제 업무 성공을 뜻하지 않습니다.</p>':''}<p>이전 게시 v${esc(record.version)} · ${esc(record.status)}</p><pre>${esc(JSON.stringify({inputs:record.inputs,jobs:record.jobs,progress:record.progress,created_at:record.created_at},null,2))}</pre>`});
  }
  async function setupWorkTool(){
    if(!capabilities()?.is_admin)throw new Error('Native 관리자 권한이 필요합니다.');
    const at=context(),auth=token(),current=()=>at===context()&&auth===token();
    const setupState=nativePage()?await api('workspace'):state;if(!current())return;
    if(!setupState?.capabilities?.is_admin)throw new Error('Native 관리자 권한이 필요합니다.');
    const setupAPI=async(body,path=body?'setup':'status')=>{const response=await fetch('/api/v1/ees/assets/work-tool/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',Authorization:'Bearer '+auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok||result.ok===false)throw new Error(result.error?.message || result.detail?.message || (typeof result.detail==='string'?result.detail:result.reason) || '업무 도우미 연결 상태를 확인하지 못했습니다.');return result;};
    const status=await setupAPI();if(!current())return;
    const description=`<p>Native 도구 ID · ${esc(status.id)}</p><p>등록 원본 SHA256</p><pre>${esc(status.registered_source_sha256 || '미등록')}</pre><p>지금 프로그램 원본 SHA256</p><pre>${esc(status.source_sha256)}</pre>`;
    const preserve='<p>그대로 두는 것 · 이름·소유자·읽기 권한·설정</p><p>바뀌는 것 · 코드 원본</p>';
    const date=value=>esc(value || '날짜 확인 불가');
    let confirmation='register_readonly_work_tool',path='setup',body;
    if(status.state==='blocked_existing')return dialog({title:'등록 원본이 지원 형태와 다릅니다',readOnlyDetail:true,html:`<p>등록된 코드가 알려진 제품 원본과 다릅니다.</p><p>이 화면은 코드를 바꾸지 않습니다. 등록 해시 앞 8자리를 개발 담당에게 알려 주세요.</p><p>등록 해시 앞 8자리 · <code>${esc(String(status.registered_source_sha256 || '미확인').slice(0,8))}</code></p>`+description});
    if(['ready','update_available'].includes(status.state)){
      let restore=false;const canRestore=status.backup?.can_restore===true;
      const pending=dialog({title:status.state==='ready'?'Work 대화 도구가 연결되어 있습니다':'이전 제품 원본이 등록되어 있습니다',readOnlyDetail:status.state==='ready',confirmLabel:status.state==='update_available'?'지금 프로그램 원본으로 바꾸기':'',html:description+`<p>${esc(status.reason || '현재 등록 항목의 소유자·권한·설정을 유지합니다.')}</p>`+(canRestore?`<p>비공개 백업 · ${date(status.backup.created_at)}</p><button type="button" data-work-tool-restore class="ew-secondary">이전 코드 원본으로 되돌리기</button>`:'')});
      $('#ees-work-dialog')?.addEventListener('click',event=>{if(canRestore&&event.target.closest?.('[data-work-tool-restore]')){restore=true;closeDialog();}});
      const accepted=await pending;if(!current()||!accepted&&!restore||!restore&&status.state!=='update_available')return;
      if(restore){
        const approved=await dialog({title:'이전 코드 원본으로 되돌릴까요?',confirmLabel:'백업 코드 원본으로 되돌리기',html:`<p>비공개 백업 시각 · ${date(status.backup.created_at)}</p><p>되돌릴 코드 SHA256</p><pre>${esc(status.backup.from_source_sha256)}</pre>${preserve}<p>이전 프로그램 원본으로 되돌리면 업무 도우미가 다시 사용 불가 상태가 될 수 있습니다.</p>`});
        if(!approved||!current())return;
        path='restore';confirmation='restore_previous_work_tool';body={backup_id:status.backup.id,backup_sha256:status.backup.sha256};
      }else{
        const approved=await dialog({title:'지금 프로그램 원본으로 바꿀까요?',confirmLabel:'지금 프로그램 원본으로 바꾸기',html:`<p>이전 원본 (${date(status.registered_source?.date)}) → 지금 원본 (${date(status.program_source?.date)})</p>${preserve}<p>바꾸기 전 코드 원본은 관리자만 접근하는 비공개 백업으로 남깁니다. 같은 설정 화면에서 백업 코드로 되돌릴 수 있습니다.</p>`});
        if(!approved||!current())return;
        confirmation='update_readonly_work_tool';body={};
      }
    }else if(status.state==='missing'){
      let grants=[];const people=(setupState.people || []).filter(person=>person.value?.kind==='user'),groups=setupState.native_groups || [];
      const pending=dialog({title:'대화에서 업무 도우미를 사용할까요?',note:'조회·제안 기능만 등록합니다. 저장·게시·실행·확정 도구를 AI에 추가하지 않습니다.',html:description+`<p>허용 함수</p><pre>${esc(JSON.stringify(status.functions || [],null,2))}</pre><fieldset class="ew-admin-grants"><legend>읽기·제안 권한</legend><p>선택하지 않으면 등록 관리자 개인 범위입니다. 공개 권한은 만들지 않습니다.</p>${people.map(person=>`<label><input type="checkbox" data-work-grant data-kind="user" value="${esc(person.id)}">${esc(person.name)} · ${esc(person.id)}</label>`).join('')}${groups.map(group=>`<label><input type="checkbox" data-work-grant data-kind="group" value="${esc(group.id)}">${esc(group.name)} · ${esc(group.id)}</label>`).join('')}</fieldset>`,confirmLabel:'확인한 원본 등록'});
      $('#ees-work-dialog')?.addEventListener('change',()=>{grants=[...document.querySelectorAll('#ees-work-dialog [data-work-grant]:checked')].map(field=>({principal_type:field.dataset.kind,principal_id:field.value,permission:'read'}));});
      if(!await pending||!current())return;body={access_grants:grants};
    }else return dialog({title:'업무 도우미 연결 상태를 확인해 주세요',readOnlyDetail:true,html:description+`<p>${esc(status.reason || '지원되는 상태를 확인하지 못해 변경하지 않았습니다.')}</p>`});
    try{const result=await setupAPI({expected_token:status.expected_token,source_sha256:status.source_sha256,confirmation,...body},path);if(!current())return;commandError='';await refresh();if(!current())return;const message=path==='restore'?'비공개 백업의 코드 원본으로 되돌렸습니다.':confirmation==='update_readonly_work_tool'?'지금 프로그램 원본으로 바꿨습니다. 이전 코드 원본은 비공개 백업으로 보존했습니다.':result.changed?'확인한 제품 원본을 등록했습니다.':'기존 원본과 권한을 유지했습니다.';return dialog({title:'Native Work 도구 확인',readOnlyDetail:true,html:`<p>${esc(message)}</p>${confirmation==='register_readonly_work_tool'?'':'<p>이름·소유자·읽기 권한·설정을 유지했습니다.</p>'}<p>업무 도우미의 사용 가능 상태를 다시 확인해 주세요. 현재 대화의 도구 선택은 자동으로 바꾸지 않았습니다.</p>`});}
    catch(failure){if(current()){commandError=failure.message;render();}throw failure;}
  }
  // ---- The procedure screen: stages and, under the open ones, their jobs (2026-12-06, design mock 24 revision 4) ----
  // Each fold is its own: opening one never folds another, and nothing folds or unfolds by itself. Only 이어서 하기
  // (the way on with the procedure, above the list) folds the open stages that are done and opens the next.
  const idList=value=>Array.isArray(value)?value:value?[value]:[];
  // The stages that show their jobs are kept as a list from the first time a procedure is shown: the stage to go on
  // with opens once, and what the person folds or unfolds after that stays as it is.
  function pinStageOpen(){
    if(Array.isArray(selection.stage_open)||selection.mode==='author'||!state?.workflow?.id||state.workflow.id!==selection.workflow_id||(state.run?.id || '')!==(selection.run_id || ''))return;
    selection.stage_open=workRunOpenStages(state,{stage_id:selection.stage_id});selection.stage_id='';
  }
  function setStageOpen(ids){selection.stage_open=[...new Set(ids)];selection.stage_id='';}
  const jobOpen=id=>workHas(selection.stage_evidence,id);
  function openJob(id){
    const definition=workOperationDefinition(state),nodes=definition.nodes||{};
    if(nodes[id]&&workFlowJob(nodes[id],definition)){
      for(const old of idList(selection.stage_evidence)){
        if(old===id||!nodes[old]||!workFlowJob(nodes[old],definition))continue;
        // Never discard an invalid or still-composing entry on another row.
        if(captureStageValues(old))closeJob(old);
      }
    }
    const stage=workUI.lineage(id,workOperationDefinition(state)).find(parent=>parent.type==='t');
    if(stage)setStageOpen([...workRunOpenStages(state,selection),stage.id]);
    if(selection.flow50){
      if(selection.flow50.focus!==id)delete selection.flow50.trace;
      if(selection.flow50.focus||workRunGroups(state).length>1)selection.flow50.focus=id;
    }
    selection.stage_evidence=[...new Set([...idList(selection.stage_evidence),id])];
  }
  function closeJob(id){selection.stage_evidence=idList(selection.stage_evidence).filter(item=>item!==id);showJobRecord(id,false);}
  function showJobRecord(id,shown){selection.stage_record=shown?[...new Set([...idList(selection.stage_record),id])]:idList(selection.stage_record).filter(item=>item!==id);}
  const runPanel=()=>source()?.hosts?.()?.panel || null;
  const runRow=(attribute,id)=>[...(runPanel()?.querySelectorAll?.('['+attribute+']') || [])].find(item=>item.getAttribute(attribute)===id) || null;
  const stageToggle=id=>runRow('data-stage',id)?.querySelector?.('.ew-run-stage-toggle') || null,jobToggle=id=>runRow('data-stage-job',id)?.querySelector?.('.ew-run-job-toggle') || null;
  function focusRunRow(target){if(!target||target.disabled||!target.focus)return;target.focus({preventScroll:true});target.scrollIntoView?.({block:'nearest'});}
  // A job that was acted on keeps the focus on its row: the button just pressed may be gone, and the focus must not
  // land on a button that decides or runs something else.
  function settleRunFocus(jobId,target){const panel=runPanel(),active=document.activeElement;if(!panel||(active&&active!==document.body&&panel.contains?.(active)))return;focusRunRow(target || jobToggle(jobId));}
  function settleRunFocusTo(target){const panel=runPanel(),active=document.activeElement;if(!panel||(active&&active!==document.body&&panel.contains?.(active)&&active.closest?.('[data-stage-values]')))return;focusRunRow(target);}
  // After 이어서 하기 the list has moved and what lies under the pointer has changed: a press that comes right after it
  // folds nothing.
  let stageQuietUntil=0;
  // Where a button gives way to another in its own place, a second press that comes right after the first must not
  // do what the new button does. Each waits half a second: 다시 실행 where 실행 just ended, 판정 바꾸기 where the usual
  // answer was just given, 작업 화면 열기 where 목록 확정 was just pressed, 시작 where 끝내기 just closed the round.
  let startQuietUntil=0;const runQuietUntil=new Map(),answerQuietUntil=new Map();
  function stageJob(id){
    const run=state?.run,definition=workOperationDefinition(state),node=definition?.nodes?.[id],stage=node?.type==='j'?workUI.lineage(id,definition).find(parent=>parent.type==='t'):null;
    if(selection.mode!=='work'||!stage)return null;
    return {run:run || {},node,saved:run?.jobs?.[id] || {},definition,stage};
  }
  function positionStageMenu(){
    if(!selection.stage_verdict_job)return;
    const menu=source()?.hosts?.()?.panel?.querySelector?.('#ees-stage-verdict-menu');if(!menu?.getBoundingClientRect)return;
    const panel=menu.parentElement,trigger=[...(panel?.querySelectorAll('[data-action="stage_verdict"]') || [])].find(item=>item.dataset.jobId===selection.stage_verdict_job);
    if(!trigger?.getBoundingClientRect)return;
    // On a row the menu ends at the right edge of the person place, whichever control of that place opened it. The
    // card of a written tool keeps its menu under the start of its control.
    workPlaceStageMenu(panel,menu,trigger,{end:Boolean(trigger.closest?.('.ew-run-act'))});
  }
  function closeStageMenu(restoreFocus=false){
    const id=selection.stage_verdict_job;if(!id)return;selection.stage_verdict_job='';render();
    if(restoreFocus)[...(source()?.hosts?.()?.panel?.querySelectorAll?.('[data-action="stage_verdict"]') || [])].find(item=>item.dataset.jobId===id)?.focus?.({preventScroll:true});
  }
  function stageMenuEvent(event){
    if(!selection.stage_verdict_job)return false;
    const target=event.target,inMenu=target.closest?.('#ees-stage-verdict-menu');
    if(event.type==='click'&&!inMenu&&!target.closest?.('[data-action="stage_verdict"]')){closeStageMenu();return false;}
    if(event.type!=='keydown'||!inMenu&&!target.closest?.('[data-action="stage_verdict"]'))return false;
    if(event.key==='Escape'||event.key==='Tab'){closeStageMenu(true);if(event.key==='Escape'){event.preventDefault();event.stopPropagation();}return event.key==='Escape';}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      const options=[...(source()?.hosts?.()?.panel?.querySelectorAll?.('#ees-stage-verdict-menu [role="menuitemradio"]') || [])];if(!options.length)return false;
      const at=options.indexOf(target),next=event.key==='Home'?0:event.key==='End'?options.length-1:(at+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;
      options[next].focus();event.preventDefault();event.stopPropagation();return true;
    }
    return false;
  }
  function showActiveRuns(open){
    selection.show_active_runs=open;selection.stage_tab='work';render();
    $('#ees-work-content [data-action="active_runs"]')?.focus?.({preventScroll:true});
  }
  async function startRun(target,jobInputs={}){
    const workflow=state?.workflow,definition=workPublishedDefinition(state);
    if(busy||state?.run||!workflow?.id||!workflow.published_version||!definition.nodes)return;
    const at=context(),auth=token(),owner=actor();
    const fromOverview=target.dataset.overview==='true',requestedStage=fromOverview?'':target.dataset.startStageId || selection.start_stage_id,returnStage=definition.nodes[requestedStage]?.type==='t'?requestedStage:'';
    const factory=definition.execution_scope==='system'?'':selection.factory_id || '';
    // Only a round this call started is answered with its id: a caller that goes on to run a job must not run it in
    // a round that was already open.
    if(definition.execution_scope==='factory'&&!factory){await dialog({title:'공장을 선택해 주세요',readOnlyDetail:true,html:'<p>왼쪽 작업 위치에서 공장을 선택한 뒤 다시 실행해 주세요.</p>'});return null;}
    if(workSingleRunActive(state,selection)){showActiveRuns(true);return null;}
    const version=workflow.published_version,typedScope=workStageValueScope(state,selection);
    const inputs={...stageValues.get(typedScope),...jobInputs};
    const result=await mutate({action:'start_run',expected_revision:workflow.revision,workflow_id:workflow.id,factory_id:factory,version,inputs},{refreshAfter:false});
    if(!result||at!==context()||auth!==token()||owner!==actor())return;
    const id=result.run?.id || result.run_id || result.id;
    stageValues.delete(typedScope);stageValueErrors.delete(typedScope);stageValueBases.delete(typedScope);
    const openJobs=idList(selection.stage_evidence);
    await select({factory_id:factory,run_id:id,start_stage_id:'',tab:'overview'});
    // A round started from a job's row comes back to that job, open as it was.
    if(returnStage&&state?.run?.id===id&&state.run.definition?.nodes?.[returnStage]?.type==='t'){setStageOpen([...workRunOpenStages(state,selection),returnStage]);selection.stage_evidence=openJobs;render();}
    return state?.run?.id===id?id:null;
  }
  // ---- Values a job asks for under its row (2026-11-19, design mock 19 revision 3) ----
  function stageValueRows(stageId=''){return state?workRunGroups(state).filter(group=>!stageId||group.stage.id===stageId).flatMap(group=>group.rows):[];}
  function stageValuePanel(jobId){return [...(source()?.hosts?.()?.panel?.querySelectorAll?.('[data-stage-values]') || [])].find(item=>item.dataset.jobId===jobId) || null;}
  function focusStageValue(jobId,fieldId=''){
    const panel=stageValuePanel(jobId);
    if(!panel){
      // A job with only mapped values has no editable panel.
      runRow('data-stage-job',jobId)?.querySelector?.('[data-action="stage_execute"]:not(:disabled)')?.focus?.({preventScroll:true});
      return;
    }
    const fields=[...panel.querySelectorAll('[data-work-input]')].filter(field=>!field.disabled&&field.type!=='checkbox');
    const field=(fieldId&&fields.find(item=>item.name===fieldId)) || fields.find(item=>item.getAttribute('aria-invalid')==='true') || fields.find(item=>!String(item.value || '').trim()) || fields[0];
    // With nothing to type in, what comes next is the row's own 실행.
    (field || panel.closest?.('[data-stage-job]')?.querySelector?.('[data-action="stage_execute"]:not(:disabled)'))?.focus?.({preventScroll:true});
  }
  // Read what is typed under the open job into the kept values. A field left empty is not a value.
  function captureStageValues(jobId){
    const panel=stageValuePanel(jobId),current=stageJob(jobId);if(!panel||!current)return true;
    const scope=workStageValueScope(state,selection),kept={...(stageValues.get(scope) || {})},saved=state.run?.inputs || {},bases={...(stageValueBases.get(scope) || {})};
    // What cannot be read is not guessed: the caller stops and says so.
    let read={};try{read=workReadInputs(panel);}catch(_){return false;}
    for(const field of workStageAskFields(current.node,current.definition)){
      if([...panel.querySelectorAll('[data-work-input]')].some(item=>item.name===field.id&&item.disabled))continue;
      const value=read[field.id],empty=value===undefined||value===null||value===''||Array.isArray(value)&&!value.length;
      if(empty){if(Object.hasOwn(saved,field.id)&&saved[field.id]!==''&&saved[field.id]!==null)kept[field.id]=null;else delete kept[field.id];}
      else if(Object.hasOwn(saved,field.id)&&workValuesEqual(saved[field.id],value))delete kept[field.id];
      else kept[field.id]=value;
      if(!Object.hasOwn(kept,field.id))delete bases[field.id];
      else if(!Object.hasOwn(bases,field.id))bases[field.id]={value:saved[field.id]};
    }
    if(Object.keys(kept).length)stageValues.set(scope,kept);else stageValues.delete(scope);
    if(Object.keys(bases).length)stageValueBases.set(scope,bases);else stageValueBases.delete(scope);
    return true;
  }
  function stageValuesUnread(){commandError='입력값을 확인해 주세요.';render();}
  // Open the area under a job for its values. An area that is already open keeps what it shows.
  function openStageValues(jobId){openJob(jobId);selection.stage_tool='';}
  function setStageValueErrors(errors){const scope=workStageValueScope(state,selection);if(Object.keys(errors).length)stageValueErrors.set(scope,errors);else stageValueErrors.delete(scope);}
  // What is missing or of the wrong kind is said at the field. The server says the rest in the same place.
  function checkStageValues(current,{complete=true}={}){
    const scope=workStageValueScope(state,selection),kept=stageValues.get(scope) || {},saved=state.run?.inputs || {},errors={};
    for(const field of workStageAskFields(current.node,current.definition)){
      const value=Object.hasOwn(kept,field.id)?kept[field.id]:saved[field.id],empty=value===undefined||value===null||value===''||Array.isArray(value)&&!value.length;
      if(empty){if(complete&&field.required)errors[field.id]='값을 넣어 주세요';}
      else if(field.type==='number'&&(typeof value!=='number'||!Number.isFinite(value)))errors[field.id]='숫자만 넣어 주세요';
    }
    setStageValueErrors(errors);
    return !Object.keys(errors).length;
  }
  // The server answers "field id: what is wrong" line by line. Lines about a field of this stage go to that field.
  function showStageValueFailure(failure,actedJob=''){
    const asked=workOperationDefinition(state),fields=new Map();
    for(const row of stageValueRows())for(const field of workStageAskFields(row.node,asked))if(!fields.has(field.id)||row.node.id===actedJob)fields.set(field.id,row.node.id);
    const errors={},rest=[];
    for(const line of String(failure?.message || '').split('\n')){const at=line.indexOf(': '),id=at>0?line.slice(0,at):'';if(fields.has(id))errors[id]=line.slice(at+2);else if(line.trim())rest.push(line);}
    if(!Object.keys(errors).length)return false;
    setStageValueErrors(errors);commandError=rest.join('\n');
    const job=fields.get(Object.keys(errors)[0]);openJob(job);selection.stage_tool='';render();focusStageValue(job,Object.keys(errors)[0]);
    return true;
  }
  // Save with the run what was typed for the jobs that are acted on. A value typed under another job waits for
  // that job. Nothing typed, nothing sent.
  // Values changed under a tool or AI job that already ran are not confirmed with its old result: they are saved (the
  // job then waits for another review) and 실행 of the row has the focus. Answers whether that happened.
  async function stageValuesChangeResult(node){
    if(!captureStageValues(node.id)){stageValuesUnread();return true;}
    if(!stageValuesPending([node]).length)return false;
    const current=stageJob(node.id);if(!current)return true;
    if(!checkStageValues(current)){selection.stage_verdict_job='';openStageValues(node.id);render();focusStageValue(node.id);return true;}
    selection.stage_verdict_job='';
    if(!await saveStageValues([node])){showStageValueFailure({message:commandError},node.id);return true;}
    openStageValues(node.id);render();
    [...(source()?.hosts?.()?.panel?.querySelectorAll?.('[data-action="stage_execute"]') || [])].find(item=>item.dataset.jobId===node.id&&!item.disabled)?.focus?.({preventScroll:true});
    return true;
  }
  // The values typed for these jobs that are not saved yet.
  function stageValuesPending(nodes){
    const kept=stageValues.get(workStageValueScope(state,selection)),definition=workOperationDefinition(state);
    return [...new Set(nodes.flatMap(node=>workStageAskFields(node,definition).map(field=>field.id)))].filter(id=>kept&&Object.hasOwn(kept,id));
  }
  async function saveStageValues(nodes){
    const run=state?.run,scope=workStageValueScope(state,selection),kept=stageValues.get(scope),ids=stageValuesPending(nodes);
    if(!run||!ids.length)return true;
    // A value someone else saved after this one was typed is shown at its field first. Pressing again after seeing
    // it saves the typed value.
    const bases={...(stageValueBases.get(scope) || {})},saved=run.inputs || {},text=value=>value===undefined||value===null||value===''?'비어 있음':typeof value==='object'?JSON.stringify(value):String(value);
    const changed=ids.filter(id=>Object.hasOwn(bases,id)&&!workValuesEqual(saved[id],bases[id].value));
    if(changed.length){
      for(const id of changed)bases[id]={value:saved[id]};
      stageValueBases.set(scope,bases);
      commandError=changed.map(id=>id+': 다른 사람이 바꾼 값 · '+text(saved[id])).join('\n');
      return false;
    }
    const inputs={...(run.inputs || {})};for(const id of ids){if(kept[id]===null)delete inputs[id];else inputs[id]=kept[id];}
    const result=await mutate({action:'save_inputs',run_id:run.id,inputs,expected_revision:run.revision},{accept:()=>{
      const left={...(stageValues.get(scope) || {})},kept_bases={...(stageValueBases.get(scope) || {})};
      for(const id of ids)if(workValuesEqual(left[id],kept[id])){delete left[id];delete kept_bases[id];}
      if(Object.keys(left).length)stageValues.set(scope,left);else stageValues.delete(scope);
      if(Object.keys(kept_bases).length)stageValueBases.set(scope,kept_bases);else stageValueBases.delete(scope);
    }});
    return Boolean(result);
  }
  // In a stage, the job to do now that asks for a value or is given one is open: an answered job (from) closes and
  // the next one opens. Jobs without values are left as the person folded them.
  function openNextStageJob({focus=false,stageId='',from=''}={}){
    const rows=stageId?stageValueRows(stageId):[];if(!rows.length||selection.mode!=='work')return;
    const done=row=>['completed','excluded'].includes(row.state),definition=workOperationDefinition(state),run=state.run || {};
    const asks=row=>!workAuthoredStageTool(row,state)&&(workStageAskFields(row.node,definition).length||workStageGivenValues(row.node,definition,run).length);
    const open=rows.find(row=>!done(row)&&asks(row)&&jobOpen(row.node.id));
    if(open){if(focus)focusStageValue(open.node.id);return;}
    const next=rows.find(row=>!done(row)&&asks(row)),answered=Boolean(from)&&jobOpen(from)&&rows.some(row=>row.node.id===from&&done(row));
    if(!next&&!answered)return;
    if(answered)closeJob(from);if(next)openJob(next.node.id);
    selection.stage_tool='';selection.stage_verdict_job='';render();
    if(focus&&next)focusStageValue(next.node.id);
  }
  // One press of 실행 on a row: check the values where they are typed, start the run if there is none, save, run.
  async function runStageJob(jobId){
    let current=stageJob(jobId);if(!current||busy||Date.now()<(runQuietUntil.get(jobId) || 0))return;
    if(!['tool','ai'].includes(current.node.mode)||workStageAwaitsValue(current.node,current.definition,current.run))return;
    if(workSingleRunActive(state,selection))return showActiveRuns(true);
    if(!captureStageValues(jobId))return stageValuesUnread();
    if(!checkStageValues(current)){openStageValues(jobId);render();focusStageValue(jobId);return;}
    const authored=workAuthoredStageTool({node:current.node},state);
    const questions=authored?(current.node.inputs || []).filter(field=>field.authored_schema&&(field.scope || 'run')==='run'):[];
    const saved=current.run.inputs || {};
    const missing=questions.some(field=>field.required&&!Object.hasOwn(saved,field.id));
    const firstInput=questions.length&&!current.saved.attempt_id&&!questions.some(field=>Object.hasOwn(saved,field.id));
    let jobInputs={};
    if(missing||firstInput){
      const at=context(),auth=token(),revision=state.run?.revision ?? state.workflow.revision;
      const controls=questions.map(field=>workInputHTML(field,Object.hasOwn(saved,field.id)?saved[field.id]:field.default,{prefix:'job-argument',people:state.people || []})).join('');
      const pending=dialog({title:current.node.name,html:'<form id="ees-job-arguments">'+controls+'</form>',confirmLabel:'실행'});
      const form=$('#ees-job-arguments');
      const validateField=event=>{
        const row=event.target.closest('.ew-authored-input');
        if(row)try{workReadInputs(row);}catch{/* workReadInputs sets the invalid control's message. */}
      };
      form.addEventListener('input',validateField);form.addEventListener('change',validateField);
      if(!await pending||at!==context()||auth!==token())return;
      try{jobInputs=workReadInputs(form);}catch(failure){commandError=failure.message;render();return;}
      const inputs={...saved};for(const field of questions)delete inputs[field.id];Object.assign(inputs,jobInputs);
      if(revision!==(state.run?.revision ?? state.workflow.revision)){commandError='작업이 변경되었습니다. 입력을 다시 확인해 주세요.';render();return;}
      if(state.run){
        if(!workValuesEqual(inputs,saved)&&!await mutate({action:'save_inputs',run_id:state.run.id,inputs,expected_revision:revision}))return;
      }
    }
    if(!state.run){
      if(workStageHasValues({node:current.node,saved:{}},state))openStageValues(jobId);
      const started=await startRun({dataset:{startStageId:current.stage.id}},jobInputs);
      if(!started){showStageValueFailure({message:commandError},jobId);return;}
      current=stageJob(jobId);if(!current||state.run?.id!==started)return;
    }
    if(!workStageCanExecute(current.node,current.saved,current.run,state)||!inputsSaved(true))return;
    try{
      if(!await saveStageValues([current.node])){showStageValueFailure({message:commandError},jobId);return;}
      current=stageJob(jobId);if(!current)return;
      setBusy(true);
      try{const model=executionModel();await operationsCommand({action:'execute_job',run_id:current.run.id,job_id:current.node.id,expected_revision:current.run.revision,...(model?{model_id:model}:{})});await refresh();}
      finally{runQuietUntil.set(jobId,Date.now()+500);setBusy(false);}
      if(workStageHasValues({node:current.node,saved:state?.run?.jobs?.[jobId] || {}},state)){openStageValues(jobId);render();}
      settleRunFocus(jobId);
    }catch(failure){if(!showStageValueFailure(failure,jobId))throw failure;}
  }
  function indexAction(action,target){
    const panel=runPanel(),nav=panel?.querySelector?.('#work-index50');
    if(!nav)return;
    const ui=selection.flow50??={};
    const groups=Array.from(nav.querySelectorAll('[data-group50]'));
    if(action==='stage_index'){
      const desk=nav.closest('.desk50'),isVisible=nav.offsetWidth>0;
      ui.index=isVisible?'closed':'open';
      desk.dataset.index50=ui.index;
      const toggle=panel.querySelector('[data-action=stage_index]');
      if(!isVisible){
        workFlowIndexUpdate(nav,ui,true);
        nav.querySelector('input').focus({preventScroll:true});
        nav.scrollIntoView({block:'nearest'});
      }else focusRunRow(toggle);
      return;
    }
    if(action==='stage_index_view'){
      const id=nav.querySelector('[aria-current=step]')?.dataset.jobId;
      if(!id)return;
      for(const old of idList(selection.stage_evidence))if(!captureStageValues(old))return stageValuesUnread();
      ui.overview=target.getAttribute('aria-pressed')==='true';ui.focus=id;
      ui.index='auto';render();
      focusRunRow(jobToggle(id));return;
    }
    if(action==='stage_index_group'){
      const id=target.closest('[data-group50]').dataset.group50,folded=new Set(ui.folded);
      if(folded.has(id))folded.delete(id);else folded.add(id);
      ui.folded=[...folded];
    }else if(action==='stage_index_fold'){
      const visible=groups.filter(g=>!g.hidden);
      ui.folded=visible.some(g=>!g.lastElementChild.hidden)?visible.map(g=>g.dataset.group50):[];
    }else if(action==='stage_index_locate'){
      ui.query='';ui.filter='all';ui.folded=[];nav.querySelector('input').value='';
      const filter=nav.querySelector('select');if(filter)filter.value='all';
    }
    const locate=action==='stage_index_locate';
    workFlowIndexUpdate(nav,ui,locate);
    if(locate)nav.querySelector('[aria-current=step]')?.focus({preventScroll:true});
  }
  function inspectFlow(action,target){
    const job=stageJob(target.dataset.jobId),card=target.closest('[data-flow-job47]');
    if(!job||!card||card.dataset.flowJob47!==job.node.id)return;
    if(action==='stage_flow_api'){
      const details=card.querySelector('.ew-flow-api');
      if(details){details.open=true;focusRunRow(details.querySelector('summary'));}
      return;
    }
    const ui=selection.flow50??={},before=ui.trace;
    if(action==='stage_trace_close')delete ui.trace;
    else{
      const {kind,at,itemId}=target.dataset;
      ui.trace={kind,id:job.node.id,attempt:job.saved.current_attempt,index:Number(at),itemId};
    }
    render();
    const after=workFlowCard(runPanel(),job.node.id);
    if(!after)return;
    if(action!=='stage_trace_close')focusRunRow(after.querySelector('.inspect50'));
    else{
      const original=[...after.querySelectorAll('[data-kind][data-at]')].find(el=>el.dataset.kind===before?.kind&&el.dataset.at===String(before.index));
      focusRunRow(original||jobToggle(job.node.id));
    }
  }

  async function stageAction(action,target){
    const data=target.dataset;
    const stageNode=id=>workOperationDefinition(state).nodes?.[id]?.type==='t';
    if(action.startsWith('stage_index'))return indexAction(action,target);
    if(['stage_trace','stage_trace_close','stage_flow_api'].includes(action))return inspectFlow(action,target);
    // A press on a stage's row shows or folds its jobs. Nothing else on the screen folds with it.
    if(action==='stage_fold_all'){
      const stages=workRunGroups(state).filter(g=>g.rows.length).map(g=>g.stage.id);
      const open=workRunOpenStages(state,selection);
      for(const id of idList(selection.stage_evidence))if(!captureStageValues(id))return stageValuesUnread();
      selection.flow50={...selection.flow50,overview:true};
      setStageOpen(stages.every(id=>open.includes(id))?[]:stages);
      selection.stage_verdict_job='';render();
      focusRunRow(runPanel()?.querySelector?.('[data-action=stage_fold_all]'));return;
    }
    if(action==='stage_flow_back'){
      const visit=workFlowVisits.get(target);
      if(!visit||visit.state.scope!==workStageValueScope(state,selection))return;
      for(const id of idList(selection.stage_evidence))if(!captureStageValues(id))return stageValuesUnread();
      setStageOpen(visit.state.open);
      selection.stage_evidence=visit.state.evidence;
      selection.stage_record=visit.state.records;
      selection.flow50=visit.state.flow50;
      render();workFlowMark(runPanel().querySelector('#ees-work-content'),visit,true);return;
    }
    if(action==='stage_jump'||action==='stage_navigate'){
      const job=stageJob(action==='stage_navigate'?data.jobId:data.nodeId);if(!job)return;
      for(const id of idList(selection.stage_evidence))if(!captureStageValues(id))return stageValuesUnread();
      const visit=data.other47&&workFlowVisit(target,runPanel().querySelector('#ees-work-content'),{
        scope:workStageValueScope(state,selection),open:workRunOpenStages(state,selection),
        evidence:idList(selection.stage_evidence),records:idList(selection.stage_record),flow50:selection.flow50
      });
      selection.flow50={...selection.flow50,index:selection.flow50?.index==='closed'?'closed':'auto',overview:false,focus:job.node.id,trace:null};
      openJob(job.node.id);selection.stage_tab='work';selection.stage_tool='';selection.stage_verdict_job='';
      render();
      if(visit){workFlowMark(runPanel().querySelector('#ees-work-content'),visit);return;}
      const toggle=jobToggle(job.node.id);
      focusRunRow(toggle);toggle?.scrollIntoView?.({block:'center'});return;
    }
    if(action==='stage_toggle'){
      if(Date.now()<stageQuietUntil||!stageNode(data.nodeId)||!stageValueRows(data.nodeId).length)return;
      const open=workRunOpenStages(state,selection);
      selection.flow50={...selection.flow50,overview:true};
      setStageOpen(open.includes(data.nodeId)?open.filter(id=>id!==data.nodeId):[...open,data.nodeId]);selection.stage_verdict_job='';render();return;
    }
    // 이어서 하기 (above the list): the open stages that are done fold, and the stage to go on with opens and comes
    // into sight. The focus goes to the first value to type there, else to that stage's name.
    if(action==='stage_next'){
      if(!stageNode(data.nodeId)||!stageValueRows(data.nodeId).length)return;
      const done=id=>stageValueRows(id).every(workRowSettled);
      selection.flow50={...selection.flow50,index:'auto',focus:'',trace:null};
      setStageOpen([...workRunOpenStages(state,selection).filter(id=>id!==data.nodeId&&!done(id)),data.nodeId]);selection.stage_verdict_job='';stageQuietUntil=Date.now()+500;render();
      runRow('data-stage',data.nodeId)?.scrollIntoView?.({block:'nearest'});
      openNextStageJob({focus:true,stageId:data.nodeId});
      const first=stageValueRows(data.nodeId).find(row=>!workRowSettled(row));
      settleRunFocusTo(first&&jobToggle(first.node.id)||stageToggle(data.nodeId));return;
    }
    // A stage named on another screen (the run's details): the procedure screen with that stage open.
    if(action==='stage_open'){
      if(!stageNode(data.nodeId))return;
      selection.flow50={...selection.flow50,overview:true};
      setStageOpen([...workRunOpenStages(state,selection),data.nodeId]);
      await select({stage_tab:'work',stage_tool:'',stage_verdict_job:'',job_id:'',tab:'overview'},{fetch:false});
      openNextStageJob({focus:true,stageId:data.nodeId});
      settleRunFocusTo(stageToggle(data.nodeId));return;
    }
    if(action==='stage_back'||action==='stage_return')return select({stage_verdict_job:'',job_id:'',tab:'overview'},{fetch:false});
    if(action==='stage_details')return state?.run?select({job_id:'',stage_verdict_job:'',tab:'run_details'},{fetch:false}):undefined;
    // 실행 on the card of a written tool before the round exists starts the round and runs that job in one press.
    if(action==='stage_start'){
      const asked=!state?.run&&data.jobId?stageJob(data.jobId):null;
      if(!asked||!workAuthoredStageTool(stageValueRows(asked.stage.id).find(row=>row.node.id===data.jobId),state))return;
      return runStageJob(data.jobId);
    }
    if(action==='stage_tab'){if(!['work','log'].includes(data.tab))return;selection.stage_tab=data.tab;selection.stage_verdict_job='';render();remember();return;}
    const current=stageJob(data.jobId);if(!current)return;
    const {run,node,saved,definition}=current;
    // A press on a job's row opens and closes the area under it: what it asks for, what came back, and its record.
    if(action==='stage_job'){
      if(Date.now()<stageQuietUntil)return;
      if(jobOpen(node.id)){captureStageValues(node.id);closeJob(node.id);}else openJob(node.id);
      selection.stage_tool='';selection.stage_verdict_job='';render();return;
    }
    // 기록 under an open job shows and hides its record. From the log it opens the job at that run.
    if(action==='stage_evidence'){
      if(data.attemptId){
        if(!(run.attempts || []).some(attempt=>attempt.id===data.attemptId&&attempt.job_id===node.id))return;
        selection.stage_attempts={...(selection.stage_attempts || {}),[node.id]:data.attemptId};selection.stage_tab='work';openJob(node.id);showJobRecord(node.id,true);
        selection.stage_tool='';selection.stage_verdict_job='';render();focusRunRow(jobToggle(node.id));return;
      }
      const shown=jobOpen(node.id)&&workHas(selection.stage_record,node.id);openJob(node.id);showJobRecord(node.id,!shown);
      selection.stage_tool='';selection.stage_verdict_job='';render();return;
    }
    if(action==='stage_tool'){openJob(node.id);showJobRecord(node.id,true);selection.stage_tool=selection.stage_tool===data.toolKey?'':data.toolKey;render();return;}
    if(!state.run)return;
    if(action==='stage_execute'){
      if(target.hasAttribute?.('data-retry-preview')){
        openJob(node.id);runQuietUntil.set(node.id,Date.now()+500);
        render();focusRunRow(jobToggle(node.id));return;
      }
      return runStageJob(node.id);
    }
    if(action==='stage_confirm_list'){
      if(!workStageCanConfirmList(node,saved,run))return;
      if(await stageValuesChangeResult(node))return;
      await confirmList(true,node.id);
      // 목록 확정 gives way to 작업 화면 열기 in its place: a second press that comes right after it opens nothing.
      if(state?.run?.jobs?.[node.id]?.status==='completed')answerQuietUntil.set(node.id,Date.now()+500);
      // As with an answer: the confirmed job closes and the next job that asks for a value opens.
      if(state?.run?.jobs?.[node.id]?.status==='completed'&&jobOpen(node.id))openNextStageJob({focus:true,stageId:current.stage.id,from:node.id});
      settleRunFocus(node.id);
      return;
    }
    if(!workStageCanDecide(node,saved,run))return;
    if(action==='stage_verdict'){
      if(Date.now()<(answerQuietUntil.get(node.id) || 0))return;
      selection.stage_verdict_job=selection.stage_verdict_job===node.id?'':node.id;render();
      if(selection.stage_verdict_job)source()?.hosts?.()?.panel?.querySelector?.('#ees-work-content')?.addEventListener?.('scroll',()=>closeStageMenu(),{once:true});
      const menu=source()?.hosts?.()?.panel?.querySelector?.('#ees-stage-verdict-menu');(menu?.querySelector?.('[aria-checked="true"]') || menu?.querySelector?.('[role="menuitemradio"]'))?.focus?.({preventScroll:true});return;
    }
    if(action==='stage_decide'){
      if(busy||!inputsSaved(true))return;
      // A press on the row's usual answer first closes a menu that is open, so an answer given while the menu of this
      // job is open came from the menu.
      const menu=selection.stage_verdict_job===node.id;
      const judgment=workStageJudgments(node,definition).find(item=>String(item.id)===(data.judgmentId || data.verdict)&&String(item.status)===data.verdict);
      if(!judgment)return;
      // A tool's result is about the values it ran with: changed values are saved and the job is run again first.
      if(['tool','ai'].includes(node.mode)){if(await stageValuesChangeResult(node))return;return decideStageJob(node.id,judgment,{menu});}
      // The values asked under a person's row go with the answer: checked at their fields, then saved.
      if(workStageAskFields(node,definition).length){
        if(!captureStageValues(node.id))return stageValuesUnread();
        if(!checkStageValues(current)){selection.stage_verdict_job='';openStageValues(node.id);render();focusStageValue(node.id);return;}
        // An answer given with changed values is an answer about those values: it is sent also when it is the
        // answer the job already has, whoever gave that one.
        const changed=stageValuesPending([node]).length>0;
        if(!await saveStageValues([node])){showStageValueFailure({message:commandError},node.id);return;}
        return decideStageJob(node.id,judgment,{again:changed,menu});
      }
      return decideStageJob(node.id,judgment,{menu});
    }
  }
  // A tick of a check item. The values asked under the row go with it, as with an answer: checked at their fields,
  // then saved, then the tick.
  async function tickStageCheck(jobId,item){
    let current=stageJob(jobId);if(!current)return;
    if(workStageAskFields(current.node,current.definition).length){
      if(!captureStageValues(jobId))return stageValuesUnread();
      if(!checkStageValues(current)){openStageValues(jobId);render();focusStageValue(jobId);return;}
      if(!await saveStageValues([current.node])){if(!showStageValueFailure({message:commandError},jobId))render();return;}
      current=stageJob(jobId);if(!current||!state.run)return;
    }
    const result=await mutate({action:'human_confirm',run_id:current.run.id,job_id:current.node.id,item_id:item,expected_revision:current.run.revision,verdict:'completed'});
    if(!result&&!showStageValueFailure({message:commandError},jobId))render();
    // A ticked item is a record, no longer a box: the focus stays with the job.
    settleRunFocus(jobId);
  }
  async function decideStageJob(jobId,judgment,{again=false,menu=false}={}){
    const current=stageJob(jobId);if(!current||!state.run)return;
    const {run,node,saved,definition,stage}=current;
    {
      // The same answer again is nothing to do, unless the job waits for another review (a value of it changed).
      const existing=workStageDecision(node,saved,definition);if(existing?.judgment_id===judgment.id&&!again&&!saved.result_stale&&saved.status!=='review_required')return closeStageMenu(true);
      selection.stage_verdict_job='';
      const noteKey=workStageNoteKey(state,node),note=stageNotes.get(noteKey) || '';
      const noteLimit=workStageNoteLimit(node,definition);if(Array.from(note).length>noteLimit){commandError=`판정 사유를 ${noteLimit}자 이내로 줄여 주세요. 사유와 판정은 아직 저장하지 않았습니다.`;render();return;}
      const decided=await mutate({action:(node.mode || 'human')==='human'?'human_confirm':'decide',run_id:run.id,job_id:node.id,item_id:'job',expected_revision:run.revision,result_revision:saved.result_revision,verdict:judgment.status,...(note?{note}:{}),...(!judgment.legacy?{judgment_id:judgment.id}:{})},{accept:()=>{if(stageNotes.get(noteKey)===note)stageNotes.delete(noteKey);}});
      if(!decided&&showStageValueFailure({message:commandError},node.id))return;
      // An answer picked in the menu gives the focus back to the control that opened the menu. After the usual answer
      // of the row the control that now stands in its place (판정 바꾸기) waits, and the focus stays with the job.
      if(menu)[...(source()?.hosts?.()?.panel?.querySelectorAll?.('[data-action="stage_verdict"]') || [])].find(item=>item.dataset.jobId===node.id)?.focus?.({preventScroll:true});
      else if(decided)answerQuietUntil.set(node.id,Date.now()+500);
      // An answered job that was open closes and the next job that asks for a value opens.
      if(decided&&jobOpen(node.id)&&workStageHasValues({node,saved:state?.run?.jobs?.[node.id] || {}},state))openNextStageJob({focus:true,stageId:stage.id,from:node.id});
      settleRunFocus(node.id);
      return;
    }
  }
  // The workspace owns a view, never a second store. Keep deep links into
  // conversations and Native tools, and only decide the landing page once.
  let graphWindow=null,graphMemory={},landingSeen=false;
  function showLanding(){
    if(landingSeen||!available()||!actor())return;
    landingSeen=true;
    if(location.pathname==='/'&&!location.search&&!location.hash&&!nativeTicket&&!pendingNativeAction&&
        typeof source()?.loadWorkflowGraph==='function')
      void openGraph();
  }
  function closeGraph(){
    const active=graphWindow;
    graphWindow=null;
    active?.dispose?.();
  }
  async function openGraph(){
    if(graphWindow||busy||!available()||!actor())return;
    const bridge=source(),owner=actor(),generation=accountGeneration;
    const session=graphWindow={};
    const current=()=>graphWindow===session&&generation===accountGeneration&&token()===identity&&
      available()&&bridge===source()&&owner===actor();
    session.current=current;
    const close=()=>{if(graphWindow!==session)return;const update=current()&&(session.changed||state?.initial_procedures_ready===false&&selection.mode==='author');closeGraph();if(update)void refresh();};
    async function readGraph(runId,signal){
      if(!current()){close();return null;}
      const path='workspace/graph'+(runId?'?'+new URLSearchParams({run_id:runId}):'');
      const result=await api(path,undefined,signal);
      if(!current()||owner!==result?.actor_id){close();return null;}
      return result;
    }
    function guard(){
      if(!current())throw Error('로그인 정보가 변경되었습니다. 업무를 다시 열어 주세요.');
      if(busy||!designer.canNavigate())throw Error('기존 화면에서 진행 중인 작업을 마친 뒤 다시 열어 주세요.');
    }
    function checkAction({kind,systemId}){
      guard();
      const tool=['api','register','test'].includes(kind);
      if(tool&&!designer.canOpenGraphTool())throw Error('기존 도구 화면의 입력을 먼저 저장하거나 취소해 주세요.');
      if(tool&&!capabilities().is_admin)throw Error('도구 관리 권한을 다시 확인해 주세요.');
      if(['edit','new','drafts'].includes(kind)&&!capabilities().managed_systems?.includes(systemId))
        throw Error('해당 시스템의 절차 편집 권한을 다시 확인해 주세요.');
      if(selection.mode==='author'&&!designer.canLeaveForGraphAction())
        throw Error('기존 업무 화면에서 작성 중인 내용을 먼저 저장하거나 취소해 주세요.');
    }
    async function inspect(kind,params={},signal){
      guard();
      const query=new URLSearchParams(params);
      const path={state:'workspace?'+query,catalog:'api-catalog',operations:'operations?'+query,trial:'workspace/try',options:'workspace/options'}[kind];
      if(!path)throw Error('조회 항목을 확인해 주세요.');
      const result=await api(path,['trial','options'].includes(kind)?params:undefined,signal);
      guard();
      if(result?.capabilities&&result.capabilities.actor_id!==owner)throw Error('사용자가 변경되었습니다.');
      return result;
    }
    async function submit(body){
      guard();
      if(!Number.isInteger(body.expected_revision))throw Error('작업 버전을 다시 확인해 주세요.');
      const operation=['api_service_save','api_change_preview','api_save','api_test','execute_job','request_prepare','request_intent','request_dispatch','request_cancel','request_approve','request_reconcile'].includes(body.action);
      if(!operation&&!['create_workflow','save_draft','validate_workflow','publish_workflow','unpublish_workflow',
        'start_run','try_open','try_restart','save_inputs','save_settings','claim_task','release_task','human_confirm',
        'confirm_list','confirm_verdicts','save_review_draft','decide','close_run','cancel_run'].includes(body.action))
        throw Error('지원하는 작업을 다시 확인해 주세요.');
      const result=await sendCommand(operation?'operations':'workspace/command',body,{quiet:true});
      guard();
      if(!result)throw Error('현재 화면이 변경되었습니다. 저장 결과를 다시 확인해 주세요.');
      workspaceCache.clear();
      session.changed=true;
      return result;
    }
    try{
      const module=await bridge.loadWorkflowGraph();
      if(!current()){close();return;}
      session.dispose=module.mount({read:readGraph,checkAction,inspect,submit,close,memory:graphMemory,
        initial:{system:selection.system_id,factory:selection.factory_id,workflow:selection.workflow_id,job:selection.job_id}});
    }catch(failure){
      if(current()){error='업무 지도를 열지 못했습니다. 기존 업무 화면에서 계속할 수 있습니다.';render();}
      close();
    }
  }


  async function handleClick(target){
    const action=target.dataset.action;if(!action)return;
    if(action==='workflow_graph')return openGraph();
    if(action==='chat_open'){
      if(['true','false',true,false].includes(target.dataset.open))return setChatPreference({chat_open:String(target.dataset.open)==='true'});
      return;
    }
    if(action==='chat_width'){
      const width=Number(target.dataset.width);
      if(Number.isFinite(width) && width>0)return setChatPreference(chatPreferences({chat_width:width}));
      return;
    }
    if(action.startsWith('stage_'))return stageAction(action,target);
    if(action==='panel_width'){const width=Number(target.dataset.width);if(Number.isFinite(width)){selection.panel_width=Math.max(400,Math.min(720,Math.round(width)));if(!restored)initialSelectionPatch={...initialSelectionPatch,panel_width:selection.panel_width};remember(selection.panel_width);render();}return;}
    if(action==='category'){const value=target.dataset.category;if(value!=='assets'&&!Object.hasOwn(workUI.categories,value))return;const collapsed=new Set(selection.collapsed || []);if(target.dataset.open==='true')collapsed.delete(value);else collapsed.add(value);selection.collapsed=[...collapsed];remember();render();return;}
    if(action==='api_question')return askApiQuestion(target.dataset.question);
    if(action==='api_apply_purpose')return applyApiPurpose(target.dataset.requestId,target.dataset.purpose);
    if(action==='procedure_question'){
      const current=designer.readStartContext?.(),index=Number(target.dataset.questionIndex),fallback=workUI.procedureQuestions[index];
      if(!current||!Number.isInteger(index)||!fallback||selection.mode!=='author')return;
      return askHelp(typeof target.dataset.question==='string'?target.dataset.question:fallback,current);
    }
    if(action==='open_reference')return openMessageReference(target.dataset.messageId);
    if(action==='add_list_item')return addListItem();
    if(action==='confirm_list')return confirmList();
    if(action==='save_list_selection')return confirmList(false);
    if(action==='save_review_draft')return saveReviewDraft();
    if(action==='workflow_records')return select({tab:'records',run_id:'',job_id:'',records_workflow:selection.workflow_id});
    if(action==='all_records')return select({tab:'records',records_workflow:'',workflow_id:'',run_id:'',job_id:''});
    if(action==='ask_record'){const run=state?.run,attempts=(run?.attempts || []).filter(attempt=>!target.dataset.jobId||attempt.job_id===target.dataset.jobId).slice().sort((a,b)=>String(a.created_at || '').localeCompare(String(b.created_at || ''))||a.number-b.number),attempt=target.dataset.attemptId?attempts.find(item=>item.id===target.dataset.attemptId):attempts.at(-1);if(!run||!attempt)throw new Error('참고할 당시 실행 기록이 없습니다.');selection.chat_reference={kind:'workspace',reference_kind:'historical',workflow_id:run.workflow_id,run_id:run.id,job_id:attempt.job_id,attempt_id:attempt.id,version:run.version,result_revision:attempt.number,created_at:attempt.created_at,revision:run.revision,system_id:run.system_id,factory_id:run.factory_id};remember();render();source()?.focusComposer?.();return;}
    if(action==='apply_input_proposal')return applyInputProposal();
    if(action==='discard_input_proposal'){pendingInputProposal=null;if(error===pendingInputMessage)error='';render();return;}
    if(action==='export_json'||action==='export_text'||action==='export_result'){if(action==='export_result'&&!workUI.finished(state?.run)&&state?.run?.jobs?.[selection.job_id]?.can_decide!==false&&!await saveReviewDraft())return;return downloadRun(action==='export_json'?'json':'text',action==='export_result'?target.dataset.jobId:'');}
    if(action==='open_legacy')return openLegacy(target.dataset.caseId);
    if(action==='admin_work_tool')return setupWorkTool();
    if(['mode','procedures','tools','records','chats'].includes(action)){const patch=navigationPatch(target.dataset);if(patch)return select(patch,{fetch:action!=='chats'});return;}
    if(action==='choose_factory'||action==='choose_system'){
      const factory=action==='choose_factory',id=factory?target.dataset.factoryId:target.dataset.systemId;
      const catalog=nativePage()?nativeScope:state;
      const item=(factory?catalog?.factories:catalog?.systems)?.find(value=>(typeof value==='string'?value:value.id)===id);
      const option=(factory?catalog?.scope_options?.factories:catalog?.scope_options?.systems)?.find(value=>value.id===id);
      if(typeof id!=='string'||factory&&nativePage()||!(factory&&id==='')&&(!item||item.allowed===false||option?.allowed===false))return;
      if(id===selection[factory?'factory_id':'system_id'])return;
      designer.readDraft?.();
      const author=nativePage()||selection.mode==='author';
      if(author&&selection.tab==='tools')return select({[factory?'factory_id':'system_id']:id,...(!factory?{factory_id:''}:{}),mode:'author',tab:'tools',workflow_id:'',run_id:'',job_id:''});
      // Factory is the author's view context, not the definition's owner or
      // execution scope. Keep the open draft and unfinished creation form.
      if(factory&&author)return select({factory_id:id},{preserveAuthorStart:true});
      return select({[factory?'factory_id':'system_id']:id,...(!factory?{factory_id:''}:{}),...(author?{mode:'author'}:{}),workflow_id:'',run_id:'',job_id:'',tab:author?'overview':'overview'});
    }
    if(action==='workflow'||action==='latest'){
      const workflow=action==='latest'?state?.workflow:(state?.workflows || []).find(item=>item.id===target.dataset.workflowId);
      if(!workflow||selection.mode!=='author'&&workflow.published_version==null)return;
      return select({workflow_id:workflow.id,run_id:'',job_id:'',stage_id:'',stage_overview:false,stage_tab:'work',tab:'overview',panel_open:true});
    }
    if(action==='active_runs'&&!state?.run&&state?.workflow?.published_version)return showActiveRuns(!selection.show_active_runs);
    if(action==='preview_record'||action==='record_list_back'){
      if(selection.tab!=='records'||scopeLoading||evidenceUnavailable)return;
      const opening=action==='preview_record';
      const runId=opening?target.dataset.runId:selection.run_id;
      const row=state?.runs?.find(run=>run.id===runId && (!selection.records_workflow || run.workflow_id===selection.records_workflow));
      if(!row || (opening && row.workflow_id!==target.dataset.workflowId))return;
      const patch={workflow_id:opening?row.workflow_id:selection.records_workflow || '',run_id:opening?row.id:'',job_id:'',stage_id:'',tab:'records'};
      const result=await select(patch);
      if(!result||selection.tab!=='records'||selection.run_id!==patch.run_id)return;
      const panel=source()?.hosts?.()?.panel;
      const back=opening?panel?.querySelector('[data-action="record_list_back"]'):null;
      const control=back?.getClientRects().length?back:[...(panel?.querySelectorAll('[data-action="preview_record"]') || [])].find(el=>el.dataset.runId===runId);
      control?.focus({preventScroll:true});
      return;
    }
    if(action==='open_run')return select({workflow_id:target.dataset.workflowId,run_id:target.dataset.runId,job_id:'',stage_id:'',stage_overview:false,mode:'work',tab:'overview',panel_open:true});
    // The wait after 목록 확정 is of the button that took its place on the row. The way under the row is another place.
    if(action==='job'){if(target.closest?.('.ew-run-act')&&Date.now()<(answerQuietUntil.get(target.dataset.jobId) || 0))return;return select({job_id:target.dataset.jobId,tab:'current'});}
    if(action==='overview')return select({job_id:'',stage_id:'',stage_overview:true,tab:'overview'},{fetch:false});
    if(action==='tab')return select({tab:target.dataset.tab},{fetch:false});
    if(action==='close_panel'||action==='open_panel')return setPanelOpen(action==='open_panel');
    if(action==='refresh')return refresh();
    if(action==='reload_options')return loadOptions(target.dataset.fieldId);
    if(action==='discard_inputs'){if(!view.readInputs().settings)inputProposalApplied=null;view.discardInputs();render();return;}
    if(action==='save_inputs')return saveInputs();
    if(action==='native_open')return openNative(target.dataset.nativeId);
    if(action==='new_chat'){return source()?.newChat?.();}
    if(action==='start_run')return startRun(target);
    // 시작: the round starts and the first stage with work shows its jobs. The focus goes to the first value to type,
    // else to the first job's name, never to a button that decides or runs.
    if(action==='overview_start'){
      if(Date.now()<startQuietUntil||!await startRun({dataset:{overview:'true'}}))return;
      const first=workRunStageToGo(state);if(!first)return;
      setStageOpen([...workRunOpenStages(state,selection),first.id]);render();
      openNextStageJob({focus:true,stageId:first.id});
      settleRunFocusTo(jobToggle(stageValueRows(first.id)[0]?.node.id));return;
    }
    // The way to mend a procedure that cannot start: its editing screen in the workspace.
    if(action==='workspace_open'){
      if(!workCanWorkspace(capabilities())||!state?.workflow?.id||state.workflow.can_manage===false)return;
      return select({mode:'author',tab:'overview',workflow_id:state.workflow.id,run_id:'',job_id:'',stage_id:'',stage_overview:false,panel_open:true});
    }
    // Finishing is offered only when every job is settled, so it needs no further question.
    if(action==='finish_run'){
      if(busy||!state?.run||!workRunFinishable(state))return;
      const at=context(),run=state.run,result=await mutate({action:'close_run',run_id:run.id,expected_revision:run.revision});
      if(!result||at!==context())return;
      startQuietUntil=Date.now()+500;
      await select({run_id:'',job_id:'',stage_id:'',stage_verdict_job:'',tab:'overview'});
      startQuietUntil=Date.now()+500;
      // 시작 now stands where 끝내기 stood: it waits half a second, and the focus goes to the screen, so that the same
      // key pressed again starts nothing.
      runPanel()?.querySelector?.('#ees-work-content')?.focus?.({preventScroll:true});
      return;
    }
    if(action==='procedure_new'){
      if(!workCanCreate(capabilities()))return;
      await select({mode:'author',tab:'overview',workflow_id:'',run_id:'',job_id:''});
      return designer.startProcedure();
    }
    if(action==='pending_list')return workPendingWorkflows(state || {},selection).length?select({mode:'work',tab:'overview',workflow_id:'',run_id:'',job_id:'',stage_id:''}):undefined;
    if(action==='pending_open'){
      const id=target.dataset.workflowId;if(!workPendingWorkflows(state || {},selection).some(workflow=>workflow.id===id))return;
      return select({mode:'author',tab:'overview',workflow_id:id,run_id:'',job_id:'',stage_id:'',stage_overview:false,panel_open:true});
    }
    if(action==='execute_scope'){
      if(busy||!state?.run||!inputsSaved(true))return;
      // Values typed under the tool and AI rows of this stage are saved first; what the server refuses is said at its
      // field. A person's values wait for that person's answer or tick, which saves them.
      for(const open of idList(selection.stage_evidence))if(!captureStageValues(open))return stageValuesUnread();
      if(!await saveStageValues(stageValueRows(target.dataset.nodeId).filter(row=>['tool','ai'].includes(row.node.mode)).map(row=>row.node))){showStageValueFailure({message:commandError});return;}
      setBusy(true);
      try{const model=executionModel();await operationsCommand({action:'execute_scope',run_id:selection.run_id,node_id:target.dataset.nodeId,expected_revision:state.run.revision,...(model?{model_id:model}:{})});await refresh();}
      catch(failure){if(!showStageValueFailure(failure))throw failure;}
      finally{setBusy(false);}
      // 모두 실행 is gone from its place (실행 중 stands there, off): the focus stays with the stage.
      settleRunFocus('',stageToggle(target.dataset.nodeId));
      return;
    }
    if (action === 'shared_accept_version') {
      const run = state?.run;
      const node = run?.definition?.nodes?.[selection.job_id];
      if (busy || !node?.shared_tool_id || node.shared_tool_id !== target.dataset.sharedId) return;
      const access = state.operations?.shared_tool_access?.[node.id];
      const tool = workCurrentSharedTool(node, state.operations);
      if (access?.can_accept_version !== true || access.can_use === false || tool?.state !== 'available' ||
          tool.can_use === false || tool.id !== node.shared_tool_id || String(tool.version) !== target.dataset.version) return;
      if (!await confirmDialog({title:'이 회차에서 v'+tool.version+' 버전을 사용할까요?',html:'<p>이 회차에서 같은 도구를 쓰는 다음 실행부터 새 버전을 사용합니다. 이미 남긴 실행 기록은 그대로 유지됩니다.</p>',confirmLabel:'새 버전으로 계속'})) return;
      await operationsCommand({action:'shared_tool_accept_version', run_id:run.id, shared_tool_id:tool.id,
        version:tool.version, expected_revision:run.revision});
      await refresh();
      return;
    }
    if(action==='execute'){if(busy||!inputsSaved())return;setBusy(true);try{const model=executionModel();await operationsCommand({action:'execute_job',run_id:selection.run_id,job_id:selection.job_id,expected_revision:state.run.revision,...(model?{model_id:model}:{})});await refresh();}finally{setBusy(false);}return;}
    if(action==='retry_private_save'){remember();return;}
    if(action==='confirm_verdicts'){
      if(busy||!inputsSaved())return;const at=context(),run=state.run,jobId=selection.job_id,saved=run.jobs[jobId],key=run.id+'/'+jobId+'/'+saved.attempt_id,draft=selection.verdict_drafts?.[key] || {},items=saved.result?.items || [];
      if(!items.length||items.some(item=>!saved.decisions?.[item.id]&&!draft[item.id]?.verdict))throw new Error('모든 항목의 판정을 직접 선택해 주세요.');
      if(!await confirmDialog({title:'선택한 판정을 확정할까요?',html:`<p>${items.length}개 항목의 판정을 최종 반영합니다. 확정 뒤에는 현재 판정을 수정하지 않습니다.</p>`,confirmLabel:'판정 확정'})||at!==context())return;
      const result=await mutate({action:'confirm_verdicts',run_id:run.id,job_id:jobId,attempt_id:saved.attempt_id,result_revision:saved.result_revision,expected_revision:run.revision,verdicts:items.map(item=>({item_id:item.id,verdict:saved.decisions?.[item.id]?.verdict || draft[item.id].verdict,...(draft[item.id]?.judgment_id?{judgment_id:draft[item.id].judgment_id}:{}),...(draft[item.id]?.note?{note:draft[item.id].note}:{})}))});if(result){delete selection.verdict_drafts?.[key];remember();render();}return;
    }
    if(action==='confirm'){
      if(busy||!inputsSaved())return;if(state?.run?.definition?.nodes?.[selection.job_id]?.result_block==='ai_review'&&!await saveReviewDraft())return;const selectedRun=state?.run,selectedJob=selection.job_id;
      const delivery=selectedRun?.definition?.nodes?.[selectedJob]?.completion?.kind==='delivery';
      if(!await confirmDialog({title:delivery?'본문 검토를 확정할까요?':'결과와 근거를 확인하셨나요?',html:'<p>사람의 판정이 실행 당시 결과에 연결되어 저장됩니다. AI 제안은 자동 확정하지 않습니다.</p>'+(delivery?'<p>본문 검토를 저장해도 송부하거나 업무를 완료하지 않습니다. 실제 송부와 결과 확인은 별도입니다.</p>':''),confirmLabel:delivery?'본문 검토 확정':'확인 완료'}))return;
      const node=selectedRun?.definition?.nodes?.[selectedJob],job=selectedRun?.jobs?.[selectedJob];return mutate({action:node?.mode==='human'?'human_confirm':'decide',run_id:selectedRun.id,job_id:selectedJob,expected_revision:selectedRun.revision,item_id:'job',result_revision:job?.result_revision,...(job?.review_draft?{review_revision:job.review_draft.revision}:{}),verdict:'completed'});
    }
    if(action==='release_task'){const at=context(),run=state.run,job=selection.job_id;if(run?.jobs?.[job]?.claim_actor!==state.capabilities?.actor_id)return;if(await confirmDialog({title:'맡은 작업을 내려놓을까요?',html:'<p>진행 중인 실행과 결과 불명 요청은 먼저 확인해야 합니다. 다른 참여자는 본인의 현재 권한으로 근거를 다시 조회할 수 있습니다.</p>',confirmLabel:'맡기 해제'})&&at===context())return mutate({action:'release_task',run_id:run.id,job_id:job,expected_revision:run.revision});return;}
    if(action==='amend_items')return amendItems();
    if(action==='request_intent')return requestIntent();
    if(action==='approve_request'||action==='reconcile_request'){if(busy)return;setBusy(true);try{await operationsCommand({action:action==='approve_request'?'request_approve':'request_reconcile',external_request_id:target.dataset.requestId,expected_revision:Number(target.dataset.requestRevision)});await refresh();}finally{setBusy(false);}return;}
    if(action==='close_run'||action==='cancel_run'){const at=context(),run=state.run;let reason='';const pending=dialog({title:action==='close_run'?'이 진행 건을 종료할까요?':'이 진행 건을 취소할까요?',html:'<p>종료 후에는 이 진행 건의 당시 버전과 기록을 읽기 전용으로 보존합니다.</p>'+(action==='cancel_run'?'<label>취소 이유<input id="ees-cancel-reason" required></label>':''),confirmLabel:action==='close_run'?'진행 건 종료':'진행 건 취소'});$('#ees-cancel-reason')?.addEventListener('input',event=>{reason=event.target.value;});if(await pending&&at===context())return mutate({action,run_id:run.id,expected_revision:run.revision,...(reason?{reason}:{})});}
  }
  async function sourceAction(dataset){
    if(!dataset||typeof dataset!=='object'||['workspace_admin','admin_factory','admin_access'].includes(dataset.action))return;
    try{if(nativePage()&&!['native_open','refresh','category','choose_system','admin_work_tool','chat_open','chat_width'].includes(dataset.action)){return await returnFromNative({dataset});}return await handleClick({dataset});}
    catch(failure){error=failure.message;render();}
  }
  function handleEvent(event){
    if(['mouseover','mouseout','focusin','focusout'].includes(event.type)){workFlowPoint(event);return;}
    if(event.type==='keydown'&&event.key==='Escape'&&!event.isComposing&&event.keyCode!==229&&event.target.closest?.('[data-flow-job47]')&&!event.target.closest('input,select,textarea')){
      const back=event.target.closest('[data-flow-job47]').querySelector('[data-back47]');
      if(back){event.preventDefault();event.stopPropagation();back.click();return;}
    }
    if(stageMenuEvent(event)||workUI.menuEvent(event))return;
    const author=designer.handleEvent?.(event);if(author?.handled){if(author.preventDefault){event.preventDefault();if(event.type==='keydown'&&event.key==='Escape')event.stopPropagation();}return;}
    const target=event.target;if(event.type==='submit'&&target.closest?.('[data-ees-work]')){event.preventDefault();return;}if(event.type==='keydown'&&event.repeat&&target.closest?.('[data-mutation]')){event.preventDefault();event.stopImmediatePropagation();return;}if(!target?.closest?.('[data-ees-work]'))return;
    const nav=target.closest('#work-index50');
    if(nav&&['input','change'].includes(event.type)){
      const ui=selection.flow50??={};
      if(target.hasAttribute('data-search50'))ui.query=target.value;
      if(target.hasAttribute('data-filter50'))ui.filter=target.value;
      ui.folded=[];workFlowIndexUpdate(nav,ui);return;
    }
    if(nav&&event.type==='keydown'&&event.key==='Escape'&&selection.flow50?.index==='open'&&!target.value){
      event.preventDefault();event.stopPropagation();return indexAction('stage_index',target);
    }
    // Browse the current result locally. Searching is never a change to a job input.
    const table=target.closest('details.ew-flow-data');
    if(table&&!target.closest('[data-action=stage_trace]')){
      const bucket=event.type==='click'&&target.closest('button[data-bucket50]');
      if(bucket)table.dataset.bucket=bucket.dataset.bucket50;
      const page=event.type==='click'&&target.closest('button[data-flow-page]');
      if(bucket||page||event.type==='input'||(event.type==='toggle'&&table.open)){
        const move=page?Number(page.dataset.flowPage):bucket||event.type==='input'?null:0;
        workFlowTableUpdate(table,stageJob(table.dataset.jobId),move);
      }
      return;
    }
    if(event.type==='keydown'&&event.key==='Escape'&&selection.show_active_runs&&target.closest('#list41,[data-action="active_runs"]')){
      event.preventDefault();event.stopPropagation();return showActiveRuns(false);
    }
    if(event.type==='click'){const buttonTarget=target.closest('button[data-action]'),runRowTarget=buttonTarget?null:target.closest('#ees-run-tree [data-row]');
      // A press on a row outside its buttons folds or unfolds it, as a press on its name does. The place of the button is
      // left out: a press that lands where a button was must do nothing.
      if(runRowTarget&&!target.closest('.ew-run-act,button,a,input,select,textarea,label')){event.preventDefault();Promise.resolve(handleClick({dataset:{action:runRowTarget.dataset.row==='stage'?'stage_toggle':'stage_job',nodeId:runRowTarget.dataset.nodeId || '',jobId:runRowTarget.dataset.jobId || ''}})).catch(failure=>{error=failure.message;render();});return;}
      if(!buttonTarget||buttonTarget.disabled)return;event.preventDefault();if(nativePage()&&buttonTarget.closest('#ees-work-entry')&&!['native_open','refresh'].includes(buttonTarget.dataset.action)){returnFromNative(buttonTarget);return;}Promise.resolve(handleClick(buttonTarget)).catch(failure=>{error=failure.message;render();});}
    // Values typed under a job row are kept until they are saved with the run. The field in use is never redrawn
    // while it is typed in: a mark of a wrong value is taken off in place.
    if(['input','change'].includes(event.type)&&target.matches?.('[data-work-input]')&&target.closest?.('[data-stage-values]')){
      const jobId=target.closest('[data-stage-values]').dataset.jobId;captureStageValues(jobId);
      // A value two jobs ask together has a field under each open row. The other field shows what was just typed:
      // read later with its row, it would put the old value back over the new one (2026-12-07, review of PR #162).
      for(const other of source()?.hosts?.()?.panel?.querySelectorAll?.('[data-stage-values]') || []){
        if(other.dataset.jobId===jobId)continue;
        for(const twin of other.querySelectorAll('[data-work-input]')){
          if(twin.name!==target.name)continue;
          if(target.multiple){const chosen=new Set([...target.selectedOptions].map(option=>option.value));for(const option of twin.options)option.selected=chosen.has(option.value);}
          else twin.value=target.value;
        }
      }
      const scope=workStageValueScope(state,selection),errors=stageValueErrors.get(scope);
      if(errors&&Object.hasOwn(errors,target.name)){const next={...errors};delete next[target.name];setStageValueErrors(next);target.removeAttribute('aria-invalid');target.removeAttribute('aria-describedby');target.closest('dd')?.querySelector('.ew-vd-ask-error')?.remove();}
      return;
    }
    // Enter in a value field moves to the next field of the job, then does what the row's control does.
    if(event.type==='keydown'&&event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&target.matches?.('input[data-work-input]')&&target.closest?.('[data-stage-values]')){
      event.preventDefault();
      // A held key does one thing: it must not answer this job and then run the next one the focus moved to.
      if(event.repeat)return;
      const panel=target.closest('[data-stage-values]'),jobId=panel.dataset.jobId,current=stageJob(jobId);if(!current)return;
      const fields=[...panel.querySelectorAll('input[data-work-input],select[data-work-input],textarea[data-work-input]')].filter(field=>!field.disabled&&field.type!=='checkbox'),next=fields[fields.indexOf(target)+1];
      if(next){next.focus({preventScroll:true});return;}
      const row=target.closest('[data-stage-job]'),control=['tool','ai'].includes(current.node.mode)?row?.querySelector('[data-action="stage_execute"]'):row?.querySelector('.ew-vd-confirm-main[data-action="stage_decide"]');
      if(control&&!control.disabled)Promise.resolve(handleClick(control)).catch(failure=>{error=failure.message;render();});
      return;
    }
    if(target.closest?.('#ees-job-arguments'))return;
    if(event.type==='input'){
      if(target.matches?.('[data-stage-note]')){const current=stageJob(target.dataset.jobId);if(current&&state.run&&!target.readOnly&&workStageCanDecide(current.node,current.saved,current.run)&&!current.saved.decisions?.job)stageNotes.set(workStageNoteKey(state,current.node),String(target.value));return;}
      if(target.id==='ees-request-reason'){selection.request_reasons ||= {};selection.request_reasons[selection.run_id+'/'+selection.job_id]=target.value;remember();return;}
      if(target.id==='ees-review-text'){view.capture();scheduleReviewSave();}
    }
    if((event.type==='input'||event.type==='compositionend'&&inputProposalApplied&&selection.tab==='current')&&target.matches?.('[data-work-input]')){
      view.capture();clearTimeout(optionTimer);
      const applied=inputProposalApplied&&selection.tab==='current';
      if(applied&&event.isComposing)return;
      if(applied){
        // Keep this proposal identity for any in-flight save acknowledgement.
        delete inputProposalApplied.values[target.name];
        if(!Object.keys(inputProposalApplied.values).length)inputProposalApplied=null;
        render();
      }
      optionTimer=setTimeout(()=>loadOptions(),300);
    }
    if(event.type==='change'&&target.matches?.('[data-stage-check]')){
      // A tick is saved at once as that item's record. Anything that stops it puts the box back.
      const current=stageJob(target.dataset.jobId),item=target.dataset.itemId;
      if(!target.checked||busy||!current||!state.run||!workStageCanCheck(current.node,current.saved,current.run)||!workHumanCheckItems(current.node).some(entry=>entry.id===item)||workCheckDecisions(current.saved)[item]||!inputsSaved(true)){render();return;}
      tickStageCheck(current.node.id,item).catch(failure=>{error=failure.message;render();});
      return;
    }
    if(event.type==='change'&&target.matches?.('[data-stage-attempt]')){const current=stageJob(target.dataset.jobId);if(!current||!(current.run.attempts || []).some(attempt=>attempt.id===target.value&&attempt.job_id===current.node.id))return;selection.stage_attempts={...(selection.stage_attempts || {}),[current.node.id]:target.value};selection.stage_tool='';render();return;}
    if(event.type==='change'&&target.matches?.('[data-item-verdict]')){const saved=state?.run?.jobs?.[selection.job_id];if(!saved||saved.can_decide===false||saved.decisions?.[target.dataset.itemId])return;const key=selection.run_id+'/'+selection.job_id+'/'+saved.attempt_id;selection.verdict_drafts ||= {};selection.verdict_drafts[key] ||= {};const option=target.selectedOptions?.[0];selection.verdict_drafts[key][target.dataset.itemId]={verdict:option?.dataset.verdict || target.value,...(option?.dataset.judgmentId?{judgment_id:option.dataset.judgmentId}:{})};remember();render();return;}
    if(event.type==='change'&&target.matches?.('[data-list-include]')){view.refreshResults();return;}
    if(event.type==='change'&&(target.matches?.('[data-item-verdict]')||target.matches?.('[data-item-confirm]'))){const verdict=target.matches('[data-item-confirm]')?(target.checked?'completed':'unknown'):target.value;if(verdict)mutate({action:'decide',run_id:selection.run_id,job_id:selection.job_id,item_id:target.dataset.itemId,result_revision:state?.run?.jobs?.[selection.job_id]?.result_revision,verdict});}
  }
  function reset(){closeGraph();graphMemory={};landingSeen=false;purposeRequest=null;apiContextSignature='';apiContextGeneration++;accountGeneration++;stageNotes.clear();stageValues.clear();stageValueErrors.clear();stageValueBases.clear();helpWriting=null;nativeCapabilities=null;nativeScope=null;workspaceCache.clear();stateKey='';targetLoading=false;scopeLoading=false;evidenceUnavailable=false;readyRoute='';pendingNativeAction=null;clearNativeTicket();nativeNavigationBusy=false;procedureStart=null;workUI.closeHelp({restoreFocus:false});reviewSaving=null;clearTimeout(reviewTimer);clearTimeout(referenceTimer);referenceTimer=null;referenceRead++;referenceChat='';messageReferences.clear();clearMessageReferences();epoch++;workEpoch++;serial++;chatCreations.clear();chatAliases.clear();clearTimeout(refreshTimer);clearTimeout(uiTimer);state=null;pendingInputProposal=null;inputProposalApplied=null;error='';commandError='';receipts.clear();optionCache.clear();clearTimeout(optionTimer);view.reset();designer.reset();restored=false;initialSelectionPatch=null;uiRevision=0;savedUIState={};source()?.modelCount?.(0);selection=initialSelection();lastLocalSelection=initialSelection();}
  function sync(){
    scheduled=false;bindHosts();syncHelpState();const auth=token();if(auth!==identity){reset();identity=auth;route='';}
    syncNativeReturn();
    if(graphWindow&&!graphWindow.current())closeGraph();
    if(!screenAvailable()){
      if(!auth||/^\/(auth|logout)(\/|$)/.test(location.pathname)){if(state)reset();}
      else if(route){epoch++;serial++;clearTimeout(refreshTimer);clearTimeout(uiTimer);view.suspend?.();}
      route='';readyRoute='';return;
    }
    const current=location.pathname+location.search+(nativePage()?'#native':'#chat');
    if(route!==current){
      workUI.closeHelp({restoreFocus:false});for(const [key,alias] of chatAliases)if(alias.chat_id!==chatId())chatAliases.delete(key);
      if(location.pathname==='/'&&new URLSearchParams(location.search).get('ees-work')==='api-catalog'){
        commitSelection({mode:'author',tab:'tools',panel_open:true,workflow_id:'',run_id:'',job_id:''});
      }
      route=current;readyRoute='';epoch++;applyNativeDestination();render();
      refresh().then(()=>resumeNativeAction()).catch(failure=>{error=failure.message;render();});
      if(available())models().catch(()=>{});
    }else{if(nativePage()||chatPrepared())view.sync(snapshot());resumeNativeAction().catch(failure=>{error=failure.message;render();});}
    if(screen().chatReady)syncMessageReferences();
  }
  function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(sync);}}
  const boundHosts=new Set(),renderedReferenceHosts=new Set(),eventTypes=['click','input','compositionend','change','toggle','keydown','submit','mouseover','mouseout','focusin','focusout'];
  function bindHosts(){
    // Visible message cards remain owned hosts between reference polls.
    const hosts=source()?.hosts?.() || {},current=new Set([hosts.panel,hosts.overlays,...[...renderedReferenceHosts].filter(host=>host.isConnected)].filter(Boolean));
    for(const host of boundHosts)if(!current.has(host)){for(const type of eventTypes)host.removeEventListener(type,handleEvent,true);boundHosts.delete(host);}
    for(const host of current)if(!boundHosts.has(host)){for(const type of eventTypes)host.addEventListener(type,handleEvent,true);boundHosts.add(host);}
  }
  // Source lifecycle explicitly publishes route/account/ready changes.
  // No observer, document event interception or history monkey patch is needed.

  window.__eesNativeWork=true;
  function toolHelpReference(){
    const current=currentApiContext(),ref={kind:'help',system_id:selection.system_id || '',context_id:helpContextId()};
    if(current){ref.screen=current.screen;ref.term_id='api_specification';ref.title=(current.draftName||'').slice(0,200);}
    return ref;
  }
  const reference=()=>!chatPrepared()||nativeReturnPreview()||targetLoading||evidenceUnavailable?{kind:'none'}:available()&&selection.mode==='author'&&(selection.tab==='tools'||designer.readStartContext?.())?toolHelpReference():available()&&selection.chat_reference&&selection.chat_reference.run_id===state?.run?.id?{...clone(selection.chat_reference),context_id:context()}:available()&&(state?.workflow||state?.run)&&selection.workflow_id?{kind:'workspace',workflow_id:selection.workflow_id,run_id:selection.run_id,job_id:selection.job_id,system_id:state?.run?.system_id || selection.system_id,factory_id:state?.run?.factory_id ?? selection.factory_id,version:state?.run?.version ?? state?.workflow?.published_version,workflow_revision:state?.workflow?.revision,attempt_id:state?.run?.jobs?.[selection.job_id]?.current_attempt,result_revision:state?.run?.jobs?.[selection.job_id]?.result_revision,revision:state?.run?.revision ?? state?.workflow?.revision ?? 0,created_at:state?.run?.updated_at ?? state?.workflow?.updated_at,context_id:context()}:{kind:'none'};
  function clearMessageReferences(){for(const host of renderedReferenceHosts)host.replaceChildren();renderedReferenceHosts.clear();}
  function renderMessageReferences(){
    if(!chatId()||referenceChat!==chatId())return;
    for(const host of renderedReferenceHosts)if(!host.isConnected)renderedReferenceHosts.delete(host);
    for(const [id,reference] of messageReferences){
      const host=source()?.referenceHost?.(id),html=workMessageReferenceHTML(reference,id);if(!host||!html)continue;
      renderedReferenceHosts.add(host);if(host.innerHTML!==html)host.innerHTML=html;
      if(!boundHosts.has(host)){for(const type of eventTypes)host.addEventListener(type,handleEvent,true);boundHosts.add(host);}
    }
  }
  async function readMessageReferences(){
    referenceTimer=null;const id=chatId(),auth=token(),n=++referenceRead;if(!id||!screenAvailable()||!screen().chatReady)return;
    try{const response=await fetch('/api/v1/chats/'+encodeURIComponent(id),{headers:{Accept:'application/json',Authorization:'Bearer '+auth},credentials:'same-origin',cache:'no-store'});if(!response.ok)throw new Error('Native 대화 참조 조회 실패');const result=await response.json();if(id!==chatId()||auth!==token()||n!==referenceRead)return;
      const messages=Object.values(result.chat?.history?.messages || {}),next=new Map();for(const message of messages){const ref=message.meta?.ees_work_reference;if(message.id&&ref?.kind==='workspace'&&ref.workflow_id)next.set(message.id,clone(ref));}
      referenceChat=id;messageReferences=next;renderMessageReferences();
    }catch(_){if(id===chatId()&&auth===token()&&n===referenceRead){referenceChat=id;messageReferences.clear();clearMessageReferences();}}
  }
  function syncMessageReferences(){
    if(referenceChat!==chatId()){referenceChat=chatId();messageReferences.clear();clearMessageReferences();clearTimeout(referenceTimer);referenceTimer=null;referenceRead++;}
    renderMessageReferences();if(chatId()&&referenceTimer===null)referenceTimer=setTimeout(readMessageReferences,700);
  }
  async function openMessageReference(id){
    const ref=messageReferences.get(id);if(!ref||referenceChat!==chatId())throw new Error('이 대화의 업무 참조를 다시 확인해 주세요.');
    if(nativePage())return returnFromNative({dataset:{action:'open_reference',messageId:id}});
    const copied={workflow_id:ref.workflow_id,run_id:ref.run_id || '',job_id:ref.job_id || '',attempt_id:ref.attempt_id,version:ref.version,result_revision:ref.result_revision};
    return select({mode:'work',tab:'historical_reference',panel_open:true,workflow_id:ref.workflow_id,run_id:ref.run_id || '',job_id:ref.job_id || '',system_id:ref.system_id || selection.system_id,factory_id:ref.factory_id || '',historical_reference:copied});
  }
  function chatBoundary(){
    const draft=selection.mode==='author'?designer.readDraft?.():null;
    return JSON.stringify([workEpoch,selection.mode,selection.system_id,selection.factory_id,selection.workflow_id,selection.run_id,selection.job_id,state?.run?.revision ?? state?.workflow?.revision ?? 0,draft?.revision,draft?.definition]);
  }
  function beginChatCreation(){
    if(!available()||chatId()||!blankChatPath(location.pathname))return '';
    const id=workUI.newId();chatCreations.set(id,{actor:token(),context_id:context(),path:location.pathname+location.search,boundary:chatBoundary()});
    while(chatCreations.size>8)chatCreations.delete(chatCreations.keys().next().value);return id;
  }
  function finishChatCreation(id,createdChatId){
    const captured=chatCreations.get(id);chatCreations.delete(id);
    const returning=nativeTicketCurrent(nativeTicket)&&blankChatPath(nativeTicket.path)&&nativeTicket.path===captured?.path;
    if(!captured||typeof createdChatId!=='string'||!createdChatId||captured.actor!==token()||captured.boundary!==(returning?nativeTicket.boundary:chatBoundary())||(chatId()&&chatId()!==createdChatId)||(!chatId()&&!blankChatPath(location.pathname)&&!returning))return;
    chatAliases.set(captured.context_id,{...captured,chat_id:createdChatId});
    while(chatAliases.size>8)chatAliases.delete(chatAliases.keys().next().value);
  }
  function chatCreated(id){
    // Only the source Chat calls this after accepting its own first-chat ID.
    // A late completion may update the return destination without leaving Native.
    const ticket=nativeTicket;
    if(typeof id!=='string'||!id||id.length>200||/[/?#]/.test(id)||!nativeTicketCurrent(ticket)||!blankChatPath(ticket.path))return false;
    const previous=ticket.path,next='/c/'+encodeURIComponent(id);ticket.path=next;
    if(pendingNativeAction?.auth===ticket.auth&&pendingNativeAction.actor===ticket.actor&&pendingNativeAction.path===previous)pendingNativeAction.path=next;
    return true;
  }
  function acceptNativeProposal(id,payload){
    if(id!==chatId()||!available()||selection.chat_reference)return {ok:false,code:'context_changed'};
    if(payload?.context_id!==context()){
      const alias=chatAliases.get(payload?.context_id);
      if(!alias||alias.actor!==token()||alias.chat_id!==id||alias.boundary!==chatBoundary())return {ok:false,code:'context_changed'};
    }
    if(payload?.proposal_kind==='inputs')return previewInputProposal(payload);
    if(selection.mode==='author')designer.render({state,selection:{...clone(selection),chat_id:id},host:view.authoringHost()});
    return designer.acceptProposal(payload,{chatId:id});
  }
  window.__eesNativeWorkV1=Object.freeze({sync:schedule,action:sourceAction,dismissHelp:workUI.dismissHelp,refresh,open:()=>setPanelOpen(true),selection:id=>id===chatId()?{ok:true,...reference()}:{ok:false,code:'selection_unconfirmed'},captureReference:()=>reference(),helpContext:()=>available()&&chatPrepared()&&!nativeReturnPreview()?{context_id:helpContextId(),system_id:selection.system_id || ''}:null,chatCreated,beginChatCreation,finishChatCreation,ensureChat:async()=>({ok:true}),refreshActionRecords:()=>{},propose:acceptNativeProposal,display:async(id,options)=>{if(id!==chatId()||!available())return {ok:false};const allowed=['panel_open','workflow_id','run_id','job_id'];if(Object.keys(options || {}).some(key=>!allowed.includes(key)))return {ok:false};const result=await select(options);if(!result||options.workflow_id&&result.workflow?.id!==options.workflow_id||options.run_id&&result.run?.id!==options.run_id||options.job_id&&!result.run?.definition?.nodes?.[options.job_id])return {ok:false};return {ok:true};}});
  schedule();
})();
