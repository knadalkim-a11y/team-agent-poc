"""Actual packaged source-shell navigation, observed before each paint frame.

The browser and frontend are real; login, stored conversations, model transport,
and Native capabilities are explicit synthetic fixtures. The workflow service
and its temporary SQLite state use the production implementation.
"""
import importlib
from copy import deepcopy
from datetime import datetime
import json
import os
from pathlib import Path
import re
import time
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import ees_source_frame_monitor as frame_monitor
from ees_work_integrated_fixture import IntegratedNativeCase
from native_ui_fixture import MODELS, NativeUIHandler


class SourceShellNativeTests(IntegratedNativeCase):
    def r11_panel_roundtrip(self, key):
        """Use actual shell controls; closing chat never retires the work host."""
        toggle = '[data-ees-chat-toggle]'
        self.browser.evaluate("window.__r11Nodes={chat:document.querySelector('#chat-input'),work:document.querySelector('#ees-work-panel')};true")
        self.click('[data-ees-chat-close]')
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState==='closed'")
        self.wait("document.activeElement?.matches('[data-ees-chat-toggle]')")
        self.assertEqual(self.read(toggle, 'ariaExpanded'), 'false')
        target = self.read(toggle, 'getAttribute("aria-controls")')
        self.assertTrue(self.browser.evaluate("document.getElementById("+json.dumps(target)+") === document.querySelector('[data-ees-chat-surface]')"))
        self.assertTrue(self.browser.evaluate("!document.querySelector('[data-ees-work-surface]').inert && document.querySelector('#ees-work-panel').getBoundingClientRect().width>0"))
        self.scope_activate_key(key)
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState==='docked'")
        self.assertEqual(self.read(toggle, 'ariaExpanded'), 'true')
        self.assertTrue(self.browser.evaluate("window.__r11Nodes.chat===document.querySelector('#chat-input')&&window.__r11Nodes.work===document.querySelector('#ees-work-panel')"))

    def test_r11_navigation_toolbar_and_keyboard_panel_focus_preserve_work(self):
        workflow_id = self.author(fields=[{'id': 'note', 'type': 'text', 'scope': 'run'}])
        run = self.start(workflow_id)
        self.open_run(workflow_id, run)
        self.fill('[data-work-input][name=note]', '패널을 다시 열어도 남을 업무 입력')
        self.fill('#chat-input', '패널을 다시 열어도 남을 대화 초안')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        self.assertEqual(reference['kind'], 'workspace')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-entry [data-action=find],#ees-workflow-search,[data-action=find_workflow]')"))
        self.assertNotIn('워크플로우 찾기', self.text('#ees-work-entry'))
        toolbar = self.text('#ees-work-context')
        self.assertNotIn('참고', toolbar)
        self.assertNotIn('일반 대화', toolbar)
        self.assertTrue(self.browser.evaluate("!!document.querySelector('#ees-work-context [data-action=new_chat]')"))
        self.assertTrue(self.browser.evaluate("!!document.querySelector('#ees-work-context [aria-label=Controls]')"))
        for key in ('Enter', ' '):
            self.r11_panel_roundtrip(key)
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
            self.assertEqual(self.browser.evaluate('window.__eesNativeWorkV1.captureReference()'), reference)
            self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '패널을 다시 열어도 남을 업무 입력')
        # A later server publication is not another user request to focus the
        # panel and must not pull the cursor out of the conversation composer.
        self.click('#chat-input')
        self.assertIsNotNone(self.refresh())
        self.assertTrue(self.browser.evaluate("document.activeElement === document.querySelector('#chat-input')"))
        self.assertEqual(self.server.completions, [])
        self.assertEqual(self.state(run_id=run['id'])['run']['attempts'], [])
        self.screenshot('source-r11-work-panel-keyboard-focus')

    def test_r11_panel_toggle_keeps_cancelled_creation_and_native_toolbar_actions(self):
        self.click('[data-action=mode][data-mode=author]')
        self.wait("document.querySelectorAll('[data-author-action=open]').length === 3")
        initial_workflows = self.state()['workflows']
        self.fill('#chat-input', '새 절차를 보며 작성한 질문')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-author-action=create]')
        self.wait("document.querySelector('#ew-procedure-create [name=name]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-procedure-start')"))
        # The inline editor uses the whole center. Chat stays docked and resizable.
        self.assertAlmostEqual(self.read('[data-ees-work-surface]', 'getBoundingClientRect().width'), 1104, delta=1)
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-chat-resize]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog')"))
        self.fill('#ew-procedure-create [name=name]', '닫았다 열어도 남을 새 절차 이름')
        self.click('#ew-procedure-create .ew-procedure-description > summary')
        self.fill('#ew-procedure-create [name=description]', '취소해도 작성 중인 이름과 함께 보존할 목적')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=procedure_template]')"))
        self.key('Escape', 27)
        self.wait("!document.querySelector('#ew-procedure-create')")
        self.wait("document.activeElement?.matches('[data-author-action=create]')")
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        self.r11_panel_roundtrip('Enter')
        self.assertEqual(self.browser.evaluate('window.__eesNativeWorkV1.captureReference()'), reference)
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.state()['workflows'], initial_workflows)
        self.click('[data-author-action=create]')
        self.assertEqual(self.read('#ew-procedure-create [name=name]', 'value'), '닫았다 열어도 남을 새 절차 이름')
        self.assertEqual(self.read('#ew-procedure-create [name=description]', 'value'), '취소해도 작성 중인 이름과 함께 보존할 목적')
        self.click('[data-author-action=procedure_cancel]')
        self.wait("!document.querySelector('#ew-procedure-create')")
        self.click('#ees-work-context [aria-label=Controls]')
        self.wait("document.querySelector('#controls-container')?.getBoundingClientRect().height > 0")
        self.click('#ees-work-context [aria-label=Controls]')
        self.wait("!document.querySelector('#controls-container')?.getClientRects().length")
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.click('#ees-work-context [data-action=new_chat]')
        self.wait("location.pathname === '/' && !!document.querySelector('#temporary-chat-button')")
        self.click('#temporary-chat-button')
        self.wait("new URLSearchParams(location.search).get('temporary-chat') === 'true'")
        self.click('#temporary-chat-button')
        self.wait("!new URLSearchParams(location.search).has('temporary-chat')")
        self.assertEqual(self.server.completions, [])
        self.assertEqual(self.state()['workflows'], initial_workflows)
        self.screenshot('source-r11-inline-creation-toolbar-preserved')

    def scope_catalog_fixture(self, *, denied=False):
        """Real saved factories and grants; never replace workspace responses.

        Native login/chat storage remain synthetic, as in the shared fixture.
        Scope visibility and roles come from the production service and its
        actual HTTP response for the current limited account.
        """
        for index in range(1, 9):
            self.command('save_factory', factory_id='scope-factory-' + str(index),
                         system_id='EMS', name='합성 공장 ' + str(index).zfill(2),
                         attributes={'scope_private_attribute': 'not-in-selector-metadata'})
        if not denied:
            self.refresh()
            return
        self.scope_admin = self.server.user
        limited = deepcopy(self.scope_admin)
        limited.update(id='scope-user', name='권한 범위 검증 사용자',
                       email='scope-user@example.invalid', role='user')
        self.users[limited['id']] = limited
        for index in range(1, 8):
            self.command('save_access', principal_kind='user', principal_id=limited['id'],
                         system_id='EMS', factory_id='scope-factory-' + str(index),
                         roles=['manager' if index == 1 else 'participant'])
        self.scope_apc_grant = self.command('save_access', principal_kind='user',
            principal_id=limited['id'], system_id='APC', factory_id='*', roles=['manager'])
        self.server.user = limited
        for chat in self.server.chats.values():
            chat['user_id'] = limited['id']
        # Reload the Native session as the limited actor before entering a
        # draft. Updating only an in-memory service user would leave the
        # frontend authenticated as its previous administrator.
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#chat-input.ProseMirror') && document.querySelector('#ees-work-system-trigger') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        self.assertIsNotNone(self.refresh())
        response = self.scope_http_state()
        self.assertFalse(response['capabilities']['is_admin'])
        self.assertTrue(response['capabilities']['can_author'])
        self.assertEqual(response['capabilities']['managed_systems'], ['APC'])
        self.assertEqual(set(response['systems']), {'EMS', 'APC'})
        allowed = {item['id'] for item in response['factories']}
        self.assertEqual(allowed, {'scope-factory-' + str(index) for index in range(1, 8)})
        options = response['scope_options']
        systems = {item['id']: item for item in options['systems']}
        factories = {item['id']: item for item in options['factories']}
        self.assertEqual(len(factories), 8, 'Search threshold includes visible denied metadata')
        self.assertEqual({key for key, item in systems.items() if item['allowed']}, {'EMS', 'APC'})
        self.assertEqual((systems['EMS']['role'], systems['APC']['role']), ('participant', 'owner'))
        self.assertFalse(systems['FDC']['allowed'])
        self.assertEqual((factories['scope-factory-1']['role'], factories['scope-factory-2']['role']), ('owner', 'participant'))
        self.assertFalse(factories['scope-factory-8']['allowed'])
        self.assertEqual(factories['scope-factory-8']['role'], '')
        for item in options['systems']:
            self.assertEqual(set(item), {'id', 'name', 'role', 'allowed'})
        for item in options['factories']:
            self.assertEqual(set(item), {'id', 'name', 'system_id', 'role', 'allowed'})
        self.assertNotIn('not-in-selector-metadata', json.dumps(options))
        self.scope_api_evidence = {'source': 'Actual HTTP workspace response from production WorkflowService; real saved factory and access grants, synthetic Native session/chat storage only.',
            'actor_id': limited['id'], 'is_admin': response['capabilities']['is_admin'],
            'allowed_systems': response['systems'], 'allowed_factory_ids': sorted(allowed),
            'scope_options': options}

    def scope_http_state(self):
        response = self.browser.evaluate("fetch('/api/ees-work/workspace?system_id=EMS',{headers:{Authorization:'Bearer '+localStorage.getItem('token')}}).then(r=>r.json())")
        self.assertTrue(response.get('ok'), response)
        return response

    def scope_open(self, kind):
        trigger = '#ees-work-' + ('site' if kind == 'factory' else 'system') + '-trigger'
        self.click(trigger)
        self.wait('document.querySelector("[data-scope-dropdown=' + kind + ']")')
        self.wait('!document.querySelector("[data-scope-dropdown=' + kind + '][data-ees-motion]")')
        self.assertEqual(self.read(trigger, 'ariaExpanded'), 'true')
        self.assertEqual(self.read(trigger, 'ariaHasPopup'), 'listbox')
        self.assertEqual(self.browser.evaluate('document.querySelectorAll("[data-scope-dropdown]").length'), 1)
        self.assertFalse(self.browser.evaluate('!!document.querySelector("#ees-work-dialog[open],dialog[open],[aria-modal=true]")'))
        geometry = self.browser.evaluate('''(()=>{const field=document.querySelector(''' + json.dumps(trigger) + '''),
          popup=document.querySelector('[data-scope-dropdown]'),list=popup.querySelector('[role=listbox]'),
          f=field.getBoundingClientRect(),p=popup.getBoundingClientRect(),l=list.getBoundingClientRect();
          return {field:{left:f.left,right:f.right,bottom:f.bottom},popup:{left:p.left,top:p.top,width:p.width,height:p.height},
            list:{height:l.height,scrollHeight:list.scrollHeight,clientHeight:list.clientHeight,
              overflow:getComputedStyle(list).overflowY},border:getComputedStyle(field).borderColor};})()''')
        self.assertGreaterEqual(geometry['popup']['top'], geometry['field']['bottom'] - 1)
        self.assertLessEqual(geometry['popup']['top'] - geometry['field']['bottom'], 12)
        self.assertAlmostEqual(geometry['popup']['left'], geometry['field']['left'], delta=1)
        self.assertLessEqual(geometry['list']['height'], 360.5)
        self.assertLessEqual(geometry['popup']['height'], 360.5)
        self.assertGreater(geometry['popup']['width'], 100)
        # Open-state blue must be visible on the field itself.
        colors = [int(value) for value in re.findall(r'\d+', geometry['border'])[:3]]
        self.assertEqual(len(colors), 3, geometry)
        self.assertGreater(colors[2], colors[0], geometry)
        return trigger, geometry

    def scope_closed(self, trigger, *, focus=True):
        self.wait('!document.querySelector("[data-scope-dropdown]")')
        self.assertEqual(self.read(trigger, 'ariaExpanded'), 'false')
        if focus:
            observed = self.browser.evaluate('(()=>{const active=document.activeElement;return {restored:active===document.querySelector(' +
                json.dumps(trigger) + '),tag:active?.tagName,id:active?.id,action:active?.dataset?.action};})()')
            self.assertTrue(observed['restored'], observed)

    def scope_activate_key(self, key):
        # CDP keyDown without text emits no keypress. Native buttons activate
        # Enter through that default event, so send the full physical key as
        # browser automation keyboards do; do not dispatch DOM click events.
        code, virtual, text = ('Enter', 13, '\r') if key == 'Enter' else ('Space', 32, ' ')
        self.browser.call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': key,
                          'code': code, 'windowsVirtualKeyCode': virtual,
                          'nativeVirtualKeyCode': virtual, 'text': text, 'unmodifiedText': text})
        self.browser.call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': key,
                          'code': code, 'windowsVirtualKeyCode': virtual,
                          'nativeVirtualKeyCode': virtual})

    def scope_search(self, text):
        # The general form helper ends with Tab; scope menus correctly close
        # on Tab. Keep focus in this search field while observing its results.
        self.click('#ees-factory-search')
        self.key('a', 65, 2)
        if text:
            self.browser.call('Input.insertText', {'text': text})
        else:
            self.key('Backspace', 8)

    def test_scope_three_dropdowns_anchor_keyboard_search_denied_and_focus(self):
        self.scope_catalog_fixture(denied=True)
        self.browser.evaluate("""(()=>{window.__scopeKeyboardEvidence=[];
          for(const type of ['keydown','keypress','keyup','click'])document.addEventListener(type,event=>{
            const node=event.target?.closest?.('[data-scope-trigger],[role=option],#ees-factory-search');
            if(node)window.__scopeKeyboardEvidence.push({type,key:event.key||'',code:event.code||'',
              trusted:event.isTrusted,target:node.id||node.dataset.factoryId||node.dataset.systemId||'',
              opened:!!document.querySelector('[data-scope-dropdown]')});
          },true);})()""")
        self.fill('#chat-input', '범위를 골라도 유지할 개인 대화 초안')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        evidence = {}
        # Work and authoring scopes get open, Esc/focus, Enter/Space open,
        # outside click and selection through real browser input events.
        for variant, kind, target, expected in (
                ('work-factory', 'factory', 'scope-factory-1', '합성 공장 01'),
                ('work-system', 'system', 'APC', 'APC'),
                ('workspace-system', 'system', 'EMS', 'EMS'),
                ('workspace-factory', 'factory', 'scope-factory-1', '합성 공장 01')):
            if variant.startswith('workspace-'):
                self.click('[data-action=mode][data-mode=author]')
                self.wait("document.querySelector('#ees-work-designer')")
                self.assertTrue(self.browser.evaluate("!!document.querySelector('#ees-work-site-trigger')"))
                self.assertIn('작업 위치', self.text('#ees-work-entry'))
                self.assertGreaterEqual(self.read('[data-ees-work-surface]', 'getBoundingClientRect().width'), 640)
                self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-chat-resize]')"))
            if variant == 'workspace-factory':
                # The preceding keyboard loop can end on another enabled
                # system. This search fixture has eight factories in EMS, so
                # restore that scope through the real UI before checking it.
                system_trigger, _ = self.scope_open('system')
                self.click('[data-action=choose_system][data-system-id=EMS]')
                self.scope_closed(system_trigger)
                self.wait("document.querySelector('#ees-work-system-trigger')?.textContent.includes('EMS')")
                self.assertIsNotNone(self.refresh())
            trigger, geometry = self.scope_open(kind)
            evidence[variant] = geometry
            self.screenshot('source-scope-' + variant)
            self.key('Escape', 27)
            self.scope_closed(trigger)
            self.scope_activate_key('Enter')
            self.wait('document.querySelector("[data-scope-dropdown=' + kind + ']")')
            self.key('Escape', 27)
            self.scope_closed(trigger)
            self.scope_activate_key(' ')
            self.wait('document.querySelector("[data-scope-dropdown=' + kind + ']")')
            self.click('#chat-input')
            self.scope_closed(trigger, focus=False)
            self.scope_open(kind)
            if kind == 'factory':
                self.assertIn('전체 공장', self.text('[role=listbox] [role=option]:first-child'))
                self.assertTrue(self.browser.evaluate("document.querySelector('[role=listbox] [role=option]:first-child').getAttribute('aria-selected') === 'true'"))
                self.assertTrue(self.browser.evaluate("!!document.querySelector('#ees-factory-search')"))
                self.assertGreater(geometry['list']['scrollHeight'], geometry['list']['clientHeight'])
                self.assertIn(geometry['list']['overflow'], ('auto', 'scroll'))
                self.wait("!document.querySelector('[data-scope-dropdown=factory][data-ees-motion]')")
                page_scroll = self.browser.evaluate('window.scrollY')
                point = self.browser.evaluate("(()=>{const r=document.querySelector('[data-scope-list=factory]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()")
                self.browser.call('Input.dispatchMouseEvent', {'type': 'mouseWheel', **point,
                                  'deltaX': 0, 'deltaY': 140})
                self.wait("document.querySelector('[data-scope-list=factory]').scrollTop > 0")
                self.assertEqual(self.browser.evaluate('window.scrollY'), page_scroll)
                self.assertIn('담당', self.text('[data-action=choose_factory][data-factory-id=scope-factory-1]'))
                self.assertIn('참여', self.text('[data-action=choose_factory][data-factory-id=scope-factory-2]'))
                self.scope_search('공장 07')
                self.wait("!!document.querySelector('[data-action=choose_factory][data-factory-id=scope-factory-7]') && !document.querySelector('[data-action=choose_factory][data-factory-id=scope-factory-1]')")
                self.scope_search('존재하지 않는 공장 검색')
                self.wait("document.querySelector('[data-scope-dropdown=factory]')?.textContent.includes('일치하는 항목이 없습니다')")
                self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-scope-list=factory] [role=option]')].map(e=>e.dataset.factoryId)"), [''])
                self.assertIn('전체 공장', self.text('[data-scope-list=factory] [role=option]'))
                evidence[variant]['zeroSearch'] = self.text('[data-scope-dropdown=factory]')
                self.scope_search('')
                self.wait("document.querySelector('[data-action=choose_factory][data-factory-id=scope-factory-8]')")
                denied = '[data-action=choose_factory][data-factory-id=scope-factory-8]'
            else:
                self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-factory-search,[data-action=choose_factory]')"))
                denied = '[data-action=choose_system][data-system-id=FDC]'
            self.assertIn('권한 없음', self.text(denied))
            self.assertTrue(self.read(denied, 'disabled'))
            self.assertEqual(self.read(denied, 'ariaDisabled'), 'true')
            prior = self.text(trigger)
            denied_point = self.browser.evaluate('(()=>{const e=document.querySelector(' + json.dumps(denied) + ');e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()')
            for event in ('mousePressed', 'mouseReleased'):
                self.browser.call('Input.dispatchMouseEvent', {'type': event, **denied_point,
                                  'button': 'left', 'clickCount': 1})
            self.assertEqual(self.text(trigger), prior)
            self.assertTrue(self.browser.evaluate('!!document.querySelector("[data-scope-dropdown]")'))
            option = '[data-action=choose_' + kind + '][data-' + kind + '-id=' + target + ']'
            self.click(option)
            self.scope_closed(trigger)
            self.wait('document.querySelector(' + json.dumps(trigger) + ').textContent.includes(' + json.dumps(expected) + ')')
            self.assertIsNotNone(self.refresh(), 'Selected scope did not finish its real service refresh')
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
            self.assertEqual(self.browser.evaluate('location.pathname'), '/c/existing-chat')
            self.scope_open(kind)
            self.assertEqual(self.read(option, 'ariaSelected'), 'true')
            # EesIcon renders an image asset, not inline SVG. Assert the actual
            # selected check is loaded and visible, independently of its peer
            # scope icon or how many descendants the option contains.
            check_selector = option + ' img.ew-icon[src$="/9d8d5.svg"]'
            self.assertEqual(self.browser.evaluate('document.querySelectorAll(' + json.dumps(check_selector) + ').length'), 1)
            self.wait('document.querySelector(' + json.dumps(check_selector) + ')?.complete')
            check = self.browser.evaluate('''(()=>{const e=document.querySelector(''' + json.dumps(check_selector) + '''),
              r=e.getBoundingClientRect(),s=getComputedStyle(e),l=e.closest('[role=listbox]').getBoundingClientRect();
              return {src:e.getAttribute('src'),naturalWidth:e.naturalWidth,width:r.width,height:r.height,
                display:s.display,visibility:s.visibility,opacity:s.opacity,
                insideList:r.top>=l.top&&r.bottom<=l.bottom&&r.left>=l.left&&r.right<=l.right};})()''')
            self.assertGreater(check['naturalWidth'], 0, check)
            self.assertGreater(check['width'], 0, check)
            self.assertGreater(check['height'], 0, check)
            self.assertNotEqual(check['display'], 'none', check)
            self.assertEqual(check['visibility'], 'visible', check)
            self.assertGreater(float(check['opacity']), 0, check)
            self.assertTrue(check['insideList'], check)
            evidence[variant]['selectedCheck'] = check
            # Arrow movement is bounded by enabled options; Enter selects the
            # focused item and closes instead of submitting the chat.
            self.key('ArrowDown', 40)
            self.assertTrue(self.browser.evaluate('document.activeElement?.getAttribute("role") === "option" && !document.activeElement.disabled'))
            for _ in range(self.browser.evaluate('document.querySelectorAll("[role=listbox] [role=option]").length') + 1):
                self.key('ArrowDown', 40)
                self.assertTrue(self.browser.evaluate('document.activeElement?.getAttribute("role") === "option" && !document.activeElement.disabled'))
            self.key('ArrowUp', 38)
            self.assertTrue(self.browser.evaluate('document.activeElement?.getAttribute("role") === "option" && !document.activeElement.disabled'))
            self.scope_activate_key('Enter')
            self.scope_closed(trigger)
            self.assertIsNotNone(self.refresh())
        # The server's current grant changes metadata without changing the
        # selected scope. An already-open menu must stop showing the former
        # manager authority once that real response arrives.
        self.scope_open('system')
        self.command('save_access', user=self.scope_admin,
                     access_id=self.scope_apc_grant['access_id'],
                     expected_revision=self.scope_apc_grant['revision'],
                     principal_kind='user', principal_id=self.server.user['id'],
                     system_id='APC', factory_id='*', roles=['participant'])
        self.assertIsNotNone(self.refresh())
        self.scope_closed('#ees-work-system-trigger', focus=False)
        updated = self.scope_http_state()
        self.assertFalse(updated['capabilities']['can_author'])
        self.assertEqual(next(item['role'] for item in updated['scope_options']['systems']
                              if item['id'] == 'APC'), 'participant')
        self.scope_api_evidence['after_permission_change'] = {
            'managed_systems': updated['capabilities']['managed_systems'],
            'scope_options': updated['scope_options'], 'open_dropdowns': 0}
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.server.completions, [])
        evidence['keyboard'] = self.browser.evaluate('window.__scopeKeyboardEvidence')
        self.assertTrue(any(row['type'] == 'keypress' and row['key'] == 'Enter' and row['trusted']
                            for row in evidence['keyboard']))
        directory = self.screenshot('source-scope-three-dropdowns')
        (directory / 'source-scope-three-dropdowns.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        (directory / 'source-scope-api-permissions.json').write_text(json.dumps(self.scope_api_evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_closed_chat_content_brought_into_view_never_moves_the_shell(self):
        # A closed chat panel sits beyond the right edge. While the shell could scroll,
        # anything that brought chat content into view (the editor placing its cursor,
        # a tool result that scrolls to itself) moved the whole screen left by up to the
        # chat width and left it there until the chat was opened again.
        shell = "document.querySelector('[data-ees-source-shell]')"
        measure = ("(()=>{const s=" + shell + ",box=e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)];};"
                   "return {scroll:[s.scrollLeft,s.scrollTop],menu:box(s.firstElementChild),work:box(document.querySelector('[data-ees-work-surface]'))};})()")
        for width, height in ((480, 768), (1920, 1080)):
            with self.subTest(width=width):
                self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
                self.wait('innerWidth === ' + str(width))
                self.viewport_applied()
                if self.browser.evaluate(shell + ".dataset.eesChatState !== 'closed'"):
                    self.click('[data-ees-chat-close]')
                self.wait(shell + ".dataset.eesChatState === 'closed'")
                # The panel slides out and, on a wide window, the space it reserved closes after it.
                self.wait("![...document.querySelectorAll('[data-ees-chat-surface],.ees-chat-space')].some(e=>e.getAnimations().length)")
                before = self.browser.evaluate(measure)
                self.assertEqual(before['scroll'], [0, 0])
                self.assertEqual(before['work'][1], width)
                self.browser.evaluate("document.querySelector('#chat-input').scrollIntoView({block:'center'});true")
                self.assertTrue(self.browser.evaluate("window.__eesNativeDraftV1.restore(JSON.stringify({prompt:" +
                                                      json.dumps('닫힌 대화에 넣는 초안 ' + str(width)) + "}))"))
                self.viewport_applied()
                self.assertEqual(self.browser.evaluate(measure), before)
                self.assertEqual(self.browser.evaluate("window.__eesNativeDraftV1.read().prompt"), '닫힌 대화에 넣는 초안 ' + str(width))

    def test_compact_product_link_leaves_tab_order_and_restores_visible_focus(self):
        self.fill('#chat-input', '키보드 탐색에서도 유지할 대화 초안')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-ees-sidebar-toggle]')
        self.wait("document.querySelector('[data-ees-source-sidebar]')?.dataset.compact === 'true' && !document.querySelector('#sidebar').getAnimations().length")
        self.key('Tab', 9, 8)  # Shift+Tab from the toggle used to reach a zero-width link.
        self.assertFalse(self.browser.evaluate("document.activeElement?.matches('.ees-product>a')"))
        self.assertTrue(self.read('.ees-product>a', 'inert'))
        self.key('Tab', 9)
        self.wait("document.activeElement?.matches('[data-ees-sidebar-toggle]')")
        self.key('Enter', 13)
        self.wait("document.querySelector('[data-ees-source-sidebar]')?.dataset.compact === 'false' && !document.querySelector('#sidebar').getAnimations().length")
        self.key('Tab', 9, 8)
        self.wait("document.activeElement?.matches('.ees-product>a')")
        focus = self.browser.evaluate("""(()=>{
          const e=document.activeElement,r=e.getBoundingClientRect(),s=getComputedStyle(e);
          return {inert:e.inert,width:r.width,height:r.height,x:r.x,y:r.y,
            focusVisible:e.matches(':focus-visible'),outline:s.outlineStyle,
            outlineWidth:s.outlineWidth,shadow:s.boxShadow};})()""")
        self.assertFalse(focus['inert'])
        self.assertTrue(focus['focusVisible'])
        self.assertGreater(focus['width'], 0)
        self.assertGreater(focus['height'], 0)
        self.assertGreaterEqual(min(focus['x'], focus['y']), 0)
        self.assertTrue((focus['outline'] != 'none' and focus['outlineWidth'] != '0px')
                        or focus['shadow'] != 'none', focus)
        self.assertEqual(self.browser.evaluate('location.pathname'), '/c/existing-chat')
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.server.completions, [])
        directory = self.screenshot('source-product-link-visible-keyboard-focus')
        (directory/'source-product-link-focus.json').write_text(
            json.dumps(focus, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

    def test_compact_scope_options_remain_readable_clickable_and_preserve_draft(self):
        self.scope_catalog_fixture(denied=True)
        self.fill('#chat-input', '접힌 탐색에서도 유지할 대화 초안')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        evidence = {}
        for width in (1920, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {
                'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('window.innerWidth === ' + str(width))
            if self.read('[data-ees-source-sidebar]', 'getBoundingClientRect().width') > 100:
                self.click('[data-ees-sidebar-toggle]')
            self.wait("document.querySelector('[data-ees-source-sidebar]')?.dataset.compact === 'true'")
            for mode in ('work', 'author'):
                self.click('[data-action=mode][data-mode=' + mode + ']')
                self.wait("document.querySelector('#ees-work-entry')?.dataset.workMode === " + json.dumps(mode))
                for kind, target in (('factory', 'scope-factory-1'), ('system', 'EMS')):
                    trigger, geometry = self.scope_open(kind)
                    self.wait("!document.querySelector('[data-scope-dropdown]')?.hasAttribute('data-ees-motion')")
                    # textContent alone passed the old tests even when the
                    # compact ancestor hid all labels and the selected check.
                    visible = self.browser.evaluate('''(()=>{
                      const popup=document.querySelector('[data-scope-dropdown]'), r=popup.getBoundingClientRect();
                      const shown=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);
                        return b.width>0&&b.height>0&&s.display!=='none'&&s.visibility==='visible'};
                      const labels=[...popup.querySelectorAll('[role=option]>span')],
                        check=popup.querySelector('[aria-selected=true]>img.ew-icon:last-child'),
                        first=labels[0].getBoundingClientRect();
                      return {width:r.width,right:r.right,bottom:r.bottom,labels:labels.every(shown),
                        descriptions:labels.every(e=>shown(e.querySelector('small'))),check:!!check&&shown(check),
                        hit:popup.contains(document.elementFromPoint(first.left+first.width/2,first.top+first.height/2)),
                        rail:document.querySelector('[data-ees-source-sidebar]').getBoundingClientRect().width};})()''')
                    self.assertAlmostEqual(visible['width'], 240, delta=1, msg=visible)
                    self.assertAlmostEqual(visible['rail'], 56, delta=1, msg=visible)
                    self.assertLessEqual(visible['right'], width - 7, visible)
                    self.assertLessEqual(visible['bottom'], 761, visible)
                    self.assertTrue(all(visible[key] for key in ('labels', 'descriptions', 'check', 'hit')), visible)
                    evidence[f'{width}-{mode}-{kind}'] = visible
                    self.screenshot(f'source-compact-scope-{width}-{mode}-{kind}')
                    if kind == 'factory':
                        self.scope_search('공장 01')
                        self.wait("document.querySelectorAll('[data-scope-list=factory] [role=option]').length === 2")
                    else:
                        self.assertTrue(self.read('[data-system-id=FDC][role=option]', 'disabled'))
                        self.assertIn('권한 없음', self.text('[data-system-id=FDC][role=option]'))
                    self.click('[data-action=choose_' + kind + '][data-' + kind + '-id=' + target + ']')
                    self.scope_closed(trigger)
                    self.assertIsNotNone(self.refresh())
                    self.assertIn('합성 공장 01' if kind == 'factory' else 'EMS', self.read(trigger, 'title'))
                    self.scope_activate_key('Enter')
                    self.wait('document.querySelector("[data-scope-dropdown=' + kind + ']")')
                    self.key('Escape', 27)
                    self.scope_closed(trigger)
                    self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.server.completions, [])
        directory = self.screenshot('source-compact-scope-complete')
        (directory / 'source-compact-scope.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_first_scope_lists_wait_for_response_before_empty_or_zero(self):
        """The received/not-received boundary comes from observed HTTP bodies."""
        self.enable_native_menus()
        self.author(name='처음 범위 응답 전 빈 상태 검증', jobs=1)
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        self.assertIsNotNone(self.refresh())
        self.fill('#chat-input', '첫 범위를 받는 동안에도 남는 문장')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.delay_workspace_reads()
        frame_monitor.guard_loading(self)
        labels, unknown_labels, cached_labels = [], [], []
        for label, system, screen, unknown in (
                ('first-scope-work-home', 'APC', 'work_home', True),
                ('cached-scope-work-home', 'EMS', 'work_home', False),
                ('first-scope-records', 'FDC', 'records', True),
                ('first-scope-procedures', 'EGIS', 'procedures', True),
                ('cached-scope-procedures', 'EMS', 'procedures', False)):
            if screen == 'procedures' and not self.browser.evaluate("!!document.querySelector('#ees-work-designer')"):
                self.click('[data-action=mode][data-mode=author]')
                self.wait("document.querySelector('#ees-work-designer')")
                self.assertIsNotNone(self.refresh())
            trigger, _ = self.scope_open('system')
            start = len(self.server.navigation_reads)
            frame_monitor.begin_scope_read(self, label, system=system, unknown=unknown)
            self.click('[data-action=choose_system][data-system-id=' + system + ']')
            self.scope_closed(trigger)
            if screen == 'records':
                # Scope selection opens My work; enter the other scope-dependent
                # list while its first real workspace response is still delayed.
                self.click('#ees-work-entry [data-action=records]')
                self.wait("document.querySelector('#ees-work-entry [data-action=records]')?.getAttribute('aria-current')==='page' && !!document.querySelector('#ees-work-content')")
            self.wait('window.__eesSourceFrameEvidence.samples.filter(s=>s.scopeLabel===' +
                      json.dumps(label) + ' && ' + ('s.scopePending' if unknown else 'true') + ').length >= 3')
            if unknown:
                self.screenshot(label + '-pending')
            self.wait_delayed_reads(start)
            self.wait('window.__eesSourceFrameEvidence.scopeExpectation.endpoints.every(p=>window.__eesSourceFrameEvidence.scopeExpectation.received[p])')
            self.wait("!document.querySelector('[data-ees-scope-loading]')")
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
            self.assertEqual(self.browser.evaluate('location.pathname'), '/c/existing-chat')
            if screen == 'work_home':
                # A scope with nothing published says so; one with a published procedure asks to pick it.
                self.assertIn('아직 업무가 없습니다' if system == 'APC' else '업무 절차를 선택해 주세요', self.text('#ees-work-panel'))
            elif screen == 'records':
                self.assertIn('저장된 진행 건이 없습니다.', self.text('#ees-work-panel'))
            elif unknown:
                self.wait("document.querySelectorAll('[data-author-action=open]').length === 3")
                self.assertEqual(self.text('#ees-work-designer .ew-list-toolbar h2'), '3개')
                self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-designer .ew-author-heading')"))
                self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-entry [data-action=procedures] small')"))
            labels.append(label)
            (unknown_labels if unknown else cached_labels).append(label)
        evidence = frame_monitor.collect(self, labels=labels)
        evidence['reads'] = self.server.navigation_reads
        evidence['scope'] = ('First visits to real APC/FDC/EGIS scope lists versus cached EMS, '
                             'workspace and operations delayed 1000ms each; response delivery '
                             'observed independently of product loading state, Native draft preserved.')
        directory = self.screenshot('source-first-scope-final')
        (directory / 'source-first-scope-frames.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        frame_monitor.assert_clean(self, evidence, labels=labels)
        for label in unknown_labels:
            pending = [row for row in evidence['samples'] if row['scopeLabel'] == label and row['scopePending']]
            self.assertGreaterEqual(len(pending), 3, label)
            self.assertTrue(all(row['scopeControls'] for row in pending), label + ': navigation controls disappeared')
            for region in ('navigation', 'panel'):
                self.assertGreaterEqual(sum(any(item['region'] == region and item['text'] == '받는 중'
                                                for item in row['scopeLocalLoading']) for row in pending), 3,
                                        label + ': missing list-local loading row in ' + region)
        for label in cached_labels:
            self.assertEqual([row for row in evidence['samples'] if row['scopeLabel'] == label
                              and row['scopeLocalLoading']], [], label + ': cached scope showed a loader')
        self.assertEqual(self.server.completions, [])

    def test_scope_change_delayed_reads_keep_draft_expansion_and_zero_loading(self):
        self.enable_native_menus()
        self.scope_catalog_fixture()
        self.author(name='범위 변경 보존 절차', jobs=1)
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        self.assertIsNotNone(self.refresh())
        self.fill('#chat-input', '범위 변경 중에도 그대로인 문장')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.wait("document.querySelector('#ees-work-entry .ew-workflows .ew-category-toggle')")
        group = '#ees-work-entry .ew-workflows .ew-category-toggle'
        if self.read(group, 'ariaExpanded') == 'true':
            self.click(group)
        self.assertFalse(self.read(group, 'ariaExpanded') == 'true')
        self.delay_workspace_reads()
        frame_monitor.guard_loading(self)
        labels = []
        for label, kind, target, unknown in (
                ('scope-factory-first', 'factory', 'scope-factory-1', True),
                ('scope-factory-second', 'factory', 'scope-factory-2', True),
                ('scope-all-factories', 'factory', '', False),
                ('scope-system-apc', 'system', 'APC', True),
                ('scope-system-ems', 'system', 'EMS', False)):
            trigger, _ = self.scope_open(kind)
            start = len(self.server.navigation_reads)
            frame_monitor.begin_scope_read(self, label, system=target if kind == 'system' else 'EMS',
                                           factory=target if kind == 'factory' else '', unknown=unknown)
            self.click('[data-action=choose_' + kind + '][data-' + kind + '-id="' + target + '"]')
            self.scope_closed(trigger)
            self.wait_delayed_reads(start)
            labels.append(label)
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
            self.assertEqual(self.browser.evaluate('location.pathname'), '/c/existing-chat')
        self.assertFalse(self.read(group, 'ariaExpanded') == 'true', 'Range selection reset the collapsed workflow group')
        # A new menu replaces the old one, and changing screens closes it.
        self.scope_open('system')
        self.scope_open('factory')
        self.click('[data-action=mode][data-mode=author]')
        self.wait('!document.querySelector("[data-scope-dropdown]")')
        self.wait("document.querySelector('#ees-work-designer')")
        self.scope_open('system')
        start = len(self.server.navigation_reads)
        frame_monitor.mark(self, 'scope-workspace-system-apc')
        self.click('[data-action=choose_system][data-system-id=APC]')
        self.scope_closed('#ees-work-system-trigger')
        self.wait_delayed_reads(start)
        labels.append('scope-workspace-system-apc')
        self.delayed_step('scope-native-skills', '[data-action=native_open][data-native-id=skills]',
                          "location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input')",
                          paths=('workspace',))
        labels.append('scope-native-skills')
        self.scope_open('system')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-site-trigger')"))
        start = len(self.server.navigation_reads)
        frame_monitor.mark(self, 'scope-native-system-ems')
        self.click('[data-action=choose_system][data-system-id=EMS]')
        self.scope_closed('#ees-work-system-trigger')
        self.wait_delayed_reads(start, paths=('workspace',))
        self.assertEqual(self.browser.evaluate('location.pathname'), '/workspace/skills')
        self.assertIn('EMS', self.text('#ees-work-system-trigger'))
        labels.append('scope-native-system-ems')
        self.delayed_step('scope-native-return', '#ees-work-entry [data-action=procedures]',
                          "location.pathname === '/c/existing-chat' && document.querySelector('#ees-work-designer')")
        labels.append('scope-native-return')
        # A changed server-provided catalog must invalidate an already open
        # list; it may not keep old options interactive until the next click.
        self.scope_open('system')
        self.command('save_factory', factory_id='scope-factory-1', system_id='EMS',
                     expected_revision=1, name='서버에서 바뀐 합성 공장 01')
        start = len(self.server.navigation_reads)
        frame_monitor.mark(self, 'scope-server-catalog-change')
        self.browser.evaluate('void window.__eesNativeWorkV1.refresh()')
        self.wait_delayed_reads(start)
        self.wait('!document.querySelector("[data-scope-dropdown]")')
        self.assertEqual(self.read('#ees-work-system-trigger', 'ariaExpanded'), 'false')
        labels.append('scope-server-catalog-change')
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.server.completions, [])
        evidence = frame_monitor.collect(self, labels=labels)
        evidence['reads'] = self.server.navigation_reads
        evidence['scope'] = 'A2 first-time scope selections, both real workspace and operations HTTP responses delayed 1000ms, physical browser input, unchanged Native draft and collapsed navigation.'
        directory = self.screenshot('source-scope-delayed-navigation')
        (directory / 'source-scope-delayed-frames.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        frame_monitor.assert_clean(self, evidence, labels=labels)

    def enable_native_menus(self):
        # Native Tools also checks its ordinary feature flag. The explicit
        # capability fixture alone does not bypass that compiled route guard.
        self.server.native_plugins_enabled = True
        native = importlib.import_module(self.backend.__package__ + '.ees_workflow_native')

        async def access(_actor):
            return {'native_access': dict.fromkeys(
                ('models', 'knowledge', 'prompts', 'skills', 'tools', 'admin'), True),
                'native_access_available': True}

        provider = patch.object(native, 'native_workspace_access', access)
        provider.start()
        self.addCleanup(provider.stop)
        self.refresh()

    def test_workspace_assets_prompt_search_insert_save_and_settings(self):
        """Real composer/Native editor; only prompt HTTP records are synthetic."""
        self.enable_native_menus()
        records = [
            {'id': 'log', 'name': '장애 로그 분석', 'command': 'log', 'content': '오늘({{CURRENT_DATE}}) 로그를 원인·영향·조치·추가 확인으로 정리해줘.', 'is_active': True},
            {'id': 'weekly', 'name': '주간 업무 보고', 'command': 'weekly', 'content': '이번 주 실적과 다음 주 계획을 정리해줘.', 'is_active': True},
            {'id': 'meeting', 'name': '회의 내용 정리', 'command': 'meeting', 'content': '결정 사항과 후속 작업을 정리해줘.', 'is_active': True},
            {'id': 'disabled', 'name': '사용 중지', 'command': 'disabled', 'content': '사용 중지 내용', 'is_active': False},
        ]
        original_get, original_post = NativeUIHandler.do_GET, NativeUIHandler.do_POST
        saved, fail_load, rich_input = [], [False], [False]

        def get_prompts(handler):
            if handler.server is self.server and urlparse(handler.path).path == '/api/v1/users/user/settings' and rich_input[0]:
                return handler.send_content({'ui': {'models': ['fixture-model'], 'showChangelog': False,
                                                   'version': '0.11.3', 'autoFollowUps': False,
                                                   'insertPromptAsRichText': True}})
            if handler.server is self.server and urlparse(handler.path).path == '/api/v1/prompts/':
                handler.server.requests.append(('GET', '/api/v1/prompts/'))
                return handler.send_content({'detail': 'synthetic load failure'} if fail_load[0] else records,
                                            status=503 if fail_load[0] else 200)
            return original_get(handler)

        def create_prompt(handler):
            if handler.server is self.server and urlparse(handler.path).path == '/api/v1/prompts/create':
                body = json.loads(handler.rfile.read(int(handler.headers.get('Content-Length', '0'))))
                handler.server.requests.append(('POST', '/api/v1/prompts/create'))
                saved.append(body)
                result = dict(body, id='new-prompt', is_active=True)
                records.append(result)
                return handler.send_content(result)
            return original_post(handler)

        with patch.object(NativeUIHandler, 'do_GET', get_prompts), patch.object(NativeUIHandler, 'do_POST', create_prompt):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
            self.open_sidebar()
            self.click('[data-mode=author]')
            menu = self.text('#ees-work-entry')
            for label in ('업무 절차', '도구·자료', '작업 지침', '참고 문서'):
                self.assertIn(label, menu)
            for label in ('업무 만들기', 'AI 설정', '관리자만', '스킬·지침', '빠른 문장', '저장한 프롬프트', 'AI 도우미 설정'):
                self.assertNotIn(label, menu)
            self.click('.ew-assets-toggle')
            self.wait("document.querySelector('#ees-assets-items').inert && document.querySelector('.ew-assets-toggle').getAttribute('aria-expanded') === 'false'")
            self.wait("document.querySelector('#ees-assets-items').getBoundingClientRect().height === 0")
            self.click('.ew-assets-toggle')
            self.wait("!document.querySelector('#ees-assets-items').inert")
            self.fill('#chat-input', '이 로그에서 오류 원인과 조치 방법을 정리해줘.')
            original = self.browser.evaluate('window.__eesNativeDraftV1.read()')
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelectorAll('[data-saved-prompt]').length === 3")
            self.wait("document.activeElement?.matches('.ees-prompts-search')")
            self.wait("getComputedStyle(document.querySelector('.ees-prompts-popover')).opacity === '1'")
            self.wait("document.querySelector('.ees-prompts-popover').getBoundingClientRect().bottom <= document.querySelector('#message-input-container').getBoundingClientRect().top - 7")
            self.screenshot('workspace-menu-prompts-1920')
            self.fill('.ees-prompts-search', '주간')
            self.wait("document.querySelectorAll('[data-saved-prompt]').length === 1")
            self.key('ArrowDown', 40)
            self.wait("document.activeElement?.getAttribute('data-saved-prompt') === 'weekly'")
            self.key('Enter', 13)
            self.wait("document.querySelector('#chat-input').textContent.includes('이번 주 실적')")
            after = self.browser.evaluate('window.__eesNativeDraftV1.read()')
            self.assertIn(original['prompt'], after['prompt'])
            self.assertEqual({k: v for k, v in after.items() if k not in ('prompt', 'richContent')},
                             {k: v for k, v in original.items() if k not in ('prompt', 'richContent')})
            self.assertEqual(self.server.completions, [])
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelector('[data-saved-prompt=log]')")
            self.click('[data-saved-prompt=log]')
            self.wait("document.querySelector('#chat-input').textContent.includes('로그를 원인') && !document.querySelector('#chat-input').textContent.includes('{{CURRENT_DATE}}')")
            final_draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
            self.click('#ees-saved-prompts-button')
            self.click('[data-save-current-prompt]')
            self.wait("document.querySelector('[role=dialog] form input[required]')")
            self.assertEqual(saved, [])
            self.fill('[role=dialog] form input[required]', 'Saved prompt')
            self.screenshot('workspace-menu-native-prompt-save')
            self.click('[role=dialog] form button[type=submit]')
            self.wait("!document.querySelector('[role=dialog] form input[required]')")
            self.assertEqual(len(saved), 1)
            self.assertEqual(saved[0]['content'], final_draft['prompt'])
            self.assertEqual(saved[0]['access_grants'], [])
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), final_draft)
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelector('[data-saved-prompt=new-prompt]')")
            self.key('Escape', 27)
            self.wait("!document.querySelector('.ees-prompts-popover') && document.activeElement.id === 'ees-saved-prompts-button'")
            fail_load[0] = True
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelector('.ees-prompts-popover [role=alert]')")
            self.assertIn('불러오지 못했습니다', self.text('.ees-prompts-popover'))
            fail_load[0] = False
            self.click('.ees-prompts-popover [role=alert] button')
            self.wait("document.querySelectorAll('[data-saved-prompt]').length === 4")
            self.click('.ees-prompts-popover [data-native-id=prompts]')
            self.wait("location.pathname === '/workspace/prompts' && document.querySelector('#workspace-container input')")
            self.assertIn('저장한 프롬프트', self.text('[data-ees-source-workspace-heading]'))
            self.click('#ees-work-entry [data-action=procedures]')
            self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('#chat-input')?.textContent.includes('이번 주 실적')")
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), final_draft)
            self.click('.ees-settings-trigger')
            self.wait("document.querySelector('.ees-settings-popover [data-native-id=models]')")
            self.wait("getComputedStyle(document.querySelector('.ees-settings-popover')).opacity === '1'")
            self.screenshot('workspace-menu-settings-1920')
            self.click('.ees-settings-popover [data-native-id=models]')
            self.wait("location.pathname === '/workspace/models' && document.querySelector('#workspace-container input')")
            self.assertIn('AI 도우미 설정', self.text('[data-ees-source-workspace-heading]'))
            self.click('#ees-work-entry [data-action=procedures]')
            self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-saved-prompts-button')")
            for width, height in ((1366, 768), (360, 800)):
                self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
                self.wait('innerWidth === ' + str(width))
                if self.browser.evaluate("document.querySelector('[data-ees-source-shell]').dataset.eesChatState==='closed'"):
                    self.click('[data-ees-chat-toggle]')
                self.wait("!document.querySelector('[data-ees-chat-surface]').inert")
                self.click('#ees-saved-prompts-button')
                self.wait("document.querySelectorAll('[data-saved-prompt]').length === 4")
                self.wait("(()=>{const r=document.querySelector('.ees-prompts-popover').getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight;})()")
                self.assertFalse(self.browser.evaluate('document.documentElement.scrollWidth > innerWidth'))
                self.wait("getComputedStyle(document.querySelector('.ees-prompts-popover')).opacity === '1'")
                self.wait("document.querySelector('.ees-prompts-popover').getBoundingClientRect().bottom <= document.querySelector('#message-input-container').getBoundingClientRect().top - 7")
                self.screenshot('workspace-menu-prompts-' + str(width))
                self.key('Escape', 27)
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), final_draft)
            self.assertEqual(self.server.completions, [])
            # Native rich-prompt preference must preserve paragraph and mark boundaries.
            rich_input[0] = True
            records.append({'id': 'rich', 'name': '서식 있는 요청', 'command': 'rich',
                            'content': '**결정 사항**\n\n후속 작업', 'is_active': True})
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
            previous_document = self.browser.evaluate('performance.timeOrigin')
            self.navigate('/c/existing-chat')
            self.wait('performance.timeOrigin !== ' + json.dumps(previous_document)
                      + ' && window.__eesNativeDraftV1?.ready() && document.querySelector("#chat-input")')
            self.fill('#chat-input', '작성 중인 내용')
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelector('[data-saved-prompt=rich]')")
            self.click('[data-saved-prompt=rich]')
            self.wait("document.querySelector('#chat-input strong')?.textContent === '결정 사항'")
            self.assertEqual(self.browser.evaluate("[...document.querySelector('#chat-input').children].map(n=>n.textContent)"),
                             ['작성 중인 내용', '', '결정 사항', '후속 작업'])
            self.assertEqual(self.server.completions, [])
            self.screenshot('workspace-menu-rich-insert-1920')
            self.fill('#chat-input', '')
            self.click('#ees-saved-prompts-button')
            self.wait("document.querySelector('[data-saved-prompt=rich]')")
            self.click('[data-saved-prompt=rich]')
            self.wait("document.querySelector('#chat-input strong')?.textContent === '결정 사항'")
            self.assertEqual(self.browser.evaluate("[...document.querySelector('#chat-input').children].map(n=>n.textContent)"),
                             ['결정 사항', '후속 작업'])
            self.assertEqual(self.server.completions, [])
            self.screenshot('workspace-menu-rich-empty-insert-1920')

    def test_ai_assistant_work_tool_settings_stays_on_native_page(self):
        self.enable_native_menus()
        original = NativeUIHandler.do_GET
        status_reads = []

        def tool_status(handler):
            if urlparse(handler.path).path == '/api/v1/ees/assets/work-tool/status':
                status_reads.append(handler.path)
                return handler.send_content({'state': 'ready', 'id': 'ees_workflow',
                                             'source_sha256': 'synthetic-current-source',
                                             'registered_source_sha256': 'synthetic-current-source'})
            return original(handler)

        with patch.object(NativeUIHandler, 'do_GET', tool_status):
            self.navigate('/workspace/models')
            self.wait("document.querySelector('[data-ees-work-tool-settings]')")
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=workspace_admin]')"))
            self.screenshot('source-shell-ai-assistant-work-settings-entry')
            self.click('[data-ees-work-tool-settings]')
            self.wait("document.querySelector('#ees-work-dialog[open]')")
            self.assertIn('Work 대화 도구가 연결되어 있습니다', self.text('#ees-work-dialog'))
            self.assertEqual(self.browser.evaluate('location.pathname'), '/workspace/models')
            self.assertEqual(len(status_reads), 1)
            self.screenshot('source-shell-ai-assistant-work-settings-dialog')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog [data-dialog-confirm]')"))
            self.click('#ees-work-dialog [data-dialog-close]')
            self.wait("!document.querySelector('#ees-work-dialog')")
            self.assertEqual(self.browser.evaluate('location.pathname'), '/workspace/models')

    def test_figma_native_asset_pages_render_real_entities_inside_the_three_panel_shell(self):
        self.enable_native_menus()
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        actor = self.server.user
        common = {'user_id': actor['id'], 'user': {'id': actor['id'], 'name': actor['name']},
                  'created_at': 1794301200, 'updated_at': 1794301200,
                  'access_grants': [], 'write_access': True, 'can_write': True,
                  'can_edit': True, 'is_owner': True}
        model = dict(common, id='ees-assistant', name='EES 통합 Assistant', base_model_id='fixture-model',
                     meta={'description': 'EMS 운영 검토'}, params={'system': 'EMS 절차를 안내합니다.'}, is_active=True)
        file = dict(common, id='guide-pdf', filename='EMS 운영 매뉴얼.pdf',
                    meta={'name': 'EMS 운영 매뉴얼.pdf', 'content_type': 'application/pdf', 'size': 1234},
                    data={'status': 'completed'})
        failed = dict(common, id='failed-guide', filename='이전 절차.pdf',
                      meta={'name': '이전 절차.pdf', 'content_type': 'application/pdf', 'size': 467},
                      data={'status': 'failed'})
        files = [file, failed]
        everyone = [{'principal_type': 'user', 'principal_id': '*', 'permission': 'read'}]
        group = [{'principal_type': 'group', 'principal_id': 'ems-operators', 'permission': 'read'}]
        knowledge = dict(common, id='kb-ems', name='EMS 운영 가이드', description='EMS 문서 모음', access_grants=everyone,
                         meta={}, data={'file_ids': [item['id'] for item in files]}, files=files)
        skill = dict(common, id='jira-read', name='Jira 읽기 지침', description='CR 조회 절차', access_grants=everyone,
                     content='CR 번호로 해당 이슈를 조회합니다.', is_active=True, meta={})
        model['meta'].update(skillIds=[skill['id']], knowledge=[{'id': knowledge['id'], 'name': knowledge['name'], 'type': 'collection'}])
        # The lists show who can use each item, who made it and when it last changed.
        skill_rows = [skill,
                      dict(common, id='confluence-check', name='Confluence 문서 확인 지침',
                           description='기준 문서를 찾고 최종 수정본인지 확인하는 순서입니다.',
                           is_active=True, meta={}, access_grants=everyone, updated_at=1794128400),
                      dict(common, id='result-summary', name='점검 결과 정리 지침',
                           description='점검 결과를 근거와 함께 짧게 정리하는 형식입니다.',
                           is_active=True, meta={}, access_grants=group, updated_at=1793696400),
                      dict(common, id='incident-draft', name='장애 보고 초안 지침', description='',
                           is_active=False, meta={}, write_access=False, updated_at=1792918800)]
        knowledge_rows = [dict(knowledge, file_count=2),
                          dict(common, id='kb-release', name='배포 점검 자료', description='배포 전 확인 항목과 점검 기록 양식입니다.',
                               meta={}, file_count=1, access_grants=group, updated_at=1793955600),
                          dict(common, id='kb-setup', name='신규 공장 셋업 자료', description='횡전개 때 옮길 설정 목록과 확인 순서입니다.',
                               meta={}, file_count=0, updated_at=1792400400)]
        self.server.models = [*deepcopy(MODELS), {
            'id': model['id'], 'name': model['name'], 'object': 'model', 'owned_by': 'openai', 'info': deepcopy(model)}]
        for system_id, title in [('EMS', '배포 산출물 점검'), ('APC', '다른 시스템 절차')]:
            created = self.command('create_workflow', name=title, system_id=system_id)
            definition = deepcopy(created['workflow']['draft'])
            root = next(node for node in definition['nodes'].values() if node['type'] == 'p')
            root['children'] = ['stage']
            definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '1차 점검',
                'parent': root['id'], 'children': ['check-cr'], 'deps': []}
            definition['nodes']['check-cr'] = {'id': 'check-cr', 'type': 'j', 'name': 'CR 검토',
                'parent': 'stage', 'children': [], 'deps': [], 'mode': 'human', 'inputs': [],
                'result_block': 'human_confirm', 'skills': [skill['id']]}
            self.command('save_draft', workflow_id=created['workflow_id'],
                         expected_revision=created['workflow']['revision'], definition=definition)
        listings = {'/api/v1/models/list': [model], '/api/v1/knowledge/list': knowledge_rows,
                    '/api/v1/knowledge/search': knowledge_rows, '/api/v1/skills/list': skill_rows}
        records = {'/api/v1/models/model': model, '/api/v1/knowledge/kb-ems': knowledge,
                   '/api/v1/skills/id/jira-read': skill, '/api/v1/skills/jira-read': skill}
        original = NativeUIHandler.do_GET
        original_post = NativeUIHandler.do_POST
        retry_posts = []
        status_reads = []

        def get_asset(handler):
            path = urlparse(handler.path).path.rstrip('/')
            if path in listings:
                first = parse_qs(urlparse(handler.path).query).get('page', ['1'])[0] in ('', '1')
                return handler.send_content({'items': listings[path] if first else [], 'total': len(listings[path])})
            if path in records:
                return handler.send_content(records[path])
            if path.startswith('/api/v1/knowledge/kb-ems/files'):
                summaries = [{key: value for key, value in item.items() if key != 'data'} for item in files]
                return handler.send_content({'items': summaries, 'total': len(summaries)})
            for item in files:
                if path == '/api/v1/files/' + item['id'] + '/process/status':
                    status_reads.append(handler.path)
                    return handler.send_content({'status': item['data']['status']})
                if path == '/api/v1/files/' + item['id']:
                    return handler.send_content(item)
            return original(handler)

        created = []

        def retry_asset(handler):
            if urlparse(handler.path).path in ('/api/v1/skills/create', '/api/v1/knowledge/create'):
                body = json.loads(handler.rfile.read(int(handler.headers.get('Content-Length', '0'))))
                created.append((urlparse(handler.path).path, body))
                return handler.send_content(knowledge if 'knowledge' in handler.path else dict(skill, **body))
            if urlparse(handler.path).path == '/api/v1/knowledge/kb-ems/file/update':
                body = json.loads(handler.rfile.read(int(handler.headers.get('Content-Length', '0'))))
                retry_posts.append(body)
                if body == {'file_id': failed['id']}:
                    failed['data']['status'] = 'completed'
                    return handler.send_content(knowledge)
                return handler.send_content({'detail': 'Unknown file'}, status=400)
            return original_post(handler)

        cases = [
            ('/workspace/models', 'models', 'b6-models-list'),
            ('/workspace/models/edit?id=ees-assistant', 'model-editor', 'b6-model-editor'),
            ('/workspace/knowledge', 'knowledge-list', 'ws8-knowledge-list'),
            ('/workspace/knowledge/kb-ems', 'knowledge', 'b7-knowledge-detail'),
            ('/workspace/skills', 'skills', 'ws6-skills-list'),
            ('/workspace/skills/edit?id=jira-read', 'skill-editor', 'b8-skill-editor'),
        ]
        with patch.object(NativeUIHandler, 'do_GET', get_asset), patch.object(NativeUIHandler, 'do_POST', retry_asset):
            for route, marker, label in cases:
                with self.subTest(route=route):
                    self.navigate(route)
                    self.wait("document.querySelector('[data-ees-asset=" + marker + "]')?.getBoundingClientRect().width > 0")
                    self.wait("document.querySelector('[data-ees-source-shell]')?.dataset.eesChatState === 'docked'")
                    if marker in ('models', 'model-editor'):
                        self.wait("""(() => {
                            const editor = document.querySelector('[data-ees-asset="MODEL_MARKER"]');
                            return editor && (editor.innerText.includes('EES 통합 Assistant')
                                || [...editor.querySelectorAll('input')].some(field => field.value === 'EES 통합 Assistant'));
                        })()""".replace('MODEL_MARKER', marker))
                    if marker == 'knowledge':
                        self.wait("document.querySelector('[data-ees-file-status=failed]') && document.querySelector('[data-ees-file-retry]')")
                        self.assertIn('이전 절차.pdf', self.text('#workspace-container'))
                    if marker in ('skills', 'knowledge-list'):
                        self.assert_asset_list(marker, skill_rows if marker == 'skills' else knowledge_rows, actor['name'])
                    if marker in ('knowledge', 'skill-editor'):
                        self.wait("document.querySelector('[data-ees-asset-usage]')?.innerText.includes('EES 통합 Assistant')")
                        self.assert_asset_columns(marker)
                    if marker == 'skill-editor':
                        self.wait("document.querySelector('[data-ees-asset-usage]')?.innerText.includes('배포 산출물 점검')")
                        uses = self.text('[data-ees-asset-usage]')
                        self.assertIn('CR 검토', uses)
                        self.assertNotIn('다른 시스템 절차', uses)
                    geometry = self.browser.evaluate("""(() => {
                        const boxes = ['#sidebar', '[data-ees-work-surface]', '[data-ees-chat-surface]'].map(selector => {
                            const r = document.querySelector(selector).getBoundingClientRect();
                            return [r.x, r.width];
                        });
                        return {boxes, viewport: [innerWidth, innerHeight]};
                    })()""")
                    self.assertEqual(geometry['viewport'], [1920, 1080])
                    for (left, width), (x, expected) in zip(geometry['boxes'], [(0, 256), (256, 1104), (1360, 560)]):
                        self.assertAlmostEqual(left, x, delta=1)
                        self.assertAlmostEqual(width, expected, delta=1)
                    name = 'parity-' + label + '-1920'
                    out = self.screenshot(name)
                    (out / (name + '.json')).write_text(json.dumps(geometry, indent=2) + '\n', encoding='utf-8')
                    if marker == 'knowledge':
                        self.assertTrue(any('failed-guide/process/status' in path and 'stream=false' in path for path in status_reads))
                        self.assertEqual(retry_posts, [])
                        self.click('[data-ees-file-retry]')
                        self.wait("document.querySelectorAll('[data-ees-file-status=completed]').length === 2 && !document.querySelector('[data-ees-file-retry]')")
                        self.assertEqual(retry_posts, [{'file_id': failed['id']}])
                        self.screenshot('parity-b7-after-retry-1920')
            # A new item starts readable by everyone (2026-11-17 decision); the access dialog narrows it.
            self.navigate('/workspace/skills/create')
            self.wait("document.querySelector('[data-ees-asset=skill-editor] [data-ees-asset-access] [data-ees-access]')?.dataset.eesAccess === 'public'")
            self.fill('[data-ees-asset=skill-editor] [data-ees-asset-head] input', 'New instruction')
            self.fill('#ees-skill-body', 'Check the request first.')
            self.click('[data-ees-asset=skill-editor] [data-ees-asset-foot] button[type=submit]')
            self.wait("location.pathname === '/workspace/skills' && document.querySelector('[data-ees-asset=skills] [data-ees-create]')")
            self.navigate('/workspace/knowledge')
            self.click('[data-ees-asset=knowledge-list] [data-ees-create]')
            self.wait("document.querySelector('.modal form textarea')")
            self.fill('.modal form input', 'New documents')
            self.fill('.modal form textarea', 'Documents for a new line.')
            self.click('.modal form button[type=submit]')
            self.wait("location.pathname === '/workspace/knowledge/kb-ems'")
            self.assertEqual([(path, body['name'], body['access_grants']) for path, body in created],
                             [('/api/v1/skills/create', 'New instruction', everyone),
                              ('/api/v1/knowledge/create', 'New documents', everyone)])
            # Narrower work areas keep every control inside the pane: the list drops its two
            # secondary columns and the side column moves under the main one.
            for width, height in ((1366, 768), (480, 800)):
                self.browser.call('Emulation.setDeviceMetricsOverride', {
                    'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
                for route, marker, label in cases[2:]:
                    with self.subTest(route=route, width=width):
                        self.navigate(route)
                        self.wait("document.querySelector('[data-ees-asset=" + marker + "]')?.getBoundingClientRect().width > 0")
                        self.wait("document.querySelector('[data-ees-asset=" + marker + "] :is([data-ees-asset-row],[data-ees-asset-usage])')"
                                  " && !document.querySelector('[data-ees-asset=" + marker + "] .animate-pulse')")
                        narrow = self.browser.evaluate("""(() => {
                            const root = document.querySelector('[data-ees-asset=MARKER]');
                            const pane = document.querySelector('[data-ees-work-surface]').getBoundingClientRect();
                            const box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width}; };
                            const row = root.querySelector('[data-ees-asset-row]');
                            return {overflow:document.documentElement.scrollWidth > innerWidth ||
                                [...root.querySelectorAll('*')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > pane.right + 1),
                              width:root.getBoundingClientRect().width,
                              cells:row ? [...row.children].map(e => e.checkVisibility()) : null,
                              main:box(root.querySelector('[data-ees-asset-main]')), aside:box(root.querySelector('[data-ees-asset-aside]'))};
                        })()""".replace('MARKER', marker))
                        self.assertFalse(narrow['overflow'], (route, width))
                        if narrow['cells']:
                            # name, access and the row's own controls stay; maker and last change need 672px.
                            self.assertEqual(narrow['cells'], [True, True, narrow['width'] >= 672, narrow['width'] >= 672, True], (route, width))
                        else:
                            beside = narrow['width'] >= 768
                            self.assertEqual(narrow['aside']['x'] > narrow['main']['right'] - 1, beside, (route, width, narrow))
                            if not beside:
                                self.assertGreaterEqual(narrow['aside']['y'], narrow['main']['bottom'] - 1)
                                self.assertAlmostEqual(narrow['aside']['width'], narrow['main']['width'], delta=1)
                        self.screenshot('parity-' + label + '-' + str(width))

    def test_wide_work_area_keeps_the_asset_list_beside_the_opened_item(self):
        """From 1264px of work area the list stays beside an opened work instruction or reference documents."""
        self.enable_native_menus()
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        actor = self.server.user
        common = {'user_id': actor['id'], 'user': {'id': actor['id'], 'name': actor['name']},
                  'created_at': 1794301200, 'updated_at': 1794301200, 'access_grants': [], 'write_access': True,
                  'can_write': True, 'can_edit': True, 'is_owner': True, 'meta': {}}
        everyone = [{'principal_type': 'user', 'principal_id': '*', 'permission': 'read'}]
        skills = {
            'jira-read': dict(common, id='jira-read', name='Jira 읽기 지침', description='CR 조회 절차',
                              content='CR 번호로 해당 이슈를 조회합니다.', is_active=True, access_grants=everyone),
            'result-summary': dict(common, id='result-summary', name='점검 결과 정리 지침',
                                   description='점검 결과를 짧게 정리하는 형식입니다.',
                                   content='근거와 함께 정리합니다.', is_active=True),
        }
        bases = {
            'kb-ems': dict(common, id='kb-ems', name='EMS 운영 가이드', description='EMS 문서 모음',
                           data={'file_ids': []}, files=[], file_count=0, access_grants=everyone),
            'kb-release': dict(common, id='kb-release', name='배포 점검 자료', description='배포 전 확인 항목입니다.',
                               data={'file_ids': []}, files=[], file_count=0),
        }
        original = NativeUIHandler.do_GET
        original_post = NativeUIHandler.do_POST

        def get_asset(handler):
            path = urlparse(handler.path).path.rstrip('/')
            rows = {'/api/v1/skills/list': skills, '/api/v1/knowledge/list': bases, '/api/v1/knowledge/search': bases}.get(path)
            if rows is not None:
                first = parse_qs(urlparse(handler.path).query).get('page', ['1'])[0] in ('', '1')
                return handler.send_content({'items': list(rows.values()) if first else [], 'total': len(rows)})
            if path.startswith('/api/v1/skills/id/') and path.rsplit('/', 1)[1] in skills:
                return handler.send_content(skills[path.rsplit('/', 1)[1]])
            parts = path.removeprefix('/api/v1/knowledge/').split('/')
            if path.startswith('/api/v1/knowledge/') and parts[0] in bases:
                if parts[1:2] == ['files']:
                    return handler.send_content({'items': [], 'total': 0})
                if len(parts) == 1:
                    return handler.send_content(bases[parts[0]])
            return original(handler)

        def update_asset(handler):
            path = urlparse(handler.path).path
            found = re.fullmatch(r'/api/v1/skills/id/([^/]+)/update', path)
            if found and found.group(1) in skills:
                body = json.loads(handler.rfile.read(int(handler.headers.get('Content-Length', '0'))))
                skills[found.group(1)].update({key: body[key] for key in ('name', 'description', 'content') if key in body})
                return handler.send_content(skills[found.group(1)])
            return original_post(handler)

        shell = "document.querySelector('[data-ees-source-shell]').dataset.eesChatState"
        row = "[data-ees-asset-pane] [data-ees-asset-table] > [data-ees-asset-row]:nth-child(%d)"
        name_field = "document.querySelector('[data-ees-asset=%s] [data-ees-asset-head] input')?.value"

        wide = shell + " === 'closed' && document.querySelector('#workspace-container')?.offsetWidth === 1664"

        def layout():
            return self.browser.evaluate("""(() => {
                const box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x:r.x, right:r.right, width:r.width, bottom:r.bottom}; };
                const pane = document.querySelector('[data-ees-asset-pane]'), current = pane?.querySelector('[data-ees-asset-row][aria-current=true]');
                const area = document.querySelector('[data-ees-work-surface]').getBoundingClientRect();
                return {pane:box(pane), content:box(document.querySelector('[data-ees-asset-content] > [data-ees-asset]')),
                  current:current?.querySelector('.truncate')?.innerText.trim() || '', cells:current ? [...current.children].filter(e => e.checkVisibility()).length : 0,
                  rows:pane ? pane.querySelectorAll('[data-ees-asset-row]').length : 0,
                  create:pane?.querySelector('[data-ees-create]')?.innerText.trim() || '',
                  back:!!document.querySelector('[data-ees-asset-back]')?.checkVisibility(),
                  overflow:document.documentElement.scrollWidth > innerWidth ||
                    [...document.querySelectorAll('#workspace-container *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > area.right + 1)};
            })()""")

        with patch.object(NativeUIHandler, 'do_GET', get_asset), patch.object(NativeUIHandler, 'do_POST', update_asset):
            self.navigate('/workspace/skills')
            self.wait("document.querySelectorAll('[data-ees-asset=skills] [data-ees-asset-row]').length === 2 && " + shell + " === 'docked'")
            self.click('[data-ees-chat-close]')
            self.wait(wide)
            # The list alone keeps its centered width; nothing is opened for the person.
            alone = layout()
            self.assertIsNone(alone['pane'])
            self.click('[data-ees-asset=skills] [data-ees-asset-row]')
            self.wait("location.search === '?id=jira-read' && " + name_field % 'skill-editor' + " === 'Jira 읽기 지침'"
                      " && document.querySelector('[data-ees-asset-pane] [data-ees-asset-row][aria-current=true]')")
            beside = layout()
            self.assertEqual((beside['pane']['x'], beside['pane']['width']), (256, 420), beside)
            self.assertAlmostEqual(beside['content']['x'], 700, delta=1, msg=beside)
            self.assertAlmostEqual(beside['content']['right'], 1888, delta=1, msg=beside)
            # The list shows the name and who can use each item, marks the opened row and keeps its new-item action.
            self.assertEqual((beside['current'], beside['cells'], beside['rows'], beside['create']),
                             ('Jira 읽기 지침', 2, 2, '새 작업 지침'), beside)
            self.assertFalse(beside['back'] or beside['overflow'], beside)
            self.screenshot('ws6-ws7-wide')
            # Another row opens that item in place.
            self.click(row % 3)
            self.wait("location.search === '?id=result-summary' && " + name_field % 'skill-editor' + " === '점검 결과 정리 지침'")
            self.assertEqual(layout()['current'], '점검 결과 정리 지침')
            # A saved name shows in the list without reloading it.
            self.fill('[data-ees-asset=skill-editor] [data-ees-asset-head] input', '점검 결과 요약 지침')
            self.click('[data-ees-asset=skill-editor] [data-ees-asset-foot] button[type=submit]')
            self.wait("document.querySelector('[data-ees-asset-pane] [data-ees-asset-row][aria-current=true]')?.innerText.includes('점검 결과 요약 지침')")
            self.assertEqual(skills['result-summary']['name'], '점검 결과 요약 지침')
            # Opening the chat narrows the work area: the same item stays open with what was typed, and the list link returns.
            self.fill('#ees-skill-body', '근거와 함께 세 줄로 정리합니다.')
            self.click('[data-ees-chat-toggle]')
            self.wait(shell + " === 'docked' && !document.querySelector('[data-ees-asset-pane]')")
            single = layout()
            self.assertTrue(single['back'])
            self.assertFalse(single['overflow'], single)
            self.assertEqual(self.read('#ees-skill-body', 'value'), '근거와 함께 세 줄로 정리합니다.')
            self.click('[data-ees-chat-close]')
            self.wait(shell + " === 'closed' && document.querySelector('[data-ees-asset-pane] [data-ees-asset-row][aria-current=true]')")
            self.assertEqual(self.read('#ees-skill-body', 'value'), '근거와 함께 세 줄로 정리합니다.')

            # Closing the chat is a saved choice, so a page opened by its address starts with the list beside it.
            self.navigate('/workspace/knowledge/kb-ems')
            self.wait(name_field % 'knowledge' + " === 'EMS 운영 가이드' && " + wide +
                      " && document.querySelector('[data-ees-asset-pane] [data-ees-asset-row][aria-current=true]')")
            beside = layout()
            self.assertEqual((beside['pane']['x'], beside['pane']['width']), (256, 420), beside)
            self.assertEqual((beside['current'], beside['cells'], beside['rows'], beside['create']),
                             ('EMS 운영 가이드', 2, 2, '새 참고 문서'), beside)
            self.assertFalse(beside['back'] or beside['overflow'], beside)
            self.screenshot('ws8-ws9-wide')
            self.click(row % 3)
            self.wait("location.pathname === '/workspace/knowledge/kb-release' && " + name_field % 'knowledge' + " === '배포 점검 자료'")
            self.assertEqual(layout()['current'], '배포 점검 자료')

    def assert_asset_list(self, marker, expected, owner):
        """One search row, then one table: name and description, access, maker and last change."""
        root = '[data-ees-asset=' + marker + ']'
        self.wait("document.querySelectorAll('" + root + " [data-ees-asset-row]').length === " + str(len(expected)))
        self.wait("!document.querySelector('" + root + " .animate-pulse')")
        seen = self.browser.evaluate("""(() => {
            const root = document.querySelector('ROOT');
            const box = e => { const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height}; };
            const create = root.querySelector('[data-ees-create]');
            return {search:box(root.querySelector('[data-ees-asset-toolbar] input')), create:box(create), createText:create.innerText.trim(),
              actions:box(root.querySelector('[data-ees-asset-toolbar]').lastElementChild),
              count:root.querySelector('[data-ees-asset-count]').innerText.trim(),
              head:[...root.querySelector('[data-ees-asset-table]').firstElementChild.children].map(e => e.innerText.trim()).filter(Boolean),
              rows:[...root.querySelectorAll('[data-ees-asset-row]')].map(row => ({box:box(row),
                cells:[...row.children].slice(0, 4).map(e => e.innerText.trim()), access:row.querySelector('[data-ees-access]').dataset.eesAccess})),
              topbar:!!document.querySelector('[data-ees-work-toolbar] [data-ees-create]')};
        })()""".replace('ROOT', root))
        self.assertAlmostEqual(seen['search']['x'], 328, delta=1, msg=marker)
        # Count, view filter and the create button (with its import menu, where there is one) end at the right edge.
        self.assertAlmostEqual(seen['actions']['right'], 1288, delta=1, msg=marker)
        self.assertGreater(seen['create']['x'], seen['search']['right'], marker)
        self.assertLess(abs(seen['search']['y'] + seen['search']['height'] / 2 - seen['create']['y'] - seen['create']['height'] / 2), 2, marker)
        self.assertEqual(seen['createText'], '새 작업 지침' if marker == 'skills' else '새 참고 문서')
        self.assertEqual(seen['count'], str(len(expected)) + '개')
        self.assertEqual(seen['head'], ['이름', '접근', '만든 사람', '수정'])
        # The main action is in the list row; the top bar keeps only the screen name and the chat toggle.
        self.assertFalse(seen['topbar'], marker)
        labels = {'public': '팀 전체', 'groups': '선택한 그룹', 'private': '비공개'}
        year = datetime.now().year
        for row, item in zip(seen['rows'], expected):
            kind = ('public' if any(grant['principal_id'] == '*' for grant in item['access_grants'])
                    else 'groups' if item['access_grants'] else 'private')
            changed = datetime.fromtimestamp(item['updated_at'])
            self.assertIn(item['name'], row['cells'][0])
            if item.get('description'):
                self.assertIn(item['description'], row['cells'][0])
            self.assertEqual((row['access'], row['cells'][1], row['cells'][2]), (kind, labels[kind], owner), item['name'])
            self.assertEqual(row['cells'][3], changed.strftime('%m.%d' if changed.year == year else '%Y.%m.%d'), item['name'])
            self.assertAlmostEqual(row['box']['x'], 328, delta=1)
            self.assertAlmostEqual(row['box']['width'], 960, delta=1)
        tops = [row['box']['y'] for row in seen['rows']]
        self.assertEqual(tops, sorted(tops))
        self.assertGreater(tops[0], seen['search']['bottom'])

    def assert_asset_columns(self, marker):
        """What is edited sits on the left; where it is used and who can use it sit beside it."""
        seen = self.browser.evaluate("""(() => {
            const root = document.querySelector('[data-ees-asset=MARKER]');
            const box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height}; };
            const aside = root.querySelector('[data-ees-asset-aside]');
            return {main:box(root.querySelector('[data-ees-asset-main]')), aside:box(aside), body:box(root.querySelector('#ees-skill-body')),
              foot:box(root.querySelector('[data-ees-asset-foot]')), usage:aside.contains(root.querySelector('[data-ees-asset-usage]')),
              access:aside.querySelector('[data-ees-asset-access] [data-ees-access]')?.innerText.trim(),
              dialog:!!aside.querySelector('[data-ees-asset-access] button'), note:root.querySelector('[data-ees-asset-note]')?.innerText.trim() || '',
              actions:[...(root.querySelector('[data-ees-asset-foot]')?.querySelectorAll('button') || [])].map(e => e.innerText.trim()),
              hint:root.innerText.includes('AI가 이 내용을 읽고 따릅니다')};
        })()""".replace('MARKER', marker))
        self.assertAlmostEqual(seen['main']['x'], 328, delta=1, msg=marker)
        self.assertAlmostEqual(seen['aside']['right'], 1288, delta=1, msg=marker)
        self.assertGreater(seen['aside']['x'], seen['main']['right'] - 1, marker)
        self.assertGreater(seen['main']['width'], seen['aside']['width'] + 200, marker)
        self.assertLess(abs(seen['main']['y'] - seen['aside']['y']), 12, marker)
        self.assertTrue(seen['usage'], marker)
        # Access keeps its own dialog; the column shows the current state beside the button that opens it.
        self.assertEqual((seen['access'], seen['dialog']), ('팀 전체', True), marker)
        if marker == 'skill-editor':
            # The instructions use the height that is left above the save row.
            self.assertGreater(seen['body']['height'], 500)
            self.assertGreaterEqual(seen['foot']['y'], seen['main']['bottom'] - 1)
            self.assertEqual(seen['actions'], ['취소', '저장'])
            self.assertIn('다시 검사·게시', seen['note'])
            self.assertFalse(seen['hint'])
        else:
            self.assertEqual(seen['note'], '처리가 끝난 문서만 AI가 찾아볼 수 있습니다.')

    def native_link_selector(self, target, label, labels):
        if target == 'models':
            self.click('.ees-settings-trigger')
        if target == 'prompts':
            if self.browser.evaluate("location.pathname.startsWith('/workspace/')"):
                self.step(label + '-return-to-composer', '#ees-work-entry [data-action=procedures]',
                          "!!document.querySelector('#ees-saved-prompts-button') && window.__eesNativeDraftV1?.ready()")
                labels.append(label + '-return-to-composer')
            self.click('#ees-saved-prompts-button')
        return '[data-action=native_open][data-native-id=' + target + ']'

    def capture_failure(self):
        super().capture_failure()
        if (not getattr(self, 'failure_evidence_captured', False)
                or getattr(self, 'frame_failure_captured', False)
                or not self.browser.session):
            return
        self.frame_failure_captured = True
        evidence = self.browser.evaluate('window.__eesSourceFrameEvidence || null')
        directory = Path(os.environ['EES_TEST_SCREENSHOT_DIR']) if os.environ.get('EES_TEST_SCREENSHOT_DIR') else Path(__file__).resolve().parents[1] / 'dist/ees-work-screenshots'
        directory.mkdir(parents=True, exist_ok=True)
        (directory / (self._testMethodName + '-failure-frames.json')).write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        keyboard = self.browser.evaluate('window.__scopeKeyboardEvidence || null')
        if keyboard is not None:
            (directory / (self._testMethodName + '-failure-keyboard.json')).write_text(
                json.dumps(keyboard, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def step(self, label, selector, condition):
        frame_monitor.mark(self, label)
        self.click(selector)
        self.wait(condition)
        frame_monitor.collect(self, labels=(label,))

    def delay_workspace_reads(self):
        """Delay both real service GET responses, not product timers/state."""
        original = NativeUIHandler.do_GET
        server = self.server
        server.navigation_reads = []

        def delayed(handler):
            path = urlparse(handler.path).path
            if handler.server is not server or path not in (
                    '/api/ees-work/workspace', '/api/ees-work/operations'):
                return original(handler)
            record = {'path': path, 'query': handler.path, 'started': time.monotonic(),
                      'delay_ms': 1000, 'completed': False}
            server.navigation_reads.append(record)
            time.sleep(1)
            record['released'] = time.monotonic()
            try:
                return original(handler)
            finally:
                record['completed'] = True
                record['finished'] = time.monotonic()

        fixture = patch.object(NativeUIHandler, 'do_GET', delayed)
        fixture.start()
        self.addCleanup(fixture.stop)

    def wait_delayed_reads(self, start, paths=('workspace', 'operations')):
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            reads = self.server.navigation_reads[start:]
            if (all(any(row['path'].endswith('/' + path) and row['completed'] for row in reads)
                    for path in paths) and all(row['completed'] for row in reads)):
                # Include paints after the last HTTP response was released.
                count = self.browser.evaluate('window.__eesSourceFrameEvidence.samples.length')
                self.wait('window.__eesSourceFrameEvidence.samples.length >= ' + str(count + 3))
                return
            time.sleep(.025)
        self.fail('Delayed response coverage incomplete: ' + repr(self.server.navigation_reads[start:]))

    def delayed_step(self, label, selector, condition, paths=('workspace', 'operations')):
        start = len(self.server.navigation_reads)
        self.step(label, selector, condition)
        self.wait_delayed_reads(start, paths)

    def test_native_tool_bookmarks_open_api_catalog_without_painting_the_old_editor(self):
        self.server.workflow.install_confluence_guide()
        self.enable_native_menus()
        # Observe from document creation. Keep a first bad paint across a hard
        # redirect so inspecting only the final catalog cannot mask a flash.
        monitor = self.browser.call('Page.addScriptToEvaluateOnNewDocument', {'source': """
          requestAnimationFrame(function sample() {
            const oldControls = document.querySelectorAll(
              '#workspace-container input[placeholder], #workspace-container form textarea, ' +
              '#workspace-container .cm-editor, [data-api-action=legacy], .ew-draft-legacy');
            for (const node of oldControls) {
              if (node.checkVisibility({checkOpacity:true, checkVisibilityCSS:true}) &&
                  node.getBoundingClientRect().height > 0) {
                sessionStorage.setItem('ees-test-old-tool-paint', location.pathname + ' ' + node.outerHTML.slice(0,160));
                break;
              }
            }
            requestAnimationFrame(sample);
          });
        """})['identifier']
        self.addCleanup(lambda: self.browser.call('Page.removeScriptToEvaluateOnNewDocument', {'identifier': monitor}))
        frame_monitor.install(self)
        for route in ('/workspace/tools', '/workspace/tools/create', '/workspace/tools/edit?id=previous'):
            with self.subTest(bookmark=route):
                previous_document = self.browser.evaluate('performance.timeOrigin')
                start = len(self.server.requests)
                self.navigate(route)
                self.wait('performance.timeOrigin !== ' + json.dumps(previous_document) +
                          " && !location.pathname.startsWith('/workspace/tools')" +
                          " && document.querySelector('#ees-work-entry [data-action=tools][aria-current=page]')" +
                          " && document.querySelector('[data-api-screen=list] [data-api-action=create]')")
                self.wait("window.__eesSourceFrameEvidence?.samples.some(frame => frame.rightPanels.includes('tools'))")
                self.assertIsNone(self.browser.evaluate("sessionStorage.getItem('ees-test-old-tool-paint')"))
                self.assertFalse(self.browser.evaluate("new URLSearchParams(location.search).has('id')"))
                self.assertIn(('GET', urlparse(route).path), self.server.requests[start:])
                self.assertFalse([(method, path) for method, path in self.server.requests[start:]
                    if path.startswith('/api/v1/tools/id/previous')
                    or (path.startswith('/api/v1/tools/') and method != 'GET')])
        self.assertFalse([item for item in self.server.workspace_commands
                          if item.get('action', '').startswith(('tool_', 'shared_tool_'))])
        self.assertEqual(self.server.completions, [])

    def test_delayed_navigation_never_replaces_loaded_menu_or_panel_with_loading(self):
        self.enable_native_menus()
        workflow_id = self.author(name='지연 응답 이동 검증 절차', jobs=2)
        self.start(workflow_id)
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && document.querySelector('#ees-work-content') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        # Warm each destination once. First acquisition may show a placeholder;
        # every subsequent route transition below must use retained work data.
        self.step('warm-procedures', '[data-action=mode][data-mode=author]',
                  "document.querySelector('#ees-work-designer [data-author-action=create]')")
        self.step('warm-work-home', '[data-action=mode][data-mode=work]',
                  "!!document.querySelector('#ees-work-panel .ew-work-home')")
        self.assertIsNotNone(self.refresh(), 'Initial workspace/operations refresh did not complete')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && document.querySelector('#ees-work-content .ew-work-home')")
        self.delay_workspace_reads()
        frame_monitor.guard_loading(self)
        labels = []

        for native in ('skills', 'knowledge', 'models'):
            for destination in ('procedures', 'work-home'):
                label = native + '-to-' + destination
                enter = label + '-enter-workspace'
                self.delayed_step(enter, '[data-action=mode][data-mode=author]',
                                  "document.querySelector('#ees-work-designer')")
                labels.append(enter)
                origin = 'tools' if native == 'knowledge' else 'procedures'
                origin_condition = ("document.querySelector('[data-api-screen=list] [data-api-action=create]')"
                                    if origin == 'tools' else
                                    "document.querySelector('#ees-work-designer [data-author-action=create]')")
                if not self.browser.evaluate('!!' + origin_condition):
                    self.delayed_step(enter + '-' + origin, '#ees-work-entry [data-action=' + origin + ']',
                                      origin_condition, paths=())
                    labels.append(enter + '-' + origin)
                native_label = label + '-native'
                self.delayed_step(native_label, self.native_link_selector(native, native_label, labels),
                                  'location.pathname === ' + json.dumps('/workspace/' + native)
                                  + ' && !!document.querySelector("#workspace-container input")',
                                  paths=('workspace',))
                labels.append(native_label)
                selector = ('[data-action=procedures]' if destination == 'procedures'
                            else '[data-action=mode][data-mode=work]')
                condition = ("document.querySelector('#ees-work-designer [data-author-action=create]')"
                             if destination == 'procedures' else
                             "!!document.querySelector('#ees-work-panel .ew-work-home')")
                different = destination == 'work-home' or origin == 'tools'
                if different:
                    # The 10-15 contract permits a local destination placeholder
                    # for a different-menu return, with destination selection
                    # already visible. Same-menu returns keep zero loading.
                    frame_monitor.begin_native_return(self, label,
                        selector='#ees-work-entry ' + selector, native=native,
                        destination='work_home' if destination == 'work-home' else 'procedures',
                        previous=origin)
                self.delayed_step(label, '#ees-work-entry ' + selector,
                                  "location.pathname === '/c/existing-chat' && (" + condition + ')')
                if different:
                    frame_monitor.end_native_return(self)
                labels.append(label)

        self.step('delayed-chat-list', '[data-action=chats]',
                  "[...document.querySelectorAll('a[href=\"/c/other-chat\"]')].some(e=>e.getBoundingClientRect().height > 0)")
        labels.append('delayed-chat-list')
        self.delayed_step('delayed-chat-switch', 'a[href="/c/other-chat"]',
                          "location.pathname === '/c/other-chat' && window.__eesNativeDraftV1?.ready()")
        labels.append('delayed-chat-switch')
        self.delayed_step('delayed-new-chat', '[data-action=new_chat]',
                          "location.pathname === '/' && window.__eesNativeDraftV1?.ready()")
        labels.append('delayed-new-chat')
        self.step('delayed-chat-list-return', '[data-action=chats]',
                  "[...document.querySelectorAll('a[href=\"/c/existing-chat\"]')].some(e=>e.getBoundingClientRect().height > 0)")
        labels.append('delayed-chat-list-return')
        self.delayed_step('delayed-existing-return', 'a[href="/c/existing-chat"]',
                          "location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready()")
        labels.append('delayed-existing-return')

        evidence = frame_monitor.collect(self, labels=labels)
        evidence['scope'] = ('Real compiled frontend candidate; historical 42cc756 failure is retained in evals, '
                             'physical CDP clicks, temporary production workflow service; both workspace '
                             'and operations HTTP GETs delayed by 1000ms; no DOM masking or expected failure. '
                             'Only different-menu returns (including API catalog to procedures via knowledge) permit a local target placeholder '
                             'with the exact destination selected; same-menu and other transitions retain zero loading.')
        evidence['reads'] = self.server.navigation_reads
        evidence['counts'] = {label: {
            'frames': sum(row['label'] == label for row in evidence['samples']),
            'menu_loading': sum(row['label'] == label and bool(row['menuLoading']) for row in evidence['samples']),
            'panel_loading': sum(row['label'] == label and bool(row['panelLoading']) for row in evidence['samples']),
            'destination_local_loading': sum(row['label'] == label and row['nativeReturnDestinationLoading']
                                              for row in evidence['samples']),
            'unexpected_selection': sum(row['label'] == label and row['nativeReturnUnexpectedSelection']
                                        for row in evidence['samples']),
            'previous_panel': sum(row['label'] == label and bool(row['nativeReturnPreviousPanel'])
                                  for row in evidence['samples'])}
            for label in labels}
        directory = self.screenshot('source-shell-delayed-navigation-final')
        (directory / 'source-shell-delayed-navigation-frames.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertTrue(self.server.navigation_reads)
        self.assertEqual([row['label'] for row in evidence['nativeReturns']],
                         ['skills-to-work-home', 'knowledge-to-procedures', 'knowledge-to-work-home', 'models-to-work-home'])
        for row in self.server.navigation_reads:
            self.assertGreaterEqual(row['released'] - row['started'], .99)
        self.assertNotIn('/workspace/tools', {row['path'] for row in evidence['samples']})
        frame_monitor.assert_clean(self, evidence, labels=labels)
        self.assertEqual(self.server.completions, [], 'Navigation must not submit a conversation')

    def test_native_return_first_frame_selects_destination_without_previous_panel(self):
        self.enable_native_menus()
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        self.fill('#chat-input', '다른 칸으로 돌아와도 유지할 대화 초안')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        panels = {
            'tools': "document.querySelector('#ees-work-designer')?.getAttribute('aria-label') === '도구 작성'",
            'procedures': "document.querySelector('#ees-work-designer')?.getAttribute('aria-label') === '업무 절차 작성'",
            'work_home': "!!document.querySelector('#ees-work-panel .ew-work-home')",
        }
        # Warm both author panels once before timing the return boundary.
        # Existing same-menu preservation coverage below keeps dirty draft DOM,
        # fields, expansion and scroll; this test targets different destinations.
        self.click('[data-action=mode][data-mode=author]')
        self.wait(panels['procedures'])
        self.assertIsNotNone(self.refresh())
        for origin in ('tools', 'procedures'):
            self.click('#ees-work-entry [data-action=' + origin + ']')
            self.wait(panels[origin])
            self.assertIsNotNone(self.refresh())
        self.delay_workspace_reads()
        frame_monitor.guard_loading(self)
        labels = []

        for origin in ('tools', 'procedures'):
            for destination in ('tools', 'procedures', 'work_home'):
                if destination == origin:
                    continue
                label = 'return-' + origin + '-to-' + destination
                if self.browser.evaluate("document.querySelector('#ees-work-entry [data-mode=work]')?.getAttribute('aria-pressed') === 'true'"):
                    self.delayed_step(label + '-author', '#ees-work-entry [data-action=mode][data-mode=author]',
                                      "document.querySelector('#ees-work-entry [data-mode=author]')?.getAttribute('aria-pressed') === 'true'")
                self.delayed_step(label + '-origin', '#ees-work-entry [data-action=' + origin + ']',
                                  panels[origin])
                # Cover both Guidance and the AI settings route with the same
                # return contract. The administrator dialog's close/same path
                # remains in test_every_navigation_has_source_chrome... .
                native = 'models' if destination == 'work_home' else 'skills'
                if native == 'models':
                    self.click('.ees-settings-trigger')
                selected = ('.ees-settings-trigger[aria-current=page]' if native == 'models'
                            else '#ees-work-entry [data-native-id=skills][aria-current=page]')
                self.delayed_step(label + '-native',
                    '[data-action=native_open][data-native-id=' + native + ']',
                    'location.pathname === ' + json.dumps('/workspace/' + native) +
                    ' && document.querySelector("#workspace-container input") && ' +
                    'document.querySelector(' + json.dumps(selected) + ')',
                    paths=('workspace',))
                selector = ('#ees-work-entry [data-action=mode][data-mode=work]' if destination == 'work_home'
                            else '#ees-work-entry [data-action=' + destination + ']')
                start = len(self.server.navigation_reads)
                frame_monitor.begin_native_return(self, label, selector=selector, native=native,
                                                 destination=destination, previous=origin)
                self.click(selector)
                self.wait("location.pathname === '/c/existing-chat' && (" + panels[destination] + ')')
                self.wait_delayed_reads(start)
                frame_monitor.collect(self, labels=(label,))
                frame_monitor.end_native_return(self)
                labels.append(label)
                self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)

        evidence = frame_monitor.collect(self, labels=labels)
        evidence['scope'] = ('Real packaged frontend and physical CDP clicks: tools/procedures '
                             'each through Native guidance to the other author panel and through Native '
                             'models to work mode (four returns). Both real workspace and operations responses '
                             'are delayed 1000ms; aria-current and visible right-panel identity are observed '
                             'from the trusted destination click through response completion.')
        evidence['reads'] = self.server.navigation_reads
        evidence['counts'] = {label: {
            'frames': sum(row['nativeReturnLabel'] == label for row in evidence['samples']),
            'unexpected_selection': sum(row['nativeReturnLabel'] == label and row['nativeReturnUnexpectedSelection']
                                        for row in evidence['samples']),
            'previous_panel': sum(row['nativeReturnLabel'] == label and bool(row['nativeReturnPreviousPanel'])
                                  for row in evidence['samples']),
            'destination_local_loading': sum(row['nativeReturnLabel'] == label and row['nativeReturnDestinationLoading']
                                              for row in evidence['samples']),
        } for label in labels}
        directory = self.screenshot('source-shell-native-return-selection-final')
        (directory / 'source-shell-native-return-selection-frames.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertEqual(len(evidence['nativeReturns']), 4)
        for row in self.server.navigation_reads:
            self.assertGreaterEqual(row['released'] - row['started'], .99)
        frame_monitor.assert_clean(self, evidence, labels=labels)
        self.assertEqual(self.server.completions, [], 'Navigation must not submit a conversation')

    def test_background_refresh_and_native_return_keep_draft_nodes_expansion_and_scroll(self):
        self.enable_native_menus()
        workflow_id = self.author(name='증분 갱신 보존 절차', jobs=2)
        saved = self.state(workflow_id=workflow_id)['workflow']
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry [data-action=mode][data-mode=work]') && window.__eesNativeDraftV1?.ready()")
        self.open_sidebar()
        self.fill('#chat-input', '새로 받는 동안 그대로 둘 개인 질문')
        composer = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-action=mode][data-mode=author]')
        selector = '[data-author-action=open][data-id="' + workflow_id + '"]'
        self.wait('document.querySelector(' + json.dumps(selector) + ')')
        self.click(selector)
        self.wait("document.querySelector('[data-author-action=tab][data-tab=rules]')")
        self.click('[data-author-action=tab][data-tab=rules]')
        self.click('.ew-author-rule-policy > summary')
        field = '#ew-author-policies [name=completion_notes]'
        self.fill(field, '자동 갱신 중에도 유지할 미저장 완료 설명')
        self.wait("document.querySelector('.ew-author-rule-policy')?.open")
        # A real wheel gesture creates a nonzero scroll position. Saving DOM
        # references below only observes identity; it never pins/masks nodes.
        point = self.browser.evaluate("(()=>{const r=document.querySelector('.ew-author-scroll').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()")
        self.browser.call('Input.dispatchMouseEvent', {'type': 'mouseWheel', **point,
                          'deltaX': 0, 'deltaY': 120})
        self.wait("document.querySelector('.ew-author-scroll').scrollTop > 20")
        self.browser.evaluate("""new Promise(resolve=>{let previous=-1,stable=0;
          function check(){const top=document.querySelector('.ew-author-scroll').scrollTop;
            stable=top===previous?stable+1:0;previous=top;
            if(stable>=3)return resolve(top);requestAnimationFrame(check);}check();})""")
        self.browser.evaluate("""window.__retainedWorkNodes={
          field:document.querySelector('#ew-author-policies [name=completion_notes]'),
          detail:document.querySelector('.ew-author-rule-policy'),
          scroll:document.querySelector('.ew-author-scroll')};""")
        before = self.browser.evaluate("({scroll:window.__retainedWorkNodes.scroll.scrollTop,value:window.__retainedWorkNodes.field.value,open:window.__retainedWorkNodes.detail.open})")
        self.delay_workspace_reads()
        frame_monitor.guard_loading(self)

        # A real service mutation by another author changes the shared list.
        # The editor remains dirty and must neither lose its nodes nor save.
        other = self.command('create_workflow', name='뒤에서 추가된 새 절차', system_id='EMS')
        mark = len(self.server.navigation_reads)
        frame_monitor.mark(self, 'changed-background-refresh')
        self.browser.evaluate('void window.__eesNativeWorkV1.refresh()')
        self.wait_delayed_reads(mark)
        self.wait('document.querySelector(' + json.dumps('[data-action=workflow][data-workflow-id="' + other['workflow_id'] + '"]') + ')?.textContent.includes("뒤에서 추가된 새 절차")')

        def assert_preserved(label, *, same_nodes=True):
            observed = self.browser.evaluate("""(()=>{const old=window.__retainedWorkNodes,
              field=document.querySelector('#ew-author-policies [name=completion_notes]'),
              detail=document.querySelector('.ew-author-rule-policy'),scroll=document.querySelector('.ew-author-scroll');
              return {fieldSame:field===old.field,detailSame:detail===old.detail,scrollSame:scroll===old.scroll,
                value:field?.value,open:detail?.open,scroll:scroll?.scrollTop};})()""")
            if same_nodes:
                self.assertTrue(observed['fieldSame'], label + ': unchanged draft field was replaced')
                self.assertTrue(observed['detailSame'], label + ': expanded section was replaced')
                self.assertTrue(observed['scrollSame'], label + ': scroll container was replaced')
            self.assertEqual(observed['value'], before['value'], label)
            self.assertEqual(observed['open'], before['open'], label)
            self.assertAlmostEqual(observed['scroll'], before['scroll'], delta=1, msg=label)
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), composer)
            return observed

        refreshed = assert_preserved('background refresh')
        self.delayed_step('preservation-native-skills', '[data-action=native_open][data-native-id=skills]',
                          "location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input')",
                          paths=('workspace',))
        self.delayed_step('preservation-native-return', '#ees-work-entry [data-action=procedures]',
                          "location.pathname === '/c/existing-chat' && document.querySelector('#ew-author-policies [name=completion_notes]')")
        returned = assert_preserved('Native return')
        # The current published procedure remains selected when returning to work mode.
        self.delayed_step('preservation-work-home', '[data-action=mode][data-mode=work]',
                          "document.querySelector('#ees-work-panel .ew-procedure-run')?.innerText.includes('증분 갱신 보존 절차')")
        self.delayed_step('preservation-author-return', '[data-action=mode][data-mode=author]',
                          "document.querySelector('#ew-author-policies [name=completion_notes]')")
        # Work mode deliberately mounts a different panel. Returning must
        # restore editor state and position, rather than keep its DOM identity.
        work_returned = assert_preserved('Work mode return', same_nodes=False)
        self.assertEqual(self.state(workflow_id=workflow_id)['workflow'], saved)
        self.assertEqual(self.server.completions, [])
        evidence = frame_monitor.collect(self, labels=('changed-background-refresh',
                                         'preservation-native-skills', 'preservation-native-return',
                                         'preservation-work-home', 'preservation-author-return'))
        evidence['preservation'] = {'before': before, 'refreshed': refreshed, 'returned': returned,
                                    'work_returned': work_returned,
                                    'updated_workflow_id': other['workflow_id'],
                                    'saved_revision': saved['revision']}
        evidence['reads'] = self.server.navigation_reads
        directory = self.screenshot('source-shell-delayed-preservation-final')
        (directory / 'source-shell-delayed-preservation-frames.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        frame_monitor.assert_clean(self, evidence)

    def test_every_navigation_has_source_chrome_without_native_overlay_frames(self):
        self.enable_native_menus()
        workflow_id = self.author(name='화면 이동 검증 절차', jobs=2)
        run = self.start(workflow_id)
        frame_monitor.install(self)
        self.navigate('/c/existing-chat')
        self.wait("window.__eesNativeWorkV1 && document.querySelector('[data-ees-source-sidebar]') && document.querySelector('#chat-input.ProseMirror')")
        self.open_sidebar()
        frame_monitor.collect(self, labels=('first-load',))
        labels = ['first-load']

        frame_monitor.mark(self, 'work-open')
        self.open_run(workflow_id, run)
        frame_monitor.collect(self, labels=('work-open',))
        labels.append('work-open')
        frame_monitor.guard_loading(self)
        # 2026-12-01 (design mock 24 revision 2): the procedure screen shows the stage to go on with unfolded;
        # a job's row unfolds the area under it, and 작업 화면 열기 there goes to the job's own screen
        # (2026-12-06 revision 4: the words of that link; for a job a person judges it stays under the row).
        self.step('right-overview', '#ees-work-panel [data-action=overview]',
                  "document.querySelector('#ees-work-panel .ew-run-stage[data-open=true] [data-stage-job=job-1] .ew-run-job-toggle')")
        labels.append('right-overview')
        self.step('right-stage', '#ees-work-panel [data-stage-job=job-1] .ew-run-job-toggle',
                  "document.querySelector('#ees-work-panel #stage-under-job-1 [data-action=job]')")
        labels.append('right-stage')
        self.step('right-other-task', '#ees-work-panel #stage-under-job-1 [data-action=job][data-job-id=job-1]',
                  "document.querySelector('#ees-work-panel h2')?.textContent === '합성 작업 1'")
        labels.append('right-other-task')

        self.step('chat-list', '[data-action=chats]',
                  "[...document.querySelectorAll('a[href=\"/c/other-chat\"]')].some(e=>e.getBoundingClientRect().height > 0)")
        labels.append('chat-list')
        self.step('chat-list-open', 'a[href="/c/other-chat"]',
                  "location.pathname === '/c/other-chat' && document.querySelector('#chat-input.ProseMirror')")
        labels.append('chat-list-open')
        self.step('new-chat', '[data-action=new_chat]',
                  "location.pathname === '/' && window.__eesNativeDraftV1?.ready()")
        labels.append('new-chat')
        self.step('chat-list-again', '[data-action=chats]',
                  "[...document.querySelectorAll('a[href=\"/c/existing-chat\"]')].some(e=>e.getBoundingClientRect().height > 0)")
        labels.append('chat-list-again')
        self.step('chat-existing-return', 'a[href="/c/existing-chat"]',
                  "location.pathname === '/c/existing-chat' && document.querySelector('#chat-input.ProseMirror') && document.querySelector('#chat-container')?.textContent.includes('기존 대화 기록')")
        labels.append('chat-existing-return')

        self.step('work-authoring', '[data-action=mode][data-mode=author]',
                  "document.querySelector('#ees-work-designer')")
        labels.append('work-authoring')
        self.step('work-tools', '#ees-work-entry [data-action=tools]',
                  "document.querySelector('[data-api-screen=list]')")
        labels.append('work-tools')
        self.fill('#chat-input','Native 업무를 열어도 유지할 개인 대화 초안')
        self.browser.evaluate("window.__routeChatQA={node:document.querySelector('#chat-input'),draft:window.__eesNativeDraftV1.read(),chatId:window.__eesSourceShellV1.screen().chatId};true")

        self.assertFalse(self.browser.evaluate("Boolean(document.querySelector('[data-action=workspace_admin], [data-action=admin_factory], [data-action=admin_access]'))"))
        self.step('work-procedures', '#ees-work-entry [data-action=procedures]',
                  "document.querySelector('#ees-work-designer')")
        labels.append('work-procedures')
        for target in ('models', 'knowledge', 'prompts', 'skills'):
            label = 'native-' + target
            self.step(label, self.native_link_selector(target, label, labels),
                      'location.pathname === ' + json.dumps('/workspace/' + target)
                      + ' && document.querySelector("#workspace-container input")')
            self.assertTrue(self.browser.evaluate("document.querySelector('[data-ees-work-surface]').contains(document.querySelector('#workspace-container'))"))
            self.assertTrue(self.browser.evaluate("document.querySelectorAll('#chat-input.ProseMirror').length===1 && document.querySelector('#chat-input')===window.__routeChatQA.node && document.querySelector('[data-ees-chat-surface]').contains(window.__routeChatQA.node)"))
            self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'),self.browser.evaluate('window.__routeChatQA.draft'))
            self.assertEqual(self.browser.evaluate('window.__eesSourceShellV1.screen().chatId'),self.browser.evaluate('window.__routeChatQA.chatId'))
            labels.append(label)
        catalog_menu = '#ees-work-entry [data-action=tools]'
        frame_monitor.begin_native_return(self, 'native-return', selector=catalog_menu,
            native='skills', destination='tools', previous='procedures')
        self.step('native-return', catalog_menu,
                  "location.pathname === '/c/existing-chat' && document.querySelector('[data-api-screen=list] [data-api-action=create]')")
        self.wait("window.__eesSourceFrameEvidence.samples.some(sample=>sample.label==='native-return' && sample.rightPanels.includes('tools') && sample.menuCurrent.length===1 && sample.menuCurrent[0].key==='tools')")
        frame_monitor.end_native_return(self)
        labels.append('native-return')
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), self.browser.evaluate('window.__routeChatQA.draft'))
        self.click('.ees-settings-trigger')
        self.step('admin-open', '[data-action=native_open][data-native-id=admin]',
                  "document.querySelector('#settings-tabs-container [role=tab][aria-controls=tab-admin-general][aria-selected=true]')")
        labels.append('admin-open')
        self.step('admin-return', '#settings-tabs-container > button',
                  "!document.querySelector('#settings-tabs-container') && document.querySelector('#ees-work-designer')")
        labels.append('admin-return')

        evidence = frame_monitor.collect(self, labels=labels)
        directory = self.screenshot('source-shell-all-navigation-final')
        evidence['scope'] = 'Real packaged source frontend and physical CDP clicks; every animation frame, synthetic Native session/data, real temporary workflow service. Retained Native settings dialog is intentional.'
        evidence['counts'] = {label: sum(item['label'] == label for item in evidence['samples'])
                              for label in labels}
        evidence['native_bad_visible'] = sum(bool(item['legacy']) for item in evidence['samples'])
        evidence['ees_loading_after_initial'] = sum(
            item['loadingGuard'] and bool(item['menuLoading'] or item['panelLoading'])
            for item in evidence['samples'])
        (directory / 'source-shell-all-navigation-frames.json').write_text(
            json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertNotIn('/workspace/tools', {row['path'] for row in evidence['samples']})
        frame_monitor.assert_clean(self, evidence, labels=labels)
        self.assertEqual(self.server.completions, [], 'Navigation must not submit a conversation')

        # Negative control proves that the same observer catches even one frame
        # of retired Native chrome. It runs only after the product evidence was
        # frozen and is never counted as a product navigation or UI success.
        frame_monitor.mark(self, 'monitor-negative-control')
        self.browser.evaluate("""new Promise(resolve=>{
          const node=document.createElement('div');node.className='sidebar-new-chat-icon';
          node.style.cssText='position:fixed;top:0;left:0;width:80px;height:80px;background:red;z-index:999999';
          document.body.append(node);
          requestAnimationFrame(()=>requestAnimationFrame(()=>{node.remove();resolve(true);}));
        })""")
        negative = self.browser.evaluate("window.__eesSourceFrameEvidence.samples.filter(s=>s.label==='monitor-negative-control')")
        self.assertTrue(any(item['legacy'] for item in negative), 'Frame detector missed its visible negative control')
        (directory / 'source-shell-monitor-negative-control.json').write_text(
            json.dumps(negative, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
