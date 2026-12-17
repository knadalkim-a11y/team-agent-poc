/* EES Work: shared schema renderers and the central workspace.
 * The server owns business state. This file owns only an actor's display/drafts. */
/* C3 timings live only in CSS. This lifecycle is shared with the Svelte shell.
 * A closing surface releases interaction first; completion owns cleanup/focus. */
const workMotion = (() => {
  const closing=new WeakMap(),opening=new WeakMap(),released=new WeakMap();
  const styleOf=element=>typeof getComputedStyle==='function'?getComputedStyle(element):null;
  function settings(element=document.documentElement){
    const style=styleOf(element),read=name=>style?.getPropertyValue?.(name)?.trim() || '';
    const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const duration=name=>{const value=read(name),number=parseFloat(value);return reduced||!Number.isFinite(number)?0:Math.max(0,number*(value.endsWith('ms')?1:1000));};
    return {fast:duration('--ees-motion-fast'),open:duration('--ees-motion-open'),close:duration('--ees-motion-close'),openEasing:read('--ees-motion-open-easing'),closeEasing:read('--ees-motion-close-easing'),reduced};
  }
  function restoreInteraction(element){
    const saved=released.get(element);if(!saved)return;
    element.inert=saved.inert;
    if(saved.hidden===null)element.removeAttribute('aria-hidden');else element.setAttribute('aria-hidden',saved.hidden);
    released.delete(element);
  }
  function stopOpening(element){opening.get(element)?.();}
  function cancel(element){
    stopOpening(element);
    const pending=closing.get(element);if(pending){pending.stop();closing.delete(element);pending.resolve(false);}
    restoreInteraction(element);element?.removeAttribute?.('data-ees-motion');
  }
  function capture(element){
    const style=styleOf(element);return {opacity:style?.opacity || '1',transform:style?.transform || 'none',...(element?.getAttribute?.('data-ees-motion-kind')==='scope'?{'clip-path':style?.clipPath || 'inset(-24px round 6px)'}:{})};
  }
  function open(element,{from=null}={}){
    if(!element)return;
    const interrupted=from || (closing.has(element)?capture(element):null);
    cancel(element);
    for(const [key,value] of Object.entries(interrupted || {opacity:'',transform:'','clip-path':''})){
      if(value)element.style?.setProperty?.('--ees-motion-from-'+key,value);
      else element.style?.removeProperty?.('--ees-motion-from-'+key);
    }
    // Restart this surface from its current frame when an exit is interrupted.
    void element.offsetWidth;
    element.setAttribute('data-ees-motion','opening');
    const duration=settings(element).open;if(!duration){element.removeAttribute('data-ees-motion');return;}
    const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');let timer=null;
    const complete=()=>{if(opening.get(element)!==stop)return;stop();if(element.getAttribute('data-ees-motion')==='opening')element.removeAttribute('data-ees-motion');};
    const onEnd=event=>{if(event.target===element&&event.animationName?.startsWith('ees-motion-open'))complete();};
    const onReduced=()=>{if(media?.matches)complete();};
    const stop=()=>{if(timer!==null)clearTimeout(timer);element.removeEventListener('animationend',onEnd);media?.removeEventListener?.('change',onReduced);opening.delete(element);};
    opening.set(element,stop);element.addEventListener('animationend',onEnd);media?.addEventListener?.('change',onReduced);timer=setTimeout(complete,duration+50);
  }
  function finish(element,{restoreFocus=true}={}){closing.get(element)?.finish(restoreFocus);}
  function close(element,{cleanup=()=>{},release=()=>{},restoreFocus=null}={}){
    if(!element)return Promise.resolve(true);
    if(closing.has(element))return closing.get(element).promise;
    const from=capture(element);stopOpening(element);
    const duration=settings(element).close,media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    for(const [key,value] of Object.entries(from))element.style?.setProperty?.('--ees-motion-from-'+key,value);
    if(!released.has(element))released.set(element,{inert:Boolean(element.inert),hidden:element.getAttribute('aria-hidden')});
    let resolve,timer=null,done=false;const focusAtStart=document.activeElement;
    const promise=new Promise(yes=>{resolve=yes;});
    const stop=()=>{if(timer!==null)clearTimeout(timer);element.removeEventListener('animationend',onEnd);element.removeEventListener('transitionend',onEnd);media?.removeEventListener?.('change',onReduced);};
    const complete=(focus=true)=>{
      if(done||closing.get(element)!==pending)return;done=true;stop();closing.delete(element);
      const active=document.activeElement,focusStillOwned=!active||active===document.body||active===document.documentElement||active===focusAtStart||element.contains?.(active);
      element.removeAttribute('data-ees-motion');cleanup();
      if(focus&&focusStillOwned){if(typeof restoreFocus==='function')restoreFocus();else if(restoreFocus?.isConnected)restoreFocus.focus({preventScroll:true});}
      resolve(true);
    };
    const onReduced=()=>{if(media?.matches)complete();};
    const onEnd=event=>{if(event.target!==element)return;if(event.type==='animationend'&&event.animationName&&!event.animationName.startsWith('ees-motion-close'))return;if(event.type==='transitionend'&&event.propertyName&&!['opacity','transform'].includes(event.propertyName))return;complete();};
    const pending={promise,resolve,stop,finish:complete};closing.set(element,pending);
    element.setAttribute('data-ees-motion','closing');element.inert=true;element.setAttribute('aria-hidden','true');
    element.addEventListener('animationend',onEnd);element.addEventListener('transitionend',onEnd);
    media?.addEventListener?.('change',onReduced);
    release();
    if(duration===0)complete();else timer=setTimeout(complete,duration+50);
    return promise;
  }
  return Object.freeze({settings,open,close,cancel,finish,frame:capture});
})();
window.__eesMotionV1=workMotion;
const workUI = (() => {
  const $ = (selector, parent = document) => parent?.querySelector(selector) || null;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  function newId(){
    const provider=globalThis.crypto;
    if(typeof provider?.randomUUID==='function')return provider.randomUUID();
    // Intranet HTTP has getRandomValues but may not expose randomUUID.
    // Keep UUID v4 request/node IDs without weakening randomness or patching Native globals.
    if(typeof provider?.getRandomValues!=='function')throw new Error('요청 번호를 만들 수 없습니다. 지원되는 브라우저에서 다시 시도해 주세요.');
    const bytes=provider.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&0x0f)|0x40;bytes[8]=(bytes[8]&0x3f)|0x80;
    const hex=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  // Keep persisted actor identifiers unchanged; only their product label is current.
  const executionActorLabel = value => value === 'EES Work' ? 'EES Workflow' : value;
  const categories = {ops:'운영',setup:'셋업',incident:'장애대응'};
  const procedureQuestions = Object.freeze(['신규 공장 횡전개 예시를 복사해서 우리 공장에 맞게 고치고 싶어','분류(셋업 · 운영 · 장애대응)가 뭔지 알려줘','빈 절차로 시작하면 무엇부터 정하나요?']);
  const levels = {p:'업무 절차',t:'단계',j:'작업'};
  const statuses = {open:'진행 중',unstarted:'미실행',pending:'대기',scheduled:'예약',ready:'시작 가능',running:'실행 중',in_progress:'진행 중',awaiting_input:'입력 필요',awaiting_confirmation:'사람 확인 필요',review_required:'다시 검토 필요',completed:'완료',succeeded:'도구 성공',success:'도구 성공',failed:'실패',partial:'부분 결과',unknown:'결과 미확인',missed:'예약 놓침',excluded:'적용 제외',cancelled:'취소',blocked:'진행 조건 확인',draft:'초안',published:'게시됨',review:'검토 필요',waiting:'대기',waiting_input:'입력 필요',waiting_confirmation:'사람 확인 필요',reported_complete:'완료 보고',accepted:'접수',requested:'요청 보냄',effect_verified:'효과 확인'};
  const icon = (name,label='') => `<img class="ew-icon" src="/_ees14/v4/${esc(String(name).replace(/\.svg$/,''))}.svg" alt="${esc(label)}"${label?'':' aria-hidden="true"'}>`;
  const button = (label,action,attrs='') => `<button type="button" data-action="${esc(action)}" ${attrs}>${esc(label)}</button>`;
  const finished = run => ['completed','cancelled'].includes(run?.status);
  const lineage = (id, definition) => {const path=[],seen=new Set();while(id && definition?.nodes?.[id] && !seen.has(id)){seen.add(id);const node=definition.nodes[id];path.unshift(node);id=node.parent;}return path;};
  const badge = status => `<span class="ew-badge" data-status="${esc(status)}">${esc(statuses[status] || status || '미확인')}</span>`;
  const time = value => {if(value===undefined||value===null||value==='')return '';const date=typeof value==='number'?new Date(value*1000):new Date(value);return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date);};
  const safeURL = value => {if(typeof value!=='string'||!value.trim())return '';try{const url=new URL(value,location.origin);return ['https:','http:'].includes(url.protocol)?url.href:'';}catch(_){return '';}};
  let activeDialog=null,activeHelp=null,activeMenu=null;
  const overlayHost=()=>window.__eesSourceShellV1?.hosts?.()?.overlays;
  function mountOverlay(element,trigger=null){const host=trigger&&activeDialog?.contains?.(trigger)?activeDialog:overlayHost();if(!host)throw new Error('업무 화면을 준비한 뒤 다시 시도해 주세요.');host.append(element);}
  function dismissHelp(event){if(activeMenu&&!activeMenu.details.contains(event.target))closeMenu(false);if(activeHelp&&!activeHelp.element.contains(event.target)&&!activeHelp.trigger?.contains?.(event.target))activeHelp.close(false);}
  function closeMenu(restoreFocus=true){
    if(!activeMenu)return;const menu=activeMenu;
    return workMotion.close(menu.content,{release:()=>menu.summary.setAttribute('aria-expanded','false'),cleanup:()=>{menu.details.open=false;if(activeMenu===menu)activeMenu=null;},restoreFocus:restoreFocus?menu.summary:null});
  }
  function menuEvent(event){
    const target=event.target,details=target?.closest?.('.ew-procedure-menu,.ew-shared-picker');
    if(event.type==='click'&&activeMenu&&!activeMenu.details.contains(target))closeMenu(false);
    if(!details)return false;
    if(event.type==='keydown'&&event.key==='Escape'&&details.open){closeMenu();event.preventDefault();event.stopPropagation();return true;}
    const summary=details.querySelector('summary'),content=details.querySelector(':scope > div');if(!summary||!content)return false;
    const opening=()=>{
      if(activeMenu&&activeMenu.details!==details){const old=activeMenu;closeMenu(false);workMotion.finish(old.content,{restoreFocus:false});}
      activeMenu={details,summary,content};content.dataset.eesMotionKind='menu';details.open=true;summary.setAttribute('aria-expanded','true');workMotion.open(content);
    };
    if(event.type==='click'&&summary.contains(target)){
      event.preventDefault();
      if(!details.open||content.getAttribute('data-ees-motion')==='closing'){opening();if(details.matches?.('.ew-procedure-menu'))content.querySelector('button:not(:disabled)')?.focus?.({preventScroll:true});}else closeMenu();
      return true;
    }
    // Search repaints may supply a fresh, already-open details node.
    if(event.type==='toggle'&&details.open&&activeMenu?.details!==details){
      if(activeMenu&&!activeMenu.details.isConnected&&activeMenu.details.className===details.className){
        // Filtering repaints an existing popup: retain its visible state without
        // replaying an entrance on every typed character.
        workMotion.cancel(activeMenu.content);activeMenu={details,summary,content};content.dataset.eesMotionKind='menu';summary.setAttribute('aria-expanded','true');
      }else opening();
    }
    if(event.type==='click'&&content.contains(target)&&target.closest?.('button')){
      closeMenu(false);
      // Procedure commands can repaint this same details element synchronously.
      // Finish its exit before the editor captures open state or reuses the menu.
      if(details.matches?.('.ew-procedure-menu'))workMotion.finish(content,{restoreFocus:false});
    }
    return false;
  }
  const helpQuestion=term=>`EES Workflow 도움말 ‘${term.name || term.id}’의 뜻과 지금 화면에서 쓰는 방법을 알려줘.`;
  function syncHelpState(){if(activeHelp)activeHelp.element.querySelector('[data-help-ask]').disabled=typeof activeHelp.onAsk!=='function'||Boolean(window.__eesSourceShellV1?.helpState?.()?.busy);}
  function closeHelp({restoreFocus=true,immediate=false}={}){if(!activeHelp)return;const element=activeHelp.element;activeHelp.close(restoreFocus);if(immediate)workMotion.finish(element,{restoreFocus});}
  function reanchorHelp(root,context){activeHelp?.reanchor(root,context);}
  function showHelp({termId,help,context={},trigger,onAsk}){
    if(activeHelp?.termId===termId&&activeHelp.trigger===trigger){activeHelp.reopen();return activeHelp.element;}
    closeHelp({restoreFocus:false,immediate:true});
    const terms=Array.isArray(help?.terms)?help.terms:[],term=terms.find(item=>item.id===termId);
    const selected=term || {id:termId,name:'도움말 확인',summary:'도움말에 없는 내용입니다. 담당자에게 확인해 주세요.'};
    const related=(selected.related || []).map(id=>terms.find(item=>item.id===id)).filter(Boolean);
    const element=document.createElement('section'),scrollHosts=[...new Set(Object.values(window.__eesSourceShellV1?.hosts?.() || {}).filter(Boolean))];let previous=trigger || document.activeElement;
    const position=()=>{
      if(!element.isConnected)return;if(trigger&&!trigger.isConnected){closeHelp({restoreFocus:false});return;}
      const viewportWidth=window.innerWidth || document.documentElement.clientWidth,viewportHeight=window.innerHeight || document.documentElement.clientHeight;
      const rect=trigger?.getBoundingClientRect?.() || {left:12,right:viewportWidth-12,top:12,bottom:12};
      const width=Math.min(360,Math.max(0,viewportWidth-24));element.style.width=width+'px';element.style.maxHeight=Math.max(0,viewportHeight-24)+'px';
      const surface=trigger?.closest?.('#ees-work-panel')?.getBoundingClientRect?.();
      element.style.left=Math.max(12,Math.min(Math.max(rect.right-width,(surface?.left ?? 0)+12),viewportWidth-width-12))+'px';
      const height=element.getBoundingClientRect().height,below=rect.bottom+8;
      element.style.top=Math.max(12,below+height<=viewportHeight-12?below:Math.min(rect.top-height-8,viewportHeight-height-12))+'px';
    };
    element.id='ees-work-help';element.className='ew-help-popover';element.dataset.eesWork='';element.dataset.eesMotionKind='help';element.setAttribute('role','dialog');element.setAttribute('aria-labelledby','ees-work-help-title');
    element.innerHTML=`<header><div><strong id="ees-work-help-title">${esc(selected.name)}</strong></div><button type="button" class="ew-help-close" data-help-close aria-label="도움말 닫기">닫기</button></header><p class="ew-help-summary" id="ees-work-help-body" tabindex="-1">${esc(selected.summary)}</p>${selected.example?`<p class="ew-help-example">예: ${esc(selected.example)}</p>`:''}${related.length?`<section class="ew-help-related"><h3>관련 도움말</h3>${related.map(item=>`<article><div><strong>${esc(item.name)}</strong></div><p>${esc(item.summary)}</p></article>`).join('')}</section>`:''}<p class="ew-help-error" data-help-error role="alert" hidden></p><footer><button type="button" class="ew-help-ask" data-help-ask${typeof onAsk!=='function'?' disabled':''}>${icon('1c98e')}대화창에서 더 묻기</button><small>도움말 · ${esc(selected.name)}</small></footer>`;
    const priorExpanded=previous?.getAttribute?.('aria-expanded'),priorControls=previous?.getAttribute?.('aria-controls');
    previous?.setAttribute?.('aria-expanded','true');previous?.setAttribute?.('aria-controls',element.id);
    const restoreAttribute=(name,value)=>value===null||value===undefined?previous?.removeAttribute?.(name):previous?.setAttribute?.(name,value);
    const reopen=()=>{workMotion.open(element);previous?.setAttribute?.('aria-expanded','true');previous?.setAttribute?.('aria-controls',element.id);element.querySelector('#ees-work-help-body').focus({preventScroll:true});};
    const close=restoreFocus=>{
      if(activeHelp?.element!==element)return;
      return workMotion.close(element,{release:()=>{restoreAttribute('aria-expanded',priorExpanded);restoreAttribute('aria-controls',priorControls);},cleanup:()=>{
        if(activeHelp?.element===element)activeHelp=null;element.remove();
        element.removeEventListener('keydown',onKey,true);window.removeEventListener('resize',position);for(const host of scrollHosts)host.removeEventListener('scroll',position,true);
      },restoreFocus:restoreFocus?()=>{if(previous?.isConnected)previous.focus({preventScroll:true});}:null});
    };
    const onKey=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}};
    const reanchor=(root,nextContext)=>{
      const replacement=[...(root?.querySelectorAll?.('[data-author-action="help"]') || [])].find(control=>control.dataset.id===termId);
      if(!replacement){const focused=element.contains(document.activeElement);close(false);if(focused)root?.querySelector?.('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')?.focus?.({preventScroll:true});return;}
      if(trigger!==replacement){restoreAttribute('aria-expanded',priorExpanded);restoreAttribute('aria-controls',priorControls);trigger=replacement;previous=replacement;previous.setAttribute('aria-expanded','true');previous.setAttribute('aria-controls',element.id);}
      if(nextContext)context=nextContext;position();
    };
    activeHelp={element,close,reopen,reanchor,trigger,onAsk,termId};mountOverlay(element,trigger);position();syncHelpState();workMotion.open(element);
    element.addEventListener('keydown',onKey,true);window.addEventListener('resize',position);for(const host of scrollHosts)host.addEventListener('scroll',position,true);
    element.querySelector('[data-help-close]').addEventListener('click',()=>close(true));
    element.querySelector('[data-help-ask]').addEventListener('click',async()=>{
      const button=element.querySelector('[data-help-ask]'),message=element.querySelector('[data-help-error]');button.disabled=true;message.hidden=true;
      try{const result=await onAsk(helpQuestion(selected),{...context,term_id:selected.id});if(result===false)return;close(false);}catch(error){if(activeHelp?.element===element){message.textContent=error.message || '질문을 보내지 못했습니다. 다시 시도해 주세요.';message.hidden=false;position();}}finally{syncHelpState();}
    });
    element.querySelector('#ees-work-help-body').focus({preventScroll:true});return element;
  }
  function closeDialog(){activeDialog?.eesClose?.();}
  function dialog({title,html='',confirmLabel='',note='',restoreFocus=null,readOnlyDetail=false}){
    // Flush a replaced window before mounting the next one: no duplicate IDs,
    // stale focus return, or old completion removing a newly opened window.
    const previous=activeDialog?.eesPrevious || document.activeElement;
    const openingFrame=activeDialog?.getAttribute('data-ees-motion')==='closing'?workMotion.frame(activeDialog):null;
    if(activeDialog){const previousDialog=activeDialog;previousDialog.eesClose?.();workMotion.finish(previousDialog,{restoreFocus:false});}
    const element=document.createElement('dialog');element.eesPrevious=previous;
    element.id='ees-work-dialog';element.dataset.eesWork='';element.dataset.eesMotionKind='dialog';element.setAttribute('aria-labelledby','ees-work-dialog-title');
    element.innerHTML=`<h2 id="ees-work-dialog-title">${esc(title)}</h2>${note?`<p class="ew-muted">${esc(note)}</p>`:''}<div class="ew-dialog-body" id="ees-work-dialog-body" tabindex="-1">${html}</div><footer><button type="button" data-dialog-close data-dialog-cancel id="ees-work-dialog-cancel">${confirmLabel?'취소':'닫기'}</button>${confirmLabel&&!readOnlyDetail?`<button type="button" class="ew-primary" data-dialog-confirm>${esc(confirmLabel)}</button>`:''}</footer>`;
    mountOverlay(element);activeDialog=element;
    return new Promise(resolve=>{
      let accepted=false,closing=false,backdrop=null;
      const nativeClose=element.close.bind(element);
      const close=()=>{
        if(closing)return;closing=true;
        if(activeHelp&&element.contains(activeHelp.element))closeHelp({restoreFocus:false,immediate:true});
        const duration=workMotion.settings(element).close;
        if(duration){backdrop=document.createElement('div');backdrop.className='ew-dialog-exit-backdrop';backdrop.dataset.eesMotionKind='backdrop';backdrop.style.opacity=typeof getComputedStyle==='function'?getComputedStyle(element,'::backdrop').opacity || '1':'1';backdrop.setAttribute('aria-hidden','true');mountOverlay(backdrop);workMotion.close(backdrop,{cleanup:()=>backdrop.remove()});}
        const motion=workMotion.close(element,{release:()=>{if(element.open){const wasInert=previous?.inert;if(previous)previous.inert=true;try{nativeClose();}finally{if(previous)previous.inert=wasInert;}}},cleanup:()=>{
          if(backdrop){workMotion.finish(backdrop,{restoreFocus:false});backdrop.remove();}
          element.remove();if(activeDialog===element)activeDialog=null;
        },restoreFocus:()=>{if(restoreFocus)restoreFocus();else if(previous?.isConnected)previous.focus({preventScroll:true});}});
        // The decision is immediate; animation never delays save/publish/run.
        resolve(accepted);return motion;
      };
      element.eesClose=close;
      element.querySelector('[data-dialog-confirm]')?.addEventListener('click',()=>{const invalid=[...element.querySelectorAll('input,select,textarea')].find(field=>!field.checkValidity());if(invalid){invalid.reportValidity();return;}accepted=true;close();});
      element.querySelector('[data-dialog-close]').addEventListener('click',close);
      element.addEventListener('cancel',event=>{event.preventDefault?.();accepted=false;close();});
      element.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(activeHelp&&element.contains(activeHelp.element)){closeHelp();return;}accepted=false;close();}},true);
      // Native programmatic closure follows the same lifecycle as Escape/buttons.
      element.addEventListener('close',close);
      element.showModal();workMotion.open(element,{from:openingFrame});(element.querySelector('input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])') || element.querySelector('#ees-work-dialog-body')).focus({preventScroll:true});
    });
  }

  return Object.freeze({$,esc,clone,newId,categories,procedureQuestions,executionActorLabel,levels,statuses,icon,button,finished,lineage,badge,safeURL,time,dialog,closeDialog,helpQuestion,showHelp,closeHelp,reanchorHelp,dismissHelp,syncHelpState,menuEvent});
})();

function workStatusHTML(status,label=''){
  const {esc,icon,statuses}=workUI;
  const glyph=['completed','effect_verified'].includes(status)?'d553d':['failed'].includes(status)?'44a96':['awaiting_input','awaiting_confirmation','review_required','review','waiting_input','waiting_confirmation'].includes(status)?'9c63b':['running','in_progress'].includes(status)?'8f8a1':['unknown','missed','partial'].includes(status)?'d448c':'40ef1';
  return `<span class="ew-status" data-status="${esc(status)}">${icon(glyph)}<span>${esc(label || statuses[status] || status || '미실행')}</span></span>`;
}
function workAutoStatusHTML(status){
  const labels={failed:'실패',missed:'놓침',running:'실행 중',succeeded:'정상'},asset={failed:'7495b',succeeded:'c6340',running:'478bf',missed:'ce467'}[status];
  return asset?`<span class="ew-auto-status" data-status="${status}" title="마지막 자동 실행 · ${labels[status]}">${workUI.icon(asset,labels[status])}</span>`:'';
}
function workExecutionModelHTML(operations={},selected=''){
  const {esc}=workUI,models=operations.models || [];
  if(operations.error)return `<p class="ew-warning">모델·실행 연결 조회 실패 · ${esc(operations.error)}</p>`;
  if(!models.length)return '<p class="ew-warning">사용할 수 있는 모델이 없습니다. Native 모델 연결과 권한을 확인해 주세요.</p>';
  if(models.length===1)return `<p class="ew-model-select" data-execution-model="${esc(models[0].id)}">AI 모델 · ${esc(models[0].name || models[0].id)}</p>`;
  return `<label class="ew-model-select">AI 모델 <select id="ees-work-execution-model"><option value="">모델 선택</option>${models.map(model=>`<option value="${esc(model.id)}"${model.id===selected?' selected':''}>${esc(model.name || model.id)}</option>`).join('')}</select></label>`;
}
function workAuthoredSchema(schema={}){
  const variants=Array.isArray(schema.anyOf)?schema.anyOf:[schema],base=variants.find(item=>item.type!=='null') || schema;
  return {base,nullable:variants.some(item=>item.type==='null'||item.enum?.includes(null))};
}
function workAuthoredValueValid(value,schema={}){
  if(Array.isArray(schema.anyOf))return schema.anyOf.some(item=>workAuthoredValueValid(value,item));
  if(Array.isArray(schema.enum)&&!schema.enum.some(item=>workValuesEqual(item,value)))return false;
  const type=schema.type;
  if(type==='null')return value===null;
  if(type==='array')return Array.isArray(value)&&value.every(item=>workAuthoredValueValid(item,schema.items || {}))&&(schema.minItems===undefined||value.length>=schema.minItems)&&(schema.maxItems===undefined||value.length<=schema.maxItems);
  if(type==='integer'&&!Number.isInteger(value)||type==='number'&&(typeof value!=='number'||!Number.isFinite(value))||type==='boolean'&&typeof value!=='boolean'||type==='string'&&typeof value!=='string')return false;
  if(typeof value==='number'&&(schema.minimum!==undefined&&value<schema.minimum||schema.maximum!==undefined&&value>schema.maximum))return false;
  if(typeof value==='string'&&(schema.minLength!==undefined&&value.length<schema.minLength||schema.maxLength!==undefined&&value.length>schema.maxLength))return false;
  return true;
}
function workAuthoredListText(values,schema){
  const {base}=workAuthoredSchema(schema?.items || {});
  return Array.isArray(values)?values.map(value=>value===null?'값 없음':base.type==='boolean'?(value?'예':'아니요'):String(value)).join('\n'):'';
}
function workReadAuthoredList(raw,schema){
  if(raw==='')return [];
  const {base,nullable}=workAuthoredSchema(schema.items || {});
  return raw.split(/\r?\n/).map(line=>{
    const value=line.trim();if(nullable&&value==='값 없음')return null;
    if(base.type==='string')return line;
    if(base.type==='boolean'){if(['예','true'].includes(value.toLowerCase()))return true;if(['아니요','false'].includes(value.toLowerCase()))return false;throw new Error('각 줄에 예 또는 아니요를 입력해 주세요.');}
    if(['number','integer'].includes(base.type)&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))return Number(value);
    throw new Error('각 줄에 허용된 값을 하나씩 입력해 주세요.');
  });
}
function workAuthoredInputHTML(field,value,{disabled=false,prefix='run',proposal=null,applied=false}={}){
  const {esc}=workUI,{base,nullable}=workAuthoredSchema(field.authored_schema),id=`ew-${prefix}-${field.id}`,options=field.options || [],off=disabled?' disabled':'',controlOff=disabled||!field.required&&value===undefined||nullable&&value===null?' disabled':'',required=field.required&&!nullable&&base.type!=='array'&&(base.type!=='string'||field.type==='single')?' required':'',attrs=`name="${esc(field.id)}" data-work-input data-input-type="${esc(field.type)}" data-value-present="${value!==undefined}" data-authored-schema="${esc(JSON.stringify(field.authored_schema))}" data-authored-required="${Boolean(field.required)}" data-authored-disabled="${Boolean(disabled)}" id="${esc(id)}"${required}${controlOff}`,option=item=>typeof item==='object'&&item!==null?{value:item.value ?? item.id,label:item.label ?? item.name ?? item.id}:{value:item,label:item};
  let control='';
  if(['single','multi'].includes(field.type)){
    const choices=options.map(option),selected=field.type==='multi'?(Array.isArray(value)?value:[]):value===undefined||value===null?[]:[value];
    for(const old of selected)if(!choices.some(item=>workValuesEqual(item.value,old)))choices.push({value:old,label:'이전 선택 · 현재 목록 확인 필요'});
    control=`<select ${attrs}${field.type==='multi'?' multiple':''}>${field.type==='single'?'<option value="">선택 안 함</option>':''}${choices.map(item=>`<option value="${esc(JSON.stringify(item.value))}"${selected.some(old=>workValuesEqual(old,item.value))?' selected':''}>${esc(item.label)}</option>`).join('')}</select>`;
  }else if(field.type==='boolean')control=`<select ${attrs}><option value="">선택 안 함</option><option value="true"${value===true?' selected':''}>예</option><option value="false"${value===false?' selected':''}>아니요</option></select>`;
  else if(base.type==='array'){const display=workAuthoredListText(value,base),item=workAuthoredSchema(base.items || {}).base;control=`<textarea ${attrs}${Array.isArray(value)?` data-authored-list-value="${esc(JSON.stringify(value))}" data-authored-list-text="${esc(display)}"`:''} rows="3" placeholder="한 줄에 하나씩 입력">${esc(display)}</textarea><small>${item.type==='boolean'?'한 줄에 예 또는 아니요를 입력해 주세요.':item.type==='number'||item.type==='integer'?'한 줄에 숫자를 하나씩 입력해 주세요.':'한 줄에 값을 하나씩 입력해 주세요.'}</small>`;}
  else control=`<input ${attrs} type="${field.type==='number'?'number':'text'}"${field.type==='number'?` step="${base.type==='integer'?'1':'any'}"${base.minimum!==undefined?` min="${esc(base.minimum)}"`:''}${base.maximum!==undefined?` max="${esc(base.maximum)}"`:''}`:''} value="${esc(value ?? '')}">`;
  return `<label class="ew-input-row ew-authored-input${proposal?' ew-input-proposed':''}" for="${esc(id)}"><span>${esc(field.question || field.name || field.id)}${field.required?'<span aria-label="필수"> *</span>':''}</span><span class="ew-input-control">${applied?'<small class="ew-input-proposal-source">도우미</small>':''}${!field.required?`<span class="ew-authored-null"><input type="checkbox" name="${esc(field.id)}" data-work-input data-authored-present-for="${esc(field.id)}" aria-label="${esc((field.name || field.id)+' 값 지정')}"${value!==undefined?' checked':''}${off}>값 지정</span>`:''}${control}${nullable?`<span class="ew-authored-null"><input type="checkbox" name="${esc(field.id)}" data-work-input data-authored-null-for="${esc(field.id)}" aria-label="${esc((field.name || field.id)+' 값 없음')}"${value===null?' checked':''}${off}>값 없음</span>`:''}${field.help?`<small>${esc(field.help)}</small>`:''}${proposal?`<small class="ew-input-proposal-value">제안 · ${esc(workInputProposalValue(field,proposal.value))}</small>`:''}</span></label>`;
}
function workInputHTML(field,value,{disabled=false,prefix='run',people=[],lookup=null,proposal=null,applied=false,bare=false,invalid=''}={}){
  if(field.authored_schema)return workAuthoredInputHTML(field,value,{disabled,prefix,proposal,applied});
  const dynamic=['single','multi'].includes(field.type)&&field.options_source&&field.options_source!=='manual';
  const {esc}=workUI,id=`ew-${prefix}-${field.id}`,required=field.required?' required':'',off=disabled||(dynamic&&lookup?.status!=='ready')?' disabled':'',name=`name="${esc(field.id)}" data-work-input data-value-present="${value!==undefined}" data-input-type="${esc(field.type)}" id="${esc(id)}"${proposal?` aria-describedby="${esc(id)}-proposal"`:""}${invalid?` aria-invalid="true" aria-describedby="${esc(id)}-error"`:''}${required}${off}`;
  // A short example the author gave is shown inside the empty field (2026-11-19).
  const example=typeof field.example==='string'&&field.example.trim()?` placeholder="예: ${esc(field.example.trim())}"`:'';
  const valueText=v=>typeof v==='string'?v:JSON.stringify(v),choice=option=>typeof option==='object'&&option!==null?{value:option.value ?? option.id,label:option.label ?? option.name ?? option.id}: {value:option,label:option};
  let control='';
  if(field.type==='boolean')control=`<select ${name}><option value="">선택 안 함</option><option value="true"${value===true?' selected':''}>예</option><option value="false"${value===false?' selected':''}>아니요</option></select>`;
  else if(['single','multi','person'].includes(field.type)){
    const options=(field.type==='person'?(field.options?.length?field.options:people):(dynamic?(lookup?.status==='ready'?lookup.options:[]):field.options || [])).map(choice);
    const previous=field.type==='multi'?(Array.isArray(value)?value:[]):value===undefined?[]:[value];
    for(const old of previous)if(!options.some(option=>JSON.stringify(option.value)===JSON.stringify(old)))options.push({value:old,label:'이전 선택 · 현재 목록 확인 필요',stale:true});
    control=`<select ${name}${field.type==='multi'?' multiple':''}>${field.type!=='multi'?'<option value="">선택 안 함</option>':''}${options.map(option=>`<option value="${esc(JSON.stringify(option.value))}"${(field.type==='multi'?Array.isArray(value)&&value.some(v=>JSON.stringify(v)===JSON.stringify(option.value)):JSON.stringify(value)===JSON.stringify(option.value))?' selected':''}${option.stale?' data-stale-option':''}>${esc(option.label)}</option>`).join('')}</select>`;
  }else if(field.type==='json_object')control=`<textarea ${name} rows="3" placeholder='{"key":"value"}'>${esc(value===undefined?'':JSON.stringify(value,null,2))}</textarea>`;
  else if(field.type==='list')control=`<textarea ${name} rows="3" placeholder="한 줄에 하나씩 입력">${esc(Array.isArray(value)?value.map(valueText).join('\n'):value ?? '')}</textarea>`;
  else control=`<input ${name}${example} type="${field.type==='number'?'number':field.type==='datetime'?(/^\d{4}-\d{2}-\d{2}$/.test(value || '')?'date':/(Z|[+-]\d{2}:\d{2})$/.test(value || '')?'text':'datetime-local'):'text'}"${field.type==='number'?` step="${field.integer?'1':'any'}"${field.minimum!==undefined?` min="${esc(field.minimum)}"`:''}${field.maximum!==undefined?` max="${esc(field.maximum)}"`:''}`:''} value="${esc(value ?? '')}">${field.unit?`<span class="ew-unit">${esc(field.unit)}</span>`:''}`;
  if(dynamic)control+=`<small class="ew-option-source" role="status">${esc(lookup?.status==='ready'?`현재 권한으로 조회 · ${lookup.source?.kind || field.options_source} · ${lookup.options.length}개`:lookup?.status==='failed'?`목록 조회 실패 · ${lookup.error}`:'선택 목록을 확인하는 중입니다.')}</small>${!disabled?workUI.button('목록 다시 조회','reload_options',`data-field-id="${esc(field.id)}" class="ew-text"${lookup?.status==='loading'?' disabled':''}`):''}`;
  if(bare)return control;
  return `<label class="ew-input-row${proposal?' ew-input-proposed':''}"${proposal?` data-proposal-field="${esc(field.id)}"`:''} for="${esc(id)}"><span>${esc(field.name || field.id)}${field.required?'<span aria-label="필수"> *</span>':''}</span><span class="ew-input-control">${applied?'<small class="ew-input-proposal-source">도우미</small>':''}${control}${proposal?`<small id="${esc(id)}-proposal" class="ew-input-proposal-value">제안 · ${esc(workInputProposalValue(field,proposal.value,{people,lookup}))}</small>`:''}${field.help?`<small>${esc(field.help)}</small>`:''}</span></label>`;
}
function workInputProposalValue(field,value,{people=[],lookup=null}={}){
  const options=field.type==='person'?(field.options?.length?field.options:people):(lookup?.options || field.options || []);
  const text=item=>{
    const option=options.find(option=>workValuesEqual(typeof option==='object'&&option!==null?option.value ?? option.id:option,item));
    if(option!==undefined)return typeof option==='object'?option.label || option.name || option.id:String(option);
    if(Array.isArray(item))return item.map(text).join(' · ');
    if(typeof item==='boolean')return item?'예':'아니요';
    if(item&&typeof item==='object')return Object.values(item).map(text).join(' · ');
    return item==null?'':String(item);
  };
  return text(value);
}
function workInputProposalBar(proposal,node,{disabled=false}={}){
  const {button}=workUI,count=Object.keys(proposal.values || {}).length;
  return `<footer class="ew-job-actions ew-input-proposal-bar"><p>업무 도우미 입력 제안 · ${count}칸 · 반영하거나 버린 뒤 ${node.result_block==='change_request'?'요청합니다':'저장합니다'}</p>${button('버리기','discard_input_proposal','class="ew-secondary"')}${button('반영','apply_input_proposal',`data-mutation class="ew-primary"${disabled?' disabled data-own-disabled="true"':''}`)}</footer>`;
}
function workReadInputs(container){
  const values={};
  for(const field of container.querySelectorAll('[data-work-input]')){
    if(field.dataset.authoredNullFor||field.dataset.authoredPresentFor)continue;const key=field.name,type=field.dataset.inputType;
    if(field.dataset.authoredSchema){
      if(field.dataset.authoredDisabled==='true'||field.disabled&&field.dataset.authoredDisabled===undefined)continue;
      try{
        const schema=JSON.parse(field.dataset.authoredSchema),{base,nullable}=workAuthoredSchema(schema),nullField=Array.from(container.querySelectorAll('[data-authored-null-for]')).find(item=>item.dataset.authoredNullFor===key),presentField=Array.from(container.querySelectorAll('[data-authored-present-for]')).find(item=>item.dataset.authoredPresentFor===key),raw=field.value;
        let value;
        if(field.dataset.authoredDisabled!==undefined)field.disabled=Boolean(field.dataset.authoredRequired!=='true'&&presentField&&!presentField.checked||nullable&&nullField?.checked);
        if(field.dataset.authoredRequired!=='true'&&presentField&&!presentField.checked){field.setCustomValidity?.('');continue;}
        if(nullable&&nullField?.checked)value=null;
        else if(type==='multi')value=Array.from(field.selectedOptions).map(item=>JSON.parse(item.value));
        else if(base.type==='array')value=field.dataset.authoredListValue!==undefined&&raw===field.dataset.authoredListText?JSON.parse(field.dataset.authoredListValue):workReadAuthoredList(raw,base);
        else if(base.type==='string'&&type!=='single')value=raw;
        else if(raw===''){
          if(field.dataset.authoredRequired==='true'||presentField?.checked)throw new Error('값을 입력하거나 선택해 주세요.');
          field.setCustomValidity?.('');continue;
        }else if(type==='single'||type==='boolean')value=JSON.parse(raw);
        else if(base.type==='integer'||base.type==='number')value=Number(raw);
        else value=raw;
        if(!workAuthoredValueValid(value,schema))throw new Error('입력 형식과 허용된 값을 확인해 주세요.');
        values[key]=value;field.setCustomValidity?.('');
      }catch(error){field.setCustomValidity?.(error.message || '입력값을 확인해 주세요.');throw error;}
      continue;
    }
    if(field.disabled)continue;
    if(type==='multi'){values[key]=[...field.selectedOptions].map(option=>JSON.parse(option.value));continue;}
    if(field.value===''&&!(field.dataset.valuePresent==='true'&&['text','list'].includes(type)))continue;
    if(type==='boolean')values[key]=field.value==='true';
    else if(['single','person'].includes(type))values[key]=JSON.parse(field.value);
    else if(type==='number'){const number=Number(field.value);if(!Number.isFinite(number))throw new Error('숫자 입력을 확인해 주세요.');values[key]=number;}
    else if(type==='json_object'){
      let parsed;
      try{parsed=JSON.parse(field.value);}catch{throw new Error('JSON 객체 형식을 확인해 주세요.');}
      if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('JSON 객체를 입력해 주세요.');
      values[key]=parsed;
    }
    else if(type==='list')values[key]=field.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
    else values[key]=field.value;
  }
  return values;
}
function workInputProposal(payload,run,jobId,tools=[]){
  const node=run?.definition?.nodes?.[jobId],fields=node?.result_block==='change_request'?(workRequestFields(node,tools) || []):node?.inputs || [],allowed=new Set(fields.filter(field=>!field.constant&&(field.scope || 'run')==='run').map(field=>field.id));
  if(payload?.proposal_kind!=='inputs'||payload.run_id!==run?.id||payload.workflow_id!==run.workflow_id||payload.job_id!==jobId||payload.base_revision!==run.revision||!payload.proposal||typeof payload.proposal!=='object'||Array.isArray(payload.proposal)||Object.keys(payload.proposal).some(key=>!allowed.has(key)))throw new Error('현재 진행 건·작업·저장 버전과 다른 입력 제안입니다.');
  return workUI.clone(payload.proposal);
}

