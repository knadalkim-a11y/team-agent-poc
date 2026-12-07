// Builds the "twin" of design mock 24: the mock's own frame and synthetic data, with the middle screen drawn by the
// product's code (ees-work-view.js) and the product's CSS only (the mock's new-screen block is emptied).
// The twin shows whether the product's renderer and CSS draw what the mock drew, at any window size, without the
// built program (product_compare.py compares the real program at two sizes).
// usage: node twin_make.js REPO WHEEL OUT.html   (WHEEL: the pinned official open_webui-0.11.3 wheel, for the fonts)
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const [,, repo, wheel, out]=process.argv;
let src=fs.readFileSync(path.join(repo,'docs/mockups/ees-work/design-mock-src/24-stage-list.html'),'utf8');
const cut=(text,start,end,repl)=>{const a=text.indexOf(start),b=text.indexOf(end,a+start.length);if(a<0||b<0)throw new Error('marker not found: '+start);return text.slice(0,a)+repl+text.slice(b);};
src=cut(src,'<style data-new-screen="stage-list">','</style>','<style data-new-screen="stage-list">');
src=cut(src,'function screenHTML(){','// ---- what the strip says','function screenHTML(){return window.twinScreen({S,proc:proc(),run:run(),last:S.last[S.proc],ICON,TARGET});}\n\n');
const adapter=String.raw`
window.twinScreen=function({S,proc,run:live,last,ICON}){
  const AT='2026-11-30T09:12:00';
  const nodes={root:{id:'root',type:'p',name:proc.name,children:proc.stages.map(s=>s.id)}};
  for(const st of proc.stages){
    nodes[st.id]={id:st.id,type:'t',parent:'root',name:st.name,children:st.jobs.map(j=>j.id)};
    for(const j of st.jobs)nodes[j.id]={id:j.id,type:'j',parent:st.id,name:j.name,description:j.line,mode:j.kind==='human'?'human':'tool',...(j.kind==='tool'?{human_confirmation:false,tool_reference:{name:j.name}}:{})};
  }
  const definition={name:proc.name,description:proc.purpose,execution_scope:'factory',nodes};
  let run=null;
  if(live){
    const jobs={},attempts=[];
    for(const st of proc.stages)for(const j of st.jobs){
      const v=live.jobs[j.id]||'';
      if(v==='ok'||v==='bad')jobs[j.id]={status:v==='ok'?'completed':'failed',decisions:{job:{id:'d-'+j.id,item_id:'job',verdict:v==='ok'?'completed':'failed',actor_id:'u1',created_at:AT}}};
      else if(v==='done'||v==='failed'){attempts.push({id:'a-'+j.id,job_id:j.id,number:1,status:v==='done'?'succeeded':'failed',created_at:AT,finished_at:AT,result:v==='failed'?{summary:'대상에서 응답이 없습니다'}:{}});jobs[j.id]={status:v==='done'?'completed':'failed',attempt_id:'a-'+j.id,current_attempt:'a-'+j.id};}
      else if(v==='running')jobs[j.id]={status:'running'};
      else jobs[j.id]={};
    }
    run={id:'r1',workflow_id:proc.id,status:'in_progress',name:proc.round||'',factory_id:'f1',system_id:'EES',revision:1,definition,jobs,attempts};
  }
  const data={capabilities:{actor_id:'u1',can_author:true},people:[{id:'u1',name:'EES 공용 계정'}],factories:[{id:'f1',name:'1공장'}],
    workflow:{id:proc.id,name:proc.name,system_id:'EES',published_version:1,published:{definition},can_manage:true},run,
    runs:last?[{id:'r0',workflow_id:proc.id,status:'completed',factory_id:'f1',closed_at:AT}]:[],operations:{}};
  const selection={mode:'work',factory_id:'f1',system_id:'EES',workflow_id:proc.id,run_id:run?run.id:'',stage_open:S.open,stage_evidence:S.jobs,stage_record:window.twinRecords||[]};
  const screen=workRunTreeHTML(data,selection);
  const html='<div id="ees-work-content" class="ew-scroll ew-center-content ew-centered-stage ew-procedure-run">'+screen.body+'</div>'+screen.menu;
  window.twinIcons=text=>text.replace(/src="\/_ees14\/v4\/([0-9a-f]+)\.svg"/g,(all,name)=>ICON[name]?'src="'+ICON[name]+'"':all);
  return window.twinIcons(html);
};
`;
const view=fs.readFileSync(path.join(repo,'branding/ees/ui/ees-work-view.js'),'utf8').replace(/<\/script/g,'<\\/script');
const tmp=out+'.src.html';
fs.writeFileSync(tmp,src);
console.log(execFileSync('python3',[path.join(repo,'scripts/build_design_mock.py'),tmp,out,'--wheel',wheel],{encoding:'utf8'}).trim().split('\n').slice(-2).join('\n'));
let built=fs.readFileSync(out,'utf8');
const at=built.lastIndexOf('<script>\n(function(){')>=0?built.lastIndexOf('<script>\n(function(){'):built.lastIndexOf('<script>');
built=built.slice(0,at)+'<script>\n'+view+'\n'+adapter+'\n</script>\n'+built.slice(at);
fs.writeFileSync(out,built);fs.unlinkSync(tmp);
console.log('twin',out,built.length);
