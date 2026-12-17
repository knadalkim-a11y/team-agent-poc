"""Complete packaged Native app gate for the integrated work contract.

The current and pre-upgrade installations use isolated temporary data and a loopback synthetic model. Native auth,
chat/file storage, workflow APIs, worker and frontend are the built product.
No company credentials, DB or service is read. Physical CDP input drives UI;
read-only DOM evaluation inspects readiness and results. Failure evidence is
captured before browser shutdown. This is distinct from the Native fixtures.
This gate was reconstructed after workspace loss from the committed base and
observed failures. It is not claimed byte-identical to the lost c144 gate.
"""
import argparse
import ast
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import io
import json
import os
import re
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from uuid import uuid4
from zipfile import ZipFile

import httpx
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_ees_chat_theme import ChromePipe
from ees_work_c_phase3_fullapp import SyntheticProvider


WORK_REFERENCE_PREFIX = 'EES Work context (read-only reference): '
# Both trial and member execution start a fresh worker. Its 30-second
# deadline includes Native imports. Allow the API and UI to report the outcome.
AUTHORED_WORKER_WAIT_SECONDS = 40


def historical_request_route(payload, question, query_template):
    """Exact pinned retrieval task only; main and unknown calls keep guards."""
    messages=payload.get('messages',[])
    contents=[item.get('content') for item in messages]
    exact=any(item.get('role')=='user' and item.get('content')==question for item in messages)
    reference=any(item.get('role')=='system' and isinstance(item.get('content'),str)
        and item['content'].startswith(WORK_REFERENCE_PREFIX) for item in messages)
    route={'kind':'unknown','roles':[item.get('role') for item in messages],
        'message_count':len(messages),'stream':payload.get('stream'),'tool_count':len(payload.get('tools') or []),
        'exact_question':exact,'has_historical_reference':reference,
        'question_in_content':any(isinstance(value,str) and question in value for value in contents),
        'contents':[{'type':type(value).__name__,'sha256':hashlib.sha256(json.dumps(value,ensure_ascii=False).encode()).hexdigest(),
            'prefix':value[:160] if isinstance(value,str) else None} for value in contents]}
    if reference or exact: route['kind']='historical_main'
    elif route['roles']==['user'] and payload.get('stream') is False and not payload.get('tools'):
        pattern=re.escape(query_template).replace(re.escape('{{CURRENT_DATE}}'),r'\d{4}-\d{2}-\d{2}')
        pattern=pattern.replace(re.escape('{{MESSAGES:END:6}}'),r'[\s\S]*')
        if isinstance(contents[0],str) and re.fullmatch(pattern,contents[0]): route['kind']='native_retrieval_query'
    return route


