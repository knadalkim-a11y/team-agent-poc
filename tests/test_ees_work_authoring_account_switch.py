"""Actual Native logout/signin and ACLs; synthetic, delayed model transport.

Both browser tabs share one Chrome profile. No token or storage event is forged.
The current integrated workspace replaces the retired process/demo editor.
"""
from copy import deepcopy
import json
import threading
import unittest
from uuid import uuid4

import test_ees_work_authoring_native as native


class NativeAuthoringAccountSwitchTests(unittest.TestCase):
    setUpClass = classmethod(native.NativeAuthoringBrowserTests.setUpClass.__func__)
    for _name in ('setUp','tearDown','evidence_directory','screenshot','capture_failure_evidence',
                  'api','wait','eventually','browser_api','click_text','login_ui','logout_ui',
                  'select_native','assert_user_workspace_zero','open_sidebar','enter_authoring','work_command',
                  'prepare_native_chat_proposal','deliver_native_chat_proposal','send_native_chat_question'):
        locals()[_name] = getattr(native.NativeAuthoringBrowserTests, _name)

    def activate_tab(self, session):
        self.browser.session = session
        self.browser.call('Page.bringToFront')
        self.wait("document.visibilityState === 'visible' && document.hasFocus()")

    def authoring_content(self):
        return self.browser.evaluate("(()=>{const root=document.querySelector('#ees-work-designer');return [root?.textContent||'',...[...(root?.querySelectorAll('input,textarea')||[])].map(e=>e.value)].join('\\n')})()")

    def begin_stage_click_diagnostics(self):
        # Observe the existing physical click without changing readiness,
        # dispatch, waits, or editor state. Never collect text or field values.
        self.browser.evaluate("""(()=>{
            window.__eesAccountStageProbe?.stop();
            const initial=document.querySelector('[data-author-action="stage_toggle"][data-id=stage]');
            let root=document.querySelector('#ees-work-designer'),generation=0;
            const started=performance.now(),events=[];
            const record=value=>{if(events.length<32)events.push({
                elapsed_ms:Math.round(performance.now()-started),generation,
                initial_control_connected:!!initial?.isConnected,...value});};
            const updateGeneration=()=>{const current=document.querySelector('#ees-work-designer');
                if(current!==root){root=current;generation++;record({type:'dom_generation'});}};
            const observer=new MutationObserver(updateGeneration);
            observer.observe(document.documentElement,{childList:true,subtree:true});
            const listener=event=>{updateGeneration();const target=event.target;
                const control=target.closest?.('[data-author-action],[data-action]');
                const authorAction=control?.getAttribute('data-author-action');
                const action=control?.getAttribute('data-action');
                record({type:event.type,target_connected:!!target.isConnected,
                    author_action:['stage_toggle','node','edit_workflow'].includes(authorAction)?authorAction:authorAction?'other':null,
                    data_action:action==='mode'?action:action?'other':null});};
            const types=['pointerdown','pointerup','click'];
            for(const type of types)document.addEventListener(type,listener,{capture:true,passive:true});
            window.__eesAccountStageProbe={snapshot:()=>({generation,events,
                initial_control_connected:!!initial?.isConnected,
                node_editor_present:!!document.querySelector('#ew-author-node [name=job_guidance]')}),
                stop:()=>{observer.disconnect();for(const type of types)document.removeEventListener(type,listener,true);}};
            return true;
        })()""")

    def collect_stage_click_diagnostics(self):
        try:
            value=self.browser.evaluate("""(()=>{const probe=window.__eesAccountStageProbe;
                if(!probe)return null;const value=probe.snapshot();probe.stop();
                delete window.__eesAccountStageProbe;return value;})()""")
        except Exception as error:
            value={'capture_error':type(error).__name__}
        self.stage_click_diagnostics=getattr(self,'stage_click_diagnostics',[])+[value]

    def capture_failure_evidence(self):
        native.NativeAuthoringBrowserTests.capture_failure_evidence(self)
        if not getattr(self,'failure_evidence_captured',False) or not hasattr(self,'stage_click_diagnostics'):
            return
        try:
            path=self.evidence_directory()/(self._testMethodName+'-failure.json')
            evidence=json.loads(path.read_text(encoding='utf-8'))
            evidence['stage_click_diagnostics']=self.stage_click_diagnostics
            path.write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        except Exception as error:
            print('Native stage click evidence unavailable: '+type(error).__name__)

    def arrange_account(self, suffix, system):
        email = 'switch.' + suffix.lower() + '@example.test'
        response = self.api('POST','/api/v1/auths/signup',{'name':'합성 계정 '+suffix,'email':email,'password':'Fixture-person-only-42!'})
        self.assertEqual(response.status_code,200,response.text); account=response.json()
        self.assertEqual(account['role'],'pending')
        response=self.api('POST','/api/v1/users/'+account['id']+'/update',{'role':'user'},self.admin['token'])
        self.assertEqual(response.status_code,200,response.text)
        group=self.api('POST','/api/v1/groups/create',{'name':system+' synthetic group','permissions':{},'description':'Temporary Native membership fixture'},self.admin['token'])
        self.assertEqual(group.status_code,200,group.text)
        response=self.api('POST','/api/v1/groups/id/'+group.json()['id']+'/users/add',{'user_ids':[account['id']]},self.admin['token'])
        self.assertEqual(response.status_code,200,response.text)
        response=self.api('POST','/api/ees-work/workspace/command',{'action':'save_access','system_id':system,'factory_id':'*','principal_kind':'group','principal_id':group.json()['id'],'roles':['manager','participant'],'expected_revision':0,'request_id':str(uuid4())},self.admin['token'])
        self.assertEqual(response.status_code,200,response.text)
        signed=self.fixture.run(self.fixture.signin(email,'Fixture-person-only-42!'))
        settings=self.api('POST','/api/v1/users/user/settings/update',{'ui':{'params':{'system':'NU05 private Native setting '+suffix},'chatBubble':suffix=='B'}},signed['token'])
        self.assertEqual(settings.status_code,200,settings.text)
        created=self.api('POST','/api/ees-work/workspace/command',{'action':'create_workflow','name':suffix+' 전용 합성 절차','system_id':system,'expected_revision':0,'request_id':str(uuid4())},signed['token'])
        self.assertEqual(created.status_code,200,created.text)
        workflow = created.json()['workflow']
        definition = deepcopy(workflow['draft'])
        root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['stage']
        definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '개인 단계', 'parent': root, 'children': ['job'], 'deps': []}
        definition['nodes']['job'] = {'id': 'job', 'type': 'j', 'name': '개인 작업', 'parent': 'stage', 'children': [], 'deps': [], 'instructions': '', 'mode': 'human', 'inputs': [], 'result_block': 'human_confirm', 'human_confirmation': True}
        saved = self.api('POST', '/api/ees-work/workspace/command', {'action': 'save_draft', 'workflow_id': workflow['id'], 'definition': definition, 'expected_revision': 1, 'request_id': str(uuid4())}, signed['token'])
        self.assertEqual(saved.status_code, 200, saved.text)
        stored = self.api('GET', '/api/ees-work/workspace?workflow_id=' + workflow['id'], token=signed['token'])
        self.assertEqual(stored.status_code, 200, stored.text)
        return signed,stored.json()['workflow']

    def open_workflow(self, workflow):
        self.enter_authoring()
        selector='[data-author-action="open"][data-id="'+workflow['id']+'"]'
        self.wait('document.querySelector('+json.dumps(selector)+')')
        self.click(selector)
        self.wait("document.querySelector('[data-author-action=edit_workflow]')")
        self.click('.ew-author-tabs [data-author-action=tab][data-tab=content]')
        try:
            self.begin_stage_click_diagnostics()
        except Exception as error:
            print('Native stage click observation unavailable: '+type(error).__name__)
        try:
            self.click('[data-author-action=stage_toggle][data-id=stage]')
            self.click('[data-author-action=node][data-id=job]')
            self.wait("document.querySelector('#ew-author-node [name=job_guidance]')")
        finally:
            self.collect_stage_click_diagnostics()
        self.assert_user_workspace_zero()

    def test_same_profile_native_logout_login_discards_late_a_read_and_ai(self):
        account_a,workflow_a=self.arrange_account('A','EMS')
        account_b,workflow_b=self.arrange_account('B','FDC')
        from native_ui_fixture import chat_record
        for identifier,account,title in [('private-account-a-chat',account_a,'NU05 A private chat title'),('private-account-b-chat',account_b,'NU05 B current chat title')]:
            record=chat_record(identifier);record['user_id']=account['id'];record['title']=record['chat']['title']=title
            self.fixture.chats[identifier]=record
        a_text='A만의 저장하지 않은 수행 안내';a_question='A의 비공개 작성 질문';a_answer='늦게 도착한 계정 A 전용 응답';b_text='B가 현재 직접 작성한 수행 안내'
        self.login_ui(account_a['email'],'Fixture-person-only-42!');self.navigate('/c/private-account-a-chat');self.enter_authoring()
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'docked'")
        self.click('[data-action=tools]')
        self.click('[data-ees-chat-resize]');self.key('End',35)
        self.wait("document.querySelector('[data-ees-chat-surface]')?.getBoundingClientRect().width===720")
        self.eventually(lambda: self.browser_api('GET','/api/ees-work/workspace')['data'].get('ui_state',{}).get('state',{}).get('selection',{}).get('chat_width')==720)
        self.open_workflow(workflow_a)
        self.assertEqual(self.browser.evaluate("document.querySelector('[data-ees-chat-surface]').getBoundingClientRect().width"),720)
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-chat-resize]') && !!document.querySelector('[data-ees-work-surface] #ees-work-designer')"))
        self.fill('#ew-author-node [name=job_guidance]',a_text)
        a_proposed = deepcopy(workflow_a['draft'])
        a_proposed['description'] = a_answer
        a_proposed['nodes']['job']['instructions'] = a_text
        # The explicit chat question supplies the fixture's desired text; E1
        # does not promise automatic unsaved editor content in model context.
        a_model_request = self.send_native_chat_question(a_question + '\n' + a_text)
        self.assertIn(a_text, json.dumps(a_model_request, ensure_ascii=False))
        a_delivery = self.prepare_native_chat_proposal(a_proposed, a_question)
        read={'actor_id':account_a['id'],'workflow_id':workflow_a['id'],'started':threading.Event(),'release':threading.Event(),'finished':threading.Event()}
        self.server.authoring_read_gate=read;self.addCleanup(read['release'].set)
        self.browser.evaluate('void window.__eesNativeWorkV1.refresh()')
        self.assertTrue(read['started'].wait(5),'A authorized workspace read did not reach response barrier')
        old_session=self.browser.session
        self.browser.navigate('about:blank');self.browser.call('Runtime.enable');self.browser.call('Network.enable')
        self.navigate('/')
        self.return_to_native();self.wait("document.querySelector('#chat-input.ProseMirror')")
        self.logout_ui(account_a['name']);self.login_ui(account_b['email'],'Fixture-person-only-42!');self.navigate('/c/private-account-b-chat');self.enter_authoring()
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width':1920,'height':1080,'deviceScaleFactor':1,'mobile':False})
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'docked'")
        self.click('[data-action=tools]')
        self.assertEqual(self.browser.evaluate("document.querySelector('[data-ees-chat-surface]').getBoundingClientRect().width"),560)
        self.click('[data-ees-chat-resize]');self.key('Home',36)
        self.wait("document.querySelector('[data-ees-chat-surface]')?.getBoundingClientRect().width===420")
        self.eventually(lambda: self.browser_api('GET','/api/ees-work/workspace')['data'].get('ui_state',{}).get('state',{}).get('selection',{}).get('chat_width')==420)
        self.open_workflow(workflow_b)
        self.assertEqual(self.browser.evaluate("document.querySelector('[data-ees-chat-surface]').getBoundingClientRect().width"),420)
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-chat-resize]') && !!document.querySelector('[data-ees-work-surface] #ees-work-designer')"))
        self.fill('#ew-author-node [name=job_guidance]',b_text);new_session=self.browser.session
        self.assertEqual(self.browser_api('GET','/api/v1/auths/')['data']['id'],account_b['id'])
        settings=self.browser_api('GET','/api/v1/users/user/settings')['data']
        self.assertEqual(settings['ui']['params']['system'],'NU05 private Native setting B')
        self.assertNotIn('NU05 private Native setting A',json.dumps(settings))
        self.assertEqual([row['id'] for row in self.browser_api('GET','/api/v1/chats/?page=1')['data']],['private-account-b-chat'])
        self.assertEqual(self.browser_api('GET','/api/v1/chats/private-account-a-chat')['status'],403)
        self.assertEqual(self.browser_api('GET','/api/v1/chats/private-account-b-chat')['status'],200)
        read['release'].set()
        self.assertTrue(read['finished'].wait(5))
        late_on_b = self.deliver_native_chat_proposal(a_delivery)
        self.assertEqual(late_on_b, {'ok': False, 'code': 'context_changed'})
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]','value'),b_text)
        for secret in (a_text,a_question,a_answer,'NU05 A private chat title'):
            self.assertNotIn(secret,self.authoring_content()+self.text('body'))
        self.screenshot('sa26-b-after-late-a-responses')
        self.activate_tab(old_session)
        self.wait("document.querySelector('#ees-work-system-trigger')?.textContent.includes('FDC')")
        self.assertEqual(self.browser_api('GET','/api/v1/auths/')['data']['id'],account_b['id'])
        late_on_former_a = self.deliver_native_chat_proposal(a_delivery)
        self.assertEqual(late_on_former_a, {'ok': False, 'code': 'context_changed'})
        # This background tab restored B before B changed the preference. Its
        # active display may stay at B's previous width, never A's private 720.
        self.assertNotEqual(self.browser.evaluate("document.querySelector('[data-ees-chat-surface]').getBoundingClientRect().width"),720)
        for secret in (a_text,a_question,a_answer):self.assertNotIn(secret,self.authoring_content())
        self.assertEqual(self.browser_api('GET','/api/v1/users/user/settings')['data']['ui']['params']['system'],'NU05 private Native setting B')
        self.screenshot('nu05-former-a-tab-now-b')
        self.activate_tab(new_session);self.server.authoring_read_gate=None
        b_proposed = deepcopy(workflow_b['draft'])
        b_proposed['description'] = 'B만의 합성 응답'
        b_proposed['nodes']['job']['instructions'] = b_text
        b_model_request = self.send_native_chat_question('현재 B 절차 설명\n' + b_text)
        accepted = self.deliver_native_chat_proposal(self.prepare_native_chat_proposal(b_proposed, '현재 B 절차 설명'))
        self.assertTrue(accepted['ok'], accepted)
        self.wait("document.querySelector('footer [data-author-action=ai_apply]')")
        context=json.dumps(b_model_request,ensure_ascii=False)
        self.assertIn(b_text,context)
        self.assertEqual(b_model_request['user_message']['meta']['ees_work_reference']['workflow_id'], workflow_b['id'])
        for secret in (a_text,a_question,a_answer):self.assertNotIn(secret,context)
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]','value'),b_text)
        # After all original late-response/privacy assertions, reloading the
        # former A tab must restore the latest stored B preference.
        self.activate_tab(old_session);self.navigate('/')
        self.return_to_native()
        self.enter_authoring();self.click('[data-action=tools]')
        self.wait("document.querySelector('[data-ees-chat-surface]')?.getBoundingClientRect().width===420")
        self.activate_tab(new_session)
        for account,workflow in ((account_a,workflow_a),(account_b,workflow_b)):
            stored=self.api('GET','/api/ees-work/workspace?workflow_id='+workflow['id'],token=account['token'])
            self.assertEqual(stored.status_code,200,stored.text)
            self.assertEqual(stored.json()['ui_state']['state']['selection']['chat_width'],720 if account['id']==account_a['id'] else 420)
            self.assertEqual(stored.json()['workflow']['revision'],workflow['revision'])
            self.assertEqual(stored.json()['workflow']['draft'],workflow['draft'])
        (self.evidence_directory()/'sa26-nu05-account-switch.json').write_text(json.dumps({'same_profile':True,'native_logout_signin_ui':True,'actual_native_acl':True,'delayed_authenticated_a_read_and_native_proposal':True,'late_callback_rejected_on_b_and_former_a':True,'b_unsaved_draft_preserved':True,'old_tab_a_private_state_cleared':True,'b_model_context_excludes_a':True,'native_settings_and_chat_ownership_separate':True,'private_chat_widths':{'A':720,'B':420},'automatic_authoring_persistence':False,'synthetic_boundary':'Only model replies, chat storage and queued Native Tool event delivery are synthetic; installed Tool validation, Native auth, users, membership, ACL and workspace storage are real. Actual central chat delivery is covered by ees_work_native_chat.py.'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    unittest.main()