function workSettingsOverrides(settings,draft,fields){
  const values={...(settings.overrides || {})};
  for(const field of fields || [])if(['workflow','factory'].includes(field.scope)){
    if(!Object.hasOwn(draft,field.id))delete values[field.id];
    else if(JSON.stringify(draft[field.id])!==JSON.stringify(settings.values?.[field.id]))values[field.id]=workUI.clone(draft[field.id]);
  }
  return values;
}

function workRequestFields(node,tools=[]){
  if(node.api_binding)return (node.inputs||[]).filter(field=>Object.values(node.api_binding.inputs).some(source=>source.input===field.id));
  const contract=tools.find(tool=>tool.id===(node.tool_contract_id || node.tool_reference?.contract_id)),schema=contract?.input_schema;
  if(!schema||schema.type!=='object'||!schema.properties)return null;
  const fields=Object.entries(schema.properties).map(([argument,spec])=>{
    const binding=node.argument_bindings?.[argument],constant=binding&&Object.hasOwn(binding,'constant'),id=typeof binding==='string'?binding:binding?.input || argument,field=constant?{id,name:argument,scope:'run',constant:true,value:binding.constant}:(node.inputs || []).find(field=>field.id===id);
    if(!field)return null;
    const type=spec.enum?'single':{integer:'number',number:'number',boolean:'boolean',array:'list',string:spec.format==='date-time'?'datetime':'text'}[spec.type];
    if(!type)return null;
    return {...field,id,name:spec.title || field.name || argument,type,required:(schema.required || []).includes(argument),help:spec.description || field.help,options:spec.enum || field.options,minimum:spec.minimum,maximum:spec.maximum,integer:spec.type==='integer',argument};
  });
  return fields.some(field=>!field)?null:fields;
}
function workPartialSourceHTML(attempt,run={}){
  const confirmed=attempt?.snapshot?.partial_prerequisites;if(confirmed?.length)return workNoticeHTML('부분 결과에서 시작함',confirmed.map(source=>source.name || source.job_id).join(' · '));
  const sources=Object.entries(attempt?.snapshot?.prerequisite_sources || {}).filter(([,source])=>{const evidence=(run.attempts || []).find(item=>item.id===source.attempt_id);return source.status==='partial'||evidence?.status==='partial'||evidence?.result?.completeness==='partial';});
  return sources.length?workNoticeHTML('부분 결과에서 시작함',sources.map(([id])=>attempt.snapshot.definition?.nodes?.[id]?.name || id).join(' · ')):'';
}
function workChecklistHTML(items,saved={},human=false){
  const {esc,safeURL,icon}=workUI;
  const status=(value,label)=>`<span class="ew-status" data-status="${esc(value)}">${icon(['completed','succeeded','success'].includes(value)?'f4cb1':value==='failed'?'44a96':value==='unknown'?'3dae2':'40ef1')}<span>${esc(label || workUI.statuses[value] || value)}</span></span>`;
  if(!items.length)return `<p class="ew-empty">${human?'항목별 확인 기준이 등록되지 않았습니다. 작업의 확인 기준을 따릅니다.':'아직 저장된 결과가 없습니다.'}</p>`;
  return `<div class="ew-check-block"><header><strong>${human?'확인할 항목':'확인 항목'}</strong><small>${esc(workUI.time(saved.updated_at || saved.created_at))}</small></header>${items.map(item=>{const decision=saved.decisions?.[item.id],itemStatus=decision?.verdict || item.status || 'unknown';return `<article class="ew-check-item">${status(itemStatus,item.name || item.title || item.id)}${item.criterion || item.pass_criteria?`<p>통과 기준 · ${esc(item.criterion || item.pass_criteria)}</p>`:''}${decision?`<small>확인 · ${esc(decision.actor_id)} · ${esc(workUI.time(decision.created_at))}${decision.note?' · '+esc(decision.note):''}</small>`:''}${(item.evidence || []).map(e=>`<details class="ew-check-evidence"><summary>${status(e.status || 'unknown',e.name || e.label || '도구 결과')}<span class="ew-check-chevron">${icon('1a06f')}</span><small>${esc(e.tool_id || '')}</small></summary><p>한 일 · ${esc(e.action || e.description || '기록 없음')}</p><p>정상 실행 기준 · ${esc(e.success_criterion || '기록 없음')}</p><p>실제 결과 · ${esc(typeof e.result==='object'?JSON.stringify(e.result):e.result || e.summary || '미확인')}</p></details>`).join('')}${safeURL(item.url)?`<a href="${esc(safeURL(item.url))}" target="_blank" rel="noopener noreferrer">근거 열기</a>`:''}</article>`;}).join('')}</div>`;
}
function workValuesEqual(left,right){
  const order=value=>Array.isArray(value)?value.map(order):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
  return JSON.stringify(order(left))===JSON.stringify(order(right));
}
function createWorkInputDrafts(){
  const entries=new Map(),{clone}=workUI,same=workValuesEqual;
  return Object.freeze({
    edit(key,inputs,revision,base){const old=entries.get(key);entries.set(key,{inputs:clone(inputs),revision:old?.revision ?? revision,base:old?.base ?? clone(base),serial:(old?.serial || 0)+1});},
    read(key,values,revision){let entry=entries.get(key);if(entry&&same(entry.inputs,values)){entries.delete(key);entry=null;}else if(entry&&entry.revision!==revision&&same(entry.base,values)){entry.revision=revision;}return entry?{...clone(entry),dirty:!same(entry.inputs,values),conflict:entry.revision!==revision&&!same(entry.base,values)}:{inputs:clone(values || {}),revision,dirty:false,conflict:false,serial:0};},
    acknowledge(key,serial,revision,values){const entry=entries.get(key);if(!entry)return;if(entry.serial===serial)entries.delete(key);else{entry.revision=revision;entry.base=clone(values);}},
    discard:key=>entries.delete(key),hasDirty:prefix=>[...entries].some(([key,entry])=>key.startsWith(prefix)&&!same(entry.inputs,entry.base)),clear:()=>entries.clear()
  });
}
function workNoticeHTML(title,detail='',tone='attention'){
  const {esc}=workUI;return `<div class="ew-notice" data-tone="${esc(tone)}" role="status"><strong>${esc(title)}</strong>${detail?`<p>${esc(detail)}</p>`:''}</div>`;
}
function workReasonText(reason,messages={},params={}){
  if(Object.hasOwn(messages,reason))return messages[reason].replace(/\{(\w+)\}/g,(_,key)=>String(params[key] ?? '미확인'));
  return ({delivery_unconfigured:'송부 연결 필요 · 본문 검토만 저장했습니다.',effect_criterion_not_met:'효과 확인 실패 · 정한 완료 기준을 충족하지 못했습니다.',effect_criterion_required:'효과 확인 기준을 설정해 주세요.',effect_observation_unknown:'효과 확인 결과가 미확인입니다.',ees_connector_unconfigured:'EES 요청 연결이 아직 설정되지 않았습니다.',direct_executor_unconfigured:'직접 실행 · 예외 도구의 실행 연결 확인 필요. 실제 작업을 실행하지 않았습니다.',request_result_unknown:'요청 결과가 미확인입니다. 같은 작업의 상태를 확인해 주세요.',ees_response_invalid:'EES 응답을 확인하지 못했습니다.',ees_status_unavailable:'EES 상태를 조회하지 못했습니다.',read_retry_deadline:'조회 제한 시간이 지났습니다. 결과를 확인해 주세요.',read_retry_source_changed:'입력이나 근거가 바뀌어 자동 재조회를 중단했습니다.',zero_selection_policy_required:'선택 항목이 없는 목록의 완료 정책이 정해지지 않았습니다.'})[reason] || reason || '';
}
function workPersonLabel(person,people=[]){
  const found=people.find(item=>item.value?.kind===person?.kind&&item.value?.id===person?.id);
  return found?.label || found?.name || '이름 확인 필요';
}
function workAssignmentHTML(node,saved,people=[]){
  const {esc}=workUI;
  return `${node.assignee?`<p class="ew-assignee">배정된 ${node.assignee.kind==='group'?'그룹':'담당자'} · ${esc(workPersonLabel(node.assignee,people))}</p>`:''}${saved.claim_actor?`<p class="ew-claimant">현재 담당 · ${esc(workPersonLabel({kind:'user',id:saved.claim_actor},people))}</p>`:''}`;
}
function workListSourceAttempt(run,attemptId){
  const attempts=run?.attempts || [],seen=new Set();let attempt=attempts.find(item=>item.id===attemptId);
  while(attempt){
    if(attempt.evidence_access||seen.has(attempt.id))return null;seen.add(attempt.id);
    const previous=attempt.result?.amendment?.previous_attempt;if(!previous)return attempt;
    const parent=attempts.find(item=>item.id===previous&&item.job_id===attempt.job_id);if(!parent)return null;attempt=parent;
  }
  return null;
}
function workListItems(result={}){
  const actual=Array.isArray(result.items)?result.items:[],ids=new Set(actual.map(item=>item.id));
  return [...actual.map(item=>({...workUI.clone(item),selected:item.selected!==false,manual:item.source?.kind==='human_added'||item.manual===true})),...(Array.isArray(result.suggestions)?result.suggestions:[]).filter(item=>item&&typeof item.id==='string'&&!ids.has(item.id)).map(item=>({...workUI.clone(item),selected:false,candidate:true}))];
}
function workApiResultTable(result, fields, selection=null) {
  const {esc}=workUI;
  const rows=selection?.items || result?.items;
  if(!Array.isArray(rows))return '';
  if(!rows.length)return '<p>조회 결과가 없습니다.</p>';
  const value=v=>v===null?'—':typeof v==='object'?JSON.stringify(v):String(v??'');
  const cell=(item,path)=>'<td>'+esc(value(item.row?.[path]))+'</td>';
  const include=item=>`<td><input type="checkbox" data-item-confirm data-list-include data-item-id="${esc(item.id)}" aria-label="${esc(item.title||item.id)} 포함" ${item.selected!==false?'checked':''} ${selection?.readonly?'disabled':''}></td>`;
  const headers=fields.map(path=>'<th>'+esc(result.field_labels?.[path] || path)+'</th>').join('');
  return `<div class="ew-api-table"><table class="ew-list-table"><thead><tr>${selection?'<th>포함</th>':''}${headers}</tr></thead><tbody>${rows.map(item=>'<tr>'+(selection?include(item):'')+fields.map(path=>cell(item,path)).join('')+'</tr>').join('')}</tbody></table></div>`;
}
function workListHTML(saved={}, {readOnly=false,listDraft=null,sourceCount,sharedSearch=false,target=''}={}){
  if(saved.evidence_access)return workNoticeHTML('현재 원본 접근 권한을 확인해 주세요','이전 목록이나 작성 중인 선택을 현재 근거로 대신 표시하지 않습니다.');
  const {esc,button,safeURL}=workUI,result=saved.result || {},items=listDraft?.items || workListItems(result),included=items.filter(item=>item.selected),extra=items.filter(item=>item.selected&&item.candidate);
  const confirmed=Object.keys(saved.decisions || {}).length>0,readonly=readOnly||confirmed,queried=sourceCount===undefined?(result.items || []).filter(item=>item.source?.kind!=='human_added'&&!item.manual).length:sourceCount;
  if(['failed','unknown'].includes(saved.status))return workNoticeHTML(sharedSearch?`${target || 'Confluence'}에서 결과를 받지 못했습니다`:'조회 결과를 확인하지 못했습니다','지난 회차 목록이나 이전 결과는 보여주지 않습니다. 현재 조회 권한과 연결 상태를 확인해 주세요.',saved.status==='failed'?'danger':'attention');
  if(!items.length&&!Array.isArray(result.items))return '<p class="ew-empty">아직 저장된 결과가 없습니다.</p>';
  const noResults=sharedSearch&&queried===0,partial=sharedSearch&&queried>0&&saved.status!=='completed'&&(saved.status==='partial'||result.completeness==='partial');
  const resultNotice=noResults?`<span class="ew-badge">결과 없음</span>${workNoticeHTML('찾은 문서가 없습니다.')}`:partial?`<span class="ew-badge">부분 결과</span>${workNoticeHTML(`찾은 문서 앞쪽 ${queried}건`,'더 있을 수 있습니다. 필요한 문서를 골라 확정하면 다음 작업으로 넘어갑니다. 이 작업은 기록에 ‘부분 결과’로 남습니다.')}`:'';
  const row=item=>`<tr data-candidate="${Boolean(item.candidate)}"><td><input type="checkbox" id="ees-list-${esc(item.id)}" data-item-confirm data-list-include data-item-id="${esc(item.id)}" aria-label="${esc(item.id)} 포함"${item.selected?' checked':''}${readonly?' disabled':''}></td><td>${safeURL(item.url)?`<a href="${esc(safeURL(item.url))}" target="_blank" rel="noopener noreferrer">${esc(item.id)}</a>`:esc(item.id)}</td><td>${esc(item.name || item.title || item.id)}${item.candidate?`<small>${esc(item.reason || item.note || '목록 포함 여부를 사람이 확인해 주세요.')}</small><span class="ew-badge">확인 후보 · 미확정</span>`:''}${item.manual?'<small>사람이 추가 · 원본 조회 확인 전</small>':''}</td><td>${esc(item.status_name || item.status || '미확인')}</td></tr>`;
  return `<div class="ew-list-confirm">${resultNotice}${!sharedSearch&&result.scope==='single_page'?'<p class="ew-muted">완결성 · 한 쪽 — 이번 검색에서 받은 페이지 목록입니다.</p>':''}<p>${queried===null?'원본 조회 건수 확인 필요':`조회 ${esc(queried)}건`} · 빼거나 더할 항목을 고른 뒤 확정</p><table class="ew-list-table"><thead><tr><th><span class="sr-only">포함</span></th><th>항목</th><th>제목</th><th>상태</th></tr></thead><tbody>${items.filter(item=>!item.candidate).map(row).join('')}</tbody></table>${items.some(item=>item.candidate)?`<h4>조회 조건 외 확인 후보 ${items.filter(item=>item.candidate).length}</h4><table class="ew-list-table ew-list-candidate"><tbody>${items.filter(item=>item.candidate).map(row).join('')}</tbody></table>`:''}${!readonly?`<button type="button" data-action="add_list_item" class="ew-text">${workUI.icon('b456d')} 번호로 항목 추가</button>`:''}<div class="ew-list-toolbar"><small>포함 ${included.length} · 추가 ${extra.length+items.filter(item=>item.manual&&item.selected&&!item.candidate).length} · 제외 ${items.filter(item=>!item.selected&&!item.candidate&&!item.manual).length}</small>${confirmed?'<span class="ew-badge">사람 확정 기록 있음</span>':!readonly?button('선택 목록 저장','save_list_selection','data-mutation class="ew-secondary"')+button(noResults?'찾은 문서 없음 확인':`목록 확정 (${included.length}건)`,'confirm_list',`data-mutation class="ew-primary"${!included.length&&!sharedSearch?' disabled data-own-disabled="true"':''}`):''}</div>${!included.length&&!confirmed&&!sharedSearch?workNoticeHTML('선택 항목이 없는 목록의 완료 정책이 정해지지 않았습니다','선택 상태는 저장할 수 있지만 확정은 보류합니다.'):''}${!sharedSearch&&(saved.status==='partial'||saved.result?.completeness==='partial')?workNoticeHTML('부분 결과 · 미확인 항목이 남아 있습니다','목록을 확인해도 조회가 완전한 결과로 바뀌지는 않습니다.'):''}</div>`;
}
function workReviewDraftHTML(job,saved,{readOnly=false,reviewDraft=null}={}){
  if(saved.evidence_access)return workNoticeHTML('현재 원본 접근 권한을 확인해 주세요','이전 AI 본문과 편집 중인 초안을 표시하지 않습니다.');
  if(['failed','unknown','running'].includes(saved.status))return workNoticeHTML(saved.status==='running'?'초안을 준비하고 있습니다':'초안 결과를 확인하지 못했습니다','이전 본문을 현재 초안으로 대신 표시하지 않습니다.',saved.status==='failed'?'danger':'attention');
  const delivery=job.completion?.kind==='delivery',canAct=!readOnly;
  readOnly=readOnly||Boolean(saved.decisions?.job)||saved.result_stale||saved.status==='review_required';
  const {esc,button}=workUI,result=saved.result || {},text=reviewDraft?.inputs?.text ?? saved.review_draft?.text ?? result.text ?? result.draft ?? result.summary ?? '',revision=saved.review_draft?.revision || 0;
  return `<div class="ew-dispatch-draft">${saved.result_stale||saved.status==='review_required'?workNoticeHTML('입력이나 선행 근거가 바뀌었습니다','이전 본문은 보존되어 있습니다. 새 근거로 다시 실행한 뒤 검토해 주세요.'):''}<div class="ew-draft-summary"><h4>초안 검토</h4>${workUI.icon('b22ad')}<small>${saved.decisions?.job?(delivery?'본문 검토 확정 · 송부 전':'사람 확정 기록 있음'):'AI 초안 · 사람 미확정'}${result.model?.name?' · '+esc(result.model.name):''}${saved.review_draft?` · ${esc(workUI.time(saved.review_draft.updated_at || saved.review_draft.created_at))} 저장`:''}</small></div>${saved.attempt_id?`<label class="ew-review-text"><span class="sr-only">검토 초안 본문</span><textarea id="ees-review-text" rows="9" data-review-revision="${revision}"${readOnly?' readonly':''}>${esc(text)}</textarea></label>`:`<p>${esc(text || '저장된 AI 제안이 없습니다.')}</p>`}${reviewDraft?.conflict?workNoticeHTML('다른 사람이 초안을 변경했습니다','작성 중인 본문은 보존했습니다. 최신 기록을 확인하고 다시 저장해 주세요.'):'<p class="ew-muted">수정한 본문은 자동 저장됩니다. AI 원문과 당시 판정 근거는 실행 기록에 남습니다.</p>'}${saved.attempt_id&&canAct?`<div class="ew-draft-actions">${!readOnly?`<small role="status">${reviewDraft?.conflict?'자동 저장 충돌 · 작성한 본문 보존':reviewDraft?.dirty?'자동 저장 대기 중':'자동 저장됨'}</small>`:''}${delivery?button('검토하고 보내기','send_review_draft','disabled data-own-disabled="true" aria-describedby="ees-dispatch-block"'):''}</div>`:''}${delivery?'<p id="ees-dispatch-block" class="ew-notice" data-tone="attention">본문 검토와 송부 완료는 다릅니다. 송부 방식과 실제 송부 연결이 정해져야 보낼 수 있습니다.</p>':''}</div>`;
}
function workAuthoredURL(value){
  if(typeof value!=='string'||/[\s\\\x00-\x1f]/.test(value))return '';
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password?url.href:'';}catch(_){return '';}
}
function workAuthoredPath(value,path){return String(path || '').split('.').filter(Boolean).reduce((item,key)=>item&&typeof item==='object'&&Object.hasOwn(item,key)?item[key]:undefined,value);}
function workAuthoredResultHTML(attempt,{compact=false}={}){
  const {esc}=workUI,tool=attempt?.snapshot?.shared_tool,result=attempt?.result;
  if(attempt?.evidence_access)return workNoticeHTML('현재 계정으로 근거를 다시 확인해야 합니다.');
  if(!attempt||attempt.status==='running')return `<p class="ew-authored-result-pending" role="status">${attempt?'조회 중입니다. 이번 실행 결과는 아직 없습니다.':'아직 실행하지 않았습니다.'}</p>`;
  if(!tool||tool.source!=='authored'||!tool.output_ui||!result)return workNoticeHTML('실행 당시 결과 표시 정보를 확인할 수 없습니다.');
  if(['failed','blocked','unknown','cancelled'].includes(attempt.status)||['failed','blocked','unknown'].includes(result.status))return workNoticeHTML(attempt.status==='blocked'||result.status==='blocked'?'조회 실행이 차단되었습니다':attempt.status==='failed'||result.status==='failed'?'조회 결과를 받지 못했습니다':'조회 완료 여부를 확인하지 못했습니다',(result.errors || []).map(item=>item.message).filter(Boolean).join(' ') || '연결 상태와 입력값을 확인해 주세요.',attempt.status==='failed'?'danger':'attention');
  const fields=(tool.output_ui.fields || []).filter(field=>!field.hidden),title=fields.find(field=>field.role==='title'),category=fields.find(field=>field.role==='category'),link=fields.find(field=>field.role==='url'),others=fields.filter(field=>!['title','category','url'].includes(field.role)),items=Array.isArray(result.items)?result.items:[],partial=attempt.status==='partial'||result.completeness==='partial',display=value=>value!==null&&typeof value==='object'?JSON.stringify(value):String(value ?? ''),duration=Number.isFinite(result.duration_ms)?result.duration_ms:Number.isFinite(attempt.duration_ms)?attempt.duration_ms:Date.parse(attempt.finished_at)-Date.parse(attempt.started_at || attempt.created_at),time=Number.isFinite(duration)&&duration>=0?' · '+(duration/1000).toFixed(1)+'초':'';
  const rows=items.map(item=>{const row=item.row || {},href=link&&workAuthoredURL(workAuthoredPath(row,link.path));return `<article class="ew-authored-document"><div>${title?`<strong>${esc(display(workAuthoredPath(row,title.path)))}</strong>`:''}${category?`<small>${esc(display(workAuthoredPath(row,category.path)))}</small>`:''}${others.map(field=>`<small><span>${esc(field.label || field.path)}</span> ${esc(display(workAuthoredPath(row,field.path)))}</small>`).join('')}</div>${href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">열기</a>`:''}</article>`;}).join('');
  return `<section class="ew-authored-result" data-authored-result data-tool-version="${esc(tool.version)}" data-completeness="${esc(result.completeness || 'unknown')}"${compact?' data-compact="true"':''}><p class="ew-authored-result-status">${partial?'부분 결과':'조회 완료'} · 문서 ${items.length}건${time}</p>${rows || '<p class="ew-authored-empty">찾은 문서가 없습니다.</p>'}${partial?'<p class="ew-authored-result-notice">일부 결과만 받았습니다. 사람이 확인해도 완전한 조회 결과로 바뀌지는 않습니다.</p>':''}</section>`;
}
function workAuthoredValuesHTML(tool,values={},submitted=values){
  const {esc}=workUI,ui=tool?.input_ui || {},text=(value,field)=>Array.isArray(value)?value.length?value.map(item=>text(item,field)).join(', '):'선택하지 않음':field.option_labels?.[String(value)] ?? (value===null?'값 없음':value===''?'빈 텍스트':typeof value==='boolean'?value?'예':'아니요':String(value ?? ''));
  return `<dl class="ew-authored-values">${Object.entries(values).map(([id,value])=>`<div><dt>${esc(ui[id]?.label || id)}</dt><dd>${esc(text(value,ui[id] || {}))}${Object.hasOwn(submitted,id)?'':' <small>기본값</small>'}</dd></div>`).join('')}</dl>`;
}
function workResultHTML(job,saved={}, {readOnly=false,listDraft=null,reviewDraft=null,actorId='',sourceCount,verdictDraft={},messages={},target='',attempt=null}={}){
  const {esc,button,safeURL}=workUI,result=saved.result ?? saved.output ?? {},items=Array.isArray(result.items)?result.items:Array.isArray(result)?result:[],block=job.result_block || 'human_confirm';
  readOnly=readOnly||saved.status==='completed';
  const judgments=job.judgments?.length?job.judgments:null,verdicts=judgments || job.verdicts || [{id:'completed',label:'적합'},{id:'failed',label:'미흡'},{id:'unknown',label:'판단 불가'}];
  const decision=item=>{const d=saved.decisions?.[item.id],pending=verdictDraft[item.id],chosen=pending?.judgment_id || pending?.verdict;
    if(d)return `<div class="ew-confirmed-verdict">${workStatusHTML(d.verdict,'판정 확정 · '+(workUI.statuses[d.verdict] || d.verdict))}${d.note?`<p>${esc(d.note)}</p>`:''}<small>${esc(d.actor_id)} · ${esc(workUI.time(d.created_at))}</small></div>`;
    return `<select data-item-verdict data-item-id="${esc(item.id)}" aria-label="${esc(item.name || item.id)} 판정"${readOnly?' disabled':''}><option value="">판정 선택</option>${verdicts.map(v=>{const state=v.status ?? v.meaning ?? v.id ?? v.value,id=v.id ?? v.value ?? state;return `<option value="${esc(id)}" data-verdict="${esc(state)}"${judgments?` data-judgment-id="${esc(id)}"`:''}${chosen===id?' selected':''}>${esc(v.label ?? v.name ?? id)}</option>`;}).join('')}</select>`;};
  const source=value=>safeURL(value)?`<a href="${esc(safeURL(value))}" target="_blank" rel="noopener noreferrer">근거 열기</a>`:'';
  const empty='<p class="ew-empty">아직 저장된 결과가 없습니다.</p>';
  let body='';
  if(attempt?.snapshot?.shared_tool?.source==='authored'||result.source==='authored')body=workAuthoredResultHTML(saved.evidence_access?{...attempt,evidence_access:saved.evidence_access}:attempt);
  else if(block==='schedule')body=`<div class="ew-result-schedule">${esc(result.notice || result.summary || '일정 확인이 필요합니다.')}${result.due_at?`<time datetime="${esc(result.due_at)}">${esc(result.due_at)}</time>`:''}${result.calendar_available===false?'<p>공휴일 달력 미연결 · 일정 확인 필요</p>':''}</div>`;
  else if(block==='list_confirm' && job.api_binding && !saved.evidence_access){
    const rows=listDraft?.items||workListItems(result);
    const readonly=readOnly||Object.keys(saved.decisions||{}).length>0;
    const selected=rows.filter(row=>row.selected!==false).length;
    body=workApiResultTable(result,job.api_binding.outputs,{items:rows,readonly});
    if(!readonly && rows.length)body+=button('선택 목록 저장','save_list_selection','data-mutation class="ew-secondary"')+
        button('목록 확정 ('+selected+'건)','confirm_list',`data-mutation class="ew-primary" ${!selected?'disabled data-own-disabled="true"':''}`);
    if(!readonly && result.source==='api' && result.completeness==='empty' && Array.isArray(result.items) && !result.items.length)body+=button('조회 결과 0건 확인','confirm_list','data-mutation class="ew-primary"');
    if(!Array.isArray(result.items))body=empty;
  }
  else if(block==='list_confirm')body=workListHTML(saved,{readOnly,listDraft,sourceCount,sharedSearch:Boolean(job.shared_tool_id)&&(job.shared_function==='search_pages'||result.scope==='single_page'),target});
  else if(block==='checklist')body=items.length||!workHumanCheckItems(job).length?workChecklistHTML(items,saved):workChecklistHTML(workHumanCheckItems(job),{...saved,decisions:workCheckDecisions(saved)},true);
  else if(block==='item_verdict')body=items.length?`<div class="ew-result-items">${items.map(item=>`<article><header><strong>${esc(item.name || item.title || item.id)}</strong>${source(item.url)}</header>${item.evidence?.map(e=>`<p>${workStatusHTML(e.status || 'unknown',e.label || e.name)}${e.content_reviewed===false?'<small>내용 적정성 미검토</small>':''}</p>`).join('') || ''}${item.ai_suggestion&&!saved.decisions?.[item.id]?`<p class="ew-ai-proposal">AI 제안 · ${esc(item.ai_suggestion)} · 사람 미확정</p>`:''}${decision(item)}${!saved.decisions?.[item.id]&&verdictDraft[item.id]?.verdict?'<small>내 선택 · 확정 전 · 자동 저장</small>':''}</article>`).join('')}<p class="ew-muted">선택은 자동 저장되는 확정 전 초안입니다. 모든 항목을 선택한 뒤 판정 확정으로 최종 반영합니다.</p>${items.every(item=>saved.decisions?.[item.id])?'<p>모든 항목의 판정이 확정되었습니다.</p>':!readOnly?button('판정 확정','confirm_verdicts',`data-mutation class="ew-primary"${items.every(item=>saved.decisions?.[item.id]||verdictDraft[item.id]?.verdict)?'':' disabled data-own-disabled="true"'}`):''}</div>`:empty;
  else if(block==='ai_review')body=workReviewDraftHTML(job,saved,{readOnly,reviewDraft});
  else if(block==='change_request')body=workRequestHTML(saved.request || result.request || {},{...job,actor_id:actorId,execution_actor:job.execution_actor,can_request:saved.can_request ?? (!readOnly&&saved.can_execute!==false),can_review_request:saved.can_review_request ?? (!readOnly&&saved.can_execute!==false),can_reconcile:saved.can_reconcile ?? (!readOnly&&saved.can_execute!==false)});
  else if(block==='values')body=Object.keys(result).length?`<dl class="ew-facts">${Object.entries(result).filter(([key])=>!['secret','token','pat','credential'].includes(key.toLowerCase())).map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(typeof value==='object'?JSON.stringify(value):value)}</dd></div>`).join('')}</dl>`:empty;
  else body=workChecklistHTML(Array.isArray(job.confirmation_items)?job.confirmation_items:[],saved,true)+`<p>${esc(job.completion?.description || job.completion_criteria || job.instructions || '결과와 근거를 확인한 뒤 직접 확인해 주세요.')}</p>${result.summary?`<p>${esc(result.summary)}</p>`:''}`;
  if(job.api_binding && !saved.evidence_access && block!=='list_confirm'){
    const apiResult=block==='change_request'?(saved.request?.api_result || result.request?.api_result):result;
    body+=workApiResultTable(apiResult,job.api_binding.outputs);
  }
  if(result.result_kind==='evidence')body+=`<section class="ew-read-evidence"><h4>조회 근거</h4>${(result.evidence || []).map(item=>source(item.url)).join('')}<pre>${esc(result.data?.content || '')}</pre>${result.completeness==='truncated'?'<span class="ew-badge">부분 결과</span><p>본문이 길어 일부만 받았습니다.</p>':''}</section>`;
  return `<section class="ew-result" data-result-block="${esc(block)}">${result.error?workNoticeHTML('조회 연결 확인',result.error.message||workReasonText(result.error.code,messages)):''}${saved.evidence_access==='requires_current_source_access'?'<p class="ew-warning">현재 계정의 원본 접근 권한으로 근거를 다시 확인해야 합니다. 이전 기록을 보존하고 현재 권한으로 다시 조회해 주세요.</p>':''}${block!=='list_confirm'&&(saved.status==='partial'||saved.result?.completeness==='partial')?workNoticeHTML('부분 결과','받은 범위만 확인했습니다. 사람 판정 뒤에도 조회 범위가 완전해지지는 않습니다.'):''}${block==='change_request'?'':`<h3>${esc({values:'확인한 값',schedule:'일정 안내',checklist:'확인 항목 결과',list_confirm:'목록 확정',item_verdict:'항목별 판정',ai_review:'초안 검토',human_confirm:'사람 확인',change_request:'EES 요청'}[block] || '결과')}</h3>`}${body}${job.result_block==='ai_review'&&saved.attempt_id?button('결과 초안 내보내기','export_result',`data-job-id="${esc(job.id)}" class="ew-text"`):''}${!readOnly&&!job.api_binding&&items.length&&['list_confirm','item_verdict','checklist'].includes(block)&&!(block==='item_verdict'&&Object.keys(saved.decisions || {}).length)?button('목록 수정 · 다시 검토','amend_items','class="ew-text"'):''}</section>`;
}
function workRequestHTML(request={},job={}){
  const {esc,button,icon,safeURL,executionActorLabel}=workUI;
  const actor=request.execution_actor || job.execution_actor || 'EES',state=request.state || request.status;
  const steps=[['requested','요청 보냄','EES Work'],['accepted','접수',actor],['running','실행 중',actor],['reported_complete','완료 보고',actor],['effect_verified','효과 확인','EES Work']];
  const events=request.events || [],number=request.external_job_id || request.job_number;
  const timeline=steps.map(([key,label,executor])=>{
    const event=events.find(entry=>entry.state===key || entry.status===key || entry.kind===key);
    const status=!event?'waiting':key==='running'&&state==='running'?'running':'completed';
    const glyph={waiting:'40ef1',running:'8f8a1',completed:'f4cb1'}[status];
    return `<div class="ew-request-step" data-state="${key}"><span class="ew-status" data-status="${status}">${icon(glyph)}<span>${label}</span></span><span class="ew-actor" data-actor="${esc(executor)}">${esc(executionActorLabel(executor))}</span><small>${esc(event?workUI.time(event.at ?? event.created_at):'대기')}</small></div>`;
  }).join('');
  const controls=[];
  if(request.id){
    const id=`data-request-id="${esc(request.id)}" data-request-revision="${esc(request.revision)}"`;
    if(state==='approval_pending' && job.can_review_request!==false && request.actor!==job.actor_id && !(request.approvals || []).some(approval=>approval.actor===job.actor_id)){
      controls.push(button('요청 승인','approve_request',id));
    }
    if(job.can_reconcile!==false && ['requested','accepted','running','reported_complete','unknown'].includes(state)){
      controls.push(button('상태 다시 확인','reconcile_request',id));
    }
  }
  let notice='';
  if(['unknown','partial'].includes(state)){
    notice=workNoticeHTML('결과를 확인하지 못했습니다','중복 실행을 막기 위해 자동으로 다시 요청하지 않습니다. 같은 작업 번호의 상태만 다시 조회해 주세요.');
  }else if(request.reported_complete&&!request.effect_verified){
    notice=state==='failed'?workNoticeHTML('EES는 완료했지만 효과가 확인되지 않았습니다','이 작업은 실패로 남습니다. 절차에 정한 다음 조치와 근거를 확인해 주세요.','danger'):workNoticeHTML('EES 완료 보고 후 효과 확인이 필요합니다','업무 완료로 처리하지 않았습니다.');
  }
  const external=safeURL(request.external_url),guide=safeURL(job.request_contract?.guide_url);
  if(guide)controls.push(`<a href="${esc(guide)}" target="_blank" rel="noopener noreferrer">EES 가이드</a>`);
  if(external)controls.push(`<a class="ew-request-external" href="${esc(external)}" target="_blank" rel="noopener noreferrer">EES에서 보기</a>`);
  return `<div class="ew-request-track" data-tracked="${Boolean(request.id)}">
    <header class="ew-request-heading"><h3>EES 실행 요청</h3>${number?`<span class="ew-badge">작업 번호 ${esc(number)}</span>`:''}</header>
    ${actor==='EES Work'?workNoticeHTML('직접 실행 · 예외','실행 주체 EES Workflow · 실행 연결 확인 필요. 등록·검토만으로 실제 작업을 실행하지 않습니다.'):''}
    ${request.id && (request.approval_count || !events.some(event=>(event.state || event.status || event.kind)===state) || !steps.some(([key])=>key===state))?`<p>${workStatusHTML(state)} · 승인 ${esc(request.approvals?.length || 0)} / ${esc(request.approval_count || 0)}</p>`:''}
    <div class="ew-request-timeline">${timeline}</div>${notice}
    <p class="ew-muted">${esc(executionActorLabel(actor))} 완료 보고와 효과 확인이 모두 끝나야 업무를 완료합니다.</p>
    ${(request.block_reason || request.reason)?`<p role="status">${esc(workReasonText(request.block_reason || request.reason))}</p>`:''}
    ${controls.length?`<footer class="ew-request-controls">${controls.join('')}</footer>`:''}
  </div>`;
}
function workHistoricalValuesHTML(attempt,currentSettings=null){
  if(attempt.snapshot?.shared_tool?.source==='authored')return attempt.evidence_access?'<p>현재 계정으로 입력 근거를 다시 확인해야 합니다.</p>':workAuthoredValuesHTML(attempt.snapshot.shared_tool,attempt.snapshot.effective_arguments ?? attempt.snapshot.arguments ?? attempt.inputs ?? {},attempt.snapshot.arguments);
  const {esc}=workUI,inputs=attempt.inputs ?? attempt.snapshot?.inputs ?? {},fields=attempt.snapshot?.job?.inputs || [];
  if(attempt.evidence_access)return '<p>현재 원본 접근 권한 확인 필요</p>';
  if(!Object.keys(inputs).length)return '<p>기록된 입력 없음</p>';
  return `<dl class="ew-history-values">${Object.entries(inputs).map(([key,value])=>{const field=fields.find(item=>item.id===key),source=attempt.snapshot?.settings_sources?.[key],shared=['workflow','factory'].includes(source?.scope || field?.scope),changed=shared&&currentSettings&&(!Object.hasOwn(currentSettings,key)||JSON.stringify(value)!==JSON.stringify(currentSettings[key]));return `<div><dt>${esc(field?.name || key)}</dt><dd>${esc(typeof value==='object'?JSON.stringify(value):value)}${changed?'<span class="ew-changed-value">지금과 다름</span>':''}<small>${esc({run:'이번 실행 입력',workflow:'업무 설정',factory:'공장 설정'}[source?.scope || field?.scope || 'run'])}</small></dd></div>`;}).join('')}</dl>`;
}
function workCycleBarHTML(run,definition={}){
  if(!run)return '';const {esc,button,time}=workUI,stages=Object.values(definition.nodes || {}).filter(node=>node.type==='t'),done=stages.filter(stage=>Object.values(definition.nodes || {}).filter(node=>node.type==='j'&&workUI.lineage(node.id,definition).some(parent=>parent.id===stage.id)).every(node=>['completed','excluded'].includes(run.jobs?.[node.id]?.status))).length;
  return `<div class="ew-cycle-bar"><span>진행 건</span><strong>${esc(run.cycle?.name || run.name || definition.name || '진행 건')}</strong><small>${esc(time(run.created_at))} 개시${stages.length?` · ${done}/${stages.length}단계`:''}</small>${button('다른 진행 건','workflow_records','class="ew-text"')}</div>`;
}
function workRunRecordsHTML(runs=[],workflowId='',workflowName='',selectedId=null){
  const {esc,finished,time}=workUI;
  const rows=runs.filter(run=>!workflowId||run.workflow_id===workflowId).slice()
    .sort((a,b)=>Number(finished(a))-Number(finished(b))||String(b.created_at).localeCompare(String(a.created_at)));
  const filter=workflowId?`<div class="ew-record-filter"><strong>${esc(workflowName || '선택한 업무 절차')}</strong><button type="button" data-action="all_records" class="ew-text" aria-label="업무 절차 필터 해제">${workUI.icon('6d84b')}</button></div>`:'';
  const list=rows.map(run=>{
    const name=run.cycle?.name || run.name || run.definition?.name || run.workflow_name || run.id;
    const ids=`data-run-id="${esc(run.id)}" data-workflow-id="${esc(run.workflow_id)}"`;
    const date=run.closed_at?time(run.closed_at)+' 닫힘':time(run.created_at)+' 개시';
    const info=`<strong>${esc(name)}</strong>${workStatusHTML(run.status)}<small>게시 v${esc(run.version || run.published_version)} · 완료 ${esc(run.progress?.completed || 0)}/${esc(run.progress?.total || 0)} · ${esc(date)}</small>`;
    if(selectedId===null)return `<button type="button" class="ew-record" data-action="open_run" ${ids}>${info}</button>`;
    return `<div class="ew-record-row" data-key="record-${esc(run.id)}"><button type="button" class="ew-record" data-action="preview_record" ${ids} aria-pressed="${selectedId===run.id}" aria-controls="ees-record-detail">${info}</button><button type="button" class="ew-record-open ew-icon-button" data-action="open_run" ${ids} aria-label="${esc(name)} 회차 화면 열기" title="회차 화면 열기">${workUI.icon('69549')}</button></div>`;
  }).join('');
  return filter+(list || '<p class="ew-empty">저장된 진행 건이 없습니다.</p>');
}

function workRecordDetailHTML(run,currentSettings){
  const {esc,time,icon}=workUI;
  const fields=new Map(Object.values(run.definition?.nodes || {}).flatMap(node=>(node.inputs || []).map(field=>[field.id,field.name])));
  const inputs=Object.entries(run.inputs || {}).map(([key,value])=>`<div><dt>${esc(fields.get(key) || key)}</dt><dd>${esc(typeof value==='object'?JSON.stringify(value):value)}</dd></div>`).join('');
  const dates=[run.created_at&&time(run.created_at)+' 개시',run.closed_at&&time(run.closed_at)+' 닫힘'].filter(Boolean);
  // Historical inputs come from the chosen run's authorized snapshots, never today's defaults.
  const attempts=(run.attempts || []).slice().sort((a,b)=>String(a.created_at || '').localeCompare(String(b.created_at || '')) || (a.number || 0)-(b.number || 0));
  const latest=attempts.at(-1);
  const values=latest?`<small>${esc(run.definition?.nodes?.[latest.job_id]?.name || latest.job_id)} · ${esc(time(latest.created_at))}</small>${workHistoricalValuesHTML(latest,currentSettings)}`:inputs?`<dl class="ew-history-values">${inputs}</dl>`:'<p class="ew-muted">기록된 입력 없음</p>';
  const ask=attempts.length?`<button type="button" data-action="ask_record" class="ew-text">${icon('1c98e')} 이 기록에 대해 묻기</button>`:'';
  return `<button type="button" class="ew-records-back ew-text" data-action="record_list_back">← 회차 목록</button>
    <header><h3>${esc(run.cycle?.name || run.name || run.definition?.name || '선택한 회차')}</h3><span class="ew-badge">읽기 전용</span></header>
    <p class="ew-muted">${esc(dates.join(' · '))} · 게시 v${esc(run.version || run.published_version)} · 완료 ${esc(run.progress?.completed || 0)}/${esc(run.progress?.total || 0)}</p>
    <h4>${latest?'최근 실행에 쓴 값':'회차 입력'}</h4>${values}
    <h4>주요 기록</h4>${workHistoryHTML({...run,attempts},'',currentSettings,true)}${ask}`;
}

function workRecordsScreenHTML(data,selection,loading=false){
  const {esc}=workUI,filter=selection.records_workflow || '';
  const rows=data.runs || [];
  const chosen=rows.find(row=>row.id===selection.run_id && (!filter || row.workflow_id===filter));
  const selected=!loading && chosen && data.run?.id===chosen.id ? data.run : null;
  const loadingDetail=Boolean(loading && chosen);
  const workflowName=(data.workflows || []).find(item=>item.id===filter)?.name || (data.workflow?.id===filter?data.workflow.name:'');
  const scope=[(data.factories || []).find(item=>item.id===selection.factory_id)?.name || '전체 공장',selection.system_id].filter(Boolean).join(' · ');
  return `<section class="ew-records-screen"><header class="ew-vd-head"><p class="ew-muted">업무 / 실행 기록</p><h2>실행 기록</h2><p>${esc(scope)}</p></header>
    <div class="ew-records-grid" data-show-detail="${Boolean(selected || loadingDetail)}">
      <section class="ew-records-list" aria-label="회차 목록"><h3>실행 기록</h3>${workRunRecordsHTML(rows,filter,workflowName,chosen?.id || '')}${filter?'':workLegacyHTML(data.legacy)}</section>
      <section class="ew-records-detail" id="ees-record-detail" aria-label="선택 회차 상세">${selected?workRecordDetailHTML(selected,data.settings?.values):loadingDetail?'<button type="button" class="ew-records-back ew-text" data-action="record_list_back">← 회차 목록</button><p role="status" class="ew-muted">회차 기록을 불러오는 중입니다.</p>':'<p class="ew-empty">상세를 볼 회차를 선택해 주세요.</p>'}</section>
    </div></section>`;
}
function workHistoryHTML(run,jobId='',currentSettings=null,showJob=false){
  const {esc}=workUI,attempts=(run?.attempts || []).filter(attempt=>!jobId||attempt.job_id===jobId);
  if(!attempts.length)return '<p class="ew-empty">저장된 실행 시도가 없습니다. 미수행을 성공으로 표시하지 않습니다.</p>';
  return attempts.slice().reverse().map(attempt=>`<details class="ew-history" data-key="history-${esc(attempt.id)}"><summary>${showJob?`<strong class="ew-history-job">${esc(run.definition?.nodes?.[attempt.job_id]?.name || attempt.job_id)}</strong>`:''}${workStatusHTML(attempt.status,attempt.snapshot?.job?.mode==='human'?'사람 확인 기록':'')}<span>${esc(attempt.number || attempt.sequence || attempt.id)}차 · ${esc(workUI.time(attempt.created_at || attempt.started_at))}</span></summary>${attempt.evidence_access==='requires_current_source_access'?'<p class="ew-warning">현재 계정의 원본 접근 권한을 다시 확인해야 합니다. 다른 사람의 비공개 근거를 표시하지 않습니다.</p>':''}<p>실행 당시 절차 v${esc(attempt.version || run.version)}${attempt.snapshot?.shared_tool?' · 공용 도구 v'+esc(attempt.snapshot.shared_tool.version):''} · 결과 r${esc(attempt.result_revision ?? attempt.number ?? '미기록')}</p>${workPartialSourceHTML(attempt,run)}<section><h4>이 실행에 쓴 값</h4>${workHistoricalValuesHTML(attempt,currentSettings)}</section><dl class="ew-facts"><div><dt>도구 참조</dt><dd><pre>${esc(JSON.stringify(attempt.tool_reference ?? attempt.snapshot?.tool_reference ?? attempt.snapshot?.job?.tool_reference ?? attempt.snapshot?.job?.tool_contract_id ?? {},null,2))}</pre></dd></div><div><dt>결과</dt><dd><pre>${esc(JSON.stringify(attempt.result ?? {},null,2))}</pre></dd></div></dl>${(attempt.review_history || []).map(review=>`<section class="ew-review-history"><h4>${review.decision_id?'사람 확정 당시 본문':'저장한 검토 초안'} · r${esc(review.revision)}</h4><p>${esc(workUI.time(review.created_at))} · ${esc(review.actor_id)}</p><pre>${esc(review.text)}</pre></section>`).join('')}${(attempt.decisions || (run?.jobs?.[attempt.job_id]?.decision_history ? run.jobs[attempt.job_id].decision_history.filter(decision=>decision.attempt_id===attempt.id) : [])).map(d=>`<p>사람 판정 · ${esc(d.actor_id)} · ${esc(d.verdict)} · ${esc(d.created_at)}${d.note?' · '+esc(d.note):''}</p>`).join('')}<button type="button" data-action="ask_record" data-attempt-id="${esc(attempt.id)}" data-job-id="${esc(attempt.job_id)}" class="ew-text">${workUI.icon('1c98e')} 이 기록에 대해 묻기</button></details>`).join('');
}
function workExportText(document){
  const run=document.run;if(!run)return '';const lines=[run.definition?.name || run.workflow_name || 'EES Workflow 기록',`진행 건 ${run.id} · 게시 v${run.version} · ${run.status}`,`내보낸 시각 ${document.exported_at || ''}`];
  for(const attempt of run.attempts || []){lines.push('',`작업 ${run.definition?.nodes?.[attempt.job_id]?.name || attempt.job_id} · 시도 ${attempt.number} · ${attempt.status}`,`기록 시각 ${attempt.created_at || ''}`,'입력',JSON.stringify(attempt.inputs || {},null,2),'결과',JSON.stringify(attempt.result ?? {},null,2));for(const review of attempt.review_history || [])lines.push(`검토 본문 · 시도 ${attempt.id} · 검토 r${review.revision} · ${review.decision_id?'사람 확정':'초안'}`,review.text || '');if(attempt.evidence_access==='requires_current_source_access')lines.push('현재 원본 접근 권한 확인 필요 · 비공개 근거 제외');}
  for(const [id,job] of Object.entries(run.jobs || {}))for(const decision of job.decisions || [])lines.push(`사람 판정 · ${id} · ${decision.item_id} · 결과 r${decision.result_revision} · ${decision.verdict} · ${decision.actor_id} · ${decision.created_at}`);
  return lines.join('\n');
}
function workLegacyHTML(legacy){
  const {esc,button}=workUI;if(!legacy)return '';if(legacy.error)return `<p class="ew-warning">이전 기록 조회 실패 · ${esc(legacy.error)}</p>`;
  if(!legacy.records?.length)return '';
  return `<section class="ew-legacy"><h3>이전 버전 기록</h3><p class="ew-muted">${esc(legacy.notice || '이전 실행 기능은 사용 중지되었습니다. 남아 있는 과거 기록만 읽습니다.')}</p>${legacy.records.map(item=>button(`${item.process_name || item.id} · ${item.status || '상태 미기록'}${item.simulation?' · 시뮬레이션':''}`,'open_legacy',`data-case-id="${esc(item.id)}" class="ew-record"`)).join('')}</section>`;
}

function workHistoricalReferenceHTML(run,reference,workflow,currentSettings=null){
  const {esc}=workUI;
  if(!reference?.run_id&&workflow?.id===reference?.workflow_id){const version=workflow.versions?.find(item=>item.version===reference.version);return version?`<header class="ew-work-heading"><h2>대화에서 참조한 게시 절차</h2><p>게시 v${esc(version.version)} · 읽기 전용</p></header><pre>${esc(JSON.stringify(version.definition,null,2))}</pre>`:'<p class="ew-warning">이 메시지에는 보존된 게시 버전이 지정되지 않았습니다. 현재 편집 초안을 당시 내용으로 대신 표시하지 않습니다.</p>';}
  if(!run||reference?.run_id!==run.id)return '<p class="ew-warning">현재 권한으로 이 진행 건의 기록을 확인하지 못했습니다.</p>';
  if(!reference.attempt_id)return '<p class="ew-warning">이 메시지에는 당시 실행 시도 식별자가 기록되지 않았습니다. 현재 결과를 과거 근거로 대신 표시하지 않습니다.</p>';
  const attempt=(run.attempts || []).find(item=>item.id===reference.attempt_id&&item.job_id===reference.job_id);
  if(!attempt||reference.version!==undefined&&reference.version!==run.version||reference.result_revision!==undefined&&reference.result_revision!==attempt.number)return '<p class="ew-warning">참조한 버전·실행 시도를 현재 권한으로 확인하지 못했습니다. 다른 시도의 결과로 대신 표시하지 않습니다.</p>';
  return `<header class="ew-work-heading"><h2>대화에서 참조한 과거 기록</h2><p>게시 v${esc(run.version)} · 실행 시도 ${esc(attempt.number)} · 읽기 전용</p></header>${workHistoryHTML({...run,attempts:[attempt]},reference.job_id,currentSettings)}`;
}
function workMessageReferenceHTML(reference,messageId){
  if(reference?.kind!=='workspace'||!reference.workflow_id)return '';
  const {esc,icon}=workUI,label=reference.attempt_id?`업무 근거 · v${reference.version ?? '?'} · ${reference.result_revision ?? '?'}차`:reference.run_id?'업무 참조 · 당시 시도 미지정':'업무 절차 참조';
  return `<button type="button" data-action="open_reference" data-message-id="${esc(messageId)}">${icon('522b5')}<span>${esc(label)}<small>기준 시각 · ${esc(workUI.time(reference.created_at || reference.basis_at) || '기록 없음')}</small></span></button>`;
}

// Reconcile only the source-supplied EES content slot. Retained controls keep
// focus, selection and browser state; no Native-owned DOM is read or changed.
function workPatchContent(host,html,run){
  const template=document.createElement('template');
  if(!template.content){host.innerHTML=html;return;} // lightweight test DOM
  template.innerHTML=html;
  // Keep only browsing state for the same job, attempt and result revision.
  // Rebuild the visible rows from the new, permission-filtered snapshot.
  if(run){
    const prior=new Map([...host.querySelectorAll('details.ew-flow-data')].map(t=>[t.dataset.key,t]));
    for(const table of template.content.querySelectorAll('details.ew-flow-data')){
      const previous=prior.get(table.dataset.key);
      if(previous){
        if(previous.open||previous.closest('[data-focus-job50]'))table.open=previous.open;
        table.querySelector('input').value=previous.querySelector('input').value;
        table.dataset.page=previous.dataset.page||'0';
        if(previous.dataset.bucket)table.dataset.bucket=previous.dataset.bucket;
      }
      if(!table.open)continue;
      const id=table.dataset.jobId;
      workFlowTableUpdate(table,{node:run.definition.nodes[id],saved:run.jobs[id]},0);
    }
  }
  const footer=template.content.querySelector('#ees-work-content>.ew-job-actions, #ees-work-content>.ew-next-action');if(footer)template.content.append(footer);
  const key=node=>node.nodeType===1?(node.id || ['name','data-key','data-author-action','data-action'].map(name=>node.getAttribute(name) || '').join('|')+'|'+['data-id','data-job-id','data-workflow-id','data-tab'].map(name=>node.getAttribute(name) || '').join('|')+(['checkbox','radio'].includes(node.type)||node.tagName==='OPTION'?'|'+node.getAttribute('value'):'')):'';
  const same=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&key(a)===key(b);
  function children(parent,next){
    let cursor=parent.firstChild;
    for(const wanted of [...next.childNodes]){
      let current=cursor;
      if(!current||!same(current,wanted)){
        current=[...parent.childNodes].slice(cursor?[...parent.childNodes].indexOf(cursor):parent.childNodes.length).find(node=>same(node,wanted));
        if(current)parent.insertBefore(current,cursor);else{current=wanted.cloneNode(true);parent.insertBefore(current,cursor);}
      }
      patch(current,wanted);cursor=current.nextSibling;
    }
    while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next;}
  }
  function patch(current,wanted){
    if(current.nodeType!==1){if(current.nodeValue!==wanted.nodeValue)current.nodeValue=wanted.nodeValue;return;}
    // Compare the full, permission-filtered row. Live values can differ from
    // markup. Keep reconciling fields and open details, including table searches.
    if(current.hasAttribute('data-stage-job')&&current.classList.contains('ew-run-job')&&
       current.isEqualNode(wanted)&&!current.querySelector('input,select,textarea,option,details[open],[contenteditable]'))return;
    const open=current.tagName==='DETAILS'&&!current.matches('.ew-author-ai,.ew-tool-advanced,.ew-flow-data')?current.open:null;
    for(const attr of [...current.attributes])if(!wanted.hasAttribute(attr.name))current.removeAttribute(attr.name);
    for(const attr of [...wanted.attributes])if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
    if(current.tagName==='TEXTAREA'){
      // As for an input below: a list typed under a job row keeps its text (a line just begun is not yet a value).
      if(current.value!==wanted.value&&!(current===document.activeElement&&current.closest('[data-stage-values]')))current.value=wanted.value;
      if(current.defaultValue!==wanted.defaultValue)current.defaultValue=wanted.defaultValue;
    }else{
      children(current,wanted);
      if(current.tagName==='INPUT'){
        // A value field under a job row keeps its text while it is typed in: what is kept for it is the value read
        // from it, which for a number being typed ("3.") is not yet its text.
        const typing=current===document.activeElement&&current.closest('[data-stage-values]');
        if(current.type!=='file'&&!typing&&current.value!==wanted.value)current.value=wanted.value;
        if(current.checked!==wanted.checked)current.checked=wanted.checked;
      }else if(current.tagName==='SELECT'){
        for(let i=0;i<current.options.length;i++)if(current.options[i].selected!==wanted.options[i]?.selected)current.options[i].selected=Boolean(wanted.options[i]?.selected);
      }
    }
    if(open!==null)current.open=open;
  }
  children(host,template.content);
}