class ProductGate:
    def __init__(self, args):
        self.args = args
        self.out = args.output.resolve(); self.out.mkdir(parents=True, exist_ok=True)
        self.tmp = tempfile.TemporaryDirectory(prefix='ees-integrated-native-')
        self.work = Path(self.tmp.name)
        self.provider = SyntheticProvider()
        self.provider.allow_embeddings = True
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0)); self.port = listener.getsockname()[1]
        self.base = 'http://127.0.0.1:' + str(self.port)
        self.program = self.work/'program'
        with ZipFile(args.wheel) as archive:
            for member in archive.infolist():
                assert (self.program/member.filename).resolve().is_relative_to(self.program.resolve())
            archive.extractall(self.program)
        inherited = {key: value for key, value in os.environ.items() if key in {
            'PATH', 'LANG', 'LC_ALL', 'TZ', 'TMPDIR', 'TEMP', 'TMP', 'SYSTEMROOT', 'WINDIR',
            'LD_LIBRARY_PATH', 'SSL_CERT_FILE', 'SSL_CERT_DIR'}}
        self.environment = dict(inherited, DATA_DIR=str(self.work/'data'),
            DATABASE_URL='sqlite:///' + str(self.work/'data/webui.db'),
            WEBUI_SECRET_KEY=secrets.token_urlsafe(48), PYTHONPATH=str(self.program),
            OFFLINE_MODE='true', HF_HUB_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1',
            TRANSFORMERS_OFFLINE='1', ANONYMIZED_TELEMETRY='false', DO_NOT_TRACK='true',
            ENABLE_OLLAMA_API='false', OLLAMA_API_KEY='', OLLAMA_BASE_URL='http://127.0.0.1:1',
            ENABLE_OPENAI_API='true', OPENAI_API_BASE_URL=self.provider.base+'/v1',
            OPENAI_API_BASE_URLS=self.provider.base+'/v1', OPENAI_API_KEY='synthetic-local-only',
            OPENAI_API_KEYS='synthetic-local-only', ENABLE_VALVE_ENCRYPTION='true',
            RAG_EMBEDDING_ENGINE='openai', RAG_OPENAI_API_BASE_URL=self.provider.base+'/v1',
            RAG_OPENAI_API_KEY='synthetic-local-only', RAG_EMBEDDING_MODEL='synthetic-embedding',
            ENABLE_VERSION_UPDATE_CHECK='false', ENABLE_PIP_INSTALL_FRONTMATTER_REQUIREMENTS='false',
            ENABLE_OTEL='false', WEBUI_ADMIN_EMAIL='', WEBUI_ADMIN_PASSWORD='',
            DEFAULT_MODELS='c3-synthetic-model', ENABLE_TITLE_GENERATION='false',
            ENABLE_TAGS_GENERATION='false', ENABLE_FOLLOW_UP_GENERATION='false')
        (self.work/'data').mkdir(mode=0o700)
        self.client = httpx.Client(base_url=self.base, trust_env=False, timeout=20)
        self.server = self.log = self.browser = None
        self.headers = {}
        self.report = {'time': datetime.now(timezone.utc).isoformat(), 'scope': __doc__,
            'source_commit': subprocess.check_output(['git','rev-parse','HEAD'], text=True, encoding='utf-8').strip(),
            'source_dirty': bool(subprocess.check_output(['git','status','--porcelain'], text=True, encoding='utf-8').strip()),
            'wheel': args.wheel.name, 'wheel_sha256': hashlib.sha256(args.wheel.read_bytes()).hexdigest(),
            'gate_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            'execution':{'python':sys.version.split()[0],'argv':sys.argv,'chrome':str(args.chrome.resolve()),
                'reconstructed_after_workspace_loss':True,'prior_lost_gate_byte_identity_claimed':False},
            'steps': [], 'status': 'running'}

    def record(self, name, **fields):
        item = {'name': name, **fields}; self.report['steps'].append(item)
        print(json.dumps(item, ensure_ascii=False), flush=True)
        self.write_report()

    def write_report(self):
        (self.out/'report.json').write_text(json.dumps(self.report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

    def launch(self, *, historical_fixture=False):
        entry = 'from open_webui import app; app()'
        if historical_fixture:
            # Seed a temporary pre-guide installation through its real HTTP APIs.
            # This constructor override lives only in the fixture process.
            entry = """from open_webui import app, ees_workflow
class PreGuideService(ees_workflow.WorkflowService):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **dict(kwargs, confluence_guide=False))
ees_workflow.WorkflowService = PreGuideService
app()
"""
        self.log = (self.work/'native-server.log').open('a', encoding='utf-8')
        self.server = subprocess.Popen([sys.executable, '-c', entry,
            'serve', '--host', '127.0.0.1', '--port', str(self.port)], cwd=self.work,
            env=self.environment, stdout=self.log, stderr=subprocess.STDOUT)
        deadline = time.monotonic()+45
        while time.monotonic()<deadline:
            if self.server.poll() is not None:
                raise RuntimeError('Native CLI exited; sanitized local startup summary available')
            try:
                if self.client.get('/ready').status_code==200:
                    return
            except httpx.ConnectError:
                pass
            time.sleep(.2)
        raise RuntimeError('Native CLI readiness exceeded 45s')

    def stop_server(self):
        if self.server and self.server.poll() is None:
            self.server.terminate()
            try: self.server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.server.kill(); self.server.wait(timeout=5)
        if self.log: self.log.close(); self.log=None

    def api(self, path, body=None, *, method=None, expected=200, headers=None):
        response = self.client.request(method or ('POST' if body is not None else 'GET'), path,
            headers=headers if headers is not None else self.headers, json=body)
        assert response.status_code==expected, (path, response.status_code, response.text[:500])
        value=response.json()
        if expected==200: assert not isinstance(value,dict) or value.get('ok') is not False, value
        return value

    def wait(self, expression, timeout=12000):
        # Short read-only CDP evaluations keep the logical bound independent
        # of ChromePipe's per-command deadline; no DOM state is manufactured.
        deadline=time.monotonic()+timeout/1000
        while True:
            if self.browser.evaluate('(()=>{try{return Boolean('+expression+');}catch(e){return false;}})()'):
                return
            assert time.monotonic()<deadline,'Readiness failed: '+expression
            time.sleep(0.05)

    def wait_authored_result(self):
        started = time.monotonic()
        self.wait("document.querySelector('[data-authored-result][data-tool-version=\"1\"]') && "
                  "document.querySelector('#ees-work-panel')?.getAttribute('aria-busy')==='false'",
                  timeout=AUTHORED_WORKER_WAIT_SECONDS * 1000)
        return round(time.monotonic() - started, 3)

    def completed_chat(self, chat_id, expected_count):
        deadline=time.monotonic()+12
        while True:
            chat=self.api('/api/v1/chats/'+chat_id)['chat']
            messages=list(chat.get('history',{}).get('messages',{}).values())
            if len(messages)==expected_count and all(m.get('done') for m in messages if m.get('role')=='assistant'):
                return chat
            assert time.monotonic()<deadline,'Native message persistence did not finish'
            time.sleep(0.05)

    def click(self, selector, text=None, *, root="document"):
        element = ('document.querySelector('+json.dumps(selector)+')' if text is None else
            '[...document.querySelectorAll('+json.dumps(selector)+')].find(e=>e.getClientRects().length&&(e.innerText.trim()==='+json.dumps(text)+'||e.getAttribute("aria-label")==='+json.dumps(text)+'))')
        expression='''(async()=>{await document.fonts.ready;return await new Promise(resolve=>{
const end=performance.now()+9000;let last='',same=0;function check(){const e=ELEMENT;
e?.scrollIntoView({block:'center'});const r=e?.getBoundingClientRect();const key=r&&[r.x,r.y,r.width,r.height].join();
same=r&&key===last&&r.width>0&&r.height>0&&!e.disabled&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))?same+1:0;
last=key;if(same>=3)return resolve({x:r.x+r.width/2,y:r.y+r.height/2});
if(performance.now()>end)return resolve(null);requestAnimationFrame(check)}check()})})()'''.replace('ELEMENT',element)
        if root != "document":
            expression = expression.replace("document.querySelector", "scope.querySelector").replace(
                "document.elementFromPoint", "scope.elementFromPoint")
            expression = expression.replace("const e=", "const scope=" + root + ";const e=")
        point=self.browser.evaluate(expression); assert point, 'Not clickable: '+selector
        for kind in ('mousePressed','mouseReleased'):
            self.browser.call('Input.dispatchMouseEvent',dict(type=kind,button='left',clickCount=1,**point))

    def type(self, selector, value):
        self.click(selector)
        focus=self.browser.evaluate('(()=>{const target=document.querySelector('+json.dumps(selector)+'),active=document.activeElement;'
            'return {matches:!!target&&(target===active||target.contains(active)),tag:active?.tagName,id:active?.id,name:active?.getAttribute("name")};})()')
        assert focus['matches'],('Physical click did not focus the current input',selector,focus)
        for kind in ('keyDown','keyUp'):
            self.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'a','code':'KeyA','windowsVirtualKeyCode':65,'modifiers':2})
        self.browser.call('Input.insertText',{'text':value})

    def open_initialized_author_list(self):
        # Match the Native authoring gate: first entry registers procedures and
        # can replace the empty list. Settle that preparation before typing.
        self.click('[data-action=mode][data-mode=author]')
        prepared=self.browser.evaluate('window.__eesNativeWorkV1.refresh()')
        assert prepared and prepared['initial_procedures_ready'],prepared
        self.wait("document.querySelector('.ew-author-list,[data-author-action=list]')")
        if self.browser.evaluate("!!document.querySelector('[data-author-action=list]')"):
            self.click('[data-author-action=list]')
        workflow_ids=[workflow['id'] for workflow in prepared['workflows']]
        self.wait("JSON.stringify([...document.querySelectorAll('.ew-author-list [data-author-action=open]')].map(button=>button.dataset.id)) === JSON.stringify("+
                  json.dumps(workflow_ids)+")")
        self.wait("document.querySelector('#ees-work-panel')?.getAttribute('aria-busy') === 'false' && !!document.querySelector('[data-author-action=create]')")
        self.record('initial author list ready before physical creation',workflow_ids=workflow_ids)

    def open_operation_stage(self):
        """Show the first stage's jobs on the procedure screen through physical input.

        2026-12-01 (design mock 24 revision 2): the stages and their jobs are one screen; a stage that
        already shows its jobs is left as it is.
        """
        self.wait_work_ready(selector='#ees-work-panel .ew-run-stage-toggle[data-action="stage_toggle"]')
        self.unfold_stage()
        self.wait_work_ready(selector='.ew-run-stage[data-open=true] .ew-run-job')

    def unfold_stage(self, stage=''):
        """Show a stage's jobs on the procedure screen; one that already shows them is left as it is."""
        target='#ees-work-panel .ew-run-stage'+('[data-stage="'+stage+'"]' if stage else '')
        self.wait('document.querySelector('+json.dumps(target)+')')
        if self.browser.evaluate('document.querySelector('+json.dumps(target)+').dataset.open !== "true"'):
            self.click(target+' .ew-run-stage-toggle')
        self.wait('document.querySelector('+json.dumps(target)+').dataset.open === "true"')

    def open_stage_job(self, job):
        """Go from a job's row to its own screen: the row unfolds, and 작업 화면 열기 under it (or on it) goes there."""
        direct='#ees-work-panel [data-action="job"][data-job-id="'+job+'"]'
        if not self.browser.evaluate('!!document.querySelector('+json.dumps(direct)+')'):
            self.click('#ees-work-panel [data-stage-job="'+job+'"] .ew-run-job-toggle')
            self.wait('document.querySelector('+json.dumps(direct)+')')
        self.click(direct)

    def confirm_operation_start(self):
        """Start directly from the procedure, without executing a job."""
        self.open_operation_stage()
        self.click('.ew-stage-run-button[data-action="overview_start"]')
        self.wait("window.__eesNativeWorkV1.captureReference()?.run_id && document.querySelector('.ew-run-stage[data-open=true]')")
        assert not self.browser.evaluate("!!document.querySelector('#ees-work-dialog[open],#ees-work-start,#ees-start-factory')")

    def open_operation_details(self):
        self.open_operation_stage()
        self.click('[data-action="stage_details"]')
        self.wait_work_ready(selector='.ew-phase-overview')

    def select(self, selector, value):
        """Select an enabled Native option with keyboard input."""
        index=self.browser.evaluate('[...document.querySelector('+json.dumps(selector)+').options].filter(o=>!o.disabled).findIndex(o=>o.value==='+json.dumps(value)+')')
        assert index>=0,('Requested choice must be enabled',selector,value)
        self.click(selector)
        for kind in ('keyDown','keyUp'):self.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'Home','windowsVirtualKeyCode':36})
        for _ in range(index):
            for kind in ('keyDown','keyUp'):self.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'ArrowDown','windowsVirtualKeyCode':40})
        for kind in ('keyDown','keyUp'):self.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'Enter','windowsVirtualKeyCode':13})
        self.wait('document.querySelector('+json.dumps(selector)+')?.value==='+json.dumps(value))

    def return_to_native(self):
        """Enter the preserved Native workspace through the visible #63 control."""
        root = "document.querySelector('dialog[data-ees-workspace]>div')?.shadowRoot"
        self.wait(root + "?.querySelector('main[aria-busy=false] .bar')")
        self.click('[aria-label="기존 업무 화면으로 돌아가기"]', root=root)
        self.wait("!document.querySelector('dialog[data-ees-workspace]')")

    def navigate(self, path):
        before=self.browser.evaluate('performance.timeOrigin')
        target=self.base+path
        navigation=self.browser.call('Page.navigate',{'url':target})
        assert navigation.get('loaderId') and not navigation.get('errorText'),navigation
        deadline=time.monotonic()+12
        while True:
            observed=self.browser.evaluate('({ready:document.readyState,origin:performance.timeOrigin,url:location.href})')
            if observed['ready']=='complete' and observed['origin']!=before and observed['url']==target: break
            assert time.monotonic()<deadline,('Requested new document was not ready',observed)
            time.sleep(.05)
        frame=self.browser.call('Page.getFrameTree')['frameTree']['frame']
        assert frame['loaderId']==navigation['loaderId'],'Requested document loader has not committed'

    def wait_work_ready(self, *, workflow_id=None, run_id=None, attempt_id=None, selector=None, require_run=False):
        # Native chat and document/fonts can finish before Work state restoration.
        # Reading this public reference does not mutate UI or business state.
        expression='''(()=>{const p=document.querySelector('#ees-work-panel'),c=document.querySelector('#ees-work-content');
const e=SELECTOR?document.querySelector(SELECTOR):null;return {
loaded:!!p&&!p.hidden&&!!p.getClientRects().length&&!!c,
busy:p?.getAttribute('aria-busy')!=='false',loading:!!c?.querySelector('.ew-empty[role=status]'),
error:!!c?.querySelector('.ew-error[role=alert]'),reference:window.__eesNativeWorkV1?.captureReference()||{},
selector_visible:!SELECTOR||!!e?.getClientRects().length};})()'''.replace('SELECTOR',json.dumps(selector))
        expected={key:value for key,value in {'workflow_id':workflow_id,'run_id':run_id,'attempt_id':attempt_id}.items() if value is not None}
        deadline=time.monotonic()+15
        while True:
            observed=self.browser.evaluate(expression)
            if (observed['loaded'] and not observed['busy'] and not observed['loading'] and not observed['error']
                    and observed['selector_visible'] and (not require_run or observed['reference'].get('run_id'))
                    and all(observed['reference'].get(key)==value for key,value in expected.items())):
                return observed
            assert time.monotonic()<deadline,('Work panel did not settle',expected,observed)
            time.sleep(.05)

    def capture(self, name):
        if not self.browser: return
        # Persist the first transport failure before page CDP or shutdown can
        # obscure it. The central Native-chat gate inherits this same collector.
        details={'browser':self.browser.diagnostics()}
        if not self.browser.session:
            details['page_capture']='unavailable_no_attached_session'
        (self.out/(name+'.json')).write_text(json.dumps(details,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        if name=='failure':
            self.report['browser_diagnostics']=details['browser'];self.write_report()
        if not self.browser.session:return
        self.browser.evaluate('(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return true})()')
        png=self.browser.call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})['data']
        (self.out/(name+'.png')).write_bytes(base64.b64decode(png))
        details.update(self.browser.evaluate('''(()=>({path:location.pathname,ready:document.readyState,
fonts:document.fonts.status,body_flags:{...document.body.dataset},viewport:[innerWidth,innerHeight],active:(()=>{const e=document.activeElement;return e?{tag:e.tagName,id:e.id,text:e.textContent?.slice(0,100),html:e.outerHTML.slice(0,1000)}:null})(),
text:document.body.innerText.slice(0,16000),elements:[...document.querySelectorAll('#ees-work-entry,#ees-work-panel,#ees-work-designer,#chat-container,#chat-input,dialog')].map(e=>({id:e.id,tag:e.tagName,
rect:(()=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}})(),
font:getComputedStyle(e).fontFamily,display:getComputedStyle(e).display,overflow:getComputedStyle(e).overflow}))}))()'''))
        details['work_state']=self.browser.evaluate('''(()=>{const p=document.querySelector('#ees-work-panel'),c=document.querySelector('#ees-work-content'),t=document.querySelector('#ees-review-text');return {busy:p?.getAttribute('aria-busy'),loading:!!c?.querySelector('.ew-empty[role=status]'),reference:window.__eesNativeWorkV1?.captureReference(),review:t?{readOnly:t.readOnly,revision:t.dataset.reviewRevision,value:t.value}:null,open_history:[...document.querySelectorAll('.ew-history[open]')].map(e=>e.dataset.key),scroll:c?{top:c.scrollTop,height:c.clientHeight,total:c.scrollHeight,width:c.clientWidth,total_width:c.scrollWidth}:null};})()''')
        details['native_structure']=self.browser.evaluate("(()=>Object.fromEntries(['[data-ees-native-toolbar]','#message-input-container','#sidebar'].map(selector=>[selector,document.querySelector(selector)?.outerHTML.slice(0,20000)])))()")
        details['native_empty_headings']=self.browser.evaluate("[...document.querySelectorAll('#chat-container h1,#chat-container h2')].map(e=>({html:e.outerHTML,parent:e.parentElement?.outerHTML.slice(0,6000)}))")
        details['errors']=[{'method':event.get('method'),'details':event.get('params',{}).get('exceptionDetails',{}).get('exception',{}).get('description','')} for event in self.browser.events if event.get('method')=='Runtime.exceptionThrown']
        details['requests']=[{'path':event['params']['response']['url'].split(self.base)[-1].split('?')[0],'status':event['params']['response']['status']} for event in self.browser.events if event.get('method')=='Network.responseReceived' and '/api/ees-work/' in event['params']['response'].get('url','')]
        (self.out/(name+'.json')).write_text(json.dumps(details,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

    def setup(self, *, historical_fixture=False, keep_landing=False):
        self.launch(historical_fixture=historical_fixture)
        credentials={'name':'통합 검증 관리자','email':uuid4().hex+'@example.test','password':secrets.token_urlsafe(32)}
        session=self.api('/api/v1/auths/signup',credentials); assert session['role']=='admin'
        self.headers={'Authorization':'Bearer '+session['token']}
        initial = self.api('/api/ees-work/workspace')
        assert initial['runs'] == [], initial['runs']
        if historical_fixture:
            assert initial.get('confluence_guide') is False and not initial['workflows']
        else:
            assert [(item['id'], item['system_id']) for item in initial['workflows']] == [
                ('guide-confluence-documents', 'EMS')], initial['workflows']
            guide = self.api('/api/ees-work/workspace?workflow_id=guide-confluence-documents')['workflow']
            assert guide['name'] == 'Confluence 문서 확인 가이드' and guide['published_version'] == 1
            expected = {'guide-confluence-page', 'guide-confluence-children'}
            operations = self.api('/api/ees-work/operations')['api_catalog']['apis']
            assert len(operations) == 2 and {op['id'] for op in operations} == expected, operations
            assert all(op['method'] == 'GET' and op['service_id'] == 'confluence-readonly-pilot' for op in operations)
            jobs = [node for node in guide['published']['nodes'].values() if node['type'] == 'j']
            assert len(jobs) == 2 and {node['api_binding']['operation_id'] for node in jobs} == expected
            self.record('fresh Native installation with published Confluence guide', workflows=1,
                published_version=guide['published_version'], read_operations=len(operations), runs=0)
        self.api('/api/v1/users/user/settings/update',{'ui':{'language':'ko-KR','showChangelog':False,'models':['c3-synthetic-model']}})
        models = self.api('/api/models')
        self.record('Native model availability', models=[{'id': item.get('id'), 'direct': item.get('direct'),
            'owned_by': item.get('owned_by')} for item in models.get('data', [])])
        self.browser=ChromePipe(str(self.args.chrome.resolve()),str(self.work/'chrome'),font_wheel=self.args.wheel)
        self.browser.navigate('about:blank'); self.browser.call('Runtime.enable'); self.browser.call('Network.enable')
        self.browser.call('Emulation.setDeviceMetricsOverride',{'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
        self.session_script=self.browser.call('Page.addScriptToEvaluateOnNewDocument',{'source':
            'localStorage.setItem("token",'+json.dumps(session['token'])+');localStorage.setItem("locale","ko-KR");localStorage.setItem("version","0.11.3+ees.13");'})['identifier']
        self.navigate('/'); self.wait('!!document.querySelector("#ees-work-entry")&&!!document.querySelector("#chat-input")')
        self.wait('!document.querySelector("#ees-work-panel")?.innerText.includes("불러오는 중")')
        if not keep_landing:
            self.return_to_native()
        self.capture('pre-guide-installation' if historical_fixture else 'a0-confluence-guide')
        self.record('actual built Native render', viewport=[1920,1080])

    def run(self):
        self.setup(keep_landing=True)
        verify_workflow_map(self)
        verify_workspace_entry_points(self)
        # Detailed work authoring/runtime/UI assertions are deliberately kept
        # in one gate so screenshots always correspond to the tested wheel.
        integrated_flow(self)
        figma_delta_flow(self)
        self.browser.close()
        self.report['browser_cleanup_diagnostics']=self.browser.final_diagnostics
        self.browser=None
        self.stop_server()
        previous = ProductGate(argparse.Namespace(**{**vars(self.args), 'output': self.out/'previous-installation'}))
        try:
            previous.setup(historical_fixture=True)
            authored_trial_smoke(previous)
            authored_workflow_flow(previous)
            previous.report['status']='passed'; previous.write_report()
        except BaseException as error:
            previous.report.update(status='failed',failure={'type':type(error).__name__,'message':str(error)[:1200]})
            previous.write_report()
            if previous.browser:
                previous.capture('failure')
            raise
        finally:
            previous.close()
        self.record('Pre-guide installation upgraded with archived member evidence intact')
        self.report['status']='passed'; self.write_report()

    def close(self):
        if self.browser:
            self.browser.close()
            self.report['browser_cleanup_diagnostics']=self.browser.final_diagnostics
            self.write_report()
        self.stop_server(); self.client.close(); self.provider.close(); self.tmp.cleanup()


def authored_trial_diagnostic(g, fixture, native_id):
    """Failure-only diagnostic for this known, network-free synthetic source.

    Never runs against user code or credentials. The production trial remains
    failed; this separate process only explains its installed import boundary.
    """
    payload={'native_id':native_id,'worker_id':'synthetic_diagnostic_'+uuid4().hex,
        'code':fixture['draft']['code'],'function':fixture['draft']['function'],
        'base_url':fixture['connection']['base_url'],'token':fixture['connection']['token'],
        'inputs':fixture['inputs'],'actor':{'id':'synthetic-diagnostic','role':'admin',
            'name':'Synthetic diagnostic','email':'synthetic-diagnostic@example.test'}}
    script=r'''
import asyncio, importlib.util, json, os, pathlib, sys, traceback
protocol=os.dup(1)
with open(os.devnull,'wb') as sink:
    os.dup2(sink.fileno(),1); os.dup2(sink.fileno(),2)
payload=json.loads(sys.stdin.buffer.read(1024*1024))
secrets=[payload['token'],*os.environ.values()]
def redact(value):
    for secret in sorted(set(secrets),key=len,reverse=True):
        if len(secret)>=6: value=value.replace(secret,'[redacted]')
    return value
result={'status':'diagnostic_failed'}
try:
    path=pathlib.Path(sys.argv[1]);sys.path.insert(0,str(path.parent))
    spec=importlib.util.spec_from_file_location('synthetic_authored_worker',path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    outcome=asyncio.run(module.invoke(payload))
    result={'status':'diagnostic_completed','worker_status':outcome.get('status'),
        'error_code':outcome.get('error_code')}
except BaseException as error:
    cause=error.__cause__ or error
    result={'status':'diagnostic_exception','stage':getattr(error,'code',None),
        'exception_type':type(cause).__module__+'.'+type(cause).__name__,
        'message':redact(str(cause))[:1500],
        'frames':[{'file':pathlib.Path(frame.filename).name,'line':frame.lineno,'function':frame.name}
            for frame in traceback.extract_tb(cause.__traceback__)[-8:]]}
encoded=redact(json.dumps(result,ensure_ascii=False)).encode('utf-8')
if len(encoded)>8192: encoded=b'{"status":"diagnostic_too_large"}'
os.write(protocol,encoded);os.close(protocol)
'''
    with tempfile.TemporaryDirectory(prefix='authored-diagnostic-',dir=g.work) as temp:
        env={**g.environment,'TMPDIR':temp,'TMP':temp,'TEMP':temp}
        try:
            process=subprocess.run([sys.executable,'-c',script,str(g.program/'open_webui/ees_workflow_tool_worker.py')],
                input=json.dumps(payload).encode('utf-8'),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                cwd=g.work,env=env,timeout=35)
            evidence=json.loads(process.stdout) if len(process.stdout)<=8192 else {'status':'diagnostic_too_large'}
        except (subprocess.TimeoutExpired,ValueError):
            evidence={'status':'diagnostic_unavailable'}
    serialized=json.dumps(evidence,ensure_ascii=False)
    # Defense in depth at the artifact boundary, including inherited env keys.
    for secret in sorted(set([payload['token'],*env.values()]),key=len,reverse=True):
        if len(secret)>=6: serialized=serialized.replace(secret,'[redacted]')
    (g.out/'authored-worker-diagnostic.json').write_text(serialized+'\n',encoding='utf-8')
    g.record('Synthetic authored worker failure diagnostic',diagnostic=json.loads(serialized),production_trial_succeeded=False)


def authored_trial_smoke(g):
    """Actual CLI/API, Native settings and full installed worker imports.

    The shared source returns synthetic documents without network access.
    Unlike the unit fixture, no Native loader/binder import is substituted.
    """
    fixture_path=Path(__file__).resolve().parent/'fixtures/tools_phase2_contract.json'
    fixture=json.loads(fixture_path.read_text(encoding='utf-8'))
    token=fixture['connection']['token']

    def command(action, *, timeout=20, **fields):
        response=g.client.post('/api/ees-work/operations', headers=g.headers,
            json={'action':action,'request_id':uuid4().hex,**fields}, timeout=timeout)
        assert token not in response.text, 'Authored response exposed the synthetic credential'
        assert response.status_code==200, (action,response.status_code)
        value=response.json()
        assert value.get('ok') is True, (action,value.get('error',{}).get('code'))
        return value

    draft=command('tool_draft_save',expected_revision=0,draft=fixture['draft'])['tool_draft']
    connected=command('tool_draft_connection_save',tool_id=draft['id'],
        expected_revision=draft['revision'],expected_connection_revision=0,**fixture['connection'])['connection']
    assert connected['configured'] and connected['token_set'] and connected['native_id']
    trial=command('tool_draft_trial_start',timeout=AUTHORED_WORKER_WAIT_SECONDS,tool_id=draft['id'],
        expected_revision=draft['revision'],expected_connection_revision=connected['revision'],
        inputs=fixture['inputs'])['trial']
    if trial['status']!='succeeded':
        authored_trial_diagnostic(g,fixture,connected['native_id'])
    assert trial['status']=='succeeded', ('Authored worker trial',trial['status'],trial['errors'])
    assert trial['count']==2 and trial['completeness']=='complete'
    assert trial['fields_checked'] and trial['eligible_for_activation']
    assert trial['raw_result']==fixture['result']
    loaded=command('tool_draft_trial_get',tool_id=draft['id'],trial_id=trial['id'])['trial']
    assert loaded==trial, 'Authored trial did not round-trip through the real API'
    g.log.flush()
    assert token not in (g.work/'native-server.log').read_text(encoding='utf-8'), 'Authored server log exposed the synthetic credential'
    g.record('Authored trial through actual Native CLI and isolated worker',
        fixture_sha256=hashlib.sha256(fixture_path.read_bytes()).hexdigest(),
        count=trial['count'],fields_checked=trial['fields_checked'],duration_ms=trial['duration_ms'],
        full_native_imports=True,credential_exposed=False,fixture_external_io=False)


def authored_workflow_flow(g):
    """Published authored snapshot, real member credentials and whole-job judgment.

    All setup uses the installed HTTP APIs. Only the authored source's external
    result is synthetic; Native authentication, encrypted settings, workflow
    persistence and the isolated worker are the installed product. The member
    browser uses an actual Native-issued session as ProductGate.setup does.
    """
    fixture_path=Path(__file__).resolve().parent/'fixtures/tools_phase3_contract.json'
    fixture=json.loads(fixture_path.read_text(encoding='utf-8'))
    admin_headers=dict(g.headers)
    admin=g.api('/api/v1/auths/')
    member=g.api('/api/v1/auths/add',{'name':'합성 공동 진행 담당자',
        'email':'authored-'+uuid4().hex+'@example.test','password':secrets.token_urlsafe(32),'role':'user'})
    member_headers={'Authorization':'Bearer '+member['token']}
    member_pat='synthetic-authored-member-'+uuid4().hex
    private_values=(fixture['connection']['token'],member_pat)

    def command(action, *, workspace=False, headers=None, error=None, timeout=20, **fields):
        response=g.client.post('/api/ees-work/'+('workspace/command' if workspace else 'operations'),
            headers=headers or admin_headers,
            json={'action':action,'request_id':uuid4().hex,'expected_revision':0,**fields},timeout=timeout)
        assert all(value not in response.text for value in private_values), 'Authored work response exposed a credential'
        value=response.json()
        if error:
            assert value.get('ok') is False and value.get('error',{}).get('code')==error, (action,response.status_code,value)
        else:
            assert response.status_code==200 and value.get('ok') is True, (action,response.status_code,value)
        return value

    def state(run_id, headers=member_headers):
        value=g.api('/api/ees-work/workspace?run_id='+run_id,headers=headers)
        assert all(secret not in json.dumps(value,ensure_ascii=False) for secret in private_values)
        return value['run']

    def sealed_settings(actor_id, native_id):
        # Read the isolated real Native DB, never a reconstructed settings stub.
        with sqlite3.connect(g.work/'data/webui.db') as db:
            settings=json.loads(db.execute('SELECT settings FROM user WHERE id=?',(actor_id,)).fetchone()[0])
        sealed=settings['tools']['valves'][native_id]
        assert isinstance(sealed,str) and sealed
        assert all(secret not in sealed for secret in private_values), 'Native personal settings were not encrypted'
        return sealed

    group=g.api('/api/v1/groups/create',{'name':'합성 작성 도구 공동 진행','description':'Isolated full-product verification',
        'permissions':{'chat':{'valves':True}}})
    g.api('/api/v1/groups/id/'+group['id']+'/users/add',{'user_ids':[admin['id'],member['id']]})
    draft=command('tool_draft_save',expected_revision=0,draft=fixture['draft'])['tool_draft']
    connected=command('tool_draft_connection_save',tool_id=draft['id'],expected_revision=draft['revision'],
        expected_connection_revision=0,**fixture['connection'])['connection']
    assert connected['configured'] and connected['token_set']
    admin_sealed=sealed_settings(admin['id'],connected['native_id'])
    trial=command('tool_draft_trial_start',timeout=AUTHORED_WORKER_WAIT_SECONDS,tool_id=draft['id'],expected_revision=draft['revision'],
        expected_connection_revision=connected['revision'],inputs=fixture['inputs'])['trial']
    assert trial['status']=='succeeded' and trial['count']==3 and trial['eligible_for_activation'],trial
    assert trial['raw_result']==fixture['result']
    activated=command('tool_draft_use_set',tool_id=draft['id'],trial_id=trial['id'],expected_revision=draft['revision'],
        expected_connection_revision=connected['revision'],expected_use_revision=0,groups=[group['id']],evidence=fixture['evidence'])
    assert activated['use']['active_version']==1 and activated['use']['state']=='active'
    catalog=g.api('/api/ees-work/operations',headers=admin_headers)['shared_tools']
    shared=next(item for item in catalog if item['id']==draft['id'])
    assert shared['source']=='authored' and shared['version']==1 and shared['can_use'],shared
    assert shared['input_ui']==fixture['draft']['input_ui'] and shared['output_ui']==fixture['draft']['output_ui']

    # A saved, untested r2 must never supply code to a v1 workflow execution.
    changed=json.loads(json.dumps(fixture['draft']))
    changed['code']=changed['code'].replace('EMS 셋업 설계서','UNRELEASED DRAFT MUST NOT EXECUTE')
    edited=command('tool_draft_save',tool_id=draft['id'],expected_revision=draft['revision'],draft=changed)['tool_draft']
    assert edited['revision']==2 and edited['active_version']==1
    factory_id='authored-'+uuid4().hex[:12]
    command('save_factory',workspace=True,factory_id=factory_id,system_id='EMS',name='합성 작성 도구 공장',attributes={})
    command('save_access',workspace=True,principal_kind='group',principal_id=group['id'],system_id='EMS',
        factory_id=factory_id,roles=['manager','participant'])
    created=command('create_workflow',workspace=True,name=fixture['workflow']['name'],system_id='EMS')
    workflow_id=created['workflow_id']; definition=created['workflow']['draft']; root=next(iter(definition['nodes']))
    stage_id='authored-stage';job_id='authored-documents'
    definition['execution_scope']='factory'
    definition['nodes'][root]['children']=[stage_id]
    definition['nodes'][stage_id]={'id':stage_id,'type':'t','name':fixture['workflow']['stage'],
        'parent':root,'children':[job_id],'deps':[]}
    schema=shared['input_schema']['properties']['doc_types']
    bindings={'doc_types':{'input':'doc_types'}}
    definition['nodes'][job_id]={'id':job_id,'type':'j','name':fixture['workflow']['job'],'parent':stage_id,
        'children':[],'deps':[],'mode':'tool','shared_tool_id':draft['id'],'argument_bindings':bindings,
        'inputs':[{'id':'doc_types','name':fixture['draft']['input_ui']['doc_types']['label'],
            'question':fixture['draft']['input_ui']['doc_types']['question'],'type':'multi','scope':'run','required':True,
            'options':[{'value':value,'label':label} for value,label in fixture['draft']['input_ui']['doc_types']['option_labels'].items()],
            'default':[],'source':{'shared_tool_id':draft['id']},'authored_schema':schema}],
        'shared_tool_generated':{'shared_tool_id':draft['id'],'argument_bindings':bindings,
            'previous_result_block':'human_confirm','result_block':'human_confirm'},
        'human_confirmation':fixture['workflow']['human_confirmation'],'result_block':fixture['workflow']['result_block'],
        'completion':{'rule':fixture['workflow']['criteria']},
        'judgments':[{'id':'approved','label':'승인','status':'completed'},
            {'id':'conditional','label':'조건부 승인','status':'action_required'},
            {'id':'rejected','label':'미승인','status':'failed'}]}
    saved=command('save_draft',workspace=True,workflow_id=workflow_id,expected_revision=created['revision'],definition=definition)
    checked=command('validate_workflow',workspace=True,workflow_id=workflow_id,expected_revision=saved['revision'])
    assert checked['validation']['errors']==[],checked['validation']
    published=command('publish_workflow',workspace=True,workflow_id=workflow_id,expected_revision=saved['revision'])
    stored=g.api('/api/ees-work/workspace?workflow_id='+workflow_id,headers=admin_headers)['workflow']
    assert stored['published_version']==1
    assert stored['published']['nodes'][job_id]['shared_tool_id']==draft['id']
    assert all(key not in stored['published']['nodes'][job_id] for key in ('tool_reference','code','version','token'))
    started=command('start_run',workspace=True,workflow_id=workflow_id,expected_revision=published['revision'],
        factory_id=factory_id,inputs=fixture['inputs'])
    run_id=started['run']['id']
    shared_run=state(run_id)
    assert shared_run['factory_id']==factory_id and shared_run['workflow_id']==workflow_id
    assert shared_run['sharing']=={'group_ids':[]}
    assert shared_run['attempts']==[]
    command('execute_job',headers=member_headers,error='native_personal_connection_required',
        run_id=run_id,job_id=job_id,expected_revision=shared_run['revision'])
    assert state(run_id)['attempts']==[], 'Missing member PAT must not use the administrator credential or dispatch'
    # The ordinary current-user Native route retains chat.valves and ACL gates.
    g.api('/api/v1/tools/id/'+connected['native_id']+'/valves/user/update',{'PAT':member_pat},headers=member_headers)
    sealed_settings(member['id'],connected['native_id'])
    assert sealed_settings(admin['id'],connected['native_id'])==admin_sealed

    g.headers=member_headers
    g.browser.call('Page.removeScriptToEvaluateOnNewDocument',{'identifier':g.session_script})
    g.session_script=g.browser.call('Page.addScriptToEvaluateOnNewDocument',{'source':
        'localStorage.setItem("token",'+json.dumps(member['token'])+');localStorage.setItem("locale","ko-KR");'})['identifier']
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
    g.navigate('/');g.return_to_native();g.wait_work_ready()
    assert g.api('/api/v1/auths/')['id']==member['id']
    g.click('#ees-work-system-trigger');g.click('[data-action=choose_system][data-system-id=EMS]')
    g.wait_work_ready()
    g.click('#ees-work-site-trigger');g.click('[data-action=choose_factory][data-factory-id="'+factory_id+'"]')
    g.wait("document.querySelector('#ees-work-site-trigger')?.innerText.includes('합성 작성 도구 공장')")
    g.click('[data-action=workflow][data-workflow-id="'+workflow_id+'"]')
    published=g.wait_work_ready(workflow_id=workflow_id,selector='[data-action=active_runs]')
    assert not published['reference'].get('run_id'),published
    g.click('[data-action=active_runs]')
    g.click('#current-runs [data-action=open_run][data-run-id="'+run_id+'"]')
    g.wait_work_ready(run_id=run_id,selector='[data-authored-stage][data-stage-job="'+job_id+'"]')
    g.capture('tools-phase3-full-native-member-before-execution')
    g.click('[data-action=stage_execute][data-job-id="'+job_id+'"]')
    member_result_wait_seconds=g.wait_authored_result()
    executed=state(run_id);attempt=executed['attempts'][0]
    assert len(executed['attempts'])==1 and attempt['status']=='succeeded',executed['attempts']
    assert attempt['actor_id']==member['id'] and attempt['inputs']==fixture['inputs']
    pin=attempt['snapshot']['shared_tool']; result=attempt['result']
    assert pin['id']==draft['id'] and pin['source']=='authored' and pin['version']==1,pin
    assert pin['name']==fixture['draft']['name'] and pin['input_schema']==shared['input_schema']
    assert pin['input_ui']==fixture['draft']['input_ui'] and pin['output_ui']==fixture['draft']['output_ui']
    assert result['source']=='authored' and result['completeness']=='complete'
    assert [row['id'] for row in result['items']]==['row-1','row-2','row-3']
    assert [row['row'] for row in result['items']]==fixture['result']['documents']
    assert all(row['required'] is False for row in result['items'])
    assert executed['jobs'][job_id]['status']=='waiting_confirmation' and executed['jobs'][job_id]['decisions']==[]
    assert not g.browser.evaluate("!!document.querySelector('[data-authored-stage] [data-item-id],[data-action=confirm_list]')")
    assert g.browser.evaluate("document.querySelectorAll('[data-authored-result] .ew-authored-document').length")==3
    assert 'UNRELEASED DRAFT MUST NOT EXECUTE' not in json.dumps(executed,ensure_ascii=False)
    other_view=state(run_id,admin_headers)
    assert other_view['id']==run_id and other_view['jobs'][job_id]['status']=='waiting_confirmation'
    assert other_view['attempts'][0]['result'] is None and other_view['attempts'][0]['inputs']=={}
    g.capture('tools-phase3-full-native-member-result-awaits-judgment')
    g.click('[data-authored-stage][data-stage-job="'+job_id+'"] .ew-authored-note > summary')
    g.type('[data-authored-stage][data-stage-job="'+job_id+'"] [data-stage-note]',fixture['evidence'])
    g.click('[data-action=stage_verdict][data-job-id="'+job_id+'"]')
    assert g.browser.evaluate("[...document.querySelectorAll('#ees-stage-verdict-menu [data-action=stage_decide]')].map(e=>e.dataset.judgmentId)")==['approved','conditional','rejected']
    g.click('#ees-stage-verdict-menu [data-action=stage_decide][data-judgment-id=approved]')
    g.wait("!document.querySelector('#ees-stage-verdict-menu') && document.querySelector('[data-stage-job=\""+job_id+"\"] .ew-authored-approved')?.innerText==='승인'")
    confirmed=state(run_id); decisions=confirmed['jobs'][job_id]['decisions']
    assert confirmed['jobs'][job_id]['status']=='completed' and len(decisions)==1,confirmed['jobs'][job_id]
    assert decisions[0]['item_id']=='job' and decisions[0]['attempt_id']==attempt['id']
    assert decisions[0]['actor_id']==member['id'] and decisions[0]['verdict']=='completed'
    assert decisions[0]['note']==fixture['evidence']+'\n선택한 판정: 승인 (approved)'
    assert len(confirmed['attempts'])==1 and confirmed['attempts'][0]['result']==result
    assert confirmed['attempts'][0]['snapshot']['shared_tool']==pin
    assert state(run_id,admin_headers)['jobs'][job_id]['status']=='completed'
    assert all(secret not in g.browser.evaluate('document.body.innerText') for secret in private_values)
    g.capture('tools-phase3-full-native-whole-job-approved')
    g.log.flush()
    assert all(secret not in (g.work/'native-server.log').read_text(encoding='utf-8') for secret in private_values)
    g.record('Authored v1 through real Native member worker and whole-job judgment',
        member_result_wait_seconds=member_result_wait_seconds,
        fixture_sha256=hashlib.sha256(fixture_path.read_bytes()).hexdigest(),workflow_id=workflow_id,run_id=run_id,
        factory_id=factory_id,tool_version=pin['version'],saved_draft_revision=edited['revision'],
        actor_id=member['id'],count=len(result['items']),attempts=1,decision_items=['job'],
        native_personal_encryption=True,administrator_pat_unchanged=True,missing_member_pat_blocked=True,
        shared_progress=True,other_actor_evidence_hidden=True,full_native_imports=True,fixture_external_io=False)

    # Boot the unmodified shipped app on the very same Native and EES databases.
    # A historical start can never serve the assertions below.
    g.stop_server()
    g.launch()
    installed = g.api('/api/ees-work/workspace', headers=admin_headers)
    assert installed.get('confluence_guide') is True, installed
    assert {item['id'] for item in installed['workflows']} == {'guide-confluence-documents'}
    catalog = g.api('/api/ees-work/operations', headers=admin_headers)
    assert {item['id'] for item in catalog['api_catalog']['apis']} == {'guide-confluence-page','guide-confluence-children'}
    assert not any(catalog.get(key) for key in ('tool_drafts','shared_tools','native_functions','tool_import_sources','all_tools'))
    for action, extras in [('tool_draft_get', {'tool_id': draft['id']}),
                           ('tool_draft_connection_get', {'tool_id': draft['id']}),
                           ('tool_draft_save', {'draft': fixture['draft']})]:
        blocked = g.client.post('/api/ees-work/operations', headers=admin_headers,
            json={'action':action,'request_id':uuid4().hex,'expected_revision':0,**extras})
        assert 400 <= blocked.status_code < 500, (action,blocked.status_code)
        reply = blocked.json()
        assert reply.get('ok') is False and reply.get('error',{}).get('code') == 'tool_authoring_retired', (action,reply)
        assert 'tool_draft' not in reply and all(secret not in blocked.text for secret in private_values)
    restored = state(run_id)
    assert restored['jobs'][job_id]['decisions'] == confirmed['jobs'][job_id]['decisions']
    assert restored['attempts'][0]['snapshot']['shared_tool'] == pin
    assert restored['attempts'][0]['result'] == result
    assert state(run_id,admin_headers)['attempts'][0]['result'] is None
    assert sealed_settings(admin['id'],connected['native_id']) == admin_sealed
    g.record('Upgraded Native CLI keeps authorized historical evidence and rejects code-tool administration',
             run_id=run_id,tool_version=pin['version'],decisions=1,legacy_settings_visible=False)


def verify_workflow_map(g):
    """The same authenticated server must supply the launcher, graph and original workspace."""
    path = '/api/ees-work/workspace/graph'
    with httpx.Client(base_url=g.base) as anonymous:
        assert anonymous.get(path).status_code in (401, 403)
    result = g.client.get(path, headers=g.headers)
    assert result.status_code == 200 and 'no-store' in result.headers.get('cache-control', '')
    before = result.json()
    assert before['runs'] == [] and len(before['workflows']) == 1
    procedure = before['workflows'][0]
    assert (procedure['id'], procedure['version']) == ('guide-confluence-documents', 1)
    assert {api['id'] for api in before['apis']} == {'guide-confluence-page', 'guide-confluence-children'}
    assert 'api_binding' not in result.text and 'https://' not in result.text
    root = "document.querySelector('dialog[data-ees-workspace]>div')?.shadowRoot"
    # No launcher click. The authenticated root must land in the product.
    g.wait(root + "?.querySelectorAll('.vertex').length===2")

    def inside(selector):
        g.wait(root + ".querySelector(" + json.dumps(selector) + ")")
        g.click(selector, root=root)

    inside('.vertex[data-node^="proc:"]')
    inside('.mapDetail .actions button.primary')
    g.wait(root + ".querySelectorAll('.jobRow').length===2")
    inside('.jobRow')
    inside('.bookMeta .btn.light')
    g.wait(root + ".querySelector('.readerBody')")
    g.capture('a0-guide63')
    inside('.bookMeta .btn.light')
    inside('.flowMain')
    g.wait(root + ".querySelector('.usage .useCards button')")
    inside('[data-space=records]')
    g.wait(root + ".querySelector('.empty')")
    inside('.bar .icon:last-child')
    g.wait("!document.querySelector('dialog[data-ees-workspace]')")
    assert g.api(path) == before
    g.record('Default #63 map to GSOP to API usage and empty ledger, no execution or publication changes')


def verify_workspace_entry_points(g):
    g.click('#ees-work-entry [data-mode=author]')
    for name, listing in (('skills', '/api/v1/skills/list'), ('knowledge', '/api/v1/knowledge/search')):
        assert isinstance(g.api(listing)['items'], list), listing
        path = '/workspace/' + name
        ready = 'location.pathname === ' + json.dumps(path) + ' && document.querySelector("#workspace-container input")'
        g.click('#ees-work-entry [data-action=native_open][data-native-id=' + name + ']')
        g.wait(ready)
        g.navigate(path)
        g.wait(ready)
        g.click('#ees-work-entry [data-action=procedures]')
        g.wait("document.querySelector('[data-author-action=open][data-id=guide-confluence-documents]')")
    g.click('#ees-work-entry [data-action=tools]')
    for key in ('guide-confluence-page', 'guide-confluence-children'):
        g.wait("document.querySelector('[data-api-action=open][data-id=" + key + "]')?.checkVisibility()")
    g.click('#ees-work-entry [data-action=mode][data-mode=work]')
    g.wait("document.querySelector('.ew-work-home')")
    g.record('Skills and Knowledge list navigation and direct loads with shipped Confluence catalog visible')


def integrated_flow(gate):
    g=gate
    # Authoring and runtime actions use actual visible controls. One explicit
    # legacy job-input fixture below preserves the existing runtime-input gate.
    authoring_chat_draft='업무 절차를 작성하는 동안 보존할 대화 초안'
    purpose='합성 배포 자료와 변경 내용을 사람이 확인합니다.'
    g.type('#chat-input',authoring_chat_draft)
    g.open_initialized_author_list()
    g.click('[data-author-action="create"]')
    g.wait('!!document.querySelector("#ew-procedure-create")')
    g.type('#ew-procedure-create [name=name]','합성 배포 자료 확인')
    g.click('#ew-procedure-create .ew-procedure-description > summary')
    g.type('#ew-procedure-create [name=description]',purpose)
    g.click('[data-author-action="procedure_create"]')
    g.wait('!!document.querySelector("[data-author-action=tab][data-tab=content]")')
    # No blank record is created before the first task is saved. Saving the
    # last line must work without pressing Enter or adding another empty row.
    g.wait("document.querySelector('#ew-new-job')")
    assert not g.browser.evaluate('!!document.querySelector(\'[data-author-action="add_stage"]\')')
    assert all(item['name']!='합성 배포 자료 확인' for item in g.api('/api/ees-work/workspace')['workflows'])
    g.type('#ew-new-job','사람의 근거 확인')
    assert not g.browser.evaluate("!!document.querySelector('.ew-content-start-inputs')")
    g.click('[data-author-action="save"]')
    g.wait('document.querySelector("[data-author-status]")?.textContent.includes("저장됨")')
    g.capture('b3-saved-authoring')
    state=g.api('/api/ees-work/workspace')
    workflow=next(item for item in state['workflows'] if item['name']=='합성 배포 자료 확인')
    identifier=workflow['id']
    authored=g.api('/api/ees-work/workspace?workflow_id='+identifier)['workflow']
    assert authored['draft']['description']==purpose
    assert authored['revision']==1
    assert [item['name'] for item in authored['draft']['nodes'].values() if item['type']=='j']==['사람의 근거 확인']
    assert [item['name'] for item in authored['draft']['nodes'].values() if item['type']=='t']==['작업 순서']
    root=next(node for node in authored['draft']['nodes'].values() if node['type']=='p')
    assert not root.get('inputs')
    assert not authored['published_version']
    assert g.browser.evaluate('document.querySelector("#chat-input").innerText.trim()')==authoring_chat_draft
    g.record('physical authoring create and draft save',workflow_id=identifier,
        revision=authored['revision'],purpose_saved=True,chat_draft_preserved=True)
    # Runtime job forms intentionally list job.inputs, not root start inputs.
    # Existing job-local input definitions remain supported even though their
    # authoring control was retired. Declare the field through the real API
    # only as an isolated compatibility fixture; do not claim a UI edit for it.
    runtime_definition=json.loads(json.dumps(authored['draft']))
    legacy_job=next(node for node in runtime_definition['nodes'].values() if node['type']=='j')
    legacy_job['inputs']=[{'id':'evidence_note','name':'확인할 자료','scope':'run','type':'text','required':True}]
    prepared=g.api('/api/ees-work/workspace/command',{'action':'save_draft','workflow_id':identifier,
        'expected_revision':authored['revision'],'request_id':str(uuid4()),'definition':runtime_definition})
    g.record('explicit legacy job-input API fixture',workflow_id=identifier,job_id=legacy_job['id'],
        field_id='evidence_note',revision=prepared['revision'],ui_creation_claimed=False)
    g.click('[data-author-action="list"]')
    g.click('[data-author-action="open"][data-id="'+identifier+'"]')
    g.wait('document.querySelector("[data-author-status]")?.dataset.authorRevision === '+json.dumps(str(prepared['revision'])))
    g.click('.ew-procedure-menu>summary');g.click('[data-author-action="validate"]')
    g.wait('!!document.querySelector(".ew-author-validation")')
    checked=g.api('/api/ees-work/workspace?workflow_id='+identifier)['workflow']
    assert checked['validation']['revision']==checked['revision'] and not checked['validation']['errors']
    g.wait('document.querySelector(\'[data-author-action="publish"]\')?.disabled===false')
    assert g.browser.evaluate('!document.querySelector(\'[data-author-action="publish"]\').disabled')
    g.capture('figma-b23-publish-review')
    assert g.api('/api/ees-work/workspace?workflow_id='+identifier)['workflow']['published_version'] is None
    g.click('[data-author-action="publish"]')
    g.click('#ees-work-dialog [data-dialog-confirm]')
    # Publication can finish before the confirmation dialog's closing animation.
    g.wait('!document.querySelector("#ees-work-dialog") && document.querySelector("[data-author-status]")?.dataset.status === "published"')
    g.capture('publication-state-saved')
    g.click('[data-author-action="tab"][data-tab="history"]')
    g.wait('document.querySelector(".ew-author-history")?.innerText.includes("게시 v1")')
    published=g.api('/api/ees-work/workspace?workflow_id='+identifier)['workflow']
    assert published['published_version']==1
    assert published['published']['description']==purpose
    assert g.browser.evaluate('document.querySelector("#chat-input").innerText.trim()')==authoring_chat_draft
    g.capture('b2-published')
    g.record('physical validate and publish with legacy job-input fixture',workflow_id=identifier,version=1)
    g.click('[data-action="mode"][data-mode="work"]')
    g.click('[data-action="workflow"][data-workflow-id="'+identifier+'"]')
    g.confirm_operation_start()
    run_id=g.wait_work_ready(workflow_id=identifier,require_run=True,selector='.ew-run-stage[data-open=true] .ew-run-job')['reference']['run_id']
    run=g.api('/api/ees-work/workspace?run_id='+run_id)['run']
    assert run['workflow_id']==identifier
    assert not run['inputs']
    job_id=next(key for key,node in run['definition']['nodes'].items() if node['type']=='j')
    g.open_stage_job(job_id)
    g.type('#ees-work-inputs [name="evidence_note"]','개발용 합성 근거 v1')
    g.click('[data-action="save_inputs"]')
    g.wait('!document.querySelector(\'[data-action="save_inputs"]\')?.disabled')
    saved=g.api('/api/ees-work/workspace?run_id='+run_id)['run']
    assert saved['inputs']['evidence_note']=='개발용 합성 근거 v1'
    assert saved['jobs'][job_id]['status']!='completed'
    g.capture('a1-input-saved-not-complete')
    q1_native_geometry(g,'figma-q1-1366x768-human-action',require_action=True)
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
    g.click('[data-action="confirm"]')
    g.wait("document.activeElement?.id === 'ees-work-dialog-body'")
    g.browser.call('Input.dispatchKeyEvent',{'type':'keyDown','key':'Escape','windowsVirtualKeyCode':27})
    g.browser.call('Input.dispatchKeyEvent',{'type':'keyUp','key':'Escape','windowsVirtualKeyCode':27})
    assert g.api('/api/ees-work/workspace?run_id='+run_id)['run']['jobs'][job_id]['status']!='completed'
    g.click('[data-action="confirm"]');g.click('#ees-work-dialog [data-dialog-confirm]')
    g.wait('!!document.querySelector("#ees-work-panel .ew-status[data-status=completed]")')
    complete=g.api('/api/ees-work/workspace?run_id='+run_id)['run']
    assert complete['jobs'][job_id]['status']=='completed',complete['jobs'][job_id]
    assert len(complete['attempts'])==1
    g.capture('a1-human-complete')
    g.record('run input save cancel confirmation and actual completion',run_id=run_id,attempts=1,version=complete['version'])
    # Native text entry/send is physical; runtime input saving and completion
    # HTTP calls are not injected. The earlier save_draft fixture only prepared
    # a legacy job-local field definition; model HTTP content is synthetic.
    question='개발용 합성 대화 저장 확인'
    g.type('#chat-input',question)
    g.click('#send-message-button')
    g.wait('location.pathname.startsWith("/c/")&&document.querySelector("#chat-container")?.innerText.includes("합성 모델 응답")',20000)
    chat_id=g.browser.evaluate('location.pathname.split("/").at(-1)')
    chat=g.completed_chat(chat_id,2)
    messages=list(chat['history']['messages'].values())
    assert len([item for item in messages if item.get('role')=='user' and item.get('content')==question])==1
    assert len([item for item in messages if item.get('role')=='assistant' and '합성 모델 응답' in str(item.get('content'))])==1
    g.capture('native-chat-saved')
    g.navigate('/c/'+chat_id);g.wait('document.querySelector("#chat-container")?.innerText.includes("合成")'.replace('合成','합성 모델 응답'))
    assert g.api('/api/v1/chats/'+chat_id)['chat']['history']==chat['history']
    g.record('Native physical send and storage reload',saved_messages=len(messages),chat_id=chat_id,model_boundary='loopback synthetic HTTP only')
    chat = native_attachment_flow(g, chat_id)
    q1_native_geometry(g,'figma-q1-1366x768-native-chat',require_messages=True)
    work_centered_chat_roundtrip(g,chat_id)
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1100,'height':800,'deviceScaleFactor':1,'mobile':False})
    g.capture('native-narrow')
    assert g.browser.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'horizontal document overflow'
    g.browser.call('Emulation.setEmulatedMedia',{'features':[{'name':'prefers-reduced-motion','value':'reduce'}]})
    assert g.browser.evaluate("matchMedia('(prefers-reduced-motion:reduce)').matches")
    assert g.browser.evaluate("[...document.querySelectorAll('#ees-work-entry *,#ees-work-panel *')].every(e=>{const s=getComputedStyle(e);return s.animationName==='none'||s.animationDuration.split(',').every(v=>parseFloat(v)<=0.001)})"), 'work UI must respect reduced motion'
    g.capture('native-reduced-motion')
    g.stop_server();g.launch()
    assert g.api('/api/ees-work/workspace?run_id='+run_id)['run']['attempts']==complete['attempts']
    assert g.api('/api/v1/chats/'+chat_id)['chat']['history']==chat['history']
    g.record('Native and work restart persistence',chat_preserved=True,attempts_preserved=True)


def work_centered_chat_roundtrip(g,chat_id):
    """Operate the installed shell after a real attachment and saved conversation."""
    draft='업무 폭을 바꿔도 전송되지 않을 개인 첨부 후속 질문'
    def state(name):
        g.wait("document.querySelector('[data-ees-source-shell]')?.dataset.eesChatState==="+json.dumps(name))
    def resize(width,height):
        g.browser.call('Emulation.setDeviceMetricsOverride',{'width':width,'height':height,'deviceScaleFactor':1,'mobile':False})
        g.wait(f'innerWidth==={width} && innerHeight==={height}')
    initial=g.api('/api/v1/chats/'+chat_id)['chat']['history']
    state('docked')
    g.type('#chat-input',draft)
    g.wait("window.__eesNativeDraftV1.read()?.prompt?.includes("+json.dumps(draft)+")")
    # Keep live DOM handles in the page. CDP only needs subsequent identity checks.
    g.browser.evaluate("void (window.__workCenteredQA={composer:document.querySelector('#chat-input'),work:document.querySelector('#ees-work-panel'),draft:window.__eesNativeDraftV1.read()})")
    def kept():
        assert g.browser.evaluate("document.querySelectorAll('#chat-input.ProseMirror').length===1 && document.querySelector('#chat-input')===window.__workCenteredQA.composer && document.querySelector('#ees-work-panel')===window.__workCenteredQA.work")
        assert g.browser.evaluate("JSON.stringify(window.__eesNativeDraftV1.read())===JSON.stringify(window.__workCenteredQA.draft)")
        assert g.browser.evaluate('location.pathname')=='/c/'+chat_id
    g.click('[data-ees-chat-close]');state('closed');kept()
    g.click('[data-ees-chat-toggle]');state('docked');kept()
    g.click('[data-ees-chat-focus]');state('expanded');kept()
    g.wait("document.querySelector('[data-ees-work-surface]').getBoundingClientRect().width<1")
    g.click('[data-ees-chat-focus]');state('docked');kept()
    g.capture('work-centered-1366-chat-docked')
    resize(480,768);state('closed');kept()
    g.wait("document.querySelector('[data-ees-work-surface]').getBoundingClientRect().width>400")
    g.capture('work-centered-480-work')
    g.click('[data-ees-chat-toggle]');state('overlay')
    g.wait("document.querySelector('[data-ees-chat-surface]').contains(document.activeElement)")
    kept()
    g.capture('work-centered-480-native-chat-overlay')
    for kind in ('keyDown','keyUp'):
        g.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'Escape','code':'Escape','windowsVirtualKeyCode':27,'nativeVirtualKeyCode':27})
    state('closed')
    g.wait("document.activeElement?.matches('[data-ees-chat-toggle]')")
    kept()
    assert g.api('/api/v1/chats/'+chat_id)['chat']['history']==initial
    resize(1920,1080)
    g.wait("document.querySelector('#sidebar').getBoundingClientRect().width===256")
    if g.browser.evaluate("document.querySelector('[data-ees-source-shell]').dataset.eesChatState==='closed'"):
        g.click('[data-ees-chat-toggle]')
    state('docked');kept()
    g.capture('work-centered-1920-chat-docked')
    g.record('Real retained Native composer, draft and saved attachment through dock, expand and modal chat',
             saved_chat_id=chat_id,one_composer=True,saved_history_unchanged=True,viewport_widths=[1366,480,1920])


