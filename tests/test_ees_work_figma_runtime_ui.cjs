/* Reconstructed from recorded source reads and patches after workspace loss.
 * These are controller/renderer contracts, not Native product evidence. */
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {renderer,run,controller,deferred}=require('./ees_workspace_ui_fixture.cjs');
const html=(source,values={})=>run(renderer(values),source);

test('handled author Escape keeps focus local without swallowing unrelated Native keys',()=>{
 const harness=controller();
 harness.designer.handleEvent=()=>({handled:true,preventDefault:true});
 for(const key of ['Escape','Enter']){
  let prevented=0,stopped=0;
  harness.api.handleEvent({type:'keydown',key,target:{},preventDefault(){prevented++;},stopPropagation(){stopped++;}});
  assert.equal(prevented,1);assert.equal(stopped,key==='Escape'?1:0);
 }
 harness.designer.handleEvent=()=>({handled:false});
 harness.api.handleEvent({type:'keydown',key:'Escape',target:{closest:()=>null},preventDefault(){assert.fail('Native key prevented');},stopPropagation(){assert.fail('Native key stopped');}});
});

test('procedure entry initializes once through POST then renders ordinary workflows',async()=>{
 const h=controller(),state={ok:true,capabilities:{actor_id:'a',can_author:true,managed_systems:['EMS']},systems:['EMS'],initial_procedures_ready:false,workflows:[],runs:[],ui_state:{revision:0,state:{}}};
 h.api.setState(state);h.api.setSelection({mode:'author',tab:'overview',system_id:'EMS'});
 h.setReply(call=>{if(call.body?.action==='initialize_procedures'){assert.equal(call.body.system_id,'EMS');assert.equal(call.body.expected_revision,0);state.initial_procedures_ready=true;state.workflows=[{id:'initial',name:'Initial procedure',system_id:'EMS'}];return {ok:true};}return call.url.includes('workspace?')?state:{ok:true};});
 await h.api.refresh();await h.api.refresh();
 assert.equal(h.calls.filter(call=>call.body?.action==='initialize_procedures').length,1);
 assert.equal(h.api.snapshot().state.workflows[0].id,'initial');
});

test('initial registration is not attempted by readers, tools pages or ordinary work views',async()=>{
 for(const [mode,tab,managed] of [['author','overview',[]],['author','tools',['EMS']],['work','overview',['EMS']]]){
  const h=controller(),state={ok:true,capabilities:{actor_id:'a',can_author:!!managed.length,managed_systems:managed},systems:['EMS'],initial_procedures_ready:false,workflows:[],runs:[],ui_state:{revision:0,state:{}}};
  h.api.setState(state);h.api.setSelection({mode,tab,system_id:'EMS'});h.setReply(call=>call.url.includes('workspace?')?state:{ok:true});await h.api.refresh();
  assert.equal(h.calls.filter(call=>call.body?.action==='initialize_procedures').length,0);
 }
});

test('the product Tools tab reads the registered catalog without operational dependencies', async()=>{
 const h=controller(), catalog={services:[{id:'confluence'}],apis:[{id:'page'},{id:'children'}],can_manage:true};
 const state={ok:true,confluence_guide:true,capabilities:{actor_id:'a',is_admin:true},systems:['EMS'],workflows:[],runs:[],ui_state:{revision:0,state:{}}};
 h.api.setState(state);h.api.setSelection({mode:'author',tab:'tools',system_id:'EMS'});
 h.setReply(call=>{
  if(call.url.includes('workspace?'))return state;
  if(call.url.endsWith('/api-catalog'))return {ok:true,api_catalog:catalog};
  return {httpError:true,status:500,error:{message:'Execution state unavailable'}};
 });
 await h.api.refresh();
 assert.deepEqual([...h.api.snapshot().state.operations.api_catalog.apis].map(api=>api.id),['page','children']);
 assert.equal(h.calls.filter(call=>call.url.includes('/operations?')).length,0);
 h.api.setSelection({tab:'overview'});
 await h.api.refresh();
 assert.equal(h.api.snapshot().state.operations.error,'Execution state unavailable');
 assert.deepEqual([...h.api.snapshot().state.operations.api_catalog.apis].map(api=>api.id),['page','children']);
 h.setReply(call=>call.url.includes('workspace?')?state:{httpError:true,status:403,error:{message:'Denied'}});
 const before=h.calls.length;
 await h.api.refresh();
 assert.equal(h.api.snapshot().state,null);
 assert.ok(!h.calls.slice(before).some(call=>call.url.endsWith('/api-catalog')));
});

test('initial registration failure is reported without pretending procedures exist',async()=>{
 const h=controller(),state={ok:true,capabilities:{actor_id:'a',can_author:true,managed_systems:['EMS']},systems:['EMS'],initial_procedures_ready:false,workflows:[],runs:[],ui_state:{revision:0,state:{}}};
 h.api.setState(state);h.api.setSelection({mode:'author',tab:'overview',system_id:'EMS'});
 h.setReply(call=>call.body?.action==='initialize_procedures'?{ok:false,error:{message:'Registration failed'}}:call.url.includes('workspace?')?state:{ok:true});
 assert.equal(await h.api.refresh(),null);assert.match(h.api.snapshot().error,/Registration failed/);assert.equal(h.api.snapshot().state.workflows.length,0);
});

const nativeCapabilities=(overrides={})=>({actor_id:'a',is_admin:false,can_author:false,managed_systems:[],native_access_available:true,native_access:{models:false,knowledge:false,prompts:false,skills:false,tools:false,admin:false},...overrides});
function nativeNavigationHarness(capabilities=nativeCapabilities({is_admin:true,can_author:true,native_access:{models:true,knowledge:true,prompts:true,skills:true,tools:true,admin:true}})){
 const h=controller(),navigation=[],restores=[];let current={prompt:'대화 초안',files:[{id:'kept-file'}],selectedToolIds:['kept-tool'],selectedModels:['kept-model'],params:{temperature:.2}},ready=true;
 const state={capabilities,systems:['EMS'],workflows:[],runs:[],operations:{},ui_state:{revision:0,state:{}}};
 h.api.setState(state);h.api.setSelection({mode:'author',system_id:'EMS',workflow_id:'w',run_id:'',job_id:'j',tab:'overview',panel_width:620});h.context.location.pathname='/c/original';h.context.location.search='?keep=1';
 h.context.window.__eesSourceShellV1.navigate=path=>{navigation.push(path);const next=new URL(path,'http://native.test');h.context.location.pathname=next.pathname;h.context.location.search=next.search;};
 h.context.document.querySelector=selector=>selector==='#sidebar-search-button'?{}:selector==='#chat-container #chat-pane'&&!/^\/(workspace|admin)/.test(h.context.location.pathname)?{}:null;
 h.designer.canNavigate=()=>true;h.designer.readDraft=()=>({definition:{name:'미저장 작성'},dirty:true});
 h.context.window.__eesNativeDraftV1={persistent:true,ready:()=>ready,read:()=>JSON.parse(JSON.stringify(current)),flush:()=>true,restore:async serialized=>{current=JSON.parse(serialized);restores.push(current);return true;}};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,...state}:{ok:true});
 return {...h,navigation,restores,state,setDraft:value=>{current=value;},readDraft:()=>current,setReady:value=>{ready=value;},async open(id='skills'){await h.api.handleClick({dataset:{action:'native_open',nativeId:id}});h.api.sync();await new Promise(setImmediate);},async back(action='procedures',extra={}){const target={dataset:{action,...extra},closest:selector=>['[data-ees-work]','#ees-work-entry','button[data-action]'].includes(selector)?target:null};h.api.handleEvent({type:'click',isTrusted:true,target,preventDefault(){},stopImmediatePropagation(){}});h.api.sync();await new Promise(setImmediate);}};
}

test('workspace assets and settings retain server permissions without duplicate prompt or Native labels',()=>{
 const admin=nativeCapabilities({is_admin:true,can_author:true,native_access:{models:true,knowledge:true,prompts:true,skills:true,tools:true,admin:true}});
 const rendered=html('workWorkspaceMenuHTML({capabilities}, {tab:"tools"})',{capabilities:admin});
 assert.equal(html("workNativeAllowed(capabilities,'tools')",{capabilities:admin}),false);
 assert.equal((rendered.match(/class="ew-nav-group ew-assets-group"/g)||[]).length,1);
 for(const label of ['업무 절차','도구·자료','작업 지침','AI 도우미 설정','참고 문서','관리자 설정'])assert.ok(rendered.includes(label),label);
 assert.doesNotMatch(rendered,/공장·접근 범위|workspace_admin|admin_factory|admin_access|업무 만들기|AI 설정|관리자만|스킬·지침|빠른 문장|data-native-id="(?:tools|prompts)"|ew-nav-native-name/);
 const assets=rendered.match(/<section class="ew-nav-group ew-assets-group">(.*?)<\/section>/)[1];
 assert.match(assets,/data-action="tools"/);for(const id of ['skills','knowledge'])assert.ok(assets.includes('data-native-id="'+id+'"'));assert.doesNotMatch(assets,/data-native-id="(?:models|admin)"/);
 const nativeSelected=html('workWorkspaceMenuHTML({capabilities,workflows:[{id:"kept",name:"Previous draft",updated_at:"2026-10-11"}]}, {workflow_id:"kept",tab:"overview",native_id:"skills"})',{capabilities:admin});
 assert.equal((nativeSelected.match(/aria-current="page"/g)||[]).length,1);assert.match(nativeSelected,/data-native-id="skills"[^>]*aria-current="page"/);
 const collapsed=html('workWorkspaceMenuHTML({capabilities}, {collapsed:["assets"]})',{capabilities:admin});assert.match(collapsed,/aria-expanded="false"/);assert.match(collapsed,/id="ees-assets-items" inert aria-hidden="true"/);
 const author=nativeCapabilities({can_author:true,managed_systems:['EMS'],native_access:{skills:true,tools:true}}),authorHTML=html('workWorkspaceMenuHTML({capabilities}, {})',{capabilities:author});
 assert.match(authorHTML,/data-native-id="skills"/);assert.doesNotMatch(authorHTML,/data-native-id="(?:models|admin|knowledge)"/);
 for(const cap of [nativeCapabilities(),{...admin,native_access_available:false},{...admin,native_access_available:undefined},{...admin,native_access:{skills:'true'}}]){
  const output=html('workWorkspaceMenuHTML({capabilities}, {})',{capabilities:cap});assert.doesNotMatch(output,/data-action="native_open"/);
 }
});
test('tools-only permission keeps D9 workspace access with an honest empty menu and no admin link',()=>{
 const capabilities=nativeCapabilities({native_access:{tools:true}});
 assert.equal(html('workCanWorkspace(capabilities)',{capabilities}),true);
 const output=html('workWorkspaceMenuHTML({capabilities}, {})',{capabilities});assert.match(output,/EES Workflow에서 열 수 있는 항목이 없습니다/);assert.doesNotMatch(output,/data-action=|기능 연결/);
 assert.equal(html('workCanWorkspace(capabilities)',{capabilities:nativeCapabilities()}),false);
 assert.equal(html('workCanWorkspace(capabilities)',{capabilities:nativeCapabilities({managed_systems:['OTHER']})}),true);
});
test('blocked Native navigation has a visible escaped authoring alert without replacing its editor',()=>{
 const error='첨부한 이미지는 먼저 보내거나 제거한 뒤 열어 주세요. <개인 글>';
 const output=html('workWorkspaceMenuHTML({capabilities}, {}, error)',{capabilities:nativeCapabilities({can_author:true}),error});assert.match(output,/role="alert" data-native-navigation-error/);assert.match(output,/첨부한 이미지는 먼저 보내거나 제거/);assert.match(output,/&lt;개인 글&gt;/);assert.doesNotMatch(output,/<개인 글>/);
});
test('forged denied Native and author actions do not navigate or mutate state',async()=>{
 const h=nativeNavigationHarness(nativeCapabilities());h.api.setSelection({mode:'work'});
 for(const nativeId of ['skills','tools','admin','https://foreign.invalid/','__proto__'])await h.api.handleClick({dataset:{action:'native_open',nativeId}});
 for(const action of ['procedures','tools','workspace_admin','native_skills','native_workspace'])await h.api.handleClick({dataset:{action}});
 await h.api.handleClick({dataset:{action:'mode',mode:'author'}});
 assert.equal(h.api.snapshot().selection.mode,'work');assert.equal(h.navigation.length,0);assert.equal(h.calls.length,0);
});
test('scope option labels never authorize a denied or undisclosed actual scope',async()=>{
 const h=controller(),state={capabilities:nativeCapabilities(),systems:['EMS','APC'],factories:[{id:'allowed-factory',name:'Allowed',system_id:'EMS'},{id:'revoked-factory',name:'Revoked',system_id:'EMS'}],scope_options:{systems:[{id:'EMS',name:'EMS',allowed:true},{id:'APC',name:'APC',allowed:false},{id:'FDC',name:'FDC',allowed:false}],factories:[{id:'allowed-factory',allowed:true},{id:'revoked-factory',allowed:false},{id:'hidden-factory',allowed:false}]},workflows:[],runs:[],ui_state:{revision:0,state:{}}};
 h.api.setState(state);h.api.setSelection({mode:'work',system_id:'EMS',factory_id:''});
 for(const systemId of ['APC','FDC','unknown'])await h.api.handleClick({dataset:{action:'choose_system',systemId}});
 for(const factoryId of ['revoked-factory','hidden-factory','unknown'])await h.api.handleClick({dataset:{action:'choose_factory',factoryId}});
 assert.equal(h.calls.length,0);assert.equal(h.api.snapshot().selection.system_id,'EMS');assert.equal(h.api.snapshot().selection.factory_id,'');
 state.scope_options.systems.push({id:'metadata-only',allowed:true});await h.api.handleClick({dataset:{action:'choose_system',systemId:'metadata-only'}});assert.equal(h.calls.length,0);
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,...state}:{ok:true});await h.api.handleClick({dataset:{action:'choose_factory',factoryId:'allowed-factory'}});
 assert.equal(h.api.snapshot().selection.factory_id,'allowed-factory');assert.ok(h.calls.some(call=>call.url.includes('factory_id=allowed-factory')));
});
test('factory-scoped user can select another allowed system with factory cleared and composer preserved',async()=>{
 const h=nativeNavigationHarness(nativeCapabilities()),draft=JSON.parse(JSON.stringify(h.readDraft()));
 h.state.systems=['EMS','APC'];h.state.factories=[{id:'ems-factory',name:'EMS factory',system_id:'EMS'}];
 h.state.scope_options={systems:[{id:'EMS',name:'EMS',allowed:true,role:'participant'},{id:'APC',name:'APC',allowed:true,role:'participant'},{id:'FDC',name:'FDC',allowed:false,role:''}],factories:[{id:'ems-factory',name:'EMS factory',system_id:'EMS',allowed:true,role:'participant'}]};
 h.api.setSelection({mode:'work',system_id:'EMS',factory_id:'ems-factory',workflow_id:'ems-work',run_id:'ems-run',job_id:'ems-job',collapsed:['ops']});
 await h.api.sourceAction({action:'choose_system',systemId:'APC'});
 const selection=h.api.snapshot().selection;
 assert.equal(selection.system_id,'APC');assert.equal(selection.factory_id,'');assert.equal(selection.workflow_id,'');assert.equal(selection.run_id,'');assert.equal(selection.job_id,'');assert.deepEqual(JSON.parse(JSON.stringify(selection.collapsed)),['ops']);
 const workspace=h.calls.find(call=>call.url.startsWith('/api/ees-work/workspace?')),query=new URL(workspace.url,'http://native.test').searchParams;
 assert.equal(query.get('system_id'),'APC');assert.equal(query.get('factory_id'),'');
 assert.deepEqual(h.readDraft(),draft);assert.deepEqual(h.restores,[]);assert.deepEqual(h.navigation,[]);assert.equal(h.context.location.pathname,'/c/original');
 const count=h.calls.length;await h.api.sourceAction({action:'choose_system',systemId:'FDC'});await h.api.sourceAction({action:'choose_system',systemId:'unknown'});assert.equal(h.calls.length,count);assert.equal(h.api.snapshot().selection.system_id,'APC');
});
test('Native scope preserves separate permission metadata and rejects disabled options without navigation',async()=>{
 const h=nativeNavigationHarness();h.state.scope_options={systems:[{id:'EMS',name:'EMS',allowed:true,role:'owner'},{id:'FDC',name:'FDC',allowed:false,role:''}],factories:[]};await h.open();
 assert.deepEqual(h.renders.at(-1).native_scope.scope_options,h.state.scope_options);
 const before=h.calls.length;await h.api.sourceAction({action:'choose_system',systemId:'FDC'});
 assert.equal(h.calls.length,before);assert.equal(h.context.location.pathname,'/workspace/skills');assert.equal(h.api.snapshot().selection.system_id,'EMS');
 assert.deepEqual(h.navigation,['/workspace/skills']);
});
test('authoring factory scope preserves the open definition and unfinished creation without writing work',async()=>{
 const h=nativeNavigationHarness(),draft={definition:{name:'미저장 작성',execution_scope:'system',nodes:{j:{name:'보존할 작업'}}},dirty:true};
 h.state.factories=[{id:'factory-a',name:'공장 A',system_id:'EMS'},{id:'factory-denied',name:'권한 없는 공장',system_id:'EMS'}];
 h.state.scope_options={systems:[{id:'EMS',allowed:true}],factories:[{id:'factory-a',allowed:true},{id:'factory-denied',allowed:false}]};
 h.state.workflows=[{id:'w',system_id:'EMS',name:'기존 절차'}];
 h.state.workflow={id:'w',revision:1,draft:draft.definition};
 let captured=0,closed=0;h.designer.readDraft=()=>{captured++;return draft;};h.designer.closeStart=()=>closed++;
 const composer=JSON.parse(JSON.stringify(h.readDraft())),definition=JSON.stringify(draft);
 await h.api.sourceAction({action:'choose_factory',factoryId:'factory-denied'});
 await h.api.sourceAction({action:'choose_factory',factoryId:'unknown'});
 assert.equal(h.calls.length,0);assert.equal(captured,0);
 await h.api.sourceAction({action:'choose_factory',factoryId:'factory-a'});
 const selected=h.api.snapshot().selection;
 assert.equal(selected.mode,'author');assert.equal(selected.system_id,'EMS');assert.equal(selected.factory_id,'factory-a');
 assert.equal(selected.workflow_id,'w');assert.equal(selected.job_id,'j');assert.equal(selected.tab,'overview');
 assert.ok(captured>0);assert.equal(closed,0,'Changing view scope must not close the unfinished new-procedure form');
 assert.equal(JSON.stringify(draft),definition);assert.deepEqual(h.readDraft(),composer);
 assert.ok(h.calls.some(call=>call.url.includes('factory_id=factory-a')));
 assert.equal(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);
 const count=h.calls.length,reads=captured;
 await h.api.sourceAction({action:'choose_factory',factoryId:'factory-a'});
 assert.equal(h.calls.length,count);assert.equal(captured,reads,'Choosing the same factory is a no-op');
 await h.api.sourceAction({action:'choose_factory',factoryId:''});
 assert.equal(h.api.snapshot().selection.factory_id,'');assert.equal(h.api.snapshot().selection.workflow_id,'w');
 assert.equal(JSON.stringify(draft),definition);assert.equal(closed,0);
});
test('factory scope stays available in tools and unavailable in Native management',async()=>{
 const tools=nativeNavigationHarness();tools.state.factories=[{id:'factory-a',system_id:'EMS'}];tools.api.setSelection({mode:'author',tab:'tools',system_id:'EMS',factory_id:''});await tools.api.sourceAction({action:'choose_factory',factoryId:'factory-a'});assert.equal(tools.api.snapshot().selection.factory_id,'factory-a');assert.equal(tools.api.snapshot().selection.tab,'tools');assert.equal(tools.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);
 const h=nativeNavigationHarness();h.state.factories=[{id:'factory-a',system_id:'EMS'}];await h.open();const before=h.calls.length;
 await h.api.handleClick({dataset:{action:'choose_factory',factoryId:'factory-a'}});
 assert.equal(h.api.snapshot().selection.factory_id,'');assert.equal(h.calls.length,before);assert.equal(h.context.location.pathname,'/workspace/skills');
});
test('allowed Native destinations use static routes and the retired tool shortcut stays closed',async()=>{
 const old=nativeNavigationHarness();await old.open('tools');assert.deepEqual(old.navigation,[]);
 for(const id of ['skills','models','knowledge','prompts','admin']){const h=nativeNavigationHarness();await h.open(id);assert.deepEqual(h.navigation,[id==='admin'?'/admin/settings':'/workspace/'+id]);assert.equal(h.renders.at(-1)?.native_shell,true);assert.equal(h.renders.at(-1)?.native_id,id);assert.equal(h.calls.filter(call=>call.body).length,0);}
});
test('same-section EES menu preserves selection and unsaved designer session plus the full composer without sending',async()=>{
 const h=nativeNavigationHarness(),before=JSON.parse(JSON.stringify(h.api.snapshot().selection)),draft=JSON.parse(JSON.stringify(h.readDraft()));let captures=0,designerCaptures=0,closed=0;
 h.view.capture=()=>captures++;h.designer.readDraft=()=>{designerCaptures++;return {dirty:true};};h.designer.closeStart=()=>closed++;
 await h.open();await h.back();
 assert.deepEqual(h.navigation,['/workspace/skills','/c/original?keep=1']);assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),before);assert.deepEqual(h.readDraft(),draft);assert.equal(h.restores.length,0);assert.equal(captures,2);assert.ok(designerCaptures>=2);assert.equal(closed,0);assert.equal(h.calls.filter(call=>call.body).length,0);
});
test('delayed first chat creation keeps Native open and returns root or folder drafts to the created chat',async()=>{
 for(const path of ['/','/folders/saved-folder']){
  const h=nativeNavigationHarness();h.context.location.pathname=path;h.context.location.search='';const draft=JSON.parse(JSON.stringify(h.readDraft()));
  const creation=h.api.beginChatCreation(),oldContext=h.api.context();assert.ok(creation);await h.open();
  h.api.finishChatCreation(creation,'created-during-native');assert.equal(h.context.window.__eesNativeWorkV1.chatCreated('created-during-native'),true);
  assert.equal(h.context.location.pathname,'/workspace/skills');assert.deepEqual(h.navigation,['/workspace/skills']);
  await h.back();assert.equal(h.navigation.at(-1),'/c/created-during-native');assert.deepEqual(h.readDraft(),draft);assert.equal(h.restores.length,0);
  assert.equal(h.api.acceptNativeProposal('created-during-native',{context_id:oldContext}).ok,true);
 }
});
test('late first chat signals cannot rewrite existing chat or another actor return tickets',async()=>{
 for(const kind of ['existing','actor','invalid']){
  const h=nativeNavigationHarness();if(kind!=='existing'){h.context.location.pathname='/';h.context.location.search='';}await h.open();
  if(kind==='actor')h.setAuth('another-token');
  assert.equal(h.context.window.__eesNativeWorkV1.chatCreated(kind==='invalid'?'foreign/chat':'new-chat'),false);assert.deepEqual(h.navigation,['/workspace/skills']);
 }
 const h=nativeNavigationHarness();h.context.location.pathname='/notes';assert.equal(h.api.beginChatCreation(),'');
});
test('Native loaded draft is not reimported and different nonempty content is never overwritten',async()=>{
 for(const different of [false,true]){const h=nativeNavigationHarness();await h.open();if(different)h.setDraft({prompt:'귀환한 대화의 새 글',files:[],selectedToolIds:['new']});await h.back();assert.equal(h.restores.length,0);if(different)assert.equal(h.readDraft().prompt,'귀환한 대화의 새 글');}
});
test('return waits for the persistent Native editor and never imports over new interaction state',async()=>{
 for(const type of ['input','change','click','keydown']){
  const h=nativeNavigationHarness();await h.open();h.setReady(false);await h.back();assert.equal(h.restores.length,0);
  // Source Chat retains interaction state; return never imports a snapshot.
  const next={prompt:'',files:[],selectedModels:['new-model'],selectedToolIds:['new-tool']};h.setDraft(next);h.setReady(true);h.api.sync();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.restores.length,0);assert.deepEqual(h.readDraft(),next);
 }
});
test('Native departure blocks busy editors and failed or changed draft flushes',async()=>{
 const busy=nativeNavigationHarness();busy.designer.canNavigate=()=>false;await assert.rejects(busy.open(),/저장 또는 화면 준비/);assert.equal(busy.navigation.length,0);
 const failed=nativeNavigationHarness();failed.context.window.__eesNativeDraftV1.flush=()=>false;await assert.rejects(failed.open(),/보존하지 못했습니다/);assert.equal(failed.navigation.length,0);
 const changed=nativeNavigationHarness(),pending=deferred();changed.context.window.__eesNativeDraftV1.flush=()=>pending.promise;const moving=changed.open();changed.setDraft({prompt:'flush 중 새 입력'});pending.resolve(true);await moving;assert.equal(changed.navigation.length,1);assert.equal(changed.readDraft().prompt,'flush 중 새 입력');
});
test('missing persistent source Chat refuses departure without reconstructing Native DOM',async()=>{
 const h=nativeNavigationHarness();h.context.window.__eesNativeDraftV1.persistent=false;await assert.rejects(h.open(),/대화 입력창을 준비/);assert.equal(h.navigation.length,0);assert.equal(h.restores.length,0);
});
test('pending Native navigation cannot cross an account or work context change',async()=>{
 for(const change of ['account','scope','route']){const h=nativeNavigationHarness(),pending=deferred();h.context.window.__eesNativeDraftV1.flush=()=>pending.promise;const moving=h.open();if(change==='account')h.setAuth('actor-b');else if(change==='scope')h.api.setSelection({system_id:'OTHER'});else h.context.location.pathname='/c/other';pending.resolve(true);await moving;assert.equal(h.navigation.length,0);assert.equal(h.restores.length,0);}
});
test('account reset releases an old pending Native flush without unlocking the new account operation',async()=>{
 const h=nativeNavigationHarness(),oldFlush=deferred(),newFlush=deferred();let flushing=0;
 h.context.window.__eesNativeDraftV1.flush=()=>{flushing++;return flushing===1?oldFlush.promise:newFlush.promise;};
 const old=h.api.handleClick({dataset:{action:'native_open',nativeId:'skills'}});h.setAuth('actor-b-token');h.api.reset();h.api.setIdentity();h.api.setState({...h.state,capabilities:{...h.state.capabilities,actor_id:'b'}});
 const next=h.api.handleClick({dataset:{action:'native_open',nativeId:'models'}});assert.equal(flushing,2);
 oldFlush.resolve(true);await old;await assert.rejects(h.api.handleClick({dataset:{action:'native_open',nativeId:'skills'}}),/저장 또는 화면 준비/);
 newFlush.resolve(true);await next;assert.deepEqual(h.navigation,['/workspace/models']);
});
test('removed native_return action cannot navigate or alter the saved selection',async()=>{
 const h=nativeNavigationHarness();await h.open();const before=JSON.parse(JSON.stringify(h.api.snapshot().selection));await h.api.handleClick({dataset:{action:'native_return'}});assert.deepEqual(h.navigation,['/workspace/skills']);assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),before);assert.equal(h.restores.length,0);
});
test('chat history menu publishes its own selection and never opens the separate search dialog',async()=>{
 const h=nativeNavigationHarness();let searches=0;h.context.window.__eesSourceShellV1.searchChats=()=>searches++;const before=JSON.parse(JSON.stringify(h.readDraft()));
 await h.api.sourceAction({action:'chats'});assert.equal(h.api.snapshot().selection.tab,'chats');assert.equal(h.api.snapshot().selection.mode,'work');assert.equal(searches,0);assert.deepEqual(h.readDraft(),before);assert.equal(h.navigation.length,0);
});
test('Native tickets cannot copy drafts across unrelated navigation logout actor or session changes',async()=>{
 for(const boundary of ['chat','unrelated','logout','actor','session']){const h=nativeNavigationHarness();await h.open();if(boundary==='chat')h.context.location.pathname='/c/other';if(boundary==='unrelated')h.context.location.pathname='/notes';if(boundary==='logout')h.context.location.pathname='/auth';if(boundary==='actor')h.api.setState({...h.state,capabilities:{...h.state.capabilities,actor_id:'b'}});if(boundary==='session')h.setAuth('actor-b-token');h.api.sync();await h.api.handleClick({dataset:{action:'native_return'}});assert.equal(h.navigation.length,1,boundary);assert.equal(h.restores.length,0,boundary);}
});
test('Browser Back preserves the exact live draft without importing a snapshot',async()=>{
 const h=nativeNavigationHarness(),before=JSON.parse(JSON.stringify(h.api.snapshot().selection)),draft=JSON.parse(JSON.stringify(h.readDraft()));await h.open();h.context.location.pathname='/c/original';h.context.location.search='?keep=1';h.api.sync();await new Promise(setImmediate);assert.deepEqual(h.navigation,['/workspace/skills']);assert.deepEqual(h.readDraft(),draft);assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),before);assert.equal(h.restores.length,0);
});
test('Native-to-Native menu navigation keeps the persistent Chat across all destinations',async()=>{
 const h=nativeNavigationHarness(),draft=JSON.parse(JSON.stringify(h.readDraft()));let flushes=0;h.context.window.__eesNativeDraftV1.flush=()=>{flushes++;return true;};await h.open('skills');h.setReady(false);await h.open('models');await h.open('knowledge');await h.open('prompts');assert.equal(flushes,1);assert.deepEqual(h.navigation,['/workspace/skills','/workspace/models','/workspace/knowledge','/workspace/prompts']);h.setReady(true);await h.back();assert.equal(h.navigation.at(-1),'/c/original?keep=1');assert.deepEqual(h.readDraft(),draft);assert.equal(h.restores.length,0);
});
test('same-section tools menu restores its exact authoring selection without closing the draft',async()=>{
 const h=nativeNavigationHarness();h.api.setSelection({mode:'author',tab:'tools',workflow_id:'',job_id:'',run_id:''});const before=JSON.parse(JSON.stringify(h.api.snapshot().selection));let closed=0;h.designer.closeStart=()=>closed++;await h.open();await h.back('tools');assert.equal(h.navigation.at(-1),'/c/original?keep=1');assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),before);assert.equal(closed,0);
});
test('a different EES menu destination is applied only after returning to the original chat',async()=>{
 for(const [action,extra,mode,tab] of [['mode',{mode:'work'},'work','overview'],['tools',{},'author','tools']]){const h=nativeNavigationHarness(),draft=JSON.parse(JSON.stringify(h.readDraft()));await h.open();await h.back(action,extra);assert.equal(h.navigation.at(-1),'/c/original?keep=1');assert.equal(h.api.snapshot().selection.mode,mode);assert.equal(h.api.snapshot().selection.tab,tab);assert.deepEqual(h.readDraft(),draft);assert.equal(h.restores.length,0);assert.equal(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);}
});
test('Native return keeps the workspace visible but publishes a reference only after validation and Chat readiness',async()=>{
 for(const first of ['state','draft']){
  const h=nativeNavigationHarness(),stateRead=deferred(),draftRestore=deferred(),draft=JSON.parse(JSON.stringify(h.readDraft())),complete={...h.state,workflow:{id:'w',revision:7,published_version:3}};
  h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(h.context.location.pathname.startsWith('/workspace')?{ok:true,...h.state,workflow:null,run:null}:stateRead.promise):{ok:true});
  await h.open();const before=h.renders.length;
  h.setReady(false);
  await h.back();
  const assertWaiting=()=>{assert.equal(h.context.window.__eesNativeWorkV1.captureReference().kind,'none');assert.ok(h.renders.slice(before).filter(value=>!value.native_shell).every(value=>value.state?.capabilities.actor_id==='a'));};
  assertWaiting();
  if(first==='state')stateRead.resolve({ok:true,...complete});else {h.setReady(true);h.api.sync();}
  await new Promise(setImmediate);assertWaiting();
  if(first==='state'){h.setReady(true);h.api.sync();}else stateRead.resolve({ok:true,...complete});
  await new Promise(setImmediate);
  assert.deepEqual(h.readDraft(),draft);assert.equal(h.renders.at(-1).native_shell,false);assert.equal(h.renders.at(-1).state.workflow.revision,7);
  const reference=h.context.window.__eesNativeWorkV1.captureReference();assert.equal(reference.kind,'workspace');assert.equal(reference.revision,7);assert.equal(reference.version,3);
 }
});
test('a queued EES menu destination is visible immediately while its reference waits for full state',async()=>{
 const h=nativeNavigationHarness(),stateRead=deferred(),draft=JSON.parse(JSON.stringify(h.readDraft()));
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(h.context.location.pathname.startsWith('/workspace')?{ok:true,...h.state}:stateRead.promise):{ok:true});
 await h.open();await h.back('tools');assert.deepEqual(h.readDraft(),draft);assert.equal(h.api.snapshot().selection.tab,'tools');assert.equal(h.api.snapshot().selection.workflow_id,'');assert.equal(h.context.window.__eesNativeWorkV1.captureReference().kind,'none');
 stateRead.resolve({ok:true,...h.state});await new Promise(setImmediate);assert.equal(h.api.snapshot().selection.tab,'tools');assert.equal(h.api.snapshot().selection.workflow_id,'');
});
test('transient full state failure after Native return keeps the workspace and error without a work reference',async()=>{
 for(const delayedDraft of [false,true]){
  const h=nativeNavigationHarness(),draftRestore=deferred();h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(h.context.location.pathname.startsWith('/workspace')?{ok:true,...h.state}:{httpError:true,status:503,error:{message:'업무 조회 실패'}}):{ok:true});
  await h.open();if(delayedDraft)h.setReady(false);
  await h.back();h.setReady(true);h.api.sync();await new Promise(setImmediate);assert.equal(h.api.snapshot().state.capabilities.actor_id,'a');assert.match(h.api.snapshot().error,/업무 조회 실패/);assert.equal(h.context.window.__eesNativeWorkV1.captureReference().kind,'none');assert.equal(h.renders.at(-1).native_shell,false);assert.match(h.renders.at(-1).error,/업무 조회 실패/);
 }
});
test('explicit retry after a failed return finishes its ticket without a DOM observer lifecycle tick',async()=>{
 const h=nativeNavigationHarness();let fail=true;h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(h.context.location.pathname.startsWith('/workspace')?{ok:true,...h.state}:fail?{httpError:true,status:503,error:{message:'업무 조회 실패'}}:{ok:true,...h.state,workflow:{id:'w',revision:9,published_version:2}}):{ok:true});
 await h.open();h.setReady(false);await h.back();assert.equal(h.api.snapshot().state.capabilities.actor_id,'a');assert.equal(h.context.window.__eesNativeWorkV1.captureReference().kind,'none');
 h.setReady(true);fail=false;await h.api.handleClick({dataset:{action:'refresh'}});await new Promise(setImmediate);
 assert.equal(h.renders.at(-1).state.workflow.revision,9);assert.equal(h.context.window.__eesNativeWorkV1.captureReference().revision,9);assert.equal(h.restores.length,0);
});
test('direct Native entry loads capabilities with no chat pane and EES destinations use the chat root',async()=>{
 const h=nativeNavigationHarness(nativeCapabilities({can_author:true,native_access:{skills:true}}));h.context.location.pathname='/workspace/skills';h.context.location.search='';h.setReady(false);h.api.setState(null);h.api.sync();await new Promise(setImmediate);assert.ok(h.calls.some(call=>call.url.startsWith('/api/ees-work/workspace?')));assert.equal(h.renders.at(-1)?.native_shell,true);assert.equal(h.renders.at(-1)?.native_id,'skills');assert.equal(h.calls.some(call=>call.url.startsWith('/api/ees-work/operations?')),false);await h.api.handleClick({dataset:{action:'native_open',nativeId:'models'}});assert.equal(h.navigation.length,0);await h.back('tools');assert.equal(h.navigation.at(-1),'/');assert.equal(h.api.snapshot().selection.mode,'author');assert.equal(h.api.snapshot().selection.tab,'tools');assert.equal(h.restores.length,0);
});
test('a failed Native capability read hides actions but keeps the original draft until explicit same-actor retry',async()=>{
 const h=nativeNavigationHarness(),draft=JSON.parse(JSON.stringify(h.readDraft())),before=JSON.parse(JSON.stringify(h.api.snapshot().selection));let failed=true;
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(failed?{httpError:true,status:503,error:{message:'권한 조회 실패'}}:{ok:true,...h.state}):{ok:true});
 await h.open();h.api.sync();await new Promise(setImmediate);assert.equal(h.api.snapshot().state.capabilities.actor_id,'a');assert.deepEqual(Object.keys(h.api.snapshot().native_capabilities),[]);assert.match(h.api.snapshot().error,/권한 조회 실패/);
 const menu=html('workWorkspaceMenuHTML({}, {}, error)',{error:h.api.snapshot().error});assert.match(menu,/data-action="refresh">다시 확인/);assert.doesNotMatch(menu,/data-action="(?:native_open|procedures|tools|workspace_admin)"/);
 await h.back('procedures');await h.open('models');assert.deepEqual(h.navigation,['/workspace/skills']);assert.equal(h.restores.length,0);assert.deepEqual(h.readDraft(),draft);
 failed=false;await h.back('refresh');assert.deepEqual(h.navigation,['/workspace/skills']);assert.equal(h.api.snapshot().state.capabilities.actor_id,'a');assert.equal(h.api.snapshot().error,'');assert.ok(h.calls.filter(call=>call.url.startsWith('/api/ees-work/workspace?')).every(call=>call.url==='/api/ees-work/workspace?'),'Native capability reads exclude stale EES scope and run identifiers');
 await h.back();assert.deepEqual(h.navigation,['/workspace/skills','/c/original?keep=1']);assert.deepEqual(h.readDraft(),draft);assert.equal(h.restores.length,0);assert.deepEqual(JSON.parse(JSON.stringify(h.api.snapshot().selection)),before);
});
test('retry after a failed Native capability read never revives another actor or session return ticket',async()=>{
 for(const boundary of ['actor','session']){
  const h=nativeNavigationHarness();h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{httpError:true,status:503,error:{message:'권한 조회 실패'}}:{ok:true});await h.open();h.api.sync();await new Promise(setImmediate);assert.equal(h.api.snapshot().state.capabilities.actor_id,'a');assert.deepEqual(Object.keys(h.api.snapshot().native_capabilities),[]);
  if(boundary==='session')h.setAuth('actor-b-token');const next={...h.state,capabilities:{...h.state.capabilities,actor_id:'b'}};h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,...next}:{ok:true});await h.back('refresh');h.api.sync();await new Promise(setImmediate);assert.equal(h.api.snapshot().native_capabilities.actor_id,'b');assert.equal(h.api.snapshot().state,null);h.setDraft({prompt:'새 계정의 입력',files:[]});await h.back();assert.equal(h.navigation.at(-1),'/');assert.equal(h.navigation.includes('/c/original?keep=1'),false,boundary);assert.equal(h.restores.length,0,boundary);assert.equal(h.readDraft().prompt,'새 계정의 입력');
 }
});
test('source availability is independent of Native sidebar and chat DOM anchors',async()=>{
 const h=nativeNavigationHarness();h.context.location.pathname='/workspace/skills';h.context.location.search='';h.context.document.querySelector=()=>null;h.api.sync();await new Promise(setImmediate);assert.equal(h.calls.length,1);assert.equal(h.renders.at(-1)?.native_shell,true);assert.equal(h.navigation.length,0);
 h.sourceState.active=false;h.calls.length=0;h.api.sync();await new Promise(setImmediate);assert.equal(h.calls.length,0);
});
test('source admin state stays inside the shell and explicit close preserves original chat',async()=>{
 const h=nativeNavigationHarness();let closed=0;h.context.window.__eesSourceShellV1.closeSettings=()=>{h.sourceState.admin=false;closed++;};
 await h.open('admin');h.context.location.pathname='/';h.context.location.search='';h.sourceState.admin=true;h.api.sync();await new Promise(setImmediate);assert.equal(h.renders.at(-1)?.native_shell,true);assert.equal(h.restores.length,0);await h.back();assert.equal(closed,1);assert.deepEqual(h.navigation,['/admin/settings','/c/original?keep=1']);
});
test('source admin close returns to saved chat without inspecting Native modal nodes',async()=>{
 const h=nativeNavigationHarness();await h.open('admin');h.context.location.pathname='/';h.context.location.search='';h.sourceState.admin=true;h.api.sync();await new Promise(setImmediate);h.sourceState.admin=false;h.api.sync();await new Promise(setImmediate);assert.equal(h.navigation.at(-1),'/c/original?keep=1');assert.equal(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);
});
test('source admin session may keep its Native personal tab open until explicitly closed',async()=>{
 const h=nativeNavigationHarness(),draft=JSON.parse(JSON.stringify(h.readDraft()));await h.open('admin');h.context.location.pathname='/';h.context.location.search='';h.sourceState.admin=true;h.api.sync();await new Promise(setImmediate);
 // The owning source component keeps the admin session across its modal tabs.
 h.api.sync();await new Promise(setImmediate);assert.deepEqual(h.navigation,['/admin/settings']);assert.equal(h.renders.at(-1)?.native_id,'admin');assert.deepEqual(h.readDraft(),draft);
 h.sourceState.admin=false;h.api.sync();await new Promise(setImmediate);assert.equal(h.navigation.at(-1),'/c/original?keep=1');assert.equal(h.restores.length,0);
});
test('ordinary source settings do not claim admin state or inspect Native modal markup',async()=>{
 const h=nativeNavigationHarness();h.context.document.querySelector=()=>{throw new Error('Native DOM inspection is forbidden');};h.sourceState.admin=false;h.api.sync();await new Promise(setImmediate);assert.equal(h.renders.at(-1)?.native_shell,false);
});
test('persistent source Chat keeps live images and uploads through Native without reimport',async()=>{
 const h=nativeNavigationHarness();h.context.window.__eesNativeDraftV1.persistent=true;h.context.window.__eesNativeDraftV1.attachmentState=()=>({images:true,uploading:true});const live={prompt:'미전송 이미지',files:[{id:'image',type:'image',status:'uploading'}]};h.setDraft(live);await h.open();await h.back();assert.equal(h.restores.length,0);assert.equal(h.readDraft(),live);assert.deepEqual(h.navigation,['/workspace/skills','/c/original?keep=1']);
});
test('runtime owns only supplied slots and registers no document-wide event hooks or observer',()=>{
 const {launcherSource,viewSource}=require('./ees_workspace_ui_fixture.cjs');assert.doesNotMatch(launcherSource,/MutationObserver|document\.addEventListener|sidebar-search-button|sidebar-new-chat-button|settings-tabs-container/);assert.doesNotMatch(viewSource,/MutationObserver|document\.addEventListener|insertAdjacentElement|pane\.parentElement|anchor\.parentElement/);
});

test('source help context is available outside work references and fails closed until chat is ready',()=>{
 const h=controller();h.api.setSelection({mode:'work',workflow_id:'',system_id:''});
 const bridge=h.context.window.__eesNativeWorkV1;assert.equal(bridge.captureReference().kind,'none');assert.deepEqual(JSON.parse(JSON.stringify(bridge.helpContext())),{context_id:h.api.context(),system_id:''});
 const captured=bridge.helpContext();h.api.setSelection({system_id:'EMS'});assert.equal(bridge.helpContext().system_id,'EMS');assert.notEqual(bridge.helpContext().context_id,captured.context_id);assert.equal(captured.system_id,'');
 h.sourceState.chatReady=false;assert.equal(bridge.helpContext(),null);h.sourceState.chatReady=true;h.context.location.pathname='/workspace/skills';assert.equal(bridge.helpContext(),null);
});
test('help question contains only visible question text and keeps context outside its content',()=>{
 const question=html('workUI.helpQuestion(term,context)',{term:{id:'read_tool',name:'정보 읽기'},context:{screen:'정보 읽기 도구',draftName:'점검 조회',kind:'read',secret:'not-visible'}});
 assert.equal(question,'EES Workflow 도움말 ‘정보 읽기’의 뜻과 지금 화면에서 쓰는 방법을 알려줘.');assert.doesNotMatch(question,/read_tool|현재 화면|점검 조회|not-visible/);
});
test('help sends through source once with a frozen reference and never reads or changes the composer',async()=>{
 const h=controller(),original={prompt:'이미 작성한 <검토> & "질문"\n둘째 줄',files:[{id:'upload-1',type:'image',status:'uploading'}],selectedToolIds:['tool-owned'],selectedModels:['model-a'],params:{temperature:.1}},kept=JSON.stringify(original),sent=[];
 h.context.window.__eesNativeDraftV1={read(){throw Error('must not read draft');},restore(){throw Error('must not replace draft');}};
 h.context.window.__eesSourceShellV1.askHelp=async payload=>{sent.push(payload);return {accepted:true};};h.api.setSelection({system_id:'EMS'});
 assert.equal(await h.designer.callbacks.askHelp('뜻을 알려줘 <그대로>',{screen:'도구 작성',term_id:'read_tool',draftName:'점검 조회',secret:'not-visible'}),true);
 assert.equal(sent.length,1);assert.equal(sent[0].question,'뜻을 알려줘 <그대로>');assert.deepEqual(JSON.parse(JSON.stringify(sent[0].reference)),{kind:'help',system_id:'EMS',context_id:h.api.context(),screen:'도구 작성',term_id:'read_tool',title:'점검 조회'});assert.equal(Object.isFrozen(sent[0].reference),true);assert.equal(JSON.stringify(original),kept);assert.equal(h.calls.length,0);
});
test('help refuses missing source or unready chat without a fallback send or composer mutation',async()=>{
 const h=controller();let sends=0;await assert.rejects(h.designer.callbacks.askHelp('질문'),/업무 도우미 연결/);
 h.context.window.__eesSourceShellV1.askHelp=async()=>{sends++;return {accepted:true};};h.sourceState.chatReady=false;
 await assert.rejects(h.designer.callbacks.askHelp('질문'),/업무 도우미 연결/);h.sourceState.chatReady=true;
 await assert.rejects(h.designer.callbacks.askHelp('질문',{screen:'x'.repeat(201)}),/참고 정보/);assert.equal(sends,0);assert.equal(h.calls.length,0);
});
test('help prevents duplicate requests through preflight and the full Native response then reports no-send failure',async()=>{
 const h=controller(),pending=deferred();let calls=0,busy=false;
 h.context.window.__eesSourceShellV1.helpState=()=>({busy});h.context.window.__eesSourceShellV1.askHelp=()=>{calls++;return pending.promise;};
 const first=h.designer.callbacks.askHelp('첫 질문');await assert.rejects(h.designer.callbacks.askHelp('둘째 질문'),/앞선 답변/);
 pending.resolve({accepted:true});busy=true;assert.equal(await first,true);await assert.rejects(h.designer.callbacks.askHelp('셋째 질문'),/앞선 답변/);assert.equal(calls,1);
 busy=false;h.context.window.__eesSourceShellV1.askHelp=async()=>({accepted:false,code:'help_unavailable',message:'도우미 권한을 확인해 주세요.'});
 assert.equal(await h.designer.callbacks.askHelp('다시 질문'),false);assert.equal(h.api.snapshot().error,'');assert.equal(h.calls.length,0);
});
test('help rejects an account change before dispatch and never copies a private draft to another actor',async()=>{
 const h=controller();let sends=0;h.context.window.__eesSourceShellV1.helpState=()=>{h.setAuth('actor-b-token');return {busy:false};};h.context.window.__eesSourceShellV1.askHelp=async()=>{sends++;return {accepted:true};};
 assert.equal(await h.designer.callbacks.askHelp('질문'),false);assert.equal(sends,0);
});
test('late help acceptance cannot focus or repaint another conversation and retains its submitted reference',async()=>{
 const h=controller(),pending=deferred();let payload,focused=0;h.context.window.__eesSourceShellV1.focusComposer=()=>focused++;
 h.context.window.__eesSourceShellV1.askHelp=body=>{payload=body;return pending.promise;};h.api.setSelection({system_id:'EMS'});const before=h.api.context();
 const sending=h.designer.callbacks.askHelp('질문',{screen:'새 절차',title:'원래 초안'});h.context.location.pathname='/c/other';h.api.setSelection({system_id:'OTHER'});pending.resolve({accepted:true});
 assert.equal(await sending,false);assert.equal(payload.reference.context_id,before);assert.equal(payload.reference.system_id,'EMS');assert.equal(payload.reference.title,'원래 초안');assert.equal(focused,0);assert.equal(h.calls.length,0);
});
test('author tools expose help-only metadata while workflow and historical references remain unchanged',()=>{
 const h=controller();h.api.setSelection({mode:'author',tab:'tools',system_id:'EMS',workflow_id:'old-work',run_id:'old-run'});
 const help=h.api.reference();assert.equal(help.kind,'help');assert.equal(help.system_id,'EMS');assert.ok(help.context_id);assert.equal(Object.hasOwn(help,'workflow_id'),false);assert.equal(Object.hasOwn(help,'run_id'),false);
 h.api.setSelection({tab:'overview'});assert.equal(h.api.reference().kind,'none');h.api.setState({capabilities:{actor_id:'a'},workflow:{id:'old-work',revision:7},run:{id:'old-run',workflow_id:'old-work',revision:11,version:3}});assert.equal(h.api.reference().kind,'workspace');assert.equal(h.api.reference().workflow_id,'old-work');assert.equal(h.api.reference().revision,11);
 h.api.setSelection({mode:'work',chat_reference:{kind:'workspace',reference_kind:'historical',workflow_id:'old-work',run_id:'old-run',attempt_id:'kept'}});h.api.setState({run:{id:'old-run'}});assert.equal(h.api.reference().attempt_id,'kept');
});

test('procedure starter questions send visible text with separate help metadata until the starter closes',async()=>{
 const h=controller();let sent,active={screen:'새 업무 절차',draftName:'시험 공장 절차',templateId:'factory_rollout'},synced;
 h.designer.readStartContext=()=>active;h.view.sync=value=>{synced=value;};h.api.setState({capabilities:{actor_id:'a'},workflow:{id:'existing-work',revision:1},run:{id:'existing-run',workflow_id:'existing-work',revision:1}});h.api.setSelection({mode:'author',tab:'overview',system_id:'EMS',workflow_id:'existing-work',run_id:'existing-run'});
 h.designer.callbacks.startContextChanged(active);assert.equal(synced.procedure_start.draftName,'시험 공장 절차');
 h.context.window.__eesSourceShellV1.askHelp=async value=>{sent=value;return {accepted:true};};
 const reference=h.api.reference();assert.equal(reference.kind,'help');assert.equal(Object.hasOwn(reference,'workflow_id'),false);
 await h.api.handleClick({dataset:{action:'procedure_question',questionIndex:'0'}});
 assert.equal(sent.question,'신규 공장 횡전개 예시를 복사해서 우리 공장에 맞게 고치고 싶어');assert.equal(sent.reference.title,'시험 공장 절차');assert.equal(sent.reference.screen,'새 업무 절차');assert.equal(sent.reference.kind,'help');assert.equal(Object.hasOwn(sent.reference,'workflow_id'),false);assert.equal(h.calls.length,0);
 active=null;h.designer.callbacks.startContextChanged(null);assert.equal(synced.procedure_start,null);assert.equal(h.api.reference().kind,'workspace');assert.equal(h.api.reference().workflow_id,'existing-work');
 sent=null;await h.api.handleClick({dataset:{action:'procedure_question',questionIndex:'1'}});assert.equal(sent,null);
});
test('procedure question sends the visible translation unchanged while preserving index and length guards',async()=>{
 const h=controller(),sent=[];h.designer.readStartContext=()=>({screen:'New procedure',draftName:'Factory guide'});h.api.setSelection({mode:'author',tab:'overview',system_id:'EMS'});
 h.context.window.__eesSourceShellV1.askHelp=async value=>{sent.push(value);return {accepted:true};};
 const question='What should I decide first when starting a blank procedure?';
 await h.api.handleClick({dataset:{action:'procedure_question',questionIndex:'2',question}});
 assert.equal(sent.length,1);assert.equal(sent[0].question,question);assert.equal(sent[0].reference.title,'Factory guide');assert.equal(sent[0].reference.screen,'New procedure');
 for(const questionIndex of ['-1','3','NaN'])await h.api.handleClick({dataset:{action:'procedure_question',questionIndex,question}});
 await assert.rejects(h.api.handleClick({dataset:{action:'procedure_question',questionIndex:'2',question:'x'.repeat(8001)}}),/질문을 확인/);assert.equal(sent.length,1);
});
test('procedure question choices reject unavailable or invalid context without dispatch',async()=>{
 const h=controller();let sends=0;h.designer.readStartContext=()=>({screen:'새 업무 절차'});h.api.setSelection({mode:'author',tab:'overview'});
 h.context.window.__eesSourceShellV1.askHelp=async()=>{sends++;return {accepted:true};};
 for(const questionIndex of ['-1','3','NaN'])await h.api.handleClick({dataset:{action:'procedure_question',questionIndex}});
 h.api.setSelection({mode:'work'});await h.api.handleClick({dataset:{action:'procedure_question',questionIndex:'0'}});assert.equal(sends,0);assert.equal(h.calls.length,0);
});
test('runtime keeps the three approved questions and has no old right-side introduction or fill-only copy',()=>{
 const {viewSource,launcherSource}=require('./ees_workspace_ui_fixture.cjs');assert.doesNotMatch(viewSource,/function workProcedureStartHTML|질문을 입력창에 채웁니다/);assert.doesNotMatch(launcherSource,/bridge\.restore|draft\.prompt/);
 const questions=html('workUI.procedureQuestions');assert.equal(questions.length,3);assert.equal(questions[2],'빈 절차로 시작하면 무엇부터 정하나요?');
});

test('input save keeps mutation controls busy until the acknowledged state finishes refreshing',async()=>{
 const h=controller(),pending=deferred(),reading=deferred(),busy=[];let dialogs=0,acknowledgements=0;
 h.api.setSelection({run_id:'r',job_id:'j'});h.api.setState({run:{id:'r',revision:1,definition:{nodes:{j:{mode:'human'}}},jobs:{j:{}}}});
 h.view.setBusy=value=>busy.push(value);h.view.readInputs=()=>({inputs:{note:'new'},revision:1,key:'r/j',serial:1});h.view.clearInputs=()=>acknowledgements++;
 h.setDialog(()=>{dialogs++;return Promise.resolve(false);});
 h.setReply(call=>call.body?.action==='save_inputs'?{ok:true,revision:2}:call.url.startsWith('/api/ees-work/workspace?')?(reading.resolve(),pending.promise):{ok:true});
 const saving=h.api.handleClick({dataset:{action:'save_inputs'}});await reading.promise;
 assert.equal(acknowledgements,1);assert.equal(busy.at(-1),true);await h.api.handleClick({dataset:{action:'confirm'}});assert.equal(dialogs,0);
 pending.resolve({ok:true,systems:[],workflows:[],runs:[],run:{id:'r',revision:2,inputs:{note:'new'},jobs:{j:{}}}});await saving;
 assert.equal(busy.at(-1),false);assert.equal(h.api.snapshot().state.run.revision,2);
});
test('review save cannot continue confirmation after its refresh loses the selected work context',async()=>{
 const h=controller(),pending=deferred(),reading=deferred();let dialogs=0;
 h.api.setSelection({run_id:'r',job_id:'j'});h.api.setState({run:{id:'r',revision:1,definition:{nodes:{j:{mode:'ai',result_block:'ai_review'}}},jobs:{j:{attempt_id:'a'}}}});
 h.view.readReview=()=>({dirty:true,inputs:{text:'edited'},attempt_id:'a',result_revision:1,revision:0,key:'r/j',serial:1});h.view.clearReview=()=>{};
 h.setDialog(()=>{dialogs++;return Promise.resolve(false);});
 h.setReply(call=>call.body?.action==='save_review_draft'?{ok:true,run:{jobs:{j:{review_draft:{revision:1,text:'edited'}}}}}:call.url.startsWith('/api/ees-work/workspace?')?(reading.resolve(),pending.promise):{ok:true});
 const confirming=h.api.handleClick({dataset:{action:'confirm'}});await reading.promise;h.api.setSelection({job_id:'other'});
 pending.resolve({ok:true,run:{id:'r',revision:2,jobs:{j:{}}}});await confirming;assert.equal(dialogs,0);
});
test('an explicit early navigation survives initial saved-selection restoration and late startup reads',async()=>{
 const h=controller(),startup=deferred();h.api.setRestored(false);let reads=0;
 const saved={ok:true,systems:['EMS'],workflows:[],runs:[],ui_state:{revision:5,state:{selection:{mode:'work',tab:'current',workflow_id:'old-work',run_id:'old-run',job_id:'old-job',system_id:'EMS'}}}};
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?(++reads===1?startup.promise:saved):{ok:true});
 const first=h.api.refresh();await h.api.handleClick({dataset:{action:'mode',mode:'work'}});startup.resolve(saved);await first;
 assert.equal(h.api.snapshot().selection.tab,'overview');assert.equal(h.api.snapshot().selection.job_id,'');assert.equal(h.api.snapshot().selection.system_id,'EMS');
});
test('early selection patches are cleared on account reset and do not replace another account restoration',async()=>{
 const h=controller();h.api.setRestored(false);await h.api.select({system_id:'CHOICE',tab:'records'},{fetch:false});
 h.api.reset();h.setAuth('account-b');h.api.setIdentity();
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,systems:['OTHER'],workflows:[],runs:[],ui_state:{revision:8,state:{selection:{system_id:'OTHER',tab:'overview',workflow_id:'allowed-b'}}}}:{ok:true});
 await h.api.refresh();assert.equal(h.api.snapshot().selection.system_id,'OTHER');assert.equal(h.api.snapshot().selection.tab,'overview');assert.equal(h.api.snapshot().selection.workflow_id,'allowed-b');
});
test('history expansion restoration uses exact attempt keys and the current panel position',()=>{
 const details=[{dataset:{key:'history-old'},open:false},{dataset:{key:'history-other'},open:true}],content={scrollTop:0};
 const host={querySelectorAll:selector=>{assert.equal(selector,'details[data-key]');return details;},querySelector:selector=>{assert.equal(selector,'#ees-work-content');return content;}};
 html('workRestorePanelPosition(host,position)',{host,position:{expanded:['history-old','history-missing'],scroll:180}});
 assert.equal(details[0].open,true);assert.equal(details[1].open,false);assert.equal(content.scrollTop,180);
 html('workRestorePanelPosition(host,null)',{host});assert.equal(details[0].open,true);
 const out=html('workHistoryHTML(run)',{run:{attempts:[{id:'old',number:1},{id:'other',number:2}]}});
 assert.match(out,/data-key="history-old"/);assert.match(out,/data-key="history-other"/);
});
test('real view list reader returns an isolated snapshot without an undefined helper',()=>{
 const snapshot={state:{run:{id:'r',jobs:{j:{attempt_id:'a',result:{items:[{id:'one',selected:true}]}}}}},selection:{job_id:'j'}};
 const context=renderer({snapshot});run(context,'var view=createWorkView({callbacks:{}});view.sync(snapshot)');
 const first=run(context,'view.readList()');assert.equal(first.items[0].id,'one');first.items[0].selected=false;
 assert.equal(run(context,'view.readList().items[0].selected'),true);
});
test('assignment labels use only the permitted Native people list and preserve principal kind',()=>{
 const node={assignee:{kind:'group',id:'same'}},saved={claim_actor:'same'},people=[{label:'허용된 그룹',value:{kind:'group',id:'same'}}];
 const out=html('workAssignmentHTML(node,saved,people)',{node,saved,people});assert.match(out,/배정된 그룹 · 허용된 그룹/);assert.match(out,/현재 담당 · 이름 확인 필요/);assert.doesNotMatch(out,/same/);
 assert.match(html('workAssignmentHTML(node,saved,people)',{node:{assignee:{kind:'user',id:'unknown-id'}},saved:{},people}),/이름 확인 필요/);
});
test('new delivery effect and retry failures are translated without masking human explanations',()=>{
 for(const code of ['delivery_unconfigured','effect_criterion_not_met','effect_observation_unknown','read_retry_deadline','read_retry_source_changed','zero_selection_policy_required'])assert.notEqual(html('workReasonText(code)',{code}),code);
 assert.equal(html('workReasonText("담당자가 근거를 다시 확인합니다")'),'담당자가 근거를 다시 확인합니다');
 const out=html('workRequestHTML(request)',{request:{state:'failed',reported_complete:true,effect_verified:false,reason:'effect_criterion_not_met'}});assert.doesNotMatch(out,/effect_criterion_not_met/);assert.match(out,/효과 확인 실패/);
});
test('list inclusion is a local preview and candidates are never selected by default',()=>{
 const result={items:[{id:'CR-1',title:'actual'}],suggestions:[{id:'CR-2',title:'candidate',reason:'review required'}]};
 const items=html('workListItems(result)',{result});assert.equal(items[0].selected,true);assert.equal(items[1].selected,false);
 const out=html('workListHTML(saved)',{saved:{result}});assert.match(out,/data-list-include/);assert.match(out,/목록 확정 \(1건\)/);assert.match(out,/확인 후보 · 미확정/);
 assert.doesNotMatch(out,/data-item-id="CR-2"[^>]* checked/);
});
test('saved human additions retain their source label and never increase the immutable lookup count',()=>{
 const original={id:'original',job_id:'j',result:{items:[{id:'CR-1'},{id:'CR-2'}]}},amended={id:'amended',job_id:'j',result:{amendment:{previous_attempt:'original'},items:[{id:'CR-1'},{id:'MANUAL',source:{kind:'human_added'}}]}};
 const current=html('workListSourceAttempt(run,"amended")',{run:{attempts:[original,amended]}});assert.equal(current.id,'original');assert.equal(current.result.items.length,2);
 const out=html('workListHTML(saved,{sourceCount:2})',{saved:{result:amended.result,decisions:{'CR-1':{verdict:'completed'}}}});
 assert.match(out,/조회 2건/);assert.match(out,/포함 2 · 추가 1 · 제외 0/);assert.match(out,/사람이 추가 · 원본 조회 확인 전/);
 assert.equal(html('workListSourceAttempt(run,"amended")',{run:{attempts:[amended]}}),null);
 assert.equal(html('workListSourceAttempt(run,"amended")',{run:{attempts:[{...original,evidence_access:'requires_current_source_access'},amended]}}),null);
 assert.match(html('workListHTML(saved,{sourceCount:null})',{saved:{result:amended.result}}),/원본 조회 건수 확인 필요/);
});
test('failed lookup hides previous payload while partial keeps explicit incompleteness',()=>{
 const saved={status:'failed',result:{items:[{id:'private-old',name:'old value'}]}};
 const out=html('workListHTML(saved)',{saved});assert.doesNotMatch(out,/private-old|old value/);assert.match(out,/이전 결과는 보여주지 않습니다/);
 assert.match(html('workListHTML(saved)',{saved:{...saved,status:'partial'}}),/부분 결과 · 미확인/);
});
test('zero included items can be saved while completion policy remains explicitly unresolved',()=>{
 const out=html('workListHTML(saved)',{saved:{result:{items:[{id:'CR-1',selected:false}]}}});
 assert.match(out,/data-action="save_list_selection" data-mutation class="ew-secondary"/);assert.match(out,/data-action="confirm_list"[^>]* disabled/);assert.match(out,/완료 정책이 정해지지 않았습니다/);
});
test('a completed empty lookup permits explicit additions without pretending it was never executed',()=>{
 const out=html('workListHTML(saved)',{saved:{attempt_id:'empty',status:'awaiting_confirmation',result:{items:[],completeness:'complete'}}});
 assert.match(out,/조회 0건/);assert.match(out,/data-action="add_list_item"/);assert.match(out,/data-action="save_list_selection"/);assert.match(out,/data-action="confirm_list"[^>]* disabled/);assert.doesNotMatch(out,/아직 저장된 결과/);
 assert.match(html('workListHTML({})'),/아직 저장된 결과/);assert.doesNotMatch(html('workListHTML(saved)',{saved:{status:'failed',result:{items:[]}}}),/add_list_item|조회 0건/);
});
test('read-only report cannot edit or save and unavailable dispatch is never clickable',()=>{
 const saved={attempt_id:'a',result:{text:'original'},review_draft:{text:'human draft',revision:2}};
 const editable=html('workReviewDraftHTML({completion:{kind:"delivery"}},saved)',{saved});assert.match(editable,/human draft/);assert.match(editable,/data-action="send_review_draft" disabled/);
 const readonly=html('workReviewDraftHTML({},saved,{readOnly:true})',{saved});assert.match(readonly,/<textarea[^>]* readonly/);assert.doesNotMatch(readonly,/data-action="save_review_draft"/);
 const confirmed=html('workReviewDraftHTML({},saved)',{saved:{...saved,decisions:{job:{verdict:'completed'}}}});assert.doesNotMatch(confirmed,/data-action="save_review_draft"/);
});
test('revoked evidence never redisplays a locally preserved list or review draft',()=>{
 const saved={evidence_access:'requires_current_source_access'},listDraft={items:[{id:'private-item',name:'private-list',selected:true}]},reviewDraft={inputs:{text:'private-review'}};
 assert.doesNotMatch(html('workListHTML(saved,{listDraft})',{saved,listDraft}),/private-list|private-item|data-list-include/);
 assert.doesNotMatch(html('workReviewDraftHTML({},saved,{reviewDraft})',{saved,reviewDraft}),/private-review|textarea/);
});
test('request reviewer and requester controls use distinct current capabilities',()=>{
 const request={id:'request',actor:'requester',state:'approval_pending',approvals:[]};
 const reviewer=html('workRequestHTML(request,job)',{request,job:{actor_id:'reviewer',can_request:false,can_review_request:true,can_reconcile:false}});
 assert.match(reviewer,/data-action="approve_request"/);assert.doesNotMatch(reviewer,/data-action="reconcile_request"/);
 assert.doesNotMatch(html('workRequestHTML(request,job)',{request,job:{actor_id:'requester',can_review_request:true}}),/data-action="approve_request"/);
 assert.doesNotMatch(html('workRequestHTML(request,job)',{request:{...request,approvals:[{actor:'reviewer'}]},job:{actor_id:'reviewer',can_review_request:true}}),/data-action="approve_request"/);
});
test('failed or stale report never permits editing a previous result as current evidence',()=>{
 const saved={attempt_id:'a',result:{text:'previous body'}};
 const failed=html('workReviewDraftHTML({},saved)',{saved:{...saved,status:'failed'}});assert.doesNotMatch(failed,/previous body|textarea|save_review_draft/);
 const stale=html('workReviewDraftHTML({},saved)',{saved:{...saved,status:'review_required',result_stale:true}});assert.match(stale,/previous body/);assert.match(stale,/<textarea[^>]* readonly/);assert.doesNotMatch(stale,/save_review_draft/);assert.match(stale,/선행 근거가 바뀌었습니다/);
});
test('historical values compare only the stored shared input without replacing it',()=>{
 const attempt={inputs:{shared:'old',run:'prior-run'},snapshot:{job:{inputs:[{id:'shared',name:'공유 값',scope:'workflow'},{id:'run',scope:'run'}]}}};
 const out=html('workHistoricalValuesHTML(attempt,current)',{attempt,current:{shared:'new',run:'today'}});
 assert.match(out,/old/);assert.match(out,/prior-run/);assert.equal((out.match(/지금과 다름/g)||[]).length,1);assert.doesNotMatch(out,/new|today/);
 assert.doesNotMatch(html('workHistoricalValuesHTML(attempt,current)',{attempt:{...attempt,evidence_access:'requires_current_source_access'},current:{shared:'new'}}),/old|prior-run/);
});
test('records are scoped and put active runs first without inventing a date range',()=>{
 const runs=[{id:'old',workflow_id:'w',status:'completed',created_at:'2026-10-02',progress:{}},{id:'open',workflow_id:'w',status:'open',created_at:'2026-10-01',progress:{}},{id:'other',workflow_id:'x',status:'open',progress:{}}];
 const out=html('workRunRecordsHTML(runs,"w","Saved name")',{runs});assert.ok(out.indexOf('data-run-id="open"')<out.indexOf('data-run-id="old"'));assert.doesNotMatch(out,/data-run-id="other"|최근 3개월/);
});
test('asking about a historical record only changes private reference and never dispatches',async()=>{
 const h=controller();h.context.document.querySelector=()=>({focus(){}});h.api.setSelection({run_id:'r',workflow_id:'w'});h.api.setState({run:{id:'r',workflow_id:'w',version:1,attempts:[{id:'a',job_id:'j',number:2,created_at:'then'}]}});
 await h.api.handleClick({dataset:{action:'ask_record',jobId:'j'}});assert.equal(h.calls.length,0);assert.equal(h.api.reference().attempt_id,'a');assert.equal(h.api.reference().result_revision,2);
 await h.api.select({job_id:'other'},{fetch:false});assert.equal(h.api.snapshot().selection.chat_reference,null);
});
test('question from a historical row preserves its exact attempt instead of the newest row',async()=>{
 const h=controller();h.context.document.querySelector=()=>({focus(){}});h.api.setSelection({run_id:'r',workflow_id:'w'});h.api.setState({run:{id:'r',workflow_id:'w',version:1,revision:9,attempts:[{id:'old',job_id:'j',number:1,created_at:'2026-10-01'},{id:'new',job_id:'j',number:2,created_at:'2026-10-02'}]}});
 await h.api.handleClick({dataset:{action:'ask_record',jobId:'j',attemptId:'old'}});assert.equal(h.api.reference().attempt_id,'old');assert.equal(h.api.reference().reference_kind,'historical');assert.equal(h.api.reference().revision,9);assert.equal(h.calls.length,0);
 await assert.rejects(h.api.handleClick({dataset:{action:'ask_record',jobId:'j',attemptId:'missing'}}),/기록이 없습니다/);assert.equal(h.api.reference().attempt_id,'old');assert.equal(h.calls.length,0);
});
test('draft save sends immutable attempt and both revisions without executing or deciding',async()=>{
 const h=controller();h.api.setSelection({run_id:'r',workflow_id:'w',job_id:'j'});h.api.setState({run:{id:'r',revision:5,jobs:{j:{attempt_id:'a',can_decide:true}}}});
 h.view.readReview=()=>({dirty:true,inputs:{text:'edited'},attempt_id:'a',result_revision:2,revision:3,key:'draft-key',serial:4});let acknowledged;
 h.view.clearReview=(...args)=>{acknowledged=args;};h.setReply(call=>call.body?.action==='save_review_draft'?{ok:true,run:{jobs:{j:{review_draft:{revision:4,text:'edited'}}}}}:{ok:true,systems:[],workflows:[],runs:[],ui_state:{revision:0,state:{}}});
 await h.api.handleClick({dataset:{action:'save_review_draft'}});const writes=h.calls.filter(call=>call.body?.action);assert.equal(writes.length,1);assert.equal(writes[0].body.attempt_id,'a');assert.equal(writes[0].body.review_revision,3);assert.equal(writes[0].body.expected_revision,5);assert.equal(writes[0].body.result_revision,2);assert.deepEqual(acknowledged,['draft-key',4,4,'edited']);
});
test('late draft save cannot acknowledge or repaint after another work target is selected',async()=>{
 const h=controller(),pending=deferred();h.api.setSelection({run_id:'r',job_id:'j'});h.api.setState({run:{id:'r',revision:5,jobs:{j:{attempt_id:'a'}}}});
 h.view.readReview=()=>({dirty:true,inputs:{text:'kept'},attempt_id:'a',result_revision:2,revision:0});let acknowledgements=0;h.view.clearReview=()=>acknowledgements++;
 h.setReply(()=>pending.promise);const waiting=h.api.handleClick({dataset:{action:'save_review_draft'}});h.api.setSelection({job_id:'other'});pending.resolve({ok:true,run:{jobs:{j:{review_draft:{revision:1,text:'kept'}}}}});await waiting;assert.equal(acknowledgements,0);assert.equal(h.calls.length,1);
});

test('request fields follow native schema types and bindings, with reason outside EES values',()=>{
 const node={tool_contract_id:'restart',inputs:[{id:'wait',type:'text',name:'old'},{id:'stop',type:'text'},{id:'reason',type:'text'}],argument_bindings:{timeout:{input:'wait'},mode:{input:'stop'}}},tools=[{id:'restart',input_schema:{type:'object',required:['timeout'],properties:{timeout:{type:'integer',title:'종료 대기',minimum:0,maximum:300},mode:{type:'string',enum:['graceful','force']}}}}];
 const fields=html('workRequestFields(node,tools)',{node,tools});assert.equal(fields.length,2);assert.equal(fields[0].type,'number');assert.equal(fields[0].id,'wait');assert.equal(fields[1].type,'single');assert.equal(fields.some(field=>field.id==='reason'),false);
 const out=html('workInputHTML(field,60)',{field:fields[0]});assert.match(out,/type="number" step="1" min="0" max="300"/);
 assert.equal(html('workRequestFields(node,[])',{node}),null);
});
function requestProposalFixture(){
 const node={id:'j',type:'j',result_block:'change_request',tool_contract_id:'restart',inputs:[{id:'wait',scope:'run'},{id:'stop',scope:'run'},{id:'target'},{id:'hidden',scope:'run'},{id:'fixed',scope:'run'},{id:'setting',scope:'workflow'},{id:'factory',scope:'factory'}],argument_bindings:{timeout:{input:'wait'},mode:'stop',fixed:{constant:false}}};
 const tools=[{id:'restart',input_schema:{type:'object',properties:{timeout:{type:'integer'},mode:{type:'string',enum:['graceful','force']},target:{type:'string'},fixed:{type:'boolean'},setting:{type:'string'},factory:{type:'string'}}}}];
 const runState={id:'r',workflow_id:'w',revision:2,inputs:{wait:60,stop:'graceful',target:'kept',hidden:'private kept'},definition:{nodes:{j:node}}};
 const payload=values=>({proposal_kind:'inputs',workflow_id:'w',run_id:'r',job_id:'j',base_revision:2,proposal:values});
 return {node,tools,runState,payload};
}
for(const [kind,values,missingTools] of [['unbound',{wait:30,hidden:'unseen suggestion'},false],['constant',{fixed:true},false],['unavailable schema',{wait:30},true]])test('change request proposal rejects '+kind+' inputs before review',()=>{
 const {tools,runState,payload}=requestProposalFixture();
 assert.throws(()=>html('workInputProposal(payload,runState,"j",tools)',{payload:payload(values),runState,tools:missingTools?[]:tools}),/현재 진행 건·작업·저장 버전과 다른 입력 제안/);
 assert.equal(runState.inputs.hidden,'private kept');assert.equal(runState.inputs.wait,60);
});
test('change request proposal preserves visible bindings typed values and setting scope boundaries',()=>{
 const {node,tools,runState,payload}=requestProposalFixture(),values={wait:0,stop:'force',target:'new target'};
 const accepted=html('workInputProposal(payload,runState,"j",tools)',{payload:payload(values),runState,tools});assert.deepEqual(JSON.parse(JSON.stringify(accepted)),values);
 const fields=html('workRequestFields(node,tools)',{node,tools}).filter(field=>!field.constant&&(field.scope || 'run')==='run');assert.deepEqual(Array.from(fields,field=>field.id),Object.keys(values));
 assert.match(html('workInputProposalBar({values},node)',{values:accepted,node}),/3칸/);
 for(const name of ['setting','factory'])assert.throws(()=>html('workInputProposal(payload,runState,"j",tools)',{payload:payload({[name]:'do not change'}),runState,tools}),/다른 입력 제안/);
 node.result_block='values';assert.equal(html('workInputProposal(payload,runState,"j",[])',{payload:payload({hidden:'ordinary input'}),runState}).hidden,'ordinary input');
});
test('request proposal controller rejects hidden values before preview and applies only reviewed fields',()=>{
 const h=controller(),{tools,runState,payload}=requestProposalFixture();let inputs={...runState.inputs},applied=0;
 h.api.setSelection({mode:'work',system_id:'EMS',workflow_id:'w',run_id:'r',job_id:'j',tab:'current'});h.api.setState({run:runState,operations:{tools}});
 h.view.readInputs=()=>({inputs,revision:2});h.view.applyInputValues=values=>{applied++;inputs={...inputs,...values};};
 assert.throws(()=>h.api.previewInputProposal(payload({wait:30,hidden:'unseen suggestion'})),/다른 입력 제안/);assert.equal(h.renders.length,0);assert.equal(applied,0);
 h.api.previewInputProposal(payload({wait:30,stop:'force'}));assert.deepEqual(Object.keys(h.renders.at(-1).state.input_proposal.values),['wait','stop']);h.api.applyInputProposal();
 assert.equal(applied,1);assert.equal(inputs.wait,30);assert.equal(inputs.stop,'force');assert.equal(inputs.hidden,'private kept');assert.equal(runState.inputs.wait,60);assert.equal(h.calls.length,0);
});
test('request proposal cannot apply a field hidden by a later schema refresh',()=>{
 const h=controller(),{tools,runState,payload}=requestProposalFixture();let applied=0;
 h.api.setSelection({mode:'work',system_id:'EMS',workflow_id:'w',run_id:'r',job_id:'j',tab:'current'});h.api.setState({run:runState,operations:{tools}});
 h.view.readInputs=()=>({inputs:{...runState.inputs},revision:2});h.view.applyInputValues=()=>{applied++;};
 h.api.previewInputProposal(payload({wait:30}));const timeout=tools[0].input_schema.properties.timeout;delete tools[0].input_schema.properties.timeout;
 assert.throws(()=>h.api.applyInputProposal(),/다른 입력 제안/);assert.equal(applied,0);assert.equal(runState.inputs.wait,60);assert.equal(h.calls.length,0);
 tools[0].input_schema.properties.timeout=timeout;h.api.applyInputProposal();assert.equal(applied,1);assert.equal(h.calls.length,0);
});
test('stored answers from the retired start form are not sent on the next start',async()=>{
 const h=stagePreviewFixture();h.api.setSelection({system_id:'EMS',workflow_id:'w',factory_id:'factory',start_inputs:{w:{note:'이전 입력'}},start_groups:{w:['old-group']}});
 await h.api.handleClick({dataset:{action:'start_run'}});const start=h.calls.find(call=>call.body?.action==='start_run');assert.deepEqual(start.body.inputs,{});assert.equal(Object.hasOwn(start.body,'sharing'),false);
});
test('item verdict options stay pending and AI suggestions cannot enable final confirmation',()=>{
 const job={result_block:'item_verdict',judgments:[{id:'approved',label:'승인',status:'completed'},{id:'unknown',label:'판단 불가',status:'unknown'}]},saved={result:{items:[{id:'one',ai_suggestion:'completed'},{id:'two'}]}};
 const out=html('workResultHTML(job,saved,{verdictDraft:{one:{verdict:"completed",judgment_id:"approved"}}})',{job,saved});assert.match(out,/내 선택 · 확정 전 · 자동 저장/);assert.match(out,/data-action="confirm_verdicts"[^>]* disabled/);assert.match(out,/value="approved" data-verdict="completed" data-judgment-id="approved" selected>승인/);
 const ready=html('workResultHTML(job,saved,{verdictDraft:{one:{verdict:"completed",judgment_id:"approved"},two:{verdict:"unknown"}}})',{job,saved});assert.doesNotMatch(ready,/data-action="confirm_verdicts"[^>]* disabled/);
});
test('A7 has automatic save status and no save button, and basis cards expose actual time',()=>{
 const out=html('workReviewDraftHTML({},saved,{reviewDraft:{dirty:true,inputs:{text:"new"}}})',{saved:{attempt_id:'a',result:{text:'old'}}});assert.match(out,/자동 저장 대기 중/);assert.doesNotMatch(out,/data-action="save_review_draft"/);
 assert.match(html('workMessageReferenceHTML({kind:"workspace",workflow_id:"w",created_at:"2026-10-05T07:00:00Z"},"m")'),/기준 시각/);
 assert.match(html('workPartialSourceHTML({snapshot:{prerequisite_sources:{source:{status:"partial"}}}})'),/부분 결과에서 시작함/);
});
test('navigation flushes edits made while an older review autosave is still in flight',async()=>{
 const h=controller(),first=deferred(),started=deferred();let text='first',savedText='base',serial=1,revision=0,saves=0;
 h.api.setSelection({run_id:'r',job_id:'j'});const state={run:{id:'r',revision:1,definition:{nodes:{j:{result_block:'ai_review'}}},jobs:{j:{attempt_id:'a'}}}};h.api.setState(state);
 h.view.readReview=()=>({dirty:text!==savedText,inputs:{text},serial,revision,attempt_id:'a',result_revision:1,key:'key'});h.view.clearReview=(key,ack,rev,value)=>{savedText=value;revision=rev;};
 h.setReply(call=>{if(call.body?.action==='save_review_draft'){saves++;if(saves===1){started.resolve();return first.promise;}return {ok:true,run:{jobs:{j:{review_draft:{revision:2,text:call.body.text}}}}};}return {ok:true,...state,systems:[],workflows:[],runs:[]};});
 const saving=h.api.handleClick({dataset:{action:'save_review_draft'}});await started.promise;text='latest';serial++;
 const navigating=h.api.select({job_id:'next'},{fetch:false});first.resolve({ok:true,run:{jobs:{j:{review_draft:{revision:1,text:'first'}}}}});await saving;await navigating;
 assert.equal(saves,2);assert.equal(savedText,'latest');assert.equal(h.api.snapshot().selection.job_id,'next');
});
test('failed automatic review save keeps the current work and preserves its draft',async()=>{
 const h=controller();h.api.setSelection({run_id:'r',job_id:'j'});h.api.setState({run:{id:'r',revision:1,definition:{nodes:{j:{result_block:'ai_review'}}},jobs:{j:{attempt_id:'a'}}}});
 h.view.readReview=()=>({dirty:true,inputs:{text:'kept'},attempt_id:'a',result_revision:1,revision:0});h.setReply(()=>({ok:false,error:{message:'save failed'}}));
 assert.equal(await h.api.select({job_id:'next'},{fetch:false}),null);assert.equal(h.api.snapshot().selection.job_id,'j');assert.match(h.api.snapshot().error,/save failed/);
});
test('same-status custom words retain distinct pending IDs and final immutable wording',()=>{
 const job={result_block:'item_verdict',judgments:[{id:'accepted',label:'승인',status:'completed'},{id:'conditional',label:'조건부 승인',status:'completed'}]},saved={result:{items:[{id:'one'}]}};
 const out=html('workResultHTML(job,saved,{verdictDraft:{one:{judgment_id:"conditional",verdict:"completed"}}})',{job,saved});
 assert.match(out,/value="conditional" data-verdict="completed" data-judgment-id="conditional" selected>조건부 승인/);assert.doesNotMatch(out,/value="accepted"[^>]* selected/);
 const final=html('workResultHTML(job,saved)',{job,saved:{...saved,status:'completed',decisions:{one:{verdict:'completed',note:'선택한 판정: 조건부 승인 (conditional)'}}}});assert.match(final,/선택한 판정: 조건부 승인/);assert.doesNotMatch(final,/data-item-verdict|data-action="confirm_verdicts"/);
 const legacy=html('workResultHTML(job,saved)',{job,saved:{...saved,status:'completed',result:{items:[{id:'one'},{id:'optional',required:false}]},decisions:{one:{verdict:'completed'}}}});assert.doesNotMatch(legacy,/data-action="confirm_verdicts"/);
});
test('partial provenance survives a failed human verdict without changing its primary status',()=>{
 const attempt={snapshot:{prerequisite_sources:{source:{status:'failed',attempt_id:'source-attempt'}}}},run={attempts:[{id:'source-attempt',status:'partial',result:{completeness:'partial'}}]};
 assert.match(html('workPartialSourceHTML(attempt,run)',{attempt,run}),/부분 결과에서 시작함/);
 assert.match(html('workResultHTML({result_block:"item_verdict"},{status:"failed",result:{completeness:"partial",items:[]}})'),/부분 결과/);
});
test('private verdict autosave persists exact term without deciding and restores after reload',async()=>{
 const h=controller();h.api.setSelection({run_id:'r',job_id:'j'});h.api.setState({run:{id:'r',jobs:{j:{attempt_id:'a',decisions:{}}}}});
 const target={dataset:{itemId:'one'},value:'conditional',selectedOptions:[{dataset:{verdict:'completed',judgmentId:'conditional'}}],closest:selector=>selector==='[data-ees-work]'?{}:null,matches:selector=>selector==='[data-item-verdict]'};
 h.api.handleEvent({type:'change',target});for(const callback of [...h.timers.values()])callback();await new Promise(setImmediate);
 const writes=h.calls.filter(call=>call.body);assert.equal(writes.length,1);assert.equal(writes[0].body.action,'save_ui');assert.deepEqual(writes[0].body.state.selection.verdict_drafts['r/j/a'].one,{verdict:'completed',judgment_id:'conditional'});
 const other=controller();other.api.setRestored(false);other.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?{ok:true,ui_state:{revision:1,state:writes[0].body.state},systems:[],workflows:[],runs:[]}:{ok:true});await other.api.refresh();assert.equal(other.api.snapshot().selection.verdict_drafts['r/j/a'].one.judgment_id,'conditional');
});
test('private draft storage failure is visible and never discards pending selection',async()=>{
 const h=controller();h.api.setSelection({run_id:'r',job_id:'j',request_reasons:{'r/j':'x'.repeat(40000)}});h.api.setState({run:{id:'r',jobs:{j:{attempt_id:'a',decisions:{}}}}});
 await h.api.handleClick({dataset:{action:'retry_private_save'}});for(const callback of [...h.timers.values()])callback();await new Promise(setImmediate);
 assert.match(h.api.snapshot().error,/자동 저장 실패/);assert.equal(h.api.snapshot().selection.request_reasons['r/j'].length,40000);assert.equal(h.calls.length,0);
});
test('schema field ordering is not an edit while changed values retain save protection',()=>{
 const context=renderer();run(context,'var drafts=createWorkInputDrafts();var original={target:"AP",stop:"graceful",wait:0,nested:{b:false,a:""}};drafts.edit("request",{nested:{a:"",b:false},wait:0,stop:"graceful",target:"AP"},1,original)');
 assert.equal(run(context,'drafts.read("request",original,1).dirty'),false);
 run(context,'drafts.edit("request",{target:"AP",stop:"graceful",wait:1,nested:{a:"",b:false}},1,original)');assert.equal(run(context,'drafts.read("request",original,1).dirty'),true);
 assert.equal(run(context,'workValuesEqual({a:[1,2]},{a:[2,1]})'),false);assert.equal(run(context,'workValuesEqual({a:false},{a:0})'),false);assert.equal(run(context,'workValuesEqual({a:""},{})'),false);
});
test('missing evidence and external request URLs never become local undefined links',()=>{
 for(const value of [undefined,null,'','   ',{},false])assert.equal(html('workUI.safeURL(value)',{value}),'');
 assert.doesNotMatch(html('workChecklistHTML([{id:"a",name:"A"}],{})'),/근거 열기|href=/);
 assert.doesNotMatch(html('workRequestHTML({},{})'),/EES에서 보기|href=/);
 assert.match(html('workChecklistHTML([{id:"a",url:"https://example.invalid/evidence"}],{})'),/https:\/\/example.invalid\/evidence/);
});


const uuidV4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const httpCrypto=()=>({getRandomValues:bytes=>crypto.webcrypto.getRandomValues(bytes)});
test('shared ID helper prefers the native randomUUID with its receiver',()=>{
 const expected='12345678-1234-4234-8234-123456789abc';let calls=0;
 const provider={randomUUID(){assert.equal(this,provider);calls++;return expected;},getRandomValues(){assert.fail('native UUID must be preferred');}};
 assert.equal(html('workUI.newId()',{crypto:provider}),expected);assert.equal(calls,1);
});
test('shared ID fallback sets UUID version and variant while preserving random bytes',()=>{
 for(const fill of [0,255]){
  let calls=0;const provider={getRandomValues(bytes){assert.equal(this,provider);assert.equal(bytes.constructor.name,'Uint8Array');assert.equal(bytes.length,16);calls++;bytes.fill(fill);return bytes;}};
  const id=html('workUI.newId()',{crypto:provider});assert.equal(id,fill?'ffffffff-ffff-4fff-bfff-ffffffffffff':'00000000-0000-4000-8000-000000000000');assert.equal(calls,1);
 }
 const context=renderer({crypto:httpCrypto()}),ids=Array.from({length:128},()=>run(context,'workUI.newId()'));
 ids.forEach(id=>assert.match(id,uuidV4));assert.equal(new Set(ids).size,ids.length);
});
test('shared ID generation refuses missing secure randomness',()=>{
 for(const unavailable of [undefined,{}, {randomUUID:null,getRandomValues:null}])assert.throws(()=>html('workUI.newId()',{crypto:unavailable}),/[가-힣]/);
 const failure=new Error('random source failed');assert.throws(()=>html('workUI.newId()',{crypto:{getRandomValues(){throw failure;}}}),error=>error===failure);
});
test('missing randomUUID preserves runtime command receipt and first-chat boundaries',async()=>{
 const h=controller();h.context.crypto=httpCrypto();let attempts=0;
 h.setReply(()=>{if(!attempts++)throw new Error('response lost');return {ok:true};});
 const body={action:'save_inputs',run_id:'r',expected_revision:4,inputs:{value:false}};
 await assert.rejects(h.api.command(body),/response lost/);await h.api.command(body);assert.match(h.calls[0].body.request_id,uuidV4);assert.deepEqual(h.calls[0].body,h.calls[1].body);
 await h.api.command({...body,inputs:{value:true}});assert.notEqual(h.calls[2].body.request_id,h.calls[0].body.request_id);
 h.api.setSelection({mode:'author',workflow_id:'w'});h.api.setState({workflow:{revision:2}});h.designer.readDraft=()=>({revision:2,definition:{id:'w',name:'draft'}});
 const source=h.api.context(),creation=h.api.beginChatCreation();assert.match(creation,uuidV4);h.api.finishChatCreation(creation,'native-new');h.context.location.pathname='/c/native-new';
 assert.equal(h.api.acceptNativeProposal('native-new',{context_id:source}).ok,true);h.setAuth('another-account');assert.equal(h.api.acceptNativeProposal('native-new',{context_id:source}).ok,false);
});

test('missing source API fails closed with no duplicate runtime transport',async()=>{
 const h=controller();delete h.context.window.__eesSourceShellV1.request;
 await assert.rejects(h.api.command({action:'save_inputs',run_id:'r',inputs:{value:'keep'}}),/업무 화면 연결/);assert.equal(h.calls.length,0);
 const source=require('./ees_workspace_ui_fixture.cjs').launcherSource;assert.doesNotMatch(source,/fetch\('\/api\/ees-work\//);
});
test('source API receives the original command contract and keeps runtime late-target guards',async()=>{
 const h=controller(),pending=deferred(),calls=[];
 h.context.window.__eesSourceShellV1.request=(path,body,signal)=>{calls.push({path,body,signal});return pending.promise;};
 h.api.setSelection({run_id:'r',job_id:'j'});const request=h.api.command({action:'save_inputs',run_id:'r',inputs:{value:'old'}});h.api.setSelection({job_id:'other'});pending.resolve({ok:true,revision:2});assert.equal(await request,null);assert.equal(calls.length,1);assert.equal(calls[0].path,'workspace/command');assert.equal(calls[0].body.inputs.value,'old');assert.equal(h.api.snapshot().state,null);
});

test('same shared-tool review leaves an ongoing run executable and changed versions require choice',()=>{
 const {viewSource}=require('./ees_workspace_ui_fixture.cjs'),context=renderer();
 // Expose the real render function only in this in-memory test copy.
 run(context,viewSource.slice(viewSource.indexOf('function createWorkView(')).replace('return Object.freeze({render,sync,','return Object.freeze({testJobPanel:jobPanel,testRunOverview:runOverview,render,sync,'));
 context.snapshot={selection:{job_id:'j',tab:'current'},state:{capabilities:{actor_id:'a'},operations:{shared_tools:[{id:'managed-search_pages',name:'페이지 찾기',version:1,state:'available',can_use:true}],shared_tool_access:{j:{can_use:true,can_accept_version:true}}},run:{id:'r',status:'running',revision:1,definition:{nodes:{j:{id:'j',name:'찾기',mode:'tool',shared_tool_id:'managed-search_pages',inputs:[],result_block:'human_confirm'}}},jobs:{j:{}},shared_tools:[{id:'managed-search_pages',version:1}],inputs:{}}}};
 run(context,'globalThis.sharedView=createWorkView({callbacks:{}});sharedView.sync(snapshot)');
 const panel=()=>run(context,'sharedView.testJobPanel()');
 assert.match(panel(),/data-action="execute"[^>]*>/);assert.doesNotMatch(panel(),/data-action="execute"[^>]*disabled/);
 context.snapshot.state.operations.shared_tools[0].revision=2; // evidence-only review
 run(context,'sharedView.sync(snapshot)');assert.doesNotMatch(panel(),/data-action="execute"[^>]*disabled/);
 const ops=context.snapshot.state.operations,tool=ops.shared_tools[0];
 ops.shared_tools=[];ops.shared_tool_access.j.current_tool=tool;
 run(context,'sharedView.sync(snapshot)');assert.match(panel(),/페이지 찾기/);assert.doesNotMatch(panel(),/개인 PAT|data-action="execute"[^>]*disabled/);
 tool.version=2;
 run(context,'sharedView.sync(snapshot)');assert.match(panel(),/v2 버전으로 계속하기/);assert.match(panel(),/data-action="execute"[^>]*disabled/);
 tool.state='unavailable';tool.unavailable_message='Open WebUI 도구의 연결 설정을 확인해야 합니다.';
 run(context,'sharedView.sync(snapshot)');assert.match(panel(),/연결 설정을 확인해야/);assert.doesNotMatch(panel(),/버전으로 계속하기/);
});

test('scope frame monitor records delivered JSON before the consumer renders even when a clone lags',async()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const source=fs.readFileSync(path.join(__dirname,'ees_source_frame_monitor.py'),'utf8').split('FRAME_MONITOR = r"""')[1].split('"""')[0];
 const body={ok:true,workflows:[]},clone=deferred(),response={ok:true,json:async()=>body,clone:()=>({json:()=>clone.promise})};
 const window={fetch:async()=>response},context={window,URL,document:{addEventListener:()=>{}},location:{href:'http://native.test/c/chat'},performance:{now:()=>10},requestAnimationFrame:()=>1};
 vm.runInNewContext(source,context);
 window.__eesSourceFrameEvidence.scopeExpectation={label:'first',system:'APC',factory:'',unknown:true,endpoints:['workspace'],received:{}};
 const result=await (await window.fetch('/api/ees-work/workspace?system_id=APC')).json();
 assert.equal(result,body,'The observation must preserve the actual response body');
 assert.equal(window.__eesSourceFrameEvidence.scopeExpectation.received.workspace,true,'Body delivery must be observed before its consumer can render an empty result');
 clone.resolve(body);
});

test('cross-system tool use clears the previous factory and opens the target scope',async()=>{
 const h=controller();h.api.setState({capabilities:nativeCapabilities({is_admin:true,can_author:true,managed_systems:['EMS','FDC']}),systems:['EMS','FDC'],workflows:[],runs:[],operations:{},ui_state:{revision:0,state:{}}});
 h.api.setSelection({system_id:'EMS',factory_id:'ems-factory',workflow_id:'ems-workflow',run_id:'old-run',job_id:'old-job'});
 await h.designer.callbacks.openWorkflow('fdc-workflow','FDC');
 const selected=h.api.snapshot().selection;
 assert.equal(selected.system_id,'FDC');assert.equal(selected.factory_id,'');assert.equal(selected.workflow_id,'fdc-workflow');assert.equal(selected.run_id,'');assert.equal(selected.job_id,'');
 h.api.setSelection({factory_id:'fdc-factory'});await h.designer.callbacks.openWorkflow('other-fdc','FDC');assert.equal(h.api.snapshot().selection.factory_id,'fdc-factory');
});


function sharedRuntimeFixture(){
 const {viewSource}=require('./ees_workspace_ui_fixture.cjs'),context=renderer();
 run(context,viewSource.slice(viewSource.indexOf('function createWorkView(')).replace('return Object.freeze({render,sync,','return Object.freeze({testJobPanel:jobPanel,testRunOverview:runOverview,render,sync,'));
 const snapshot={selection:{job_id:'j',tab:'current'},state:{capabilities:{actor_id:'a'},operations:{shared_tools:[{id:'shared',name:'페이지 찾기',target:'Confluence',version:2,state:'available',can_use:true,function:'search_pages'}],shared_tool_access:{j:{can_use:true,can_accept_version:true}},shared_tool_messages:{shared_tool_review_required:'확인 문구 원본',shared_tool_version_changed:'회차 시작 뒤 도구가 v{pinned}에서 v{current} 버전으로 바뀌었습니다. 이 회차를 새 버전으로 계속할지 고르세요.'}},run:{id:'r',status:'open',can_write:true,revision:1,definition:{nodes:{j:{id:'j',name:'찾기',mode:'tool',shared_tool_id:'shared',inputs:[{id:'query',name:'찾을 말',type:'text',scope:'run'}],result_block:'list_confirm'}}},jobs:{j:{can_execute:true}},shared_tools:[{id:'shared',version:1}],inputs:{}}}};
 context.snapshot=snapshot;run(context,'globalThis.sharedView=createWorkView({callbacks:{}});');
 return {snapshot,panel(){run(context,'sharedView.sync(snapshot)');return run(context,'sharedView.testJobPanel()');},overview(){run(context,'sharedView.sync(snapshot)');return run(context,'sharedView.testRunOverview()');}};
}
test('a preserved run can accept its displayed shared tool version with an empty authoring catalog', async () => {
 const h = controller();
 const {state} = sharedRuntimeFixture().snapshot;
 const access = state.operations.shared_tool_access.j;
 const tool = state.operations.shared_tools.pop();
 access.current_tool = tool;
 h.api.setState(state);
 h.api.setSelection({mode:'work', tab:'current', run_id:state.run.id, job_id:'j'});
 const dialogs = [];
 h.setDialog(async options => { dialogs.push(options.title); return true; });
 const dataset = {action:'shared_accept_version', sharedId:tool.id, version:String(tool.version)};
 const commands = () => h.calls.filter(call => call.body?.action === 'shared_tool_accept_version');
 await h.api.handleClick({dataset:{...dataset, version:'1'}});
 access.can_accept_version = false;
 await h.api.handleClick({dataset});
 assert.equal(dialogs.length, 0);
 assert.equal(commands().length, 0);

 access.can_accept_version = true;
 await h.api.handleClick({dataset});
 assert.equal(dialogs.length, 1);
 assert.match(dialogs[0], /v2/);
 assert.equal(commands().length, 1);
 const {run_id, shared_tool_id, version, expected_revision} = commands()[0].body;
 assert.deepEqual([run_id, shared_tool_id, version, expected_revision], [state.run.id, tool.id, 2, state.run.revision]);
});

test('shared execution uses canonical server wording and hides version changes while any job runs or automatic work is not stopped',()=>{
 const h=sharedRuntimeFixture(),state=h.snapshot.state;assert.ok(h.panel().includes('회차 시작 뒤 도구가 v1에서 v2 버전으로 바뀌었습니다. 이 회차를 새 버전으로 계속할지 고르세요.'));assert.match(h.panel(),/data-action="shared_accept_version"/);
 state.operations.shared_tool_messages.shared_tool_version_changed='버전 원본 {pinned} → {current}';assert.match(h.panel(),/버전 원본 1 → 2/);
 state.run.jobs.other={status:'running'};assert.doesNotMatch(h.panel(),/data-action="shared_accept_version"/);
 delete state.run.jobs.other;state.operations.shared_tool_access.j.can_accept_version=false;assert.doesNotMatch(h.panel(),/data-action="shared_accept_version"/);
 delete state.operations.shared_tool_access.j.can_accept_version;assert.doesNotMatch(h.panel(),/data-action="shared_accept_version"/);
 state.operations.shared_tools[0].state='review_required';assert.match(h.panel(),/확인 문구 원본/);assert.match(h.panel(),/data-action="execute"[^>]*disabled/);
});
test('shared group outsiders see allowed groups and current assignee with read-only inputs and no execution button',()=>{
 const h=sharedRuntimeFixture(),state=h.snapshot.state;state.operations.shared_tools=[];state.operations.shared_tool_access.j={can_use:false,group_names:['운영 담당 <그룹>'],assignee_name:'담당 <이름>',can_accept_version:false};
 const out=h.panel();assert.match(out,/보기 전용/);assert.match(out,/이 도구로 실행할 수 있는 사람 · 운영 담당 &lt;그룹&gt;/);assert.match(out,/지금 담당 · 담당 &lt;이름&gt;/);
 assert.doesNotMatch(out,/data-action="execute"|data-action="shared_accept_version"|data-action="propose_inputs"|data-action="save_inputs"/);assert.match(out,/id="ew-run-query"[^>]*(?:disabled|readonly)/);
});
test('confirmed partial prerequisites appear on the next job heading before its first attempt',()=>{
 const h=sharedRuntimeFixture();h.snapshot.state.run.jobs.j.partial_prerequisites=[{job_id:'prior',name:'앞쪽 문서 조회',attempt_id:'a'}];
 assert.match(h.panel(),/부분 결과에서 시작함/);assert.ok(h.panel().indexOf('부분 결과에서 시작함')<h.panel().indexOf('aria-label="작업 보기"'));
 h.snapshot.state.run.jobs.j.partial_prerequisites=[];assert.doesNotMatch(h.panel(),/부분 결과에서 시작함/);
});
test('shared search result cards allow zero confirmations while legacy lists stay blocked',()=>{
 const partial={status:'partial',result:{scope:'single_page',completeness:'partial',items:[{id:'1',name:'문서'}]}};
 const out=html('workResultHTML({shared_tool_id:"shared",result_block:"list_confirm"},saved)',{saved:partial});
 assert.match(out,/찾은 문서 앞쪽 1건/);assert.match(out,/더 있을 수 있습니다. 필요한 문서를 골라 확정하면 다음 작업으로 넘어갑니다. 이 작업은 기록에 ‘부분 결과’로 남습니다./);assert.doesNotMatch(out,/완결성 · 한 쪽|이번 검색에서 받은 페이지 목록입니다/);
 const empty={status:'awaiting_confirmation',result:{scope:'single_page',completeness:'empty',items:[]}};
 const shared=html('workResultHTML({shared_tool_id:"shared",result_block:"list_confirm"},saved)',{saved:empty});
 assert.match(shared,/결과 없음/);assert.match(shared,/찾은 문서가 없습니다./);assert.match(shared,/data-action="confirm_list"[^>]*>찾은 문서 없음 확인/);assert.doesNotMatch(shared,/data-action="confirm_list"[^>]*disabled|완료 정책|완결성 · 한 쪽|이번 검색에서 받은 페이지 목록입니다/);
 const noSelection=html('workResultHTML({shared_tool_id:"shared",result_block:"list_confirm"},saved,{listDraft:{items:[{id:"1",selected:false}]}})',{saved:partial});assert.match(noSelection,/data-action="confirm_list"[^>]*>목록 확정 \(0건\)/);assert.doesNotMatch(noSelection,/data-action="confirm_list"[^>]*disabled/);
 const legacy=html('workResultHTML({result_block:"list_confirm"},saved)',{saved:empty});assert.match(legacy,/data-action="confirm_list"[^>]*disabled/);assert.match(legacy,/완료 정책/);assert.match(legacy,/완결성 · 한 쪽 — 이번 검색에서 받은 페이지 목록입니다/);
});
function sharedListController(items,shared=true){
 const h=controller(),state={capabilities:{actor_id:'a'},systems:['EMS'],operations:{},run:{id:'r',revision:1,status:'open',definition:{nodes:{j:{id:'j',result_block:'list_confirm',...(shared?{shared_tool_id:'shared'}:{})}}}},ui_state:{revision:0,state:{}}};
 state.run.jobs={j:{can_decide:true,attempt_id:'attempt',result_revision:1,result:{scope:'single_page',items}}};state.run.attempts=[{id:'attempt',job_id:'j',result:{scope:'single_page',items}}];
 h.api.setState(state);h.api.setSelection({system_id:'EMS',run_id:'r',job_id:'j'});h.view.readList=()=>({attempt_id:'attempt',result_revision:1,items:items.map(item=>({...item,selected:false}))});h.setReply(call=>call.body?{ok:true}:{ok:true,...state});return h;
}
test('shared zero results confirm directly and zero selected asks exactly once while legacy zero stays rejected',async()=>{
 const empty=sharedListController([]);let emptyDialogs=0;empty.setDialog(()=>{emptyDialogs++;return Promise.resolve(true);});await empty.api.handleClick({dataset:{action:'confirm_list'}});
 const emptyCommand=empty.calls.find(call=>call.body?.action==='confirm_list');assert.ok(emptyCommand);assert.equal(emptyCommand.body.reason,'0건 확인');assert.equal(emptyDialogs,0);
 const found=sharedListController([{id:'1',name:'문서'}]);const prompts=[];found.setDialog(options=>{prompts.push(options);return Promise.resolve(true);});await found.api.handleClick({dataset:{action:'confirm_list'}});
 assert.equal(prompts.length,1);assert.equal(prompts[0].title,'맞는 문서가 없는 것으로 확정할까요?');assert.doesNotMatch(prompts[0].html,/input/);assert.equal(found.calls.find(call=>call.body?.action==='confirm_list').body.reason,'맞는 문서 없음 · 0개 선택');
 const cancelled=sharedListController([{id:'1'}]);cancelled.setDialog(()=>Promise.resolve(false));await cancelled.api.handleClick({dataset:{action:'confirm_list'}});assert.equal(cancelled.calls.length,0);
 const legacy=sharedListController([],false);await assert.rejects(legacy.api.handleClick({dataset:{action:'confirm_list'}}),/빈 목록의 완료 정책/);assert.equal(legacy.calls.length,0);
});


test('shared search failure without result scope uses the known function and never displays stale rows',()=>{
 const h=sharedRuntimeFixture();h.snapshot.state.run.jobs.j={status:'failed',result:{result_kind:'structured',summary:'조회 실패',error:{code:'request_failed',message:'요청 실패'}}};
 const out=h.panel();assert.match(out,/Confluence에서 결과를 받지 못했습니다/);assert.match(out,/지난 회차 목록이나 이전 결과는 보여주지 않습니다/);assert.doesNotMatch(out,/ew-list-table|data-action="confirm_list"/);
 const legacy=html('workResultHTML({result_block:"list_confirm"},saved)',{saved:h.snapshot.state.run.jobs.j});assert.match(legacy,/조회 결과를 확인하지 못했습니다/);assert.doesNotMatch(legacy,/Confluence에서/);
});
test('finished run separates confirmed partial count and keeps a partial stage badge with zero remaining work',()=>{
 const h=sharedRuntimeFixture(),runState=h.snapshot.state.run;h.snapshot.selection.tab='run_details';
 runState.status='completed';runState.definition.nodes={p:{id:'p',type:'p'},t:{id:'t',type:'t',parent:'p',name:'문서 확인'},j:{id:'j',type:'j',parent:'t',name:'문서 찾기',mode:'tool'},next:{id:'next',type:'j',parent:'t',name:'후속 확인',mode:'human'},skip:{id:'skip',type:'j',parent:'t',name:'적용 제외'}};
 runState.jobs={j:{status:'partial',partial_confirmed:true},next:{status:'completed'},skip:{status:'excluded'}};runState.progress={completed:1,total:2,confirmed_partial:1,remaining:0};
 let out=h.overview();assert.match(out,/완료 1 · 부분 결과 확정 1 · 남은 작업 0/);assert.match(out,/<h3><button type="button" data-action="stage_open" data-node-id="t" class="ew-text">문서 확인<\/button><\/h3><span class="ew-status" data-status="partial">/);assert.match(out,/data-status="partial"[^>]*>[\s\S]*문서 찾기/);
 delete runState.progress.confirmed_partial;delete runState.progress.excluded;delete runState.progress.remaining;out=h.overview();assert.match(out,/남은 작업 0/);
 runState.status='open';runState.jobs.j.partial_confirmed=false;out=h.overview();assert.match(out,/남은 작업 1/);assert.doesNotMatch(out,/부분 결과 확정 1/);assert.match(out,/<h3><button type="button" data-action="stage_open" data-node-id="t" class="ew-text">문서 확인<\/button><\/h3><span class="ew-status" data-status="in_progress">/);
});


test('run editors can accept a shared version even when another person has claimed the displayed job',()=>{
 const h=sharedRuntimeFixture();h.snapshot.state.run.jobs.j={can_execute:false,permission_reason:'task_claimed',claim_actor:'another-user'};
 assert.match(h.panel(),/data-action="shared_accept_version"/);assert.doesNotMatch(h.panel(),/data-action="execute"/);
 h.snapshot.state.operations.shared_tool_access.j.can_accept_version=false;assert.doesNotMatch(h.panel(),/data-action="shared_accept_version"/);
});

function stageRuntimeFixture(){
 const judgments=[{id:'yes',label:'승인',status:'completed'},{id:'conditional',label:'조건부 승인',status:'completed'},{id:'no',label:'미승인',status:'failed'}];
 const nodes={p:{id:'p',type:'p'},t:{id:'t',type:'t',parent:'p',name:'1차 점검'},h:{id:'h',type:'j',parent:'t',name:'직접 확인',mode:'human',result_block:'human_confirm',judgments},a:{id:'a',type:'j',parent:'t',name:'실제 도구',mode:'tool',human_confirmation:false,result_block:'values',tool_reference:{tool_id:'native',function:'read',content_hash:'synthetic'}},other:{id:'other',type:'j',parent:'p',name:'다른 단계 작업',mode:'human'}};
 const state={ok:true,capabilities:{actor_id:'actor'},workflow:{id:'w',name:'배포 산출물 점검'},run:{id:'r',workflow_id:'w',status:'open',revision:8,name:'10.27 배포 회차',definition:{name:'배포 산출물 점검',nodes},jobs:{h:{status:'ready',can_decide:true,can_execute:true},a:{status:'ready',can_execute:true}},attempts:[]},operations:{},ui_state:{revision:0,state:{}}};
 const h=controller();h.api.setState(state);h.api.setSelection({mode:'work',workflow_id:'w',run_id:'r',job_id:'',tab:'overview',stage_id:'t'});
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true});
 return {...h,state,mutations:()=>h.calls.filter(call=>['human_confirm','decide','execute_job'].includes(call.body?.action))};
}
// ---- The procedure screen (2026-12-01, design mock 24 revision 2): its stages and, under the open ones, their jobs ----
// tree(): the screen with the fixture's stage unfolded, the way most of these tests look at one stage. A job is
// unfolded by stage_evidence and its record is shown by stage_record (lists; a single id is read as a list of one).
const many=value=>Array.isArray(value)?value:value?[value]:[];
const tree=(state,selection={},part='body')=>html('workRunTreeHTML(state,selection).'+part,{state,selection:{...selection,stage_open:[...new Set([...many(selection.stage_open),'t'])]}});
const recordOf=(...jobs)=>({stage_evidence:jobs,stage_record:jobs});
// One job as drawn: its row and what is under it, up to the next job or the end of its stage.
function jobOf(body,id){
 const at=body.indexOf('data-stage-job="'+id+'"');if(at<0)return '';
 const starts=['<div class="ew-run-job" role="listitem"','<div class="ew-run-job ew-run-job-authored" role="listitem"'],ends=[...starts,'<div class="ew-center-task-row ew-run-stage"'].map(mark=>body.indexOf(mark,at)).filter(next=>next>=0);
 return body.slice(Math.max(...starts.map(mark=>body.lastIndexOf(mark,at))),ends.length?Math.min(...ends):undefined);
}
// The row itself of a job or of a stage: its name, where it stands, its two places (what the tool does, what the
// person does) and the fold (2026-12-06, design mock 24 revision 4: one place for a button became two).
const rowOf=(body,id)=>body.match(new RegExp('<div class="ew-run-job-row" data-row="job" data-job-id="'+id+'" data-places="(?:keep|none)">[\\s\\S]*?</div>'))?.[0] || '';
const stageRowOf=(body,id)=>body.match(new RegExp('<div class="ew-run-stage-row" data-row="stage" data-node-id="'+id+'" data-places="(?:keep|none)">[\\s\\S]*?</div>'))?.[0] || '';
const placeOf=(row,slot)=>row.match(new RegExp('<span class="ew-run-act" data-slot="'+slot+'">([\\s\\S]*?)</span>(?=<span class="ew-run-act" data-slot="person">|<img class="ew-icon ew-run-fold"|<span></span></div>)'))?.[1];
const runOf=row=>placeOf(row,'run'),personOf=row=>placeOf(row,'person');
// What is under an open row of a job (its values, its record line and the ways on).
const underOf=(body,id)=>{const job=jobOf(body,id),at=job.indexOf('<div class="ew-run-job-under"');return at<0?'':job.slice(at);};
// Everything a row offers, whichever place it is in: for the tests that ask what a row offers, not where.
const actOf=row=>runOf(row)===undefined||personOf(row)===undefined?undefined:runOf(row)+personOf(row);

test('stage and job execution buttons use the current tool of a preserved run', () => {
 const {state} = stageRuntimeFixture();
 const job = state.run.definition.nodes.a;
 delete job.tool_reference;
 job.shared_tool_id = 'managed-read';
 const tool = {id:job.shared_tool_id, version:1, state:'available', can_use:true};
 const access = {can_use:true, current_tool:tool};
 state.run.shared_tools = [{id:tool.id, version:tool.version}];
 // 모두 실행 of a stage is offered while two or more of its jobs have not run: a second job of the same tool.
 state.run.definition.nodes.a2 = {...job, id:'a2', name:'실제 도구 둘째'};
 state.run.jobs.a2 = {status:'ready', can_execute:true};
 state.operations = {shared_tools:[], shared_tool_access:{a:access, a2:access}};

 function assertButtonsEnabled(expected) {
  const body = tree(state);
  for (const id of ['a', 'a2']) {
   const button = rowOf(body, id).match(/<button\b[^>]*data-action="stage_execute"[^>]*>/);
   assert.ok(button, id);
   assert.equal(!/\sdisabled\b/.test(button[0]), expected, id);
  }
  // A stage none of whose jobs can run offers no run of the stage; what is offered is never a dead button.
  const scope = stageRowOf(body, 't').match(/<button\b[^>]*data-action="execute_scope"[^>]*>/);
  assert.equal(Boolean(scope), expected, 'execute_scope');
  if (scope) assert.doesNotMatch(scope[0], /\sdisabled\b/);
  assert.equal([...body.matchAll(/data-action="execute_scope"/g)].length, expected ? 1 : 0);
 }

 assertButtonsEnabled(true);
 delete access.current_tool;
 assertButtonsEnabled(false);
 state.operations.shared_tools = [tool];
 assertButtonsEnabled(true);
 access.current_tool = {...tool, version:2};
 assertButtonsEnabled(false);
 access.current_tool = {...tool, state:'unavailable', can_use:false};
 assertButtonsEnabled(false);
 access.current_tool = tool;
 access.can_use = false;
 assertButtonsEnabled(false);
});

// 2026-12-01 (mock 24 revision 2): one screen for a procedure. The breadcrumb and the stage's own title are gone on
// purpose; the head names the published procedure and the stage is named on its row.
test('procedure screen names the published procedure and the actual run scope in its head, apart from the shared toolbar and with no breadcrumb',()=>{
 const {state}=stageRuntimeFixture();
 state.run.system_id='EMS';state.run.factory_id='f';state.factories=[{id:'f',name:'운영 공장'}];
 const render=(selection={})=>tree(state,selection);
 let body=render();
 assert.doesNotMatch(body,/ew-center-breadcrumb|data-action="stage_back"|aria-current="page"/);
 assert.match(body,/<h2>배포 산출물 점검<\/h2>/);assert.equal([...body.matchAll(/<h2>/g)].length,1);
 assert.match(stageRowOf(body,'t'),/<button type="button" class="ew-run-stage-toggle" data-action="stage_toggle" data-node-id="t" aria-expanded="true" aria-controls="stage-jobs-t"><span class="ew-center-task-number" aria-hidden="true">1<\/span><strong>1차 점검<\/strong><\/button>/);
 assert.match(body,/<p class="ew-center-scope">10.27 배포 회차 · 운영 공장 · EMS · <span class="version old">진행 중<\/span><\/p>/);
 assert.deepEqual([...body.matchAll(/data-action="stage_tab" data-tab="([^"]+)" aria-pressed="([^"]+)">([^<]+)</g)].map(m=>m.slice(1,4)),[['work','true','업무 내용'],['log','false','실행 기록']]);
 assert.doesNotMatch(body,/업무절차|직접 시작|자동실행 예약 없음|수시|ew-panel-header|close_panel/);
 delete state.run.name;body=render();assert.match(body,/<p class="ew-center-scope">운영 공장 · EMS · <span class="version old">진행 중<\/span><\/p>/);assert.doesNotMatch(body,/회차|ew-stage-context/);
 // Older saved selections for the retired rules tab fall back to the publication.
 state.run.name='접근 권한 신청 A';const legacy=render({stage_tab:'rules'});
 assert.doesNotMatch(legacy,/data-tab="rules"|ew-vd-rules/);
 assert.match(legacy,/data-tab="work" aria-pressed="true"/);
 assert.match(legacy,/<p class="ew-center-scope">접근 권한 신청 A · 운영 공장 · EMS · <span class="version old">진행 중<\/span><\/p>/);
});

test('stage rows use Jobs, preserve configured judgment meaning and distinguish failed execution',()=>{
 const {state}=stageRuntimeFixture();state.run.jobs.a={status:'failed',result:{items:[{id:'CR-1',name:'도구의 내부 항목'}]}};
 const rows=html('workStageRows(state,state.run.definition.nodes.t)',{state});assert.equal(rows.length,2);assert.equal(rows.find(row=>row.node.id==='a').label,'실행 실패');assert.equal(rows.find(row=>row.node.id==='a').decision,null);
 state.run.jobs.h={status:'completed',decisions:{job:{id:10,verdict:'completed',note:'검토 근거\n선택한 판정: 조건부 승인 (conditional)',actor_id:'actor'}}};
 const decision=html('workStageDecision(state.run.definition.nodes.h,state.run.jobs.h,state.run.definition)',{state});assert.equal(decision.label,'조건부 승인');assert.equal(decision.judgment_id,'conditional');assert.equal(decision.note,'검토 근거');
 const previous={snapshot:{job:{judgments:[{id:'old',label:'이전 정의',status:'completed'}]}}};
 state.run.jobs.h.decisions.job.note='\n선택한 판정: 이전 정의 (old)';assert.equal(html('workStageDecision(state.run.definition.nodes.h,state.run.jobs.h,state.run.definition,previous)',{state,previous}).label,'이전 정의');
});

test('stage actions mutate the exact row Job using existing execution and judgment contracts',async()=>{
 let h=stageRuntimeFixture();await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.equal(h.mutations().length,1);assert.equal(h.mutations()[0].body.action,'execute_job');assert.equal(h.mutations()[0].body.job_id,'a');assert.equal(h.mutations()[0].body.expected_revision,8);
 h=stageRuntimeFixture();await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'conditional',verdict:'completed'}});
 assert.equal(h.mutations().length,1);assert.equal(h.mutations()[0].body.action,'human_confirm');assert.equal(h.mutations()[0].body.judgment_id,'conditional');assert.equal(h.mutations()[0].body.verdict,'completed');
});

test('2026-11-02 an unconnected tool job shows a reason and disables its run and the whole stage run',async()=>{
 // The run of a whole stage (모두 실행 in the run place of its row, 지금 실행 until mock 24 revision 4) is offered while
 // two or more of its tool or AI jobs have not run.
 const more=fixture=>{for(const id of ['a2','a3']){fixture.state.run.definition.nodes[id]={...fixture.state.run.definition.nodes.a,id,name:'실제 도구 '+id};fixture.state.run.jobs[id]={status:'ready',can_execute:true};}return fixture;};
 const connected=more(stageRuntimeFixture()),connectedStage=tree(connected.state,{stage_tab:'work'});
 assert.doesNotMatch(connectedStage,/도구 연결 필요|data-tool-connection-required/);assert.match(stageRowOf(connectedStage,'t'),/data-action="execute_scope" data-node-id="t" data-mutation aria-label="1차 점검 단계의 도구 작업 모두 실행">/);
 const h=more(stageRuntimeFixture()),nodes=h.state.run.definition.nodes;delete nodes.a.tool_reference;
 h.state.run.jobs.a={status:'pending',can_execute:false,permission_reason:'tool_connection_required',tool_connection_required:true};h.api.setState(h.state);
 const rendered=tree(h.state,{stage_tab:'work'});
 assert.match(rendered,/data-tool-connection-required>도구 연결 필요 1개 · 워크스페이스에서 연결해 다시 게시해야 실행됩니다</);
 assert.match(stageRowOf(rendered,'t'),/aria-label="1차 점검 단계의 도구 작업 모두 실행" disabled data-own-disabled="true" title="도구가 연결되지 않은 작업이 있어 이 단계를 실행할 수 없습니다"/);
 assert.match(rowOf(rendered,'a'),/aria-label="실제 도구 실행" data-mutation disabled data-own-disabled="true" data-run-blocked title="도구가 연결되지 않아 실행할 수 없습니다"/);
 assert.match(rowOf(rendered,'a'),/data-decision-status><i class="ew-run-nodot" aria-hidden="true"><\/i><span>도구 연결 필요<\/span>/);
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});assert.equal(h.mutations().length,0);
 // A shared tool or a contract counts as connected; only a missing tool blocks.
 for(const connection of [{shared_tool_id:'managed-read'},{tool_contract_id:'contract'},{execution:{reference:{tool_id:'native',function:'read'}}}])
  assert.equal(html('workToolConnectionRequired(node)',{node:{mode:'tool',...connection}}),false);
 assert.equal(html('workToolConnectionRequired(node)',{node:{mode:'tool',result_block:'change_request'}}),false);
 assert.equal(html('workToolConnectionRequired(node)',{node:{mode:'human'}}),false);
});

test('2026-11-03 a run that cannot start keeps the text-button shape while running keeps the designed muted box',()=>{
 // Figma 업무 · 운영 and the stage mocks draw only 실행 중 as the muted box; the user asked that a blocked 실행 match 다시 실행.
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'../branding/ees/ui/ees-work-launcher.css'),'utf8');
 assert.match(css,/#ees-work-panel\.ew-vd \.ew-vd-run:disabled\{color:var\(--ees-text-tertiary\);background:var\(--ees-surface-muted\);cursor:default\}/);
 assert.match(css,/#ees-work-panel\.ew-vd \.ew-vd-run\[data-run-blocked\]:disabled\{background:transparent\}/);
 const actOfA=job=>{const h=stageRuntimeFixture();job(h.state.run);return actOf(rowOf(tree(h.state,{stage_tab:'work'}),'a'));};
 const runButton=job=>actOfA(job).match(/<button type="button" class="ew-vd-run"[^>]*data-job-id="a"[^>]*>/)?.[0] || '';
 const running=runButton(run=>{run.jobs.a={status:'running',can_execute:false};});
 assert.match(running,/ disabled /);assert.doesNotMatch(running,/data-run-blocked/);
 const claimed=runButton(run=>{run.jobs.a={status:'ready',can_execute:false,permission_reason:'task_claimed'};});
 assert.match(claimed,/ disabled data-own-disabled="true" data-run-blocked>/);
 // Someone who may only read the round has nothing to do on a row: the place of the button stays empty.
 assert.equal(actOfA(run=>{run.can_write=false;}),'');
 const ready=runButton(()=>{});
 assert.doesNotMatch(ready,/disabled|data-run-blocked/);
});

test('2026-11-02 run details keep stage and procedure runs disabled across busy updates while a tool is unconnected',()=>{
 // setBusy() re-enables every data-mutation control unless data-own-disabled="true" marks it.
 const h=sharedRuntimeFixture(),runState=h.snapshot.state.run;h.snapshot.selection.tab='run_details';
 runState.definition.nodes={p:{id:'p',type:'p',name:'절차'},t:{id:'t',type:'t',parent:'p',name:'문서 확인'},j:{id:'j',type:'j',parent:'t',name:'문서 찾기',mode:'tool',shared_tool_id:'shared',inputs:[],result_block:'list_confirm'},missing:{id:'missing',type:'j',parent:'t',name:'설정 조회',mode:'tool'}};
 runState.jobs={j:{can_execute:true},missing:{status:'pending',can_execute:false,permission_reason:'tool_connection_required'}};
 let out=h.overview();
 for(const id of ['t','p'])assert.match(out,new RegExp(`data-action="execute_scope" data-node-id="${id}" data-mutation class="ew-secondary" disabled data-own-disabled="true" title="도구가 연결되지 않은 작업이 있어 실행할 수 없습니다"`),id);
 runState.jobs.missing.status='excluded';out=h.overview();
 assert.match(out,/data-action="execute_scope" data-node-id="t" data-mutation class="ew-secondary">/);assert.doesNotMatch(out,/data-action="execute_scope"[^>]*disabled/);
});

test('2026-11-02 operations overview lists only reservations made earlier, without an execution-mode row',()=>{
 const h=stagePreviewFixture();h.state.workflow.published.mode='periodic';
 h.state.operations={schedules:[{id:'s1',workflow_id:h.state.workflow.id,enabled:true},{id:'s2',workflow_id:h.state.workflow.id,enabled:false},{id:'s3',workflow_id:'other',enabled:true}]};
 const out=html('workRunTreeHTML(state,{}).body',{state:h.state});
 assert.match(out,/<p class="ew-center-scope">전체 공장 · EMS · <span class="version">최신 게시본 v3<\/span><\/p><p class="ew-center-scope" data-run-schedules>자동 실행 · 이전에 맡긴 예약 1개<\/p>/);assert.doesNotMatch(out,/주기|예약 없음|periodic/);
 const cycle=html('workCycleBarHTML(run,definition)',{run:{mode:'emergency',name:'14:20 장애',created_at:'2026-11-02T00:00:00Z'},definition:{nodes:{}}});
 assert.match(cycle,/<span>진행 건<\/span>/);assert.match(cycle,/다른 진행 건/);assert.doesNotMatch(cycle,/진행 중인 대응|다른 대응|이번 회차|지난 회차/);
});

test('stage view-only actions never execute tools or change judgments',async()=>{
 // The folds, the tabs and the ways between screens only change what is shown. stage_approved and stage_values are
 // actions of the earlier screens: a press that still carries one does nothing.
 const h=stageRuntimeFixture();h.state.run.definition.nodes.t2={id:'t2',type:'t',parent:'p',name:'2차 점검'};h.state.run.definition.nodes.z={id:'z',type:'j',parent:'t2',name:'후속 확인',mode:'human'};h.api.setState(h.state);
 for(const dataset of [{action:'stage_toggle',nodeId:'t2'},{action:'stage_job',jobId:'a'},{action:'stage_evidence',jobId:'a'},{action:'stage_tool',jobId:'a',toolKey:'current'},{action:'stage_tab',tab:'log'},{action:'stage_approved'},{action:'stage_values',jobId:'a'},{action:'stage_open',nodeId:'t2'},{action:'stage_details'},{action:'stage_back'},{action:'stage_next',nodeId:'t2'}])await h.api.handleClick({dataset});
 assert.equal(h.mutations().length,0);assert.deepEqual(h.calls.filter(call=>call.body&&call.body.action!=='save_ui'),[]);
 const selection=h.api.snapshot().selection;assert.equal(selection.tab,'overview','stage_back leaves the run details for the procedure screen');assert.equal(selection.job_id,'');assert.equal(selection.stage_tab,'work');
});

test('forged, stale-policy, automatic, readonly and dirty-input stage actions do not mutate',async()=>{
 for(const kind of ['foreign','automatic','mismatched','readonly','closed','denied','dirty']){
  const h=stageRuntimeFixture();let dataset={action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'};
  if(kind==='foreign')dataset.jobId='other';if(kind==='automatic')dataset.jobId='a';if(kind==='mismatched')dataset.verdict='failed';if(kind==='readonly')h.state.run.can_write=false;if(kind==='closed')h.state.run.status='completed';if(kind==='denied')h.state.run.jobs.h.can_decide=false;if(kind==='dirty')h.view.readInputs=()=>({dirty:true});
  await h.api.handleClick({dataset});assert.equal(h.mutations().length,0,kind);
 }
});

test('legacy human choices retain the existing verdict API and never invent a conditional policy',async()=>{
 const h=stageRuntimeFixture();delete h.state.run.definition.nodes.h.judgments;
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',verdict:'completed'}});
 assert.equal(h.mutations().length,1);assert.equal(h.mutations()[0].body.verdict,'completed');assert.equal(h.mutations()[0].body.judgment_id,undefined);
});

test('execution history keeps the picker available for running and access-masked attempts',()=>{
 const {state}=stageRuntimeFixture();state.run.jobs.a={status:'running',attempt_id:'a2'};
 state.run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded',evidence_access:'requires_current_source_access',snapshot:{arguments:{private:'hidden'}},result:{summary:'hidden-output'}},{id:'a2',job_id:'a',number:2,status:'running'}];
 for(const id of ['a1','a2']){const out=tree(state,{...recordOf('a'),stage_attempts:{a:id}});assert.match(jobOf(out,'a'),/id="stage-evidence-a">[\s\S]*data-stage-attempt/);assert.doesNotMatch(out,/hidden-output|>hidden</);}
});

test('prior tool evidence never combines a newer job judgment with the selected attempt',()=>{
 const {state}=stageRuntimeFixture();state.run.definition.nodes.a.judgments=state.run.definition.nodes.h.judgments;
 state.run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded',result:{summary:'first'}},{id:'a2',job_id:'a',number:2,status:'succeeded',result:{summary:'second'}}];
 const old={item_id:'job',attempt_id:'a1',verdict:'failed',note:'\n선택한 판정: 미승인 (no)'},current={item_id:'job',attempt_id:'a2',verdict:'completed',note:'\n선택한 판정: 승인 (yes)'};
 state.run.jobs.a={status:'completed',attempt_id:'a2',decisions:{job:current},decision_history:[old,current]};
 const out=tree(state,{...recordOf('a'),stage_attempts:{a:'a1'}});
 assert.match(out,/당시 작업 판정 · 미승인/);assert.doesNotMatch(out,/작업 판정 · 승인/);
 // The job being unfolded is not enough: the record is shown by its own control.
 assert.doesNotMatch(tree(state,{stage_evidence:['a'],stage_attempts:{a:'a1'}}),/id="stage-evidence-a"|작업 판정 ·/);
});

test('stage log does not promote result item decisions to whole Job judgments',()=>{
 const {state}=stageRuntimeFixture();state.run.jobs.a.decision_history=[{item_id:'inner-item',verdict:'failed',actor_id:'item-actor',note:'inner item result'}];
 const out=tree(state,{stage_tab:'log'});assert.match(out,/<ol class="ew-vd-log">/);assert.doesNotMatch(out,/item-actor|inner item result/);
});

test('queued stage execution is visible and prevents a second stage start',()=>{
 // Two jobs that can run: without the queued run the stage row would offer 모두 실행.
 const {state}=stageRuntimeFixture();state.run.definition.nodes.a2={...state.run.definition.nodes.a,id:'a2',name:'실제 도구 둘째'};state.run.jobs.a2={status:'ready',can_execute:true};
 assert.match(stageRowOf(tree(state),'t'),/data-action="execute_scope"/);
 state.operations.scope_runs=[{id:'scope1',run_id:'r',node_id:'t',status:'queued'}];
 const out=tree(state),row=stageRowOf(out,'t');
 assert.doesNotMatch(out,/data-action="execute_scope"/);assert.match(row,/<span class="ew-run-state" data-stage-status><i class="ew-run-nodot" aria-hidden="true"><\/i><span>실행 대기<\/span><\/span>/);
 assert.match(runOf(row),/^<button type="button" class="ew-vd-run" disabled data-own-disabled="true" aria-label="1차 점검 단계 실행 대기">[\s\S]*<span>실행 대기<\/span><\/button>$/);assert.equal(personOf(row),'');
});

test('history link selects only an attempt belonging to its actual row and opens that evidence',async()=>{
 const h=stageRuntimeFixture();h.state.run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded'},{id:'h1',job_id:'h',number:1,status:'succeeded'}];
 await h.api.handleClick({dataset:{action:'stage_tab',tab:'log'}});await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a',attemptId:'h1'}});
 assert.equal(h.api.snapshot().selection.stage_tab,'log');
 await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a',attemptId:'a1'}});
 const selection=h.api.snapshot().selection;assert.equal(selection.stage_tab,'work');assert.deepEqual(copy(selection.stage_evidence),['a']);assert.deepEqual(copy(selection.stage_record),['a']);assert.equal(selection.stage_attempts.a,'a1');assert.equal(h.mutations().length,0);
});

// 2026-12-01 (mock 24 revision 2): a procedure is one screen, so there is no stage screen to leave. The stage to go
// on with is the one that shows its jobs; a closed round shows none until one is unfolded.
test('explicit run overview and closed-run history remain reachable on the one procedure screen',async()=>{
 const h=stageRuntimeFixture();await h.api.handleClick({dataset:{action:'job',jobId:'h'}});assert.equal(h.api.snapshot().selection.job_id,'h');
 await h.api.handleClick({dataset:{action:'overview'}});
 let selection=h.api.snapshot().selection;assert.equal(selection.tab,'overview');assert.equal(selection.job_id,'');assert.equal(selection.stage_id,'');
 const openStages=picked=>copy(html('workRunOpenStages(state,selection)',{state:h.state,selection:picked}));
 assert.deepEqual(openStages({mode:'work',tab:'overview'}),['t'],'during a round the stage to go on with shows its jobs');
 h.state.run.status='completed';assert.deepEqual(openStages({mode:'work',tab:'overview'}),[]);
 assert.deepEqual(openStages({mode:'work',tab:'overview',stage_id:'t'}),['t'],'a stage another screen names is shown open');
 // The closed round is read on the same screen: its stage unfolds, and no row has anything to press.
 h.api.setState(h.state);h.api.setSelection({stage_open:[]});await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});
 selection=h.api.snapshot().selection;assert.deepEqual(copy(selection.stage_open),['t']);
 const closed=html('workRunTreeHTML(state,selection).body',{state:h.state,selection});
 assert.match(closed,/data-stage-job="h"/);assert.match(closed,/data-stage-job="a"/);assert.equal(actOf(rowOf(closed,'h')),'');assert.equal(actOf(rowOf(closed,'a')),'');assert.equal(actOf(stageRowOf(closed,'t')),'');
 assert.doesNotMatch(closed,/data-action="(?:stage_decide|stage_execute|stage_verdict|execute_scope|finish_run|overview_start)"/);
 await h.api.handleClick({dataset:{action:'stage_details'}});assert.equal(h.api.snapshot().selection.tab,'run_details');assert.equal(h.mutations().length,0);
});

// 2026-11-18 first-user review: a run of human checks showed the sentence about running tool and AI work.
test('run details explain tool and AI execution only when such work can be run',()=>{
 const h=sharedRuntimeFixture(),runState=h.snapshot.state.run;h.snapshot.selection.tab='run_details';
 runState.definition.nodes={p:{id:'p',type:'p',name:'절차'},t:{id:'t',type:'t',parent:'p',name:'점검'},j:{id:'j',type:'j',parent:'t',name:'사람 확인',mode:'human',inputs:[],result_block:'human_confirm'}};
 runState.jobs={j:{status:'ready'}};
 let out=h.overview();
 assert.doesNotMatch(out,/ew-scope-execution|도구·AI 작업을 진행합니다|data-action="execute_scope"/);
 runState.definition.nodes.j={id:'j',type:'j',parent:'t',name:'문서 찾기',mode:'tool',shared_tool_id:'shared',inputs:[],result_block:'list_confirm'};runState.jobs={j:{can_execute:true}};out=h.overview();
 assert.match(out,/class="ew-scope-execution">.*data-action="execute_scope".*도구·AI 작업을 진행합니다/);
});

// 2026-11-18 first-user review: the log printed the account id of whoever judged a job.
test('stage log names the person who judged a job the way the judgment record does',()=>{
 const {state}=stageRuntimeFixture();state.people=[{id:'actor',name:'김담당',label:'김담당',value:{kind:'user',id:'actor'}}];
 state.run.jobs.h.decision_history=[{item_id:'job',judgment_id:'yes',verdict:'completed',actor_id:'actor',created_at:'2026-10-27T14:21:00Z'}];
 const named=tree(state,{stage_tab:'log'});
 assert.match(named,/<strong>1\.1 직접 확인<\/strong><span>[^<·]+ · 김담당</);assert.doesNotMatch(named,/· actor<|undefined/);
 state.people=[];
 assert.match(tree(state,{stage_tab:'log'}),/<strong>1\.1 직접 확인<\/strong><span>[^<·]+ · actor</);
});

// Before a run exists the one dark button only starts one. "실행" is kept for tool work in a started run.
// 2026-12-01 (mock 24 revision 2): the per-stage 시작 · 지금 실행 of the summary is gone on purpose. 시작 starts the whole
// procedure; 지금 실행 is on the row of an open stage while two or more of its tool or AI jobs have not run.
// 2026-12-06 (mock 24 revision 4): that run is called 모두 실행 and sits in the run place of the stage's row, the place
// where each of its jobs has 실행. The dark button of the heading row is kept for going on with the procedure.
test('the summary button reads 시작 until a run exists; afterwards 모두 실행 is in the run place of the open stage row for two or more jobs that have not run',()=>{
 const started=stageRuntimeFixture().state,nodes=started.run.definition.nodes;
 const summary=body=>body.match(/<div class="ew-center-task-heading ew-stage-summary">[\s\S]*?<\/div>/)[0];
 const idle={...started,run:null,workflow:{...started.workflow,published_version:1,published:{name:'배포 산출물 점검',nodes}}};
 const waiting=tree(idle,{stage_tab:'work'});
 assert.match(summary(waiting),/<h3>단계 1개<\/h3><span class="ew-run-count">작업 2개<\/span>.*<button type="button" class="ew-secondary ew-stage-run-button" data-action="overview_start" aria-label="배포 산출물 점검 시작">(?:<svg[\s\S]*?<\/svg>)?<span>시작<\/span><\/button><\/div>$/);
 assert.doesNotMatch(waiting,/지금 실행|모두 실행|data-action="(?:stage_start|execute_scope|stage_execute)"/);assert.equal([...waiting.matchAll(/ew-stage-run-button/g)].length,1);
 // one job that can run has its own 실행: the stage offers nothing more, and the progress control only navigates
 let running=tree(started,{stage_tab:'work'});
 assert.match(summary(running),/작업 0 \/ 2 완료/);
 assert.match(summary(running),/data-action="stage_next" data-node-id="t"/);
 assert.doesNotMatch(summary(running),/ew-run-columns|data-mutation/);
 assert.doesNotMatch(running,/지금 실행|모두 실행|data-action="(?:execute_scope|stage_start|overview_start)"/);assert.match(runOf(rowOf(running,'a')),/data-action="stage_execute" data-job-id="a" aria-label="실제 도구 실행" data-mutation>/);
 nodes.a2={...nodes.a,id:'a2',name:'실제 도구 둘째'};started.run.jobs.a2={status:'ready',can_execute:true};running=tree(started,{stage_tab:'work'});
 assert.match(runOf(stageRowOf(running,'t')),/^<button type="button" class="ew-vd-run" data-action="execute_scope" data-node-id="t" data-mutation aria-label="1차 점검 단계의 도구 작업 모두 실행">(?:<svg[\s\S]*?<\/svg>)?<span>모두 실행<\/span><\/button>$/);assert.equal(personOf(stageRowOf(running,'t')),'','a stage has nothing a person answers');assert.doesNotMatch(running,/지금 실행/);
 assert.doesNotMatch(summary(running),/data-mutation|data-action="execute_scope"/);
 // a folded stage has no button on its row, and once one of the two has run the other has its own 실행 only
 assert.equal(actOf(stageRowOf(html('workRunTreeHTML(state,{stage_open:[]}).body',{state:started}),'t')),'');
 started.run.attempts=[{id:'x1',job_id:'a2',number:1,status:'succeeded'}];Object.assign(started.run.jobs.a2,{status:'completed',attempt_id:'x1'});
 assert.equal(actOf(stageRowOf(tree(started,{stage_tab:'work'}),'t')),'');
});

test('work progress counts settled jobs, distinguishing exclusion and confirmed partial reads from completion',()=>{
 const {state}=stageRuntimeFixture(),jobs=state.run.jobs;
 delete state.run.definition.nodes.other;
 jobs.a={status:'partial'};jobs.h={status:'excluded'};
 const view=()=>tree(state);
 assert.match(view(),/작업 1 \/ 2 처리/);
 assert.match(view(),/완료 0개 · 적용 제외 1개/);
 assert.match(view(),/<progress class="ew-run-meter" value="1" max="2" aria-label="1차 점검 진행률">/);
 assert.doesNotMatch(view(),/data-action="finish_run"/);
 jobs.a.partial_confirmed=true;
 const body=view();
 assert.match(body,/작업 2 \/ 2 처리/);
 assert.match(body,/완료 0개 · 적용 제외 1개 · 부분 확인 1개/);
 assert.match(rowOf(body,'a'),/>부분 확인</);
 assert.match(rowOf(body,'h'),/>적용 제외</);
 assert.doesNotMatch(body,/2 \/ 2 완료|ew-run-columns|ew-run-meter/);
 assert.match(body,/data-action="finish_run"/);
 // A saved partial flag must not count an excluded job a second time.
 jobs.h.partial_confirmed=true;
 assert.match(view(),/완료 0개 · 적용 제외 1개 · 부분 확인 1개/);
 assert.match(rowOf(view(),'h'),/>적용 제외</);
 jobs.h={status:'completed'};jobs.a={status:'ready'};
 assert.match(view(),/작업 1 \/ 2 완료/);
 assert.doesNotMatch(view(),/ew-run-breakdown/);
 state.run.can_write=false;
 assert.doesNotMatch(view(),/ew-run-columns|data-action="finish_run"/);
});

test('stage log keeps its compact time column and retains the full timestamp accessibly',()=>{
 const {state}=stageRuntimeFixture();state.run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded',created_at:'2026-10-27T14:20:00Z'}];
 const out=tree(state,{stage_tab:'log'});
 assert.match(out,/<time datetime="2026-10-27T14:20:00Z" title="[^"]*2026[^\"]*" aria-label="[^"]+">\d{2}:\d{2}<\/time>/);
});

function stagePreviewFixture(){
 const h=stageRuntimeFixture();h.state.workflow.published_version=3;h.state.workflow.system_id='EMS';h.state.workflow.published=h.state.run.definition;h.state.workflow.draft={nodes:{secret:{id:'secret',type:'t',name:'비공개 초안'}}};delete h.state.run;
 h.api.setSelection({run_id:'',stage_id:'',stage_overview:false});return h;
}
test('operations31 preview reads only published stages without a run or factory',async()=>{
 const h=stagePreviewFixture(),picked=()=>h.api.snapshot().selection,screen=()=>html('workRunTreeHTML(state,selection).body',{state:h.state,selection:picked()});
 // The first stage is readable before starting a round. Explicitly folding it stays respected.
 assert.deepEqual(copy(html('workRunOpenStages(state,selection)',{state:h.state,selection:picked()})),['t']);
 const overview=screen();assert.match(overview,/aria-label="업무 단계"/);assert.match(overview,/<h3>단계 1개<\/h3>/);assert.match(stageRowOf(overview,'t'),/data-stage-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>작업 2개<\/span>/);assert.match(overview,/전체 공장 · EMS/);assert.doesNotMatch(overview,/비공개 초안|진행 건 시작|ew-adhoc-start|data-mutation/);
 assert.match(overview,/data-stage-job="h"[\s\S]*data-stage-job="a"/);
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});
 assert.deepEqual(copy(picked().stage_open),[]);assert.doesNotMatch(screen(),/data-stage-job=/);
 for(const action of ['stage_toggle','stage_open','stage_next'])await h.api.handleClick({dataset:{action,nodeId:'secret'}});
 assert.deepEqual(many(copy(picked().stage_open ?? [])),[],'a stage of the unpublished draft is not a stage of this screen');assert.equal(picked().stage_id,'');
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.deepEqual(copy(picked().stage_open),['t']);assert.match(screen(),/data-stage-job="h"[\s\S]*data-stage-job="a"/);
 for(const action of ['stage_evidence','stage_tab','stage_decide','stage_execute'])await h.api.handleClick({dataset:{action,jobId:'h',tab:'rules',verdict:'completed',judgmentId:'yes'}});
 await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t'}});
 assert.equal(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').length,0);
 const body=screen();assert.doesNotMatch(body,/판정 단어|data-tab="rules"/);assert.match(body,/data-tab="work" aria-pressed="true"/);
});
function stageStartDialog(h){
 const root=Object.values(h.state.workflow?.published?.nodes || {}).find(node=>node.type==='p');
 if(root)root.inputs=[{id:'note',name:'이전 시작 메모',type:'text',scope:'run'}];
 const pending=deferred(),options=[];h.setDialog(value=>{options.push(value);return pending.promise;});return {pending,options};
}
// 2026-12-01 (mock 24 revision 2): 시작 of the procedure is the only start before a round; a stage has none of its own.
test('preview start uses the procedure start control and never opens a questions dialog',async()=>{
 const h=stagePreviewFixture(),dialog=stageStartDialog(h);await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});
 const body=html('workRunTreeHTML(state,selection).body',{state:h.state,selection:h.api.snapshot().selection});assert.equal([...body.matchAll(/data-action="overview_start"/g)].length,1);assert.doesNotMatch(body,/data-action="(?:stage_start|execute_scope|stage_execute|stage_decide|stage_verdict)"/);assert.ok([...body.matchAll(/<button[^>]*data-action="overview_start"[^>]*>/g)].every(match=>!match[0].includes('aria-haspopup')&&!match[0].includes('aria-controls')&&!match[0].includes('disabled')));const emptyRecord=tree(h.state,recordOf('h'));assert.match(emptyRecord,/title="읽기 전용 판정 사유"/);assert.doesNotMatch(emptyRecord,/title="저장된 판정 사유"/);
 // a start that names a stage, or a job outside every stage, starts nothing
 await h.api.handleClick({dataset:{action:'stage_start',jobId:'other'}});await h.api.handleClick({dataset:{action:'stage_start',nodeId:'t'}});assert.equal(dialog.options.length,0);
 await h.api.handleClick({dataset:{action:'overview_start'}});assert.equal(dialog.options.length,0);
 assert.deepEqual(h.calls.filter(call=>call.body?.action==='start_run').map(call=>call.body.inputs),[{}]);
});
// 2026-11-25 (PR #156 review): a required value that cannot be read yet when the window opens (an empty required
// number) must not end the start before the person has typed it; what is wrong is said when 시작 is pressed.
test('a required field on a later job does not block starting or run that job',async()=>{
 const h=stagePreviewFixture(),d=stageStartDialog(h);h.state.workflow.published.nodes.a.inputs=[{id:'count',type:'number',required:true,scope:'run'}];
 await h.api.handleClick({dataset:{action:'overview_start'}});assert.equal(d.options.length,0);
 assert.deepEqual(h.calls.filter(call=>call.body?.action==='start_run').map(call=>call.body.inputs),[{}]);assert.equal(h.calls.some(call=>call.body?.action==='execute_job'),false);
});
test('a saved deadline can be entered on the job that refers to the legacy date',async()=>{
 const field={id:'release',name:'배포일',type:'datetime',scope:'run'},definition={nodes:{p:{type:'p',inputs:[field,{id:'unrelated',type:'text'}]},j:{type:'j',mode:'human',deadline:{input:'release'}}}};
 assert.equal(html('workStageAskFields(definition.nodes.j,definition).map(f=>f.id).join()',{definition}),'release');
 assert.equal(html('workJobInputFields({},definition).length',{definition}),0);
});
test('stage grouping visits each job and attempt once and follows the current saved hierarchy',()=>{
 const nodes={
  p:{id:'p',type:'p',children:['outer','empty']},
  empty:{id:'empty',type:'t',parent:'p',children:[]},
  inner:{id:'inner',type:'t',parent:'outer',children:['a']},
  outer:{id:'outer',type:'t',parent:'p',children:['b','inner']},
  a:{id:'a',type:'j',mode:'human'},b:{id:'b',type:'j',mode:'human',parent:'outer'},
  extra:{id:'extra',type:'j',mode:'human',parent:'outer'},orphan:{id:'orphan',type:'j',parent:'p'}
 };
 let parent='inner',visits=0,reads=0;
 Object.defineProperty(nodes.a,'parent',{get(){visits++;return parent;}});
 const attempts=[{id:'old',job_id:'a'},{id:'other',job_id:'b'},{id:'new',get job_id(){reads++;return 'a';}}];
 const state={run:{definition:{nodes},jobs:{a:{current_attempt:'new'}},attempts}};
 const context=renderer({state}),groups=()=>run(context,'workRunGroups(state)');
 const summary=list=>copy(list.map(({stage,rows})=>[stage.id,rows.map(row=>row.node.id)]));
 const first=groups();
 assert.deepEqual(summary(first),[['outer',['b','a','extra']],['inner',['a']],['empty',[]]]);
 assert.equal(visits,1);assert.equal(reads,1);
 const row=first[1].rows[0];assert.equal(row.attempt.id,'new');
 assert.deepEqual(copy(row.attempts.map(item=>item.id)),['old','new']);
 parent='empty';state.run.jobs.a.current_attempt='old';state.run.can_write=false;
 const next=groups();assert.deepEqual(summary(next),[['outer',['b','extra']],['inner',[]],['empty',['a']]]);
 assert.equal(next[2].rows[0].attempt.id,'old');assert.equal(next[2].rows[0].canDecide,false);
 assert.equal(visits,2);assert.equal(reads,2);
});
test('unpublished workflows never expose author drafts to operations preview',()=>{
 const h=stagePreviewFixture();delete h.state.workflow.published;delete h.state.workflow.published_version;
 assert.deepEqual(JSON.parse(JSON.stringify(html('workPublishedDefinition(state)',{state:h.state}))),{});
 // a selection that still names a stage of the draft shows nothing of it
 assert.deepEqual(copy(html('workRunGroups(state).map(group=>group.stage.id)',{state:h.state})),[]);
 const screen=html('workRunTreeHTML(state,{stage_id:"secret",stage_open:["secret"],stage_evidence:["secret"]})',{state:h.state});
 assert.match(screen.body,/아직 게시되지 않은 업무 절차입니다/);assert.equal(screen.menu,'');assert.doesNotMatch(screen.body,/비공개 초안|data-stage=|data-action="(?:overview_start|stage_toggle|stage_start)"/);
});
test('unpublished operation entry and saved start tabs keep the new empty overview for every mode',()=>{
 for(const mode of ['on_demand','periodic','emergency'])for(const tab of ['overview','start','run_details']){
  const h=sharedRuntimeFixture();delete h.snapshot.state.run;
  h.snapshot.state.workflow={id:'w',name:'미게시 절차',mode,system_id:'EMS',can_manage:true,draft:{nodes:{secret:{id:'secret',type:'t',name:'초안 전용 단계'}}}};
  h.snapshot.selection={mode:'work',workflow_id:'w',job_id:'',stage_id:'secret',tab};
  const out=h.overview();assert.match(out,/^<header class="ew-vd-head">[\s\S]*<h2>미게시 절차<\/h2>/,mode+'/'+tab);assert.match(out,/게시되지 않은 업무 절차/);assert.doesNotMatch(out,/초안 전용 단계|새로 시작|진행 건 시작|ew-adhoc-start|ew-run-tree|data-action="(?:start_run|stage_start|stage_open|stage_toggle|overview_start|execute_scope)"/);
 }
});
test('operations overview shows no execution mode and uses the published name ahead of author draft metadata',()=>{
 const h=stagePreviewFixture();h.state.workflow.name='미게시 이름';h.state.workflow.mode='on_demand';
 for(const mode of ['periodic','emergency','on_demand',undefined]){
  h.state.workflow.published.mode=mode;const out=html('workRunTreeHTML(state,{}).body',{state:h.state});assert.doesNotMatch(out,/주기|예약 없음|수시|비상|자동 실행|periodic|emergency|on_demand/);assert.match(out,/<p class="ew-center-scope">전체 공장 · EMS · <span class="version">최신 게시본 v3<\/span><\/p>/);assert.match(out,/<h2>배포 산출물 점검<\/h2>/);assert.doesNotMatch(out,/미게시 이름/);
  // with a stage unfolded and on the other tabs the head is the same one
  for(const stage_tab of ['work','log']){const stage=tree(h.state,{stage_tab});assert.match(stage,/<h2>배포 산출물 점검<\/h2>/);assert.match(stage,/aria-label="배포 산출물 점검 시작"|<h3>실행 기록<\/h3>/);assert.doesNotMatch(stage,/미게시 이름|수시|비상|periodic|emergency|on_demand/);}
 }
});
test('restored unpublished operations selections return to my work while author drafts and existing runs remain selected',async()=>{
 for(const mode of ['on_demand','periodic','emergency'])for(const tab of ['overview','start','run_details'])for(const target of ['unpublished','author','published','run']){
  const h=controller(),workflow={id:'w',system_id:'EMS',mode,published_version:target==='published'?1:null,draft:{name:'kept draft',nodes:{}}};
  const saved={mode:target==='author'?'author':'work',system_id:'EMS',workflow_id:'w',run_id:target==='run'?'r':'',job_id:'',stage_id:'old-stage',tab,start_inputs:{w:{note:'kept input'}}};
  const state={ok:true,capabilities:{actor_id:'a',can_author:true},systems:['EMS'],workflows:[workflow],runs:[],ui_state:{revision:1,state:{selection:saved}}};
  h.api.setRestored(false);h.setReply(call=>call.url.includes('workspace?')?{...state,workflow:new URL(call.url,'http://native.test').searchParams.get('workflow_id')?workflow:null,...(target==='run'?{run:{id:'r',workflow_id:'w',definition:{name:'fixed version',nodes:{}},jobs:{}}}:{})}:{ok:true});
  await h.api.refresh();const actual=h.api.snapshot();
  assert.equal(actual.selection.workflow_id,target==='unpublished'?'':'w',mode+'/'+tab+'/'+target);
  assert.equal(actual.selection.tab,target==='unpublished'?'overview':tab);
  assert.equal(actual.state.workflows[0].draft.name,'kept draft');assert.equal(actual.selection.start_inputs.w.note,'kept input');
  if(target==='unpublished'){assert.equal(actual.state.workflow,null);assert.equal(actual.selection.stage_id,'');}
  if(target==='run'){assert.equal(actual.selection.run_id,'r');assert.equal(actual.state.run.definition.name,'fixed version');}
  assert.equal(h.calls.some(call=>call.body),false);
 }
});
test('stale workflow actions are blocked in operations but drafts still open in authoring',async()=>{
 for(const mode of ['work','author'])for(const published of [false,true]){
  const h=controller(),workflow={id:'w',system_id:'EMS',published_version:published?1:null,draft:{name:'kept'}};
  const state={ok:true,capabilities:{actor_id:'a',can_author:true},systems:['EMS'],workflows:[workflow],workflow,runs:[]};
  h.api.setState(state);h.api.setSelection({mode,system_id:'EMS',workflow_id:'',run_id:'',tab:'overview'});
  h.setReply(call=>call.url.includes('workspace?')?state:{ok:true});
  await h.api.handleClick({dataset:{action:'workflow',workflowId:'w'}});
  assert.equal(h.api.snapshot().selection.workflow_id,mode==='author'||published?'w':'');
  if(mode==='work'&&!published)assert.equal(h.calls.length,0);
  assert.equal(h.calls.some(call=>call.body),false);
 }
});
// 2026-12-01 (mock 24 revision 2): a round is started for the procedure, not for a stage. It comes back to the
// procedure screen with the first stage that has work unfolded, whichever stage was unfolded before.
test('all explicit starts return to the procedure screen with its first stage unfolded, without automatically executing it',async()=>{
 for(const mode of ['on_demand','periodic','emergency']){
  const h=stagePreviewFixture(),definition=h.state.workflow.published,dialog=stageStartDialog(h);definition.mode=mode;definition.execution_scope='factory';definition.nodes.t2={id:'t2',parent:'p',type:'t',name:'후속 단계'};definition.nodes.z={id:'z',parent:'t2',type:'j',name:'후속 확인',mode:'human'};
  h.api.setSelection({system_id:'EMS',factory_id:'factory',stage_open:['t2']});
  h.setReply(call=>{if(call.body?.action==='start_run'){h.state.run={id:'new-run',workflow_id:'w',factory_id:'factory',definition,status:'open',jobs:{},attempts:[],revision:1};return {ok:true,run:h.state.run};}return call.url.includes('workspace?')?h.state:{ok:true};});
  await h.api.handleClick({dataset:{action:'overview_start'}});assert.equal(dialog.options.length,0);
  const starts=h.calls.filter(call=>call.body?.action==='start_run');assert.equal(starts.length,1);assert.equal(starts[0].body.factory_id,'factory');assert.equal(starts[0].body.version,3);assert.equal(Object.hasOwn(starts[0].body,'sharing'),false);assert.deepEqual(starts[0].body.inputs,{});
  assert.equal(h.api.snapshot().selection.run_id,'new-run',mode);assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t'],mode);assert.equal(h.api.snapshot().selection.stage_id,'',mode);assert.equal(h.api.snapshot().selection.start_stage_id,'',mode);assert.equal(h.api.snapshot().selection.tab,'overview',mode);assert.equal(h.calls.filter(call=>['execute_scope','execute_job'].includes(call.body?.action)).length,0);
 }
});
test('unpublished procedures cannot start and stale start replies cannot select a run',async()=>{
 const unpublished=stagePreviewFixture(),blocked=stageStartDialog(unpublished);delete unpublished.state.workflow.published_version;delete unpublished.state.workflow.published;
 await unpublished.api.handleClick({dataset:{action:'start_run'}});assert.equal(blocked.options.length,0);assert.equal(unpublished.calls.length,0);
 const h=stagePreviewFixture(),reply=deferred();h.setReply(call=>call.body?.action==='start_run'?reply.promise:{ok:true});
 const action=h.api.handleClick({dataset:{action:'overview_start'}});h.setAuth('different-account');reply.resolve({ok:true,run_id:'old-account-run'});await action;
 assert.notEqual(h.api.snapshot().selection.run_id,'old-account-run');
});
test('missing left factory shows a notice without a second picker or start action',async()=>{
 const h=stagePreviewFixture(),dialog=stageStartDialog(h);h.state.workflow.published.execution_scope='factory';h.api.setSelection({stage_id:'t',factory_id:''});
 const action=h.api.handleClick({dataset:{action:'overview_start'}});
 assert.equal(dialog.options[0].readOnlyDetail,true);assert.doesNotMatch(dialog.options[0].html,/ees-work-start|ees-start-factory/);
 dialog.pending.resolve(false);await action;assert.equal(h.calls.filter(call=>call.body?.action==='start_run').length,0);
});

// Mock 41: opening a procedure and opening one of its rounds are separate choices.
function publishedEntry(scope='system',count=1){
 const h=stagePreviewFixture(),{state}=h,{workflow}=state;
 Object.assign(workflow,{published_version:6,mode:'emergency',category:'incident',execution_scope:scope==='factory'?'system':'factory'});
 workflow.draft.execution_scope=workflow.execution_scope;
 Object.assign(workflow.published,{execution_scope:scope,category:'ops'});
 const {nodes}=workflow.published;
 for(let i=2;i<=5;i++){
  nodes['t'+i]={id:'t'+i,type:'t',parent:'p',name:i+'차 점검'};
  nodes['j'+i]={id:'j'+i,type:'j',parent:'t'+i,name:i+'차 확인',mode:'human'};
 }
 const old=copy(workflow.published);
 for(const id of ['t4','j4','t5','j5'])delete old.nodes[id];
 const first={id:'first',workflow_id:'w',system_id:'EMS',factory_id:scope==='system'?'':'f1',owner:'another-user',status:'open',version:2,progress:{completed:2,total:3},created_at:'2026-12-12T01:15:00Z'};
 state.workflow_active_runs=[first,{...first,id:'other-factory',factory_id:'f2'}];
 if(count===2)state.workflow_active_runs.push({...first,id:'second',version:6});
 state.runs=[first,{...first,id:'other-workflow',workflow_id:'else'},{...first,id:'other-system',system_id:'APC'},{...first,id:'closed',status:'completed'},{...first,id:'cancelled',status:'cancelled'},{...first,id:'test',mode:'try'}];
 const firewall={id:'firewall',system_id:'EMS',published_version:1,published:{...old,name:'방화벽 확인'}};
 state.workflows=[workflow,firewall];
 const run={...first,definition:old,revision:7,jobs:{h:{status:'completed'}},inputs:{note:'기존 입력'},attempts:[]};
 h.api.setSelection({system_id:'EMS',factory_id:'f1'});
 h.setReply(call=>{
  if(!call.url.includes('workspace?'))return {ok:true};
  const params=new URL(call.url,'http://native.test').searchParams;
  return {...state,workflow:params.get('workflow_id')==='firewall'?firewall:workflow,run:params.get('run_id')===run.id?run:undefined};
 });
 return {...h,run,...drawnPanel(h),choose:(workflowId='w')=>h.api.handleClick({dataset:{action:'workflow',workflowId}})};
}
test('mock 41: switching back and reselecting the same procedure always show the published work tab',async()=>{
 const h=publishedEntry();
 await h.choose('firewall');assert.match(h.draw(),/방화벽 확인/);
 await h.choose();assert.match(h.draw(),/최신 게시본 v6/);assert.match(h.draw(),/<h3>단계 5개<\/h3>/);
 h.api.setSelection({stage_id:'t2',stage_tab:'log',stage_open:['t2'],stage_evidence:['j2'],job_id:'j2',show_active_runs:true});
 await h.choose();
 const {selection}=h.api.snapshot();
 assert.equal(selection.tab,'overview');assert.equal(selection.run_id,'');assert.equal(selection.job_id,'');assert.equal(selection.stage_id,'');assert.equal(selection.stage_tab,'work');
 assert.deepEqual(copy(selection.stage_open),['t']);assert.deepEqual(copy(selection.stage_evidence),[]);assert.ok(!selection.show_active_runs);
 assert.match(h.draw(),/data-tab="work" aria-pressed="true"/);assert.doesNotMatch(h.draw(),/비공개 초안|data-action="(?:open_run|stage_details)"/);
 assert.ok(h.calls.every(call=>!call.url.includes('run_id=first')&&(!call.body||call.body.action==='save_ui')));
});
test('mock 41: both the workspace link and the retired chooser open the publication on the work tab',async()=>{
 for(const source of ['workspace','active_runs']){
  const h=publishedEntry('system',2),old={workflow_id:'w',tab:'active_runs',stage_tab:'log',job_id:'j2',run_id:'first'};
  if(source==='workspace'){
   h.api.setSelection({...old,mode:'author',tab:'overview',stage_open:['t2']});
   await h.designer.callbacks.navigate('work',{tab:'overview',workflow_id:'w',run_id:'',job_id:'',stage_id:'',stage_overview:false});
  }else{
   h.state.ui_state={revision:1,state:{selection:old}};h.api.setRestored(false);await h.api.refresh();
  }
  const {selection}=h.api.snapshot();assert.equal(selection.tab,'overview');assert.equal(selection.stage_tab,'work');assert.equal(selection.run_id,'');
  assert.match(h.draw(),/최신 게시본 v6/);assert.match(h.draw(),/진행 중 2건/);assert.doesNotMatch(h.draw(),/data-action="open_run"/);
 }
});
test('mock 41: only opening a listed round selects v2, refresh keeps it and latest returns to v6 without writes',async()=>{
 const h=publishedEntry(),before=copy(h.run);
 await h.choose();
 assert.match(h.draw(),/진행 중 1건/);assert.doesNotMatch(h.draw(),/data-action="(?:overview_start|open_run)"/);
 await h.press('active_runs');assert.match(h.draw(),/id="current-runs"/);assert.match(h.draw(),/data-run-id="first"/);assert.match(h.draw(),/게시 v2<\/b><small>[^<]+ 시작 · 작업 2\/3 완료/);
 assert.equal(h.api.snapshot().selection.run_id,'');assert.match(h.draw(),/<h3>단계 5개<\/h3>/);
 await h.press('active_runs');assert.doesNotMatch(h.draw(),/data-action="open_run"/);
 await h.press('active_runs');await h.press('open_run');
 assert.equal(h.api.snapshot().selection.run_id,'first');assert.match(h.draw(),/진행 중 · v2/);assert.match(h.draw(),/<h3>단계 3개<\/h3>/);
 assert.match(h.draw(),/최신 게시본 v6 보기/);assert.match(h.draw(),/data-action="stage_details"/);
 await h.api.refresh();assert.equal(h.api.snapshot().state.run.inputs.note,before.inputs.note);
 await h.press('latest');assert.equal(h.api.snapshot().selection.run_id,'');assert.match(h.draw(),/<h3>단계 5개<\/h3>/);assert.doesNotMatch(h.draw(),/data-action="open_run"/);
 assert.deepEqual(h.run,before);assert.ok(h.calls.every(call=>!call.body||call.body.action==='save_ui'));
});
test('mock 41: a cached procedure is not shown as latest until the selected version and active runs arrive',async()=>{
 const h=publishedEntry(),pending=deferred();
 await h.choose();await h.choose('firewall');
 h.setReply(call=>call.url.includes('workspace?')?pending.promise:{ok:true});
 const returning=h.choose();
 assert.equal(h.api.snapshot().target_loading,true);
 pending.resolve({...h.state,workflow:{...h.state.workflow,published_version:7},runs:[],workflow_active_runs:[]});
 await returning;
 assert.equal(h.api.snapshot().target_loading,false);
 assert.match(h.draw(),/최신 게시본 v7/);assert.doesNotMatch(h.draw(),/data-action="active_runs"/);
});
test('mock 41: a late response for a record cannot replace the reselected publication',async()=>{
 const h=publishedEntry(),pending=deferred();
 h.setReply(call=>call.url.includes('run_id=first')?pending.promise:call.url.includes('workspace?')?h.state:{ok:true});
 const opening=h.api.handleClick({dataset:{action:'open_run',workflowId:'w',runId:'first'}});
 assert.ok(h.calls.some(call=>call.url.includes('run_id=first')));
 await h.choose();pending.resolve({...h.state,run:h.run});await opening;
 assert.equal(h.api.snapshot().selection.run_id,'');assert.match(h.draw(),/최신 게시본 v6/);assert.match(h.draw(),/<h3>단계 5개<\/h3>/);
});
test('mock 41: one or several active rounds are listed only for the published scope and stale starts never resume or duplicate them',async()=>{
 for(const scope of ['factory','system'])for(const count of [1,2]){
  const h=publishedEntry(scope,count);await h.choose();
  assert.equal(h.api.snapshot().selection.tab,'overview');assert.equal(h.api.snapshot().selection.run_id,'');
  assert.ok(h.draw().includes('진행 중 '+count+'건'));assert.doesNotMatch(h.draw(),/data-action="(?:open_run|overview_start|start_run)"/);
  await h.press('active_runs');
  const ids=[...h.draw().matchAll(/data-run-id="([^"]+)"/g)].map(match=>match[1]).sort();
  assert.deepEqual(ids,count===1?['first']:['first','second']);
  for(const action of ['overview_start','start_run'])await h.api.handleClick({dataset:{action}});
  assert.equal(h.api.snapshot().selection.run_id,'');assert.equal(h.api.snapshot().selection.tab,'overview');
  assert.ok(h.calls.every(call=>!call.body||call.body.action==='save_ui'));
 }
});
test('mock 41: incident and legacy periodic or emergency work keep both choices, even when versions match',async()=>{
 for(const mode of [null,'periodic','emergency']){
  const h=publishedEntry();
  Object.assign(h.state.workflow.published,{mode,category:mode?'ops':'incident'});h.state.runs[0].version=6;
  await h.choose();assert.equal(h.api.snapshot().selection.run_id,'');assert.match(h.draw(),/진행 중 1건/);
  const pending=deferred();
  h.setReply(call=>call.body?.action==='start_run'?pending.promise:call.url.includes('workspace?')?{...h.state,run:{...h.run,id:'new',definition:h.state.workflow.published}}:{ok:true});
  const start=h.press('overview_start');await h.api.handleClick({dataset:{action:'overview_start'}});
  pending.resolve({ok:true,run_id:'new'});await start;
  assert.equal(h.api.snapshot().selection.run_id,'new');
  assert.deepEqual(h.calls.filter(call=>call.body&&call.body.action!=='save_ui').map(call=>call.body.action),['start_run']);
 }
});
test('a system common start ignores the left factory and never sends remembered sharing',async()=>{
 const h=stagePreviewFixture(),dialog=stageStartDialog(h);h.state.workflow.published.execution_scope='system';h.state.runs=[{id:'elsewhere',workflow_id:'w',factory_id:'f1',status:'open'}];
 h.api.setSelection({system_id:'EMS',factory_id:'f1',start_groups:{w:['old-group']}});
 h.setReply(call=>call.body?.action==='start_run'?{ok:true,run_id:'system-run'}:call.url.includes('workspace?')?h.state:{ok:true});
 await h.api.handleClick({dataset:{action:'start_run'}});assert.equal(dialog.options.length,0);
 const start=h.calls.find(call=>call.body?.action==='start_run');assert.equal(start.body.factory_id,'');assert.equal(Object.hasOwn(start.body,'sharing'),false);assert.equal(h.api.snapshot().selection.start_groups,undefined);
});
function typeStageNote(h,value,readonly=false){const target={dataset:{jobId:'h'},value,readOnly:readonly,closest:selector=>selector==='[data-ees-work]'?{}:null,matches:selector=>selector==='[data-stage-note]'};h.api.handleEvent({type:'input',target});}
test('stage reason is an unsaved local draft and persists only with its explicit judgment',async()=>{
 const h=stageRuntimeFixture(),pendingTimers=h.timers.size;typeStageNote(h,'배치 변경 확인');assert.equal(h.calls.length,0);assert.equal(h.timers.size,pendingTimers);assert.equal(h.api.snapshot().selection.stage_notes,undefined);
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'conditional',verdict:'completed'}});
 assert.equal(h.mutations()[0].body.note,'배치 변경 확인');
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});assert.equal(h.mutations()[1].body.note,undefined);
});
test('failed judgment retains its reason while changed attempts and accounts cannot reuse that draft',async()=>{
 const h=stageRuntimeFixture();typeStageNote(h,'실패 뒤 보존');let fail=true;
 h.setReply(call=>call.body?.action==='human_confirm'&&fail?{ok:false,error:{message:'revision conflict'}}:call.url.includes('workspace?')?h.state:{ok:true});
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});fail=false;
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});assert.equal(h.mutations()[1].body.note,'실패 뒤 보존');
 typeStageNote(h,'이전 근거 초안');h.state.run.jobs.h.attempt_id='new-attempt';h.state.run.jobs.h.result_revision=2;
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});assert.equal(h.mutations()[2].body.note,undefined);
 typeStageNote(h,'이전 계정 초안');h.api.reset();h.api.setState(h.state);h.api.setSelection({mode:'work',workflow_id:'w',run_id:'r',job_id:'',tab:'overview',stage_id:'t'});
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});assert.equal(h.mutations()[3].body.note,undefined);
});
test('saved human reasons render read-only and retain previous judgments as history',()=>{
 const {state}=stageRuntimeFixture();state.run.jobs.h={status:'completed',decisions:{job:{item_id:'job',verdict:'completed',note:'기존 사유\n선택한 판정: 승인 (yes)',actor_id:'actor'}}};
 const body=tree(state,recordOf('h'));assert.match(body,/승인 선택/);assert.match(body,/<textarea[^>]*data-stage-note[^>]* readonly aria-readonly="true"[^>]*>기존 사유<\/textarea>/);assert.doesNotMatch(body,/선택한 판정: 승인/);
 // the record is one press under the unfolded job: the row and the unfolded job alone do not print the reason
 assert.doesNotMatch(tree(state,{stage_evidence:['h']}),/기존 사유|data-stage-note/);assert.match(jobOf(tree(state,{stage_evidence:['h']}),'h'),/<p data-job-record>승인 · actor[^<]*<\/p>/);
});
test('reason input reserves the existing judgment marker and rejects oversize text without truncating or saving it',async()=>{
 const h=stageRuntimeFixture(),definition=h.state.run.definition,node=definition.nodes.h,marker='\n선택한 판정: 조건부 승인 (conditional)',limit=4000-Array.from(marker).length;
 const body=tree(h.state,recordOf('h'));assert.match(body,new RegExp('<textarea data-stage-note data-job-id="h" maxlength="'+limit+'"'));
 typeStageNote(h,'가'.repeat(limit+1));await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'conditional',verdict:'completed'}});
 assert.equal(h.mutations().length,0);assert.match(h.api.snapshot().error,/아직 저장하지 않았습니다/);
 typeStageNote(h,'가'.repeat(limit));await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'conditional',verdict:'completed'}});assert.equal(h.mutations()[0].body.note,'가'.repeat(limit));
});
// 2026-12-01 (mock 24 revision 2): the fold of finished rows (완료 작업 N건) is gone on purpose. A finished job
// stays in its place; what folds is one job or one stage, each on its own.
test('folding a job or a stage keeps the failed execution visible and never submits another verdict',async()=>{
 const h=stageRuntimeFixture();h.state.run.jobs.a={status:'failed'};h.state.run.jobs.h={status:'completed',decisions:{job:{item_id:'job',verdict:'completed',note:'확인 근거\n선택한 판정: 승인 (yes)',actor_id:'actor'}}};
 const render=()=>html('workRunTreeHTML(state,selection).body',{state:h.state,selection:h.api.snapshot().selection}),jobs=out=>[...out.matchAll(/data-stage-job="([^"]+)"/g)].map(match=>match[1]);
 let out=render();assert.doesNotMatch(out,/stage_approved|ew-vd-group|완료 작업/);assert.deepEqual(jobs(out),['h','a']);
 assert.match(rowOf(out,'a'),/data-decision-status><i class="ew-vd-dot" data-verdict="bad"><\/i><span>실행 실패<\/span>/);assert.match(stageRowOf(out,'t'),/data-stage-status><i class="ew-vd-dot" data-verdict="bad"><\/i><span>실행 실패 1<\/span>/);
 await h.api.handleClick({dataset:{action:'stage_job',jobId:'h'}});await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'h'}});out=render();assert.match(out,/stage-evidence-h/);assert.match(out,/확인 근거/);
 // the finished job folds: its record goes with it, its row and the failed one stay
 await h.api.handleClick({dataset:{action:'stage_job',jobId:'h'}});out=render();assert.deepEqual(copy(h.api.snapshot().selection.stage_evidence),[]);assert.deepEqual(copy(h.api.snapshot().selection.stage_record),[]);
 assert.deepEqual(jobs(out),['h','a']);assert.doesNotMatch(out,/stage-evidence-h|stage-under-h|확인 근거/);assert.match(rowOf(out,'h'),/data-action="stage_job" data-job-id="h" aria-expanded="false"/);
 // the stage folds: its jobs are not drawn, and its row still says what failed
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});out=render();assert.deepEqual(jobs(out),[]);assert.match(out,/data-stage="t" data-stage-state="attention" data-open="false"/);assert.match(stageRowOf(out,'t'),/aria-expanded="false">[\s\S]*<span>실행 실패 1<\/span>/);
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});out=render();assert.deepEqual(jobs(out),['h','a']);assert.match(rowOf(out,'a'),/<span>실행 실패<\/span>/);
 // an action of the earlier fold does nothing
 const before=copy(h.api.snapshot().selection);await h.api.handleClick({dataset:{action:'stage_approved'}});assert.deepEqual(copy(h.api.snapshot().selection),before);assert.equal(h.mutations().length,0);
});
test('published job order survives changing decisions, with successful execution distinct from approval',()=>{
 const {state}=stageRuntimeFixture(),{nodes}=state.run.definition;
 nodes.p.children=['t'];nodes.t.children=['a','h']; // Opposite to the insertion order in nodes.
 state.run.jobs.a={status:'completed'};state.run.jobs.h={status:'completed',decisions:{job:{item_id:'job',verdict:'completed',note:'\n선택한 판정: 승인 (yes)',actor_id:'actor'}}};
 const render=selection=>tree(state,selection);
 const ids=out=>[...out.matchAll(/data-stage-job="([^"]+)"/g)].map(m=>m[1]);
 // finished rows are never folded away (the earlier stage_approved_expanded has no say)
 assert.deepEqual(ids(render({})),['a','h']);assert.deepEqual(ids(render({stage_approved_expanded:false})),['a','h']);
 const out=render({stage_approved_expanded:false,...recordOf('h')});assert.deepEqual(ids(out),['a','h']);assert.match(out,/stage-evidence-h/);
 // each row says where it stands in its own word; the stage is done and both jobs count toward the displayed total
 assert.match(rowOf(out,'a'),/data-decision-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>실행 완료<\/span>/);assert.match(rowOf(out,'h'),/data-decision-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>승인<\/span>/);
 assert.match(out,/data-handler="service" data-expanded="false"><div class="ew-run-job-row" data-row="job" data-job-id="a" data-places="keep">/);assert.match(out,/data-handler="human" data-expanded="true"><div class="ew-run-job-row" data-row="job" data-job-id="h" data-places="keep">/);
 assert.match(out,/data-stage="t" data-stage-state="done"/);assert.match(stageRowOf(out,'t'),/data-stage-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>완료<\/span>/);assert.match(out,/<span class="ew-stage-completed">작업 2 \/ 2 완료<\/span>/);
 nodes.t.children.reverse();state.run.jobs.a={status:'failed'};const revised=render({});assert.deepEqual(ids(revised),['h','a']);assert.match(revised,/<span class="ew-stage-completed">작업 1 \/ 2 완료<\/span>/);assert.match(stageRowOf(revised,'t'),/<span>실행 실패 1<\/span>/);assert.match(rowOf(revised,'a'),/<span>실행 실패<\/span>/);
});

// 2026-12-01 (mock 24 revision 2): the stages are folds of one screen, so a fold keeps the viewport; each tab of
// the procedure still restores its own.
test('procedure tabs restore their own scroll, a fold keeps the viewport, and the note caret survives chat layout changes',()=>{
 const {state}=stageRuntimeFixture();
 state.run.definition.nodes.next={id:'next',type:'t',parent:'p',children:['later'],name:'다음 단계'};state.run.definition.nodes.later={id:'later',type:'j',parent:'next',name:'후속 확인',mode:'human'};
 const document={activeElement:null,querySelector:()=>null,createElement:()=>({})};
 let content=null,controls=[];
 function control(tagName,attrs){
  return {tagName,selectionStart:0,selectionEnd:0,selectionDirection:'none',getAttribute:key=>attrs[key] ?? null,hasAttribute:key=>Object.hasOwn(attrs,key),
   focus(){document.activeElement=this;},setSelectionRange(start,end,direction){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}};
 }
 const host={dataset:{},isConnected:true,classList:{toggle(){}},setAttribute(){},contains:el=>controls.includes(el),querySelector:selector=>selector==='#ees-work-content'?content:null,
  querySelectorAll:selector=>selector==='button,input,select,textarea,a,summary'?controls:[],
  set innerHTML(value){content={scrollTop:0};controls=value.includes('data-stage-note')?[control('BUTTON',{'data-action':'job','data-job-id':'h'}),control('TEXTAREA',{'data-job-id':'h','data-stage-note':''})]:[];document.activeElement=null;}};
 const context=renderer({document,window:{__eesSourceShellV1:{hosts:()=>({panel:host}),publish(){}}}}),view=run(context,'createWorkView({callbacks:{}})');
 const render=(stage_open,stage_tab,layout={})=>view.render({state,selection:{mode:'work',workflow_id:'w',run_id:'r',tab:'overview',stage_open,stage_tab,...recordOf('h'),stage_notes:{'actor/r/h//0':'개인 메모'},...layout}});
 const initial=structuredClone(state);
 render(['t'],'work');content.scrollTop=215;const original=controls[1];original.focus();original.setSelectionRange(1,3,'forward');
 render(['t'],'work',{chat_open:false,chat_width:400});
 assert.equal(content.scrollTop,215);assert.notEqual(controls[1],original);
 assert.equal(document.activeElement,controls[1]);assert.deepEqual([controls[1].selectionStart,controls[1].selectionEnd,controls[1].selectionDirection],[1,3,'forward']);
 // another stage unfolded beside the first: the same screen, the same place, the same caret
 render(['t','next'],'work');assert.equal(content.scrollTop,215);assert.equal(document.activeElement,controls[1]);assert.deepEqual([controls[1].selectionStart,controls[1].selectionEnd],[1,3]);
 render(['t','next'],'log');assert.equal(content.scrollTop,0);content.scrollTop=88;
 render(['next'],'work');assert.equal(content.scrollTop,215);content.scrollTop=29;
 render(['t'],'log');assert.equal(content.scrollTop,88);
 render(['t','next'],'work');assert.equal(content.scrollTop,29);
 assert.deepEqual(state,initial);
});

// ---- The procedure screen: rules no earlier test covered (2026-12-01, design mock 24 revision 2) ----
// Three stages: a person's check and a tool job, two tool jobs, a person's check. The reply plays the server: an answer
// is saved as the job's answer (미승인 leaves the job to see to) and a run completes the job.
function treeFixture({started=true}={}){
 const h=stageRuntimeFixture(),nodes=h.state.run.definition.nodes,run=h.state.run,tool={mode:'tool',human_confirmation:false,result_block:'values',tool_reference:{tool_id:'native',function:'read',content_hash:'synthetic'}};delete nodes.other;
 Object.assign(nodes,{p:{id:'p',type:'p',children:['t','t2','t3']},t:{...nodes.t,children:['h','a']},t2:{id:'t2',type:'t',parent:'p',name:'2차 점검',children:['m','n']},t3:{id:'t3',type:'t',parent:'p',name:'마무리',children:['z']},
  m:{id:'m',type:'j',parent:'t2',name:'로그 수집',...tool},n:{id:'n',type:'j',parent:'t2',name:'지표 수집',...tool},z:{id:'z',type:'j',parent:'t3',name:'최종 확인',mode:'human',result_block:'human_confirm'}});
 Object.assign(run.jobs,{m:{status:'ready',can_execute:true},n:{status:'ready',can_execute:true},z:{status:'ready',can_decide:true,can_execute:true}});
 Object.assign(h.state.workflow,{published_version:1,revision:3,system_id:'EMS',published:run.definition});
 if(!started)delete h.state.run;
 h.api.setState(h.state);h.api.setSelection({stage_id:'',run_id:started?'r':''});
 h.setReply(call=>{const body=call.body || {};
  if(body.action==='start_run'){h.state.run=run;return {ok:true,run:{id:'r'}};}
  if(['human_confirm','decide'].includes(body.action))run.jobs[body.job_id]={...run.jobs[body.job_id],status:body.verdict,decisions:{job:{item_id:'job',verdict:body.verdict,actor_id:'actor',note:body.judgment_id?'\n선택한 판정: '+nodes[body.job_id].judgments.find(word=>word.id===body.judgment_id).label+' ('+body.judgment_id+')':''}}};
  if(body.action==='execute_job'){run.attempts=[...run.attempts,{id:'at-'+body.job_id,job_id:body.job_id,number:1,status:'succeeded'}];run.jobs[body.job_id]={...run.jobs[body.job_id],status:'completed',attempt_id:'at-'+body.job_id};}
  return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 const picked=()=>h.api.snapshot().selection,screen=()=>html('workRunTreeHTML(state,selection).body',{state:h.api.snapshot().state,selection:picked()});
 return {...h,nodes,run,picked,screen,stages:()=>copy(html('workRunOpenStages(state,selection)',{state:h.api.snapshot().state,selection:picked()})),jobs:()=>copy(many(picked().stage_evidence)),records:()=>copy(many(picked().stage_record)),sent:()=>h.calls.filter(call=>call.body&&call.body.action!=='save_ui').map(call=>call.body.action)};
}
// What the launcher finds on the screen as it is drawn now, read from its markup: the rows, the value fields and the
// buttons, and which of them has the focus. press() presses a button only if it is drawn and not disabled, with the
// focus on it as in the browser; a control that is no longer drawn afterwards has lost the focus.
function drawnPanel(h){
 const view=renderer(),focused=[],doc=h.context.document,attr=(text,name)=>text.match(new RegExp(' '+name+'="([^"]*)"'))?.[1];
 const draw=()=>{const {state,selection}=h.api.drawn();Object.assign(view,{state,selection});return run(view,'state&&selection.tab==="overview"&&!selection.job_id?(tree=>tree.body+tree.menu)(workRunTreeHTML(state,selection)):""');};
 const control=(key,more={})=>({key,disabled:false,dataset:{},closest:()=>null,focus(){doc.activeElement=this;focused.push(key);},scrollIntoView(){},...more});
 const buttons=(markup,action='\\w+')=>[...markup.matchAll(new RegExp('<button[^>]*data-action="('+action+')"[^>]*>','g'))].map(match=>control(match[1]+':'+(attr(match[0],'data-job-id') || attr(match[0],'data-node-id') || ''),{disabled:/ disabled/.test(match[0]),hasAttribute:name=>new RegExp(' '+name+'(?:[ =>])').test(match[0]),dataset:Object.fromEntries([...match[0].matchAll(/ data-([a-z-]+)="([^"]*)"/g)].map(item=>[item[1].replace(/-(\w)/g,(_,letter)=>letter.toUpperCase()),item[2]]))}));
 const jobs=body=>[...body.matchAll(/ data-stage-job="([^"]+)"/g)].map((match,at,all)=>({id:match[1],markup:body.slice(match.index,all[at+1]?.index).split('<div class="ew-center-task-row ew-run-stage"')[0]}));
 const jobRow=job=>({getAttribute:name=>name==='data-stage-job'?job.id:null,querySelector:query=>query==='.ew-run-job-toggle'?buttons(job.markup,'stage_job')[0] || null:query.startsWith('[data-action="stage_execute"]')?buttons(job.markup,'stage_execute').find(item=>!item.disabled||!query.endsWith(':not(:disabled)')) || null:null});
 const fields=job=>[...(job.markup.match(/data-stage-values[\s\S]*?<\/div><\/div>/)?.[0] || '').matchAll(/<input name="([^"]+)"[^>]*>/g)].map(field=>control('field:'+job.id+'/'+field[1],{name:field[1],type:attr(field[0],'type'),value:attr(field[0],'value') || '',disabled:/ disabled/.test(field[0]),dataset:{inputType:attr(field[0],'data-input-type'),valuePresent:attr(field[0],'data-value-present')},getAttribute:name=>attr(field[0],name) ?? null,closest:query=>query==='[data-stage-values]'?{dataset:{jobId:job.id}}:null}));
 const all=selector=>{
  const body=draw(),action=selector.match(/^\[data-action="(\w+)"\]$/)?.[1];
  if(selector==='[data-stage]')return [...body.matchAll(/ data-stage="([^"]+)"/g)].map(match=>({getAttribute:name=>name==='data-stage'?match[1]:null,querySelector:query=>query==='.ew-run-stage-toggle'?buttons(body,'stage_toggle').find(item=>item.dataset.nodeId===match[1]) || null:null}));
  if(selector==='[data-stage-job]')return jobs(body).map(jobRow);
  if(selector==='[data-stage-values]')return jobs(body).filter(job=>job.markup.includes('data-stage-values')).map(job=>({dataset:{jobId:job.id},closest:query=>query==='[data-stage-job]'?jobRow(job):null,querySelectorAll:query=>query==='[data-work-input]'?fields(job):[]}));
  return action?buttons(body,action):[];
 };
 const drawn=()=>{const body=draw();return [...buttons(body),...jobs(body).flatMap(fields)];};
 h.context.window.__eesSourceShellV1.hosts=()=>({panel:{isConnected:true,addEventListener(){},removeEventListener(){},querySelector:()=>null,querySelectorAll:all,contains:target=>drawn().some(item=>item.key===target?.key)}});
 const press=(action,id='')=>{
  const body=draw(),button=buttons(body,action).find(item=>item.key===action+':'+id);assert.ok(button,'not drawn: '+action+':'+id);assert.equal(button.disabled,false,'disabled: '+button.key);
  const stage=[...body.matchAll(/ data-stage="([^"]+)"[^>]*><div class="ew-run-stage-row"[^>]*>[\s\S]*?<\/div>/g)].find(match=>match[0].includes('data-action="'+action+'" data-node-id="'+id+'"'))?.[1];
  button.closest=query=>query==='[data-stage]'&&stage?{dataset:{stage}}:null;doc.activeElement=button;focused.length=0;return h.api.handleClick(button);
 };
 return {draw,focused,press,active:()=>drawn().find(item=>item.key===doc.activeElement?.key)?.key || ''};
}
// 2026-12-06 (mock 24 revision 4): the one place for a button became two, so that the same kind of thing is in the same
// place on every row whatever state the job is in: what the tool or AI does (실행, 실행 중, 다시 실행, 모두 실행) and
// what the person does (the answer, the verdict, the list to confirm, the job's own screen). A settled job keeps
// 다시 실행 on its row, quietly. Under an open row nothing runs or decides any more (revision 2 had 다시 실행 and
// 판정 바꾸기 there).
test('mock 24: every stage and job row keeps its places in order (where it stands, what the tool does, what the person does, the fold), and nothing under a row runs or decides',()=>{
 const h=treeFixture(),{run,nodes}=h;nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};nodes.p.children.push('t4');
 run.attempts=[{id:'m1',job_id:'m',number:1,status:'succeeded'},{id:'n1',job_id:'n',number:1,status:'failed'}];
 Object.assign(run.jobs,{m:{status:'completed',can_execute:true,attempt_id:'m1'},n:{status:'failed',can_execute:true,attempt_id:'n1'}});
 const rows=(body,kind)=>[...body.matchAll(new RegExp('<div class="ew-run-'+kind+'-row"[\\s\\S]*?</div>','g'))].map(match=>match[0]);
 const shape=kind=>new RegExp('^<div class="ew-run-'+kind+'-row" data-row="'+kind+'" data-(?:node|job)-id="\\w+" data-places="(?:keep|none)"><button type="button" class="ew-run-'+kind+'-toggle" data-action="stage_'+(kind==='stage'?'toggle" data-node-id':'job" data-job-id')+'="\\w+" aria-expanded="(?:true|false)"[^>]*>[\\s\\S]*?</button><span class="ew-run-state" data-'+(kind==='stage'?'stage':'decision')+'-status(?: data-quiet)?>(?:<i class="ew-vd-dot" data-verdict="\\w+"></i>|<i class="ew-run-nodot" aria-hidden="true"></i>)<span>[^<]+</span></span><span class="ew-run-act" data-slot="run">[\\s\\S]*?</span><span class="ew-run-act" data-slot="person">[\\s\\S]*?</span><img class="ew-icon ew-run-fold"[^>]*></div>$');
 const draw=(state,selection)=>html('workRunTreeHTML(state,selection).body',{state,selection}),folded={stage_open:['t','t2','t3','t4']},unfolded={...folded,stage_evidence:['h','a','m','n','z']};
 const body=draw(h.state,unfolded);
 assert.deepEqual(rows(body,'stage').map(row=>row.match(/data-node-id="(\w+)"/)[1]),['t','t2','t3','t4']);assert.deepEqual(rows(body,'job').map(row=>row.match(/data-job-id="(\w+)"/)[1]),['h','a','m','n','z']);
 for(const row of rows(body,'stage').slice(0,3))assert.match(row,shape('stage'));for(const row of rows(body,'job'))assert.match(row,shape('job'));
 // each place holds one thing at most (the usual answer with its arrow is one control), and a kind of thing has one place
 const things=place=>(place.replace(/^<span class="ew-vd-confirm">[\s\S]*<\/span>$/,'<button>').match(/<button/g) || []).length;
 assert.deepEqual(rows(body,'job').map(row=>things(runOf(row))+'|'+things(personOf(row))),['0|1','1|0','1|0','1|0','0|1']);assert.deepEqual(rows(body,'stage').map(row=>things(runOf(row))+'|'+things(personOf(row))),['0|0','0|0','0|0','0|0']);
 for(const row of [...rows(body,'job'),...rows(body,'stage')]){assert.doesNotMatch(runOf(row),/data-action="(?!stage_execute"|execute_scope")/);assert.doesNotMatch(personOf(row),/data-action="(?:stage_execute|execute_scope)"/);}
 assert.match(personOf(rowOf(body,'h')),/^<span class="ew-vd-confirm"><button[^>]*data-action="stage_decide"[^>]*>승인<\/button><button[^>]*data-action="stage_verdict"[^>]*>[\s\S]*<\/button><\/span>$/);
 assert.match(runOf(rowOf(body,'a')),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="a" aria-label="실제 도구 실행" data-mutation>[\s\S]*<span>실행<\/span><\/button>$/);
 // a run that failed is the thing to do: 다시 실행 stands out, in the place where 실행 was
 assert.match(runOf(rowOf(body,'n')),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="n" aria-label="지표 수집 다시 실행" data-mutation>[\s\S]*<span>다시 실행<\/span><\/button>$/);
 // a settled job: 다시 실행 stays in that place, quietly; its record and the way to its own screen are under it
 assert.match(rowOf(body,'m'),/data-decision-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>실행 완료<\/span><\/span><span class="ew-run-act" data-slot="run"><button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="m" aria-label="로그 수집 다시 실행" data-mutation data-quiet>[\s\S]*?<span>다시 실행<\/span><\/button><\/span><span class="ew-run-act" data-slot="person"><\/span>/);
 assert.match(jobOf(body,'m'),/<div class="ew-run-job-under" id="stage-under-m"><p data-job-record>1차 실행 · [^<]*실행 완료<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="m" aria-expanded="false" aria-label="로그 수집 기록 펼치기">기록<img[^>]*><\/button><button type="button" class="ew-text" data-action="job" data-job-id="m" aria-label="로그 수집 작업 화면 열기">작업 화면 열기<\/button><\/div>/);
 // under a row: what the job holds and the two ways on, in the same order for every job, and nothing that runs or decides
 for(const id of ['h','a','m','n','z']){const under=underOf(body,id);assert.deepEqual([...under.matchAll(/data-action="(\w+)"/g)].map(match=>match[1]),['stage_evidence','job'],id);assert.doesNotMatch(under,/class="ew-vd-(?:run|pick|confirm)/,id);}
 // a stage without jobs keeps the places but is no control: nothing to press, nothing to unfold
 assert.match(body,/data-stage="t4" data-stage-state="empty" data-open="false" data-static="true"><div class="ew-run-stage-row" data-row="stage" data-node-id="t4" data-places="none"><span class="ew-run-stage-toggle"><span class="ew-center-task-number" aria-hidden="true">4<\/span><strong>빈 단계<\/strong><\/span><span class="ew-run-state" data-stage-status><i class="ew-vd-dot" data-verdict="cond"><\/i><span>작업 없음<\/span><\/span><span class="ew-run-act" data-slot="run"><\/span><span class="ew-run-act" data-slot="person"><\/span><span><\/span><\/div><\/div>/);
 // unfolding a job changes nothing on its row
 const plain=row=>row.replace(/ aria-(?:expanded|controls)="[^"]*"/g,'');assert.deepEqual(rows(draw(h.state,folded),'job').map(plain),rows(body,'job').map(plain));
 // before a round, in a round that is closed and for someone who may only read it, no row has a button
 for(const [name,state] of [['before',{...h.state,run:null}],['closed',{...h.state,run:{...run,status:'completed'}}],['reader',{...h.state,run:{...run,can_write:false}}]]){
  const read=draw(state,unfolded);assert.equal(rows(read,'job').length,5,name);for(const row of [...rows(read,'stage'),...rows(read,'job')]){assert.equal(actOf(row),'',name+' '+row.slice(0,90));assert.match(row,/ data-places="none">/,name);}
  assert.doesNotMatch(read,/data-action="(?:stage_decide|stage_execute|stage_verdict|stage_confirm_list|execute_scope|stage_next|stage_start)"/,name);
 }
});
// 2026-12-06 (mock 24 revision 4): which button stands out. One shape for every button of the two places; the thing to
// do now is filled, what is done and can be done again is quiet (data-quiet), and a run that goes on is off in its place.
test('mock 24 revision 4: a button of a row is quiet when its job is settled or the other place holds the thing to do, and it never leaves its place',()=>{
 const h=treeFixture(),{run,nodes}=h,jobs=run.jobs,row=id=>rowOf(html('workRunTreeHTML(state,selection).body',{state:h.state,selection:{stage_open:['t','t2','t3']}}),id);
 const label=place=>place.replace(/<svg[\s\S]*?<\/svg>|<img[^>]*>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(),quiet=place=>/ data-quiet/.test(place),off=place=>/ disabled /.test(place);
 const says=id=>{const drawn=row(id),r=runOf(drawn),p=personOf(drawn);return [label(r)+(quiet(r)?'(quiet)':'')+(off(r)?'(off)':''),label(p)+(quiet(p)?'(quiet)':'')].join(' | ');};
 const answer=(verdict,word)=>({status:verdict,can_decide:true,can_execute:true,decisions:{job:{item_id:'job',verdict,actor_id:'actor',note:'\n선택한 판정: '+word}}});
 // a tool job: 실행 → 실행 중 → 다시 실행, always in the run place
 assert.equal(says('a'),'실행 | ');
 jobs.a={status:'running',can_execute:false};assert.equal(says('a'),'실행 중(off) | ');
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded'}];jobs.a={status:'completed',can_execute:true,attempt_id:'a1'};assert.equal(says('a'),'다시 실행(quiet) | ');
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'failed'}];jobs.a={status:'failed',can_execute:true,attempt_id:'a1'};assert.equal(says('a'),'다시 실행 | ');
 // a tool job whose result a person judges: once it has run the verdict is the thing to do and 다시 실행 is quiet
 nodes.a.human_confirmation=true;nodes.a.judgments=nodes.h.judgments;
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded'}];jobs.a={status:'waiting_confirmation',can_execute:true,can_decide:true,attempt_id:'a1'};assert.equal(says('a'),'다시 실행(quiet) | 판정 선택');
 // a person's job: the usual answer; after it the answer can be changed, quietly once the job is settled
 assert.equal(says('h'),' | 승인');
 jobs.h=answer('completed','승인 (yes)');assert.equal(says('h'),' | 판정 바꾸기(quiet)');
 jobs.h=answer('failed','미승인 (no)');assert.equal(says('h'),' | 판정 바꾸기');
 // what is done on the job's own screen is opened from the person place: to do while it is to do, quiet once done
 nodes.z.result_block='checklist';jobs.z={status:'ready',can_decide:false,can_execute:true};assert.equal(says('z'),' | 작업 화면 열기');
 jobs.z={status:'completed',can_decide:false,can_execute:true};assert.equal(says('z'),' | 작업 화면 열기(quiet)');
 // (found in review of the built revision 4, 2026-12-07) a request to EES never runs on its row, so there is no 실행 중
 // in the other place: the way to its screen stays while the request is on its way, as before revision 4
 nodes.z.result_block='change_request';jobs.z={status:'running',can_decide:false,can_execute:true};assert.equal(says('z'),' | 작업 화면 열기');
 // (the same review) a run that cannot be made again while the job is still to see to is off in its place, as the
 // first run is and as it was before revision 4; with the reason when the tool is not connected. A job that is
 // settled, or waits for a person's answer (which an account that may not run the job may not give), has no run
 // that is off.
 nodes.a.human_confirmation=false;delete nodes.a.judgments;
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'failed'}];jobs.a={status:'failed',can_execute:false,attempt_id:'a1'};assert.equal(says('a'),'다시 실행(off) | ');
 assert.match(runOf(row('a')),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="a" aria-label="실제 도구 다시 실행" data-mutation disabled data-own-disabled="true" data-run-blocked>/);
 jobs.a={status:'failed',can_execute:true,attempt_id:'a1'};const reference=nodes.a.tool_reference;delete nodes.a.tool_reference;
 assert.equal(says('a'),'다시 실행(off) | ');assert.match(runOf(row('a')),/ data-mutation disabled data-own-disabled="true" data-run-blocked title="도구가 연결되지 않아 실행할 수 없습니다">/);nodes.a.tool_reference=reference;
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded'}];jobs.a={status:'completed',can_execute:false,attempt_id:'a1'};assert.equal(says('a'),' | ');
 nodes.a.human_confirmation=true;nodes.a.judgments=nodes.h.judgments;jobs.a={status:'waiting_confirmation',can_execute:false,can_decide:true,attempt_id:'a1'};assert.equal(says('a'),' | ');
 // (the same review) a stage row that draws a button keeps the line of its places on a narrow list, whatever the
 // number of its tool jobs: a run of the whole procedure covers a stage with one tool job too
 const stage=state=>stageRowOf(html('workRunTreeHTML(state,selection).body',{state,selection:{stage_open:['t']}}),'t');
 assert.match(stage(h.state),/data-places="none"/);
 const covered=stage({...h.state,operations:{scope_runs:[{run_id:run.id,node_id:'p',job_ids:['a'],status:'running'}]}});assert.match(covered,/data-places="keep"/);assert.match(runOf(covered),/<span>실행 중<\/span>/);
});
test("mock 24: a stage's row says one thing, by priority: no jobs, the jobs to count, what needs seeing to, running, done, then how far",()=>{
 const h=treeFixture(),{run,nodes}=h,jobs=run.jobs;nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};nodes.p.children.push('t4');
 const says=(id='t',state=h.state)=>{const body=html('workRunTreeHTML(state,{stage_open:[]}).body',{state}),place=stageRowOf(body,id).match(/<span class="ew-run-state" data-stage-status( data-quiet)?>(?:<i class="ew-vd-dot" data-verdict="(\w+)"><\/i>|<i class="ew-run-nodot" aria-hidden="true"><\/i>)<span>([^<]+)<\/span><\/span>/);return [body.match(new RegExp('data-stage="'+id+'" data-stage-state="(\\w+)"'))[1],place[2] || '',place[3],place[1]?'quiet':''].join('|');};
 const answer=(verdict,word)=>({status:verdict,can_decide:true,can_execute:true,decisions:{job:{item_id:'job',verdict,actor_id:'actor',note:'\n선택한 판정: '+word}}});
 // no jobs: said before a round and in one
 assert.equal(says('t4',{...h.state,run:null}),'empty|cond|작업 없음|');assert.equal(says('t4'),'empty|cond|작업 없음|');
 // before a round: how many jobs
 assert.equal(says('t',{...h.state,run:null}),'idle||작업 2개|quiet');
 // in a round nobody has touched: how far, quietly; then how far
 assert.equal(says(),'todo||0 / 2 완료|quiet');
 run.attempts=[{id:'a1',job_id:'a',number:1,status:'succeeded'}];assert.equal(says(),'doing||0 / 2 완료|','a job that ran is a stage that was touched');run.attempts=[];
 jobs.h=answer('completed','승인 (yes)');assert.equal(says(),'doing||1 / 2 완료|');
 // done: every job settled (finished, left out, or a part of a result that was accepted)
 for(const settled of [{status:'completed'},{status:'excluded'},{status:'partial',partial_confirmed:true}]){jobs.a=settled;assert.equal(says(),settled.status==='completed'?'done|ok|완료|':'done|cond|처리됨|',settled.status);}
 jobs.a={status:'completed'};jobs.h=answer('completed','조건부 승인 (conditional)');assert.equal(says(),'done|ok|완료|');
 // running comes before how far
 jobs.h={status:'ready',can_decide:true,can_execute:true};jobs.a={status:'running'};assert.equal(says(),'doing||실행 중|');
 jobs.a={status:'ready',can_execute:true};h.state.operations.scope_runs=[{id:'s',run_id:'r',node_id:'t',status:'queued'}];assert.equal(says(),'doing||실행 대기|');
 h.state.operations.scope_runs=[{id:'s',run_id:'r',job_ids:['a'],status:'running'}];assert.equal(says(),'doing||실행 중|');assert.equal(says('t2'),'todo||0 / 2 완료|quiet','the run of one stage is not said on another');
 // what needs seeing to comes before running: a failed run, a poor answer by its own word, both as a number of jobs
 jobs.a={status:'failed'};assert.equal(says(),'attention|bad|실행 실패 1|');
 h.state.operations.scope_runs=[];jobs.h=answer('failed','미승인 (no)');assert.equal(says(),'attention|bad|손볼 작업 2개|');
 jobs.a={status:'completed'};assert.equal(says(),'attention|bad|미승인 1|');
 nodes.h2={...nodes.h,id:'h2',name:'직접 확인 둘째'};nodes.t.children.push('h2');jobs.h2=answer('failed','미승인 (no)');assert.equal(says(),'attention|bad|미승인 2|');
 nodes.h2.judgments=[{id:'poor',label:'미흡',status:'failed'}];jobs.h2=answer('failed','미흡 (poor)');assert.equal(says(),'attention|bad|손볼 작업 2개|','two different words are said as a number of jobs');
 // a run that failed and was then answered 승인 is no failure any more
 jobs.h=answer('completed','승인 (yes)');jobs.h2=answer('completed','미흡 (poor)');assert.equal(says(),'done|ok|완료|');
});
test('mock 24: a press on a stage row folds or unfolds that stage alone; folds of stages and jobs are kept one by one, and a stage without jobs does not unfold',async()=>{
 const h=treeFixture(),{nodes}=h;nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};nodes.p.children.push('t4');
 const toggle=nodeId=>h.api.handleClick({dataset:{action:'stage_toggle',nodeId}}),job=jobId=>h.api.handleClick({dataset:{action:'stage_job',jobId}});
 // shown for the first time, the stage to go on with is the one that shows its jobs; from then on only presses fold
 assert.deepEqual(h.stages(),['t']);await h.api.refresh();assert.deepEqual(copy(h.picked().stage_open),['t']);
 await toggle('t2');assert.deepEqual(h.stages(),['t','t2']);await toggle('t3');assert.deepEqual(h.stages(),['t','t2','t3']);
 assert.deepEqual([...h.screen().matchAll(/data-stage="(\w+)" data-stage-state="\w+" data-open="(\w+)"/g)].map(match=>match[1]+':'+match[2]),['t:true','t2:true','t3:true','t4:false']);
 await toggle('t');assert.deepEqual(h.stages(),['t2','t3']);assert.doesNotMatch(h.screen(),/data-stage-job="(?:h|a)"/);
 // what is not a stage with jobs does not toggle: the stage without jobs, a job's id, an id of nothing
 for(const id of ['t4','h','nothing',''])await toggle(id);assert.deepEqual(h.stages(),['t2','t3']);assert.match(h.screen(),/data-stage="t4" data-stage-state="empty" data-open="false"/);
 // jobs unfold one by one, also in different stages, and a stage folded and unfolded again shows them as they were
 await job('m');await job('z');assert.deepEqual(h.jobs(),['m','z']);await job('n');await job('m');assert.deepEqual(h.jobs(),['z','n']);
 await toggle('t2');assert.deepEqual(h.stages(),['t3']);assert.deepEqual(h.jobs(),['z','n']);assert.doesNotMatch(h.screen(),/stage-under-n/);
 await toggle('t2');assert.deepEqual(h.stages(),['t3','t2']);assert.match(h.screen(),/id="stage-under-n"/);assert.match(h.screen(),/id="stage-under-z"/);assert.doesNotMatch(h.screen(),/id="stage-under-m"/);
 // unfolding a job in a folded stage (a press that names it from elsewhere) unfolds its stage with it
 await job('h');assert.deepEqual(h.stages(),['t3','t2','t']);assert.deepEqual(h.jobs(),['z','n','h']);
 // a press on a row outside its buttons does what a press on its name does; the place of the button does nothing
 const press=(row,ids,act=false)=>{h.api.handleEvent({type:'click',preventDefault(){},target:{closest:selector=>selector==='[data-ees-work]'?{}:selector==='#ees-run-tree [data-row]'?{dataset:{row,...ids}}:selector==='.ew-run-act,button,a,input,select,textarea,label'&&act?{}:null}});return settle();};
 await press('stage',{nodeId:'t3'});assert.deepEqual(h.stages(),['t2','t']);await press('job',{jobId:'n'});assert.deepEqual(h.jobs(),['z','h']);
 await press('stage',{nodeId:'t3'},true);await press('job',{jobId:'h'},true);assert.deepEqual(h.stages(),['t2','t']);assert.deepEqual(h.jobs(),['z','h']);
 // a selection an earlier program kept (one id, not a list) is read as a list of one and goes on as a list
 h.api.setSelection({stage_evidence:'h',stage_record:'h'});assert.match(h.screen(),/id="stage-under-h"[\s\S]*id="stage-evidence-h"/);await job('a');assert.deepEqual(h.jobs(),['h','a']);assert.deepEqual(h.records(),['h']);
 await job('h');assert.deepEqual(h.jobs(),['a']);assert.deepEqual(h.records(),[],'a folded job takes its record with it');
 assert.deepEqual(h.sent(),[],'folding asks the server nothing');
 // a value typed under a job is kept while its stage is folded
 const typed=askFixture();typed.api.setSelection({stage_open:['t'],stage_evidence:['a']});typed.type('a','page-id','222');
 await typed.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.deepEqual(copy(typed.api.snapshot().selection.stage_open),[]);
 await typed.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.match(typed.row('a'),/id="ew-stage-a-page-id"[^>]* type="text" value="222">/);assert.deepEqual(typed.sent('save_inputs'),[]);
});
// The progress control always finds the unfinished stage, including from another open stage.
test('mock 40: 진행 위치로 finds the stage to continue and a second press cannot fold it',async()=>{
 const h=treeFixture(),round=h.run,panel=drawnPanel(h),toggle=nodeId=>h.api.handleClick({dataset:{action:'stage_toggle',nodeId}});
 const go=()=>h.screen().match(/<button [^>]*data-action="(?:stage_next|finish_run)"[^>]*>[\s\S]*?<\/button>/)?.[0] || '';
 await h.api.refresh();assert.match(go(),/data-action="stage_next" data-node-id="t".*진행 위치로/);
 // the last job of the stage is done: the stage stays as it is, and the way on is above the list
 await panel.press('stage_decide','h');assert.match(go(),/data-node-id="t"/);await panel.press('stage_execute','a');
 assert.deepEqual(h.stages(),['t'],'nothing moves on by itself');assert.match(stageRowOf(h.screen(),'t'),/data-stage-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>완료<\/span>/);
 assert.match(go(),/data-action="stage_next" data-node-id="t2".*이어서 하기/);
 for(const id of ['t','t2','t3'])assert.equal(actOf(stageRowOf(h.screen(),id)),'',id);assert.doesNotMatch(h.screen(),/다음 단계/);
 assert.equal([...h.screen().matchAll(/ew-stage-run-button/g)].length,1,'one dark button on the page');
 await toggle('t3');assert.deepEqual(h.stages(),['t','t3']);
 // the launcher's clock, held still so that "right after" does not depend on how fast this test runs
 const clock=run(h.context,'Date');let time=clock.now();clock.now=()=>time;
 await panel.press('stage_next','t2');
 assert.deepEqual(h.stages(),['t3','t2'],'the stage that is done folds, the one to go on with unfolds, an open stage with work left stays');assert.deepEqual(h.jobs(),[]);assert.deepEqual(panel.focused,['stage_job:m']);assert.equal(panel.active(),'stage_job:m','the focus is on the first unsettled job name');
 assert.match(go(),/data-node-id="t2"/);assert.match(runOf(stageRowOf(h.screen(),'t2')),/data-action="execute_scope" data-node-id="t2"/);assert.deepEqual(h.sent(),['human_confirm','execute_job']);
 // what lies under the pointer has changed: a second press right after it folds and unfolds nothing
 await toggle('t2');await h.api.handleClick({dataset:{action:'stage_job',jobId:'m'}});assert.deepEqual(h.stages(),['t3','t2']);assert.deepEqual(h.jobs(),[]);
 time+=499;await h.api.handleClick({dataset:{action:'stage_job',jobId:'m'}});assert.deepEqual(h.jobs(),[]);
 time+=2;await h.api.handleClick({dataset:{action:'stage_job',jobId:'m'}});assert.deepEqual(h.jobs(),['m']);
 // folded again, the stage to go on with is offered again; every open stage that is done folds with the press
 await toggle('t');await toggle('t2');assert.deepEqual(h.stages(),['t3','t']);assert.match(go(),/data-action="stage_next" data-node-id="t2"/);
 await panel.press('stage_next','t2');assert.deepEqual(h.stages(),['t3','t2']);time+=501;
 // a later stage that is finished is passed over; with every job settled the dark button is 끝내기
 round.attempts=[...round.attempts,...['m','n'].map(id=>({id:'at-'+id,job_id:id,number:1,status:'succeeded'}))];Object.assign(round.jobs,{m:{status:'completed',attempt_id:'at-m'},n:{status:'completed',attempt_id:'at-n'}});h.api.setState(h.state);
 assert.match(go(),/data-node-id="t3"/);await toggle('t3');
 assert.match(go(),/data-action="stage_next" data-node-id="t3".*이어서 하기/);
 round.jobs.z={status:'completed'};h.api.setState(h.state);assert.match(h.screen(),/<span class="ew-stage-completed">작업 5 \/ 5 완료<\/span>.*<button type="button" class="ew-secondary ew-stage-run-button" data-action="finish_run" data-mutation>/);assert.doesNotMatch(h.screen(),/data-action="stage_next"/);
 // only for someone who can go on with the round: not for a reader, and before a round the dark button is 시작
 const reader=treeFixture();reader.api.setSelection({stage_open:[]});assert.match(reader.screen(),/data-action="stage_next" data-node-id="t" /);
 reader.run.can_write=false;reader.api.setState(reader.state);assert.doesNotMatch(reader.screen(),/data-action="stage_next"|ew-stage-run-button/);
 const before=treeFixture({started:false});before.api.setSelection({stage_open:[]});assert.doesNotMatch(before.screen(),/data-action="stage_next"/);assert.match(before.screen(),/data-action="overview_start"/);
 // the stage to go on with has a job that asks for a value: it unfolds with that job open and the focus in its field
 const asks=treeFixture(),value=drawnPanel(asks);delete asks.nodes.m.tool_reference;Object.assign(asks.nodes.m,{api_binding:{operation_id:'page',version:1,inputs:{id:{input:'page-id'}},outputs:['title']},inputs:[{id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true}]});
 Object.assign(asks.run.jobs,{h:{status:'completed'},a:{status:'completed'}});asks.api.setState(asks.state);await asks.api.refresh();assert.deepEqual(asks.stages(),['t2'],'opened anew, the stage to go on with is the one unfolded');
 await asks.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});await asks.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t2'}});assert.deepEqual(asks.stages(),['t']);
 await value.press('stage_next','t2');assert.deepEqual(asks.stages(),['t2']);assert.deepEqual(asks.jobs(),['m']);assert.equal(value.active(),'field:m/page-id');
});
test("mock 24: 시작 starts the round, unfolds the first stage with work and puts the focus on the first job's name, or in the first value to type",async()=>{
 const h=treeFixture({started:false}),panel=drawnPanel(h);
 assert.deepEqual(h.stages(),['t']);assert.match(h.screen(),/data-stage-job="h"/);
 await panel.press('overview_start');
 assert.deepEqual(h.sent(),['start_run']);assert.equal(h.picked().run_id,'r');assert.equal(h.picked().tab,'overview');assert.deepEqual(copy(h.picked().stage_open),['t']);assert.deepEqual(h.jobs(),[]);
 assert.deepEqual([...h.screen().matchAll(/data-stage="(\w+)" data-stage-state="\w+" data-open="(\w+)"/g)].map(match=>match[1]+':'+match[2]),['t:true','t2:false','t3:false']);
 assert.deepEqual(panel.focused,['stage_job:h']);assert.equal(panel.active(),'stage_job:h','the name of the first job, not its 승인');
 assert.match(actOf(rowOf(h.screen(),'h')),/data-action="stage_decide"/);assert.doesNotMatch(h.screen(),/data-action="overview_start"|data-action="finish_run"/);
 // the first stage with work is the first one in order that is not finished: stages without jobs and finished stages
 // are passed over (a round of an earlier version can have a stage without jobs)
 const later=treeFixture();later.nodes.t0={id:'t0',type:'t',parent:'p',name:'준비',children:[]};later.nodes.p.children.unshift('t0');assert.deepEqual(later.stages(),['t']);
 Object.assign(later.run.jobs,{h:{status:'completed'},a:{status:'excluded'}});assert.deepEqual(later.stages(),['t2']);await later.api.refresh();assert.deepEqual(copy(later.picked().stage_open),['t2']);
 // a job of that stage asks for a value: it opens and the focus is in its field, though it is not the first job
 const asks=treeFixture({started:false}),value=drawnPanel(asks);delete asks.nodes.a.tool_reference;Object.assign(asks.nodes.a,{api_binding:{operation_id:'page',version:1,inputs:{id:{input:'page-id'}},outputs:['title']},inputs:[{id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true}]});
 assert.match(jobOf(tree(asks.state,{stage_evidence:['a']}),'a'),/<input name="page-id"[^>]* required disabled /,'before the round the field waits');
 await value.press('overview_start');
 assert.deepEqual(copy(asks.picked().stage_open),['t']);assert.deepEqual(asks.jobs(),['a']);assert.equal(value.active(),'field:a/page-id');assert.doesNotMatch(jobOf(asks.screen(),'a'),/<input name="page-id"[^>]* disabled/);
 assert.deepEqual(asks.sent(),['start_run'],'nothing is run or answered by starting');
});
test('mock 24: a stage without jobs turns 시작 off and says why; the way to the workspace is only for an account that may edit the procedure',async()=>{
 const h=treeFixture({started:false}),{nodes}=h,panel=drawnPanel(h);nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};nodes.t5={id:'t5',type:'t',parent:'p',name:'빈 단계 둘째',children:[]};nodes.p.children.push('t4','t5');
 const line=()=>h.screen().match(/<p class="ew-warning ew-run-blocked"[\s\S]*?<\/p>/)?.[0],start=()=>h.screen().match(/<button type="button" class="ew-secondary ew-stage-run-button"[^>]*>/)[0];
 assert.equal(line(),'<p class="ew-warning ew-run-blocked" id="ees-stage-jobs-required" data-stage-jobs-required><span>작업 없는 단계 2개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다</span></p>');
 assert.equal(start(),'<button type="button" class="ew-secondary ew-stage-run-button" data-action="overview_start" aria-label="배포 산출물 점검 시작" disabled data-own-disabled="true" title="작업이 없는 단계가 있어 시작할 수 없습니다" aria-describedby="ees-stage-jobs-required">');
 assert.ok(h.screen().indexOf('id="ees-stage-jobs-required"')<h.screen().indexOf('ew-stage-summary'),'the line is above the heading row');
 assert.throws(()=>panel.press('overview_start'),/disabled: overview_start:/);assert.throws(()=>panel.press('workspace_open'),/not drawn/);
 // someone who may not edit has no way there, also when the press is made up
 await h.api.handleClick({dataset:{action:'workspace_open'}});assert.equal(h.picked().mode,'work');assert.deepEqual(h.sent(),[]);
 // the stages with jobs unfold and read as on any procedure
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.doesNotMatch(h.screen(),/data-stage-job=/);
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.match(h.screen(),/data-stage-job="h"/);
 // an account that may author: the way is at the end of the line, unless this procedure is not its to manage
 h.state.capabilities.can_author=true;h.state.workflow.can_manage=false;h.api.setState(h.state);assert.doesNotMatch(line(),/workspace_open/);await h.api.handleClick({dataset:{action:'workspace_open'}});assert.equal(h.picked().mode,'work');
 delete h.state.workflow.can_manage;h.api.setState(h.state);
 assert.equal(line(),'<p class="ew-warning ew-run-blocked" id="ees-stage-jobs-required" data-stage-jobs-required><span>작업 없는 단계 2개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다</span><button type="button" class="ew-text" data-action="workspace_open">워크스페이스에서 열기</button></p>');
 assert.match(start(),/ disabled /,'being able to mend it does not start it');
 await panel.press('workspace_open');assert.equal(h.picked().mode,'author');assert.equal(h.picked().workflow_id,'w');assert.equal(h.picked().run_id,'');assert.equal(h.picked().panel_open,true);
 assert.deepEqual(h.sent(),[],'nothing was started or saved on the way');
 // with every stage holding a job there is no line and 시작 is on
 const whole=treeFixture({started:false});assert.doesNotMatch(whole.screen(),/ees-stage-jobs-required|ew-run-blocked/);assert.doesNotMatch(whole.screen().match(/<button type="button" class="ew-secondary ew-stage-run-button"[^>]*>/)[0],/disabled|aria-describedby/);
});
// 2026-12-06 (mock 24 revision 4): what can be done again stays on the row (판정 바꾸기, 다시 실행), quietly, in the place
// where the answer or the run was; under the row there is only the record and the ways on.
test('mock 24: after an answer or a run of a job without values nothing folds or unfolds, and the focus stays on that job',async()=>{
 const h=treeFixture(),panel=drawnPanel(h),shape=()=>[h.stages(),h.jobs(),h.records()];
 await h.api.refresh();await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t2'}});
 // folded jobs: an answer and a run change their rows only
 let before=shape();assert.deepEqual(before,[['t','t2'],[],[]]);
 await panel.press('stage_decide','h');assert.deepEqual(shape(),before);assert.equal(panel.active(),'stage_job:h','the name of the job, not the 판정 바꾸기 that took the place of 승인');assert.equal(runOf(rowOf(h.screen(),'h')),'');assert.match(personOf(rowOf(h.screen(),'h')),/^<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="h"[^>]*aria-label="직접 확인 판정 바꾸기" data-quiet><span>판정 바꾸기<\/span>/);
 await panel.press('stage_execute','m');assert.deepEqual(shape(),before);assert.equal(panel.active(),'stage_execute:m','the button did not leave its place, so the focus is still on it (it waits before it runs again)');assert.match(rowOf(h.screen(),'m'),/<span>실행 완료<\/span>/);
 // the stage that is now done does not fold and the next does not unfold (t3 was never unfolded)
 await panel.press('stage_execute','a');assert.deepEqual(shape(),before);assert.equal(panel.active(),'stage_execute:a');assert.match(stageRowOf(h.screen(),'t'),/<span>완료<\/span>/);
 assert.doesNotMatch(h.screen(),/data-stage-job="z"/);
 // an unfolded job with its record shown stays unfolded with its record, and so does the job beside it
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t3'}});await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'z'}});await h.api.handleClick({dataset:{action:'stage_job',jobId:'n'}});
 before=shape();assert.deepEqual(before,[['t','t2','t3'],['z','n'],['z']]);
 await panel.press('stage_execute','n');assert.deepEqual(shape(),before);assert.match(panel.active(),/^stage_(?:job|execute):n$/,'on the job that ran: its name, or its own 다시 실행');
 await panel.press('stage_decide','z');assert.deepEqual(shape(),before);assert.match(panel.active(),/^stage_(?:job|verdict):z$/,'on the job that was answered: its name, or its own 판정 바꾸기');
 assert.match(underOf(h.screen(),'z'),/<p data-job-record>적합 · actor[^<]*<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="z" aria-expanded="true" aria-controls="stage-evidence-z" aria-label="최종 확인 기록 접기">기록<img[^>]*><\/button><button type="button" class="ew-text" data-action="job" data-job-id="z" aria-label="최종 확인 작업 화면 열기">작업 화면 열기<\/button><div[^>]*id="stage-evidence-z"/);
 assert.match(personOf(rowOf(h.screen(),'z')),/aria-label="최종 확인 판정 바꾸기" data-quiet>/);assert.match(runOf(rowOf(h.screen(),'n')),/aria-label="지표 수집 다시 실행" data-mutation data-quiet>/);
 assert.deepEqual(h.sent(),['human_confirm','execute_job','execute_job','execute_job','human_confirm']);
 // an answer that leaves the job to see to (미승인) changes its row and the stage's, and folds nothing either
 const poor=treeFixture(),poorPanel=drawnPanel(poor);await poor.api.refresh();
 await poor.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'no',verdict:'failed'}});
 assert.deepEqual([poor.stages(),poor.jobs()],[['t'],[]]);assert.match(rowOf(poor.screen(),'h'),/data-decision-status><i class="ew-vd-dot" data-verdict="bad"><\/i><span>미승인<\/span><\/span><span class="ew-run-act" data-slot="run"><\/span><span class="ew-run-act" data-slot="person"><button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="h"[^>]*aria-label="직접 확인 판정 바꾸기"><span>판정 바꾸기<\/span>/,'an answer that leaves the job to see to: changing it is the thing to do, so it is not quiet');assert.match(stageRowOf(poor.screen(),'t'),/<span>미승인 1<\/span>/);
 assert.equal(poorPanel.active(),'stage_job:h');
});
// 2026-12-06 (mock 24 revision 4): a button gives way to another in its own place (실행 → 다시 실행, 승인 → 판정 바꾸기,
// 끝내기 → 시작). A second press that comes right after the first must not do what the new button does.
test('mock 24 revision 4: for half a second after a run, the usual answer or 끝내기, the button that took its place does nothing',async()=>{
 const h=treeFixture(),panel=drawnPanel(h),clock=run(h.context,'Date');let time=clock.now();clock.now=()=>time;
 await h.api.refresh();await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t2'}});
 // 실행 → 다시 실행
 await panel.press('stage_execute','a');assert.deepEqual(h.sent(),['execute_job']);assert.match(runOf(rowOf(h.screen(),'a')),/<span>다시 실행<\/span>/);
 await panel.press('stage_execute','a');time+=499;await panel.press('stage_execute','a');assert.deepEqual(h.sent(),['execute_job'],'pressed again at once, it does not run again');
 await panel.press('stage_execute','m');assert.deepEqual(h.sent(),['execute_job','execute_job'],'the wait is of that job only');
 time+=2;await panel.press('stage_execute','a');assert.deepEqual(h.sent(),['execute_job','execute_job','execute_job']);
 // 승인 → 판정 바꾸기
 await panel.press('stage_decide','h');assert.match(personOf(rowOf(h.screen(),'h')),/<span>판정 바꾸기<\/span>/);
 await panel.press('stage_verdict','h');time+=499;await panel.press('stage_verdict','h');assert.ok(!h.picked().stage_verdict_job,'pressed again at once, it opens no menu');
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t3'}});await panel.press('stage_verdict','z');assert.equal(h.picked().stage_verdict_job,'z','the wait is of that job only');await panel.press('stage_verdict','z');
 time+=2;await panel.press('stage_verdict','h');assert.equal(h.picked().stage_verdict_job,'h');
 // an answer picked in the menu gives the focus back to the button that opened it, and nothing waits
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'conditional',verdict:'completed'}});assert.ok(!h.picked().stage_verdict_job);assert.equal(panel.active(),'stage_verdict:h');
 await panel.press('stage_verdict','h');assert.equal(h.picked().stage_verdict_job,'h');await panel.press('stage_verdict','h');
 assert.deepEqual(h.sent().filter(action=>action==='human_confirm').length,2);
 // 끝내기 → 시작
 const done=treeFixture(),end=drawnPanel(done),doneClock=run(done.context,'Date');let at=doneClock.now();doneClock.now=()=>at;
 for(const id of ['h','a','m','n','z'])done.run.jobs[id]={status:'completed'};done.api.setState(done.state);
 done.setReply(call=>{const action=call.body?.action;if(action==='close_run')delete done.state.run;if(action==='start_run'){done.state.run=done.run;return {ok:true,run:{id:'r'}};}return call.url.startsWith('/api/ees-work/workspace?')?done.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 await end.press('finish_run');assert.deepEqual(done.sent(),['close_run']);assert.match(done.screen(),/data-action="overview_start"/);
 await end.press('overview_start');at+=499;await end.press('overview_start');assert.deepEqual(done.sent(),['close_run'],'시작 stands where 끝내기 was: pressed again at once, it starts nothing');
 at+=2;await end.press('overview_start');assert.deepEqual(done.sent(),['close_run','start_run']);
});
// 2026-12-07 (review of the built revision 4): two presses the launcher had left as they were. A list a person makes
// is done on the job's own screen, so 작업 화면 열기 takes the place of 목록 확정 when it is confirmed from the row (the
// mock's list is a tool's and leaves the place empty). And 모두 실행 is gone once pressed (실행 중 stands there, off).
test('mock 24 revision 4 (after review): 작업 화면 열기 that takes the place of 목록 확정 waits half a second, and after 모두 실행 the focus stays with the stage',async()=>{
 const listed=async()=>{
 const h=treeFixture(),{nodes}=h,round=h.run,clock=run(h.context,'Date');let time=clock.now();clock.now=()=>time;
 nodes.z.result_block='list_confirm';round.attempts=[{id:'z1',job_id:'z',number:1,status:'succeeded'}];
 round.jobs.z={status:'waiting_confirmation',can_decide:true,can_execute:true,attempt_id:'z1',current_attempt:'z1',result_revision:1,result:{items:[{id:'r1',title:'하나',row:{title:'하나',id:'1'},required:false}]}};
 h.api.setState(h.state);h.api.setSelection({...h.api.snapshot().selection,stage_open:['t3']});
 const place=()=>personOf(rowOf(html('workRunTreeHTML(state,selection).body',{state:h.state,selection:{stage_open:['t3']}}),'z'));
 assert.match(place(),/data-action="stage_confirm_list" data-job-id="z"/);
 h.context.document.querySelector=selector=>selector==='#ees-list-confirm-reason'?{addEventListener:(kind,fn)=>fn({target:{value:'확인'}})}:{};h.setDialog(()=>Promise.resolve(true));
 h.setReply(call=>{if(call.body?.action==='confirm_list')Object.assign(round.jobs.z,{status:'completed'});return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 await h.api.handleClick({dataset:{action:'stage_confirm_list',jobId:'z'}});assert.equal(h.sent('confirm_list').length,1);
 assert.match(place(),/^<button type="button" class="ew-vd-run" data-action="job" data-job-id="z" aria-label="최종 확인 작업 화면 열기" data-quiet>/);
 return {h,later:ms=>{time+=ms;}};};
 // the button of the row's place waits; the way under the row is another place and opens at once (the first form of
 // this wait held every way to the job's screen, and the browser test of the Confluence guide, which unfolds the row
 // and takes the way under it right after 목록 확정, failed on it)
 const inPlace={dataset:{action:'job',jobId:'z'},closest:query=>query==='.ew-run-act'?{}:null},under={dataset:{action:'job',jobId:'z'},closest:()=>null};
 const {h,later}=await listed();
 await h.api.handleClick(inPlace);later(499);await h.api.handleClick(inPlace);assert.equal(h.api.snapshot().selection.job_id,'','pressed again at once, it opens nothing');
 later(2);await h.api.handleClick(inPlace);assert.equal(h.api.snapshot().selection.job_id,'z');
 const other=await listed();await other.h.api.handleClick(under);assert.equal(other.h.api.snapshot().selection.job_id,'z','the way under the row does not wait');
 // 모두 실행: the button gives way to 실행 중 (off), and the focus is on the name of that stage, not on the page
 const g=treeFixture(),panel=drawnPanel(g);await g.api.refresh();await g.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t2'}});
 let scopes=[];g.setReply(call=>{if(call.body?.action==='execute_scope')scopes=[{id:'scope1',run_id:g.run.id,node_id:'t2',status:'running'}];return call.url.startsWith('/api/ees-work/workspace?')?g.state:call.url.startsWith('/api/ees-work/operations?')?{scope_runs:scopes}:{ok:true,revision:9};});
 await panel.press('execute_scope','t2');assert.deepEqual(g.sent(),['execute_scope']);
 assert.match(runOf(stageRowOf(g.screen(),'t2')),/disabled data-own-disabled="true" aria-label="2차 점검 단계 실행 중"/);assert.equal(panel.active(),'stage_toggle:t2');
});
test('mock 24: 실행 내역 보기 on the log tab opens the stage, the job and its record at that run, and leaves the other folds as they were',async()=>{
 const h=treeFixture(),{run}=h,panel=drawnPanel(h);
 run.attempts=[{id:'m1',job_id:'m',number:1,status:'failed',created_at:'2026-12-01T01:00:00Z'},{id:'m2',job_id:'m',number:2,status:'succeeded',created_at:'2026-12-01T02:00:00Z'},{id:'a1',job_id:'a',number:1,status:'succeeded',created_at:'2026-12-01T00:30:00Z'}];
 Object.assign(run.jobs,{m:{status:'completed',can_execute:true,attempt_id:'m2'},a:{status:'completed',can_execute:true,attempt_id:'a1'}});h.api.setState(h.state);
 await h.api.refresh();await h.api.handleClick({dataset:{action:'stage_job',jobId:'h'}});assert.deepEqual([h.stages(),h.jobs(),h.records()],[['t'],['h'],[]]);
 await h.api.handleClick({dataset:{action:'stage_tab',tab:'log'}});
 // the log is the procedure's: every stage's runs, newest first, each with the way to its record
 assert.deepEqual([...h.screen().matchAll(/data-action="stage_evidence" data-job-id="(\w+)" data-attempt-id="(\w+)">실행 내역 보기</g)].map(match=>match[1]+'/'+match[2]),['m/m2','m/m1','a/a1']);assert.doesNotMatch(h.screen(),/ees-run-tree/);
 // an attempt of another job, or of none, is no way anywhere
 for(const attemptId of ['a1','nothing'])await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'m',attemptId}});
 assert.equal(h.picked().stage_tab,'log');assert.deepEqual([h.stages(),h.jobs(),h.records()],[['t'],['h'],[]]);
 await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'m',attemptId:'m1'}});
 assert.equal(h.picked().stage_tab,'work');assert.deepEqual([h.stages(),h.jobs(),h.records()],[['t','t2'],['h','m'],['m']]);assert.equal(h.picked().stage_attempts.m,'m1');
 assert.deepEqual(panel.focused,['stage_job:m']);
 const job=jobOf(h.screen(),'m');assert.match(job,/id="stage-evidence-m">[\s\S]*<option value="m1" selected>1차 · [\s\S]*이전 실행 결과 · 1차/);assert.match(job,/data-action="stage_evidence" data-job-id="m" aria-expanded="true" aria-controls="stage-evidence-m"/);
 assert.match(jobOf(h.screen(),'h'),/id="stage-under-h"/);assert.doesNotMatch(jobOf(h.screen(),'h'),/id="stage-evidence-h"/);
 // the same way again, from a folded stage: it comes back open at the run that was asked for
 await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t2'}});await h.api.handleClick({dataset:{action:'stage_tab',tab:'log'}});await h.api.handleClick({dataset:{action:'stage_evidence',jobId:'m',attemptId:'m2'}});
 assert.deepEqual([h.stages(),h.jobs(),h.records()],[['t','t2'],['h','m'],['m']]);assert.equal(h.picked().stage_attempts.m,'m2');assert.match(jobOf(h.screen(),'m'),/현재 실행 결과 · 2차/);
 assert.deepEqual(h.sent(),[]);
});
// ---- Left failing on purpose (2026-12-01): each shows a product behaviour that contradicts the rules of the screen. ----
// The launcher says of a job that was acted on that "the focus must not land on a button that decides or runs
// something else". After an answer to a job with values the next job that is given a value opens, and with nothing to
// type there the focus is put on that next job's 실행 (focusStageValue); settleRunFocus then leaves it there because it
// is inside the panel. The same key pressed again runs the next job.
// 2026-12-01: three things found when the built screen was read again (the report of the test migration).
// 2026-12-06 (mock 24 revision 4): 열기 is called 작업 화면 열기 (the same words as the way under a row) and is in the
// place of what a person does; 지금 실행 is 모두 실행 in the place of what the tool does.
test('mock 24 (after review): the line about empty stages is said only before a round; a check list done on its own screen has 작업 화면 열기; a stage of written-tool cards has no stage run',()=>{
 const h=treeFixture(),{nodes}=h,draw=(state=h.state)=>html('workRunTreeHTML(state,selection).body',{state,selection:{stage_open:['t','t2','t3']}});
 // a round is under way: nothing is said about starting, and the stage without jobs still says what it lacks
 nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};nodes.p.children.push('t4');
 assert.doesNotMatch(draw(),/ees-stage-jobs-required|ew-run-blocked/);assert.match(draw(),/data-stage="t4" data-stage-state="empty"/);assert.match(stageRowOf(draw(),'t4'),/<span>작업 없음<\/span>/);
 assert.match(draw({...h.state,run:null}),/id="ees-stage-jobs-required"/,'before a round the line is there');
 // a person's check list without items is done on the job's own screen: 작업 화면 열기 on the row (and then not again
 // under it); with items it is ticked under the row
 Object.assign(nodes.z,{result_block:'checklist'});
 assert.equal(runOf(rowOf(draw(),'z')),'');assert.equal(personOf(rowOf(draw(),'z')),'<button type="button" class="ew-vd-run" data-action="job" data-job-id="z" aria-label="최종 확인 작업 화면 열기"><span>작업 화면 열기</span></button>');
 const opened=html('workRunTreeHTML(state,selection).body',{state:h.state,selection:{stage_open:['t3'],stage_evidence:['z']}});assert.equal([...jobOf(opened,'z').matchAll(/data-action="job"/g)].length,1,'the way to the job screen is in one place');assert.doesNotMatch(underOf(opened,'z'),/data-action="job"/);
 nodes.z.confirmation_items=[{id:'one',name:'하나'}];
 assert.equal(actOf(rowOf(draw(),'z')),'');assert.match(jobOf(draw(),'z'),/data-stage-check data-job-id="z" data-item-id="one"/);assert.match(rowOf(draw(),'z'),/<span>0 \/ 1<\/span>/);
 // two tool jobs that have not run: 모두 실행 on the open stage. The same two as cards of a written tool: each card has
 // its own button and the stage has none, as before this screen.
 assert.match(runOf(stageRowOf(draw(),'t2')),/data-action="execute_scope" data-node-id="t2"/);
 for(const id of ['m','n'])nodes[id].shared_tool_id='written';
 h.state.operations={shared_tools:[{id:'written',source:'authored',name:'문서 조회',version:1,state:'available',can_use:true}]};
 assert.equal(actOf(stageRowOf(draw(),'t2')),'');assert.equal([...draw().matchAll(/data-authored-stage/g)].length,2);
});
// Jobs with values keep the flow the product had before this screen (design mock 19 revision 3 and mock 20): the
// answered job closes, the next job that is given the value opens, and with nothing to type there its 실행 has the
// focus. Mock 24 did not draw jobs with values; its rule (the focus never lands on a button that runs or decides) is
// kept for jobs without values, which the tests above check.
test('mock 24: after an answer on a job with values the earlier flow stands: the next job opens and, with nothing to type, its 실행 has the focus',async()=>{
 const h=askFixture(),panel=drawnPanel(h);h.state.run.inputs={'page-id':'27182'};h.state.run.attempts=[{id:'at',job_id:'a',number:1,status:'succeeded'}];
 Object.assign(h.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',current_attempt:'at',result_revision:1,result:{items:[{id:'r',row:{title:'점검 기준서',id:'27182'}}],field_labels:{id:'페이지 ID'}}});
 h.setReply(call=>{if(call.body?.action==='decide')Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed',attempt_id:'at'}}});return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 h.api.setState(h.state);h.api.setSelection({stage_open:['t'],stage_evidence:['a']});
 await panel.press('stage_verdict','a');assert.equal(h.api.snapshot().selection.stage_verdict_job,'a');
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'a',verdict:'completed'}});
 assert.deepEqual(h.sent('decide').length,1);assert.deepEqual(h.open(),['b'],'the answered job closes and the job that is given its value opens');
 assert.match(actOf(rowOf(h.row('b'),'b')),/data-action="stage_execute" data-job-id="b" aria-label="하위 문서 목록 조회 실행" data-mutation>/);
 assert.equal(panel.active(),'stage_execute:b','the run of the job that opened, as in the guide flow');
});
// A refusal of a stage run is said at the field it names (the handler once named a variable of an inner loop, which
// in the browser resolved to window.open: mended 2026-12-01).
test('mock 24: a refusal of the server on 모두 실행 of a stage is said at the field of the job that asks for the value',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'둘째 조회',mode:'tool',result_block:'values',human_confirmation:false,api_binding:{operation_id:'page',version:1,inputs:{id:{input:'other-id'}},outputs:['title']},inputs:[{id:'other-id',name:'다른 ID',type:'text',scope:'run',required:true}]};
 h.state.run.jobs.c={status:'ready',can_execute:true};h.state.run.inputs={'page-id':'1','other-id':'둘'};h.api.setState(h.state);h.api.setSelection({stage_open:['t'],stage_evidence:[]});
 assert.match(actOf(stageRowOf(h.body(),'t')),/data-action="execute_scope" data-node-id="t"/);
 h.setReply(call=>call.body?.action==='execute_scope'?{httpError:true,status:400,error:{code:'invalid_inputs',message:'other-id: 숫자만 입력해 주세요.'}}:call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9});
 await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t'}});
 assert.equal(h.sent('execute_scope').length,1);assert.deepEqual(h.open(),['c'],'the job whose value was refused opens');
 assert.match(h.row('c'),/id="ew-stage-c-other-id" aria-invalid="true"[^>]*><small class="ew-vd-ask-error" id="ew-stage-c-other-id-error" role="alert">숫자만 입력해 주세요\.<\/small>/);assert.equal(h.api.snapshot().error,'');
});

test('the API assistant applies one matching Native reply to the open editor and waits for an explicit Save',async()=>{
 const fs=require('node:fs'),path=require('node:path');
 const h=controller(),requests=[],replies=[];
 const source=fs.readFileSync(path.join(__dirname,'../branding/ees/ui/ees-work-api-catalog.js'),'utf8');
 run(h.context,source);
 const catalog={apis:[],services:[],can_manage:true};
 const editor=run(h.context,'createWorkApiCatalog')({catalog:()=>catalog,paint(){},newId:crypto.randomUUID,legacyAvailable:()=>true,
   contextChanged:()=>h.designer.callbacks.apiContextChanged(),command:async msg=>{requests.push(JSON.parse(JSON.stringify(msg)));return {ok:true,api:{id:'result'}};}});
 h.api.setState({capabilities:{actor_id:'a'}});h.api.setSelection({mode:'author',tab:'tools',system_id:'EMS'});
 h.designer.readApiContext=()=>editor.context();h.designer.applyApiSuggestion=(values,expected)=>editor.suggest(values,expected);
 h.context.window.__eesSourceShellV1.askHelp=async payload=>{replies.push(JSON.parse(JSON.stringify(payload)));return {accepted:true};};
 const field=(name,value)=>editor.handle({type:'input',target:{name:'api-'+name,value,dataset:{},closest:selector=>selector==='[data-api-catalog]'?{}:null}});
 const ask=async()=>{await h.api.handleClick({dataset:{action:'api_question',question:'용도 설명 제안'}});return replies.at(-1).reference.api_draft_request;};
 const apply=(requestId,purpose)=>h.api.handleClick({dataset:{action:'api_apply_purpose',requestId,purpose}});
 editor.start();field('name','알람 조회');field('url','https://private.example/api/alarms?key=concealed');
 let request=await ask();
 assert.doesNotMatch(replies[0].question,/private\.example|concealed/);assert.match(replies[0].question,/알람 조회/);assert.match(replies[0].question,/api\/alarms/);
 assert.equal(replies[0].reference.kind,'help');assert.equal(replies[0].reference.title,'알람 조회');
 field('name','수정한 이름');assert.equal(await apply(request,'다른 편집 상태의 제안'),false);
 request=await ask();h.api.setSelection({tab:'overview'});assert.equal(await apply(request,'다른 화면의 제안'),false);
 h.api.setSelection({tab:'tools'});request=await ask();catalog.can_manage=false;
 assert.equal(await apply(request,'권한 회수 후 제안'),false);catalog.can_manage=true;
 h.designer.callbacks.apiContextChanged();request=await ask();
 assert.equal(await apply('wrong-request','무관한 답변'),false);
 const sentence='설비에서 최근에 발생한 알람 목록을 조회합니다.';
 assert.equal(await apply(request,sentence),true);assert.match(editor.html(),/name="api-purpose" value="설비에서 최근에 발생한 알람 목록을 조회합니다\."/);
 assert.equal(await apply(request,'중복 반영'),false);assert.deepEqual(requests,[]);assert.equal(h.calls.length,0);
 const target={dataset:{apiAction:'save'},closest:s=>s==='[data-api-catalog]'?{}:s==='[data-api-action]'?target:null};
 editor.handle({type:'click',target});await new Promise(resolve=>setImmediate(resolve));assert.equal(requests.length,1);assert.equal(requests[0].api.purpose,sentence);
});

// First-user flow (2026-11-18, mock 18 revision 2), work side.
test("first-user: a person's check is confirmed with one click and the other answers stay behind the arrow",async()=>{
 const h=stageRuntimeFixture(),view=part=>tree(h.state,h.api.snapshot().selection,part);
 const row=rowOf(view('body'),'h');
 assert.match(actOf(row),/^<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_decide" data-job-id="h" data-judgment-id="yes" data-verdict="completed" data-mutation aria-label="직접 확인 승인">승인<\/button><button type="button" class="ew-vd-confirm-more" data-action="stage_verdict" data-job-id="h" aria-haspopup="menu" aria-expanded="false" aria-controls="ees-stage-verdict-menu" aria-label="직접 확인 다른 판정">[^<]*<img[^>]*><\/button><\/span>$/);
 assert.doesNotMatch(row,/ew-vd-pick|판정 필요/);assert.match(row,/<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>확인 필요<\/span><\/span>/);
 await h.api.handleClick({dataset:{action:'stage_verdict',jobId:'h'}});
 assert.deepEqual([...view('menu').matchAll(/data-judgment-id="([^"]+)"/g)].map(match=>match[1]),['conditional','no']);
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'h',judgmentId:'yes',verdict:'completed'}});
 const sent=h.mutations();assert.equal(sent.length,1);assert.equal(sent[0].body.action,'human_confirm');assert.equal(sent[0].body.verdict,'completed');assert.equal(sent[0].body.judgment_id,'yes');
 // once decided, the row says the answer and, in the place where the answer was given, has the way to change it (every
 // word again), quietly (2026-12-06, mock 24 revision 4; revision 2 had it under the row)
 h.state.run.jobs.h={status:'completed',can_decide:true,decisions:{job:{verdict:'completed',note:'\n선택한 판정: 승인 (yes)',actor_id:'actor',created_at:'2026-11-18T00:00:00Z'}}};
 const decided=jobOf(view('body'),'h');assert.match(decided,/data-decision-status><i class="ew-vd-dot" data-verdict="ok"><\/i><span>승인<\/span>/);assert.equal(runOf(rowOf(decided,'h')),'');assert.match(personOf(rowOf(decided,'h')),/^<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="h" aria-haspopup="menu" aria-expanded="false" aria-controls="ees-stage-verdict-menu" aria-label="직접 확인 판정 바꾸기" data-quiet><span>판정 바꾸기<\/span><img[^>]*><\/button>$/);assert.doesNotMatch(decided,/ew-vd-confirm|data-action="stage_decide"/);
 h.api.setState(h.state);await h.api.handleClick({dataset:{action:'stage_job',jobId:'h'}});
 assert.match(underOf(view('body'),'h'),/^<div class="ew-run-job-under" id="stage-under-h"><p data-job-record>승인 · actor · [^<]+<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence"/);assert.doesNotMatch(underOf(view('body'),'h'),/data-action="stage_(?:verdict|decide)"/,'nothing under the row decides');
 await h.api.handleClick({dataset:{action:'stage_verdict',jobId:'h'}});assert.equal(h.api.snapshot().selection.stage_verdict_job,'h');assert.deepEqual([...view('menu').matchAll(/data-judgment-id="([^"]+)"/g)].map(match=>match[1]),['yes','conditional','no']);
});
test('first-user: before a run a row shows its state and only the start control starts the run',()=>{
 // 2026-12-01 (mock 24 revision 2): this holds for every row, a tool's too (its 실행 before a round is gone on purpose),
 // and for the stage's row; 시작 of the procedure is the one button of the screen.
 const h=stagePreviewFixture(),body=html('workRunTreeHTML(state,selection).body',{state:h.state,selection:{stage_id:'t',...recordOf('h','a')}});
 const row=jobOf(body,'h');
 assert.match(row,/<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>직접 확인<\/span><\/span><span class="ew-run-act" data-slot="run"><\/span><span class="ew-run-act" data-slot="person"><\/span>/);assert.doesNotMatch(row,/stage_start|ew-vd-pick|ew-vd-confirm|data-mutation/);
 assert.match(rowOf(body,'a'),/<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>도구 실행<\/span><\/span><span class="ew-run-act" data-slot="run"><\/span><span class="ew-run-act" data-slot="person"><\/span>/);assert.equal(actOf(stageRowOf(body,'t')),'');
 assert.match(body,/class="ew-secondary ew-stage-run-button" data-action="overview_start"[^>]*>[\s\S]*?<span>시작<\/span>/);
 // unfolded jobs included, nothing else on the screen starts, runs or answers
 assert.deepEqual([...body.matchAll(/data-action="([^"]+)"/g)].map(match=>match[1]).filter(action=>!['stage_tab','stage_toggle','stage_job','stage_evidence','stage_details','stage_fold_all','job','stage_navigate','stage_index','stage_index_view','stage_index_group','stage_index_fold','stage_index_locate'].includes(action)),['overview_start']);
 assert.doesNotMatch(body,/data-mutation/);
});
test('first-user: a stage of human checks shows no run control during a run, then 끝내기 once every job is settled',async()=>{
 const h=stageRuntimeFixture(),nodes=h.state.run.definition.nodes;delete nodes.a;delete nodes.other;delete h.state.run.jobs.a;
 const body=()=>tree(h.state,h.api.snapshot().selection);
 assert.doesNotMatch(body(),/지금 실행|모두 실행|data-action="execute_scope"|data-action="finish_run"|data-action="overview_start"/);assert.equal(actOf(stageRowOf(body(),'t')),'');
 h.state.run.jobs.h={status:'failed',can_decide:true,decisions:{job:{verdict:'failed',note:'\n선택한 판정: 미승인 (no)',actor_id:'actor',created_at:'2026-11-18T00:00:00Z'}}};
 assert.doesNotMatch(body(),/data-action="finish_run"/,'the server does not close a run with an unsettled job');
 h.state.run.jobs.h={status:'completed',can_decide:true,decisions:{job:{verdict:'completed',note:'\n선택한 판정: 승인 (yes)',actor_id:'actor',created_at:'2026-11-18T00:00:00Z'}}};
 assert.match(body(),/<div class="ew-center-task-heading ew-stage-summary"><h3>단계 1개<\/h3><span class="ew-stage-completed">작업 1 \/ 1 완료<\/span>.*<button type="button" class="ew-secondary ew-stage-run-button" data-action="finish_run" data-mutation><span>끝내기<\/span><\/button><\/div>/);
 // also with every stage folded, and nowhere twice
 const folded=html('workRunTreeHTML(state,{stage_open:[]}).body',{state:h.state});assert.equal([...folded.matchAll(/data-action="finish_run"/g)].length,1);assert.equal([...body().matchAll(/data-action="finish_run"/g)].length,1);assert.doesNotMatch(folded,/data-stage-job=/);
 let dialogs=0;h.setDialog(()=>{dialogs++;return Promise.resolve(true);});h.api.setState(h.state);
 h.setReply(call=>call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true});
 await h.api.handleClick({dataset:{action:'finish_run'}});
 const closes=h.calls.filter(call=>call.body?.action==='close_run');assert.equal(closes.length,1);assert.equal(closes[0].body.run_id,'r');assert.equal(closes[0].body.expected_revision,8);assert.equal(dialogs,0);
 assert.equal(h.api.snapshot().selection.run_id,'');assert.equal(h.api.snapshot().selection.stage_id,'');assert.equal(h.api.snapshot().selection.tab,'overview');
});
test('first-user: finishing is refused while a job is unsettled',async()=>{
 const h=stageRuntimeFixture();await h.api.handleClick({dataset:{action:'finish_run'}});assert.equal(h.calls.filter(call=>call.body?.action==='close_run').length,0);
});
test('first-user: with nothing to ask, start creates the run at once, with every stage folded or with one unfolded',async()=>{
 for(const from of ['overview','stage']){
  const h=stagePreviewFixture(),definition=h.state.workflow.published;let dialogs=0;h.setDialog(()=>{dialogs++;return Promise.resolve(false);});
  h.setReply(call=>{if(call.body?.action==='start_run'){h.state.run={id:'new-run',workflow_id:'w',definition,status:'open',jobs:{},attempts:[],revision:1};return {ok:true,run:h.state.run};}return call.url.includes('workspace?')?h.state:{ok:true};});
  if(from==='overview')await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});
  assert.deepEqual(copy(html('workRunOpenStages(state,selection)',{state:h.state,selection:h.api.snapshot().selection})),from==='stage'?['t']:[],from);
  await h.api.handleClick({dataset:{action:'overview_start'}});
  assert.equal(dialogs,0,from);const starts=h.calls.filter(call=>call.body?.action==='start_run');assert.equal(starts.length,1,from);assert.deepEqual(starts[0].body.inputs,{},from);assert.equal(starts[0].body.version,3,from);
  // the round is on the same screen and the first stage with work shows its jobs
  assert.equal(h.api.snapshot().selection.run_id,'new-run',from);assert.equal(h.api.snapshot().selection.tab,'overview',from);assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t'],from);assert.equal(h.api.snapshot().selection.stage_id,'',from);
  assert.equal(h.calls.filter(call=>['execute_scope','execute_job','human_confirm','decide'].includes(call.body?.action)).length,0,from);
 }
});
test('first-user: the first screen of a procedure shows its purpose, one start control and the last finished run',()=>{
 const h=stagePreviewFixture(),view=()=>html('workRunTreeHTML(state,selection).body',{state:h.state,selection:{system_id:'EMS'}});h.state.workflow.published.description='매주 설비를 점검합니다.';
 assert.match(view(),/<div class="ew-vd-title"><h2>배포 산출물 점검<\/h2><p class="ew-overview-purpose">매주 설비를 점검합니다.<\/p><p class="ew-center-scope">전체 공장 · EMS · <span class="version">최신 게시본 v3<\/span><\/p><\/div>/);assert.match(view(),/<button type="button" class="ew-secondary ew-stage-run-button" data-action="overview_start" aria-label="배포 산출물 점검 시작">/);assert.doesNotMatch(view(),/ew-last-run/);
 assert.equal([...view().matchAll(/ew-stage-run-button|data-action="(?:overview_start|start_run|stage_start)"/g)].length,2,'one start control: its class and its action, once each');
 h.state.runs=[{id:'old',workflow_id:'w',status:'completed',factory_id:'',closed_at:'2026-11-17T05:41:00Z'},{id:'older',workflow_id:'w',status:'cancelled',factory_id:'',closed_at:'2026-11-10T05:41:00Z'},{id:'x',workflow_id:'other',status:'completed',factory_id:'',closed_at:'2026-11-18T00:00:00Z'},{id:'open',workflow_id:'w',status:'open',factory_id:''}];
 assert.equal([...view().matchAll(/<p class="ew-last-run"><i aria-hidden="true"><\/i>지난 회차 · [^<]+ 끝남<\/p>/g)].length,1);
 h.state.runs=[h.state.runs[1]];assert.match(view(),/지난 회차 · [^<]+ 취소<\/p>/);
 const running=stageRuntimeFixture();assert.doesNotMatch(html('workRunTreeHTML(state,selection).body',{state:running.state,selection:{}}),/overview_start|finish_run|ew-last-run/);
});
test('first-user: the work side opens with a way to make a procedure and lists the ones not published yet',()=>{
 const view=(state,selection={system_id:'EMS'})=>html('workHomeHTML(state,selection)',{state,selection}),author={actor_id:'a',can_author:true};
 assert.equal(view({capabilities:author,workflows:[]}),'<div class="ew-empty ew-work-home"><h3>아직 업무가 없습니다</h3><button type="button" class="ew-primary" data-action="procedure_new">새 업무 절차</button></div>');
 assert.equal(view({capabilities:{actor_id:'b'},workflows:[]}),'<div class="ew-empty ew-work-home"><h3>아직 업무가 없습니다</h3></div>');
 const draft={id:'d',name:'일일 펌프 점검',system_id:'EMS',published_version:null,can_manage:true,draft:{nodes:{p:{id:'p',type:'p'},t:{id:'t',type:'t'},j:{id:'j',type:'j'}}}},elsewhere={id:'o',name:'다른 시스템 초안',system_id:'APC',published_version:null};
 const pending=view({capabilities:author,workflows:[draft,elsewhere]});
 assert.match(pending,/<h3>아직 업무가 없습니다<\/h3><button type="button" class="ew-primary" data-action="procedure_new">새 업무 절차<\/button><div class="ew-home-pending"><h4>게시 전<\/h4><button type="button" data-action="pending_open" data-workflow-id="d"><strong>일일 펌프 점검<\/strong><small>단계 1 · 작업 1<\/small>/);assert.doesNotMatch(pending,/다른 시스템 초안/);
 assert.doesNotMatch(view({capabilities:{actor_id:'b'},workflows:[draft]}),/게시 전|일일 펌프 점검/,'drafts are for accounts that may author');
 const mixed=view({capabilities:author,workflows:[draft,{id:'p1',name:'게시된 절차',system_id:'EMS',published_version:1}]});assert.match(mixed,/업무 절차를 선택해 주세요/);assert.match(mixed,/data-action="pending_open" data-workflow-id="d"/);assert.doesNotMatch(mixed,/procedure_new/);
});
test('first-user: a draft opens in the workspace and the new-procedure control opens the form there',async()=>{
 const h=stagePreviewFixture();h.state.capabilities.can_author=true;h.state.workflows=[{id:'d',name:'초안',system_id:'EMS',published_version:null,can_manage:true}];h.api.setState(h.state);h.api.setSelection({system_id:'EMS',workflow_id:'',stage_id:''});
 await h.api.handleClick({dataset:{action:'pending_open',workflowId:'missing'}});assert.equal(h.api.snapshot().selection.mode,'work');
 await h.api.handleClick({dataset:{action:'pending_open',workflowId:'d'}});assert.equal(h.api.snapshot().selection.mode,'author');assert.equal(h.api.snapshot().selection.workflow_id,'d');
 let started=0;h.designer.startProcedure=()=>{started++;};h.api.setSelection({mode:'work',workflow_id:''});
 await h.api.handleClick({dataset:{action:'procedure_new'}});assert.equal(h.api.snapshot().selection.mode,'author');assert.equal(h.api.snapshot().selection.workflow_id,'');assert.equal(started,1);
});

// Check items (2026-11-18): a person's check list is ticked on the job row.
function checkListFixture(){
 const h=stageRuntimeFixture(),nodes=h.state.run.definition.nodes;delete nodes.a;delete nodes.other;delete h.state.run.jobs.a;
 Object.assign(nodes.h,{result_block:'checklist',confirmation_items:[{id:'pump',name:'펌프 누수 없음'},{id:'valve',name:'밸브 개폐 정상'}]});h.state.people=[{id:'actor',name:'담당자'}];
 // the job as drawn (its row, its list and, when unfolded, what is under it), and the state place of its row
 const row=()=>jobOf(tree(h.state,h.api.snapshot().selection),'h'),place=()=>rowOf(row(),'h').match(/<span class="ew-run-state"[\s\S]*?<\/span><\/span>/)[0];
 const tick=item=>h.api.handleEvent({type:'change',target:{checked:true,dataset:{jobId:'h',itemId:item},matches:selector=>selector==='[data-stage-check]',closest:selector=>selector==='[data-ees-work]'?{}:null}});
 return {...h,row,place,tick,sent:()=>h.calls.filter(call=>call.body?.action==='human_confirm')};
}
test("check items: a person's list shows under its job with a count, and each item is ticked in place",async()=>{
 const h=checkListFixture();
 assert.equal(h.place(),'<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"></i><span>0 / 2</span></span>');assert.doesNotMatch(h.row(),/ew-vd-confirm|ew-vd-pick/);assert.equal(actOf(rowOf(h.row(),'h')),'');
 // the list is under the row whether or not the job is unfolded
 assert.match(h.row(),/data-expanded="false">[\s\S]*class="ew-flow-manual"[\s\S]*<strong>확인 항목<\/strong><ol class="ew-vd-checks" aria-label="직접 확인 확인 항목">/);
 assert.deepEqual([...h.row().matchAll(/<label><input type="checkbox" data-stage-check data-job-id="h" data-item-id="([^"]+)" data-mutation><span>([^<]+)<\/span><\/label>/g)].map(match=>[match[1],match[2]]),[['pump','펌프 누수 없음'],['valve','밸브 개폐 정상']]);
 h.api.setState(h.state);h.tick('pump');await new Promise(setImmediate);
 assert.equal(h.sent().length,1);assert.deepEqual({job:h.sent()[0].body.job_id,item:h.sent()[0].body.item_id,verdict:h.sent()[0].body.verdict,revision:h.sent()[0].body.expected_revision},{job:'h',item:'pump',verdict:'completed',revision:8});
 // a recorded tick is shown with who and when, and is no longer a control
 h.state.run.jobs.h={status:'waiting_confirmation',can_decide:true,can_execute:true,decisions:{pump:{item_id:'pump',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T01:00:00Z'}}};
 assert.match(h.row(),/<li data-done="true"><span class="ew-vd-check-done" role="img" aria-label="확인함">[\s\S]*?<\/span><span>펌프 누수 없음<\/span><small>[^<]+ · 담당자<\/small><\/li>/);
 assert.equal(h.place(),'<span class="ew-run-state" data-decision-status><i class="ew-run-nodot" aria-hidden="true"></i><span>1 / 2</span></span>');assert.equal([...h.row().matchAll(/data-stage-check/g)].length,1);
 h.api.setSelection({stage_evidence:['h'],stage_record:['h']});assert.match(h.row(),/<div class="ew-run-job-under" id="stage-under-h"><p data-job-record>확인 1 \/ 2<\/p>/);
 assert.doesNotMatch(h.row(),/data-action="stage_evidence"|id="stage-evidence-h"/,'each item carries its own record');h.api.setSelection({stage_evidence:[],stage_record:[]});
 assert.match(html('workStageLogHTML(workStageRows(state,state.run.definition.nodes.t),state)',{state:h.state}),/직접 확인<\/strong><span>펌프 누수 없음 확인 · 담당자/);
 h.api.setState(h.state);h.tick('pump');await new Promise(setImmediate);assert.equal(h.sent().length,1,'an item that is already recorded is not sent again');
 h.tick('other');await new Promise(setImmediate);assert.equal(h.sent().length,1,'only items of the list are sent');
 // all ticked: the job is complete and the run can be finished
 h.state.run.jobs.h={status:'completed',can_decide:true,can_execute:true,decisions:{pump:{item_id:'pump',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T01:00:00Z'},valve:{item_id:'valve',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T01:01:00Z'}}};
 assert.doesNotMatch(h.row(),/data-stage-check|\d \/ \d/);assert.equal(h.place(),'<span class="ew-run-state" data-decision-status><i class="ew-vd-dot" data-verdict="ok"></i><span>완료</span></span>');assert.equal([...h.row().matchAll(/<li data-done="true">/g)].length,2);
 assert.match(tree(h.state,h.api.snapshot().selection),/data-action="finish_run"/);
});
test('check items: after an input or an earlier job changes, the list is ticked again and the earlier ticks stay in the record',async()=>{
 // 2026-11-19 (PR #152 review): the earlier ticks stayed shown as done, so nothing was left to tick and the round could not be finished.
 const h=checkListFixture(),ticked={pump:{item_id:'pump',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T01:00:00Z',result_revision:1},valve:{item_id:'valve',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T01:01:00Z',result_revision:1}};
 for(const stale of [{status:'review_required'},{status:'waiting_confirmation',result_stale:true}]){
  h.state.run.jobs.h={can_decide:true,can_execute:true,decisions:ticked,decision_history:Object.values(ticked),...stale};
  assert.equal([...h.row().matchAll(/<label><input type="checkbox" data-stage-check data-job-id="h" data-item-id="[^"]+" data-mutation>/g)].length,2,JSON.stringify(stale));
  assert.doesNotMatch(h.row(),/ew-vd-check-done/);
  // the one state place of the row says that the list is to be ticked again; the two open boxes say how far it is
  assert.equal(h.place(),'<span class="ew-run-state" data-decision-status data-recheck><i class="ew-run-nodot" aria-hidden="true"></i><span>다시 검토 필요</span></span>');
  const log=html('workStageLogHTML(workStageRows(state,state.run.definition.nodes.t),state)',{state:h.state});assert.match(log,/펌프 누수 없음 확인 · 담당자/);assert.match(log,/밸브 개폐 정상 확인 · 담당자/);
  assert.doesNotMatch(html('workResultHTML(state.run.definition.nodes.h,state.run.jobs.h,state)',{state:h.state}),/확인 · actor/,'the job panel does not show the earlier ticks as current');
 }
 h.api.setState(h.state);h.tick('pump');await new Promise(setImmediate);
 assert.equal(h.sent().length,1,'a tick that no longer counts can be made again');assert.equal(h.sent()[0].body.item_id,'pump');
 // the new ticks are on a new result: only they count
 h.state.run.jobs.h={status:'waiting_confirmation',can_decide:true,can_execute:true,decisions:{pump:{item_id:'pump',verdict:'completed',actor_id:'actor',created_at:'2026-11-18T02:00:00Z',result_revision:2}}};
 assert.equal(h.place(),'<span class="ew-run-state" data-decision-status><i class="ew-run-nodot" aria-hidden="true"></i><span>1 / 2</span></span>');assert.doesNotMatch(h.row(),/data-recheck/);
});
// ---- Values of a job under its row (2026-11-19, design mock 19 revision 3) ----
function askFixture({started=true}={}){
 const h=stageRuntimeFixture(),nodes=h.state.run.definition.nodes;delete nodes.h;delete nodes.other;delete h.state.run.jobs.h;
 delete nodes.a.tool_reference;Object.assign(nodes.a,{name:'기준 문서 확인',result_block:'human_confirm',human_confirmation:true,instructions:'페이지 ID를 입력하세요.',api_binding:{operation_id:'page',version:1,inputs:{id:{input:'page-id'}},outputs:['title','id']},inputs:[{id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true,example:'123456789'}]});
 nodes.b={id:'b',type:'j',parent:'t',name:'하위 문서 목록 조회',mode:'tool',result_block:'list_confirm',human_confirmation:true,deps:['a'],api_binding:{operation_id:'children',version:1,inputs:{id:{result:{job_id:'a',field:'id',confirmed:true}},limit:{constant:5}},outputs:['title','id']}};
 Object.assign(h.state.run,{inputs:{},jobs:{a:{status:'ready',can_execute:true,can_decide:true},b:{status:'pending',can_execute:true,can_decide:true}}});
 Object.assign(h.state.workflow,{published:{name:'가이드',execution_scope:'system',nodes},published_version:1,revision:3});
 const run=h.state.run;if(!started)delete h.state.run;
 // the fields a person types into: one fake field for each field of the open job
 const typed={},unmarked=[];
 const panelOf=job=>({dataset:{jobId:job},querySelectorAll:selector=>selector==='[data-work-input]'?Object.entries(typed[job] || {}).map(([name,field])=>({name,type:'text',disabled:false,getAttribute:()=>null,focus(){},...field})):[]});
 const panel={isConnected:true,addEventListener(){},removeEventListener(){},querySelectorAll:selector=>selector==='[data-stage-values]'?Object.keys(typed).map(panelOf):[],querySelector:()=>null};
 h.context.window.__eesSourceShellV1.hosts=()=>({panel});
 const target=(job,name,value)=>({name,value,matches:selector=>selector==='[data-work-input]'||selector==='input[data-work-input]',closest:selector=>selector==='[data-stage-values]'?panelOf(job):selector==='[data-ees-work]'?{}:null,removeAttribute(name){unmarked.push(name);}});
 const type=(job,name,value,inputType='text')=>{typed[job]={...(typed[job] || {}),[name]:{value,dataset:{inputType}}};h.api.handleEvent({type:'input',target:target(job,name,value)});};
 const seen=()=>h.api.drawn().selection;
 // the screen as drawn with the stage unfolded; row(): one job of it, its row and what is under it; open(): the jobs
 // that are unfolded now
 const body=()=>tree(h.api.snapshot().state,seen());
 const row=id=>jobOf(body(),id);
 const open=()=>copy(many(h.api.snapshot().selection.stage_evidence));
 const sent=(...actions)=>h.calls.filter(call=>actions.includes(call.body?.action)).map(call=>call.body);
 return {...h,run,type,seen,body,row,open,sent,unmarked,typed,panelOf,target};
}

test('mock 44: opening the stage shows human instructions, opening the job adds its judgment meaning',()=>{
 const h=treeFixture({started:false}),{nodes}=h;
 nodes.t.description='점검 절차를 확인합니다.';
 nodes.h.instructions='압력을 확인하세요.';
 nodes.h.completion={rule:'압력 < 10'};
 nodes.h.judgments[0].consequence='다음 점검으로 이동';
 const closed=h.screen();
 assert.match(closed,/점검 절차를 확인합니다\./);
 assert.match(closed,/담당자가 할 일[\s\S]*압력을 확인하세요/);assert.doesNotMatch(closed,/판정별 처리 방법|data-tab="rules"/);
 h.api.setSelection({stage_evidence:['h']});
 const open=underOf(h.screen(),'h');
 assert.match(open,/압력을 확인하세요\./);assert.match(open,/압력 &lt; 10/);
 assert.match(open,/판정별 처리 방법[\s\S]*승인[\s\S]*다음 점검으로 이동/);
 assert.doesNotMatch(open,/data-mutation|data-action="stage_decide"/);
});

test('mock 40: authored tools retain the instructions and consequences on the card used for judgment',()=>{
 const h=treeFixture(),{nodes,run:round}=h;
 const tool={id:'written',source:'authored',name:'문서 조회',version:1,state:'available',can_use:true};
 Object.assign(nodes.m,{shared_tool_id:tool.id,human_confirmation:true,result_block:'human_confirm',instructions:'문서 대조',completion:{rule:'개정 번호 일치'},judgments:nodes.h.judgments});
 nodes.m.judgments[0].consequence='후속 점검 허용';
 h.state.operations={shared_tools:[tool]};
 h.api.setSelection({stage_open:['t2']});
 assert.match(jobOf(h.screen(),'m'),/data-authored-stage[\s\S]*문서 대조[\s\S]*개정 번호 일치[\s\S]*판정별 처리 방법[\s\S]*후속 점검 허용/);
 const job={...nodes.m,judgments:[{...nodes.m.judgments[0],consequence:'기록 시점 <처리>'}]};
 round.attempts=[{job_id:'m',id:'a-m',number:1,status:'succeeded',snapshot:{job,shared_tool:tool},result:{source:'authored'}}];
 round.jobs.m={current_attempt:'a-m',attempt_id:'a-m',status:'waiting_confirmation',can_decide:true};
 h.api.setState(h.state);
 const card=jobOf(h.screen(),'m');
 assert.match(card,/판정별 처리 방법[\s\S]*기록 시점 &lt;처리&gt;[\s\S]*data-action="stage_verdict"/);
 assert.doesNotMatch(card,/후속 점검 허용/);
});

test('mock 47: opening a stage explains the API before any run and follows catalog labels without workflow-specific code',()=>{
 const h=askFixture({started:false}),nodes=h.state.workflow.published.nodes;
 delete nodes.a.instructions;
 nodes.a.name='대상 부품 찾기';
 h.state.operations={api_catalog:{apis:[{id:'page',version:1,name:'품목 검색',result_path:'data.detail',purpose:'조건에 맞는 자재를 찾습니다.',fields:[{path:'id',label:'자재 번호'},{path:'title',label:'품목 이름'}]}]}};
 const body=h.body();
 assert.match(jobOf(body,'a'),/필요한 데이터[\s\S]*도구 동작[\s\S]*<strong>품목 검색<\/strong><p>조건에 맞는 자재를 찾습니다\.<\/p>[\s\S]*예상 결과[\s\S]*data-out47="title"><span>품목 이름<\/span>[\s\S]*data-out47="id"><span>자재 번호<\/span>/);
 assert.match(jobOf(body,'b'),/자재 번호[\s\S]*<span class="num47">1\.1<\/span><span class="edgeName">대상 부품 찾기<\/span>[\s\S]*확정 후 입력/);
 assert.doesNotMatch(jobOf(body,'a'),/<small>목록/);
 assert.doesNotMatch(body,/data-stage-result|data-flow-page|data-action="stage_execute"/);
});
test('mock 47: each edge carries its exact source field and target input, including repeated labels and consumers',()=>{
 const h=askFixture(),{a,b}=h.run.definition.nodes;
 a.name='설비 <검색>';
 a.api_binding.outputs=['site','vendor','model','floor','asset.id'];
 const ref={result:{job_id:'a',field:'asset.id',confirmed:true}};
 b.api_binding.inputs={site:{constant:'hidden-value'},area:{constant:5},primary:ref,secondary:ref};
 h.state.operations={api_catalog:{apis:[
  {id:'page',version:1,name:'대상 조회',fields:[{path:'asset.id',label:'설비 "번호"'}]},
  {id:'children',version:1,name:'이력 조회',inputs:['primary','secondary'].map(name=>({name,type:'array',label:'설비 & 번호'}))}
 ]}};
 h.run.jobs.a={status:'completed',result:{items:Array.from({length:320},(_,i)=>({row:{'asset.id':'EQ-'+i},selected:i!==0}))}};
 const left=h.row('a'),right=h.row('b');
 assert.match(left,/data-flow-number47="1\.1" data-flow-job47="a"><div class="trace47" hidden><\/div><div class="flow47">/);
 assert.match(left,/ew-flow-extra[\s\S]*data-out47="asset.id"><span>설비 &quot;번호&quot;<\/span><b>EQ-1<\/b>/);
 for(const key of ['primary','secondary']){
  const shared='data-stage47="t" data-path47="asset.id" data-input47="'+key+'" data-source-label47="설비 &quot;번호&quot;" data-target-label47="설비 &amp; 번호"';
  assert.ok(left.includes('class="edge47 to" data-action="stage_jump" data-node-id="b" data-to47="b" data-other47="b" '+shared));
  assert.ok(right.includes('class="edge47 from" data-action="stage_jump" data-node-id="a" data-from47="a" data-other47="a" '+shared));
  assert.ok(right.includes('class="in47" data-in47="'+key+'"'));
 }
 assert.equal(left.match(/class="send47" data-send47="asset.id"/g).length,2);
 assert.match(right,/320건 중 319건 확정[\s\S]*설비 &lt;검색&gt;[\s\S]*EQ-1, EQ-2 외 317개/);
 assert.doesNotMatch(right,/EQ-0|EQ-319|hidden-value|설비 <검색>/);
 assert.doesNotMatch(left,/EQ-0|EQ-319|hidden-value/);
});
test('mock 47: reference, prerequisite and broken bindings cannot draw a live transfer',()=>{
 const h=askFixture(),{a,b}=h.run.definition.nodes;
 delete b.api_binding.inputs.id;
 assert.match(h.row('a'),/선행 조건[\s\S]*data-action="stage_jump" data-node-id="b"/);
 assert.doesNotMatch(h.body(),/class="edge47 |data-send47=/);
 b.result_source_job_id='a';
 assert.match(h.row('b'),/결과 참고[\s\S]*data-node-id="a"/);
 assert.doesNotMatch(h.body(),/class="edge47 |data-send47=/);
 delete b.result_source_job_id;
 b.api_binding.inputs.id={result:{job_id:'a',field:'removed',confirmed:true}};
 h.run.jobs.a={status:'completed',result:{items:[{row:{removed:'not-for-use'}}]}};
 assert.match(h.row('b'),/연결 확인 필요/);
 assert.doesNotMatch(h.body(),/class="edge47 |not-for-use|자동 입력/);
});
test('mock 44: selected rows only, no invisible large table, distinguish a single input from a list',()=>{
 const h=askFixture(),catalog={id:'children',version:1,inputs:[{name:'id',type:'string',label:'문서 번호'}]};
 h.state.operations={api_catalog:{apis:[catalog]}};
 h.run.jobs.a={status:'completed',result:{items:Array.from({length:328},(_,i)=>({row:{id:i+1,title:i?'last-'+i:'<example>'},selected:i!==1}))}};
 h.api.setSelection({stage_evidence:['a']});
 const a=h.row('a');
 assert.match(a,/328건[\s\S]*선택한 327건 보기/);
 assert.doesNotMatch(a,/last-327|<example>|ew-vd-rows/);
 assert.match(h.row('b'),/한 건 선택 필요/);assert.doesNotMatch(h.row('b'),/자동 입력/);
 catalog.inputs[0].type='array';
 assert.match(h.row('b'),/327건[\s\S]*자동 입력/);
 h.run.jobs.a.result.items=[];assert.match(h.row('a'),/조회 결과 없음/);assert.doesNotMatch(h.row('b'),/자동 입력/);
 h.run.jobs.a.result.completeness='empty';
 assert.match(h.row('b'),/자동 입력[\s\S]*빈 목록/);
 catalog.inputs[0].type='string';assert.doesNotMatch(h.row('b'),/자동 입력/);
});
test('mock 47: a collapsed job never exposes a secret, structured constant, inaccessible value or a different tool version',()=>{
 const h=askFixture(),{a}=h.run.definition.nodes;
 h.state.operations={api_catalog:{apis:[{id:'page',version:2,name:'other-version',purpose:'other-purpose',fields:[{path:'id',label:'other-field'}]}]}};
 a.api_binding.inputs.options={constant:{name:'sensitive-setting'}};
 a.api_binding.inputs.access={input:'auth'};
 a.inputs.push({id:'auth',name:'접근 정보',type:'secret',scope:'run'});
 h.run.inputs={'page-id':'own-value',auth:'sensitive-input'};
 const flow=()=>h.row('a').split('class="ew-run-flow"').at(-1);
 assert.match(flow(),/own-value/);
 assert.doesNotMatch(flow(),/sensitive-|other-/);
 h.run.jobs.a.evidence_access='requires_current_source_access';
 assert.doesNotMatch(flow(),/own-value|sensitive-|other-/);
});
test('mock 44: editable drafts do not replace the last saved input in the flow, and numeric zero survives',()=>{
 const h=askFixture();h.run.inputs={'page-id':'12345'};
 h.run.jobs.a={status:'completed',result:{items:[{row:{id:0,title:'<계측값>'}}]}};
 h.api.setSelection({stage_evidence:['a']});h.type('a','page-id','98765');
 const flow=h.row('a').split('class="ew-run-flow"').at(-1);
 assert.match(flow,/12345/);assert.doesNotMatch(flow,/98765|<계측값>/);assert.match(flow,/&lt;계측값&gt;/);
 assert.match(h.row('b'),/class="sub47">자동 입력　0<\/div>/);
});

// Mock 40. These links describe published input bindings, not a guess based on job order.
test('mock 40: the graph follows one-to-many API inputs and distinguishes a manual prerequisite',async()=>{
 const h=treeFixture(),{nodes}=h;
 for(const id of ['a','m','n'])delete nodes[id].tool_reference;
 nodes.a.api_binding={operation_id:'assets',version:2,inputs:{line:{constant:'secret-fixed-value'}},outputs:['asset']};
 for(const id of ['m','n']){
  nodes[id].deps=['a'];
  nodes[id].api_binding={operation_id:id,version:1,inputs:{assetIds:{result:{job_id:'a',field:'asset',confirmed:true}}},outputs:['name']};
 }
 nodes.z.deps=['a'];
 h.run.jobs.a={status:'completed',result:{field_labels:{asset:'설비 번호'},items:[{row:{asset:'A&1'}},{row:{asset:'excluded-asset'},selected:false}]}};
 h.api.setState(h.state);h.api.setSelection({stage_open:['t'],stage_evidence:['a']});
 const body=h.screen(),source=underOf(body,'a');
 assert.match(source,/class="ew-run-flow"/);
 assert.match(source,/설비 번호 → assetIds/);
 assert.match(source,/<details class="ew-flow-api"><summary>API 상세/);
 assert.doesNotMatch(source,/secret-fixed-value/);
 for(const id of ['m','n','z'])assert.match(source,new RegExp('data-action="stage_jump" data-node-id="'+id+'"'));
 assert.match(source,/선행 조건/);
 const jump=nodeId=>h.api.handleClick({dataset:{action:'stage_jump',nodeId}});
 await jump('m');assert.ok(h.stages().includes('t2'));assert.ok(h.jobs().includes('m'));
 assert.match(h.screen(),/ew-run-parallel-hint"><b>2\.1~2\.2<\/b>순서에 관계없이 진행할 수 있습니다/);
 const receiving=underOf(h.screen(),'m');
 assert.match(receiving,/자동 입력/);
 assert.match(receiving,/data-action="stage_jump" data-node-id="a"/);
 assert.match(receiving,/A&amp;1/);
 assert.doesNotMatch(receiving,/excluded-asset|secret-fixed-value/);
 await jump('a');assert.ok(h.jobs().includes('a'));
 const before=h.jobs();await jump('unknown');assert.deepEqual(h.jobs(),before);
 assert.deepEqual(h.sent(),[]);
});
test('mock 40: unconfirmed, partial, denied and stale API results never supply input values',()=>{
 const h=askFixture();h.api.setSelection({stage_evidence:['b']});
 const sample={status:'completed',result:{field_labels:{id:'private-label'},items:[{row:{id:'source-value'}}]}};
 h.run.jobs.a=sample;assert.match(underOf(h.body(),'b'),/source-value/);
 for(const update of [{status:'waiting_confirmation'},{status:'failed'},{status:'review_required'},{result_stale:true},{evidence_access:'requires_current_source_access'},{result:{...sample.result,completeness:'partial'}}]){
   h.run.jobs.a={...sample,...update};
   const row=h.row('b');
   assert.doesNotMatch(row,/source-value|자동 입력/);
   // The response preview follows the map. Only the destination card
   // represents an argument supplied to the next operation.
   const outlet=h.row('a').split('class="send47"').at(-1).split('</div></div></div>')[0];
   assert.match(outlet,/확정 후 입력/);
   assert.doesNotMatch(outlet,/source-value|자동 입력/);
   assert.match(row,/확정 후 입력/);
   assert.match(runOf(rowOf(row,'b')),/disabled[^>]*data-run-blocked/);
 }
 h.api.setSelection({stage_evidence:['a','b']});
 h.run.jobs.a={...sample,evidence_access:'requires_current_source_access'};
 assert.match(h.body(),/현재 권한으로 확인 불가/);
 assert.doesNotMatch(h.body(),/private-label|source-value/);
});
test('mock 40: a completed amendment only supplies the exact selected items confirmed in this revision',()=>{
 const h=askFixture();h.api.setSelection({stage_evidence:['b']});
 h.run.definition.nodes.a.result_block='list_confirm';
 const decision={verdict:'completed',attempt_id:'new',result_revision:2};
 const a=h.run.jobs.a={status:'completed',current_attempt:'new',result_revision:2,decisions:{one:{...decision,item_id:'one'}},
  result:{amendment:{previous_attempt:'old'},completeness:'complete',items:[
   {id:'one',row:{id:'EQ-1'}},{id:'two',required:false,row:{id:'EQ-2'}},{id:'three',selected:false,row:{id:'EQ-3'}}
  ]}};
 function blocked(){
  const row=h.row('b');
  assert.match(row,/선택 항목 확인 필요/);
  assert.doesNotMatch(row,/자동 입력|EQ-[123]/);
  assert.match(runOf(rowOf(row,'b')),/disabled[^>]*data-run-blocked/);
 }
 blocked();
 a.decisions.two={...decision,item_id:'two',result_revision:1};blocked();
 a.decisions.two={...decision,item_id:'two',attempt_id:'old'};blocked();
 a.decisions.two={...decision,item_id:'two'};
 a.decisions.three={...decision,item_id:'three'};blocked();
 delete a.decisions.three;
 assert.match(h.row('b'),/자동 입력/);assert.match(h.row('b'),/EQ-2/);assert.doesNotMatch(h.row('b'),/EQ-3|data-run-blocked/);
});
test('mock 40: a negative human verdict after a successful call is distinct from a failed call',()=>{
 const h=askFixture();h.api.setSelection({stage_evidence:['b']});
 h.run.attempts=[{job_id:'a',id:'first',status:'succeeded'}];
 h.run.jobs.a={status:'failed',current_attempt:'first',decisions:{job:{verdict:'failed'}}};
 assert.match(h.row('b'),/담당자 판정 미통과/);assert.doesNotMatch(h.row('b'),/실행 실패|자동 입력/);
 h.run.attempts[0].status='failed';assert.match(h.row('b'),/실행 실패/);
});
test('mock 40: 영향 확인 opens the API job first and blocks a double press before a deliberate re-run',async()=>{
 const h=treeFixture(),{nodes,run:round}=h;
 delete nodes.a.tool_reference;
 nodes.a.api_binding={operation_id:'assets',version:1,inputs:{},outputs:['id']};
 nodes.m.deps=['a'];nodes.n.deps=['a'];nodes.z.deps=['m'];
 round.attempts=['a','m','n'].map(id=>({id:'at-'+id,job_id:id,number:1,status:'succeeded'}));
 for(const id of ['a','m','n'])round.jobs[id]={status:'completed',can_execute:true,attempt_id:'at-'+id};
 round.jobs.n.result_stale=true;
 round.jobs.z={status:'completed',decisions:{job:{verdict:'completed'}}};
 h.api.setState(h.state);h.api.setSelection({stage_open:['t']});
 const panel=drawnPanel(h),retry=()=>runOf(rowOf(h.screen(),'a')),clock=run(h.context,'Date');
 let now=clock.now();clock.now=()=>now;
 assert.match(retry(),/data-retry-preview[^>]*>[\s\S]*영향 확인/);
 await panel.press('stage_execute','a');
 assert.deepEqual(h.sent(),[]);assert.deepEqual(h.jobs(),['a']);
 const warning=underOf(h.screen(),'a').match(/<p class="ew-run-retry" role="status">([^<]+)<\/p>/)?.[1];
 assert.match(warning,/후속 작업 2개[^<]+2\.1 로그 수집[^<]+3\.1 최종 확인/);
 assert.doesNotMatch(warning,/지표 수집/,'already stale work does not count again');
 assert.doesNotMatch(retry(),/data-retry-preview/);assert.match(retry(),/다시 실행/);
 await panel.press('stage_execute','a');assert.deepEqual(h.sent(),[]);
 now+=501;await panel.press('stage_execute','a');assert.deepEqual(h.sent(),['execute_job']);
});
test('mock 40: following a result link and returning keeps an unsaved input without submitting it',async()=>{
 const h=askFixture(),jump=nodeId=>h.api.handleClick({dataset:{action:'stage_jump',nodeId}});
 h.api.setSelection({stage_evidence:['a']});
 h.type('a','page-id','12345');
 await jump('b');assert.deepEqual(h.open(),['b']);
 await jump('a');assert.deepEqual(h.open(),['a']);
 assert.match(h.row('a'),/name="page-id"[^>]+value="12345"/);
 assert.deepEqual(h.run.inputs,{});
 assert.deepEqual(h.sent('start_run','save_inputs','execute_job','execute_scope','human_confirm','decide'),[]);
});
test('mock 40: fold all keeps empty stages inert and never decides or executes',async()=>{
 const h=treeFixture({started:false});
 h.nodes.t4={id:'t4',type:'t',parent:'p',name:'빈 단계',children:[]};h.nodes.p.children.push('t4');
 h.api.setState(h.state);const fold=()=>h.api.handleClick({dataset:{action:'stage_fold_all'}});
 assert.deepEqual(h.stages(),['t']);
 assert.match(h.screen(),/data-action="stage_fold_all"[^>]*>모두 펼치기/);
 await fold();assert.deepEqual(h.stages(),['t','t2','t3']);assert.match(h.screen(),/data-action="stage_fold_all"[^>]*>모두 접기/);
 await fold();assert.deepEqual(h.stages(),[]);assert.doesNotMatch(h.screen(),/data-stage-job=/);
 assert.deepEqual(h.sent(),[]);
});

test('values of a job: the row is unchanged, its name opens the area under it, and the area holds what is asked',()=>{
 const h=askFixture(),closed=h.row('a');
 assert.match(closed,/<button type="button" class="ew-run-job-toggle" data-action="stage_job" data-job-id="a" aria-expanded="false"><span class="ew-center-task-number" aria-hidden="true">1\.1<\/span><span class="ew-run-job-text"><strong>기준 문서 확인<\/strong><span class="ew-run-api-tag">API<\/span>/);
 assert.doesNotMatch(closed,/ew-run-job-under|data-stage-values/);assert.match(actOf(rowOf(closed,'a')),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="a"/);
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a']});const open=h.row('a');
 // what is on the row itself does not change when the area opens
 const head=text=>rowOf(text,'a').replace(/ aria-(expanded|controls)="[^"]*"/g,'');assert.ok(head(closed));assert.equal(head(open),head(closed));assert.match(open,/data-stage-job="a" data-vd-item="a" data-handler="human" data-expanded="true">/);
 assert.match(open,/<div class="ew-run-job-under" id="stage-under-a"><div class="ew-vd-evidence ew-vd-job-values" id="stage-values-a"><div class="ew-vd-tool-detail" data-stage-values data-job-id="a"><section><h4>입력<\/h4><dl class="ew-vd-tool-values ew-vd-ask-values"><dt><label for="ew-stage-a-page-id">페이지 ID<\/label><\/dt><dd><input name="page-id" data-work-input[^>]* id="ew-stage-a-page-id" required placeholder="예: 123456789" type="text" value=""><\/dd><\/dl><\/section><\/div><\/div>/); assert.match(open,/도구 동작[\s\S]*<p>페이지 ID를 입력하세요\.<\/p>/);
 // under the values: one line of what is on record, then the ways on, the same two for every job: its record and its
 // own screen (2026-12-06, mock 24 revision 4: 기록 is there before a run too, 자세히 is called 작업 화면 열기)
 assert.match(open,/<\/div><\/div><p data-job-record>아직 기록이 없습니다\.<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="a" aria-expanded="false" aria-label="기준 문서 확인 기록 펼치기">기록<img[^>]*><\/button><button type="button" class="ew-text" data-action="job" data-job-id="a" aria-label="기준 문서 확인 작업 화면 열기">작업 화면 열기<\/button><div class="ew-run-flow" data-flow-number47="1\.1" data-flow-job47="a">/);
 assert.doesNotMatch(open,/아직 실행하지 않았습니다|data-stage-result|id="stage-evidence-a"/,'nothing is shown for a run that has not happened');
 // a value already saved with the run, then a value being typed over it
 h.state.run.inputs={'page-id':'111'};assert.match(h.row('a'),/id="ew-stage-a-page-id" required placeholder="예: 123456789" type="text" value="111">/);
 h.type('a','page-id','222');h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});assert.deepEqual(h.open(),[]);assert.doesNotMatch(h.row('a'),/ew-run-job-under/);h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});assert.deepEqual(h.open(),['a']);
 assert.match(h.row('a'),/type="text" value="222">/,'what is typed is kept while the area is closed and opened');
});
test('values of a job: a value from an earlier job is shown, and the job waits until that job is confirmed',()=>{
 const h=askFixture();h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['b']});let row=h.row('b');
 assert.match(row,/<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="b"[^>]* disabled data-own-disabled="true" data-run-blocked>/);assert.match(row,/<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>1\.1 기준 문서 확인 후<\/span><\/span>/);
 assert.match(row,/data-in47="id"[\s\S]*페이지 ID[\s\S]*data-node-id="a"[^>]*><span class="num47">1\.1<\/span><span class="edgeName">기준 문서 확인<\/span>[\s\S]*확정 후 입력/);assert.doesNotMatch(row,/<input/);
 // each row says its own state; the stage has not been touched yet
 assert.match(rowOf(h.body(),'a'),/data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>실행 필요<\/span>/);assert.match(stageRowOf(h.body(),'t'),/data-stage-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>0 \/ 2 완료<\/span>/);
 // run but not confirmed yet: still waiting. The server marks the job after a job that ran for another review;
 // a job that has done nothing yet has nothing to review again and stays 대기, then 실행 필요.
 Object.assign(h.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',result_revision:1,result:{items:[{id:'row-1',row:{title:'점검 기준서',id:'27182'}}],field_labels:{title:'문서 제목',id:'페이지 ID'}}});
 h.state.run.jobs.b.status='review_required';
 assert.match(h.row('b'),/<span>1\.1 기준 문서 확인 후<\/span>/);assert.doesNotMatch(h.body(),/다시 검토 필요/);
 Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}}});row=h.row('b');
 assert.match(row,/페이지 ID<\/b>[\s\S]*data-node-id="a"[^>]*><span class="num47">1\.1<\/span><span class="edgeName">기준 문서 확인<\/span>[\s\S]*<div class="sub47">자동 입력　27182<\/div>/);
 assert.match(row,/<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="b" aria-label="하위 문서 목록 조회 실행" data-mutation>/);assert.match(row,/<span>실행 필요<\/span>/);
 // once it has run, a run of the job before it does ask for another review
 h.state.run.attempts=[...(h.state.run.attempts || []),{id:'bt',job_id:'b',number:1,status:'succeeded'}];Object.assign(h.state.run.jobs.b,{attempt_id:'bt',current_attempt:'bt'});
 assert.match(h.row('b'),/<span>다시 검토 필요<\/span>/);h.state.run.attempts=h.state.run.attempts.filter(item=>item.id!=='bt');delete h.state.run.jobs.b.attempt_id;delete h.state.run.jobs.b.current_attempt;
 // before a run exists no row starts it (시작 does): neither job has a button, and what the job is given is still shown
 const before=askFixture({started:false});before.api.setSelection({...before.api.snapshot().selection,run_id:'',stage_evidence:['a','b']});
 for(const id of ['a','b']){assert.equal(actOf(rowOf(before.row(id),id)),'',id);assert.doesNotMatch(before.row(id),/data-action="stage_(?:start|execute)"|data-mutation/,id);}
 assert.match(before.row('b'),/data-in47="id"[\s\S]*페이지 ID[\s\S]*data-node-id="a"[^>]*><span class="num47">1\.1<\/span><span class="edgeName">기준 문서 확인<\/span>[\s\S]*확정 후 입력/);assert.match(rowOf(before.row('b'),'b'),/<span>대기<\/span>/);
});
test('mock 44: the open job shows results once in the diagram with the record available separately',()=>{
 const h=askFixture();h.state.run.inputs={'page-id':'27182'};h.state.run.attempts=[{id:'at',job_id:'a',number:1,status:'succeeded',finished_at:'2026-11-19T01:00:00Z'},{id:'bt',job_id:'b',number:1,status:'succeeded',finished_at:'2026-11-19T01:05:00Z'}];
 Object.assign(h.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',current_attempt:'at',result_revision:1,result:{items:[{id:'row-1',row:{title:'점검 기준서',id:'27182'}}],field_labels:{title:'문서 제목',id:'페이지 ID'}}});
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a']});let row=h.row('a');
 assert.match(row,/ew-flow-output[\s\S]*실행 결과[\s\S]*문서 제목<\/span><b>점검 기준서<\/b>[\s\S]*페이지 ID<\/span><b>27182<\/b>/);
 assert.ok(row.indexOf('ew-flow-output')>row.indexOf('ew-flow-sources'));assert.equal(row.match(/점검 기준서/g).length,1);
 // unfolded, the area holds the values and one line of the last run; 기록 under it (판정 근거 until mock 24 revision 4)
 // adds the record the product keeps, and pressed again takes the record away and leaves the job unfolded
 assert.doesNotMatch(row,/id="stage-evidence-a"/);assert.match(row,/<p data-job-record>1차 실행 · [^<]+ · 실행 완료<\/p>/);
 // the row has the thing to do now in the place of what a person does (the verdict to choose), and running it again
 // stays in the place of what the tool does, quietly (2026-12-06, mock 24 revision 4; under the row in revision 2)
 assert.match(personOf(rowOf(row,'a')),/^<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="a"[^>]*aria-label="기준 문서 확인 판정 선택"><span>판정 선택<\/span>/);assert.doesNotMatch(personOf(rowOf(row,'a')),/data-quiet/);
 assert.match(runOf(rowOf(row,'a')),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="a" aria-label="기준 문서 확인 다시 실행" data-mutation data-quiet>(?:<svg[\s\S]*?<\/svg>)?<span>다시 실행<\/span><\/button>$/);
 assert.match(row,/<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="a" aria-expanded="false" aria-label="기준 문서 확인 기록 펼치기">기록<img[^>]*><\/button><button type="button" class="ew-text" data-action="job" data-job-id="a" aria-label="기준 문서 확인 작업 화면 열기">작업 화면 열기<\/button><div class="ew-run-flow" data-flow-number47="1\.1" data-flow-job47="a">/);assert.doesNotMatch(underOf(row,'a'),/stage_execute|stage_verdict|stage_decide/,'nothing under the row runs or decides');assert.doesNotMatch(rowOf(row,'a'),/stage_evidence/,'the row itself has no record control');
 h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a'}});row=h.row('a');
 assert.match(row,/id="stage-evidence-a"/);assert.match(row,/ew-flow-output[\s\S]*점검 기준서/);
 assert.match(row,/작업 화면 열기<\/button><div class="ew-vd-evidence ew-vd-service-evidence" id="stage-evidence-a">[\s\S]*현재 실행 결과 · 1차/);assert.match(row,/class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="a" aria-expanded="true" aria-controls="stage-evidence-a" aria-label="기준 문서 확인 기록 접기"/);
 h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a'}});assert.deepEqual(h.open(),['a']);assert.deepEqual(copy(h.api.snapshot().selection.stage_record),[]);assert.match(h.row('a'),/id="stage-values-a"/);assert.doesNotMatch(h.row('a'),/id="stage-evidence-a"/);
 h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});assert.deepEqual(h.open(),[]);assert.doesNotMatch(h.row('a'),/ew-run-job-under/);
 h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a'}});assert.match(h.row('a'),/id="stage-values-a"[\s\S]*id="stage-evidence-a"/,'for a folded job the way to its record (실행 내역 보기 of the log) unfolds it with the record');
 h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});row=h.row('a');assert.match(row,/id="stage-values-a"/);assert.doesNotMatch(row,/id="stage-evidence-a"/,'unfolded again by its row: the values only');
 // a run that failed brought nothing back: no 결과, the record of the run stays
 const came=h.state.run.jobs.a;h.state.run.jobs.a={...came,status:'failed',result:{items:[],field_labels:{}}};
 assert.doesNotMatch(h.row('a'),/점검 기준서/);assert.match(h.row('a'),/ew-flow-output[\s\S]*실행 실패/);h.api.handleClick({dataset:{action:'stage_evidence',jobId:'a'}});assert.match(h.row('a'),/<h4>입력<\/h4>[\s\S]*id="stage-evidence-a"/);h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});h.api.handleClick({dataset:{action:'stage_job',jobId:'a'}});h.state.run.jobs.a=came;
 Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed',attempt_id:'at'}}});
 Object.assign(h.state.run.jobs.b,{status:'waiting_confirmation',attempt_id:'bt',current_attempt:'bt',result_revision:1,result:{items:[{id:'r1',row:{title:'주간 점검표',id:'301'}},{id:'r2',row:{title:'월간 점검표',id:'302'}}],field_labels:{title:'문서 제목',id:'페이지 ID'}}});
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['b']});row=h.row('b');
 assert.match(row,/ew-flow-output[\s\S]*<strong>2건<\/strong>[\s\S]*<b>주간 점검표<\/b>[\s\S]*<b>301<\/b>[\s\S]*월간 점검표 · 302[\s\S]*ew-flow-data[\s\S]*결과 2건 보기/);
 // the list is confirmed from its row
 assert.equal(personOf(rowOf(row,'b')),'<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_confirm_list" data-job-id="b" data-mutation aria-label="하위 문서 목록 조회 목록 확정">목록 확정</button></span>');assert.match(runOf(rowOf(row,'b')),/aria-label="하위 문서 목록 조회 다시 실행" data-mutation data-quiet>/,'the list to confirm is the thing to do, so running again is quiet');
 h.state.run.jobs.b.result_stale=true;assert.doesNotMatch(h.row('b'),/stage_confirm_list/);
});
// 2026-12-01 (mock 24 revision 2): before a round no row has a button, so nothing on a row could save a value typed
// under it: the field is shown but waits. 시작 starts the round, the first stage unfolds and the job that asks for a
// value opens with its field ready; one press of 실행 then saves what was typed and runs the job.
test('values of a job: before a run the field waits for 시작; then one press of 실행 saves what was typed and runs the job, with no window',async()=>{
 const h=askFixture({started:false});let dialogs=0;h.setDialog(()=>{dialogs++;return Promise.resolve(true);});
 h.setReply(call=>{if(call.body?.action==='start_run'){h.state.run={...h.run,inputs:call.body.inputs};return {ok:true,run:{id:'r'}};}if(call.body?.action==='save_inputs'){h.state.run.inputs=call.body.inputs;h.state.run.revision=9;}if(call.body?.action==='execute_job')Object.assign(h.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',result_revision:1});return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 h.api.setSelection({...h.api.snapshot().selection,run_id:'',stage_open:['t'],stage_evidence:['a']});
 const field=()=>h.row('a').match(/<input name="page-id"[^>]*>/)[0],act=()=>actOf(rowOf(h.row('a'),'a'));
 assert.match(field(),/ id="ew-stage-a-page-id" required disabled placeholder="예: 123456789"/);assert.equal(act(),'');assert.doesNotMatch(h.body(),/data-action="stage_(?:start|execute)"|data-mutation/);
 await h.api.handleClick({dataset:{action:'overview_start'}});
 assert.equal(dialogs,0);assert.deepEqual(h.sent('start_run','save_inputs','execute_job').map(body=>body.action),['start_run']);assert.deepEqual(h.sent('start_run')[0].inputs,{});
 assert.equal(h.api.snapshot().selection.run_id,'r');assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t']);assert.deepEqual(h.open(),['a'],'the job that asks for a value is open');
 assert.doesNotMatch(field(),/disabled/);assert.match(act(),/^<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="a" aria-label="기준 문서 확인 실행" data-mutation>/);
 h.type('a','page-id','123456789');
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.equal(dialogs,0);assert.deepEqual(h.sent('start_run','save_inputs','execute_job').map(body=>body.action),['start_run','save_inputs','execute_job']);
 assert.deepEqual(h.sent('save_inputs')[0].inputs,{'page-id':'123456789'});assert.deepEqual({run:h.sent('execute_job')[0].run_id,job:h.sent('execute_job')[0].job_id,revision:h.sent('execute_job')[0].expected_revision},{run:'r',job:'a',revision:9});
 assert.deepEqual(h.open(),['a'],'the job stays open to show what came back');assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t']);
});
test('values of a job: 실행 without the value runs nothing and says so at the field; a refusal of the server lands there too',async()=>{
 const h=askFixture();await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.deepEqual(h.sent('start_run','save_inputs','execute_job'),[]);assert.deepEqual(h.open(),['a'],'a closed job opens');
 assert.match(h.row('a'),/id="ew-stage-a-page-id" aria-invalid="true" aria-describedby="ew-stage-a-page-id-error" required placeholder="예: 123456789" type="text" value=""><small class="ew-vd-ask-error" id="ew-stage-a-page-id-error" role="alert">값을 넣어 주세요<\/small>/);
 const drawn=h.renders.length;h.type('a','page-id','기준 문서');
 assert.equal(h.renders.length,drawn,'the field being typed in is not redrawn');assert.deepEqual(h.unmarked,['aria-invalid','aria-describedby'],'the mark is taken off the field in place');assert.doesNotMatch(h.row('a'),/aria-invalid|ew-vd-ask-error/,'and it does not come back with the next drawing');
 h.setReply(call=>call.body?.action==='execute_job'?{httpError:true,status:400,error:{code:'invalid_inputs',message:'page-id: 숫자만 입력해 주세요.'}}:call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9});
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.deepEqual(h.sent('save_inputs','execute_job').map(body=>body.action),['save_inputs','execute_job']);assert.deepEqual(h.sent('save_inputs')[0].inputs,{'page-id':'기준 문서'});
 assert.match(h.row('a'),/<small class="ew-vd-ask-error" id="ew-stage-a-page-id-error" role="alert">숫자만 입력해 주세요\.<\/small>/);assert.equal(h.api.snapshot().error,'','what the field says is not repeated above the screen');
});
test('values of a job: a person\'s answer carries the values typed under the row, and a missing value stops it at the field',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'펌프 상태 기록',mode:'human',result_block:'human_confirm',inputs:[{id:'pressure',name:'압력',type:'number',scope:'run',required:true,unit:'bar',example:'3.2'},{id:'memo',name:'비고',type:'text',scope:'run'}]};
 h.state.run.jobs.c={status:'ready',can_decide:true,can_execute:true};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['c']});
 const open=h.row('c');
 assert.match(open,/<dt><label for="ew-stage-c-pressure">압력<\/label><\/dt><dd><input name="pressure" data-work-input[^>]* id="ew-stage-c-pressure" required placeholder="예: 3\.2" type="number" step="any" value=""><span class="ew-unit">bar<\/span><\/dd><dt><label for="ew-stage-c-memo">비고<\/label><\/dt><dd><input name="memo"[^>]* type="text" value=""><\/dd>/);
 assert.match(actOf(rowOf(open,'c')),/^<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_decide" data-job-id="c"/,'the row keeps its one-click answer');
 assert.doesNotMatch(open,/id="stage-evidence-c"/,'the record of answers is opened by 기록 (판정 기록 until mock 24 revision 4)');assert.match(open,/class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="c" aria-expanded="false" aria-label="펌프 상태 기록 기록 펼치기"/);
 h.api.handleClick({dataset:{action:'stage_evidence',jobId:'c'}});assert.ok(h.row('c').indexOf('id="stage-values-c"')<h.row('c').indexOf('id="stage-evidence-c"'),'the values come before the record of answers');
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'completed'}});
 assert.deepEqual(h.sent('save_inputs','human_confirm'),[]);assert.match(h.row('c'),/id="ew-stage-c-pressure" aria-invalid="true"[^>]*><span class="ew-unit">bar<\/span><small class="ew-vd-ask-error"[^>]*>값을 넣어 주세요<\/small>/);assert.doesNotMatch(h.row('c'),/id="ew-stage-c-memo" aria-invalid/);
 h.type('c','pressure','3.1','number');h.type('c','memo','이상 없음');
 h.setReply(call=>{if(call.body?.action==='save_inputs'){h.state.run.inputs=call.body.inputs;h.state.run.revision=9;}if(call.body?.action==='human_confirm')Object.assign(h.state.run.jobs.c,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}}});return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'completed'}});
 assert.deepEqual(h.sent('save_inputs','human_confirm').map(body=>body.action),['save_inputs','human_confirm']);assert.deepEqual(h.sent('save_inputs')[0].inputs,{pressure:3.1,memo:'이상 없음'});assert.equal(h.sent('human_confirm')[0].expected_revision,9);
 assert.deepEqual(h.open(),['a'],'the answered job closes and the next job that asks for a value opens');assert.deepEqual(copy(h.api.snapshot().selection.stage_record),[],'its record goes with it');
 // before a run a person's fields wait for 시작 as the answer does
 const before=askFixture({started:false});before.state.workflow.published.nodes.c=nodes.c;before.api.setSelection({...before.api.snapshot().selection,run_id:'',stage_evidence:['c']});
 assert.match(before.row('c'),/id="ew-stage-c-pressure" required disabled placeholder/);assert.equal(actOf(rowOf(before.row('c'),'c')),'');
});
// 2026-12-01 (mock 24 revision 2): a stage is entered from another screen (the run's details name it) or by 다음 단계
// (이어서 하기 since revision 4);
// a press on a stage's own row only folds and unfolds it. The name of a job no longer goes to the job screen: that
// way is 작업 화면 열기 under the unfolded job (자세히 until revision 4).
test('values of a job: a stage opened from another screen opens the job that asks for a value; a job with nothing to show keeps the way to the job screen',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.plain={id:'plain',type:'j',parent:'t',name:'도구만 실행',mode:'tool',result_block:'values',human_confirmation:false,tool_reference:{tool_id:'native',function:'read',content_hash:'synthetic'}};h.state.run.jobs.plain={status:'ready',can_execute:true};
 h.api.setSelection({...h.api.snapshot().selection,stage_id:'',stage_open:[],stage_evidence:[],tab:'run_details'});
 await h.api.handleClick({dataset:{action:'stage_open',nodeId:'t'}});assert.deepEqual(h.open(),['a']);assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t']);assert.equal(h.api.snapshot().selection.tab,'overview');
 // folded, a job without values has its row only; unfolded, the way to its own screen
 assert.doesNotMatch(h.row('plain'),/data-action="job"|ew-run-job-under/);assert.match(rowOf(h.row('plain'),'plain'),/data-action="stage_job" data-job-id="plain" aria-expanded="false">/);
 await h.api.handleClick({dataset:{action:'stage_job',jobId:'plain'}});assert.deepEqual(h.open(),['a','plain'],'the job that was open stays open');
 assert.match(h.row('plain'),/<div class="ew-run-job-under" id="stage-under-plain"><p data-job-record>아직 기록이 없습니다\.<\/p><button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="plain" aria-expanded="false" aria-label="도구만 실행 기록 펼치기">기록<img[^>]*><\/button><button type="button" class="ew-text" data-action="job" data-job-id="plain" aria-label="도구만 실행 작업 화면 열기">작업 화면 열기<\/button><\/div>/);assert.doesNotMatch(h.row('plain'),/data-stage-values/);
 // a job that is done is not reopened; the next one that asks or is given a value is
 Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}},result:{items:[{id:'r',row:{id:'27182'}}],field_labels:{id:'페이지 ID'}}});
 h.api.setSelection({...h.api.snapshot().selection,stage_open:[],stage_evidence:[]});await h.api.handleClick({dataset:{action:'stage_open',nodeId:'t'}});assert.deepEqual(h.open(),['b']);
 // a press on the stage's own row folds and unfolds it and opens no job by itself
 h.api.setSelection({...h.api.snapshot().selection,stage_open:[],stage_evidence:[]});await h.api.handleClick({dataset:{action:'stage_toggle',nodeId:'t'}});assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t']);assert.deepEqual(h.open(),[]);
 // a stage where nothing is asked opens nothing
 const quiet=stageRuntimeFixture();quiet.api.setSelection({...quiet.api.snapshot().selection,stage_id:'',stage_open:[],stage_evidence:[]});await quiet.api.handleClick({dataset:{action:'stage_open',nodeId:'t'}});assert.deepEqual(copy(many(quiet.api.snapshot().selection.stage_evidence)),[]);assert.deepEqual(copy(quiet.api.snapshot().selection.stage_open),['t']);
});
test('values of a job: the procedure starts directly and its API asks even if a legacy field shares its ID',async()=>{
 const h=askFixture({started:false}),definition=h.state.workflow.published;
 let dialogs=0;h.setDialog(()=>{dialogs++;return Promise.resolve(false);});h.api.setSelection({...h.api.snapshot().selection,run_id:''});
 h.setReply(call=>{if(call.body?.action==='start_run'){h.state.run={...h.run};return {ok:true,run:{id:'r'}};}return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true};});
 await h.api.handleClick({dataset:{action:'overview_start'}});
 assert.equal(dialogs,0);assert.equal(h.sent('start_run').length,1);assert.deepEqual(h.sent('start_run')[0].inputs,{});assert.deepEqual(h.open(),['a'],'after starting, the job that asks for a value is open');assert.deepEqual(copy(h.api.snapshot().selection.stage_open),['t']);
 definition.nodes.p.inputs=[{id:'target',name:'점검 대상',type:'text',scope:'run'},{id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true,example:'123456789'}];
 assert.equal(html('workStageAskFields(definition.nodes.a,definition).map(field=>field.id).join()',{definition}),'page-id');
 for(const state of [{...h.state,run:null},h.state])assert.match(jobOf(tree(state,{stage_evidence:['a']}),'a'),/data-stage-values/);
 definition.nodes.b.inputs=[{id:'project',name:'프로젝트',type:'single',scope:'run',options_source:'tool'},{id:'status',name:'상태',type:'single',scope:'run',options:['열림'],depends_on:['project']},{id:'shape',name:'조건',type:'text',scope:'run',authored_schema:{type:'string'}},{id:'limit',name:'건수',type:'number',scope:'run'},{id:'site',name:'공장 값',type:'text',scope:'workflow'}];
 assert.equal(html('workStageAskFields(definition.nodes.b,definition).map(field=>field.id).join()',{definition}),'limit');
});
test('values of a job: a list is confirmed from its row as it came back, with the reason the product asks for',async()=>{
 const h=askFixture();Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}}});
 Object.assign(h.state.run.jobs.b,{status:'waiting_confirmation',attempt_id:'bt',current_attempt:'bt',result_revision:2,result:{items:[{id:'r1',title:'주간 점검표',row:{title:'주간 점검표',id:'301'},required:false},{id:'r2',title:'월간 점검표',row:{title:'월간 점검표',id:'302'},required:false}]}});
 const asked=[];h.context.document.querySelector=selector=>selector==='#ees-list-confirm-reason'?{addEventListener:(kind,fn)=>fn({target:{value:'두 건 확인'}})}:{};
 h.setDialog(options=>{asked.push(options);return Promise.resolve(true);});
 await h.api.handleClick({dataset:{action:'stage_confirm_list',jobId:'b'}});
 assert.equal(asked.length,1);assert.equal(asked[0].confirmLabel,'목록 확정');
 const sent=h.sent('confirm_list');assert.equal(sent.length,1);assert.deepEqual({job:sent[0].job_id,attempt:sent[0].attempt_id,revision:sent[0].result_revision,reason:sent[0].reason,ids:sent[0].items.map(item=>item.id)},{job:'b',attempt:'bt',revision:2,reason:'두 건 확인',ids:['r1','r2']});
 assert.equal(h.api.snapshot().selection.job_id,'','the stage screen stays');
 // as with an answer, the confirmed job closes; here nothing else asks for a value
 Object.assign(h.state.run.jobs.b,{status:'waiting_confirmation'});h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['b']});
 h.setReply(call=>{if(call.body?.action==='confirm_list')Object.assign(h.state.run.jobs.b,{status:'completed'});return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true};});
 await h.api.handleClick({dataset:{action:'stage_confirm_list',jobId:'b'}});
 assert.equal(h.sent('confirm_list').length,2);assert.deepEqual(h.open(),[]);
});
// ---- Defects an independent review found in the first implementation (2026-11-19). Each failed before its fix. ----
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
const replies=(h,change=()=>{})=>h.setReply(call=>{const answer=change(call);return answer || (call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9});});
// 2026-12-01 (design mock 24 revision 2): before a round only the card of a written tool starts one from its own
// button. An ordinary job has no button then, and the action does nothing for it.
test('a written tool opens only its own argument form, with defaults and previously saved values',async()=>{
 const fields=[{id:'text',type:'text',required:true,authored_schema:{type:'string'},default:'기본 검색어'},{id:'choice',type:'multi',required:true,authored_schema:{type:'array',items:{type:'integer',enum:[0,2]}},options:[{value:0,label:'영점'},{value:2,label:'둘'}],default:[0]},{id:'number',type:'number',authored_schema:{type:'number'},default:0},{id:'bool',type:'boolean',authored_schema:{type:'boolean'},default:false},{id:'nullable',type:'text',authored_schema:{anyOf:[{type:'string'},{type:'null'}]},default:null},{id:'legacy',type:'text',default:'legacy-default'}];
 async function render(saved){
  const started=Object.keys(saved).length>0,h=askFixture({started});
  const definition=started?h.state.run.definition:h.state.workflow.published,node=definition.nodes.a;
  node.shared_tool_id='writer';node.inputs=[...fields,{id:'another',type:'text',required:true,authored_schema:{type:'string'}}];delete node.api_binding;
  h.state.operations.shared_tools=[{id:'writer',source:'authored',state:'available',can_use:true}];
  if(started)h.state.run.inputs=saved;
  let markup;h.setDialog(options=>{markup=options.html;return Promise.resolve(false);});
  h.context.document.querySelector=selector=>selector==='#ees-job-arguments'?{addEventListener(){}}:null;
  await h.api.handleClick({dataset:{action:started?'stage_execute':'stage_start',jobId:'a'}});
  assert.deepEqual(h.sent('start_run','save_inputs','execute_job'),[]);return markup;
 }
 const fresh=await render({});assert.match(fresh,/value="기본 검색어"/);assert.match(fresh,/value="0" selected>영점/);assert.match(fresh,/id="ew-job-argument-number"[^>]*value="0"/);assert.match(fresh,/value="false" selected/);assert.match(fresh,/data-authored-null-for="nullable"[^>]* checked/);assert.doesNotMatch(fresh,/value="legacy-default"/);
 const resumed=await render({text:'',choice:[],number:2,bool:true});assert.doesNotMatch(resumed,/value="기본 검색어"|value="0" selected>영점/);assert.match(resumed,/id="ew-job-argument-number"[^>]*value="2"/);assert.match(resumed,/value="true" selected/);
});
test('values of a job (review): 실행 before a round never runs the job in a round that is already open',async()=>{
 const h=askFixture({started:false}),existing={...h.run,id:'r-other',inputs:{'page-id':'999'}};
 await h.api.handleClick({dataset:{action:'stage_start',jobId:'a'}});
 assert.deepEqual(h.sent('start_run','save_inputs','execute_job'),[],'an ordinary job starts nothing from its row before a round');
 assert.equal(h.api.snapshot().state.run,undefined);
 h.state.workflow.published.nodes.a.shared_tool_id='written';h.state.operations={...(h.state.operations || {}),shared_tools:[{id:'written',source:'authored',name:'문서 조회',version:1,state:'available',can_use:true}]};h.api.setState(h.state);
 h.state.runs=[{id:'r-other',workflow_id:'w',status:'open',factory_id:''}];
 h.api.setSelection({...h.api.snapshot().selection,run_id:'',stage_evidence:['a']});
 h.setReply(call=>{if(call.url.startsWith('/api/ees-work/workspace?'))return new URL('http://x'+call.url).searchParams.get('run_id')==='r-other'?{...h.state,run:existing}:h.state;return call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true,revision:9};});
 h.type('a','page-id','123');
 await h.api.handleClick({dataset:{action:'stage_start',jobId:'a'}});
 assert.deepEqual(h.sent('start_run','save_inputs','execute_job','execute_scope'),[],'a previous round must be opened explicitly');
 assert.equal(h.api.snapshot().selection.run_id,'');assert.ok(!h.api.snapshot().state.run);
 assert.ok(!h.calls.some(call=>call.url.includes('run_id=r-other')));
});
test('mock 41: a concurrent start conflict never submits entered arguments to the other round',async()=>{
 const h=askFixture({started:false});
 h.state.workflow.published.nodes.a.shared_tool_id='written';
 h.state.operations.shared_tools=[{id:'written',source:'authored',name:'문서 조회',version:1,state:'available',can_use:true}];
 h.api.setSelection({run_id:'',stage_evidence:['a']});h.type('a','page-id','123');
 h.setReply(call=>{
  if(call.body?.action==='start_run'){
   h.state.runs=[{id:'concurrent',workflow_id:'w',factory_id:'',status:'open'}];
   return {ok:false,httpError:true,status:409,error:{code:'system_run_active',message:'이미 진행 중입니다.'}};
  }
  return call.url.includes('workspace?')?h.state:{ok:true};
 });
 await h.api.handleClick({dataset:{action:'stage_start',jobId:'a'}});
 assert.deepEqual(h.sent('start_run','save_inputs','execute_job','execute_scope').map(body=>body.action),['start_run']);
 assert.equal(h.api.snapshot().selection.run_id,'');assert.ok(!h.calls.some(call=>call.url.includes('run_id=concurrent')));
 assert.ok(h.calls.some(call=>call.url.includes('workspace?')));
 assert.match(drawnPanel(h).draw(),/진행 중 1건/);
});
test('values of a job (review): a tick carries the values typed under its row, and a missing value stops the tick',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'펌프 점검',mode:'human',result_block:'checklist',confirmation_items:[{id:'pump',name:'누수 없음'},{id:'valve',name:'밸브 닫힘'}],inputs:[{id:'pressure',name:'압력',type:'number',scope:'run',required:true}]};
 h.state.run.jobs.c={status:'ready',can_decide:true,can_execute:true};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['c']});replies(h,call=>{if(call.body?.action==='save_inputs')h.state.run.inputs=call.body.inputs;});
 const tick=item=>h.api.handleEvent({type:'change',target:{checked:true,dataset:{jobId:'c',itemId:item},matches:selector=>selector==='[data-stage-check]',closest:selector=>selector==='[data-ees-work]'?{}:null}});
 tick('pump');await settle();
 assert.deepEqual(h.sent('save_inputs','human_confirm'),[]);assert.match(h.row('c'),/id="ew-stage-c-pressure" aria-invalid="true"/);
 h.type('c','pressure','3.1','number');tick('pump');await settle();
 assert.deepEqual(h.sent('save_inputs','human_confirm').map(body=>body.action+(body.item_id?':'+body.item_id:'')),['save_inputs','human_confirm:pump']);assert.deepEqual(h.sent('save_inputs')[0].inputs,{pressure:3.1});
});
test('values of a job (review): an answered job whose value changes is answered again, also with the same answer',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'펌프 상태 기록',mode:'human',result_block:'human_confirm',inputs:[{id:'pressure',name:'압력',type:'number',scope:'run',required:true}]};
 h.state.run.inputs={pressure:3.1};h.state.run.attempts=[{id:'c1',job_id:'c',number:1,status:'succeeded'}];
 h.state.run.jobs.c={status:'completed',can_decide:true,can_execute:true,attempt_id:'c1',current_attempt:'c1',result_revision:1,decisions:{job:{item_id:'job',verdict:'completed',result_revision:1,attempt_id:'c1',actor_id:'actor'}}};
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['c']});
 replies(h,call=>{if(call.body?.action==='save_inputs'){h.state.run.inputs=call.body.inputs;h.state.run.jobs.c.status='review_required';}if(call.body?.action==='human_confirm')h.state.run.jobs.c.status='completed';});
 h.type('c','pressure','4.2','number');
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'completed'}});
 assert.deepEqual(h.sent('save_inputs','human_confirm').map(body=>body.action),['save_inputs','human_confirm'],'the changed value is not left waiting for a review nobody can give');assert.equal(h.state.run.jobs.c.status,'completed');
 // with nothing changed, the same answer again is still nothing to do
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'completed'}});assert.equal(h.sent('human_confirm').length,1);
});
test('values of a job (review): a held Enter does one thing',async()=>{
 const h=askFixture();h.state.run.inputs={'page-id':'111'};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a']});replies(h);
 h.typed.a={'page-id':{value:'111',dataset:{inputType:'text'}}};
 const control={dataset:{action:'stage_execute',jobId:'a'},disabled:false},rowElement={querySelector:selector=>selector==='[data-action="stage_execute"]'?control:null};
 const press=repeat=>{const field=h.target('a','page-id','111'),base=field.closest,panel=h.panelOf('a');field.closest=selector=>selector==='[data-stage-job]'?rowElement:selector==='[data-mutation]'?null:selector==='[data-stage-values]'?{...panel,querySelectorAll:inner=>inner.startsWith('input[data-work-input]')?[field]:panel.querySelectorAll(inner)}:base(selector);return {type:'keydown',key:'Enter',repeat,isComposing:false,keyCode:13,target:field,preventDefault(){},stopImmediatePropagation(){}};};
 for(const repeat of [false,true,true]){h.api.handleEvent(press(repeat));await settle();}
 assert.equal(h.sent('execute_job').length,1);
});
test('values of a job (review): what is typed is saved and shown for the job that is acted on',async()=>{
 // a refusal about a value two jobs ask for is shown at the job that ran, not at the last job that asks for it
 let h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'둘째 조회',mode:'tool',result_block:'values',human_confirmation:false,api_binding:{operation_id:'page',version:1,inputs:{id:{input:'page-id'}},outputs:['title']},inputs:[{id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true}]};
 h.state.run.jobs.c={status:'ready',can_execute:true};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a']});h.type('a','page-id','abc');
 replies(h,call=>call.body?.action==='execute_job'?{httpError:true,status:400,error:{code:'invalid_inputs',message:'page-id: 숫자만 입력해 주세요.'}}:null);
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});assert.deepEqual(h.open(),['a']);assert.match(h.row('a'),/<small class="ew-vd-ask-error" id="ew-stage-a-page-id-error" role="alert">숫자만 입력해 주세요\.<\/small>/);assert.doesNotMatch(h.row('c'),/ew-vd-ask-error|ew-run-job-under/);
 // a value typed under another job waits for that job: running this one does not save it over a newer saved value
 h=askFixture();nodes=h.state.run.definition.nodes;
 nodes.q={id:'q',type:'j',parent:'t',name:'메모 확인',mode:'human',result_block:'human_confirm',inputs:[{id:'lot',name:'LOT',type:'text',scope:'run'}]};h.state.run.jobs.q={status:'ready',can_execute:true,can_decide:true};
 h.state.run.inputs={'page-id':'111'};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['q']});h.type('q','lot','OLD-TYPED');
 h.state.run.inputs={'page-id':'111',lot:'NEWER-SAVED'};replies(h);
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.deepEqual(h.sent('save_inputs'),[]);assert.equal(h.sent('execute_job').length,1);
 // a job whose row has nothing that would save a value does not ask for it there: the start form does, as before
 const definition={nodes:{p:{id:'p',type:'p'},t:{id:'t',type:'t',parent:'p'},
  request:{id:'request',type:'j',parent:'t',mode:'tool',result_block:'change_request',inputs:[{id:'lot',name:'LOT',type:'text',scope:'run'}]},
  verdicts:{id:'verdicts',type:'j',parent:'t',mode:'human',result_block:'item_verdict',inputs:[{id:'basis',name:'기준',type:'text',scope:'run'}]},
  shape:{id:'shape',type:'j',parent:'t',mode:'tool',result_block:'values',inputs:[{id:'filter',name:'조건',type:'json_object',scope:'run'},{id:'count',name:'건수',type:'number',scope:'run'}]}}};
 assert.equal(html('["request","verdicts","shape"].map(id=>workStageAskFields(definition.nodes[id],definition).map(field=>field.id).join("+")).join()',{definition}),',,count');
});
test('values of a job (review): a value typed before a round belongs to the place that round would start in',async()=>{
 const h=askFixture({started:false});h.state.workflow.published.execution_scope='factory';h.state.factories=[{id:'F1',name:'1공장'},{id:'F2',name:'2공장'}];
 h.api.setSelection({...h.api.snapshot().selection,run_id:'',factory_id:'F1',stage_evidence:['a']});h.type('a','page-id','F1-ONLY');
 h.setReply(call=>{if(call.body?.action==='start_run'){h.state.run={...h.run,factory_id:call.body.factory_id,inputs:call.body.inputs};return {ok:true,run:{id:'r'}};}return call.url.startsWith('/api/ees-work/workspace?')?h.state:call.url.startsWith('/api/ees-work/operations?')?{}:{ok:true};});
 await h.api.select({factory_id:'F2',stage_id:'',tab:'overview'});
 await h.api.handleClick({dataset:{action:'overview_start'}});
 assert.deepEqual(h.sent('start_run').map(body=>({factory:body.factory_id,inputs:body.inputs})),[{factory:'F2',inputs:{}}]);
});
test('values of a job (review): only the rows a list hands over count as the value a job is given',()=>{
 const h=askFixture();Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}},result:{items:[{id:'r1',selected:false,row:{id:'1'}},{id:'r2',row:{id:'27182'}}],field_labels:{id:'페이지 ID'}}});
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['b']});
 assert.match(h.row('b'),/페이지 ID<\/b>[\s\S]*2건 중 1건 확정[\s\S]*data-node-id="a"[^>]*><span class="num47">1\.1<\/span><span class="edgeName">기준 문서 확인<\/span>[\s\S]*<div class="sub47">자동 입력　27182<\/div>/);
});
// ---- A second review, of the fixes above (2026-11-19). Each failed before its fix. ----
test('values of a job (second review): a field is open only while something on its row can save it',()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes,field=(row,name)=>row.match(new RegExp('<input name="'+name+'"[^>]*>'))?.[0] || '';
 nodes.c={id:'c',type:'j',parent:'t',name:'펌프 점검',mode:'human',result_block:'checklist',confirmation_items:[{id:'pump',name:'누수 없음'}],inputs:[{id:'pressure',name:'압력',type:'number',scope:'run'}]};
 nodes.d={id:'d',type:'j',parent:'t',name:'외관 확인',mode:'human',result_block:'human_confirm',inputs:[{id:'memo',name:'비고',type:'text',scope:'run'}]};
 h.state.run.jobs.c={status:'completed',can_decide:true,can_execute:true,attempt_id:'ct',current_attempt:'ct',decisions:{pump:{item_id:'pump',verdict:'completed',actor_id:'actor'}}};
 h.state.run.jobs.d={status:'ready',can_decide:false,can_execute:true};
 const open=id=>{h.api.setSelection({...h.api.snapshot().selection,stage_evidence:id});return h.row(id);};
 // every item ticked: no tick and no answer is left on the row, so nothing would save the field
 assert.match(field(open('c'),'pressure'),/ disabled/);
 // a person who may not answer the job
 assert.match(field(open('d'),'memo'),/ disabled/);
 // a tool job that may not run now
 h.state.run.jobs.a.can_execute=false;assert.match(field(open('a'),'page-id'),/ disabled/);h.state.run.jobs.a.can_execute=true;
 // still open: a tick to make, an answer to give, a run that is waiting for an earlier job's value
 h.state.run.jobs.c={status:'ready',can_decide:true,can_execute:true};assert.doesNotMatch(field(open('c'),'pressure'),/ disabled/);
 h.state.run.jobs.d.can_decide=true;assert.doesNotMatch(field(open('d'),'memo'),/ disabled/);
 nodes.b.inputs=[{id:'limit',name:'건수',type:'number',scope:'run'}];assert.match(open('b'),/<span>1\.1 기준 문서 확인 후<\/span>/);assert.doesNotMatch(field(open('b'),'limit'),/ disabled/);
 // 2026-12-01 (mock 24 revision 2): before a round no row has a button, so no field of the screen is open: a tool's,
 // a person's and a check list's alike. They open when 시작 has made the round.
 const before=askFixture({started:false}),published=before.state.workflow.published.nodes;Object.assign(published,{c:{...nodes.c},d:{...nodes.d}});published.b.inputs=nodes.b.inputs;
 before.api.setSelection({...before.api.snapshot().selection,run_id:'',stage_evidence:['a','b','c','d']});
 for(const [id,name] of [['a','page-id'],['b','limit'],['c','pressure'],['d','memo']]){assert.match(field(before.row(id),name),/ disabled/,id);assert.equal(actOf(rowOf(before.row(id),id)),'',id);}
 assert.doesNotMatch(before.body(),/data-mutation/);
});
test('values of a job (second review): changed values with the answer someone else gave are sent as a new answer',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'펌프 상태 기록',mode:'human',result_block:'human_confirm',inputs:[{id:'pressure',name:'압력',type:'number',scope:'run'}]};
 h.state.run.inputs={pressure:3.1};h.state.run.attempts=[{id:'c1',job_id:'c',number:1,status:'succeeded',actor_id:'other'}];
 // another person answered 미흡; saving a value does not mark that answer for review
 h.state.run.jobs.c={status:'failed',can_decide:true,can_execute:true,attempt_id:'c1',current_attempt:'c1',result_revision:1,decisions:{job:{item_id:'job',verdict:'failed',result_revision:1,attempt_id:'c1',actor_id:'other'}}};
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['c']});
 replies(h,call=>{if(call.body?.action==='save_inputs')h.state.run.inputs=call.body.inputs;});
 h.type('c','pressure','2.4','number');
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'failed'}});
 assert.deepEqual(h.sent('save_inputs','human_confirm').map(body=>body.action+(body.verdict?':'+body.verdict:'')),['save_inputs','human_confirm:failed']);
 // with nothing changed, the same answer is still nothing to do
 await h.api.handleClick({dataset:{action:'stage_decide',jobId:'c',verdict:'failed'}});assert.equal(h.sent('human_confirm').length,1);
});
test('values of a job (second review): running a stage saves the values of the jobs it runs, not a person\'s',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.c={id:'c',type:'j',parent:'t',name:'외관 확인',mode:'human',result_block:'human_confirm',inputs:[{id:'memo',name:'비고',type:'text',scope:'run'}]};
 h.state.run.jobs.c={status:'completed',can_decide:true,can_execute:true,decisions:{job:{item_id:'job',verdict:'completed'}}};
 h.type('a','page-id','27182');h.type('c','memo','고쳐 둔 메모');replies(h);
 await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t'}});
 assert.deepEqual(h.sent('save_inputs').map(body=>body.inputs),[{'page-id':'27182'}],'the answered person job is not sent back for review by a stage run');
 assert.equal(h.sent('execute_scope').length,1);
});
// 2026-12-07 (automated review of PR #162): since several rows can be open, a value two jobs ask together has a field
// under each of them. Typed under one row, the field under the other kept the old value, and reading that row put the
// old value back: the stage ran with it and nothing was saved.
test('values of a job (review of PR #162): a value two open jobs ask together shows under both what was typed, and the stage or the other job runs with it',async()=>{
 const shared={id:'page-id',name:'페이지 ID',type:'text',scope:'run',required:true,example:'123456789'};
 const start=()=>{
  const h=askFixture(),nodes=h.state.run.definition.nodes;
  nodes.a.inputs=[shared];
  // the server allows one input ID in two jobs when the two definitions are the same
  nodes.c={id:'c',type:'j',parent:'t',name:'같은 문서 다시 조회',mode:'tool',result_block:'human_confirm',human_confirmation:true,api_binding:{operation_id:'page',version:1,inputs:{id:{input:'page-id'}},outputs:['title','id']},inputs:[shared]};
  h.state.run.jobs.c={status:'ready',can_execute:true,can_decide:true};h.state.run.inputs={'page-id':'OLD'};
  // one field under each open row; as on the screen, a field keeps its value until someone or something changes it
  const field=()=>({name:'page-id',value:'OLD',type:'text',disabled:false,dataset:{inputType:'text'},getAttribute:()=>null,removeAttribute(){},focus(){}}),fields={a:field(),c:field()};
  const panelOf=job=>({dataset:{jobId:job},querySelectorAll:selector=>selector==='[data-work-input]'?[fields[job]]:[]});
  h.context.window.__eesSourceShellV1.hosts=()=>({panel:{isConnected:true,addEventListener(){},removeEventListener(){},querySelectorAll:selector=>selector==='[data-stage-values]'?Object.keys(fields).map(panelOf):[],querySelector:()=>null}});
  const type=(job,value)=>{fields[job].value=value;h.api.handleEvent({type:'input',target:Object.assign(fields[job],{matches:selector=>selector==='[data-work-input]'||selector==='input[data-work-input]',closest:selector=>selector==='[data-stage-values]'?panelOf(job):selector==='[data-ees-work]'?{}:null})});};
  h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a','c']});
  replies(h,call=>{if(call.body?.action==='save_inputs')h.state.run.inputs=call.body.inputs;});
  return {h,fields,type};
 };
 // typed under the row that was opened first, then the whole stage: the row read last is the one not typed in
 let {h,fields,type}=start();
 type('a','NEW');assert.equal(fields.c.value,'NEW','the field under the other open row shows what was typed');
 await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t'}});
 assert.deepEqual(h.sent('save_inputs').map(body=>body.inputs),[{'page-id':'NEW'}],'the stage runs with the typed value');assert.equal(h.sent('execute_scope').length,1);
 // typed under one row, then 실행 of the other row that asks the same value
 ({h,fields,type}=start());
 type('a','NEW');await h.api.handleClick({dataset:{action:'stage_execute',jobId:'c'}});
 assert.deepEqual(h.sent('save_inputs').map(body=>body.inputs),[{'page-id':'NEW'}],'the other job runs with the typed value');assert.deepEqual(h.sent('execute_job').map(body=>body.job_id),['c']);
 // typed under the row that was opened last: the same value, the other way round
 ({h,fields,type}=start());
 type('c','NEW');assert.equal(fields.a.value,'NEW');
 await h.api.handleClick({dataset:{action:'execute_scope',nodeId:'t'}});
 assert.deepEqual(h.sent('save_inputs').map(body=>body.inputs),[{'page-id':'NEW'}]);
});
test('values of a job (second review): a job directly under the procedure owns its own question',()=>{
 const definition={nodes:{p:{id:'p',type:'p'},t:{id:'t',type:'t',parent:'p'},
  loose:{id:'loose',type:'j',parent:'p',mode:'human',result_block:'human_confirm',inputs:[{id:'note',name:'메모',type:'text',scope:'run'}]},
  staged:{id:'staged',type:'j',parent:'t',mode:'human',result_block:'human_confirm',inputs:[{id:'lot',name:'LOT',type:'text',scope:'run'}]}}};
 assert.equal(html('workJobInputFields(definition.nodes.loose,definition).map(field=>field.id).join()',{definition}),'note');
});
// ---- The PR's automated review (Codex, PR #153, 2026-11-19). Each failed before its fix. ----
test('values of a job (PR review): a tool result is not confirmed or answered while its values were changed under the row',async()=>{
 const h=askFixture(),nodes=h.state.run.definition.nodes;
 nodes.b.inputs=[{id:'limit',name:'표시할 문서 수',type:'number',scope:'run'}];nodes.b.api_binding.inputs.limit={input:'limit'};
 h.state.run.inputs={'page-id':'27182',limit:5};
 Object.assign(h.state.run.jobs.a,{status:'completed',decisions:{job:{item_id:'job',verdict:'completed'}},result:{items:[{id:'r',row:{id:'27182'}}]}});
 Object.assign(h.state.run.jobs.b,{status:'waiting_confirmation',attempt_id:'bt',current_attempt:'bt',result_revision:1,result:{items:[{id:'r1',row:{title:'주간 점검표',id:'301'}}]}});
 h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['b']});
 replies(h,call=>{if(call.body?.action==='save_inputs'){h.state.run.inputs=call.body.inputs;h.state.run.jobs.b.status='review_required';}});
 h.type('b','limit','10','number');
 await h.api.handleClick({dataset:{action:'stage_confirm_list',jobId:'b'}});
 assert.deepEqual(h.sent('save_inputs','confirm_list').map(body=>body.action),['save_inputs'],'the changed value is saved and the old list is not confirmed');
 assert.deepEqual(h.sent('save_inputs')[0].inputs,{'page-id':'27182',limit:10});assert.doesNotMatch(h.row('b'),/stage_confirm_list/);
 // a tool job's answer the same way
 const t=askFixture();t.state.run.inputs={'page-id':'111'};
 Object.assign(t.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',current_attempt:'at',result_revision:1,result:{items:[{id:'r',row:{id:'111'}}]}});
 t.api.setSelection({...t.api.snapshot().selection,stage_evidence:['a']});
 replies(t,call=>{if(call.body?.action==='save_inputs'){t.state.run.inputs=call.body.inputs;t.state.run.jobs.a.status='review_required';}});
 t.type('a','page-id','222');
 await t.api.handleClick({dataset:{action:'stage_decide',jobId:'a',verdict:'completed'}});
 assert.deepEqual(t.sent('save_inputs','decide','human_confirm').map(body=>body.action),['save_inputs']);
 // with nothing changed the answer goes as before
 const u=askFixture();u.state.run.inputs={'page-id':'111'};
 Object.assign(u.state.run.jobs.a,{status:'waiting_confirmation',attempt_id:'at',current_attempt:'at',result_revision:1,result:{items:[{id:'r',row:{id:'111'}}]}});
 replies(u);await u.api.handleClick({dataset:{action:'stage_decide',jobId:'a',verdict:'completed'}});
 assert.deepEqual(u.sent('save_inputs','decide').map(body=>body.action),['decide']);
});
test('values of a job (PR review): a value someone else saved in between is shown before it is overwritten',async()=>{
 const h=askFixture();h.state.run.inputs={'page-id':'111'};h.api.setSelection({...h.api.snapshot().selection,stage_evidence:['a']});
 h.type('a','page-id','222');
 h.state.run.inputs={'page-id':'333'};h.state.run.revision=9;replies(h);
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.deepEqual(h.sent('save_inputs','execute_job'),[],'nothing is saved over the other value and nothing runs');
 assert.match(h.row('a'),/type="text" value="222"><small class="ew-vd-ask-error" id="ew-stage-a-page-id-error" role="alert">다른 사람이 바꾼 값 · 333<\/small>/);
 // pressed again after seeing it, the typed value is saved and the job runs
 await h.api.handleClick({dataset:{action:'stage_execute',jobId:'a'}});
 assert.deepEqual(h.sent('save_inputs','execute_job').map(body=>body.action),['save_inputs','execute_job']);assert.deepEqual(h.sent('save_inputs')[0].inputs,{'page-id':'222'});
});
test('check items: before a run and for someone who may not act, the list is shown but cannot be ticked',()=>{
 const h=checkListFixture();h.state.run.jobs.h.can_decide=false;
 assert.equal([...h.row().matchAll(/<input type="checkbox" data-stage-check[^>]* disabled data-own-disabled="true">/g)].length,2);
 const preview=stagePreviewFixture(),nodes=preview.state.workflow.published.nodes;Object.assign(nodes.h,{result_block:'checklist',confirmation_items:[{id:'pump',name:'펌프 누수 없음'}]});
 const body=html('workRunTreeHTML(state,selection).body',{state:preview.state,selection:{stage_id:'t'}}),row=jobOf(body,'h');
 assert.match(row,/<input type="checkbox" data-stage-check data-job-id="h" data-item-id="pump" disabled data-own-disabled="true"><span>펌프 누수 없음<\/span>/);assert.match(rowOf(row,'h'),/data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"><\/i><span>0 \/ 1<\/span>/);assert.doesNotMatch(row,/data-mutation/);
});
test('check items: a list without items and a tool check list behave as before',()=>{
 const empty=checkListFixture();empty.state.run.definition.nodes.h.confirmation_items=[];assert.doesNotMatch(empty.row(),/ew-vd-checks|data-stage-check|\d \/ \d/);assert.equal(empty.place(),'<span class="ew-run-state" data-decision-status data-quiet><i class="ew-run-nodot" aria-hidden="true"></i><span>확인 필요</span></span>');
 assert.equal(html('workHumanCheckItems(node).length',{node:{mode:'tool',result_block:'checklist',confirmation_items:[{id:'a',name:'하나'}]}}),0);
 assert.equal(html('workHumanCheckItems(node).length',{node:{result_block:'human_confirm',confirmation_items:[{id:'a',name:'하나'}]}}),0);
 assert.equal(html('workHumanCheckItems(node).map(item=>item.id).join()',{node:{result_block:'checklist',confirmation_items:[{id:'a',name:'하나'},{id:'b',name:' '},null]}}),'a');
});

// ---- 2026-11-20, design mock 21 revision 2: the editor's try reuses these rows through additive options ----
const copy=value=>JSON.parse(JSON.stringify(value));
function tryRowsData(){
 const nodes={p:{id:'p',type:'p',children:['t']},t:{id:'t',type:'t',parent:'p',name:'점검',children:['c','d','r']},
  c:{id:'c',type:'j',parent:'t',name:'체크',mode:'human',result_block:'checklist',confirmation_items:[{id:'i',name:'항목'}]},
  d:{id:'d',type:'j',parent:'t',name:'문서',mode:'tool',api_binding:{operation_id:'op',version:1,inputs:{id:{input:'page'}},outputs:['title']},inputs:[{id:'page',name:'페이지 ID',type:'text',scope:'run'}],result_block:'human_confirm',human_confirmation:true},
  r:{id:'r',type:'j',parent:'t',name:'요청',mode:'tool',result_block:'change_request'}};
 return {capabilities:{actor_id:'a'},workflow:{id:'w'},people:[],operations:{},run:{id:'try-1',workflow_id:'w',status:'open',revision:2,inputs:{page:'1'},definition:{nodes},
  jobs:{c:{status:'pending',can_execute:true,can_decide:true,decisions:[]},d:{status:'failed',can_execute:true,can_decide:true,current_attempt:'at',result_revision:1,decisions:[{id:'x',item_id:'job',attempt_id:'at',result_revision:1,verdict:'failed',actor_id:'a',created_at:'2026-11-20T02:50:00Z'}]},r:{status:'pending',can_execute:true,can_decide:true,decisions:[]}},
  attempts:[{id:'at',job_id:'d',number:1,status:'succeeded',inputs:{page:'1'},result:{items:[{id:'x',row:{title:'문서 제목'}}],field_labels:{title:'제목'}},snapshot:{job:{}},created_at:'2026-11-20T02:49:00Z'}]}};
}
test('mock 21: work rows draw as before without options; the try options add only the try marks',()=>{
 const context=renderer({data:tryRowsData(),selection:{stage_evidence:'d'}});run(context,'workNormalizeRun(data.run,{})');
 const draw=(rowOptions,htmlOptions)=>run(context,`workStageRows(data,data.run.definition.nodes.t${rowOptions}).map((row,i)=>workStageRowHTML(row,data,selection,i+1${htmlOptions})).join('')`);
 const base=draw('','');assert.equal(draw(',{}',',{}'),base);
 assert.match(base,/<button type="button" class="ew-vd-name" data-action="job" data-job-id="c">체크<\/button>/);assert.match(base,/aria-label="문서 자세히">자세히<\/button>/);assert.doesNotMatch(base,/ew-try-|시험에서는/);
 const tried=draw(',{try:true}',',{try:true,startForm:false,changed:row.node.id==="c",fix:"<button data-fix>고치기</button>",problem:row.node.id==="d"?"<div class=\\"ew-try-problem\\">P</div>":""}');
 assert.doesNotMatch(tried,/data-action="job"|자세히/);
 assert.match(tried,/<button type="button" class="ew-vd-name">체크<span class="ew-try-changed">바뀜<\/span><\/button>/);
 assert.match(tried,/<span class="ew-vd-count" data-decision-status>0 \/ 1<\/span><\/div><button data-fix>고치기<\/button><\/div><\/div><ol class="ew-vd-checks"/);
 assert.match(tried,/data-stage-values data-job-id="d"><div class="ew-try-problem">P<\/div><section><h4>입력/);
 // Rule 10: 미흡 stays a choice in a try; on the work screen it is a final word.
 assert.match(tried,/class="ew-vd-pick" data-action="stage_verdict" data-job-id="d" data-verdict="bad"/);assert.doesNotMatch(base,/data-action="stage_verdict" data-job-id="d"/);
 // A change request is never sent from a try.
 assert.match(tried,/<span class="ew-vd-state" data-decision-status><span>시험에서는 보내지 않아요<\/span><\/span>/);
 const rows=run(context,'workStageRows(data,data.run.definition.nodes.t,{try:true,running:"c",failures:{d:"열 수 없음"}}).map(row=>[row.node.id,row.label,row.group,row.canDecide,row.canExecute])');
 assert.deepEqual(copy(rows),[['c','실행 중','running',false,false],['d','열 수 없음','waiting',false,true],['r','시험에서는 보내지 않아요','waiting',false,false]]);
 const typed=run(context,'workStageRows(data,data.run.definition.nodes.t,{try:true,retyped:{d:true}}).find(row=>row.node.id==="d")');
 assert.deepEqual([typed.label,typed.state,typed.decision,typed.canDecide,typed.retyped],['실행 필요','unstarted',null,false,true]);
 assert.doesNotMatch(run(context,'workStageRowHTML(workStageRows(data,data.run.definition.nodes.t,{try:true,retyped:{d:true}})[1],data,selection,2,{try:true})'),/data-stage-result|ew-vd-pick/);
});
// 2026-12-01 (mock 24 revision 2): the work screen no longer draws the legend of state words (each row says its own
// state and the stage's row says how far it is), so the counts are the try's alone now. The helper stays as the try
// draws it, and the number of finished jobs it gives is the one the work screen says on the stage's row.
test('mock 21: the stage counts stay the helper of the try, and the run shape and the menu placement are shared with the work screen',()=>{
 const h=stageRuntimeFixture(),context=renderer({state:h.state,stage:h.state.run.definition.nodes.t});
 const counts=()=>[copy(run(context,'workStageTally(workStageRows(state,stage))')),run(context,'workRunTreeHTML(state,{stage_tab:"work",stage_open:["t"]}).body')];
 let [tally,screen]=counts();
 assert.deepEqual(tally,{completed:0,legend:'<span><i class="ew-vd-dot" data-verdict="none"></i>확인 필요 1</span><span><i class="ew-vd-dot" data-verdict="none"></i>실행 필요 1</span>'});
 assert.doesNotMatch(screen,/ew-center-counts|확인 필요 1|실행 필요 1/);assert.ok(stageRowOf(screen,'t').includes('<span>'+tally.completed+' / 2 완료</span>'));
 h.state.run.jobs.a={status:'completed'};[tally,screen]=counts();
 assert.deepEqual(tally,{completed:1,legend:'<span><i class="ew-vd-dot" data-verdict="none"></i>확인 필요 1</span><span><i class="ew-vd-dot" data-verdict="ok"></i>실행 완료 1</span>'});
 assert.ok(stageRowOf(screen,'t').includes('<span>'+tally.completed+' / 2 완료</span>'));
 assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'../branding/ees/ui/ees-work-designer.js'),'utf8'),/const \{completed,legend\}=workStageTally\(rows\);/,'the try still draws its counts with the helper');
 const sample={id:'r',jobs:{a:{current_attempt:'x',result_revision:2,decisions:[{item_id:'job',result_revision:2},{item_id:'i',result_revision:1}]},b:{decisions:[]}},attempts:[{id:'x',job_id:'a',result:{ok:1},evidence_access:'e'},{id:'y',job_id:'b',result:{b:1}}]};
 const viaLauncher=h.api.normalized({run:copy(sample),operations:{requests:[{job_id:'a',state:'requested'}]}}).run,viaView=run(renderer({sample}),'workNormalizeRun(sample,{requests:[{job_id:"a",state:"requested"}]})');
 assert.deepEqual(copy(viaView),copy(viaLauncher));
 const placed=run(renderer(),'(()=>{const menu={style:{},getBoundingClientRect:()=>({height:90,width:180})};workPlaceStageMenu({getBoundingClientRect:()=>({left:100,top:50,bottom:650,width:800})},menu,{getBoundingClientRect:()=>({left:400,top:200,bottom:230})});return menu.style;})()');
 assert.deepEqual(copy(placed),{left:'300px',top:'186px'});
 // 2026-12-06 (mock 24 revision 4): under a button of a row's place the menu ends where the button ends, so it does
 // not run out of the list at its right edge; the launcher asks for that only for a button of a row
 const ended=run(renderer(),'(()=>{const menu={style:{},getBoundingClientRect:()=>({height:90,width:180})};workPlaceStageMenu({getBoundingClientRect:()=>({left:100,top:50,bottom:650,width:800})},menu,{getBoundingClientRect:()=>({left:400,right:508,top:200,bottom:230})},{end:true});return menu.style;})()');
 assert.deepEqual(copy(ended),{left:'228px',top:'186px'});
 assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'../branding/ees/ui/ees-work-launcher.js'),'utf8'),/workPlaceStageMenu\(panel,menu,trigger,\{end:Boolean\(trigger\.closest\?\.\('\.ew-run-act'\)\)\}\)/);
});
// 2026-12-06 (mock 24 revision 4): the rules of the screen that only its style sheet holds. The values are the mock's.
test('work screen: actions use available space, flow stacks in narrow panels and the heading stays visible',()=>{
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'../branding/ees/ui/ees-work-launcher.css'),'utf8'),tree='[data-ees-work-surface] #ees-work-panel.ew-vd .ew-run-tree ';
 assert.ok(css.includes(tree+'.ew-run-stage-row,'+tree+'.ew-run-job-row{grid-template-columns:minmax(0,1fr) minmax(0,max-content) auto auto 16px;'),'stage and job rows reserve room for status, actions and fold');
 assert.ok(css.includes(tree+'.ew-run-act:empty{display:none}'));
 assert.ok(css.includes('.ew-procedure-run>.ew-stage-summary .ew-run-fold-all{margin-left:auto;'));
 assert.match(css,/@container ew-flow \(max-width:748px\)\{\s*\.flow47\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.ok(css.includes('.ew-vd-title>.ew-center-scope:not([data-run-schedules]){grid-column:2;grid-row:1;'));
 assert.ok(css.includes(tree+'.ew-run-act>:is(.ew-vd-run,.ew-vd-pick,.ew-vd-confirm){border:1px solid var(--ees-line-control);border-radius:6px;background:var(--ees-surface-default);box-shadow:none}'),'one shape');
 assert.ok(css.includes(tree+'.ew-run-act>:is(.ew-vd-run,.ew-vd-pick):not([data-quiet]):not(:disabled),'+tree+'.ew-run-act>.ew-vd-confirm{border-color:#adc2e0;background:#f0f5fc;color:#205395;font-weight:600}'),'what is to do is filled');
 assert.ok(css.includes(tree+'.ew-run-act>.ew-vd-run:disabled{border-color:var(--ees-line-disabled);background:var(--ees-surface-muted);color:var(--ees-text-tertiary)}'),'a run that goes on is off in its place');
 // (found in review, 2026-12-07) the usual answer that cannot be pressed while something is saved or run looks off too
 const offAnswer=tree+'.ew-run-act>.ew-vd-confirm:has(>.ew-vd-confirm-main:disabled)';
 assert.ok(css.includes(offAnswer+'{border-color:var(--ees-line-disabled);background:var(--ees-surface-muted)}\n'+offAnswer+'>button,'+offAnswer+'>button:hover{background:transparent;color:var(--ees-text-tertiary)}'),'an answer that is off does not look like a thing to do');
 assert.ok(css.includes(tree+'.ew-run-act>:is(.ew-vd-run,.ew-vd-pick,.ew-vd-confirm),'+tree+'.ew-run-act>.ew-vd-confirm>button{height:34px;min-height:34px;font-size:13px}'),'one height');
 assert.ok(css.includes('[data-ees-work-surface] #ees-work-panel.ew-vd .ew-procedure-run>.ew-stage-summary{position:sticky;top:-24px;z-index:5;'),'the heading row stays in sight');
 // a narrow list: the places go under the name and keep their own columns; a row without buttons has no line for them
 assert.deepEqual(new Set([...css.matchAll(/@container ees-run-tree \(max-width:(\d+)px\)/g)].map(match=>match[1])),new Set(['640','445','318']));
 // 2026-12-06, found on the built program: a list narrower than the narrowest the mock drew (319px inside) starts the
 // line of the two places at the left edge of the row (stage rows and job rows on one line: a job row is set in 28px
 // more than a stage row). At 319px and wider the places stand where the mock drew them.
 assert.ok(css.includes('@container ees-run-tree (max-width:318px){\n '+tree+'.ew-run-act[data-slot=run]{margin-left:0}\n '+tree+'.ew-run-job-row .ew-run-act[data-slot=run]{margin-left:-28px}\n}'));
 assert.ok(css.includes(tree+'.ew-run-job-row{padding-left:44px}')&&css.includes('[data-ees-work-surface] #ees-work-panel.ew-vd .ew-run-tree>.ew-run-stage>.ew-run-stage-row{min-height:52px;padding:0 16px;background:#f7f9fc}'),'the 28px is the 44px a job row is set in less the 16px of a stage row');
 // and what is brought into sight in the list stops under the heading row that stays (54px, and 4px under it)
 assert.ok(css.includes('[data-ees-work-surface] #ees-work-panel.ew-vd .ew-procedure-run .ew-run-tree :is(.ew-run-stage,button,input,select,textarea,a){scroll-margin-top:58px}'));
 assert.ok(css.includes(tree+':is(.ew-run-stage-row,.ew-run-job-row)[data-places=keep] .ew-run-act{min-height:32px}'));assert.ok(css.includes(tree+':is(.ew-run-stage-row,.ew-run-job-row)[data-places=none] .ew-run-act{display:none}'));
 assert.ok(css.includes(tree+'.ew-run-act[data-slot=run]{grid-column:2}')&&css.includes(tree+'.ew-run-act[data-slot=person]{grid-column:3 / 5}'));
 // flow links navigate; run buttons remain in the row
 assert.doesNotMatch(css,/\.ew-run-job-under>\.ew-vd-run/);
});
test('mock 21: opening the procedure menu puts its first item in reach; other menus keep their focus',()=>{
 const context=renderer(),ui=run(context,'workUI');
 const menu=(kind)=>{let focused=false;const first={focus:()=>{focused=true;}},content={dataset:{},style:{setProperty(){},removeProperty(){}},querySelector:selector=>selector==='button:not(:disabled)'?first:null,getAttribute:()=>null,setAttribute(){},removeAttribute(){},addEventListener(){},removeEventListener(){}};
  const summary={setAttribute(){},getAttribute:()=>null,contains:target=>target===summary},details={open:false,matches:selector=>selector==='.'+kind,querySelector:selector=>selector==='summary'?summary:selector===':scope > div'?content:null,contains:()=>true};
  summary.closest=()=>details;return {details,summary,focused:()=>focused};};
 const procedure=menu('ew-procedure-menu');assert.equal(ui.menuEvent({type:'click',target:procedure.summary,preventDefault(){},stopPropagation(){}}),true);assert.equal(procedure.details.open,true);assert.equal(procedure.focused(),true);
 const picker=menu('ew-shared-picker');assert.equal(ui.menuEvent({type:'click',target:picker.summary,preventDefault(){},stopPropagation(){}}),true);assert.equal(picker.details.open,true);assert.equal(picker.focused(),false);
});

function flowRun50(){
 const h=askFixture(),run=h.run,{a,b}=run.definition.nodes;
 a.api_binding.outputs=['id','state'];
 b.api_binding.inputs={ids:{result:{job_id:'a',field:'id',confirmed:true}},token:{constant:'private-string'},options:{constant:{password:'private-object'}}};
 h.state.operations={api_catalog:{apis:[
  {id:'page',version:1,method:'GET',url:'https://api.example/rows?token=query-secret',fields:[{path:'id',label:'번호'},{path:'state',label:'상태'}]},
  {id:'children',version:1,method:'POST',url:'/list',inputs:[{name:'ids',type:'array',label:'번호 목록'}]}
 ]}};
 const items=Array.from({length:328},(_,n)=>({id:'row'+n,selected:n!==0,row:{id:n===0?'omitted':n%2?'DUPLICATE':'value'+n,state:n%3?'확인':'검토',hidden:'not-a-field'}}));
 const source={id:'first',run_id:run.id,job_id:'a',number:1,status:'succeeded',snapshot:{job:a},result:{items,completeness:'complete'}};
 const args={ids:items.slice(1).map(i=>i.row.id),token:'private-string',options:{password:'private-object'}};
 const dest={id:'second',run_id:run.id,job_id:'b',number:1,status:'succeeded',snapshot:{job:b,arguments:args,argument_sources:{ids:{attempt_id:'first',job_id:'a',result_hash:'digest'}}}};
 run.attempts=[source,dest];
 for(const attempt of run.attempts)run.jobs[attempt.job_id]={status:'completed',result:attempt.result,current_attempt:attempt.id,attempt_id:attempt.id,result_revision:1};
 const draw=(job,kind,index,itemId)=>html('workRunTreeHTML(data,selection).body',{data:h.state,selection:{stage_open:['t'],flow50:{trace:{id:job,kind,index,itemId,attempt:run.jobs[job].current_attempt}}}});
 return {h,run,source,dest,draw};
}
test('50 · table positions follow the exact confirmed input array, including duplicates after a filtered-out row',()=>{
 const {draw}=flowRun50();
 const shown=draw('a','row',326,'row327');
 assert.match(shown,/class="inspect50"[\s\S]*id → ids\[326\][\s\S]*1차 입력 · DUPLICATE/);
 assert.doesNotMatch(shown,/ids\[0\]|not-a-field|private-string|private-object|query-secret|omitted/);
 assert.match(shown,/class="dist50"[\s\S]*확인[\s\S]*검토/);
 assert.match(shown,/data-port50="o0"/);
 assert.match(shown,/data-edge50="o0"/);
 assert.doesNotMatch(draw('a','row',326,'row1'),/class="inspect50"/);
 assert.match(draw('b','input',0),/1차 실행 당시 입력 · 출처 1차/);
});
test('50 · downstream history stays on its recorded attempt when the source is retried',()=>{
 const {run,draw,source,dest}=flowRun50();
 const newer={...source,id:'again',number:2,result:{completeness:'complete',items:[{id:'replacement',row:{id:'changed'}}]}};
 run.attempts.push(newer);Object.assign(run.jobs.a,{current_attempt:newer.id,attempt_id:newer.id,result:newer.result,result_revision:2});
 run.jobs.b.result_stale=true;
 const shown=draw('b','input',0);
 assert.match(shown,/입력 변경 비교[\s\S]*data-attempt-id="first"[\s\S]*당시 327개[\s\S]*현재 changed/);
 assert.match(shown,/1차 실행 당시 입력 · 출처 1차[\s\S]*DUPLICATE[\s\S]*현재 확정값 · 1개[\s\S]*changed/);
 assert.match(draw('a','row',0,'replacement'),/이전 결과 사용/);
 assert.doesNotMatch(draw('a','row',0,'replacement'),/1차 입력 · changed/);
 const args=()=>html('workFlowRecordedArguments(dest,run)',{dest,run});
 assert.equal(args().ids.length,327);assert.doesNotMatch(JSON.stringify(args()),/private-string|private-object/);
 source.evidence_access='requires_current_source_access';
 assert.doesNotMatch(draw('b','input',0),/DUPLICATE|당시 327개|입력 변경 비교/);
 assert.equal(args().ids,'출처 확인 필요');
});
test('50 · a retry with the same number of results compares positions without overwriting the recipient',()=>{
 const {run,source,draw,dest}=flowRun50(),now=structuredClone(source);
 now.id='retry';now.number=2;run.attempts.push(now);
 Object.assign(run.jobs.a,{current_attempt:now.id,attempt_id:now.id,result:now.result,result_revision:2});
 assert.match(draw('b','input',0),/값과 순서 동일/);
 now.result.items[4].row.id='<replacement>';
 const shown=draw('b','input',0);
 assert.match(shown,/첫 차이 · ids\[3\]　value4 → &lt;replacement&gt;/);
 assert.doesNotMatch(shown,/이전 결과 사용　&lt;replacement&gt;|<replacement>/);
 assert.equal(dest.snapshot.arguments.ids[3],'value4');
 run.jobs.a.evidence_access='denied';
 assert.doesNotMatch(draw('b','input',0),/첫 차이|replacement|당시 327개/);
});
test('50 · no evidence is inferred from an equal value, missing metadata or a cross-round reference',()=>{
 for(const breakLink of [
  x=>x.dest.run_id='different',x=>x.source.run_id='different',x=>x.dest.evidence_access='denied',
  x=>x.run.jobs.a.evidence_access='denied',x=>x.source.result.completeness='partial',
  x=>x.dest.snapshot.arguments.ids.reverse().splice(1,1,'mismatch'),x=>x.dest.snapshot.argument_sources={},
  x=>x.source.status='failed',x=>x.dest.snapshot.job.api_binding.inputs.ids.result.confirmed=false
 ]){
  const x=flowRun50();breakLink(x);
  assert.equal(html("workFlowReceipt(run,dest,'ids')",x),null);
  assert.doesNotMatch(x.draw('a','row',0,'row1'),/1차 입력 · DUPLICATE/);
 }
});
test('50 · the index exposes every stage and keeps machine names separate from private URL parameters',()=>{
 const {h}=flowRun50(),run=h.run,nodes=run.definition.nodes;
 const parent=nodes.t.parent;
 for(let number=2;number<=40;number++){
  const id='stage'+number,job='step'+number;
  nodes[id]={...nodes.t,id,name:number+'단계',children:[job],order:number};
  nodes[job]={type:'j',id:job,parent:id,name:'점검 '+number,mode:'human'};
  run.jobs[job]={status:'pending'};
  if(parent&&nodes[parent]?.children)nodes[parent].children.push(id);
 }
 const body=html('workRunTreeHTML(data,{stage_open:["stage35"]}).body',{data:h.state});
 assert.equal((body.match(/data-group50=/g)||[]).length,40);
 assert.match(body,/data-job-id="step35"[^>]+aria-current="step"/);
 assert.match(body,/data-find50="[^"]*GET \/rows/);
 assert.doesNotMatch(body,/query-secret/);
});

test('50 · a time chart uses only a consistent clock and keeps filtering independent of the original totals',()=>{
 const fields=[{path:'sent',label:'송신 <시각>'}];
 const selected=Array.from({length:328},(_,i)=>({row:{sent:`09:${String(Math.floor(i/33)).padStart(2,'0')}:${String(i*2%60).padStart(2,'0')}`}}));
 const rows=[{index:12},{index:102}];
 const chart=()=>html('workFlowTimeline(fields,selected,rows)',{fields,selected,rows});
 assert.match(chart(),/송신 &lt;시각&gt; · 10초 단위/);
 assert.match(chart(),/선택 2건 \/ 전체 328건/);
 assert.equal((chart().match(/role="img"/g)||[]).length,60);
 for(const bad of ['2026-12-09T09:02:10Z','09:02:10+09:00','2026-12-10','09:61:12','',null,0]){
  selected[4].row.sent=bad;assert.equal(chart(),'');
 }
});
test('50 · a selected field can be inspected without a request, and restrictions apply again to every render',()=>{
 const {draw,run}=flowRun50();
 const first=draw('a','output',0);
 assert.match(first,/결과 · 번호 \(id\)[\s\S]*327건 · 완료/);
 assert.doesNotMatch(first,/omitted|not-a-field|query-secret/);
 run.jobs.a.result_stale=true;
 assert.doesNotMatch(draw('a','output',0),/DUPLICATE|value326/);
 run.jobs.a.evidence_access='denied';
 assert.doesNotMatch(draw('a','output',0),/class="inspect50"/);
});