function workRestorePanelPosition(host,position){
  if(!position)return;
  const expanded=new Set(position.expanded || []);
  for(const detail of host.querySelectorAll('details[data-key]')){
    // A result newly selected from the index wasn't in the captured panel.
    // Keep its default or the user's choice reconciled by workPatchContent.
    if(detail.matches?.('.ew-flow-data')&&!expanded.has(detail.dataset.key))continue;
    detail.open=expanded.has(detail.dataset.key);
  }
  const content=host.querySelector('#ees-work-content');if(content)content.scrollTop=position.scroll;
}

// These are the pinned Native destinations, not URLs supplied by a page or user.
const workNativeTargets=Object.freeze([
  {id:'skills',label:'작업 지침',name:'스킬',path:'/workspace/skills',icon:'f908d'},
  {id:'models',label:'AI 도우미 설정',name:'모델',path:'/workspace/models',icon:'cf77a'},
  {id:'knowledge',label:'참고 문서',name:'지식',path:'/workspace/knowledge',icon:'730b1'},
  {id:'prompts',label:'저장한 프롬프트',name:'프롬프트',path:'/workspace/prompts',icon:'093d6'},
  {id:'admin',label:'관리자 설정',name:'관리자',path:'/admin/settings',icon:'f34f3',admin:true}
].map(Object.freeze));
function workNativeAllowed(capabilities,id){
  const target=workNativeTargets.find(item=>item.id===id);
  return Boolean(target&&capabilities?.native_access_available===true&&capabilities.native_access?.[id]===true&&(!target.admin||capabilities.is_admin===true));
}
// Catalog classification is independent of permission and execution checks.
function workToolMatchesScope(item,selection={}){
  const scope=item.scope || {system_id:item.system_id || '',factory_id:''};
  return (!selection.system_id||!scope.system_id||scope.system_id===selection.system_id)&&(!selection.factory_id||!scope.factory_id||scope.factory_id===selection.factory_id);
}
function workToolCatalog(state={},selection={}){
  const ops=state.operations || {},drafts=state.capabilities?.is_admin?ops.tool_drafts || []:[];
  return [...drafts.map(item=>({...item,authored:true})),...(ops.shared_tools || []).filter(item=>!drafts.some(draft=>draft.id===item.id)),...(ops.all_tools ?? ops.tools ?? []).map(item=>({...item,legacy:true}))].filter(item=>workToolMatchesScope(item,selection));
}
function workCanCreate(capabilities){return capabilities?.is_admin===true||capabilities?.can_author===true||capabilities?.can_manage===true;}
function workCanWorkspace(capabilities){
  return workCanCreate(capabilities)||Boolean(capabilities?.managed_systems?.length)||Boolean(capabilities?.native_access_available===true&&['models','knowledge','prompts','skills','tools'].some(id=>capabilities.native_access?.[id]===true));
}
function workWorkspaceMenuHTML(state,selection,error=''){
  const {esc,icon}=workUI,capabilities=state.capabilities || {},current=(state.workflows || []).filter(workflow=>!selection.system_id||workflow.system_id===selection.system_id);
  const item=(action,asset,label,{active=false,count,native,id}={})=>`<button type="button" class="ew-nav-button" data-action="${action}"${id?` data-native-id="${id}"`:''} aria-label="${label}" title="${label}"${active?' aria-current="page"':''}>${['models','admin'].includes(id)?`<span class="ew-icon ew-native-icon" data-native-icon="${id}" aria-hidden="true"></span>`:icon(asset)}<span class="ew-nav-label">${label}</span>${native?`<small class="ew-nav-native-name">${native}</small>`:count===undefined?'':`<small>${count}</small>`}</button>`;
  const native=target=>item('native_open',target.icon,target.label,{id:target.id,active:selection.native_id===target.id});
  const create=workCanCreate(capabilities)?`<nav class="ew-nav-links ew-procedure-link">${item('procedures','e8a37','업무 절차',{active:!selection.native_id&&selection.tab!=='tools'})}</nav>`:'';
  const tools=workCanCreate(capabilities)?item('tools','d1220','도구',{active:!selection.native_id&&selection.tab==='tools'}):'';
  const assets=tools+workNativeTargets.filter(target=>['skills','knowledge'].includes(target.id)&&workNativeAllowed(capabilities,target.id)).map(native).join('');
  const collapsed=(selection.collapsed||[]).includes('assets');
  const groups=create+(assets?`<section class="ew-nav-group ew-assets-group"><button type="button" class="ew-assets-toggle" data-action="category" data-category="assets" data-open="${collapsed}" aria-expanded="${!collapsed}" aria-controls="ees-assets-items"><span>도구·자료</span>${icon('ead50')}</button><div class="ew-category-body" id="ees-assets-items"${collapsed?' inert aria-hidden="true"':''}><nav class="ew-nav-links ew-category-items">${assets}</nav></div></section>`:'');
  const settings=workNativeTargets.filter(target=>['models','admin'].includes(target.id)&&workNativeAllowed(capabilities,target.id)).map(native).join('');
  const recent=workCanCreate(capabilities)?current.filter(workflow=>workflow.updated_at).slice().sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,8):[];
  return groups+(recent.length?`<p class="ew-nav-caption">최근 편집</p><nav class="ew-workflows ew-recent">${recent.map(workflow=>`<button type="button" data-action="workflow" data-workflow-id="${esc(workflow.id)}"${!selection.native_id&&workflow.id===selection.workflow_id?' aria-current="page"':''}>${icon({ops:'126c7',setup:'f6bbc',incident:'4fb09'}[workflow.category] || 'e8a37')}<span>${esc(workflow.name)}</span></button>`).join('')}</nav>`:'')+(settings?`<details class="ew-native-management"><summary>설정</summary>${settings}</details>`:'')+(!groups&&!settings?'<p class="ew-empty">EES Workflow에서 열 수 있는 항목이 없습니다</p>':'')+(error?`<p class="ew-error" role="alert" data-native-navigation-error>${esc(error)}</p><button type="button" data-action="refresh">다시 확인</button>`:'');
}