def q1_native_geometry(g, name, *, require_action=False, require_messages=False):
    """Read the actual Native layout at the supported 768-pixel height."""
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1366,'height':768,'deviceScaleFactor':1,'mobile':False})
    g.wait('document.querySelector("#sidebar[data-ees-source-sidebar][data-compact=true]") && Math.abs(document.querySelector("#sidebar").getBoundingClientRect().width-56)<1')
    stable=g.browser.evaluate('''new Promise(resolve=>{let last='',same=0;const end=performance.now()+3000;
function check(){const elements=['#sidebar','[data-ees-work-surface]','[data-ees-chat-surface]'].map(s=>document.querySelector(s));
const key=JSON.stringify(elements.map(e=>{const r=e?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height]:null;}));
same=key===last?same+1:0;last=key;if(same>=3&&elements.every(Boolean))return resolve(true);
if(performance.now()>end)return resolve(false);requestAnimationFrame(check);}check();})''')
    assert stable,'Native layout did not settle after viewport change'
    geometry=g.browser.evaluate('''(()=>{const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};
return {viewport:[innerWidth,innerHeight],document_width:document.documentElement.scrollWidth,
sidebar:rect(document.querySelector('#sidebar')),panel:rect(document.querySelector('[data-ees-work-surface]')),
chat:rect(document.querySelector('[data-ees-chat-surface]')),action:rect(document.querySelector('#ees-work-panel>.ew-job-actions')),
messages:[...document.querySelectorAll('.message-listitem')].filter(e=>e.getClientRects().length).map(rect)};})()''')
    (g.out/(name+'-geometry.json')).write_text(json.dumps(geometry,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    assert geometry['document_width']<=1367,geometry
    assert abs(geometry['sidebar']['width']-56)<1,geometry
    assert abs(geometry['panel']['width']-830)<1 and abs(geometry['chat']['width']-480)<1,geometry
    assert abs(geometry['sidebar']['right']-geometry['panel']['x'])<1,geometry
    assert abs(geometry['panel']['right']-geometry['chat']['x'])<1 and abs(geometry['chat']['right']-1366)<1,geometry
    if require_action:
        action=geometry['action'];assert action and action['height']>0 and action['y']>=0 and action['bottom']<=769,geometry
    if require_messages:
        assert geometry['messages'],geometry
        assert all(item['x']>=geometry['chat']['x']-1 and item['right']<=geometry['chat']['right']+1
                   for item in geometry['messages']),geometry
    g.capture(name)
    g.record('Q1 actual Native layout at 1366x768',action_bar_visible=require_action,
        message_width_checked=require_messages,geometry=geometry)


def native_attachment_flow(g, chat_id):
    """Physical Native chooser/send, then read-only file and chat verification."""
    sample=g.out/'synthetic-native-upload.txt'
    content='Synthetic attachment for isolated Native upload verification. No company data.\n'
    sample.write_text(content,encoding='utf-8')
    g.browser.call('Page.setInterceptFileChooserDialog',{'enabled':True})
    g.browser.events.clear()
    g.click('#input-menu-button')
    g.click('button,[role="menuitem"],a','파일 업로드')
    deadline=time.monotonic()+10
    chooser=next((e for e in g.browser.events if e.get('method')=='Page.fileChooserOpened'),None)
    while chooser is None:
        g.browser.events.append(g.browser.receive(deadline))
        chooser=next((e for e in g.browser.events if e.get('method')=='Page.fileChooserOpened'),None)
    assert chooser['params']['mode']=='selectMultiple'
    g.browser.call('DOM.setFileInputFiles',{'backendNodeId':chooser['params']['backendNodeId'],'files':[str(sample)]})
    g.wait('document.querySelector("#message-input-container")?.innerText.includes("synthetic-native-upload.txt")')
    deadline=time.monotonic()+15;upload=None
    while upload is None:
        posts={e['params']['requestId'] for e in g.browser.events if e.get('method')=='Network.requestWillBeSent'
            and e['params']['request'].get('method')=='POST' and '/api/v1/files/' in e['params']['request'].get('url','')}
        completed={e['params']['requestId'] for e in g.browser.events if e.get('method')=='Network.loadingFinished'}
        upload=next((e['params'] for e in g.browser.events if e.get('method')=='Network.responseReceived' and e['params']['requestId'] in posts&completed),None)
        if upload is None:g.browser.events.append(g.browser.receive(deadline))
    assert upload['response']['status']==200
    uploaded=json.loads(g.browser.call('Network.getResponseBody',{'requestId':upload['requestId']})['body'])
    deadline=time.monotonic()+15
    status=g.api('/api/v1/files/'+uploaded['id']+'/process/status')['status']
    while status not in ('completed','failed') and time.monotonic()<deadline:
        time.sleep(0.25);status=g.api('/api/v1/files/'+uploaded['id']+'/process/status')['status']
    if status!='completed':
        file_state=g.api('/api/v1/files/'+uploaded['id'])
        g.record('Native attachment processing failure',status=status,file_state=file_state,
                 provider_calls=g.provider.calls)
        log=(g.work/'native-server.log').read_text(encoding='utf-8',errors='replace')[-24000:]
        for secret in (g.environment['WEBUI_SECRET_KEY'],g.headers.get('Authorization','')):
            if secret:log=log.replace(secret,'[synthetic credential redacted]')
        (g.out/'attachment-processing-failure.log').write_text(log,encoding='utf-8')
    assert status=='completed',status
    assert content.strip() in g.api('/api/v1/files/'+uploaded['id']+'/data/content')['content']
    g.capture('native-file-upload')
    g.browser.call('Page.setInterceptFileChooserDialog',{'enabled':False})
    question='이 합성 첨부 파일을 확인해 줘.'
    answer='합성 첨부 응답: Native 파일과 대화 저장 확인'
    g.provider.native_content=answer
    g.browser.events.clear();g.type('#chat-input',question);g.click('#send-message-button')
    g.wait('document.querySelector("#chat-container")?.innerText.includes('+json.dumps(answer)+')',20000)
    chat=g.completed_chat(chat_id,4)
    matches=[m for m in chat['history']['messages'].values() if m.get('role')=='user' and m.get('content')==question]
    assert len(matches)==1
    files=matches[0].get('files',[])
    assert any(f.get('id')==uploaded['id'] or f.get('file',{}).get('id')==uploaded['id'] for f in files)
    g.capture('native-attachment-saved')
    g.navigate('/c/'+chat_id)
    g.wait('document.querySelector("#chat-container")?.innerText.includes('+json.dumps(answer)+')&&document.querySelector("#chat-container")?.innerText.includes("synthetic-native-upload.txt")')
    assert g.api('/api/v1/chats/'+chat_id)['chat']['history']==chat['history']
    g.capture('native-attachment-restored')
    g.record('Native attachment chooser upload process send reload',file_id=uploaded['id'],chat_id=chat_id,
        model_boundary='Only model response and embedding vectors are loopback synthesis')
    return chat



def figma_delta_flow(g):
    """Reconstructed actual-product delta gate; all tested actions use real input.

    API writes prepare isolated fixtures only. API registration, Native chat,
    permissions, storage, history and dispatch are the actual packaged product.
    This new source must be rerun; lost prior screenshots are not recreated.
    """
    def command(action, revision=0, **body):
        return g.api('/api/ees-work/workspace/command',
            {'action':action,'expected_revision':revision,'request_id':uuid4().hex,**body})

    def run_state(): return g.api('/api/ees-work/workspace?run_id='+run_id)['run']

    def settle_server(predicate, message):
        deadline=time.monotonic()+15
        while True:
            value=run_state()
            # This scenario reads its own evidence. If a write lands between
            # the access check and the run snapshot, the new attempt is shown
            # without its private payload. Wait for the next authorized read,
            # never re-execute or relax the result assertions below.
            if predicate(value) and not any(a.get('evidence_access') for a in value['attempts']):
                return value
            assert time.monotonic()<deadline,message
            time.sleep(.05)

    def select_execution_model():
        selector='#ees-work-execution-model';g.wait('!!document.querySelector('+json.dumps(selector)+')')
        index=g.browser.evaluate('[...document.querySelector('+json.dumps(selector)+').options].findIndex(o=>o.value==="c3-synthetic-model")')
        assert index>=0,'Synthetic execution model must be an actual authorized choice'
        g.click(selector)
        for kind in ('keyDown','keyUp'):g.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'Home','windowsVirtualKeyCode':36})
        for _ in range(index):
            for kind in ('keyDown','keyUp'):g.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'ArrowDown','windowsVirtualKeyCode':40})
        for kind in ('keyDown','keyUp'):g.browser.call('Input.dispatchKeyEvent',{'type':kind,'key':'Enter','windowsVirtualKeyCode':13})
        g.wait('document.querySelector('+json.dumps(selector)+')?.value==="c3-synthetic-model"')

    def assets(name, expected):
        expression='''(()=>[...document.querySelectorAll('[data-ees-work] img.ew-icon')].filter(e=>e.getClientRects().length).map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {file:(e.currentSrc||e.src).split('/').at(-1).split('?')[0],src:e.getAttribute('src'),currentSrc:e.currentSrc,complete:e.complete,loaded:e.complete&&e.naturalWidth>0,natural:[e.naturalWidth,e.naturalHeight],layout:[parseFloat(s.width),parseFloat(s.height)],rect:[r.x,r.y,r.width,r.height],animation:s.animationName};}))()'''
        evidence={'before':g.browser.evaluate(expression),'expected':expected,'scope':'Actual packaged Native product','status':'checking'}
        try:
            g.wait("[...document.querySelectorAll('[data-ees-work] img.ew-icon')].filter(e=>e.getClientRects().length).every(e=>e.complete&&e.naturalWidth>0)")
            observed=g.browser.evaluate(expression)
            for filename,size in expected.items():
                matches=[item for item in observed if item['file']==filename]
                assert matches,('Figma asset slot absent',name,filename)
                assert all(item['loaded'] and item['natural']==[size,size] and item['layout']==[size,size] for item in matches),(name,filename,matches)
            evidence['status']='passed'
        except Exception as error:
            evidence.update(status='failed',error=type(error).__name__+': '+str(error));raise
        finally:
            try:evidence['assets']=g.browser.evaluate(expression)
            except Exception as error:evidence['capture_error']=type(error).__name__+': '+str(error)
            (g.out/(name+'-geometry.json')).write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

    parent_handler=g.provider.server.RequestHandlerClass
    history={'enabled':False,'reference':None,'attempt':None,'question':None,'calls':[],'results':[],'errors':[],'routes':[]}
    config_tree=ast.parse((g.program/'open_webui/config.py').read_text(encoding='utf-8'))
    query_template=next(ast.literal_eval(node.value) for node in config_tree.body if isinstance(node,ast.Assign)
        and any(isinstance(target,ast.Name) and target.id=='DEFAULT_QUERY_GENERATION_PROMPT_TEMPLATE' for target in node.targets))
    assert isinstance(query_template,str) and '{{CURRENT_DATE}}' in query_template and '{{MESSAGES:END:6}}' in query_template
    issue_path="/figma/issues"
    issue_reads=[]

    def save_history_evidence():
        value={key:history[key] for key in ('reference','calls','results','errors','routes')}
        value.update(scope='Actual Native dispatch and storage; synthetic external model',query_template_sha256=hashlib.sha256(query_template.encode()).hexdigest())
        (g.out/'figma-s2-native-historical-tool.json').write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

    def historical_result(value):
        if isinstance(value,str):
            try:return historical_result(json.loads(value))
            except (ValueError,TypeError):return None
        if isinstance(value,dict):
            if value.get('ok') is True and isinstance(value.get('historical'),dict):return value
            for item in value.values():
                if found:=historical_result(item):return found
        if isinstance(value,list):
            for item in value:
                if found:=historical_result(item):return found
        return None

    def historical_reply(payload):
        messages=payload['messages'];prefix=WORK_REFERENCE_PREFIX
        references=[json.JSONDecoder().raw_decode(item['content'][len(prefix):])[0] for item in messages
            if item.get('role')=='system' and isinstance(item.get('content'),str) and item['content'].startswith(prefix)]
        assert references,'Actual Native historical model reference missing'
        observed=references[-1]
        for key in ('workflow_id','run_id','job_id','attempt_id','version','result_revision','context_id'):
            assert observed[key]==history['reference'][key],(key,observed)
        assert observed['reference_kind']=='historical' and observed['read_only'] is True
        last_user=max(i for i,item in enumerate(messages) if item['role']=='user')
        results=[item for item in messages[last_user+1:] if item['role']=='tool']
        if results:
            result=historical_result(results);assert result,('Native historical projection missing',results)
            assert set(result)=={'ok','work_context','historical'}
            attempt=result['historical']['attempt']
            assert attempt['id']==history['attempt']['id'] and attempt['inputs']['project']=='EESEMS'
            assert attempt['result']==history['attempt']['result']
            assert 'AFTER-SYNTHETIC' not in json.dumps(result,ensure_ascii=False)
            history['results'].append(result)
            return {'role':'assistant','content':'당시 조회 근거 EESEMS 확인 완료 · 현재 설정은 사용하지 않았습니다.'},'stop'
        names=[item['function']['name'] for item in payload.get('tools',[]) if item.get('type')=='function']
        names=[name for name in names if name=='ees_workflow_view' or name.endswith('__ees_workflow_view')]
        assert len(names)==1,('Actual registered Native read tool missing',names)
        arguments={'workflow_id':observed['workflow_id'],'run_id':observed['run_id']}
        history['calls'].append({'function':names[0],'reference':observed,'arguments':arguments})
        return {'role':'assistant','content':None,'tool_calls':[{'id':'call_'+uuid4().hex,'type':'function',
            'function':{'name':names[0],'arguments':json.dumps(arguments)}}]},'tool_calls'

    class ReportHandler(parent_handler):
        def do_GET(self):
            if self.path.split('?',1)[0] == issue_path:
                # Verify the actual connection encoded the saved workflow value.
                if self.path != issue_path+'?project=EESEMS':
                    return self.answer({'error':'Fixture input mismatch'},400)
                if g.provider.fail_next:
                    g.provider.fail_next=False
                    return self.answer({'error':'Synthetic service temporarily unavailable'},503)
                return self.answer({'issues':[{'key':'EESEMS-1','summary':'합성 이슈'},
                    {'key':'EESEMS-2','summary':'추가 합성 이슈'}]})
            return super().do_GET()

        def do_POST(self):
            self.report_context=None;self.retrieval_query=False
            if self.path=='/v1/chat/completions':
                raw=self.rfile.read(int(self.headers['Content-Length']));self.rfile=io.BytesIO(raw);payload=json.loads(raw)
                if history['enabled']:
                    route=historical_request_route(payload,history['question'],query_template);history['routes'].append(route)
                    if route['kind']=='native_retrieval_query':
                        self.retrieval_query=True;route['synthetic_queries']=['EESEMS 합성 첨부 검증'];save_history_evidence()
                        return super().do_POST()
                    try:
                        assert route['kind']=='historical_main',('Unclassified Native model request',route)
                        message,reason=historical_reply(payload)
                    except Exception as error:
                        history['errors'].append(type(error).__name__+': '+str(error));save_history_evidence()
                        return self.answer({'error':'Synthetic historical model contract assertion failed'},500)
                    save_history_evidence();identifier='historical-'+uuid4().hex
                    if payload.get('stream'):
                        self.send_response(200);self.send_header('Content-Type','text/event-stream');self.send_header('Cache-Control','no-cache');self.end_headers()
                        if message.get('tool_calls'):message['tool_calls']=[{'index':i,**item} for i,item in enumerate(message['tool_calls'])]
                        for delta,finish in ((message,None),({},reason)):
                            chunk={'id':identifier,'object':'chat.completion.chunk','created':int(time.time()),'model':payload['model'],
                                'choices':[{'index':0,'delta':delta,'finish_reason':finish}]}
                            self.wfile.write(('data: '+json.dumps(chunk,ensure_ascii=False)+'\n\n').encode());self.wfile.flush()
                        self.wfile.write(b'data: [DONE]\n\n');self.wfile.flush();return
                    return self.answer({'id':identifier,'object':'chat.completion','created':int(time.time()),'model':payload['model'],
                        'choices':[{'index':0,'message':message,'finish_reason':reason}],'usage':{'prompt_tokens':1,'completion_tokens':1,'total_tokens':2}})
                text=next((item.get('content') for item in reversed(payload.get('messages',[])) if item.get('role')=='user'),'')
                try:context=json.loads(text).get('context')
                except (ValueError,TypeError,AttributeError):context=None
                if isinstance(context,dict) and context.get('kind')=='report':self.report_context=context
            return super().do_POST()

        def answer(self,value,code=200):
            if self.path.split('?',1)[0]==issue_path:
                issue_reads.append({'target':self.path,'status':code})
            if isinstance(value,dict) and value.get('object')=='chat.completion':
                if getattr(self,'retrieval_query',False):value['choices'][0]['message']['content']=json.dumps({'queries':['EESEMS 합성 첨부 검증']},ensure_ascii=False)
                if getattr(self,'report_context',None):value['choices'][0]['message']['content']=json.dumps({'context':self.report_context,'proposal':'합성 AI 검토 원문: 실제 송부하지 않은 결과 초안입니다.'},ensure_ascii=False)
            return super().answer(value,code)

    g.provider.server.RequestHandlerClass=ReportHandler
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
    g.browser.call('Emulation.setEmulatedMedia',{'features':[{'name':'prefers-reduced-motion','value':'no-preference'}]})
    g.navigate('/');g.return_to_native();g.wait_work_ready();g.click('[data-action="mode"][data-mode="work"]')
    # Prior product gates can leave a selected shared procedure. Work mode
    # now returns to that overview instead of forcing a personal empty list.
    g.wait_work_ready()
    assert not g.browser.evaluate("!!document.querySelector('[data-action=my_work],.ew-my-work-empty,.ew-todo')"), 'Retired personal queue is visible'
    g.capture('system-work-return')
    def api_command(action, **fields):
        return g.api('/api/ees-work/operations',{'action':action,'expected_revision':0,'request_id':uuid4().hex,**fields})

    service=api_command('api_service_save',service={'name':'합성 변경 조회 서비스'})['service']
    operation=api_command('api_save',api={'service_id':service['id'],'name':'변경 목록 조회',
        'purpose':'선택한 프로젝트의 변경 내용을 확인합니다.','method':'GET','url':g.provider.base+issue_path,
        'inputs':[{'name':'project','in':'query','type':'string','required':True,'label':'프로젝트'}],
        'result_path':'issues','fields':[{'path':'key','label':'번호','type':'string'},
            {'path':'summary','label':'제목','type':'string'}],
        'example':{'issues':[{'key':'EXAMPLE','summary':'명세 예시'}]}})['api']
    # Both the registered service identity and allowed target belong to the real
    # packaged server. Restart to apply its deployment configuration.
    registry=json.loads(g.environment.get('EES_WORK_API_SERVICES','{}'))
    registry[service['id']]={'base_url':g.provider.base+issue_path}
    g.environment['EES_WORK_API_SERVICES']=json.dumps(registry)
    g.stop_server();g.launch()
    actor=g.api('/api/v1/auths/')['id'];status=g.api('/api/v1/ees/assets/work-tool/status')
    assert status['source_sha256']==hashlib.sha256((g.program/'open_webui/ees_workflow_tool.py').read_bytes()).hexdigest()
    setup=g.api('/api/v1/ees/assets/work-tool/setup',{'source_sha256':status['source_sha256'],'expected_token':status['expected_token'],
        'confirmation':'register_readonly_work_tool','access_grants':[{'principal_type':'user','principal_id':actor,'permission':'read'}]})
    assert setup['state']=='ready'
    made=command('create_workflow',name='합성 변경 화면 검수',system_id='EMS',mode='on_demand')
    workflow_id=made['workflow_id'];definition=made['workflow']['draft'];root=next(iter(definition['nodes']))
    anchor=(datetime.now(timezone.utc)+timedelta(days=2)).replace(hour=9,minute=0,second=0,microsecond=0,tzinfo=None).isoformat(timespec='minutes')
    definition['schedule']={'frequency':'daily','interval':1,'timezone':'UTC','anchor':anchor,'name_template':'{date} 합성 회차',
        'opening':'after_previous_closed','closing':'after_last_stage','non_working_days':'notify_no_shift',
        'stage_deadlines':{'qa-stage':{'offset_days':-1}},'catch_up':'miss'}
    definition['nodes'][root]['children']=['qa-stage']
    definition['nodes']['qa-stage']={'id':'qa-stage','type':'t','name':'합성 조회와 검토','parent':root,'children':['qa-list','qa-report'],'deps':[]}
    definition['nodes']['qa-list']={'id':'qa-list','type':'j','name':'합성 Jira 목록 확정','parent':'qa-stage','children':[],'deps':[],
        'mode':'tool','result_block':'list_confirm','human_confirmation':True,
        'inputs':[{'id':'project','name':'조회 프로젝트','type':'text','scope':'workflow','required':True}],
        'api_binding':{'operation_id':operation['id'],'version':operation['version'],
            'inputs':{'project':{'input':'project'}},'outputs':['key','summary']},
        'instructions':'등록한 조회 API에서 프로젝트 변경 목록을 확인합니다.'}
    definition['nodes']['qa-report']={'id':'qa-report','type':'j','name':'합성 결과 초안 검토','parent':'qa-stage','children':[],'deps':['qa-list'],
        'mode':'ai','result_block':'ai_review','human_confirmation':True,'inputs':[],'completion':{'kind':'review'},
        'instructions':'확정 목록을 바탕으로 검토 초안을 작성합니다. 실제 송부하지 않습니다.'}
    command('save_draft',1,workflow_id=workflow_id,definition=definition)
    assert command('validate_workflow',2,workflow_id=workflow_id)['validation']['errors']==[]
    command('publish_workflow',2,workflow_id=workflow_id);command('save_settings',workflow_id=workflow_id,values={'project':'EESEMS'})
    g.record('latest Figma isolated API fixtures',workflow_id=workflow_id,operation_id=operation['id'],operation_version=operation['version'],
        business_completion=False,external_boundary='Loopback issue service and model HTTP only')

    # Isolated unpublished checklist fixture makes B2-2 meaningful without
    # changing the existing human_confirm contract exercised above.
    rule_fixture=command('create_workflow',name='합성 작업별 판정 지침',system_id='EMS',mode='on_demand')
    rule_id=rule_fixture['workflow_id'];rule_definition=rule_fixture['workflow']['draft']
    rule_root=next(iter(rule_definition['nodes']))
    rule_definition['nodes'][rule_root]['children']=['rule-stage']
    rule_definition['nodes']['rule-stage']={'id':'rule-stage','type':'t','name':'근거 확인',
        'parent':rule_root,'children':['rule-checklist'],'deps':[]}
    rule_definition['nodes']['rule-checklist']={'id':'rule-checklist','type':'j','name':'사람이 확정하는 확인 항목',
        'parent':'rule-stage','children':[],'deps':[],'mode':'human','result_block':'checklist',
        'inputs':[],'instructions':'합성 확인 항목의 근거를 사람이 확인합니다.',
        'suggestion_rules':{'description':'기존 합성 제안 지침','provisional':True,'rules':[]}}
    command('save_draft',1,workflow_id=rule_id,definition=rule_definition)
    g.navigate('/');g.return_to_native();g.wait_work_ready()
    g.click('[data-action="mode"][data-mode="author"]');g.click('[data-action="procedures"]')
    g.click('[data-author-action="open"][data-id="'+rule_id+'"]')
    g.wait('!!document.querySelector("[data-author-action=tab][data-tab=content]")')
    g.click('.ew-author-tabs [data-author-action="tab"][data-tab="rules"]')
    g.wait('document.querySelector(\'select[name="rule_job_id"]\')?.value==="rule-checklist"')
    assert g.browser.evaluate('document.querySelectorAll(".ew-judgment-definition").length>0')
    judgment_label='합성 근거 확인'
    judgment_consequence='근거를 확인한 뒤 담당자가 완료를 결정합니다.'
    g.type('.ew-judgment-definition [data-definition-field="label"]',judgment_label)
    g.select('.ew-judgment-definition [data-definition-field="status"]','completed')
    g.type('.ew-judgment-definition [data-definition-field="consequence"]',judgment_consequence)
    # Existing suggestion guidance remains editable in its explicit disclosure;
    # the ordinary authoring surface now edits judgment words and meanings.
    g.click('.ew-author-legacy-rules > summary')
    guidance='합성 근거만 제안에 사용하며 사람의 판정을 대신하지 않습니다.'
    g.type('#ew-author-rules [name="suggestion_description"]',guidance)
    g.click('[data-author-action="save"]')
    g.wait('document.querySelector("[data-author-status]")?.textContent.includes("저장됨")')
    saved_rules=g.api('/api/ees-work/workspace?workflow_id='+rule_id)['workflow']
    rule_job=saved_rules['draft']['nodes']['rule-checklist']
    assert rule_job['suggestion_rules']['description']==guidance
    assert rule_job['judgments'][0]['label']==judgment_label
    assert rule_job['judgments'][0]['status']=='completed'
    assert rule_job['judgments'][0]['consequence']==judgment_consequence
    assert not saved_rules['published_version']
    assert not any(run['workflow_id']==rule_id for run in g.api('/api/ees-work/workspace?workflow_id='+rule_id)['runs'])
    g.capture('figma-b22-saved-job-rules')
    g.record('Figma B2-2 physical job rule edit and draft save',workflow_id=rule_id,
        result_block='checklist',published=False,business_completion=False)

    # Procedure navigation is rendered only inside the actual workspace mode.
    g.click('[data-action="mode"][data-mode="author"]')
    g.wait('document.querySelector(\'[data-action="mode"][data-mode="author"]\')?.getAttribute("aria-pressed")==="true"')
    g.click('[data-action="procedures"]')
    g.click('[data-author-action="open"][data-id="'+workflow_id+'"]')
    g.wait('!!document.querySelector("[data-author-action=tab][data-tab=content]")')
    # 2026-11-02: no execution-mode tab or schedule authoring. A schedule saved
    # earlier stays data in the draft and in the immutable publication.
    assert g.browser.evaluate("[...document.querySelectorAll('.ew-author-tabs>button')].map(e=>e.textContent.trim()).join('|')")=='업무 내용|시험해 보기|판정 단어|게시 기록'
    assert not g.browser.evaluate('!!document.querySelector("#ew-author-schedule,[data-author-action=run_mode],[data-author-action=schedule_tools],[data-author-action=schedule_preview]")')
    assert not g.browser.evaluate('!!document.querySelector(".ew-content-start-inputs")')
    g.capture('no-run-mode-content-tab')
    saved=g.api('/api/ees-work/workspace?workflow_id='+workflow_id)['workflow']
    assert saved['draft']['schedule']==saved['published']['schedule'] and saved['draft']['schedule']['opening']=='after_previous_closed'
    assert saved['published_version']==1 and saved['published']['mode']=='on_demand'
    assert not g.api('/api/ees-work/operations?system_id=EMS')['schedules']
    g.record('2026-11-02 authoring without an execution-mode tab keeps stored schedule data',draft_revision=saved['revision'],published_version=1,reservation_created=False)
    g.click('[data-action="mode"][data-mode="work"]');g.click('[data-action="workflow"][data-workflow-id="'+workflow_id+'"]')
    g.confirm_operation_start()
    # A run opens on the procedure screen with the stage to go on with unfolded. Inspect that
    # entry separately, then physically open run details for the existing A5 checks.
    run_id=g.wait_work_ready(workflow_id=workflow_id,require_run=True,selector='.ew-run-stage[data-open=true] .ew-run-job')['reference']['run_id']
    assert g.api('/api/ees-work/workspace?run_id='+run_id)['run']['workflow_id']==workflow_id
    g.capture('figma-stage-single-entry')
    g.open_operation_details()
    g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,selector='.ew-phase-job[data-job-id="qa-list"]')
    assets('figma-a5-cycle',{'a28e3.svg':13,'b22ad.svg':13,'69549.svg':14});g.capture('figma-a5-cycle-overview')
    g.click('[data-action="job"][data-job-id="qa-list"]');g.wait_work_ready(run_id=run_id,selector='[data-action="execute"]')
    assert not issue_reads, 'Registration, publication and opening a run cannot dispatch the API'
    g.provider.fail_next=True;g.click('[data-action="execute"]')
    failed_run=settle_server(lambda value:len([a for a in value['attempts'] if a['job_id']=='qa-list'])==1
        and value['jobs']['qa-list']['status']!='running','Failed API read was not recorded')
    failed=next(a for a in failed_run['attempts'] if a['job_id']=='qa-list')
    assert failed['status']=='failed' and failed['result']['http_status']==503 and failed['result']['error']['code']=='api_http_error'
    # Reopen the job through normal navigation. Its retry uses the latest
    # persisted revision even if the prior HTTP failure surfaced a command error.
    g.click('[data-action="overview"]');g.open_operation_stage();g.open_stage_job("qa-list")
    g.wait("document.querySelector('[data-action=execute]')?.innerText.includes('다시 조회')")
    g.click('[data-action="execute"]')
    retried=settle_server(lambda value:len([a for a in value['attempts'] if a['job_id']=='qa-list'])==2
        and value['jobs']['qa-list']['status']!='running','The requested API retry did not finish')
    failed_again,original=[a for a in retried['attempts'] if a['job_id']=='qa-list']
    assert failed_again==failed and original['status']=='succeeded'
    assert issue_reads==[{'target':issue_path+'?project=EESEMS','status':code} for code in (503,200)],issue_reads
    (g.out/'figma-s1-read-retry-server.json').write_text(json.dumps({'run':retried,'http':issue_reads,
        'scope':'Actual registered API and operator-requested retry'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    assert original['inputs']['project']=='EESEMS' and [item['row']['key'] for item in original['result']['items']]==['EESEMS-1','EESEMS-2']
    assert retried['jobs']['qa-list']['status']=='waiting_confirmation' and not retried['jobs']['qa-list']['decisions']
    g.wait_work_ready(run_id=run_id,selector='.ew-api-table [data-item-id="row-1"]')
    assert 'EESEMS-2' in g.browser.evaluate('document.querySelector(".ew-api-table").innerText')
    g.capture('figma-s1-read-retry-awaits-human')
    g.record('Registered GET failure and physical retry',attempt_statuses=['failed','succeeded'],external_http_requests=issue_reads,
        api_attempts=2,business_completed=False,failed_result_preserved=True)
    g.click('[data-item-id="row-2"]');assert len(run_state()['attempts'])==2
    g.wait("document.querySelector('[data-action=confirm_list]')?.innerText.includes('1건')")
    g.capture('figma-a6-list-local-selection')
    g.click('[data-action="confirm_list"]');g.wait("document.activeElement?.id === 'ees-list-confirm-reason'")
    g.type('#ees-list-confirm-reason','조회한 두 항목 중 첫 항목을 담당자가 확정했습니다.');g.click('#ees-work-dialog [data-dialog-confirm]')
    g.wait("!document.querySelector('[data-action=confirm_list]')")
    confirmed=settle_server(lambda value:value['jobs']['qa-list']['status']=='completed','API result list was not confirmed')
    assert confirmed['attempts'][0]==failed and confirmed['attempts'][1]['result']==original['result'] and len(confirmed['attempts'])==3
    assert {item['item_id'] for item in confirmed['jobs']['qa-list']['decisions']}=={'row-1'}
    g.wait_work_ready(run_id=run_id);g.capture('figma-a6-list-confirmed')
    g.record('Figma A6 registered API list selection and atomic confirmation',attempts=3,original_result_preserved=True,confirmed_items=1)

    g.click('[data-action="overview"]');g.open_operation_stage();g.open_stage_job("qa-report")
    select_execution_model();g.click('[data-action="execute"]')
    g.wait('document.querySelector("#ees-review-text")?.value.includes("합성 AI 검토 원문")',20000)
    original_report=next(item for item in run_state()['attempts'] if item['job_id']=='qa-report')['result']
    text='사람이 보완한 실제 제품 검토 본문. 합성 자료이며 송부하지 않았습니다.';g.type('#ees-review-text',text)
    edited=settle_server(lambda value:(value['jobs']['qa-report'].get('review_draft') or {}).get('text')==text,
        'Physical review edit was not autosaved by actual server')
    # Server acceptance does not imply that the refreshed panel has settled.
    g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,selector='#ees-review-text')
    draft_revision=edited['jobs']['qa-report']['review_draft']['revision']
    g.wait('document.querySelector("#ees-review-text")?.value==='+json.dumps(text)+
        '&&document.querySelector("#ees-review-text")?.dataset.reviewRevision==='+json.dumps(str(draft_revision))+
        '&&document.activeElement?.id==="ees-review-text"')
    assert edited['jobs']['qa-report']['decisions']==[]
    assert next(item for item in edited['attempts'] if item['job_id']=='qa-report')['result']==original_report
    assert edited['definition']['nodes']['qa-report']['completion']['kind']=='review' and original_report['sent'] is False
    assert g.browser.evaluate('!document.querySelector(\'[data-action="send_review_draft"]\')')
    assert g.browser.evaluate('!document.querySelector(\'[data-action="save_review_draft"]\')'),'A7 draft must autosave without a save button'
    assets('figma-a7-review',{'b22ad.svg':13});g.capture('figma-a7-review-only-autosaved')
    g.click('[data-action="confirm"]');g.click('#ees-work-dialog [data-dialog-confirm]')
    final=settle_server(lambda value:value['jobs']['qa-report']['status']=='completed','Review confirmation missing')
    g.wait('document.querySelector("#ees-review-text")?.readOnly&&!document.querySelector(\'[data-action="save_review_draft"]\')')
    g.wait_work_ready(run_id=run_id,selector='#ees-review-text')
    confirmed_report=next(item for item in final['attempts'] if item['job_id']=='qa-report')
    assert confirmed_report['review_history'][-1]['text']==text and confirmed_report['review_history'][-1]['decision_id']
    assert confirmed_report['result']==original_report and confirmed_report['result']['sent'] is False
    assert g.browser.evaluate('!document.querySelector(\'[data-action="send_review_draft"]\')')
    g.capture('figma-a7-confirmed-readonly')
    g.record('Figma A7 physical AI review autosave and explicit confirmation',completion_kind='review',actual_delivery=False,
        original_result_preserved=True,autosave_confirmed=False,send_control_present=False,confirmed_text=text)

    g.click('[data-action="overview"]');g.open_operation_details();g.click('[data-action="close_run"]');g.click('#ees-work-dialog [data-dialog-confirm]')
    closed=settle_server(lambda value:value['status']=='completed','Run closure missing')
    command('save_settings',1,workflow_id=workflow_id,values={'project':'AFTER-SYNTHETIC'})
    history_chat_id=next(item['chat_id'] for item in g.report['steps'] if item['name']=='Native physical send and storage reload')
    previous_chat=g.api('/api/v1/chats/'+history_chat_id)['chat'];expected_messages=len(previous_chat['history']['messages'])+2
    g.navigate('/c/'+history_chat_id);g.wait_work_ready();g.click('[data-action="records"]')
    g.click('[data-action="open_run"][data-run-id="'+run_id+'"]');g.open_operation_details();g.click('[data-action="workflow_records"]')
    g.wait_work_ready();assets('figma-s2-filter',{'6d84b.svg':11});g.capture('figma-s2-filtered-records')
    g.click('[data-action="open_run"][data-run-id="'+run_id+'"]')
    g.open_operation_details()
    historical_selector='.ew-history[data-key="history-'+original['id']+'"]'
    g.wait_work_ready(run_id=run_id,selector=historical_selector+' summary');g.click(historical_selector+' summary')
    historical_values=json.dumps(historical_selector+'[open] .ew-history-values')
    g.wait('document.querySelector('+historical_values+')?.innerText.includes("EESEMS")')
    assert g.browser.evaluate('document.querySelector('+historical_values+')?.innerText.includes("지금과 다름")')
    assets('figma-s2-history',{'1c98e.svg':14});g.capture('figma-s2-readonly-original-values')
    before=run_state();g.click('[data-action="ask_record"][data-attempt-id="'+original['id']+'"]')
    assert run_state()['attempts']==before['attempts'] and run_state()['revision']==before['revision']
    mutation_selector='#ees-work-panel [data-action="execute"],#ees-work-panel [data-action="confirm"],#ees-work-panel [data-action="save_inputs"]'
    assert g.browser.evaluate('!document.querySelector('+json.dumps(mutation_selector)+')')
    history['reference']=g.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
    assert history['reference']['attempt_id']==original['id'] and history['reference']['reference_kind']=='historical'
    question='이 당시 조회 시도의 프로젝트와 결과만 설명해 줘. 현재 값이나 다른 시도는 사용하지 마.'
    history['attempt']=original;history['question']=question;history['enabled']=True
    g.type('#chat-input',question);g.click('#send-message-button')
    g.wait('document.querySelector("#chat-container")?.innerText.includes("당시 조회 근거 EESEMS 확인 완료")',20000)
    chat=g.completed_chat(history_chat_id,expected_messages);history['enabled']=False;save_history_evidence()
    assert not history['errors'] and len(history['calls'])==1 and len(history['results'])==1,history
    message=next(item for item in chat['history']['messages'].values() if item.get('role')=='user' and item.get('content')==question)
    assert message['meta']['ees_work_reference']['attempt_id']==original['id']
    assert run_state()['attempts']==before['attempts'] and run_state()['revision']==before['revision']
    g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,attempt_id=original['id']);g.capture('figma-s2-native-historical-answer')
    g.navigate('/c/'+history_chat_id)
    g.wait('document.querySelector("#chat-container")?.innerText.includes("당시 조회 근거 EESEMS 확인 완료")')
    # This was missing from the lost gate: chat render and font readiness can
    # coexist with Work's loading screen. Require the exact restored reference.
    restored=g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,attempt_id=original['id'],selector=historical_selector+' summary')
    assert g.api('/api/v1/chats/'+history_chat_id)['chat']['history']==chat['history']
    if not g.browser.evaluate('document.querySelector('+json.dumps(historical_selector)+')?.open'):
        g.click(historical_selector+' summary')
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1100,'height':800,'deviceScaleFactor':1,'mobile':False})
    g.wait('innerWidth===1100&&innerHeight===800')
    g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,attempt_id=original['id'],selector=historical_selector+'[open] .ew-history-values')
    g.wait('document.querySelector('+historical_values+')?.innerText.includes("EESEMS")')
    assert g.browser.evaluate('document.querySelector('+historical_values+')?.innerText.includes("지금과 다름")')
    assert g.browser.evaluate('!document.querySelector('+json.dumps(mutation_selector)+')')
    assert g.browser.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    scroll_expression='''(()=>{const e=document.querySelector('#ees-work-content'),r=e.getBoundingClientRect();return {top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight,width:e.clientWidth,total_width:e.scrollWidth,x:r.x+6,y:r.y+r.height/2,open:document.querySelector(HISTORY)?.open};})()'''.replace('HISTORY',json.dumps(historical_selector))
    scroll_before=g.browser.evaluate(scroll_expression)
    assert scroll_before['open'] and scroll_before['total']>scroll_before['height']
    assert scroll_before['total_width']<=scroll_before['width']+1
    g.capture('figma-s2-narrow-readonly-before-scroll')
    delta=-180 if scroll_before['top']>50 else 180
    g.browser.call('Input.dispatchMouseEvent',{'type':'mouseWheel','x':scroll_before['x'],'y':scroll_before['y'],'deltaX':0,'deltaY':delta})
    g.wait('Math.abs(document.querySelector("#ees-work-content").scrollTop-'+str(scroll_before['top'])+')>1')
    scroll_after=g.browser.evaluate(scroll_expression)
    g.wait_work_ready(workflow_id=workflow_id,run_id=run_id,attempt_id=original['id'],selector=historical_selector+'[open] .ew-history-values')
    assert g.browser.evaluate('!document.querySelector('+json.dumps(mutation_selector)+')')
    assert run_state()['attempts']==before['attempts'] and run_state()['revision']==before['revision']
    (g.out/'figma-s2-restored-narrow-scroll.json').write_text(json.dumps({'restored':restored,'before':scroll_before,'after':scroll_after,
        'physical_input':'CDP mouseWheel','readonly_controls_absent':True,'run_revision_unchanged':True,
        'note':'Document/font readiness alone is not Work restoration evidence.'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    g.capture('figma-s2-narrow-scroll');g.stop_server();g.launch()
    assert run_state()['attempts']==closed['attempts']
    g.record('Figma S2 physical readonly history and reference with restart persistence',original_shared_value_preserved=True,
        current_value_not_substituted=True,attempts=len(closed['attempts']),actual_native_historical_tool_calls=1,
        stored_chat_messages=expected_messages,narrow_work_ready=True,physical_scroll_verified=True)

    factory_id='synthetic-c12-factory'
    command('save_factory',factory_id=factory_id,system_id='EMS',name='합성 C12 검수 공장',attributes={})
    made=command('create_workflow',name='합성 실제 송부 차단 검수',system_id='EMS',mode='on_demand')
    delivery_id=made['workflow_id'];delivery=made['workflow']['draft'];delivery_root=next(iter(delivery['nodes']))
    delivery['execution_scope']='factory'
    delivery['nodes'][delivery_root]['children']=['delivery-stage']
    delivery['nodes']['delivery-stage']={'id':'delivery-stage','type':'t','name':'송부 검토','parent':delivery_root,'children':['delivery-report'],'deps':[]}
    delivery['nodes']['delivery-report']={'id':'delivery-report','type':'j','name':'실제 송부 목적 초안','parent':'delivery-stage','children':[],'deps':[],
        'mode':'ai','result_block':'ai_review','human_confirmation':True,'inputs':[],'completion':{'kind':'delivery'},'instructions':'합성 송부 검토만 수행합니다.'}
    command('save_draft',1,workflow_id=delivery_id,definition=delivery)
    g.browser.call('Emulation.setDeviceMetricsOverride',{'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
    g.navigate('/');g.return_to_native();g.wait_work_ready();g.click('[data-action="mode"][data-mode="author"]')
    g.click('[data-action="procedures"]');g.click('[data-author-action="open"][data-id="'+delivery_id+'"]')
    g.click('.ew-procedure-menu>summary');g.click('[data-author-action="validate"]');g.wait('!!document.querySelector(".ew-author-validation")')
    advisory=g.api('/api/ees-work/workspace?workflow_id='+delivery_id)['workflow']['validation']
    assert not advisory['errors'] and any('송부 방식' in str(item) for item in advisory['warnings']),advisory
    # The validation panel can render while its follow-up workspace read is
    # still pending. Require the physical publish action to be ready before
    # assessing advisory-only publication; never enable it from the fixture.
    g.wait('document.querySelector(\'[data-author-action="publish"]\')?.disabled === false')
    assert g.browser.evaluate('!document.querySelector(\'[data-author-action="publish"]\').disabled')
    g.capture('figma-b23-delivery-advisory-publish-enabled')
    g.click('[data-author-action="publish"]')
    g.click('#ees-work-dialog [data-dialog-confirm]')
    g.wait('!document.querySelector("#ees-work-dialog") && document.querySelector("[data-author-status]")?.dataset.status === "published"')
    g.click('[data-author-action="tab"][data-tab="history"]')
    g.wait('document.querySelector(".ew-author-history")?.innerText.includes("게시 v1")')
    assert g.api('/api/ees-work/workspace?workflow_id='+delivery_id)['workflow']['published_version']==1
    g.record('Figma B2-3 delivery recommendation permits physical publish',recommendations=len(advisory['warnings']),external_delivery=False)
    g.click('[data-action="mode"][data-mode="work"]')
    g.click('#ees-work-site-trigger')
    g.click('[data-action="choose_factory"][data-factory-id="'+factory_id+'"]')
    g.wait('document.querySelector("#ees-work-site-trigger")?.innerText.includes("합성 C12 검수 공장")')
    g.click('[data-action="workflow"][data-workflow-id="'+delivery_id+'"]')
    g.confirm_operation_start()
    g.capture('figma-a8-factory-ready')
    delivery_run_id=g.wait_work_ready(workflow_id=delivery_id,require_run=True,selector='[data-stage-job="delivery-report"]')['reference']['run_id']
    g.open_stage_job('delivery-report');select_execution_model();g.click('[data-action="execute"]')
    g.wait('document.querySelector("#ees-review-text")?.value.includes("합성 AI 검토 원문")',20000)
    g.click('[data-action="confirm"]');g.click('#ees-work-dialog [data-dialog-confirm]')
    g.wait('document.querySelector("#ees-work-panel")?.innerText.includes("실제 송부와 결과 확인 전")')
    g.wait_work_ready(workflow_id=delivery_id,run_id=delivery_run_id,selector='#ees-review-text')
    blocked=g.api('/api/ees-work/workspace?run_id='+delivery_run_id)['run']
    assert blocked['workflow_id']==delivery_id
    assert blocked['status']=='open' and blocked['jobs']['delivery-report']['status']=='blocked'
    assert blocked['jobs']['delivery-report']['reason']=='delivery_unconfigured'
    delivery_attempt=next(item for item in blocked['attempts'] if item['job_id']=='delivery-report')
    assert delivery_attempt['result']['sent'] is False and delivery_attempt['review_history'][-1]['decision_id']
    assert g.browser.evaluate('document.querySelector(\'[data-action="send_review_draft"]\')?.disabled')
    g.capture('figma-a7-delivery-reviewed-still-blocked')
    g.click('[data-action="overview"]');g.open_operation_details();g.click('[data-action="close_run"]');g.click('#ees-work-dialog [data-dialog-confirm]')
    g.wait('document.querySelector("#ees-work-panel")?.innerText.includes("필수 작업의 판정")')
    assert g.api('/api/ees-work/workspace?run_id='+delivery_run_id)['run']==blocked
    g.record('Figma A7 delivery purpose review cannot close or claim sent',completion_kind='delivery',human_review_saved=True,
        business_status='blocked',reason='delivery_unconfigured',actual_delivery=False)
    assert blocked['factory_id']==factory_id
    g.click('[data-action="workflow"][data-workflow-id="'+delivery_id+'"]')
    # Selecting this workflow again returns to its publication. The existing
    # factory round still blocks a second start and keeps its reviewed result.
    published=g.wait_work_ready(workflow_id=delivery_id,selector='[data-action=active_runs]')
    assert published['reference']['factory_id']==factory_id and not published['reference'].get('run_id'),published
    g.wait('!document.querySelector("#ees-work-dialog")')
    start_controls=g.browser.evaluate('[...document.querySelectorAll(\'#ees-work-panel #ees-work-start,#ees-work-panel [data-action="stage_start"],#ees-work-panel [data-action="start_run"],#ees-work-panel [data-action="overview_start"]\')].map(e=>e.outerHTML)')
    assert start_controls==[],start_controls
    assert g.api('/api/ees-work/workspace?run_id='+delivery_run_id)['run']==blocked
    g.capture('figma-a8-active-factory-duplicate-disabled')
    g.click('[data-action=active_runs]')
    g.click('#current-runs [data-action=open_run][data-run-id="'+delivery_run_id+'"]')
    g.wait_work_ready(workflow_id=delivery_id,run_id=delivery_run_id,selector='#ees-work-panel .ew-run-tree .ew-run-stage')
    assert g.api('/api/ees-work/workspace?run_id='+delivery_run_id)['run']==blocked
    g.click('[data-action="records"]')
    g.wait_work_ready(selector='[data-action="open_run"][data-run-id="'+delivery_run_id+'"]')
    g.click('[data-action="open_run"][data-run-id="'+delivery_run_id+'"]')
    g.wait_work_ready(workflow_id=delivery_id,run_id=delivery_run_id,selector='#ees-work-panel .ew-run-tree .ew-run-stage')
    assert g.api('/api/ees-work/workspace?run_id='+delivery_run_id)['run']==blocked
    assert len([item for item in g.api('/api/ees-work/workspace?workflow_id='+delivery_id)['runs'] if item['factory_id']==factory_id])==1
    g.record('Figma A8 active factory remains visible and duplicate start is disabled',factory_id=factory_id,
        existing_run_unchanged=True,duplicate_created=False,existing_run_opened_from_workflow=True,existing_run_reopened_from_records=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wheel',type=Path,required=True)
    parser.add_argument('--chrome',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args(); gate=ProductGate(args)
    try:
        gate.run()
    except BaseException as error:
        gate.report['status']='failed'; gate.report['failure']={'type':type(error).__name__,'message':str(error)[:1200]}
        try: gate.capture('failure')
        except Exception as capture_error: gate.report['capture_error']=type(capture_error).__name__+': '+str(capture_error)[:300]
        gate.write_report(); raise
    finally:
        gate.close()


if __name__=='__main__':
    main()