// Operations25 presents actual Jobs. Result items remain inside their Job;
// execution status never becomes an inferred approval or an AI final verdict.
function workPublishedDefinition(data={}){
  const workflow=data?.workflow || {},published=workflow.published;
  if(published?.definition?.nodes)return published.definition;
  if(published?.nodes)return published;
  return workflow.versions?.find(item=>item.version===workflow.published_version)?.definition || {};
}
function workOperationDefinition(data={}){return data?.run?.definition || workPublishedDefinition(data);}
// What a job row reads of its run: the current attempt's result and the decisions of that result by item. The
// launcher applies it to the workspace's run and the editor to its try (2026-11-20, design mock 21 revision 2).
function workNormalizeRun(run,operations={}){
  const attempts=run.attempts || [];
  for(const [id,job] of Object.entries(run.jobs || {})){
    const attempt=attempts.find(item=>item.id===job.current_attempt) || attempts.filter(item=>item.job_id===id).at(-1);
    if(attempt){job.result=attempt.result;job.attempt_id=attempt.id;job.evidence_access=attempt.evidence_access;}
    if(Array.isArray(job.decisions)){job.decision_history=workUI.clone(job.decisions);job.decisions=Object.fromEntries(job.decisions.filter(item=>item.result_revision===job.result_revision).map(item=>[item.item_id,item]));}
    const external=(operations?.requests || []).filter(item=>item.job_id===id).at(-1);if(external)job.request=external;
  }
  return run;
}
function workParallelRuns(workflow={}){
  const published=workPublishedDefinition({workflow}),definition=Object.keys(published).length?published:workflow;
  return ['periodic','emergency'].includes(definition.mode || definition.execution_mode)||definition.category==='incident';
}
function workUnitActiveRuns(data={},selection={},workflow=data.workflow || {}){
  const definition=workPublishedDefinition({workflow}),factory=definition.execution_scope==='system'?'':selection.factory_id || '',system=workflow.system_id || selection.system_id;
  const rows=new Map([...(data.workflow_active_runs || []),...(data.runs || [])].map(run=>[run.id,run]));
  return [...rows.values()].filter(run=>run.mode!=='try'&&run.workflow_id===workflow.id&&!workUI.finished(run)&&(run.factory_id || '')===factory&&(!system||!run.system_id||run.system_id===system));
}
function workSingleRunActive(data,selection){
  return !data.run&&data.workflow&&!workParallelRuns(data.workflow)&&workUnitActiveRuns(data,selection).length>0;
}
function workActiveRunsHTML(runs,parallel){
  const {esc,time}=workUI;
  const note=parallel?'':'<p class="note41">이 업무는 한 번에 한 건만 진행할 수 있습니다.</p>';
  const rows=runs.map(run=>{
    const version=run.version || run.published_version;
    const detail=[run.created_at&&time(run.created_at)+' 시작',run.progress?.total!=null&&run.progress.completed!=null&&`작업 ${run.progress.completed}/${run.progress.total} 완료`].filter(Boolean);
    return `<button type="button" class="record41" data-action="open_run" data-workflow-id="${esc(run.workflow_id)}" data-run-id="${esc(run.id)}"><span><b>${version?'게시 v'+esc(version):'진행 중'}</b><small>${esc(detail.join(' · '))}</small></span><span>열기 ›</span></button>`;
  });
  return `<section class="records41" id="current-runs" aria-label="진행 건 선택">${note}${rows.join('')}</section>`;
}
function workPublicationHTML({workflow,run}){
  const {esc}=workUI,latest=workflow?.published_version;
  if(!run)return latest?`<span class="version">최신 게시본 v${esc(latest)}</span>`:'';
  const version=run.version || run.published_version;
  const status=run.status==='cancelled'?'취소':workUI.finished(run)?'완료':'진행 중';
  const link=latest?`<button type="button" data-action="latest" class="v41-link">최신 게시본 v${esc(latest)} 보기</button>`:'';
  return `<span class="version old">${status}${version?' · v'+esc(version):''}</span>${link}`;
}
function workOperationTarget(data={},selection={}){
  const definition=workOperationDefinition(data),factoryId=data.run?.factory_id ?? selection.factory_id,factory=(data.factories || []).find(item=>item.id===factoryId);
  const system=data.run?.system_id || data.workflow?.system_id || selection.system_id || '';
  return [definition.execution_scope==='system'?'전체 공장':factory?.name || data.run?.factory_name || (factoryId?'공장 이름 확인 필요':'전체 공장'),system].filter(Boolean).join(' · ');
}
function workStageNoteKey(data,node){const saved=data.run?.jobs?.[node.id] || {};return [data.capabilities?.actor_id,data.run?.id,node.id,saved.attempt_id || saved.current_attempt || '',saved.result_revision || 0].join('/');}
function workStageJudgments(node={},definition={}){
  const configured=Array.isArray(node.judgments)?node.judgments:definition.judgments;
  if(Array.isArray(configured)&&configured.length)return configured.filter(item=>item&&typeof item.id==='string'&&typeof item.label==='string'&&['completed','failed','unknown','action_required'].includes(item.status));
  const legacy=Array.isArray(node.verdicts)?node.verdicts:[];
  if(legacy.length)return legacy.map(item=>({id:item.id ?? item.value,label:item.label ?? item.name ?? item.id,status:item.status ?? item.meaning ?? item.id ?? item.value,legacy:true})).filter(item=>typeof item.id==='string'&&['completed','failed','unknown','action_required'].includes(item.status));
  return [{id:'completed',label:'적합',status:'completed',legacy:true},{id:'failed',label:'미흡',status:'failed',legacy:true},{id:'unknown',label:'판단 불가',status:'unknown',legacy:true}];
}
function workStageNoteLimit(node,definition){
  // The existing API stores its configured-judgment marker in the same 4,000
  // character field. Reserve it before input so a saved reason is never cut.
  const marker=workStageJudgments(node,definition).filter(word=>!word.legacy).map(word=>Array.from('\n선택한 판정: '+word.label+' ('+word.id+')').length);
  return Math.max(0,4000-Math.max(0,...marker));
}
function workStageDecision(node,saved={},definition={},attempt=null){
  const decision=saved.decisions?.job;if(!decision)return null;
  const sourceNode=attempt?.snapshot?.job || node,sourceDefinition=attempt?.snapshot?.definition || definition,words=workStageJudgments(sourceNode,sourceDefinition),note=String(decision.note || '');
  const exact=words.find(word=>!word.legacy&&word.status===decision.verdict&&note.endsWith('\n선택한 판정: '+word.label+' ('+word.id+')'));
  const same=words.filter(word=>word.status===decision.verdict),word=exact || (same.length===1?same[0]:null);
  return {...decision,decision_id:decision.id,id:word?.id || decision.verdict,label:word?.label || workUI.statuses[decision.verdict] || decision.verdict,judgment_id:word?.id || '',note:exact?note.slice(0,-('\n선택한 판정: '+exact.label+' ('+exact.id+')').length):note};
}
function workStageCanDecide(node,saved={},run={}){
  if(workUI.finished(run)||run.can_write===false||saved.can_decide===false||saved.can_execute===false||['running','excluded'].includes(saved.status)||['item_verdict','list_confirm','checklist','ai_review','change_request'].includes(node.result_block))return false;
  if((node.mode || 'human')==='human')return true;
  return node.human_confirmation!==false&&Boolean(saved.attempt_id || saved.current_attempt)&&!saved.decisions?.job&&!saved.evidence_access&&!saved.result_stale&&['waiting_confirmation','awaiting_confirmation','partial'].includes(saved.status);
}
function workStageAutomatic(node){return node.mode!=='human'&&Boolean(node.mode)&&node.human_confirmation===false&&!['item_verdict','ai_review','change_request'].includes(node.result_block);}
function workStageTone(value,label=''){return label==='조건부 승인'?'cond':value==='completed'?'ok':value==='failed'?'bad':'none';}
function workToolConnectionRequired(node){const execution=node?.execution&&typeof node.execution==='object'?node.execution:{};return node?.mode==='tool'&&node.result_block!=='change_request'&&!(node.api_binding||node.shared_tool_id||node.tool_contract_id||node.tool_reference||execution.reference);}
function workCurrentSharedTool(node, operations) {
  return operations?.shared_tool_access?.[node.id]?.current_tool
    ?? operations?.shared_tools?.find(tool => tool.id === node.shared_tool_id);
}
function workStageCanExecute(node,saved,run,data){
  if(workToolConnectionRequired(node))return false;
  if(!['tool','ai'].includes(node.mode)||node.result_block==='change_request'||workUI.finished(run)||run.can_write===false||saved.can_execute===false||['running','excluded'].includes(saved.status))return false;
  if (!node.shared_tool_id) return true;
  const shared = workCurrentSharedTool(node, data.operations);
  const pin = run.shared_tools?.find(tool => tool.id === node.shared_tool_id);
  const access = data.operations?.shared_tool_access?.[node.id];
  return shared?.state === 'available' && shared.can_use !== false &&
    access?.can_use !== false && (!pin || shared.version === pin.version);
}
// Ordering belongs to the saved definition, not the serialization order of its
// nodes map. Retain older definitions without a complete children array.
function workOrderedNodes(definition){
  const nodes=definition.nodes || {},seen=new Set(),ordered=[];
  function visit(node){
    if(!node||seen.has(node.id))return;
    seen.add(node.id);ordered.push(node);
    for(const id of node.children || [])visit(nodes[id]);
  }
  Object.values(nodes).filter(node=>node.type==='p').forEach(visit);
  Object.values(nodes).forEach(visit);
  return ordered;
}
// ---- Values of a job on the stage screen (2026-11-19, design mock 19 revision 3) ----
// A job asks for its own run inputs under its row instead of in a window when the run starts. A value it takes
// from an earlier job's confirmed result is shown there, not asked.
// A job asks under its row for the values it can draw there as they are. A value whose choices are read from a
// tool or depend on another value, and the form of a shared tool, use the job screen.
function workStageAsksInRow(field){
  return Boolean(field&&field.id&&(field.scope || 'run')==='run'&&!field.authored_schema&&field.type!=='json_object'&&(field.options_source || 'manual')==='manual'&&!(Array.isArray(field.depends_on)?field.depends_on.length:field.depends_on));
}
// The values typed under a row are saved by what the row itself does: 실행 of a tool or AI job, a person's answer,
// a person's tick. A job whose row has none of these (a change request, a person's item verdicts or list) keeps the
// inputs on its own screen.
function workStageRowCarriesValues(node={}){
  if(['tool','ai'].includes(node.mode))return node.result_block!=='change_request';
  return workHumanCheckItems(node).length>0||!['item_verdict','list_confirm','checklist','ai_review','change_request'].includes(node.result_block);
}
// A job's deadline may refer to a date declared on an older procedure or stage.
function workJobInputFields(node={},definition={},local=node.inputs || []){
  const dateId=node.deadline?.input;
  if(!dateId||local.some(field=>field.id===dateId))return local;
  for(const owner of Object.values(definition.nodes || {})){
    if(owner?.type!=='p'&&owner?.type!=='t')continue;
    const date=owner.inputs?.find(field=>field.id===dateId&&(field.scope || 'run')==='run');
    if(date)return [...local,date];
  }
  return local;
}
function workStageAskFields(node={},definition={}){
  return workStageRowCarriesValues(node)?workJobInputFields(node,definition).filter(workStageAsksInRow):[];
}

// A link is a saved relationship, not evidence of a successful call. Even compact
// previews use only this round's visible, selected fields, never historical values.
// 50. The same ports are used in the API form, the procedure editor and a
// published job. Labels are for people. Only field keys and IDs form edges.
function workFlowPath(operation){
  const address=operation?.url;
  if(!address||!/^https?:\/\/|^\/(?!\/)/i.test(address))return '';
  try{
    const url=new URL(address,'https://service.invalid');
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return '';
    return url.pathname.replace(/%7B/gi,'{').replace(/%7D/gi,'}');
  }catch{return '';}
}
function workFlowEndpoint(operation,version){
  const {esc}=workUI,path=workFlowPath(operation),method=operation?.method;
  return `${method?`<b class="method50">${esc(method)}</b>`:''}<code>${esc(path||operation?.name||'연결 API')}</code>${version?`<small>v${esc(version)}</small>`:''}`;
}
function workFlowCanvas({operation,version,sources,fields,uses,action='',inputHeading='입력 출처',outputHeading='결과 사용처',empty='연결된 후속 입력 없음',more='',edit=false}){
  const {esc}=workUI;
  const port=(key,label,side,index,control)=>{
    const content=`<code>${esc(key)}</code>${label&&label!==key?`<span>${esc(label)}</span>`:''}`;
    const attr=`class="port50" data-port50="${side}${index}"`;
    return control?`<button type="button" ${attr} ${control}>${content}</button>`:`<div ${attr}>${content}</div>`;
  };
  const inputs=sources.map((s,i)=>port(s.key,s.label,'i',i,s.control)).join('');
  const outputs=fields.map((s,i)=>s.toggle?
    `<div class="port50 outRow47" data-out47="${esc(s.path)}" data-port50="o${i}"><label><input type="checkbox" ${s.toggle}><code>${esc(s.path)}</code>${s.label&&s.label!==s.path?`<span>${esc(s.label)}</span>`:''}</label></div>`:
    port(s.path,s.label,'o',i,s.control)).join('');
  const card=(body,edge,side)=>`<div class="piece50 ${side}"${edge?` data-edge50="${edge}"`:''}>${body}</div>`;
  const origin=sources.map((s,i)=>card(s.body,s.issue?'':'i'+i,'origin50')).join('');
  const targets=uses.map(s=>{
    if(s.reference)return card(s.body,fields.length?'reference':'','target50 reference50');
    const i=fields.findIndex(f=>f.path===s.path);
    return card(s.body,i>=0&&!s.issue?'o'+i:'','target50');
  }).join('');
  const api=workFlowEndpoint(operation,version);
  return `<div class="map50" data-map50${edit?' data-edit50':''}>
    <div class="strand50 ew-flow-sources"><div class="map-label50" aria-label="필요한 데이터">${esc(inputHeading)}${more}</div><div class="stack50">${origin||'<div class="vacant50">필요한 입력 없음</div>'}</div></div>
    <div class="strand50"><div class="map-label50" aria-label="도구 동작">호출 API</div>
      <div class="stack50"><div class="node50">
        ${action?`<button type="button" class="route50" ${action}>${api}${workUI.icon('f17e6')}</button>`:`<div class="route50">${api}</div>`}
        ${inputs?`<div class="pins50" aria-label="API 입력">${inputs}</div>`:''}
        ${outputs?`<div class="pins50 outs50" aria-label="API 결과"${uses.some(s=>s.reference)?' data-port50="reference"':''}>${edit?'<small>받을 결과</small>':''}${outputs}</div>`:''}
      </div></div>
    </div>
    <div class="strand50"><div class="map-label50">${esc(outputHeading)}</div><div class="stack50">${targets||`<div class="vacant50">${esc(empty)}</div>`}</div></div>
    <svg class="wires50" aria-hidden="true"></svg>
  </div>`;
}
// Draw between the actual fields after wrapping, pane resizing or font changes.
// On narrow panes the explicit keys remain legible without crossing lines.
function workFlowDraw(map){
  const svg=map.querySelector('.wires50');
  if(!svg||!map.isConnected||!map.clientWidth)return;
  const rect=svg.getBoundingClientRect(),ports=new Map();
  if(!rect.width)return;
  for(const pin of map.querySelectorAll('[data-port50]'))ports.set(pin.dataset.port50,pin);
  const curves=[];
  for(const card of map.querySelectorAll('[data-edge50]')){
    const key=card.dataset.edge50,pin=ports.get(key);
    if(!pin||!card.clientWidth||!pin.clientWidth)continue;
    const input=key[0]==='i',left=input?card:pin,right=input?pin:card;
    const a=left.getBoundingClientRect(),b=right.getBoundingClientRect();
    const x=a.right-rect.left,y=(a.top+a.bottom)/2-rect.top,u=b.left-rect.left,v=(b.top+b.bottom)/2-rect.top;
    const h=(x+u)/2,bend=`${h} ${y} ${h} ${v}`;
    curves.push(`<g data-wire50="${key}"><path d="M${x} ${y} C${bend} ${u} ${v}"/><circle cx="${x}" cy="${y}" r="3"/><circle cx="${u}" cy="${v}" r="3"/></g>`);
  }
  svg.innerHTML=curves.join('');
}
const workFlowObservers=new WeakMap();
function workFlowMount(root){
  if(!root?.querySelectorAll||typeof ResizeObserver==='undefined')return;
  let observer=workFlowObservers.get(root);
  if(!observer){
    observer=new ResizeObserver(entries=>{
      const maps=new Set(entries.map(entry=>entry.target.closest('[data-map50]')));
      for(const map of maps)if(map)workFlowDraw(map);
    });
    workFlowObservers.set(root,observer);
  }
  observer.disconnect();
  for(const el of root.querySelectorAll('[data-map50],.map50 .piece50,.map50 .node50'))observer.observe(el);
}
function workFlowUnmount(root){
  workFlowObservers.get(root)?.disconnect();
  workFlowObservers.delete(root);
}
function workFlowHighlight(event){
  const el=event.target.closest?.('[data-edge50],[data-port50]');
  if(!el||event.relatedTarget?.nodeType&&el.contains(event.relatedTarget))return;
  const map=el.closest('[data-map50]'),key=el.dataset.port50||el.dataset.edge50;
  const active=event.type==='mouseover'||event.type==='focusin';
  if(map)for(const item of map.querySelectorAll('[data-edge50],[data-port50],[data-wire50]')){
    const d=item.dataset;
    if((d.edge50||d.port50||d.wire50)===key)item.classList.toggle('lit50',active);
  }
}


// Only the consumer's recorded reference proves which attempt it used.
// A dependency, equal-looking value or adjacent display number proves nothing.
function workFlowReceipt(run,attempt,key){
  if(!run||!attempt?.id||attempt.evidence_access||attempt.run_id!==run.id)return null;
  const snapshot=attempt.snapshot,origin=snapshot?.argument_sources?.[key];
  const rule=snapshot?.job?.api_binding?.inputs?.[key]?.result;
  if(!origin?.attempt_id||!origin.result_hash||!rule?.field||rule.confirmed!==true||rule.job_id!==origin.job_id||
     snapshot.job.id!==attempt.job_id||!Object.hasOwn(snapshot.arguments||{},key))return null;
  const before=run.attempts?.find(a=>a.id===origin.attempt_id&&a.job_id===origin.job_id&&a.run_id===run.id);
  if(!before||before.evidence_access||!['succeeded','waiting_confirmation'].includes(before.status)||
     !['complete','empty'].includes(before.result?.completeness))return null;
  const saved=run.jobs?.[origin.job_id];
  if(!saved||saved.evidence_access||run.jobs?.[attempt.job_id]?.evidence_access)return null;
  if(!Array.isArray(before.result.items))return null;
  const selected=before.result.items.filter(item=>item.selected!==false);
  if(selected.some(item=>!item.row||!Object.hasOwn(item.row,rule.field)))return null;
  const values=selected.map(item=>item.row[rule.field]),given=snapshot.arguments[key];
  const single=values.length===1&&workValuesEqual(values[0],given);
  if(!single&&!workValuesEqual(values,given))return null;
  return {before,attempt,key,path:rule.field,selected,values,single,current:saved.current_attempt===before.id};
}
function workFlowReceipts(run,attempt){
  return Object.keys(attempt?.snapshot?.argument_sources||{}).map(k=>workFlowReceipt(run,attempt,k)).filter(Boolean);
}
function workFlowSample(values,max=2){
  const cell=value=>{const text=typeof value==='object'?JSON.stringify(value):String(value);return text.length>40?text.slice(0,40)+'…':text;};
  return values.length?values.slice(0,max).map(cell).join(', ')+(values.length>max?` 외 ${values.length-max}개`:''):'빈 목록';
}
function workFlowCompare(run,attempt,{changedOnly=false}={}){
  const {esc}=workUI,receipts=workFlowReceipts(run,attempt);
  const changed=receipts.some(x=>!x.current);
  if(!receipts.length||changedOnly&&!changed)return '';
  const rows=receipts.map(({before,key,path,values,current})=>{
    const id=before.job_id,saved=run.jobs[id],node=run.definition?.nodes?.[id];
    if(!node)return '';
    const now=workFlowReady(saved)&&workStageResultView(node,saved);
    const chosen=now?now.items.filter(i=>i.selected!==false):null;
    const available=chosen?.every(i=>i.row&&Object.hasOwn(i.row,path)&&i.row[path]!=null)?chosen.map(i=>i.row[path]):null;
    const show=data=>esc(data.length===1?workFlowSample(data):data.length+'개');
    const historical=`<button type="button" data-action="stage_evidence" data-job-id="${esc(id)}" data-attempt-id="${esc(before.id)}">${esc(node.name)} · ${esc(before.number)}차</button>`;
    const fresh=available?show(available):now?'전달할 값 없음':'확정 전';
    let difference='';
    if(!current&&available&&values.length>1&&available.length===values.length){
      const at=values.findIndex((v,i)=>!workValuesEqual(v,available[i]));
      difference=at===-1?'값과 순서 동일':`첫 차이 · ${key}[${at}]　${workFlowSample([values[at]])} → ${workFlowSample([available[at]])}`;
    }
    return `<div class="comparison50">${historical}<code>${esc(path)} → ${esc(key)}</code><span>당시 ${show(values)}</span>
      ${changed?`<span${!current?' class="changed50"':''}>${current?'동일한 실행':'현재 '+fresh}</span>`:''}
      ${difference?`<small>${esc(difference)}</small>`:''}</div>`;
  }).join('');
  return `<details class="receipt50"${changedOnly?' open':''}><summary>${changed?'입력 변경 비교':'실행 당시 입력 출처'} · ${esc(attempt.number)}차</summary>${rows}</details>`;
}
// Compare by the position in the exact selected array. Matching by value would
// attribute duplicate codes to the wrong row. Never infer a join across APIs.
function workFlowTraceHTML(data,row,inspect){
  const {esc}=workUI,{node,saved,sources,next,attempt}=row;
  if(!inspect||inspect.id!==node.id||inspect.attempt!==saved.current_attempt||saved.evidence_access)return '';
  const link=r=>`<button type="button" data-action="stage_jump" data-node-id="${esc(r.node.id)}">${esc(r.number)} ${esc(r.node.name)}</button>`;
  const show=(label,values)=>`<div class="value50"><b>${esc(label)}</b><pre>${esc(JSON.stringify(values,null,2))}</pre></div>`;
  let title='전달 경로',body='';
  const result=workFlowResult(row);
  if(inspect.kind==='row'){
    const item=result?.items[inspect.index];
    if(!item||item.id!==inspect.itemId||!workFlowCurrent(saved))return '';
    const fields=result.fields.filter(f=>Object.hasOwn(item.row,f.path));
    const inputs=sources.filter(s=>s.from).map(s=>{
      const receipt=workFlowReceipt(data.run,attempt,s.key);
      if(!receipt||receipt.before.job_id!==s.from.node.id)return '';
      return `<div>${link(s.from)}<code>${esc(receipt.path)} → ${esc(s.key)}</code><span>${esc(receipt.before.number)}차 · ${receipt.values.length}개</span></div>`;
    }).join('');
    if(inputs)body+=`<h5>이 작업에 사용한 입력</h5>${inputs}`;
    body+=`<h5>${esc(row.number)} ${esc(node.name)} · 선택한 행</h5>${fields.map(f=>`<div><span>${esc(f.label)}</span><code>${esc(f.path)}</code><b>${esc(workFlowCell(item,f.path))}</b></div>`).join('')}`;
    const destinations=next.filter(use=>use.input).map(({input,to})=>{
      const receipt=workFlowReceipt(data.run,to.attempt,input.key),path=input.spec.result.field;
      const confirmed=workFlowReady(saved)&&receipt?.before.id===saved.current_attempt&&receipt.path===path&&
        receipt.selected[inspect.index]?.id===item.id&&workValuesEqual(receipt.values[inspect.index],item.row[path]);
      const index=confirmed&&!receipt.single?`[${inspect.index}]`:'';
      const used=confirmed?`${to.attempt.number}차 입력 · ${workFlowSample([item.row[path]])}`:
        !workFlowReady(saved)?'확정 후 입력':to.saved.evidence_access?'권한 확인 필요':receipt&&!receipt.current?'이전 결과 사용':'사용 기록 없음';
      return `<div>${link(to)}<code>${esc(path)} → ${esc(input.key+index)}</code><span>${esc(used)}</span></div>`;
    }).join('');
    if(destinations)body+='<h5>결과 사용처</h5>'+destinations;
    else body+='<p>이 결과를 자동 입력하는 작업이 없습니다.</p>';
  }else if(inspect.kind==='input'){
    const s=sources[inspect.index];if(!s)return '';
    title=`입력 · ${s.label} (${s.key})`;
    const receipt=workFlowReceipt(data.run,attempt,s.key);
    if(s.from){
      const field=s.spec.result.field,origin=workFlowResult(s.from);
      body=link(s.from)+`<code>${esc(field)} → ${esc(s.key)}</code>`;
      if(receipt)body+=show(`${attempt.number}차 실행 당시 입력 · 출처 ${receipt.before.number}차`,receipt.single?receipt.values[0]:receipt.values);
      if(!receipt?.current){
        const issue=workFlowIssue(s,origin);
        if(issue||!workFlowReady(s.from.saved))body+=`<p>${esc(issue||'앞 작업에서 확정한 뒤 입력합니다.')}</p>`;
        else{
          const values=origin.items.map(i=>i.row[field]);
          body+=show('현재 확정값 · '+values.length+'개',s.type==='array'&&!(values.length===1&&Array.isArray(values[0]))?values:values[0]);
        }
      }
    }else body=`<p>${esc(s.spec.input?'실행할 때 직접 입력':s.spec.context?'업무 설정에서 입력':Object.hasOwn(s.spec,'constant')?'미리 지정된 값':'연결 확인 필요')}</p>`;
  }else if(inspect.kind==='output'){
    const field=workFlowFields(row)[inspect.index];if(!field)return '';
    title=`결과 · ${field.label} (${field.path})`;
    body=result?show(`${result.items.length}건 · ${workFlowState(saved)}`,result.items.map(i=>i.row[field.path])):'<p>현재 표시할 결과가 없습니다.</p>';
  }else return '';
  return `<section class="inspect50" tabindex="-1" aria-label="${esc(title)}"><header><strong>${esc(title)}</strong><button type="button" data-action="stage_trace_close" data-job-id="${esc(node.id)}">닫기</button></header>${body}</section>`;
}
function workFlowIssue(input,result){
  const {from,spec,type}=input,path=spec.result?.field;
  if(!from||!path||spec.result.confirmed!==true||!Array.isArray(from.node.api_binding?.outputs)||!from.node.api_binding.outputs.includes(path))return '연결 확인 필요';
  if(!workFlowReady(from.saved))return '';
  const items=result?.items;
  if(type==='array'&&items?.length===0&&from.saved.result?.completeness==='empty')return '';
  if(!items?.length||items.some(item=>!Object.hasOwn(item.row,path)||item.row[path]==null))return '전달할 값 없음';
  return items.length>1&&type&&type!=='array'?'한 건 선택 필요':'';
}


// The preview is a projection of the draft or an explicitly supplied example.
// No request, default arguments, credentials or invented results are involved.
function workPreviewCard({operation:op,job,exampleError='',message='',sourceName}){
  const {esc}=workUI;
  const title=job?.name||op?.name||'이름을 입력하세요';
  const text=job?.instructions||job?.description||op?.purpose||'';
  const intro=`<div class="preview-title50"><h4>${esc(title)}</h4>${text?`<p>${esc(text)}</p>`:''}</div>`;
  const pair=(label,value)=>`<div class="pair50"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  const group=(name,body)=>body?`<section><h5>${esc(name)}</h5>${body}</section>`:'';
  const hint=s=>`<p class="preview-hint50">${esc(s)}</p>`;
  if(!op){
    const checks=job?workHumanCheckItems(job):[];
    const tasks=checks.map(c=>`<li>${esc(c.name)}</li>`).join('');
    const mode=job?.api_binding?'연결 정보 확인 필요':job?.mode==='tool'?'도구 사용':job?.mode==='ai'?'AI 실행':'사람이 확인';
    return intro+pair('수행 방법',mode)+group('확인 항목',tasks?`<ul>${tasks}</ul>`:'')+
      group('완료 기준',job?.completion?.rule?`<p>${esc(job.completion.rule)}</p>`:'');
  }
  const type={integer:'정수',number:'숫자',string:'텍스트',boolean:'참 또는 거짓',object:'객체',array:'목록'};
  const parameters=(op.inputs||[]).map(f=>{
    const spec=job?.api_binding?.inputs?.[f.name],ref=spec?.result;
    const from=ref&&sourceName?.(ref.job_id);
    const label=f.label||f.name||'입력 이름';
    const origin=!job?type[f.type]||f.type:ref?(from?from+' · '+ref.field:'출처 확인 필요'):
      spec?.input?'직접 입력':spec?.context==='factory_id'?'업무 공장':spec?.context?'업무 시스템':spec?'지정값':'전달하지 않음';
    return `<div class="field50">${pair(label,origin)}<code>${esc(f.name||'—')}</code>${f.required?'<small>필수</small>':''}</div>`;
  }).join('');
  const outputs=(op.fields||[]).filter(f=>!job||Array.isArray(job.api_binding?.outputs)&&job.api_binding.outputs.includes(f.path));
  const lookup=(row,path)=>path?path.split('.').reduce((v,k)=>v!=null&&Object.hasOwn(Object(v),k)?v[k]:undefined,row):row;
  const sample=op.example==null?undefined:lookup(op.example,op.result_path);
  const items=sample==null?[]:Array.isArray(sample)?sample:[sample];
  const exampleValue=(item,f)=>{
    const v=!f.path?undefined:f.root_value&&f.path==='$'?item:lookup(item,f.path);
    return v===undefined?(items.length?'예시에 없음':type[f.type]||f.type):v===null?'값 없음':
      Array.isArray(v)?`목록 ${v.length}개`:typeof v==='object'?'객체':String(v);
  };
  const sampleRows=items.slice(0,5);
  const table=outputs.length&&sampleRows.length>1;
  const results=table?`<div class="preview-sample50" role="region" aria-label="결과 예시" tabindex="0"><table>
    <thead><tr>${outputs.map(f=>`<th scope="col">${esc(f.label||f.path||'결과 이름')}<code>${esc(f.path||'—')}</code></th>`).join('')}</tr></thead>
    <tbody>${sampleRows.map(item=>`<tr>${outputs.map(f=>`<td>${esc(exampleValue(item,f))}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`:outputs.map(f=>`<div class="field50">${pair(f.label||f.path||'결과 이름',exampleValue(items[0],f))}<code>${esc(f.path||'—')}</code></div>`).join('');
  const resultLabel=items.length?'결과 예시 · '+(items.length>sampleRows.length?`전체 ${items.length}건 중 처음 ${sampleRows.length}건`:items.length+'건'):'결과 필드';
  const warning=exampleError||(!outputs.length?'':op.example!=null&&sample===undefined?'예시에서 결과 위치를 찾을 수 없습니다.':Array.isArray(sample)&&!items.length?'예시 결과가 0건입니다.':'');
  const call=`${job?`<b>${esc(op.name)}</b>`:''}<div class="route50">${workFlowEndpoint(op,op.version)}</div>`;
  return intro+group('입력 · '+(op.inputs?.length||0)+'개',parameters||hint('따로 입력할 값이 없습니다.'))+
    group('호출 API',call)+group(resultLabel,results||hint('표시할 결과 항목이 없습니다.'))+
    (warning?`<p class="warn50">${esc(warning)}</p>`:'')+hint(message||'미리보기에서는 API를 호출하지 않습니다.');
}
function workPreviewHTML(label,body,controls=''){
  return `<details class="preview50" open><summary><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>${workUI.esc(label)}</summary>${controls}<div class="preview-content50">${body}</div></details>`;
}


function workFlowCurrent(saved={}){
  return !saved.evidence_access&&!saved.result_stale&&!['running','failed','unknown','blocked','cancelled','excluded','review_required'].includes(saved.status)&&!['failed','unknown'].includes(saved.result?.status);
}
function workFlowReady(saved={}){
  if(saved.status!=='completed'||saved.result?.status==='partial'||!workFlowCurrent(saved))return false;
  const result=saved.result;
  if(result?.completeness&&!['complete','empty'].includes(result.completeness))return false;
  if(!result?.amendment)return true;
  // Optional items may be selected but still lack a verdict. As in the API
  // executor, require all and only the selected items of this attempt.
  const selected=(result.items||[]).filter(item=>item.selected!==false);
  const confirmed=new Set(Object.values(saved.decisions||{})
    .filter(d=>d.verdict==='completed'&&d.attempt_id===saved.current_attempt&&d.result_revision===saved.result_revision)
    .map(d=>d.item_id));
  return selected.length>0&&selected.length===confirmed.size&&selected.every(item=>confirmed.has(item.id));
}
// The table renders at most eight rows, only while the result is open.
// Show one observed distribution. Do not infer a verdict from a field name,
// a missing time, or a position in a different operation's result.
function workFlowBuckets(fields,items){
  if(items.length<4)return null;
  let best=null;
  for(const field of fields){
    const groups=new Map();
    for(const item of items){
      const value=Object.hasOwn(item.row,field.path)?item.row[field.path]:null;
      if(typeof value==='object'&&value!==null||String(value).length>50){groups.clear();break;}
      const key=JSON.stringify(value??null);
      if(!groups.has(key))groups.set(key,{key,label:value==null?'값 없음':value===''?'빈 문자열':String(value),count:0});
      groups.get(key).count++;
      if(groups.size>12)break;
    }
    if(groups.size<2||groups.size>12||groups.size===items.length)continue;
    const buckets=[...groups.values()];
    if(new Set(buckets.map(b=>b.label)).size!==buckets.length)continue;
    if(!best||buckets.length<best.buckets.length)best={field,buckets};
  }
  return best;
}
function workFlowDistribution(result){
  if(!result)return '';
  const {esc}=workUI,{field,buckets}=result,total=buckets.reduce((sum,item)=>sum+item.count,0);
  const max=Math.max(...buckets.map(b=>b.count));
  return `<div class="dist50" role="group" aria-label="${esc(field.label)}별 결과">
    <div><b>${esc(field.label)}</b><button type="button" data-bucket50="" aria-pressed="true">전체 ${total}건</button></div>
    <div class="bars50">${buckets.map((item,i)=>`<button type="button" data-bucket50="${i}" aria-pressed="false"><span>${esc(item.label)}</span><strong>${item.count}</strong><i><i style="width:${100*item.count/max}%"></i></i></button>`).join('')}</div>
  </div>`;
}
// Bin only actual, unambiguous times from the same day and zone. Different
// APIs may use entirely different clocks. No event status is inferred.
function workFlowTimeline(fields,selected,rows){
  if(selected.length<8)return '';
  const {esc}=workUI;
  for(const field of fields){
    const stamps=[];
    let clock=null;
    for(const item of selected){
      const raw=item.row[field.path];
      if(typeof raw!=='string')break;
      const stamp=/^(?:(\d{4}-\d\d-\d\d)[T ])?([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d+)?(Z|[+-]\d\d:\d\d)?$/.exec(raw);
      if(!stamp)break;
      const scope=(stamp[1]||'')+' '+(stamp[5]||'');
      if(clock!=null&&scope!==clock)break;
      clock=scope;
      stamps.push(Number(stamp[2])*3600+Number(stamp[3])*60+Number(stamp[4]));
    }
    if(stamps.length!==selected.length)continue;
    const first=Math.min(...stamps),last=Math.max(...stamps);
    if(last-first<3)continue;
    const step=[1,5,10,15,30,60,120,300,600,900,1800].find(size=>Math.floor(last/size)-Math.floor(first/size)<60);
    if(!step)continue;
    const start=Math.floor(first/step)*step;
    const bins=Array.from({length:1+Math.floor((last-start)/step)},()=>({total:0,match:0}));
    const index=value=>Math.floor((value-start)/step);
    for(const value of stamps)bins[index(value)].total++;
    for(const {index:i} of rows)bins[index(stamps[i])].match++;
    const max=Math.max(...bins.map(b=>b.total)),filtered=rows.length!==selected.length;
    const tick=value=>[Math.floor(value/3600),Math.floor(value/60)%60,value%60].map(n=>String(n).padStart(2,'0')).join(':');
    const unit=step<60?step+'초':step/60+'분';
    const title=field.label+' · '+unit+' 단위',note=filtered?'선택 '+rows.length+'건 / 전체 '+selected.length+'건':'전체 '+selected.length+'건';
    return `<figure aria-label="${esc(title+' · '+note)}">
      <figcaption><b>${esc(title)}</b><span>${note}</span></figcaption>
      <div class="ticks50">${bins.map(({total,match},i)=>{
        const label=`${tick(start+i*step)} · ${filtered?match+' / ':''}${total}건`;
        return `<i title="${label}" role="img" aria-label="${label}" style="--total:${total/max*100}%;--match:${match/max*100}%"></i>`;
      }).join('')}</div>
      <div class="axis50"><span>${tick(start)}</span><span>${tick(last)}</span></div>
    </figure>`;
  }
  return '';
}
function workFlowTableHTML(node,fields,items,total,saved,expand=false){
  if(!items.length||!fields.length)return '';
  const {esc}=workUI;
  const identity=JSON.stringify([node.id,saved.current_attempt||saved.attempt_id,saved.result_revision]);
  return `<details class="ew-flow-data" data-job-id="${esc(node.id)}" data-key="${esc(identity)}"${expand?' open':''}><summary>${total>items.length?'선택한':'결과'} ${items.length}건 보기</summary>
    <div class="time50"></div>${workFlowDistribution(workFlowBuckets(fields,items))}
    <div class="ew-flow-search"><input type="search" aria-label="${esc(node.name)} 결과 검색" placeholder="결과에서 검색"><span role="status"></span></div>
    <div class="ew-flow-scroll"><table aria-label="${esc(node.name)} 결과"><thead><tr>${fields.map(f=>`<th scope="col">${esc(f.label)}</th>`).join('')}<th scope="col">전달 경로</th></tr></thead><tbody></tbody></table></div>
    <div class="ew-flow-pages" hidden><button type="button" data-flow-page="-1">이전</button><span></span><button type="button" data-flow-page="1">다음</button></div>
  </details>`;
}
function workFlowTableUpdate(table,job,move){
  const result=job&&workStageResultView(job.node,job.saved);
  if(!result){table.remove();return;}
  const {fields,items}=result,query=table.querySelector('input').value.trim().toLowerCase();
  const cell=(item,{path})=>workFlowCell(item,path);
  const selected=items.filter(item=>item?.row&&item.selected!==false);
  const distribution=table.dataset.bucket?workFlowBuckets(fields,selected):null;
  const bucket=distribution?.buckets[Number(table.dataset.bucket)];
  if(!bucket)delete table.dataset.bucket;
  for(const button of table.querySelectorAll?.('[data-bucket50]')||[]){
    button.setAttribute('aria-pressed',String(button.dataset.bucket50===(table.dataset.bucket||'')));
  }
  const rows=[];
  selected.forEach((item,index)=>{
    if(bucket&&JSON.stringify(item.row[distribution.field.path]??null)!==bucket.key)return;
    if(!query||fields.some(f=>cell(item,f).toLowerCase().includes(query)))rows.push({item,index});
  });
  const timeline=table.querySelector('.time50');
  if(timeline)timeline.innerHTML=workFlowTimeline(fields,selected,rows);
  const size=8,pages=Math.ceil(rows.length/size),page=move==null?0:Math.max(0,Math.min(pages-1,Number(table.dataset.page||0)+move));
  const start=page*size;
  table.dataset.page=page;
  table.querySelector('tbody').innerHTML=rows.slice(start,start+size).map(({item,index})=>
    `<tr>${fields.map(f=>`<td>${workUI.esc(cell(item,f))}</td>`).join('')}<td><button type="button" data-action="stage_trace" data-kind="row" data-job-id="${workUI.esc(job.node.id)}" data-at="${index}" data-item-id="${workUI.esc(item.id)}" aria-label="${index+1}번째 행 전달 경로">경로 보기</button></td></tr>`).join('')||
    `<tr><td colspan="${fields.length+1}">검색 결과가 없습니다.</td></tr>`;
  table.querySelector('[role="status"]').textContent=rows.length?`${start+1}–${Math.min(start+size,rows.length)} / ${rows.length}건`:'0건';
  const nav=table.querySelector('.ew-flow-pages');
  nav.hidden=pages<=1;
  nav.querySelector('span').textContent=`${page+1} / ${pages}`;
  nav.querySelector('[data-flow-page="-1"]').disabled=page===0;
  nav.querySelector('[data-flow-page="1"]').disabled=page>=pages-1;
}

function workFlowJob(node,definition){
  return Boolean(node.api_binding||((node.mode||'human')==='human'&&
    [...(node.deps||[]),node.result_source_job_id].some(id=>id&&definition.nodes?.[id]?.api_binding)));
}
// The publication (or the round's snapshot) owns the graph. Keep each edge once,
// linking its actual source field to its consumer. Ordering alone creates no edge.
function workRunLinks(rows,data){
  const byId=new Map(rows.map(r=>[r.node.id,r]));
  const ops=data.operations?.api_catalog?.apis||[];
  for(const row of rows){
    const binding=row.node.api_binding;
    row.api=binding&&ops.find(o=>o.id===binding.operation_id&&o.version===binding.version&&o.can_use!==false);
    row.sources=[];row.prior=[];row.next=[];
  }
  for(const row of rows){
    const {node,api}=row,mapped=new Set();
    for(const [key,spec] of Object.entries(node.api_binding?.inputs||{})){
      const ref=spec.result,from=ref&&byId.get(ref.job_id);
      const param=api?.inputs?.find(f=>f.name===key);
      const input={key,spec,from,label:param?.label||key,type:param?.type};
      row.sources.push(input);
      if(from){
        mapped.add(from.node.id);
        from.next.push({to:row,input});
      }
    }
    for(const id of new Set([...row.prerequisites,node.result_source_job_id])){
      const from=byId.get(id);
      if(!from||from===row||mapped.has(id))continue;
      const reason=node.result_source_job_id===id?'결과 참고':'선행 조건';
      row.prior.push({from,reason});from.next.push({to:row,reason});
    }
  }
}
function workFlowState(s){
  if(s.evidence_access)return '현재 권한으로 확인 불가';
  if(s.result_stale||s.status==='review_required')return '재확인 필요';
  if(s.status==='failed'||s.result?.status==='failed')return '실행 실패';
  if(s.status==='unknown'||s.result?.status==='unknown')return '결과 미확인';
  if(s.status==='partial'||s.result?.status==='partial'||s.result?.completeness==='partial')return '부분 결과';
  if(workFlowReady(s))return '완료';
  if(s.status==='completed'&&s.result?.amendment)return '선택 항목 확인 필요';
  return ({running:'실행 중',blocked:'대기',cancelled:'취소',excluded:'제외'})[s.status]||(s.result?.items?'확인 전':'실행 전');
}
function workFlowFields(row){
  const {node,api,saved}=row,labels=workFlowCurrent(saved)&&saved.result?.field_labels;
  return (Array.isArray(node.api_binding?.outputs)?node.api_binding.outputs:[]).map(path=>({path,label:
    (labels&&Object.hasOwn(labels,path)&&labels[path])||api?.fields?.find(f=>f.path===path)?.label||path}));
}
function workFlowCell(item,path){
  const value=item?.row&&Object.hasOwn(item.row,path)?item.row[path]:null;
  return value==null?'—':typeof value==='object'?JSON.stringify(value):String(value);
}
function workFlowResult(row){
  const {node,saved}=row;
  const result=!row.retyped&&workStageResultView(node,saved);
  if(!result)return null;
  const fields=workFlowFields(row);
  const items=result.items.filter(i=>i?.row&&i.selected!==false);
  const total=result.items.length;
  const many=total>1||node.result_block==='list_confirm'||Array.isArray(row.api?.example);
  return {fields,items,total,many};
}
function workFlowCompact(result){
  if(!result)return '';
  const {fields,items,total,many}=result;
  if(!total)return '조회 결과 없음';
  if(!items.length)return '선택 항목 없음';
  if(many)return total+'건'+(total!==items.length?' 중 '+items.length+'건 선택':'');
  return fields.slice(0,2).map(f=>f.label+' '+workFlowCell(items[0],f.path)).join(' · ');
}
function workFlowEdgeHTML({direction,other,number,name,path,input,title,sourceLabel,targetLabel,stage,author=false}){
  const {esc}=workUI,id=esc(other);
  const action=author?`data-author-action="flow_jump" data-id="${id}"`:`data-action="stage_jump" data-node-id="${id}"`;
  const arrow=direction==='to'?'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>':'';
  const go='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11"/></svg>';
  return `<button type="button" class="edge47 ${direction}" ${action} data-${direction}47="${id}" data-other47="${id}" data-stage47="${esc(stage||'')}" data-path47="${esc(path)}" data-input47="${esc(input)}" data-source-label47="${esc(sourceLabel||path)}" data-target-label47="${esc(targetLabel||input)}" title="${esc(title)}" aria-label="${esc(title)}">${arrow}<span class="num47">${esc(number)}</span><span class="edgeName">${esc(name)}</span>${go}</button>`;
}
function workRunFlowHTML(row,data,checkList='',selection={}){
  const {node,saved,api,sources,prior,next}=row,{esc}=workUI,binding=node.api_binding;
  const manual=(node.mode||'human')==='human'&&!binding;
  if(!binding&&!manual)return '';
  const cut=(s,n=48)=>s.length>n?s.slice(0,n)+'…':s;
  const caption=r=>[r.number,r.node.name].filter(Boolean).join(' ');
  const jump=r=>`<button type="button" class="ew-flow-jump" data-action="stage_jump" data-node-id="${esc(r.node.id)}">${esc(caption(r))}</button>`;
  const pair=(key,value)=>`<span class="ew-flow-pair"><span>${esc(key)}</span><b>${esc(value)}</b></span>`;
  const note=txt=>`<span class="ew-flow-note">${esc(txt)}</span>`;
  const compact=(parts,limit=3)=>parts.slice(0,limit).join('')+(parts.length>limit?`<details class="ew-flow-extra"><summary>${parts.length-limit}개 더 보기</summary>${parts.slice(limit).join('')}</details>`:'');
  function state(r){
    const s=r.saved;
    if(!s.evidence_access&&!s.result_stale&&['failed','unknown'].includes(s.status)&&s.decisions?.job?.verdict===s.status&&
       data.run?.attempts?.some(a=>a.id===s.current_attempt&&a.status==='succeeded')){
      return s.status==='failed'?'담당자 판정 미통과':'담당자 판정 보류';
    }
    return workFlowState(s);
  }
  // Dependencies and references are navigation only. They never identify a field.
  const refs=compact(prior.map(({from,reason})=>{
    const summary=workFlowReady(from.saved)&&workFlowCompact(workFlowResult(from));
    return `<div class="ew-flow-prior">${esc(reason==='선행 조건'?'선행 작업':reason)} ${jump(from)}${summary?note('· '+cut(summary,52)):''}</div>`;
  }));
  const related=compact(next.filter(item=>!item.input&&(!binding||item.reason!=='결과 참고')).map(({to,reason})=>
    `<div class="ew-flow-prior">${esc(reason)} ${jump(to)}</div>`),2);
  const instructions=node.instructions||node.description;
  if(manual){
    if(!instructions&&!checkList&&!workFlowJob(node,workOperationDefinition(data)))return '';
    const guide=`<div><strong>담당자가 할 일</strong><p>${esc(instructions||node.name)}</p></div>`;
    const checks=checkList?`<div><strong>확인 항목</strong>${checkList}</div>`:'';
    return `<div class="ew-run-flow">${refs}<div class="ew-flow-manual">${guide}${checks}</div>${related}</div>`;
  }

  // Use the same binding in both directions. The link describes a configuration;
  // only a complete, confirmed selection from this round can supply its preview.
  const mappings=[];
  const trace=(kind,index)=>`data-action="stage_trace" data-job-id="${esc(node.id)}" data-kind="${kind}" data-at="${index}"`;
  function handoff(input,to){
    const {from,key,label}=input,ref=input.spec.result,path=ref.field;
    const output=workFlowFields(from).find(f=>f.path===path);
    if(!output||ref.confirmed!==true)return {issue:'연결 확인 필요',link:jump(from===row?to:from)};
    const incoming=to===row,other=incoming?from:to;
    const name=output.label===path?from.node.inputs?.find(f=>f.id===from.node.api_binding?.inputs?.[path]?.input)?.name||output.label:output.label;
    const title=`${from.number} ${name} → ${to.number} ${label} · ${other.node.name} 작업으로 이동`;
    const link=workFlowEdgeHTML({direction:incoming?'from':'to',other:other.node.id,stage:other.node.parent,number:other.number,name:other.node.name,path,input:key,title,sourceLabel:name,targetLabel:label});
    const receipt=workFlowReceipt(data.run,to.attempt,key);
    const used=receipt&&receipt.before.id===from.saved.current_attempt&&receipt.path===path;
    const edge={name,link,previous:Boolean(receipt&&!used),used:used?`${to.attempt.number}차 입력에 사용`:receipt?'이전 결과 사용':''};
    if(!workFlowReady(from.saved))return edge;
    const result=workFlowResult(from),issue=workFlowIssue(input,result);
    if(issue)return {...edge,issue};
    const items=result.items;
    const sample=items.slice(0,2).map(item=>cut(workFlowCell(item,path),32)).join(', ')+(items.length>2?` 외 ${items.length-2}개`:'');
    return {...edge,amount:items.length,total:result.total,sample:items.length?sample:'빈 목록'};
  }
  const incoming=sources.map(input=>input.from&&handoff(input,row));
  const allReady=incoming.length>0&&incoming.every(edge=>edge?.amount!=null&&!edge.used);
  const ports=sources.map((input,index)=>{
    const {key,spec,from,label}=input,ref=spec.result,local=spec.input&&node.inputs?.find(f=>f.id===spec.input);
    let title=local?.name||label,amount='',body='';
    if(from){
      const edge=incoming[index];
      if(label===key&&edge.name)title=edge.name;
      const source=edge.name&&edge.name!==title?edge.name:'';
      const ready=edge.amount!=null;
      if(ready)amount=edge.total>edge.amount?`${edge.total}건 중 ${edge.amount}건 확정`:`${edge.amount}개`;
      const status=edge.issue||edge.used||(ready?(allReady?'':'자동 입력'):'결과 확정 후 입력'+(data.run?' · '+state(from):''));
      const detail=[source,status,ready&&!edge.previous?(edge.sample||'빈 값'):''].filter(Boolean).join('　');
      const sample=edge.previous&&ready?`<div class="sample47">현재 확정값 · ${esc(edge.sample||'빈 값')}</div>`:'';
      body=edge.link+`<code class="key50">${esc(ref.field)}</code>`+(detail?`<div class="sub47">${esc(detail)}</div>`:'')+sample;
      mappings.push(pair(`${label} (${key})`,`${caption(from)} · ${ref.field}`));
    }else{
      // A string or a structured constant may contain credentials. Show only saved, ordinary input values.
      const text=ref?'연결 확인 필요':spec.input?'실행할 때 직접 입력':spec.context?(spec.context==='factory_id'?'업무 공장':'업무 시스템'):'미리 지정된 값';
      let value='';
      if(local&&!saved.evidence_access&&workStageAsksInRow(local)&&!['password','secret'].includes(local.type)){
        const raw=data.run?.inputs?.[local.id];
        if(raw!=null&&typeof raw!=='object')value=cut(String(raw),32);
      }else if(!ref&&['number','boolean'].includes(typeof spec.constant))value=String(spec.constant);
      body=`<div class="sub47">${esc(value&&local?'직접 입력한 값':text)}</div>`+(value?`<div class="sample47">${esc(value)}</div>`:'');
      mappings.push(pair(`${label} (${key})`,local?.name||text));
    }
    const bodyHTML=`<section class="in47" data-in47="${esc(key)}"><div class="row47"><b>${esc(title)}</b>${amount?`<span class="amount47">${amount}</span>`:''}</div>${body}</section>`;
    return {key,label:title,body:bodyHTML,issue:ref&&(!from||!incoming[index]?.name),control:from&&!saved.evidence_access?trace('input',index):''};
  });
  const purpose=instructions||api?.purpose;
  const toolTitle=api?.name&&api.name!==node.name?`<strong>${esc(api.name)}</strong>`:'';
  const action=toolTitle||purpose?`<div class="summary50">${toolTitle}${purpose?`<p>${esc(purpose)}</p>`:''}</div>`:'';
  const links=next.filter(item=>item.input).map(({to,input})=>{
    const edge=handoff(input,to),path=input.spec.result.field,label=edge.name||path;
    mappings.push(pair(`${label} → ${input.label}`,`${path} → ${caption(to)} · ${input.key}`));
    const count=edge.previous?'':edge.amount>1?` ${edge.amount}개`:edge.amount&&edge.total>1?' '+edge.sample:'';
    const status=edge.issue||edge.used||(edge.amount===0?'빈 목록 자동 입력':edge.amount?'자동 입력':'확정 후 입력');
    const body=`<div class="send47" data-send47="${esc(path)}">${edge.link}<code class="key50">${esc(input.key)}</code><div><b>${esc(label+count)}</b> ${esc(status)}</div></div>`;
    return {path,body,issue:!edge.name};
  });
  for(const {to,reason} of next)if(reason==='결과 참고'){
    links.push({reference:true,body:`<span class="sub47">결과 참고</span>${jump(to)}<span class="sub47">담당자 확인</span>`});
  }
  const fields=workFlowFields(row),result=workFlowResult(row),items=result?.items||[],first=items[0];
  const before=!result&&state(row)==='실행 전';
  let message='',count='',table='';
  if(result){
    const {total,many}=result;
    if(!workFlowReady(saved))message=note(state(row));
    if(!items.length)message+=note(total?'선택 항목 없음':'조회 결과 없음');
    else if(many){
      count=`<strong>${total}건${items.length<total?` 중 ${items.length}건 ${workFlowReady(saved)?'확정':'선택'}`:''}</strong>`;
      if(items.length>1)message+='<div class="first47">첫 번째 결과</div>';
      table=workFlowTableHTML(node,fields,items,total,saved,items.length>3&&selection.focusedRow50===row);
    }
  }else if(!before)message=note(state(row));
  else if(node.result_block==='list_confirm'||Array.isArray(api?.example))count='<small>목록</small>';
  const preview=path=>{
    const value=workFlowCell(first,path);
    return result.many?cut(value,74):value;
  };
  const values=compact(fields.map(f=>
    `<div class="outRow47" data-out47="${esc(f.path)}"><span>${esc(f.label)}</span>${first?`<b>${esc(preview(f.path))}</b>`:''}</div>`),4);
  const more=items.length>1&&items.length<=3?items.slice(1).map(item=>note(cut(fields.map(f=>workFlowCell(item,f.path)).join(' · '),74))).join(''):'';
  const heading=before?'예상 결과':node.result_block==='change_request'?'처리 결과':'실행 결과';
  const resultBody=before||first?`<div class="result47">${values||note('표시할 항목 없음')}${more}</div>`:'';
  const output=`<div class="out47 ew-flow-output"><div class="row47"><h4>${heading}</h4>${count}</div>${message}${resultBody}</div>`;
  const path=workFlowPath(api);
  const desc=[api?.name||binding.operation_id,binding.version?`v${binding.version}`:'',api?.method,path].filter(Boolean).join(' · ');
  const info=`<details class="ew-flow-api"><summary>API 상세</summary>${pair('연결 API',desc)}${api?.purpose?pair('용도',api.purpose):''}${mappings.length?`<strong>입력과 결과 연결</strong>${compact(mappings,6)}`:''}${fields.length?pair('응답 항목',fields.map(f=>`${f.label} (${f.path})`).join(' · ')):''}</details>`;
  const canvas=workFlowCanvas({operation:api,version:binding.version,sources:ports,uses:links,
    action:`data-action="stage_flow_api" data-job-id="${esc(node.id)}" aria-label="API 상세 열기"`,
    fields:fields.map((field,index)=>({...field,control:first?trace('output',index):''})),
    more:allReady?'<span class="auto47">앞 작업에서 자동 입력</span>':''});
  const traceHTML=workFlowTraceHTML(data,row,selection.flow50?.trace);
  const compare=workFlowCompare(data.run,row.attempt,{changedOnly:true});
  return `<div class="ew-run-flow" data-flow-number47="${esc(row.number)}" data-flow-job47="${esc(node.id)}"><div class="trace47" hidden></div><div class="flow47">${canvas}${action}${output}</div>${compare}${traceHTML}<div class="tail47">${table}${info}</div>${refs}${related}</div>`;
}


function workStageGivenValues(node={},definition={},run={}){
  const given=[];
  for(const [name,source] of Object.entries(node.api_binding?.inputs || {})){
    const ref=source?.result,from=ref&&definition.nodes?.[ref.job_id];if(!from)continue;
    const saved=run.jobs?.[from.id] || {},ready=workFlowReady(saved),items=(Array.isArray(saved.result?.items)?saved.result.items:[]).filter(item=>item&&item.selected!==false);
    const values=items.map(item=>item?.row?.[ref.field]).filter(value=>value!==undefined&&value!==null&&typeof value!=='object');
    // The name people already know: the result's own label, else the name under which the earlier job asked for it.
    const asked=from.api_binding?.inputs?.[name]?.input,field=(from.inputs || []).find(item=>item.id===asked);
    given.push({name,label:ready&&saved.result?.field_labels?.[ref.field] || field?.name || name,from:from.name,ready,value:ready?(values.length===1?String(values[0]):values.length>1?values.length+'건':''):''});
  }
  return given;
}
function workStageAwaitsValue(node,definition,run){return workStageGivenValues(node,definition,run).some(value=>!value.ready);}
// Typed values are kept until they are saved with the run. One key for a run, one for the time before it starts.
function workStageValueScope(data,selection={}){return [data.capabilities?.actor_id || '',data.workflow?.id || data.run?.workflow_id || '',data.run?.id || 'new@'+(selection.factory_id || '')].join('/');}
function workStageValue(data,selection,field){
  const draft=selection.stage_values?.[workStageValueScope(data,selection)];
  return draft&&Object.hasOwn(draft,field.id)?draft[field.id]:data.run?.inputs?.[field.id];
}
// What a job that reads through an API brought back, with the names the API specification gives its fields.
function workStageResultView(node={},saved={}){
  // A run that failed brought nothing back; its record stays in the area below.
  const result=saved.result;if(!node.api_binding||!result||!Array.isArray(result.items)||!workFlowCurrent(saved))return null;
  const labels=result.field_labels || {},paths=(Array.isArray(node.api_binding.outputs)?node.api_binding.outputs:Object.keys(labels)).filter(path=>typeof path==='string');
  return {items:result.items,fields:paths.map(path=>({path,label:labels[path] || path}))};
}
// options come from the editor's try only (see workStageRowHTML).
function workStageHasValues(row,data,options={}){
  const {node,saved}=row;
  const definition=workOperationDefinition(data);
  return workStageAskFields(node,definition,options).length>0||workStageGivenValues(node,definition,data.run || {}).length>0||Boolean(data.run&&workStageResultView(node,saved))||Boolean(options.problem);
}
function workStageJobValuesHTML(row,data,selection,options={}){
  const {esc,time}=workUI,{node,saved,attempt}=row,run=data.run || {},id=node.id,definition=workOperationDefinition(data);
  const asks=workStageAskFields(node,definition,options),given=options.flow?[]:workStageGivenValues(node,definition,run),result=!options.flow&&data.run&&!row.retyped?workStageResultView(node,saved):null;
  if(!asks.length&&!given.length&&!result&&!options.problem)return '';
  const errors=selection.stage_value_errors?.[workStageValueScope(data,selection)] || {};
  // Before the run a person's job is not started from its row, so its fields wait for 시작 as its answer does.
  // A field is open only while something on the row can save it: 실행 of a tool or AI job (also while it waits for
  // an earlier job's value), a person's answer, or a tick still to make. Before the round only 실행 can.
  const tool=['tool','ai'].includes(node.mode),checks=workHumanCheckItems(node),ticks=workCheckDecisions(saved);
  const saves=tool?(data.run?workStageCanExecute(node,saved,run,data):!row.toolMissing)
    :!data.run?false:checks.length?workStageCanCheck(node,saved,run)&&checks.some(item=>!ticks[item.id]):Boolean(row.canDecide);
  // options.readOnly: the procedure screen before a round, where no row has a button (시작 starts the round).
  const locked=Boolean(options.readOnly)||!saves||workUI.finished(run)||run.can_write===false||saved.can_execute===false||['running','excluded'].includes(saved.status);
  const text=value=>value===undefined||value===null?'':typeof value==='object'?JSON.stringify(value):String(value);
  const askRows=asks.map(field=>{
    const value=workStageValue(data,selection,field),error=errors[field.id] || '',control=workInputHTML(field,value,{disabled:locked,prefix:'stage-'+id,people:data.people || [],bare:true,invalid:error});
    return `<dt><label for="ew-stage-${esc(id)}-${esc(field.id)}">${esc(field.name || field.id)}</label></dt><dd>${control}${error?`<small class="ew-vd-ask-error" id="ew-stage-${esc(id)}-${esc(field.id)}-error" role="alert">${esc(error)}</small>`:''}</dd>`;
  }).join('');
  const givenRows=given.map(value=>`<dt>${esc(value.label)}</dt><dd>${value.value?`<span>${esc(value.value)}</span>`:''}<span class="ew-vd-given">${esc(value.from)}에서</span></dd>`).join('');
  const asked=asks.length||given.length?`<section><h4>입력</h4><dl class="ew-vd-tool-values ew-vd-ask-values">${askRows}${givenRows}</dl></section>`:'';
  let came='';
  if(result){
    const note=[result.items.length===1?'':result.items.length+'건',attempt?attempt.number+'차 · '+time(attempt.finished_at || attempt.created_at):''].filter(Boolean).join(' · ');
    const body=result.items.length===1?`<dl class="ew-vd-tool-values">${result.fields.map(field=>`<dt>${esc(field.label)}</dt><dd>${esc(text(result.items[0]?.row?.[field.path]))}</dd>`).join('')}</dl>`
      :result.items.length?`<ol class="ew-vd-rows" aria-label="${esc(node.name)} 결과">${result.items.map(item=>`<li>${result.fields.map(field=>`<span>${esc(text(item?.row?.[field.path]))}</span>`).join('')}</li>`).join('')}</ol>`:'';
    came=`<section data-stage-result><h4>결과${note?`<span>${esc(note)}</span>`:''}</h4>${body}</section>`;
  }
  return `<div class="ew-vd-evidence ew-vd-job-values" id="stage-values-${esc(id)}"><div class="ew-vd-tool-detail" data-stage-values data-job-id="${esc(id)}">${options.problem || ''}${asked}${came}</div></div>`;
}
// A list that came back is confirmed from its row; the confirmation itself (what is kept, the reason) is the one of the job screen.
function workStageCanConfirmList(node,saved={},run={}){
  return node.result_block==='list_confirm'&&!workUI.finished(run)&&run.can_write!==false&&saved.can_decide!==false&&saved.can_execute!==false&&Boolean(saved.attempt_id || saved.current_attempt)&&!saved.evidence_access&&!saved.result_stale&&['waiting_confirmation','awaiting_confirmation'].includes(saved.status);
}
// One index per render. A nested job belongs to every enclosing stage, in
// saved order, even in older definitions with incomplete children arrays.
function workStageIndex(data){
  const definition=workOperationDefinition(data),ordered=workOrderedNodes(definition);
  const stages=ordered.filter(node=>node.type==='t');
  const jobs=new Map(stages.map(stage=>[stage.id,[]])),attempts=new Map();
  for(const node of ordered){
    if(node.type!=='j')continue;
    for(const parent of workUI.lineage(node.id,definition))jobs.get(parent.id)?.push(node);
  }
  for(const attempt of data.run?.attempts || []){
    const id=attempt.job_id;
    if(!attempts.has(id))attempts.set(id,[]);
    attempts.get(id).push(attempt);
  }
  return {definition,stages,jobs,attempts};
}
// options.try: the rows of the editor's try (workTryRow). The work screen passes none.
function workStageRows(data,stage,options={},index=workStageIndex(data)){
  const run=data.run || {},definition=index.definition;
  return (index.jobs.get(stage.id) || []).map(node=>{
    const saved=run.jobs?.[node.id] || {},awaits=workStageAwaitsValue(node,definition,run);
    const attempts=index.attempts.get(node.id) || [],attempt=attempts.find(item=>item.id===(saved.attempt_id || saved.current_attempt));
    const decision=workStageDecision(node,saved,definition,attempt),automatic=workStageAutomatic(node),state=saved.status || 'unstarted';
    let group='waiting',label='',tone='none';
    if(state==='running'){group='running';label='실행 중';}
    // A job that has not run and has not been answered has nothing to review again: when the job before it runs,
    // it stays what it was (대기, 실행 필요, 확인 필요).
    else if((saved.result_stale||state==='review_required')&&(attempts.length||Object.keys(saved.decisions || {}).length||saved.attempt_id||saved.current_attempt))label='다시 검토 필요';
    else if(decision){group='result';label=decision.label;tone=workStageTone(decision.verdict,label);}
    else if(state==='completed'){group='result';label=automatic?'실행 완료':'완료';tone='ok';}
    else if(['failed','partial','unknown','cancelled','excluded'].includes(state)){group='result';label=state==='failed'?'실행 실패':workUI.statuses[state] || state;}
    else if(workToolConnectionRequired(node))label='도구 연결 필요';
    else if(awaits)label='대기';
    else if(['waiting_input','awaiting_input','blocked','scheduled'].includes(state))label=workUI.statuses[state];
    else if((node.mode || 'human')==='human')label='확인 필요';
    else if(['waiting_confirmation','awaiting_confirmation'].includes(state))label='판정 필요';
    else label='실행 필요';
    const row={node,saved,attempt,attempts,decision,automatic,state,group,label,tone,toolMissing:workToolConnectionRequired(node),awaits,canDecide:Boolean(data.run)&&workStageCanDecide(node,saved,run),canExecute:Boolean(data.run)&&!awaits&&workStageCanExecute(node,saved,run,data)};
    return options.try?workTryRow(row,data,options):row;
  });
}
// What a row of the editor's try says differently from the work screen (2026-11-20, design mock 21 revision 2):
// an EES change request is never sent from a try; a job being run from this window shows as running before the
// server says so; a value changed since the last run asks for another run (rule 9); a failure is counted by what
// went wrong (rule 11, failures: job id -> word); a verdict other than 적합 stays a choice (rule 10).
function workTryRow(row,data,{failures={},retyped={},running=''}={}){
  const {node,saved}=row,id=node.id,run=data.run || {};
  if(node.result_block==='change_request')return {...row,group:'waiting',label:'시험에서는 보내지 않아요',tone:'none',canDecide:false,canExecute:false,unsent:true};
  if(running===id||row.state==='running')return {...row,state:'running',group:'running',label:'실행 중',tone:'none',canDecide:false,canExecute:false};
  if(retyped[id])return {...row,state:'unstarted',group:'waiting',label:'실행 필요',tone:'none',decision:null,canDecide:false,retyped:true};
  if(failures[id])return {...row,group:'waiting',label:failures[id],tone:'none',canDecide:false};
  const again=Boolean(row.decision)&&row.tone!=='ok'&&!row.canDecide&&!workUI.finished(run)&&run.can_write!==false&&saved.can_decide!==false&&saved.can_execute!==false&&!saved.evidence_access&&!saved.result_stale&&!['running','excluded'].includes(saved.status)&&!['item_verdict','list_confirm','checklist','ai_review'].includes(node.result_block);
  return again?{...row,canDecide:true}:row;
}
// Items a person ticks one by one (2026-11-18). Same rule as the server's human_check_items:
// only a human job whose confirmation kind is the check list has them.
function workHumanCheckItems(node={}){
  if((node.mode || 'human')!=='human'||node.result_block!=='checklist'||!Array.isArray(node.confirmation_items))return [];
  return node.confirmation_items.filter(item=>item&&typeof item.id==='string'&&item.id&&typeof item.name==='string'&&item.name.trim());
}
// Ticks made before an input or an earlier job changed no longer count: the list is ticked again and the
// earlier ticks stay in the record.
function workCheckStale(saved={}){
  return Boolean(saved.result_stale||saved.status==='review_required');
}
function workCheckDecisions(saved={}){
  return workCheckStale(saved)?{}:saved.decisions || {};
}
function workStageCanCheck(node,saved={},run={}){
  return !workUI.finished(run)&&run.can_write!==false&&saved.can_decide!==false&&saved.can_execute!==false&&!['running','excluded','completed'].includes(saved.status);
}
// The usual answer of a person's check is one click; the other answers stay behind the arrow.
function workStagePrimaryJudgment(row,data){
  if((row.node.mode || 'human')!=='human'||!row.canDecide||row.decision)return null;
  return workStageJudgments(row.node,workOperationDefinition(data)).find(word=>word.status==='completed') || null;
}
// Same rule the server applies to close_run: every job is completed, excluded or a confirmed partial result.
function workRunFinishable(data){
  const run=data.run;if(!run||workUI.finished(run)||run.can_write===false)return false;
  const jobs=Object.values(workOperationDefinition(data).nodes || {}).filter(node=>node.type==='j');
  return jobs.length>0&&jobs.every(node=>{const saved=run.jobs?.[node.id] || {};return ['completed','excluded'].includes(saved.status)||saved.partial_confirmed===true;});
}
function workLastFinishedRun(data,selection){
  const workflow=data.workflow;if(!workflow?.id)return null;
  const definition=workPublishedDefinition({workflow}),factory=definition.execution_scope==='system'?'':selection.factory_id || '';
  return (data.runs || []).filter(run=>run.workflow_id===workflow.id&&workUI.finished(run)&&run.closed_at&&(run.factory_id || '')===factory).sort((a,b)=>String(b.closed_at).localeCompare(String(a.closed_at)))[0] || null;
}
const workFinishButtonHTML='<button type="button" class="ew-secondary ew-stage-run-button" data-action="finish_run" data-mutation><span>끝내기</span></button>';
const workStageActionIcons=Object.freeze({play:'<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M4.5 2.75L11 7L4.5 11.25V2.75Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/></svg>',retry:'<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5V5h-2.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'});
function workStageValuesHTML(value){
  const {esc}=workUI,entries=value&&typeof value==='object'&&!Array.isArray(value)?Object.entries(value):[['값',value]];
  return entries.length?`<dl class="ew-vd-tool-values">${entries.map(([key,item])=>`<dt>${esc(key)}</dt><dd>${item&&typeof item==='object'?`<pre>${esc(JSON.stringify(item,null,2))}</pre>`:esc(item ?? '기록 없음')}</dd>`).join('')}</dl>`:'<p>기록된 값이 없습니다.</p>';
}
function workStageNoteHTML(row,data,selection,savedNote='',recorded=false){
  const {esc}=workUI,key=workStageNoteKey(data,row.node),readonly=recorded||!data.run||!row.canDecide,value=recorded?savedNote:selection.stage_notes?.[key] || '',limit=workStageNoteLimit(row.node,workOperationDefinition(data));
  return `<label class="ew-vd-note"><span>사유 <small>(선택)</small></span><textarea data-stage-note data-job-id="${esc(row.node.id)}" maxlength="${limit}" aria-label="${esc(row.node.name)} 판정 사유"${readonly?` readonly aria-readonly="true" title="${recorded?'저장된 판정 사유':'읽기 전용 판정 사유'}"`:' placeholder="판정과 함께 남길 사유를 입력해 주세요."'}>${esc(value)}</textarea></label>`;
}
function workAuthoredStageTool(row,data){
  if(row.attempt)return row.attempt.snapshot?.shared_tool?.source==='authored'?row.attempt.snapshot.shared_tool:row.attempt.result?.source==='authored'?{source:'authored'}:null;
  const tool=data.run?.shared_tools?.find(item=>item.id===row.node.shared_tool_id) || data.operations?.shared_tools?.find(item=>item.id===row.node.shared_tool_id);
  return tool?.source==='authored'?tool:null;
}
function workAuthoredStageValues(node,data,attempt){
  if(attempt)return attempt.evidence_access?{}:attempt.snapshot?.effective_arguments ?? attempt.snapshot?.arguments ?? attempt.inputs ?? {};
  const values={};for(const [id,binding] of Object.entries(node.argument_bindings ?? node.execution?.argument_bindings ?? {})){
    if(Object.hasOwn(binding,'constant'))values[id]=binding.constant;
    else if(binding.input){const field=node.inputs?.find(item=>item.id===binding.input),inputs=data.run?.inputs || {},settings=data.settings?.values || {},value=Object.hasOwn(inputs,binding.input)?inputs[binding.input]:Object.hasOwn(settings,binding.input)?settings[binding.input]:field?.default;if(value!==undefined)values[id]=value;}
  }return values;
}
function workAuthoredStageRowHTML(row,data,selection,number){
  const {esc,icon,time}=workUI,{node,saved,attempts}=row,id=node.id,selected=attempts.find(item=>item.id===selection.stage_attempts?.[id]),attempt=selected || row.attempt,old=Boolean(attempt&&attempt.id!==(saved.attempt_id || saved.current_attempt)),tool=attempt?(attempt.snapshot?.shared_tool || {source:'authored'}):workAuthoredStageTool(row,data),historical=(saved.decision_history || []).find(item=>item.item_id==='job'&&item.attempt_id===attempt?.id),decision=old?(historical?workStageDecision(node,{decisions:{job:historical}},workOperationDefinition(data),attempt):null):row.decision,sourceNode=attempt?.snapshot?.job || node,canDecide=!old&&row.canDecide&&!attempt?.evidence_access&&!saved.evidence_access&&!['failed','unknown','running'].includes(attempt?.status),blocked=Boolean(data.run)&&!row.canExecute,label=row.state==='running'?'조회 중':attempts.length?'다시 실행':'지금 실행',redacted=Boolean(attempt?.evidence_access||!old&&saved.evidence_access);
  const execute=workSingleRunActive(data,selection)?'':!decision?`<button type="button" class="ew-authored-run" data-action="${data.run?'stage_execute':'stage_start'}" data-job-id="${esc(id)}"${data.run?' data-mutation':''}${blocked?' disabled data-own-disabled="true"':''}>${label}</button>`:`<span class="ew-authored-approved" data-verdict="${workStageTone(decision.verdict,decision.label)}">${esc(decision.label)}</span>`;
  const selector=attempts.length>1?`<label class="ew-attempt-select"><span>실행 내역</span><select data-stage-attempt data-job-id="${esc(id)}" aria-label="${esc(node.name)} 실행 내역">${attempts.slice().reverse().map(item=>`<option value="${esc(item.id)}"${item.id===attempt?.id?' selected':''}>${esc(item.number)}차 · ${esc(time(item.finished_at || item.created_at))}</option>`).join('')}</select></label>`:'';
  const toolLabel=`<p class="ew-authored-tool">${esc(tool?.name || '도구 정보 확인 필요')}${tool?.version?' · v'+esc(tool.version):''}</p>`,values=redacted?'':workAuthoredValuesHTML(tool,workAuthoredStageValues(node,data,attempt),attempt?.snapshot?.arguments),result=attempt?workAuthoredResultHTML(redacted?{...attempt,evidence_access:'requires_current_source_access'}:attempt,{compact:Boolean(decision)}):'',person=decision?(data.people || []).find(item=>item.id===decision.actor_id||item.value?.id===decision.actor_id):null,notice=saved.block_reason || saved.reason;
  const verdict=canDecide?`<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="${esc(id)}" aria-haspopup="menu" aria-expanded="${selection.stage_verdict_job===id}" aria-controls="ees-stage-verdict-menu" aria-label="${esc(node.name+' 판정 선택')}"><span>판정 선택</span>${icon('f17e6')}</button>`:!old&&['unknown','blocked'].includes(attempt?.status)?'':'<span class="ew-authored-awaiting">'+esc(old?'이전 실행 결과':row.label)+'</span>';
  const guide=workRunGuidance(redacted?node:sourceNode,(!redacted&&attempt?.snapshot?.definition)||workOperationDefinition(data));
  const criteria=guide||!attempt?`<section class="ew-authored-criterion"><h4>${attempt?'확인 기준':'결과 확인 · 사람이 확인'}</h4>${guide}</section>`:'';
  const content=decision?`<p class="ew-authored-confirmed-by">사람이 확인 · ${esc(person?.name || person?.label || decision.actor_id)} · ${esc(time(decision.created_at))}</p>${workStageNoteHTML(row,data,selection,decision.note,true)}<section class="ew-authored-evidence"><h4>실행 근거</h4>${toolLabel}${values}${result}</section>${criteria}`:`${toolLabel}${values}${result}${criteria}${attempt?`<section class="ew-authored-verdict"><div><h4>사람이 확인</h4><span>${old?'이전 실행':canDecide?'판정 필요':esc(row.label)}</span></div>${verdict}${canDecide?'<p>문서 내용을 확인하고 판정을 선택합니다.<br>조회 성공만으로 승인되지는 않습니다.</p>':''}${canDecide?`<details class="ew-authored-note" data-key="stage-note-${esc(id)}"><summary>사유 · 선택</summary>${workStageNoteHTML(row,data,selection)}</details>`:''}</section>`:''}`;
  return `<section class="ew-vd-entry ew-center-task-row ew-authored-stage-card" data-key="stage-job-${esc(id)}" data-stage-job="${esc(id)}" data-vd-item="${esc(id)}" data-handler="human" data-authored-stage><header><span class="ew-center-task-number" aria-hidden="true">${number}</span><button type="button" class="ew-vd-name" data-action="job" data-job-id="${esc(id)}">${esc(node.name)}</button>${execute}</header>${selector}${old?'<p class="ew-authored-old">이전 실행의 입력·결과·판정입니다.</p>':''}${notice?`<p class="ew-warning">${esc(workReasonText(notice,data.operations?.shared_tool_messages))}</p>`:''}${content}</section>`;
}
function workFlowRecordedArguments(attempt,run){
  const snapshot=attempt.snapshot||{},inputs=snapshot.job?.api_binding?.inputs;
  const args=snapshot.arguments??attempt.inputs??{};
  if(!inputs)return args;
  return Object.fromEntries(Object.entries(args).map(([key,value])=>{
    const spec=inputs[key];
    if(!spec||Object.hasOwn(spec,'constant')&&!['number','boolean'].includes(typeof value))return [key,'지정값 · 비공개'];
    if(spec.result&&!workFlowReceipt(run,attempt,key))return [key,'출처 확인 필요'];
    const field=spec.input&&snapshot.job.inputs?.find(f=>f.id===spec.input);
    if(field&&['secret','password'].includes(field.type))return [key,'비공개'];
    return [key,value];
  }));
}
function workStageEvidenceHTML(row,data,selection){
  const {esc,icon,time}=workUI,{node,saved,attempts,automatic}=row,run=data.run || {},id=node.id;
  if(!automatic&&(!node.mode||node.mode==='human')){
    const decisions=Array.isArray(saved.decision_history)?saved.decision_history:Object.values(saved.decisions || {}),records=decisions.filter(item=>item.item_id==='job').slice().sort((a,b)=>(b.result_revision || 0)-(a.result_revision || 0)||String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const recordHTML=record=>{const attempt=attempts.find(item=>item.id===record.attempt_id),decision=workStageDecision(node,{decisions:{job:record}},workOperationDefinition(data),attempt),person=(data.people || []).find(item=>item.id===record.actor_id || item.value?.id===record.actor_id);return `<div class="ew-vd-selection-record"><p data-human-selection><b>${esc(decision.label)} 선택</b><span>${esc(person?.name || person?.label || record.actor_id)} · ${esc(time(record.created_at))}</span></p></div>${workStageNoteHTML(row,data,selection,decision.note,true)}`;};
    return `<div class="ew-vd-evidence ew-vd-human-record" id="stage-evidence-${esc(id)}">${records.length?recordHTML(records[0])+(records.length>1?`<details class="ew-vd-prior-selections" data-key="prior-selections-${esc(id)}"><summary>이전 판정 ${records.length-1}건</summary>${records.slice(1).map(recordHTML).join('')}</details>`:''):`<div class="ew-vd-selection-record"><p>아직 판정을 선택하지 않았습니다.</p></div>${workStageNoteHTML(row,data,selection)}`}</div>`;
  }
  const selected=attempts.find(item=>item.id===selection.stage_attempts?.[id]),attempt=selected || (row.state==='running'?attempts.filter(item=>item.status!=='running').at(-1):row.attempt) || (row.state==='running'?null:attempts.at(-1)),pending=row.state==='running'?'<p class="ew-execution-pending" role="status">실행 중 · 이번 실행 결과는 아직 없습니다.</p>':'';
  const selector=attempts.length>1?`<label class="ew-attempt-select"><span>실행 내역</span><select data-stage-attempt data-job-id="${esc(id)}" aria-label="${esc(node.name)} 실행 내역">${attempts.slice().reverse().map(item=>`<option value="${esc(item.id)}"${item.id===(attempt?.id || selected?.id || saved.current_attempt)?' selected':''}>${esc(item.number)}차 · ${esc(time(item.finished_at || item.created_at))}</option>`).join('')}</select></label>`:'';
  if(!attempt||attempt.status==='running')return `<div class="ew-vd-evidence" id="stage-evidence-${esc(id)}">${selector}${pending || '<p>아직 실행하지 않았습니다.</p>'}</div>`;
  if(attempt.evidence_access || (attempt.id===saved.attempt_id&&saved.evidence_access))return `<div class="ew-vd-evidence" id="stage-evidence-${esc(id)}">${selector}<p>현재 계정으로 근거를 다시 확인해야 합니다.</p></div>`;
  if(attempt.snapshot?.shared_tool?.source==='authored'){const tool=attempt.snapshot.shared_tool;return `<div class="ew-vd-evidence ew-authored-evidence" id="stage-evidence-${esc(id)}">${pending}${selector}<h4>실행 근거</h4><p>${esc(tool.name)} · v${esc(tool.version)}</p>${workAuthoredValuesHTML(tool,attempt.snapshot.effective_arguments ?? attempt.snapshot.arguments ?? attempt.inputs ?? {},attempt.snapshot.arguments)}${workAuthoredResultHTML(attempt)}</div>`;}
  const attemptRecord=(saved.decision_history || Object.values(saved.decisions || {})).find(item=>item.item_id==='job'&&item.attempt_id===attempt.id),attemptDecision=attemptRecord?workStageDecision(node,{decisions:{job:attemptRecord}},run.definition,attempt):null,old=attempt.id!==(saved.attempt_id || saved.current_attempt),snapshot=attempt.snapshot || {},reference=snapshot.tool_reference || snapshot.job?.tool_reference || {},shared=snapshot.shared_tool || {},toolKey=attempt.id+':tool',opened=selection.stage_tool===toolKey,toolName=shared.name || reference.name || reference.function || reference.tool_id || (node.mode==='ai'?'AI 실행':'작업 실행'),result=attempt.result ?? {},status=attempt.status==='succeeded'?'실행 완료':attempt.status==='failed'?'실행 실패':workUI.statuses[attempt.status] || attempt.status,criterion=snapshot.job?.completion?.rule || snapshot.job?.instructions || '',skills=Array.isArray(snapshot.skills)?snapshot.skills:[],argumentsUsed=workFlowRecordedArguments(attempt,run);
  const details=`<div class="ew-vd-tool-detail" id="stage-tool-${esc(id)}"><section><h4>입력 <span>Input</span></h4>${workStageValuesHTML(argumentsUsed)}</section><section><h4>출력 <span>Output</span></h4>${workStageValuesHTML(result)}</section>${criterion?`<section><h4>실행 당시 작업 기준</h4><p>${esc(criterion)}</p></section>`:''}${skills.length?`<section><h4>실행 당시 연결 지침</h4>${skills.map(skill=>`<p>${esc(skill.name || skill.title || skill.id || '지침')}</p>${skill.body || skill.content || skill.instructions?`<p>${esc(skill.body || skill.content || skill.instructions)}</p>`:''}`).join('')}</section>`:''}<section class="ew-vd-tool-result"><h4>실행 결과 · <span>${esc(status)}</span></h4>${typeof result.summary==='string'?`<p>${esc(result.summary)}</p>`:''}</section></div>`;
  return `<div class="ew-vd-evidence ew-vd-service-evidence" id="stage-evidence-${esc(id)}">${pending}${selector}<p class="ew-attempt-caption" data-attempt-number="${esc(attempt.number)}"><b>${old?'이전 실행 결과':'현재 실행 결과'} · ${esc(attempt.number)}차</b><span>${esc(time(attempt.finished_at || attempt.created_at))}</span></p>${workFlowCompare(run,attempt)}<div class="ew-vd-evidence-caption"><b>${node.mode==='tool'&&['succeeded','failed','partial'].includes(attempt.status)?'실행 도구 1개':'실행 기록'}</b></div><section class="ew-vd-tool"><button type="button" class="ew-vd-tool-toggle" data-action="stage_tool" data-job-id="${esc(id)}" data-tool-key="${esc(toolKey)}" aria-expanded="${opened}"${opened?' aria-controls="stage-tool-'+esc(id)+'"':''}><span class="ew-vd-tool-heading"><span><b>${esc(toolName)}</b></span><small>${esc(status)} · ${esc(time(attempt.finished_at || attempt.created_at))}</small></span>${icon('f17e6')}</button>${opened?details:''}</section>${attemptDecision?`<p class="ew-vd-task-result"><b>${old?'당시 작업 판정':'작업 판정'} · ${esc(attemptDecision.label)}</b>${attemptDecision.note?`<span>${esc(attemptDecision.note)}</span>`:''}</p>`:''}</div>`;
}
// options, from the editor's try only (2026-11-20, design mock 21 revision 2): try (no way to the work job screen;
// a running job keeps its control focusable), changed ('바뀜'), fix (markup at the end of the row's
// controls) and problem (markup said first under the row). The work screen passes none and draws as before.
function workStageRowHTML(row,data,selection,number,options={}){
  if(workAuthoredStageTool(row,data))return workAuthoredStageRowHTML(row,data,selection,number);
  const {esc,icon}=workUI,{node,saved,automatic,group,label,tone,canDecide,canExecute}=row,id=node.id,opened=selection.stage_evidence===id;
  const hasExecution=['tool','ai'].includes(node.mode)&&node.result_block!=='change_request',runLabel=row.state==='running'?'실행 중':row.attempts.length?'다시 실행':'실행',held=options.try&&row.state==='running';
  const execution=hasExecution&&!workSingleRunActive(data,selection)?`<button type="button" class="ew-vd-run" data-action="${data.run?'stage_execute':'stage_start'}" data-job-id="${esc(id)}" aria-label="${esc(node.name+' '+runLabel)}"${data.run&&!held?' data-mutation':''}${row.toolMissing?' disabled data-own-disabled="true" data-run-blocked title="도구가 연결되지 않아 실행할 수 없습니다"':(!data.run&&!row.awaits)||canExecute?'':held?' aria-disabled="true"':` disabled data-own-disabled="true"${row.state==='running'?'':' data-run-blocked'}`}>${row.attempts.length?workStageActionIcons.retry:workStageActionIcons.play}<span>${runLabel}</span></button>`:'';
  const dot=group==='result'?`<i class="ew-vd-dot" data-verdict="${tone}"></i>`:'',primary=workStagePrimaryJudgment(row,data),others=primary?workStageJudgments(node,workOperationDefinition(data)).filter(word=>word.id!==primary.id):[];
  const state=`<span class="${group==='result'?'ew-vd-final':'ew-vd-state'}" data-decision-status>${dot}<span>${esc(label)}</span></span>`;
  const choice=primary?`<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_decide" data-job-id="${esc(id)}"${primary.legacy?'':` data-judgment-id="${esc(primary.id)}"`} data-verdict="${esc(primary.status)}" data-mutation aria-label="${esc(node.name+' '+primary.label)}">${esc(primary.label)}</button>${others.length?`<button type="button" class="ew-vd-confirm-more" data-action="stage_verdict" data-job-id="${esc(id)}" aria-haspopup="menu" aria-expanded="${selection.stage_verdict_job===id}" aria-controls="ees-stage-verdict-menu" aria-label="${esc(node.name)} 다른 판정">${icon('f17e6')}</button>`:''}</span>`
    :data.run&&workStageCanConfirmList(node,saved,data.run)?`<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_confirm_list" data-job-id="${esc(id)}" data-mutation aria-label="${esc(node.name)} 목록 확정">목록 확정</button></span>`
    :canDecide?`<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="${esc(id)}"${group==='result'?` data-verdict="${tone}"`:''} aria-haspopup="menu" aria-expanded="${selection.stage_verdict_job===id}" aria-controls="ees-stage-verdict-menu" aria-label="${esc(node.name+' '+label)}">${dot}<span>${esc(label)}</span>${icon('f17e6')}</button>`:state;
  // A job with values opens under its row by its name: what it asks for and what came back. The record the product
  // keeps there (판정 근거 · 판정 기록) is added by its own control, as before. A job without values is as it was:
  // its name goes to the job screen and its record opens by that control.
  const hasValues=workStageHasValues(row,data,options),record=opened&&(!hasValues||selection.stage_record===id);
  const hasEvidence=!workHumanCheckItems(node).length&&((!node.mode||node.mode==='human')||row.attempts.length),evidenceLabel=(!node.mode||node.mode==='human')?'판정 기록':'판정 근거',evidence=hasEvidence?`<button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="${esc(id)}" aria-expanded="${record}"${record?` aria-controls="stage-evidence-${esc(id)}"`:''} aria-label="${esc(node.name+' '+evidenceLabel+' '+(record?'접기':'펼치기'))}">${evidenceLabel}${icon('f17e6')}</button>`:'';
  const values=opened&&hasValues?workStageJobValuesHTML(row,data,selection,options):'';
  const description=node.description || node.instructions || '',actor=automatic?'자동 판정':'직접 판정';
  // A person's check list is ticked on the row. A tick is a record, so a ticked item is no longer a control.
  const checks=workHumanCheckItems(node),ticks=workCheckDecisions(saved),recheck=workCheckStale(saved),checked=checks.filter(item=>ticks[item.id]),canCheck=Boolean(data.run)&&workStageCanCheck(node,saved,data.run || {});
  const person=decision=>{const found=(data.people || []).find(item=>item.id===decision.actor_id||item.value?.id===decision.actor_id);return found?.name || found?.label || decision.actor_id;};
  const checkList=checks.length?`<ol class="ew-vd-checks" aria-label="${esc(node.name)} 확인 항목">${checks.map(item=>{const decision=ticks[item.id];return `<li data-done="${Boolean(decision)}">${decision?`<span class="ew-vd-check-done" role="img" aria-label="확인함">${icon('9d8d5')}</span><span>${esc(item.name)}</span><small>${esc(workUI.time(decision.created_at))} · ${esc(person(decision))}</small>`:`<label><input type="checkbox" data-stage-check data-job-id="${esc(id)}" data-item-id="${esc(item.id)}"${canCheck?' data-mutation':' disabled data-own-disabled="true"'}><span>${esc(item.name)}</span></label>`}</li>`;}).join('')}</ol>`:'';
  const progress=checks.length&&group!=='result'?`${recheck?`<span class="ew-vd-state" data-recheck>${esc(label)}</span>`:''}<span class="ew-vd-count" data-decision-status>${checked.length} / ${checks.length}</span>`:'';
  const changed=options.changed?'<span class="ew-try-changed">바뀜</span>':'';
  const name=hasValues?`<button type="button" class="ew-vd-name" data-action="stage_values" data-job-id="${esc(id)}" aria-expanded="${opened}"${opened?` aria-controls="stage-under-${esc(id)}"`:''}>${esc(node.name)}${changed}</button>`:options.try?`<button type="button" class="ew-vd-name">${esc(node.name)}${changed}</button>`:`<button type="button" class="ew-vd-name" data-action="job" data-job-id="${esc(id)}">${esc(node.name)}</button>`;
  const more=options.try?'':`<p class="ew-vd-more"><button type="button" class="ew-text" data-action="job" data-job-id="${esc(id)}" aria-label="${esc(node.name)} 자세히">자세히</button></p>`;
  return `<section class="ew-vd-entry ew-center-task-row" data-key="stage-job-${esc(id)}" data-stage-job="${esc(id)}" data-vd-item="${esc(id)}" data-handler="${automatic?'service':'human'}" data-expanded="${opened}"><div class="ew-vd-item"><span class="ew-center-task-number" aria-hidden="true">${number}</span><div class="ew-vd-item-top">${name}<small class="ew-center-task-description"><b data-decision-actor>${actor}</b>${description?' · '+esc(description):''}</small></div><div class="ew-vd-item-meta">${execution}<div class="ew-vd-decision">${progress || choice}${evidence}</div>${options.fix || ''}</div></div>${checkList}${!opened?'':hasValues?`<div class="ew-vd-under" id="stage-under-${esc(id)}">${values}${record&&hasEvidence?workStageEvidenceHTML(row,data,selection):''}${more}</div>`:workStageEvidenceHTML(row,data,selection)}</section>`;
}
// The verdict menu opens under its control, inside the frame that positions it (work screen and editor's try).
// end: its right edge is at the control's right edge. On the procedure screen every control that opens it (the arrow
// of the usual answer, 판정 선택, 판정 바꾸기) ends at the right edge of the person place, so the menu is in one place.
function workPlaceStageMenu(frame,menu,trigger,{end=false}={}){
  const bounds=frame.getBoundingClientRect(),anchor=trigger.getBoundingClientRect(),rect=menu.getBoundingClientRect();
  const top=anchor.bottom+6+rect.height<=bounds.bottom-8?anchor.bottom+6:anchor.top-6-rect.height;
  menu.style.left=Math.max(8,Math.min((end?anchor.right-rect.width:anchor.left)-bounds.left,bounds.width-rect.width-8))+'px';
  menu.style.top=Math.max(8,top-bounds.top)+'px';
}
function workStageMenuHTML(data,selection,rows){
  const row=rows.find(item=>item.node.id===selection.stage_verdict_job);if(!row?.canDecide)return '';
  if(workAuthoredStageTool(row,data)&&(row.attempt?.evidence_access||selection.stage_attempts?.[row.node.id]&&selection.stage_attempts[row.node.id]!==row.attempt?.id))return '';
  const {esc,icon}=workUI;
  return `<div id="ees-stage-verdict-menu" class="ew-vd-menu" role="menu" data-job-id="${esc(row.node.id)}" aria-label="${esc(row.node.name)} 판정 고르기">${workStageJudgments(row.node,workOperationDefinition(data)).filter(word=>word.id!==workStagePrimaryJudgment(row,data)?.id).map(word=>`<button type="button" role="menuitemradio" class="ew-vd-option" data-action="stage_decide" data-job-id="${esc(row.node.id)}"${word.legacy?'':` data-judgment-id="${esc(word.id)}"`} data-verdict="${esc(word.status)}" aria-checked="${row.decision?.judgment_id===word.id}" tabindex="-1" data-mutation><i class="ew-vd-dot" data-verdict="${workStageTone(word.status,word.label)}"></i><span><b>${esc(word.label)}</b></span>${row.decision?.judgment_id===word.id?icon('9d8d5'):''}</button>`).join('')}</div>`;
}

function workStageLogHTML(rows,data){
  const {esc,time}=workUI,events=[];
  for(const row of rows){
    const {node,saved,attempts}=row;
    for(const attempt of attempts){
      const status=attempt.status==='succeeded'?'실행 완료':workUI.statuses[attempt.status] || attempt.status;
      const at=attempt.finished_at||attempt.created_at;
      // Use only this attempt's own projection. Never substitute the current
      // job result or expose the transport request/response in the timeline.
      const result=node.api_binding&&!saved.evidence_access&&!attempt.evidence_access&&attempt.result;
      const items=result&&Array.isArray(result.items)&&['waiting_confirmation','succeeded','partial'].includes(attempt.status)?result.items:null;
      const summary=items?items.length?` · ${items.length}건`:' · 조회 결과 없음':'';
      events.push({at,row,text:`${attempt.number}차 · ${status}${summary}`,attempt:attempt.id});
    }
    const checks=new Map(workHumanCheckItems(node).map(item=>[item.id,item.name]));
    for(const decision of saved.decision_history || Object.values(saved.decisions || {})){
      const attempt=attempts.find(item=>item.id===decision.attempt_id);
      const actor=(data.people||[]).find(p=>p.id===decision.actor_id||p.value?.id===decision.actor_id);
      const label=decision.item_id==='job'?workStageDecision(node,{decisions:{job:decision}},data.run.definition,attempt).label
        :checks.has(decision.item_id)?checks.get(decision.item_id)+' 확인':'';
      if(label)events.push({at:decision.created_at,row,text:[label,actor?.name||actor?.label||decision.actor_id].filter(Boolean).join(' · ')});
    }
  }
  events.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));
  const fmt=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
  return `<ol class="ew-vd-log">${events.map(({at,row,text,attempt})=>{
    const date=new Date(at),{node}=row;
    const open=attempt?`<button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="${esc(node.id)}" data-attempt-id="${esc(attempt)}">실행 내역 보기</button>`:'';
    return `<li><time datetime="${esc(at||'')}" title="${esc(time(at))}" aria-label="${esc(time(at))}">${esc(Number.isNaN(date.valueOf())?time(at):fmt.format(date))}</time><strong>${row.number?row.number+' ':''}${esc(node.name)}</strong><span>${esc(text)}${open}</span></li>`;
  }).join('')||'<li><span>아직 기록이 없습니다.</span></li>'}</ol>`;
}


// The counts above a stage's rows: how many are done, and one count per state word (work screen and editor's try).
function workStageTally(rows){
  const {esc}=workUI,completed=rows.filter(row=>row.state==='completed').length,counts=new Map();
  for(const row of rows){const key=row.tone+'|'+row.label;if(!counts.has(key))counts.set(key,{label:row.label,tone:row.tone,n:0});counts.get(key).n++;}
  return {completed,legend:[...counts.values()].map(({label,tone,n})=>`<span><i class="ew-vd-dot" data-verdict="${esc(tone)}"></i>${esc(label)} ${n}</span>`).join('')};
}
// Published procedure (40). The editor's try retains its separate controls.

// Derive numbering and direct prerequisites from this publication, including
// dependencies inherited from parent stages. Never infer them from list order.
function workJobPrerequisites(node,nodes){
  const ids=new Set(),seen=new Set(),pending=[];
  for(let n=node;n&&!seen.has(n.id);n=nodes[n.parent_id||n.parent]){
    seen.add(n.id);pending.push(...(n.deps||[]));
  }
  const visited=new Set();
  while(pending.length){
    const id=pending.pop(),n=nodes[id];
    if(!n||visited.has(id))continue;
    visited.add(id);
    if(n.type==='j')ids.add(id);else pending.push(...(n.children||[]));
  }
  return ids;
}
function workRunOrder(groups,definition){
  const nodes=definition.nodes || {},numbers=new Map();
  groups.forEach(({rows},s)=>rows.forEach((row,i)=>numbers.set(row.node.id,`${s+1}.${i+1}`)));
  for(const {rows} of groups)for(const row of rows){
    row.number=numbers.get(row.node.id);
    const ids=workJobPrerequisites(row.node,nodes);
    row.prerequisites=ids;
    row.sequence=(row.node.deps||[]).length&&ids.size&&row.node.dependency_policy!=='all_resolved'
      ?JSON.stringify([...ids].sort()):'';
  }
  const all=groups.flatMap(g=>g.rows);
  for(const row of all){
    if(row.node.api_binding&&row.canExecute&&row.attempts.length){
      row.retryImpact=workRunRetryImpact(all,row.node.id);
    }
    if(row.node.dependency_policy==='all_resolved')continue;
    const waiting=all.filter(r=>row.prerequisites.has(r.node.id)&&r.state!=='completed'&&!r.saved.partial_confirmed);
    if(!waiting.length||workRowSettled(row)||row.group!=='waiting')continue;
    const first=waiting[0];
    row.blockedBy=waiting.length===1?`${first.number} ${first.node.name} 후`
      :waiting.length===2?`${waiting.map(r=>r.number).join(', ')} 완료 후`:`선행 작업 ${waiting.length}개 완료 후`;
  }
}
// Mirror inherited stage dependencies for the warning only. The server
// determines which results become stale, using the current revision.
function workRunRetryImpact(rows,id){
  const affected=new Set([id]);
  let previous;
  do{
    previous=affected.size;
    for(const row of rows){
      if([...row.prerequisites].some(key=>affected.has(key)))affected.add(row.node.id);
    }
  }while(previous!==affected.size);
  return rows.filter(r=>r.node.id!==id&&affected.has(r.node.id)&&!r.saved.result_stale&&r.state!=='review_required'
    &&(r.attempts.length||r.saved.attempt_id||r.saved.current_attempt||r.state==='completed'||Object.keys(r.saved.decisions||{}).length));
}
function workRunStageJobs(rows,data,selection){
  let html='';
  for(let i=0;i<rows.length;){
    const row=rows[i],key=row.sequence;
    let j=i+1;
    if(key)while(j<rows.length&&rows[j].sequence===key)j++;
    const jobs=rows.slice(i,j),body=jobs.map(r=>workRunJobHTML(r,data,selection,r.number)).join('');
    html+=jobs.length===1?body:`<div class="ew-run-parallel" role="presentation"><div class="ew-run-parallel-hint"><b>${row.number}~${jobs.at(-1).number}</b>순서에 관계없이 진행할 수 있습니다</div>${body}</div>`;
    i=j;
  }
  return html;
}
function workRunGuidance(node,definition,hasFlow=false){
  const {esc}=workUI;
  const inline=hasFlow?node.instructions||node.description:null;
  const details=[...new Set([node.description,node.instructions,node.completion?.rule].filter(t=>t!==inline).filter(t=>typeof t==='string'&&t.trim()))];
  const words=workStageJudgments(node,definition).filter(w=>w.consequence);
  const guide=details.map(t=>`<p>${esc(t)}</p>`).join('');
  const meanings=words.length?`<details><summary>판정별 처리 방법</summary>${words.map(w=>`<p><b>${esc(w.label)}</b>　${esc(w.consequence)}</p>`).join('')}</details>`:'';
  return guide||meanings?`<div class="ew-run-guide">${guide}${meanings}</div>`:'';
}


const workHas=(value,id)=>Array.isArray(value)?value.includes(id):Boolean(id)&&value===id;
const workRowSettled=row=>['completed','excluded'].includes(row.state)||row.saved.partial_confirmed===true;
const workRowRuns=row=>['tool','ai'].includes(row.node.mode)&&row.node.result_block!=='change_request';
// A job whose work is done on its own screen: items to judge, a list a person makes, a check list without items on the
// row, a draft to review, a request to EES. A list a tool brings back is confirmed from its row.
const workRowOwnScreen=row=>!workHumanCheckItems(row.node).length&&(['item_verdict','checklist','ai_review','change_request'].includes(row.node.result_block)||row.node.result_block==='list_confirm'&&!workRowRuns(row));
// The rows have buttons only in a round that is open and that this account may write: before a round they are read
// only (시작 starts it), and so are a closed round and a round the account may only read.
const workRunWritable=data=>Boolean(data.run)&&!workUI.finished(data.run)&&data.run.can_write!==false;
function workRunGroups(data,options={}){
  const index=workStageIndex(data);
  return index.stages.map(stage=>({stage,rows:workStageRows(data,stage,options,index)}));
}
// The stage to go on with: the first one in order that still has something to do.
function workRunStageToGo(data,groups=workRunGroups(data)){return data.run&&!workUI.finished(data.run)?groups.find(group=>group.rows.length&&!group.rows.every(workRowSettled))?.stage || null:null;}
// The stages that show their jobs. Each fold is its own. Until the list is kept (stage_open is not a list yet) the
// stage to go on with is the open one. stage_id is a stage another screen sent the person to.
function workRunOpenStages(data,selection={},groups=workRunGroups(data)){
  // Only choose an initial preview. Never move a person away from their open stages or active round.
  if(!data.run&&!selection.stage_id&&!Array.isArray(selection.stage_open)){
    const jobs=groups.flatMap(g=>g.rows);
    const inputs=r=>Object.values(r.node.api_binding?.inputs||{}).filter(s=>s.result).length;
    const connected=jobs.filter(inputs);
    if(connected.length&&groups.length===2&&jobs.length===2)return groups.map(g=>g.stage.id);
    const candidates=connected.length?connected:jobs.filter(r=>workHumanCheckItems(r.node).length);
    if(connected.length||!jobs.some(r=>r.node.api_binding)){
      const score=r=>connected.length?inputs(r):workHumanCheckItems(r.node).length;
      const focus=candidates.reduce((best,r)=>!best||score(r)>score(best)?r:best,null);
      if(focus)return [groups.find(g=>g.rows.includes(focus)).stage.id];
    }
  }
  const initial=data.run?workRunStageToGo(data,groups):groups.find(g=>g.rows.length)?.stage;
  const open=Array.isArray(selection.stage_open)?selection.stage_open:[selection.stage_id||initial?.id].filter(Boolean);
  return selection.stage_id&&!open.includes(selection.stage_id)?[...open,selection.stage_id]:open;
}
function workRunStageScopes(data,stage,rows){
  const run=data.run || {};
  return (data.operations?.scope_runs || []).filter(scope=>scope.run_id===run.id&&(scope.node_id===stage.id||(scope.job_ids || []).some(id=>rows.some(row=>row.node.id===id)))&&['queued','running','waiting'].includes(scope.status));
}
// Count the jobs shown on the work side with the same rule that allows going on to the next stage.
// A confirmed partial result or an excluded job can advance the round without being a full completion.
function workRunProgress(rows){
  const settled=rows.filter(workRowSettled),excluded=settled.filter(row=>row.state==='excluded').length;
  const partial=settled.filter(row=>row.state!=='excluded'&&row.saved.partial_confirmed===true).length;
  const total=rows.length,done=settled.length;
  const special=excluded||partial;
  const detail=special?[`완료 ${done-excluded-partial}개`,excluded&&`적용 제외 ${excluded}개`,partial&&`부분 확인 ${partial}개`].filter(Boolean).join(' · '):'';
  return {done,detail,label:`${done} / ${total} ${special?'처리':'완료'}`};
}
// Where a stage stands, as one thing: what to see to comes first, then running, then done, then how far.
function workRunStageState(data,stage,rows){
  const n=rows.length;
  if(!n)return {key:'empty',label:'작업 없음',tone:'cond'};
  if(!data.run)return {key:'idle',label:`작업 ${n}개`,quiet:true};
  const failed=rows.filter(row=>!row.decision&&row.state==='failed').length,poor=rows.filter(row=>row.decision&&row.tone==='bad'&&!workRowSettled(row)),words=new Set(poor.map(row=>row.label));
  if(failed&&poor.length||words.size>1)return {key:'attention',label:`손볼 작업 ${failed+poor.length}개`,tone:'bad'};
  if(failed)return {key:'attention',label:`실행 실패 ${failed}`,tone:'bad'};
  if(poor.length)return {key:'attention',label:`${poor[0].label} ${poor.length}`,tone:'bad'};
  const scopes=workRunStageScopes(data,stage,rows),running=rows.some(row=>row.state==='running')||scopes.some(scope=>scope.status==='running');
  if(running||scopes.length)return {key:'doing',label:running?'실행 중':'실행 대기'};
  const {done,label,detail}=workRunProgress(rows);
  if(done===n)return detail?{key:'done',label:'처리됨',tone:'cond'}:{key:'done',label:'완료',tone:'ok'};
  const touched=done>0||rows.some(row=>row.group!=='waiting'||row.attempts.length||Object.keys(workCheckDecisions(row.saved)).length);
  return {key:touched?'doing':'todo',label,quiet:!touched};
}
// The dot's place is kept also when there is no dot: the words of every row start on one line.
function workRunStateHTML(view,mark){
  const {esc}=workUI;
  return `<span class="ew-run-state" ${mark}${view.quiet?' data-quiet':''}>${view.tone?`<i class="ew-vd-dot" data-verdict="${esc(view.tone)}"></i>`:'<i class="ew-run-nodot" aria-hidden="true"></i>'}<span>${esc(view.label)}</span></span>`;
}
// Where a job stands. A failed run is said in the colour of what needs seeing to; what waits to be done is quiet.
function workRunJobState(row,preview){
  if(!preview&&row.blockedBy&&!row.toolMissing)return {label:row.blockedBy,quiet:true};
  if(row.state!=='excluded'&&row.saved.partial_confirmed===true)return {label:'부분 확인',tone:'cond'};
  if(row.group==='running')return {label:'실행 중'};
  if(row.group==='result')return {label:row.label,tone:!row.decision&&row.state==='failed'?'bad':row.tone};
  const checks=workHumanCheckItems(row.node);
  if(checks.length&&!workCheckStale(row.saved)){const ticks=workCheckDecisions(row.saved),ticked=checks.filter(item=>ticks[item.id]).length;return {label:`${ticked} / ${checks.length}`,quiet:!ticked};}
  // Looking through a publication never asks someone to act. A missing tool still needs attention.
  if(preview&&['실행 필요','확인 필요'].includes(row.label))return {label:workRowRuns(row)?(row.node.mode==='ai'?'AI 실행':'도구 실행'):'직접 확인',quiet:true};
  return {label:row.label,quiet:['확인 필요','실행 필요','판정 필요','대기'].includes(row.label)};
}
// The two places of a job's row.
// run: what the tool or AI does. Its button stays in this place through every state of the job: 실행 before it has run,
// 실행 중 while it runs, 다시 실행 after it.
// person: what the person does: the usual answer with the other answers behind its arrow, the verdict to choose on a
// tool's result, the answer to change, the list to confirm, or the job's own screen for what is done there.
// A button that is the thing to do now stands out; one for what is done and can be done again is quiet (data-quiet).
// The run is the thing to do when the job is not settled and nothing waits for the person.
// screen: the way to the job's own screen is in the person place (then it is not repeated under the row).
function workRunJobPlaces(row,data,selection){
  const {esc,icon}=workUI,{node,saved,canDecide,canExecute}=row,run=data.run,id=esc(node.id),name=esc(node.name);
  if(!workRunWritable(data))return {run:'',person:'',screen:false,live:false};
  const settled=workRowSettled(row),runs=workRowRuns(row),ran=row.attempts.length>0,running=row.state==='running';
  const menu=`aria-haspopup="menu" aria-expanded="${selection.stage_verdict_job===node.id}" aria-controls="ees-stage-verdict-menu"`;
  const pick=(label,quiet)=>`<button type="button" class="ew-vd-pick" data-action="stage_verdict" data-job-id="${id}" ${menu} aria-label="${name} ${label}"${quiet?' data-quiet':''}><span>${label}</span>${icon('f17e6')}</button>`;
  const waits=['waiting_confirmation','awaiting_confirmation'].includes(row.state)&&!saved.result_stale;
  let person='',todo=false,screen=false;
  const primary=running?null:workStagePrimaryJudgment(row,data);
  if(primary){
    const others=workStageJudgments(node,workOperationDefinition(data)).filter(word=>word.id!==primary.id);
    todo=true;person=`<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_decide" data-job-id="${id}"${primary.legacy?'':` data-judgment-id="${esc(primary.id)}"`} data-verdict="${esc(primary.status)}" data-mutation aria-label="${esc(node.name+' '+primary.label)}">${esc(primary.label)}</button>${others.length?`<button type="button" class="ew-vd-confirm-more" data-action="stage_verdict" data-job-id="${id}" ${menu} aria-label="${name} 다른 판정">${icon('f17e6')}</button>`:''}</span>`;
  }else if(!running&&workStageCanConfirmList(node,saved,run)){
    todo=true;person=`<span class="ew-vd-confirm"><button type="button" class="ew-vd-confirm-main" data-action="stage_confirm_list" data-job-id="${id}" data-mutation aria-label="${name} 목록 확정">목록 확정</button></span>`;
  }else if(!running&&canDecide){
    // A person's answer can be changed (a tool's result cannot, without another run): to do while the answer leaves
    // the job to see to, quiet once the job is settled.
    todo=!row.decision||!settled;person=row.decision?pick('판정 바꾸기',settled):pick('판정 선택',false);
  }else if(workRowOwnScreen(row)&&saved.can_execute!==false){
    // What is done on the job's own screen is opened from here whenever there is something on that screen: at once for
    // a person's job, after its run for a tool's or AI's. To do while the work is to do, quiet once it is done.
    // A job that never runs on its row (a request to EES) has no 실행 중 in the other place, so the way to its screen
    // stays also while the request is on its way, as the product had it (found in review, 2026-12-07).
    if(!runs||!running&&ran&&(settled||waits)){screen=true;todo=!settled;person=`<button type="button" class="ew-vd-run" data-action="job" data-job-id="${id}" aria-label="${name} 작업 화면 열기"${settled?' data-quiet':''}><span>작업 화면 열기</span></button>`;}
  }
  let tool='';
  if(runs){
    const button=(label,svg,more)=>`<button type="button" class="ew-vd-run" data-action="stage_execute" data-job-id="${id}" aria-label="${name} ${label}"${more}>${svg}<span>${label}</span></button>`;
    const off=' disabled data-own-disabled="true" data-run-blocked'+(row.toolMissing?' title="도구가 연결되지 않아 실행할 수 없습니다"':'');
    if(running)tool=button('실행 중',workStageActionIcons.play,' disabled data-own-disabled="true"');
    // A run that cannot be made yet (the tool is not connected, a value of an earlier job is awaited) is off in its
    // place, as the product had it: the first run, and a run to make again while the job is still to see to (found
    // in review, 2026-12-07: after a failed run with the tool gone the row had nothing in the place). A job settled
    // without a run has nothing to run; one that waits for a person or is settled has no run that is off.
    else if(!ran)tool=settled?'':button('실행',workStageActionIcons.play,' data-mutation'+(row.toolMissing||!canExecute?off:''));
    else if(canExecute){
      const preview=row.retryImpact?.length&&!workHas(selection.stage_evidence,node.id);
      tool=button(preview?'영향 확인':'다시 실행',workStageActionIcons.retry,' data-mutation'+(preview?' data-retry-preview':'')+(settled||todo?' data-quiet':''));
    }
    else if(!settled&&!waits)tool=button('다시 실행',workStageActionIcons.retry,' data-mutation'+off);
  }
  return {run:tool,person,screen,live:true};
}
// One line of what the job has on record: the answer and who gave it, or the last run and how it ended.
function workRunJobRecord(row,data){
  const {time}=workUI,{saved,decision,attempts}=row,who=id=>{const person=(data.people || []).find(item=>item.id===id||item.value?.id===id);return person?.name || person?.label || id;};
  if(row.state==='running')return '실행 중';
  if(decision)return [decision.label,who(decision.actor_id),time(decision.created_at)].filter(Boolean).join(' · ');
  const attempt=row.attempt || attempts.at(-1);
  if(attempt){
    const failed=attempt.status==='failed',status=attempt.status==='succeeded'?'실행 완료':failed?'실행 실패':workUI.statuses[attempt.status] || attempt.status;
    const why=failed?(typeof attempt.result?.summary==='string'&&attempt.result.summary) || workReasonText(saved.block_reason || saved.reason || '',data.operations?.shared_tool_messages):'';
    return [attempt.number+'차 실행',time(attempt.finished_at || attempt.created_at),status,why].filter(Boolean).join(' · ');
  }
  const checks=workHumanCheckItems(row.node);
  if(checks.length){const ticks=workCheckDecisions(saved),ticked=checks.filter(item=>ticks[item.id]).length;if(ticked)return `확인 ${ticked} / ${checks.length}`;}
  // What was done on the job's own screen: who did the last of it and when, as far as the round keeps it.
  if(workRowOwnScreen(row)&&row.state==='completed'){
    const last=Object.values(saved.decisions || {}).filter(item=>item&&item.created_at).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
    return ['작업 화면에서 처리',last&&who(last.actor_id),last&&time(last.created_at)].filter(Boolean).join(' · ');
  }
  return '아직 기록이 없습니다.';
}
function workRunJobHTML(row,data,selection,number){
  const {esc,icon,time}=workUI,{node,saved,automatic}=row,id=node.id;
  // A job run by a tool written here keeps its own card (its input, its result and the person's answer in one place).
  const current=selection.focusedRow50===row?' data-focus-job50':'';
  if(workAuthoredStageTool(row,data))return `<div class="ew-run-job ew-run-job-authored" role="listitem"${current}>${workAuthoredStageRowHTML(row,data,selection,number)}</div>`;
  const opened=workHas(selection.stage_evidence,id),places=workRunJobPlaces(row,data,selection);
  // A person's check list is ticked under the row. A tick is a record, so a ticked item is no longer a control.
  const checks=workHumanCheckItems(node),ticks=workCheckDecisions(saved),canCheck=Boolean(data.run)&&workStageCanCheck(node,saved,data.run || {});
  const person=decision=>{const found=(data.people || []).find(item=>item.id===decision.actor_id||item.value?.id===decision.actor_id);return found?.name || found?.label || decision.actor_id;};
  const checkList=checks.length?`<ol class="ew-vd-checks" aria-label="${esc(node.name)} 확인 항목">${checks.map(item=>{const decision=ticks[item.id];return `<li data-done="${Boolean(decision)}">${decision?`<span class="ew-vd-check-done" role="img" aria-label="확인함">${icon('9d8d5')}</span><span>${esc(item.name)}</span><small>${esc(time(decision.created_at))} · ${esc(person(decision))}</small>`:`<label><input type="checkbox" data-stage-check data-job-id="${esc(id)}" data-item-id="${esc(item.id)}"${canCheck?' data-mutation':' disabled data-own-disabled="true"'}><span>${esc(item.name)}</span></label>`}</li>`;}).join('')}</ol>`:'';
  // Opening a stage exposes its flow. Opening the job still owns the live fields and records.
  const flow=workRunFlowHTML(row,data,checkList,selection);
  // Under an open row there is only what the job holds: the values it asks for and what came back, one line of its
  // record, and at the end of that line the ways on (its record, and its own screen unless that is in the person place
  // of the row). Nothing here runs or decides.
  let under='';
  if(opened){
    // Before a round the rows are read only: a value is typed once 시작 has opened the job that asks for it.
    const values=workStageJobValuesHTML(row,data,selection,{readOnly:!data.run,flow:Boolean(flow)});
    const record=!checks.length&&workHas(selection.stage_record,id);
    const toggle=checks.length?'':`<button type="button" class="ew-vd-evidence-toggle" data-action="stage_evidence" data-job-id="${esc(id)}" aria-expanded="${record}"${record?` aria-controls="stage-evidence-${esc(id)}"`:''} aria-label="${esc(node.name)} 기록 ${record?'접기':'펼치기'}">기록${icon('f17e6')}</button>`;
    const screen=places.screen?'':`<button type="button" class="ew-text" data-action="job" data-job-id="${esc(id)}" aria-label="${esc(node.name)} 작업 화면 열기">작업 화면 열기</button>`;
    const affected=row.retryImpact||[];
    const warning=affected.length?`<p class="ew-run-retry" role="status">다시 실행하면 후속 작업 ${affected.length}개를 다시 검토해야 합니다. ${affected.slice(0,3).map(r=>r.number+' '+esc(r.node.name)).join(', ')}${affected.length>3?' 외 '+(affected.length-3)+'개':''}</p>`:'';
    under=`<div class="ew-run-job-under" id="stage-under-${esc(id)}">${warning}${workRunGuidance(node,workOperationDefinition(data),Boolean(flow))}${values}<p data-job-record>${esc(workRunJobRecord(row,data))}</p>${toggle}${screen}${record?workStageEvidenceHTML(row,data,selection):''}${flow}</div>`;
  }
  // A row that may have a button in this round keeps the height of one also while its places are empty (data-places).
  return `<div class="ew-run-job" role="listitem" data-key="stage-job-${esc(id)}" data-stage-job="${esc(id)}" data-vd-item="${esc(id)}" data-handler="${automatic?'service':'human'}" data-expanded="${opened}"${current}><div class="ew-run-job-row" data-row="job" data-job-id="${esc(id)}" data-places="${places.live&&!checks.length?'keep':'none'}"><button type="button" class="ew-run-job-toggle" data-action="stage_job" data-job-id="${esc(id)}" aria-expanded="${opened}"${opened?` aria-controls="stage-under-${esc(id)}"`:''}><span class="ew-center-task-number" aria-hidden="true">${number}</span><span class="ew-run-job-text"><strong>${esc(node.name)}</strong>${node.api_binding?'<span class="ew-run-api-tag">API</span>':''}<small><b data-decision-actor>${automatic?'자동 판정':'직접 판정'}</b></small></span></button>${workRunStateHTML(workRunJobState(row,!data.run),'data-decision-status'+(workCheckStale(saved)&&checks.length?' data-recheck':''))}<span class="ew-run-act" data-slot="run">${places.run}</span><span class="ew-run-act" data-slot="person">${places.person}</span>${icon('69549').replace('class="ew-icon"','class="ew-icon ew-run-fold"')}</div>${!opened&&flow?'<div class="ew-flow-preview">'+flow+'</div>':''}${under}</div>`;
}
function workRunStageHTML(group,index,data,selection,open){
  const {esc,icon}=workUI,{stage,rows}=group,name=esc(stage.name),fixed=!rows.length,opened=!fixed&&open.includes(stage.id),view=workRunStageState(data,stage,rows);
  // An open stage has, in the place of what the tool does, 모두 실행 when two or more of its tool or AI jobs can be run
  // and have not run yet (one job has its own 실행; a job that has run is run again from its own row: the server's
  // run of a stage leaves it for a person to look at). While the run of the stage goes on the button is off, in its
  // place. The place of what the person does is not used on a stage row: going on with the procedure is the dark
  // button above the list. A stage whose jobs are all cards of a written tool has no run of its own, as before.
  const cards=rows.every(row=>workAuthoredStageTool(row,data)),tools=cards?[]:rows.filter(workRowRuns),live=opened&&workRunWritable(data);
  let tool='';
  if(live){
    const scopes=workRunStageScopes(data,stage,rows),running=rows.some(row=>row.state==='running')||scopes.some(scope=>scope.status==='running');
    const fresh=tools.filter(row=>row.canExecute&&!row.attempts.length).length,blocked=rows.some(row=>row.toolMissing&&!workRowSettled(row));
    tool=scopes.length?`<button type="button" class="ew-vd-run" disabled data-own-disabled="true" aria-label="${name} 단계 ${running?'실행 중':'실행 대기'}">${workStageActionIcons.play}<span>${running?'실행 중':'실행 대기'}</span></button>`
      :fresh>1&&!running?`<button type="button" class="ew-vd-run" data-action="execute_scope" data-node-id="${esc(stage.id)}" data-mutation aria-label="${name} 단계의 도구 작업 모두 실행"${blocked?' disabled data-own-disabled="true" title="도구가 연결되지 않은 작업이 있어 이 단계를 실행할 수 없습니다"':''}>${workStageActionIcons.play}<span>모두 실행</span></button>`:'';
  }
  const progress=workRunProgress(rows);
  const meter=view.key==='doing'&&rows.length?`<progress class="ew-run-meter" value="${progress.done}" max="${rows.length}" aria-label="${name} 진행률"></progress>`:'';
  const one=rows.length===1?rows[0]:null;
  const result=one&&one.node.api_binding&&workFlowReady(one.saved)?workFlowCompact(workFlowResult(one)):'';
  const hint=result||(!data.run&&one?(one.node.api_binding?'도구 사용':workHumanCheckItems(one.node).length?'직접 확인':''):'');
  const mark=`<span class="ew-center-task-number" aria-hidden="true">${index+1}</span><strong>${name}</strong>${meter}${hint?`<span class="ew-flow-summary">${esc(hint.slice(0,65))}</span>`:""}`;
  const head=fixed?`<span class="ew-run-stage-toggle">${mark}</span>`:`<button type="button" class="ew-run-stage-toggle" data-action="stage_toggle" data-node-id="${esc(stage.id)}" aria-expanded="${opened}"${opened?` aria-controls="stage-jobs-${esc(stage.id)}"`:''}>${mark}</button>`;
  const focused=selection.focusedRow50,selected=focused&&rows.includes(focused);
  const authored=opened&&cards,run=data.run;
  const note=!authored?'':!run?'<aside class="ew-authored-start-note"><strong>먼저 문서를 조회합니다</strong><p>실행 결과를 확인한 뒤 사람이 승인 여부를 기록합니다.</p></aside>':rows.every(row=>row.decision)?'<p class="ew-authored-run-caption">저장됨 · 판정과 실행 근거를 함께 확인할 수 있습니다.</p>':'';
  return `<div class="ew-center-task-row ew-run-stage" role="listitem" data-key="run-stage-${esc(stage.id)}" data-stage="${esc(stage.id)}" data-stage-state="${view.key}" data-open="${opened}"${focused&&!selected?' data-other-stage50':''}${fixed?' data-static="true"':''}><div class="ew-run-stage-row" data-row="stage" data-node-id="${esc(stage.id)}" data-places="${live&&(tools.length>1||tool)?'keep':'none'}">${head}${workRunStateHTML(view,'data-stage-status')}<span class="ew-run-act" data-slot="run">${tool}</span><span class="ew-run-act" data-slot="person"></span>${fixed?'<span></span>':icon('69549').replace('class="ew-icon"','class="ew-icon ew-run-fold"')}</div>${opened?`<div class="ew-run-jobs" id="stage-jobs-${esc(stage.id)}" role="list" aria-label="${name} 작업">${stage.description||stage.instructions?`<p class="ew-run-purpose">${esc(stage.description||stage.instructions)}</p>`:''}${workRunStageJobs(rows,data,selection)}${note}</div>`:''}</div>`;
}
// options.modelControls: the view's own model control (it keeps the choice); without it the plain one is drawn.
// The index is local navigation. It is independent of stage open/closed state
// and never changes run inputs, the task order or completion.
function workFlowIndexHTML(groups,current,live,ui){
  const {esc,icon}=workUI;
  const stages=groups.map(({stage,rows},index)=>{
    const progress=workRunProgress(rows);
    const jobs=rows.map(row=>{
      const {node,saved,api}=row,active=row===current;
      const done=workRowSettled(row),attention=!done&&(row.tone==='bad'||row.label==='확인 필요'||['review_required','failed','unknown','partial','waiting_confirmation','awaiting_confirmation'].includes(row.state)||saved.result_stale);
      const state=!live?'plan':done?'done':attention?'check':row.state==='running'?'running':'pending';
      const search=[index+1,stage.name,row.number,node.name,api?.name,api?.method,workFlowPath(api),...(Array.isArray(node.api_binding?.outputs)?node.api_binding.outputs:[]),...Object.keys(node.api_binding?.inputs||{})].filter(Boolean).join(' ');
      const total=workFlowReady(saved)&&workFlowResult(row)?.items.length;
      const caption=live?(typeof total==='number'&&total>1?total+'건':row.label):(node.api_binding?api?.method||'API':node.mode==='ai'?'AI':node.mode==='tool'?'도구':'직접');
      return `<button type="button" class="index-job50" data-action="stage_navigate" data-job-id="${esc(node.id)}" data-state50="${state}" data-find50="${esc(search)}"${active?' aria-current="step"':''} title="${esc(row.number+' '+node.name)}"><i aria-hidden="true">${done?icon('9d8d5'):''}</i><span>${esc(node.name)}</span><small>${esc(caption)}</small></button>`;
    }).join('');
    return `<section data-group50="${esc(stage.id)}"><button type="button" class="index-stage50" data-action="stage_index_group" aria-expanded="true"${!jobs?' disabled':''}><span>${String(index+1).padStart(2,'0')}</span><b>${esc(stage.name)}</b><small>${live?progress.done+' / ':''}${rows.length}</small>${icon('f17e6')}</button><div>${jobs}</div></section>`;
  }).join('');
  const filters=live?`<select aria-label="작업 상태" data-filter50>${Object.entries({all:'전체',active:'미완료',check:'확인 필요',done:'처리됨'}).map(([key,name])=>`<option value="${key}"${ui.filter===key?' selected':''}>${name}</option>`).join('')}</select>`:'';
  const done=groups.filter(g=>g.rows.length&&g.rows.every(workRowSettled)).length;
  return `<nav class="index50" id="work-index50" aria-label="단계와 작업">
    <header><b>단계 목록</b>${live?`<span>${done} / ${groups.length} 처리</span>`:''}<button type="button" data-action="stage_index" aria-label="단계 목록 닫기">${icon('f17e6')}</button></header>
    ${live?`<progress aria-label="단계 진행률" max="${groups.length}" value="${done}"></progress>`:''}
    <div class="find50"><input type="search" data-search50 placeholder="단계, 작업, API 검색" aria-label="단계, 작업, API 검색" value="${esc(ui.query||'')}">${filters}</div>
    <div class="groups50">${stages}<p role="status" hidden>검색 결과가 없습니다.</p></div>
    <footer><button type="button" data-action="stage_index_locate">선택 위치</button><button type="button" data-action="stage_index_fold">모두 접기</button></footer>
  </nav>`;
}
function workFlowIndexUpdate(nav,ui={},locate=false){
  if(!nav?.querySelectorAll)return;
  const query=(ui.query||'').trim().toLowerCase(),filter=ui.filter||'all';
  const filtering=query||filter!=='all',folded=new Set(ui.folded);
  let matches=0,expanded=0;
  for(const group of nav.querySelectorAll('[data-group50]')){
    let count=0;
    for(const item of group.querySelectorAll('[data-find50]')){
      const {state50,find50}=item.dataset;
      const show=(!query||find50.toLowerCase().includes(query))&&
        (filter==='all'||(filter==='active'?state50!=='done':filter===state50));
      item.hidden=!show;
      if(show)count++;
    }
    group.hidden=!!filtering&&!count;
    const closed=folded.has(group.dataset.group50);
    group.querySelector('button').setAttribute('aria-expanded',String(!closed));
    group.lastElementChild.hidden=closed;
    if(count&&!closed)expanded++;
    matches+=count;
  }
  nav.querySelector('[role=status]').hidden=matches!==0;
  nav.querySelector('[data-action=stage_index_fold]').textContent=expanded?'모두 접기':'모두 펼치기';
  const current=nav.querySelector('[aria-current=step]'),list=nav.querySelector('.groups50');
  if(current&&current.offsetHeight&&(locate||nav.dataset.active50!==current.dataset.jobId)){
    const a=current.getBoundingClientRect(),b=list.getBoundingClientRect();
    if(a.top<b.top||a.bottom>b.bottom||locate)list.scrollTop+=a.top-b.top-(b.height-a.height)/2;
    nav.dataset.active50=current.dataset.jobId;
  }
}
function workFlowDesk(groups,open,selection,live){
  const ui=selection.flow50||{},visible=groups.filter(g=>open.includes(g.stage.id)).flatMap(g=>g.rows);
  const opened=visible.filter(r=>workHas(selection.stage_evidence,r.node.id));
  const focus=visible.find(r=>r.node.id===ui.focus)||opened.at(-1)||
    (live?visible.find(r=>!workRowSettled(r)):visible.find(r=>r.sources.some(s=>s.from)))||visible[0];
  const single=focus&&!ui.overview&&(ui.focus||groups.length>1)&&!groups.some(g=>!g.rows.length);
  const index=workFlowIndexHTML(groups,focus,live,ui);
  const controls=`<button type="button" class="desk-button50" data-action="stage_index" aria-controls="work-index50">단계 목록</button><button type="button" class="desk-view50" data-action="stage_index_view" aria-pressed="${!!single}"${!focus?' disabled':''}>${single?'전체 보기':'작업별 보기'}</button>`;
  return {index,controls,focus:single?focus:null};
}

function workRunTreeHTML(data,selection,options={}){
  const {esc,icon}=workUI,run=data.run || null,definition=workOperationDefinition(data),groups=workRunGroups(data),rows=groups.flatMap(group=>group.rows);
  const name=definition.name || data.workflow?.name || '업무',live=Boolean(run),open=workRunOpenStages(data,selection,groups);
  workRunOrder(groups,definition);
  workRunLinks(rows,data);
  const tab=selection.stage_tab==='log'?'log':'work',tabLabels={work:'업무 내용',log:'실행 기록'};
  const last=!run?workLastFinishedRun(data,selection):null,schedules=(data.operations?.schedules || []).filter(item=>item.workflow_id===data.workflow?.id&&item.enabled);
  const scope=[run&&(run.cycle?.name || run.name),workOperationTarget(data,selection)].filter(Boolean).join(' · ');
  const publication=workPublicationHTML(data);
  const details=live?`<div class="ew-center-heading-actions"><button type="button" class="ew-icon-button" aria-label="더 보기" data-action="stage_details">${icon('a953c')}</button></div>`:'';
  const head=`<header class="ew-vd-head"><div class="ew-stage-heading"><div class="ew-vd-title"><h2>${esc(name)}</h2>${definition.description?`<p class="ew-overview-purpose">${esc(definition.description)}</p>`:''}<p class="ew-center-scope">${[esc(scope),publication].filter(Boolean).join(' · ')}</p>${schedules.length?`<p class="ew-center-scope" data-run-schedules>자동 실행 · 이전에 맡긴 예약 ${schedules.length}개</p>`:''}${last?`<p class="ew-last-run"><i aria-hidden="true"></i>지난 회차 · ${esc(workUI.time(last.closed_at))} ${last.status==='cancelled'?'취소':'끝남'}</p>`:''}</div>${details}</div></header>`;
  if(!groups.length)return {body:head+`<p class="ew-empty">${!run&&!data.workflow?.published_version?'아직 게시되지 않은 업무 절차입니다. 워크스페이스에서 검사하고 게시해 주세요.':'게시된 단계가 없습니다.'}</p>`,menu:''};
  const tabs=`<nav class="ew-tabs ew-center-tabs" aria-label="업무 진행 보기">${Object.entries(tabLabels).map(([key,label])=>`<button type="button" data-action="stage_tab" data-tab="${key}" aria-pressed="${tab===key}">${label}</button>`).join('')}</nav>`;
  if(tab!=='work')return {body:head+tabs+`<div class="ew-center-task-heading"><h3>${tabLabels[tab]}</h3></div>`+workStageLogHTML(rows,data),menu:''};
  // A round cannot start while a stage has no job (the server refuses it): said in the warning line with the way to
  // mend it, and 시작 is off and names the line as its reason.
  const holes=groups.filter(group=>!group.rows.length).length,canMend=workCanWorkspace(data.capabilities)&&data.workflow?.can_manage!==false;
  const empty=holes&&!live?`<p class="ew-warning ew-run-blocked" id="ees-stage-jobs-required" data-stage-jobs-required><span>작업 없는 단계 ${holes}개 · 워크스페이스에서 작업을 추가해 다시 게시해야 시작됩니다</span>${canMend?'<button type="button" class="ew-text" data-action="workspace_open">워크스페이스에서 열기</button>':''}</p>`:'';
  const toolBlocked=rows.filter(row=>row.toolMissing&&!workRowSettled(row)).length;
  const blocked=toolBlocked?`<p class="ew-warning" data-tool-connection-required>도구 연결 필요 ${toolBlocked}개 · 워크스페이스에서 연결해 다시 게시해야 실행됩니다</p>`:'';
  const modelControls=live&&rows.some(row=>row.node.mode==='ai')&&!workUI.finished(run)?(options.modelControls ?? workExecutionModelHTML(data.operations || {},selection.stage_model_id || '')):'';
  const scopeNotice=groups.flatMap(group=>workRunStageScopes(data,group.stage,group.rows)).filter((scope,at,all)=>scope.reason&&all.indexOf(scope)===at).map(scope=>`<p class="ew-muted" role="status">${esc(workReasonText(scope.reason,data.operations?.shared_tool_messages))}</p>`).join('');
  const runtime=modelControls||scopeNotice||blocked?`<div class="ew-stage-runtime">${modelControls}${scopeNotice}${blocked}</div>`:'';
  // The progress controls remain available even when the current stage is open.
  const progress=live?workRunProgress(rows):null;
  const go=workRunWritable(data)?workRunStageToGo(data,groups):null;
  const published=!live&&data.workflow?.published_version;
  const active=published?workUnitActiveRuns(data,selection):[],parallel=published&&workParallelRuns(data.workflow);
  const toggle=active.length?`<button type="button" class="list41" data-action="active_runs" aria-expanded="${Boolean(selection.show_active_runs)}" aria-controls="list41">진행 중 ${active.length}건</button>`:'';
  const records=active.length?`<div id="list41">${selection.show_active_runs?workActiveRunsHTML(active,parallel):''}</div>`:'';
  const action=workRunFinishable(data)?workFinishButtonHTML:published&&(!active.length||parallel)?`<button type="button" class="ew-secondary ew-stage-run-button" data-action="overview_start" aria-label="${esc(name+' 시작')}"${holes?' disabled data-own-disabled="true" title="작업이 없는 단계가 있어 시작할 수 없습니다" aria-describedby="ees-stage-jobs-required"':''}>${workStageActionIcons.play}<span>시작</span></button>`
    :go?`<button type="button" class="ew-secondary ew-stage-run-button${open.includes(go.id)?' ew-go-current':''}" data-action="stage_next" data-node-id="${esc(go.id)}" aria-label="${esc((open.includes(go.id)?'진행 위치로: ':'이어서 하기: ')+go.name+' 단계 열기')}"><span>${open.includes(go.id)?'진행 위치로':'이어서 하기'}</span></button>`:'';
  const all=groups.filter(g=>g.rows.length).every(g=>open.includes(g.stage.id));
  const fold=groups.some(g=>g.rows.length)?`<button type="button" class="ew-text ew-run-fold-all" data-action="stage_fold_all" aria-controls="ees-run-tree">${all?'모두 접기':'모두 펼치기'}</button>`:'';
  const count=live?`<span class="ew-stage-completed">작업 ${progress.label}</span>`:`<span class="ew-run-count">작업 ${rows.length}개</span>`;
  const detail=progress?.detail?`<p class="ew-run-breakdown">${progress.detail}</p>`:'';
  const desk=rows.length>1?workFlowDesk(groups,open,selection,live):null;
  const view=desk?.focus?{...selection,focusedRow50:desk.focus}:selection;
  const summary=`<div class="ew-center-task-heading ew-stage-summary">${desk?.controls||''}<h3>단계 ${groups.length}개</h3>${count}${fold}${toggle}${action}</div>`;
  const list=`<div class="ew-center-task-list ew-run-tree" id="ees-run-tree" role="list" aria-label="업무 단계"${live?'':' data-preview'}>${groups.map((group,index)=>workRunStageHTML(group,index,data,view,open)).join('')}</div>`;
  const body=desk?`<div class="desk50" data-index50="${esc(selection.flow50?.index||'auto')}"${desk.focus?' data-focused50':''}>${desk.index}${list}</div>`:list;
  return {body:head+tabs+runtime+empty+detail+summary+records+body,menu:workStageMenuHTML(data,selection,rows)};
}

// First screen of the work side. An account that may author sees where to make a procedure,
// and procedures that are saved but not published yet, instead of an empty list.
function workPendingWorkflows(data,selection={}){
  if(!workCanCreate(data.capabilities))return [];
  return (data.workflows || []).filter(workflow=>(!selection.system_id||workflow.system_id===selection.system_id)&&workflow.published_version==null&&workflow.can_manage!==false);
}
function workHomeHTML(data,selection){
  const {esc,icon}=workUI,published=(data.workflows || []).some(workflow=>(!selection.system_id||workflow.system_id===selection.system_id)&&workflow.published_version!=null);
  const pending=workPendingWorkflows(data,selection),count=workflow=>{const nodes=Object.values((workflow.draft || workflow.definition || {}).nodes || {});return nodes.length?`<small>단계 ${nodes.filter(node=>node.type==='t').length} · 작업 ${nodes.filter(node=>node.type==='j').length}</small>`:'';};
  const drafts=pending.length?`<div class="ew-home-pending"><h4>게시 전</h4>${pending.map(workflow=>`<button type="button" data-action="pending_open" data-workflow-id="${esc(workflow.id)}"><strong>${esc(workflow.name)}</strong>${count(workflow)}${icon('69549')}</button>`).join('')}</div>`:'';
  if(published)return `<div class="ew-empty ew-work-home"><h3>업무 절차를 선택해 주세요</h3><p>공장·시스템을 선택한 뒤 왼쪽 업무 목록에서 절차를 여세요.</p>${drafts}</div>`;
  return `<div class="ew-empty ew-work-home"><h3>아직 업무가 없습니다</h3>${workCanCreate(data.capabilities)?'<button type="button" class="ew-primary" data-action="procedure_new">새 업무 절차</button>':''}${drafts}</div>`;
}
// Field identity is scoped to the currently rendered procedure. Do not store
// resolved values or the navigation trail in a shared definition or a run.
const workFlowVisits=new WeakMap();
function workFlowVisit(button,root,state){
  const card=button.closest?.('[data-flow-job47]');
  if(!card||!button.dataset.other47)return null;
  const {other47:to,path47:path,input47:input,sourceLabel47:source,targetLabel47:target}=button.dataset;
  const previous=workFlowVisits.get(root.querySelector('[data-back47]'));
  return {from:card.dataset.flowJob47,number:card.dataset.flowNumber47,to,path,input,source,target,
    upstream:button.dataset.from47!==undefined,scroll:root.scrollTop,state,previous};
}
function workFlowCard(root,id){
  return Array.from(root.querySelectorAll('[data-flow-job47]')).find(el=>el.dataset.flowJob47===id);
}
function workFlowMark(root,visit,back=false){
  const {esc}=workUI;
  for(const el of root.querySelectorAll('.refFocus47'))el.classList.remove('refFocus47');
  for(const el of root.querySelectorAll('.trace47:not([hidden])')){el.hidden=true;el.replaceChildren();}
  const shown=back?visit.previous:visit;
  if(shown){
    const {to,path,input,source,target,upstream,number}=shown;
    const card=workFlowCard(root,to),trace=card?.querySelector('.trace47');
    if(trace){
      // A draft can be rewired while following a link. Keep the way back,
      // but only highlight a field that still belongs to this connection.
      const author=card.classList.contains('ew-editor-flow'),other=card.dataset.flowNumber47;
      const connected=!author||Array.from(card.querySelectorAll('[data-other47]')).some(({dataset:d})=>d.other47===shown.from&&d.path47===path&&d.input47===input);
      const field=connected&&Array.from(card.querySelectorAll(upstream?'[data-out47]':'[data-in47]')).find(el=>upstream?el.dataset.out47===path:el.dataset.in47===input);
      if(field){const more=field.closest('details.ew-flow-extra');if(more)more.open=true;field.classList.add('refFocus47');}
      const label=!connected?'작업 간 연결이 변경되었습니다.':field?'<b>'+esc(upstream?other:number)+'</b> '+esc(source)+' → <b>'+esc(upstream?number:other)+'</b> '+esc(target):'연결 항목을 확인해 주세요.';
      trace.innerHTML='<div role="status">'+label+'</div><button type="button" class="btn47 link47" data-back47 '+(author?'data-author-action="flow_back"':'data-action="stage_flow_back"')+'>↩ '+esc(number)+'로 돌아가기</button>';
      trace.hidden=false;
      const control=trace.querySelector('button');workFlowVisits.set(control,shown);
      if(!back){
        const row=card.closest('.ew-run-job,.ew-job-row')||trace;
        const y=row.getBoundingClientRect().top-root.getBoundingClientRect().top;
        root.scrollTop+=y-(root.querySelector('.ew-stage-summary')?.offsetHeight||0)-56;
        control.focus({preventScroll:true});
        if(field&&field.getBoundingClientRect().top>root.getBoundingClientRect().bottom-30)field.scrollIntoView({block:'center'});
      }
    }
  }
  if(back){
    const card=workFlowCard(root,visit.from);
    const button=Array.from(card?.querySelectorAll('[data-other47]')||[]).find(({dataset:d})=>d.other47===visit.to&&d.path47===visit.path&&d.input47===visit.input);
    const details=button?.closest('details.ew-flow-extra');if(details)details.open=true;
    root.scrollTop=visit.scroll;
    // Rewiring can remove the original link. Return focus to its source field.
    const fallback=button||Array.from(card?.querySelectorAll('[data-field47],[data-source47]')||[]).find(({dataset:d})=>visit.upstream?d.source47===visit.input:d.field47===visit.path);
    (fallback||card?.querySelector('[data-author-action="job_api_setup"]'))?.focus({preventScroll:true});
  }
}
// One connector at a time, in the outer gutter. The text links and the back
// button remain usable with no pointer, or when either end is off screen.
function workFlowPoint(event){
  workFlowHighlight(event);
  const port=event.target.closest?.('.in47,.send47'),button=port?.querySelector('[data-other47]');
  if(!button||port.contains(event.relatedTarget))return;
  const root=port.closest('#ees-work-content,.ew-author-scroll');if(!root)return;
  const enter=event.type==='mouseover'||event.type==='focusin';
  for(const el of root.querySelectorAll('.hot47,.refHover47'))el.classList.remove('hot47','refHover47');
  root.querySelector('.ew-path47')?.remove();
  if(!enter)return;
  const {other47:id,from47,path47,input47}=button.dataset,up=from47!==undefined;
  const target=workFlowCard(root,id);
  const field=Array.from(target?.querySelectorAll(up?'[data-out47]':'[data-in47]')||[]).find(el=>up?el.dataset.out47===path47:el.dataset.in47===input47);
  const stage=target?.closest('.ew-run-stage,.ew-content-stage')||Array.from(root.querySelectorAll('.ew-content-stage,.ew-run-stage')).find(el=>(el.dataset.stageId||el.dataset.stage)===button.dataset.stage47);
  if(!stage)return;
  const row=stage.querySelector('.ew-run-stage-row,.ew-stage-head');
  row?.classList.add('refHover47');port.classList.add('hot47');field?.classList.add('refHover47');
  const card=port.closest('[data-flow-job47]');
  if(!row||!card||card.clientWidth<=748||stage.contains(card))return;
  const r=row.getBoundingClientRect(),p=port.getBoundingClientRect(),c=card.getBoundingClientRect(),a=root.getBoundingClientRect();
  const y0=r.top+r.height/2-c.top,y1=p.top+p.height/2-c.top;
  if(Math.abs(y0-y1)>560||Math.abs(y0-y1)<22||Math.min(y0,y1)+c.top<a.top||Math.max(y0,y1)+c.top>a.bottom)return;
  const x0=up?r.left-c.left+7:r.right-c.left-4,x1=up?-2:c.width+2;
  const bend=up?r.left-c.left-12:r.right-c.left+12;
  const start=up?x0:x1,end=up?x1:x0,top=up?y0:y1,bottom=up?y1:y0,sign=Math.sign(bottom-top);
  const dir=up?1:-1,x=bend+dir*8;
  const path=`M${start} ${top} H${x} Q${bend} ${top} ${bend} ${top+8*sign} V${bottom-8*sign} Q${bend} ${bottom} ${x} ${bottom} H${end} M${end-dir*6} ${bottom-5} L${end} ${bottom} l${-dir*6} 5`;
  card.insertAdjacentHTML('beforeend',`<svg class="ew-path47" aria-hidden="true" fill="none" stroke="${up?'#3774b8':'#21846f'}" stroke-width="1.8" stroke-linecap="round"><path d="${path}"/><circle cx="${start}" cy="${top}" r="2.3" fill="currentColor"/></svg>`);
}

function createWorkView({callbacks}){
  const {$,esc,button,icon,categories,badge,finished}=workUI;
  let snapshot={state:null,selection:{}},host=null,lastKey='';
  const drafts=createWorkInputDrafts(),reviewDrafts=createWorkInputDrafts(),listDrafts=new Map(),positions=new Map(),modelChoices=new Map();let currentDraftKey='';
  const state=()=>snapshot.native_capabilities!=null?{...(snapshot.state || {}),capabilities:snapshot.native_capabilities}:snapshot.state || {},selection=()=>snapshot.selection || {};
  const definition=()=>workOperationDefinition(state());
  const job=()=>definition().nodes?.[selection().job_id];
  const inputKey=(tab=selection().tab)=>[state().capabilities?.actor_id,selection().system_id,selection().factory_id,state().run?.id,selection().job_id,tab].join('/');
  const modelKey=()=>[state().capabilities?.actor_id,selection().workflow_id,selection().run_id,selection().job_id].join('/');
  function executionModels(){const operations=state().operations || {},models=operations.models || [],key=modelKey();if(operations.error||models.length<=1||!models.some(model=>model.id===modelChoices.get(key)))modelChoices.delete(key);return workExecutionModelHTML(operations,modelChoices.get(key));}
  const resultKey=()=>[state().capabilities?.actor_id,state().run?.id,selection().job_id,state().run?.jobs?.[selection().job_id]?.attempt_id].join('/');
  function listDraft(){const key=resultKey(),saved=state().run?.jobs?.[selection().job_id] || {};if(!listDrafts.has(key))listDrafts.set(key,{items:workListItems(saved.result || {}),attempt_id:saved.attempt_id,revision:state().run?.revision,result_revision:saved.result_revision});return listDrafts.get(key);}
  function reviewDraft(){const saved=state().run?.jobs?.[selection().job_id] || {},source={text:saved.review_draft?.text ?? saved.result?.text ?? saved.result?.draft ?? saved.result?.summary ?? ''};return {...reviewDrafts.read(resultKey(),source,saved.review_draft?.revision || 0),key:resultKey(),attempt_id:saved.attempt_id,result_revision:saved.result_revision};}
  function captureResults(){
    const list=host?.querySelector('.ew-result[data-result-block="list_confirm"]');if(list){const draft=listDraft();for(const field of list.querySelectorAll('[data-list-include]')){const item=draft.items.find(item=>item.id===field.dataset.itemId);if(item&&!field.disabled)item.selected=field.checked;}}
    const text=host?.querySelector('#ees-review-text');if(text&&!text.readOnly){const previous=reviewDraft();if(text.value!==previous.inputs.text)reviewDrafts.edit(resultKey(),{text:text.value},previous.revision,previous.base || previous.inputs);}
  }
  function capture(){if(!host?.isConnected||snapshot.native_shell||!snapshot.state)return;captureResults();const model=$('#ees-work-execution-model',host);if(model&&(state().operations?.models || []).length>1)modelChoices.set(modelKey(),model.value);const form=$('#ees-work-inputs',host);if(form&&currentDraftKey){try{const source=form.dataset.settings==='true'?state().settings?.values || {}:state().run?.inputs || {};const previous=drafts.read(currentDraftKey,source,Number(form.dataset.revision)),values={...previous.inputs};for(const field of form.querySelectorAll('[data-work-input]'))if(!field.disabled)delete values[field.name];Object.assign(values,workReadInputs(form));if(!workValuesEqual(values,previous.inputs))drafts.edit(currentDraftKey,values,Number(form.dataset.revision),source);}catch(_){}}if(host)positions.set(lastKey,{scroll:$('#ees-work-content',host)?.scrollTop || 0,expanded:[...host.querySelectorAll('details[open]')].map(el=>el.dataset.key).filter(Boolean)});}
  function ensure(){
    // The source shell owns layout and supplies the single central work slot.
    // Never locate, move, hide or replace Native-owned elements.
    const supplied=window.__eesSourceShellV1?.hosts?.()?.panel;
    if(!supplied)return false;
    if(host!==supplied){capture();host=supplied;}
    return true;
  }
  function publish(){
    const node=job();
    window.__eesSourceShellV1?.publish?.({...snapshot,
      tool_count:state().operations?.api_catalog?.apis?.length || 0,
      context_title:snapshot.native_return_pending?'대화':snapshot.procedure_start?'새 업무 절차 만들기':node?.name || state().workflow?.name || '대화'});
  }
  function runOverview(){
    const data=state(),run=data.run,def=definition(),nodes=Object.values(def.nodes || {}),jobs=nodes.filter(node=>node.type==='j'),root=nodes.find(node=>node.type==='p'&&!node.parent),groups=nodes.filter(node=>node.type==='t');
    if(!run)return workRunTreeHTML(data,selection()).body;
    const automatic=scope=>jobs.filter(node=>['tool','ai'].includes(node.mode)&&node.result_block!=='change_request'&&run?.jobs?.[node.id]?.can_execute!==false&&workUI.lineage(node.id,def).some(parent=>parent.id===scope.id));
    const toolMissing=scope=>jobs.some(node=>workToolConnectionRequired(node)&&!['completed','excluded'].includes(run?.jobs?.[node.id]?.status)&&workUI.lineage(node.id,def).some(parent=>parent.id===scope.id));
    const scopeButton=scope=>scope&&!finished(run)&&run?.can_write!==false&&automatic(scope).length?button(scope.type==='p'?'절차 실행':'단계 실행','execute_scope',`data-node-id="${esc(scope.id)}" data-mutation class="ew-secondary"${toolMissing(scope)?' disabled data-own-disabled="true" title="도구가 연결되지 않은 작업이 있어 실행할 수 없습니다"':''}`):'';
    const actor=node=>({human:['35b2e','사람'],tool:['a28e3','도구'],ai:['b22ad','AI 초안']}[node.mode || 'human']);
    const jobButton=node=>{const saved=run?.jobs?.[node.id] || {},person=actor(node);return `<button type="button" class="ew-phase-job" data-action="job" data-job-id="${esc(node.id)}">${workStatusHTML(saved.status || 'unstarted',node.name)}<span class="ew-job-actor" title="${person[1]}">${icon(person[0],person[1])}</span><small>${esc(workReasonText(saved.reason,data.operations?.shared_tool_messages) || (saved.deadline?.at?'기한 '+workUI.time(saved.deadline.at):saved.deadline?.calendar_status==='unknown'?'일정 기준 확인 필요':'') || (saved.decision_summary?.confirmed?`${saved.decision_summary.confirmed}건 사람 확인`:''))}</small>${icon('69549')}</button>`;};
    const steps=groups.length?groups.map((stage,index)=>{const children=jobs.filter(node=>workUI.lineage(node.id,def).some(parent=>parent.id===stage.id)),states=children.map(node=>run?.jobs?.[node.id] || {}),resolved=children.length&&states.every(item=>['completed','excluded'].includes(item.status)||item.partial_confirmed),stageStatus=resolved?(states.some(item=>item.partial_confirmed)?'partial':'completed'):states.some(item=>!['unstarted','pending','excluded',undefined].includes(item.status))?'in_progress':'waiting';return `<section class="ew-phase-overview"><header class="ew-phase-heading"><span>${index+1}</span><h3>${button(stage.name,'stage_open',`data-node-id="${esc(stage.id)}" class="ew-text"`)}</h3>${run?.cycle?.stage_deadlines?.[stage.id]?`<small>${esc(run.cycle.stage_deadlines[stage.id].start)}${run.cycle.stage_deadlines[stage.id].end!==run.cycle.stage_deadlines[stage.id].start?' ~ '+esc(run.cycle.stage_deadlines[stage.id].end):''}</small>`:''}${workStatusHTML(stageStatus)}</header><div class="ew-run-steps">${children.map(jobButton).join('')}</div>${scopeButton(stage)}</section>`;}).join('')+(jobs.some(node=>node.parent===root?.id)?`<div class="ew-run-steps">${jobs.filter(node=>node.parent===root.id).map(jobButton).join('')}</div>`:''):`<div class="ew-run-steps">${jobs.map(jobButton).join('')}</div>`;
    const next=jobs.find(node=>['waiting_input','awaiting_input','waiting_confirmation','awaiting_confirmation','review_required','ready'].includes(run?.jobs?.[node.id]?.status));
    const scopes=(data.operations?.scope_runs || []).filter(item=>item.run_id===run?.id),scopeStatus=scopes.length?`<section class="ew-scope-status"><h3>절차·단계 실행</h3>${scopes.map(item=>`<p>${workStatusHTML(item.status)} · ${esc(def.nodes?.[item.node_id]?.name || item.node_id)}</p><small>${esc(workReasonText(item.reason,data.operations?.shared_tool_messages))}${item.current_job_id?' · '+esc(def.nodes?.[item.current_job_id]?.name || item.current_job_id):''}</small>`).join('')}</section>`:'';
    const models=jobs.some(node=>node.mode==='ai')?executionModels():'';
    const progress=run?.progress || {},confirmedPartial=progress.confirmed_partial ?? Object.values(run?.jobs || {}).filter(item=>item.partial_confirmed).length,excluded=progress.excluded ?? Object.values(run?.jobs || {}).filter(item=>item.status==='excluded').length,remaining=progress.remaining ?? Math.max(0,(progress.total ?? jobs.length-excluded)-(progress.completed || 0)-confirmedPartial);
    return `${workCycleBarHTML(run,def)}<header class="ew-work-heading"><h2>${esc(run?(run.cycle?.name || run.name || def.name || '진행 건'):'진행 건 시작')}</h2>${run?`<p>${badge(run.status)} · 게시 v${esc(run.version || run.published_version)}${finished(run)?' · 읽기 전용':''}</p><p>단계 ${groups.length} · 작업 ${jobs.length} · 완료 ${progress.completed || 0}${confirmedPartial?' · 부분 결과 확정 '+confirmedPartial:''} · 남은 작업 ${remaining}</p>`:'<p>게시한 절차 버전으로 새 진행 건을 시작합니다.</p>'}</header>${!run?`<div class="ew-empty">${data.workflow?.published_version?button('진행 건 시작','start_run','class="ew-primary"'):'게시된 버전이 없습니다. 워크스페이스에서 검사하고 게시해 주세요.'}</div>`:`${(run.cycle?.warnings || []).map(warning=>workNoticeHTML('일정 확인 필요',warning.message || warning.code)).join('')}${run.cycle?.holidays_checked===false?'<p class="ew-muted">공휴일 달력 미연결 · 공휴일 여부는 확인하지 않았으며 날짜를 자동 이동하지 않았습니다.</p>':''}${steps}${finished(run)?`${run.closure_summary?.partial_jobs?.length?workNoticeHTML('부분 결과로 확정한 작업',run.closure_summary.partial_jobs.map(item=>item.name || item.job_id).join(' · ')):''}<section><h3>당시 실행 기록</h3>${workHistoryHTML(run,'',data.settings?.values)}<button type="button" data-action="ask_record" class="ew-text">${icon('1c98e')} 최근 기록에 대해 묻기</button></section>`:`<p class="ew-muted">작업을 누르면 이 패널에서 작업을 엽니다. 작업 이름 옆 아이콘은 사람 · 도구 · AI 초안을 구분합니다.</p>${models}${scopeStatus}${next?`<footer class="ew-next-action"><small>다음 할 일 · ${esc(next.name)}</small>${button(next.name+' 열기','job',`data-job-id="${esc(next.id)}" class="ew-primary"`)}</footer>`:''}${root&&scopeButton(root)?`<div class="ew-scope-execution">${scopeButton(root)}<small>저장한 입력으로 실행 가능한 도구·AI 작업을 진행합니다. 사람 확인과 EES 변경 요청은 자동 확정하지 않습니다.</small></div>`:''}`}<footer class="ew-actions">${button('기록 JSON 내보내기','export_json')}${button('기록 텍스트 내보내기','export_text')}${!finished(run)&&run.can_write!==false?button('진행 건 종료','close_run')+button('진행 건 취소','cancel_run'):''}</footer>`}`;
  }
  function jobPanel(){const data=state(),s=selection(),node=job(),run=data.run,saved=run?.jobs?.[node.id] || {},readonly=finished(run)||run?.can_write===false,fields=workJobInputFields(node,definition(),node.result_block==='change_request'?(workRequestFields(node,data.operations?.tools) || []):node.inputs || []),settings=s.tab==='settings',source=settings?data.settings?.values || {}:run?.inputs || {},revision=settings?data.settings?.revision || 0:run?.revision || 0;
    currentDraftKey=inputKey();const draft=drafts.read(currentDraftKey,source,revision),visibleFields=fields.filter(field=>(['workflow','factory'].includes(field.scope))===settings);
    const header=`${workCycleBarHTML(run,definition())}<button class="ew-text" type="button" data-action="overview">← 회차 개요</button><header class="ew-work-heading"><h2>${esc(node.name)}</h2>${workStatusHTML(saved.status || 'unstarted')}<p>${esc(node.instructions || '')}</p>${workAssignmentHTML(node,saved,data.people)}${saved.partial_prerequisites?.length?workNoticeHTML('부분 결과에서 시작함',saved.partial_prerequisites.map(source=>source.name || source.job_id).join(' · ')):''}${saved.claim_actor===data.capabilities?.actor_id&&!readonly&&saved.status!=='running'?button('맡기 해제','release_task','class="ew-text"'):''}</header><nav class="ew-tabs" aria-label="작업 보기">${[['current','현재 상태'],['history','실행 기록'],['settings','업무 설정']].map(([tab,label])=>button(label,'tab',`data-tab="${tab}" aria-pressed="${s.tab===tab}"`)).join('')}</nav>`;
    if(s.tab==='history')return header+`<div class="ew-export-actions">${button('기록 JSON 내보내기','export_json')}${button('기록 텍스트 내보내기','export_text')}</div>`+workHistoryHTML(run,node.id,data.settings?.values)+`<button type="button" data-action="ask_record" data-job-id="${esc(node.id)}" class="ew-text">${icon('1c98e')} 최근 기록에 대해 묻기</button>`;
    const access=data.operations?.shared_tool_access?.[node.id] || {},shared=workCurrentSharedTool(node, data.operations),pin=(run?.shared_tools || []).find(item=>item.id===node.shared_tool_id),messages=data.operations?.shared_tool_messages || {},changed=!!(shared&&pin&&shared.version!==pin.version),groupDenied=!!node.shared_tool_id&&(access.can_use===false||shared?.can_use===false),sharedBlocked=!!node.shared_tool_id&&(!shared||groupDenied||shared.state!=='available'||changed);
    const running=Object.values(run?.jobs || {}).some(item=>item.status==='running'),canAccept=changed&&shared.state==='available'&&!groupDenied&&!readonly&&!running&&access.can_accept_version===true;
    const sharedMessage=!shared?data.operations?.shared_tools_notice || workReasonText('shared_tool_review_required',messages):shared.state==='disabled'?workReasonText('shared_tool_disabled',messages):shared.state!=='available'?(shared.unavailable_message||workReasonText('shared_tool_review_required',messages)):changed?workReasonText('shared_tool_version_changed',messages,{pinned:pin.version,current:shared.version}):'';
    const sharedNotice=node.shared_tool_id?`<section class="ew-shared-runtime"><h3>${esc(shared?.name || pin?.name || '공용 도구')} · 회차 v${esc(pin?.version || '미확인')}</h3>${groupDenied?`<span class="ew-badge">보기 전용</span><p>이 도구로 실행할 수 있는 사람 · ${esc((access.group_names || []).join(' · ') || '그룹 확인 필요')}</p><p>지금 담당 · ${esc(access.assignee_name || '미지정')}</p>`:sharedMessage?`<p>${esc(sharedMessage)}</p>`:''}${canAccept?button('v'+shared.version+' 버전으로 계속하기','shared_accept_version',`data-shared-id="${esc(shared.id)}" data-version="${shared.version}" data-mutation`):''}</section>`:'';
    const modelControls=node.mode==='ai'?executionModels():'';
    const proposal=!settings?data.input_proposal:null,applied=!settings?data.input_proposal_applied:null;
    const canEditInputs=!readonly&&!groupDenied&&(settings?saved.can_manage_settings!==false:saved.can_execute!==false),appliedUnsaved=Boolean(applied&&draft.dirty);
    const inputs=visibleFields.length?`<section><h3>${settings?'업무 설정':'이번 진행 건 입력'} <small>${settings?'다음 실행에도 계속 사용':'이번 실행에 사용'}</small>${proposal?'<span class="ew-input-proposal-status">업무 도우미 제안 · 반영 전</span>':appliedUnsaved?'<span class="ew-input-proposal-applied" role="status">저장 전</span>':''}</h3><form id="ees-work-inputs" data-settings="${settings}" data-revision="${draft.revision}">${visibleFields.map(field=>workInputHTML(field,field.constant?field.value:draft.inputs[field.id],{disabled:field.constant||readonly||groupDenied||(settings?saved.can_manage_settings===false:saved.can_execute===false),prefix:settings?'settings':'run',people:data.people || [],lookup:data.input_options?.[field.id],proposal:proposal&&Object.hasOwn(proposal.values,field.id)?{value:proposal.values[field.id]}:null,applied:Boolean(applied&&Object.hasOwn(applied.values,field.id)&&workValuesEqual(applied.values[field.id],draft.inputs[field.id]))})).join('')}${draft.conflict?'<p class="ew-warning" role="alert">다른 사람이 값을 변경했습니다. 작성 중인 값은 보존했습니다. 최신 값과 비교해 다시 입력해 주세요.</p>'+button('최신 값으로 돌아가기','discard_inputs'):''}${canEditInputs&&!proposal&&!appliedUnsaved?button(settings?'설정 저장':'입력 저장','save_inputs',`data-mutation class="ew-secondary"${draft.conflict?' disabled':''}`):''}</form></section>`:'';
    const queryAttempt=workListSourceAttempt(run,saved.attempt_id),querySummary=node.result_block==='list_confirm'&&!settings&&queryAttempt&&!queryAttempt.evidence_access?`<section class="ew-query-summary"><header><h4>${icon('f1e53')} 조회 조건</h4><small>${esc(workUI.time(queryAttempt.created_at))} 조회</small>${button('업무 설정 보기','tab','data-tab="settings" class="ew-text"')}</header><p>${Object.entries(queryAttempt.inputs || {}).map(([key,value])=>`${esc(fields.find(field=>field.id===key)?.name || key)} · ${esc(typeof value==='object'?JSON.stringify(value):value)}`).join(' · ') || '이 실행에 선언된 조회 입력 없음'}</p></section>`:'';
    const proposalHTML=proposal?(proposal.warnings || []).map(warning=>`<p class="ew-warning" role="status">${esc(warning)}</p>`).join(''):'';
    const requestReason=node.result_block==='change_request'&&!settings?`<label class="ew-input-row"><span>요청 사유</span><textarea id="ees-request-reason" rows="2" maxlength="4000"${readonly||saved.can_request===false?' readonly':''}>${esc(s.request_reasons?.[run.id+'/'+node.id] || saved.request?.request_reason || '')}</textarea></label>${workRequestFields(node,data.operations?.tools)===null?workNoticeHTML('EES 입력 정의 확인 필요','도구의 입력 정의를 확인한 뒤 요청할 수 있습니다.'):''}`:'';
    return header+sharedNotice+inputs+requestReason+proposalHTML+modelControls+querySummary+(saved.partial_prerequisites?.length?'':workPartialSourceHTML((run.attempts || []).find(attempt=>attempt.id===saved.attempt_id),run))+(settings?'':workResultHTML({...node,shared_function:shared?.function || pin?.reference?.function,judgments:node.judgments || definition().judgments,execution_actor:data.operations?.tools?.find(tool=>tool.id===node.tool_contract_id)?.kind==='direct'?'EES Work':'EES'},saved,{readOnly:readonly||groupDenied||saved.can_decide===false,attempt:(run?.attempts || []).find(item=>item.id===(saved.attempt_id || saved.current_attempt)),messages,target:shared?.target,actorId:data.capabilities?.actor_id,verdictDraft:s.verdict_drafts?.[run.id+'/'+node.id+'/'+saved.attempt_id] || {},sourceCount:Array.isArray(queryAttempt?.result?.items)?queryAttempt.result.items.filter(item=>item.source?.kind!=='human_added').length:null,listDraft:node.result_block==='list_confirm'?listDraft():null,reviewDraft:node.result_block==='ai_review'?reviewDraft():null})+(proposal?workInputProposalBar(proposal,node,{disabled:!canEditInputs}):appliedUnsaved&&canEditInputs?`<footer class="ew-job-actions ew-input-applied-bar"><p>${node.result_block==='change_request'?'저장해야 요청할 수 있습니다':node.mode==='human'||node.result_block==='human_confirm'?'저장해야 확인할 수 있습니다':'저장해야 실행할 수 있습니다'}</p>${button('최신 값으로 돌아가기','discard_inputs','class="ew-secondary"')}${button('입력 저장','save_inputs',`data-mutation class="ew-primary"${draft.conflict?' disabled data-own-disabled="true"':''}`)}</footer>`:`<footer class="ew-job-actions">${(saved.block_reason || saved.reason)?`<p class="ew-warning">${esc((saved.block_reason || saved.reason)==='delivery_unconfigured'?'본문 검토는 저장했습니다. 실제 송부와 결과 확인 전에는 이 작업을 완료하지 않습니다.':workReasonText(saved.block_reason || saved.reason,data.operations?.shared_tool_messages,{pinned:pin?.version,current:shared?.version}))}</p>`:''}${groupDenied?'':readonly||saved.can_execute===false?`<p>${esc(finished(run)?'종료된 진행 건 · 당시 기록을 조회하고 있습니다.':({assignee_required:'보기 전용 · 배정된 담당자나 그룹이 처리할 수 있습니다.',task_claimed:'보기 전용 · 다른 담당자가 처리 중입니다.',scope_forbidden:'보기 전용 · 업무 참여 권한이 필요합니다.',run_closed:'종료된 진행 건 · 당시 기록을 조회하고 있습니다.'}[saved.permission_reason || run.permission_reason] || '보기 전용 · 현재 계정은 이 작업을 수행할 수 없습니다.'))}</p>`:node.result_block==='change_request'?(saved.can_request===false?'<p>보기 전용 · EES 요청 권한이 있는 담당자가 처리할 수 있습니다.</p>':button('요청 내용 확인…','request_intent',`data-mutation class="ew-primary"${workRequestFields(node,data.operations?.tools)===null?' disabled data-own-disabled="true"':''}`)):node.mode==='human'?(workHumanCheckItems(node).length?'':button('확인 완료','confirm','data-mutation class="ew-primary"')):button(saved.evidence_access==='requires_current_source_access'&&node.mode==='tool'?'현재 권한으로 다시 조회':['failed','unknown'].includes(saved.status)&&node.mode==='tool'?'다시 조회':saved.attempt_id?'다시 실행':'지금 실행','execute',`data-mutation class="ew-primary"${sharedBlocked?' disabled data-own-disabled="true"':''}`)+(saved.can_decide!==false&&!saved.decisions?.job&&node.human_confirmation!==false&&!['list_confirm','item_verdict','checklist'].includes(node.result_block)?button(node.completion?.kind==='delivery'?'본문 검토 확정':'판정 확정','confirm','data-mutation class="ew-secondary"'):'')}</footer>`));
  }
  function panel(){if(!host)return;const s=selection(),data=state(),ready=!snapshot.target_loading&&!snapshot.scope_loading&&!snapshot.evidence_unavailable&&Boolean(snapshot.state);
    // A procedure with stages is one screen (2026-12-01, design mock 24 revision 2): its stages and, under the open
    // ones, their jobs. A run without stages and the run's details keep the earlier overview.
    const tree=ready&&s.mode!=='author'&&Boolean(s.workflow_id)&&!job()&&!['historical_reference','records'].includes(s.tab)&&(!data.run||s.tab!=='run_details'&&Object.values(definition().nodes || {}).some(node=>node.type==='t'));
    // Each tab restores its own viewport; a fold does not change which screen this is. Chat visibility and width
    // intentionally do not participate in the work surface's identity.
    const key=[data.capabilities?.actor_id,s.system_id,s.factory_id,s.mode,s.tab,s.run_id,s.workflow_id,s.job_id,tree?'tree':'',tree?s.stage_tab || 'work':''].join('/'),sameTarget=lastKey===key;lastKey=key;host.dataset.eesMode=s.mode || 'work';
    const paint=html=>{if(sameTarget)workPatchContent(host,html,data.run);else host.innerHTML=html;};
    const treeScreen=tree?workRunTreeHTML(data,s,Object.values(data.run?.definition?.nodes || {}).some(node=>node.type==='j'&&node.mode==='ai')?{modelControls:executionModels()}:{}):null;
    // The editor's try draws work rows inside the editor (design mock 21 revision 2); they need the scope too.
    const authorTry=s.mode==='author'&&Boolean($('#ees-work-designer[data-author-tab="try"]',host));
    host.classList?.toggle('ew-vd',Boolean(treeScreen||authorTry));
    if(snapshot.evidence_unavailable){paint(`<div id="ees-work-content" class="ew-scroll ew-center-content"><div class="ew-error" role="alert"><p>${esc(snapshot.error || '기록을 다시 조회해 주세요.')}</p>${button('다시 조회','refresh')}</div></div>`);setBusy(snapshot.busy);return;}
    if(!snapshot.target_loading&&!(snapshot.scope_loading&&snapshot.error)&&snapshot.state&&s.mode==='author'){if(!workCanCreate(data.capabilities)){paint('<div id="ees-work-content" class="ew-scroll ew-center-content"><p class="ew-empty">'+(workNativeTargets.some(target=>workNativeAllowed(data.capabilities,target.id))?'왼쪽 메뉴에서 사용할 화면을 여세요.':'현재 계정으로 EES Workflow에서 열 수 있는 항목이 없습니다.')+'</p></div>');return;}if(!$('#ees-work-authoring-panel',host))paint('<div id="ees-work-authoring-panel" class="ew-scroll"></div>');return;}
    let body='';currentDraftKey='';
    if(snapshot.error&&!snapshot.state)body=`<div class="ew-error" role="alert"><p>${esc(snapshot.error)}</p>${button('다시 조회','refresh')}</div>`;
    else if(snapshot.scope_loading&&snapshot.state)body='<p role="status" class="ew-empty" data-ees-scope-loading="panel">'+(snapshot.error?'목록을 받지 못했습니다.':'받는 중')+'</p>';
    else if(s.tab==='records'&&snapshot.state&&snapshot.target_loading)body=workRecordsScreenHTML(data,s,true);
    else if(!snapshot.state||snapshot.target_loading)body='<p role="status" class="ew-empty" data-ees-target-loading>업무 정보를 불러오는 중입니다.</p>';
    else if(s.tab==='historical_reference')body=workHistoricalReferenceHTML(data.run,s.historical_reference,data.workflow,data.settings?.values);
    else if(s.tab==='records')body=workRecordsScreenHTML(data,s);
    else if(!s.workflow_id)body=workHomeHTML(data,s);
    else if(treeScreen)body=treeScreen.body;
    else if(job()&&data.run)body=jobPanel();else if(job())body=`<button type="button" class="ew-text" data-action="stage_return">← 단계로 돌아가기</button><header class="ew-work-heading"><h2>${esc(job().name)}</h2><p>${esc(job().instructions || '')}</p></header><section><h3>확인 기준</h3><p>${esc(job().completion?.rule || '등록된 확인 기준이 없습니다.')}</p></section>${(job().inputs || []).length?`<section><h3>필요한 입력</h3>${(job().inputs || []).map(field=>`<p>${esc(field.name || field.id)}${field.required?' · 필수':''}</p>`).join('')}</section>`:''}`;else body=(data.run&&s.tab==='run_details'?`<button type="button" class="ew-text" data-action="stage_return">← 단계로 돌아가기</button>`:'')+runOverview();
    paint(`<div id="ees-work-content" class="ew-scroll ew-center-content${treeScreen?' ew-centered-stage ew-procedure-run':''}"${treeScreen?' tabindex="-1"':''}>${snapshot.error&&snapshot.state?`<div class="ew-error" role="alert">${esc(snapshot.error)}${snapshot.error.startsWith('작성한 선택의 자동 저장 실패')?button('자동 저장 다시 시도','retry_private_save'):''}</div>`:''}${data.operations?.error?`<p class="ew-warning" role="alert">실행·예약 정보를 조회하지 못했습니다. ${esc(data.operations.error)}</p>`:''}${body}</div>${treeScreen?.menu || ''}`);
    // Initially open tables may be inserted by cloning a template without a toggle event.
    if(treeScreen&&data.run)for(const table of host.querySelectorAll?.('details.ew-flow-data[open]')||[]){
      const id=table.dataset.jobId;
      if(!table.querySelector('tbody tr'))workFlowTableUpdate(table,{node:data.run.definition.nodes[id],saved:data.run.jobs[id]},0);
    }
    const footer=host.querySelector('#ees-work-content>.ew-job-actions, #ees-work-content>.ew-next-action');if(footer)host.append(footer);
    workRestorePanelPosition(host,positions.get(key));workFlowMount(host);
    workFlowIndexUpdate(host.querySelector('#work-index50'),s.flow50);
    setBusy(snapshot.busy);
  }
  function setBusy(value){host?.querySelectorAll('[data-mutation]').forEach(el=>{if(el.dataset.ownDisabled!=='true')el.disabled=Boolean(value)||el.closest('form')?.querySelector('.ew-warning')!==null&&Boolean(el.closest('form'));});host?.setAttribute('aria-busy',String(Boolean(value)));}
  function focusSnapshot(){
    const active=document.activeElement;if(!active||!host?.contains(active))return null;
    const attributes=['id','name','data-action','data-job-id','data-workflow-id','data-run-id','data-tab','data-mode','data-item-id','data-item-verdict','data-item-confirm','data-field-id','data-work-input','data-stage-note','data-judgment-id','data-verdict','data-stage-attempt','data-tool-key','data-node-id','data-kind','data-at','data-port50','data-key'];
    return {element:active,tag:active.tagName,attributes:attributes.filter(name=>active.hasAttribute?.(name)).map(name=>[name,active.getAttribute(name)]),start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection};
  }
  function restoreFocus(saved){
    if(!saved?.attributes.length||$('#ees-work-dialog'))return;
    const active=document.activeElement;
    if(active&&active!==saved.element&&active!==document.body&&active!==document.documentElement&&!host?.contains(active))return;
    const matches=item=>(!saved.tag||item.tagName===saved.tag)&&saved.attributes.every(([name,value])=>item.getAttribute(name)===value);
    const target=host?.contains(saved.element)&&matches(saved.element)?saved.element:[...(host?.querySelectorAll('button,input,select,textarea,a,summary') || [])].find(matches);
    if(!target||target.disabled)return;
    if(document.activeElement!==target)target.focus({preventScroll:true});
    if(typeof saved.start==='number'&&typeof target.setSelectionRange==='function'&&(target.selectionStart!==saved.start||target.selectionEnd!==saved.end||target.selectionDirection!==saved.direction)){try{target.setSelectionRange(saved.start,saved.end,saved.direction);}catch(_){}}
  }
  function refreshResults(){const focus=focusSnapshot();capture();panel();restoreFocus(focus);}
  function render(value){const focus=focusSnapshot();capture();snapshot=value;publish();if(!ensure())return false;if(!snapshot.native_shell){panel();restoreFocus(focus);}return true;}
  function sync(value){snapshot=value;publish();if(!ensure())return false;if(!snapshot.native_shell&&!host.firstChild)panel();return true;}
  function readInputs({runInputs=false}={}){capture();const settings=!runInputs&&selection().tab==='settings',key=inputKey(runInputs?'current':selection().tab);return {...drafts.read(key,settings?state().settings?.values || {}:state().run?.inputs || {},settings?state().settings?.revision || 0:state().run?.revision || 0),key,settings};}
  function applyInputValues(values){capture();const source=state().run?.inputs || {},revision=state().run?.revision || 0,key=inputKey('current'),existing=drafts.read(key,source,revision);drafts.edit(key,{...existing.inputs,...values},revision,source);panel();}
  function clearInputs(key,serial,revision,values){drafts.acknowledge(key,serial,revision,values);}

  function suspend(){workUI.closeDialog();capture();}
  function reset(){workUI.closeDialog();workFlowUnmount(host);drafts.clear();reviewDrafts.clear();listDrafts.clear();positions.clear();modelChoices.clear();lastKey='';currentDraftKey='';if(host)host.replaceChildren();host=null;snapshot={state:null,selection:{}};publish();}
  return Object.freeze({render,sync,reset,suspend,setBusy,readList:()=>{capture();return workUI.clone(listDraft());},addListItem:item=>{capture();const draft=listDraft();if(draft.items.some(old=>old.id===item.id))throw new Error('이미 목록에 있는 항목입니다. 포함 여부를 확인해 주세요.');draft.items.push({...item,manual:true,selected:true});refreshResults();},readReview:()=>{capture();return reviewDraft();},clearReview:(key,serial,revision,text)=>reviewDrafts.acknowledge(key,serial,revision,{text}),refreshResults,readInputs,clearInputs,applyInputValues,discardInputs:()=>{drafts.discard(inputKey());panel();},authoringHost:()=>$('#ees-work-authoring-panel',host),hasPendingInputs:()=>drafts.hasDirty([state().capabilities?.actor_id,selection().system_id,selection().factory_id,state().run?.id].join('/')+'/'),capture,handleEvent:()=>({handled:false})});
}
