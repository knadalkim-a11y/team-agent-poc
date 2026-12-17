"""Built Native authoring UI with real workspace/operations SQLite commands.

Reconstructed from retained session source/patch text after workspace loss;
requires new verification and new screenshots. Native session and external read
transport are synthetic. The complete CLI gate verifies real login separately.
"""
import asyncio
import base64
from copy import deepcopy
import importlib
import json
from pathlib import Path
import threading
import time
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
from uuid import UUID, uuid4

from ees_work_integrated_fixture import IntegratedNativeCase, SyntheticAuthoredNative
from native_ui_fixture import MODELS, NativeUIHandler
from test_ees_helper_chat_native import install_helper_status_fixture


class FigmaAuthoringNativeTests(IntegratedNativeCase):
    def test_figma_b2_ems_procedure_overview_matches_its_saved_definition(self):
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_initialized_author_list()
        item = next(row for row in self.state()['workflows'] if row['name'] == '배포 산출물 점검')
        self.click('[data-author-action=open][data-id="' + item['id'] + '"]')
        self.wait("document.querySelector('.ew-author-definition-head .ew-author-tag') && document.querySelector('.ew-work-content .ew-stage-list')")
        self.assertEqual(self.text('.ew-author-definition-head h2'), item['name'])
        self.assertEqual((self.read('.ew-author-definition-head .ew-author-tag', 'dataset.state'), self.text('.ew-author-definition-head .ew-author-tag')), ('draft', '미게시'))
        self.assertEqual(self.browser.evaluate("Array.from(document.querySelectorAll('.ew-author-tabs [role=tab]'), e=>e.textContent.trim())"),
                         ['업무 내용', '시험해 보기', '판정 단어', '게시 기록'])
        self.screenshot('parity-b2-ems-procedure-1920')

    def publish_from_editor(self):
        if not self.read('[data-author-action=publish]', 'disabled'):
            self.click('[data-author-action=publish]')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.status === 'published'")
        self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")

    def wait_for_publication(self):
        self.wait("document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        key = self.browser.evaluate("window.__eesNativeWorkV1.captureReference().workflow_id")
        saved = self.state(workflow_id=key)['workflow']
        self.assertTrue(saved['published_version'])
        self.assertEqual(saved['published_version'], max(v['version'] for v in saved['versions']))
        self.click('[data-author-action=tab][data-tab=history]')
        self.wait("document.querySelector('.ew-author-history')?.textContent.includes(" + json.dumps('게시 v' + str(saved['published_version'])) + ")")

    def open_job_tool_setup(self, candidate=None):
        self.click('[data-author-action=job_tool_setup]')
        self.wait("document.querySelector('#ees-work-dialog[open] [data-job-tool-candidate]')")
        if candidate:
            self.click('[data-job-tool-candidate="' + candidate + '"]')

    def job_tool_value(self, argument, value):
        selector = '[data-job-tool-value="' + argument + '"]'
        # Open the real disclosure control when an optional question is tucked
        # away; never change its open/disabled DOM properties for the test.
        while not self.read(selector, 'checkVisibility()'):
            self.click('#ees-work-dialog details:not([open]) > summary')
        runtime = '[data-job-tool-runtime="' + argument + '"]'
        if self.read(runtime, 'checked'):
            self.click(runtime)
        while not self.read(selector, 'checkVisibility()'):
            self.click('#ees-work-dialog details:not([open]) > summary')
        self.fill(selector, value)

    def authoring_viewport(self, width, height, *, overlay):
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === ' + str(width) + ' && innerHeight === ' + str(height))
        self.viewport_applied()
        shell = "document.querySelector('[data-ees-source-shell]')"
        state = shell + ".dataset.eesChatState"
        if overlay:
            self.wait("['overlay','closed'].includes(" + state + ")")
            if self.browser.evaluate(state + " === 'overlay'"):
                self.click('[data-ees-chat-close]')
            self.wait(state + " === 'closed'")
        else:
            self.wait("['closed','docked'].includes(" + state + ")")
            if self.browser.evaluate(state + " === 'closed'"):
                self.click('[data-ees-chat-toggle]')
            self.wait(state + " === 'docked'")
        # Some flows explicitly expanded the rail for navigation before sizing.
        # Set the comparison geometry with the same button a user would use.
        compact = json.dumps(str(width < 1440).lower())
        sidebar = "document.querySelector('[data-ees-source-sidebar]')"
        if self.browser.evaluate(sidebar + ".dataset.compact !== " + compact):
            self.click('[data-ees-sidebar-toggle]')
        self.wait(sidebar + ".dataset.compact === " + compact)
        self.wait("""(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect();
            const sidebar = rect('[data-ees-source-sidebar]'), work = rect('[data-ees-work-surface]'),
                  chat = rect('[data-ees-chat-surface]'), state = document.querySelector('[data-ees-source-shell]').dataset.eesChatState;
            const right = state === 'docked' ? chat.left : innerWidth;
            const settled = ['[data-ees-source-sidebar]', '.ees-chat-space', '[data-ees-chat-surface]'].every(selector =>
                document.querySelector(selector).getAnimations().every(animation=>!animation.pending&&animation.playState!=='running'));
            return settled && Math.abs(work.left - sidebar.right) <= 1 && Math.abs(work.right - right) <= 1 &&
                work.width > 0 && Math.abs(sidebar.width - (innerWidth < 1440 ? 56 : 256)) <= 1;
        })()""")

    def test_manual_publication_of_incomplete_procedure_and_unpublish_from_editor(self):
        self.open_initialized_author_list()
        created = self.command('create_workflow', system_id='EMS', name='미완성 게시 검증')
        key = created['workflow_id']
        self.refresh()
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.wait("document.querySelector('.ew-author-definition-head .ew-author-tag')?.dataset.state === 'draft'")
        self.assertEqual(self.text('.ew-author-definition-head .ew-author-tag'), '미게시')
        self.assertEqual(self.text('[data-author-action=save]'), '저장')
        self.assertTrue(self.read('[data-author-action=save]', 'disabled'))
        self.assertEqual(self.text('[data-author-status]'), '저장됨')
        self.assertFalse(self.read('[data-author-action=publish]', 'disabled'))
        # The procedure opens with its name, category and purpose folded into one line.
        self.assertEqual(self.read('.ew-content-overview', 'dataset.infoOpen'), 'false')
        self.assertFalse(self.read('#ew-procedure-info', 'checkVisibility()'))
        self.assertIn('업무 목적 없음', self.text('.ew-procedure-brief'))
        self.assertFalse(self.read('.ew-procedure-brief-close', 'isConnected'))
        # Saving a blank name while the fields are folded opens them and says what is missing; nothing is written.
        self.open_procedure_info()
        self.assertEqual(self.read('.ew-procedure-brief-close', 'ariaExpanded'), 'true')
        self.click('#ew-procedure-info [name=overview_name]'); self.key('a', 65, 2); self.key('Backspace', 8); self.key('Tab', 9)
        self.assertEqual(self.read('#ew-procedure-info [name=overview_name]', 'value'), '')
        self.click('.ew-procedure-brief-close')
        self.wait("document.querySelector('.ew-content-overview')?.dataset.infoOpen === 'false'")
        writes = len(self.server.workspace_commands)
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('.ew-content-overview')?.dataset.infoOpen === 'true'")
        self.assertTrue(self.browser.evaluate("document.querySelector('#ew-procedure-info [name=overview_name]').matches(':invalid')"))
        self.assertEqual([body['action'] for body in self.server.workspace_commands[writes:] if body['action'] != 'save_ui'], [])
        self.assertEqual(self.state(workflow_id=key)['workflow']['draft']['name'], '미완성 게시 검증')
        self.fill('#ew-procedure-info [name=overview_name]', '미완성 게시 검증')
        self.fill('#ew-procedure-info [name=overview_description]', '작성 중인 절차도 목록에 표시')
        self.assertEqual(self.text('[data-author-status]'), '저장하지 않은 변경 있음')
        self.click('[data-author-action=save]')
        self.wait("!document.querySelector('#ew-summary-editor') && document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        saved = self.state(workflow_id=key)['workflow']
        self.assertEqual(saved['draft']['description'], '작성 중인 절차도 목록에 표시')
        # 저장 keeps the draft only; 게시 is its own command.
        self.assertIsNone(saved['published_version'])
        writes = len(self.server.workspace_commands)
        self.click('[data-author-action=publish]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.status === 'published'")
        commands = self.server.workspace_commands[writes:]
        self.assertEqual([body['action'] for body in commands if body['action'] != 'save_ui'], ['publish_workflow'])
        self.assertEqual(self.state(workflow_id=key)['workflow']['published_version'], 1)
        self.assertEqual(self.read('.ew-author-definition-head .ew-author-tag', 'dataset.state'), 'published')
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-status] [data-author-action=view_in_work]')"))
        self.screenshot('procedure-manual-publication-incomplete')
        self.authoring_viewport(360, 768, overlay=True)
        self.assertLessEqual(self.browser.evaluate("document.querySelector('.ew-author').scrollWidth-document.querySelector('.ew-author').clientWidth"), 1)
        self.screenshot('procedure-manual-publication-narrow')
        self.assertTrue(self.read('.ew-author-definition-head .ew-author-tag', 'checkVisibility()'))
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_procedure_info()
        self.fill('#ew-procedure-info [name=overview_description]', '게시하지 않고 저장한 내용')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        draft_only = self.state(workflow_id=key)['workflow']
        self.assertEqual(draft_only['published_version'], 1)
        self.assertEqual(draft_only['published']['description'], '작성 중인 절차도 목록에 표시')
        self.assertIn('게시 안 한 변경 있음', self.text('.ew-author-definition-head .ew-author-muted'))
        # 게시 with unsaved edits saves and publishes them in one command.
        self.open_procedure_info()
        self.fill('#ew-procedure-info [name=overview_description]', '게시하며 저장한 최신 내용')
        writes = len(self.server.workspace_commands)
        self.click('[data-author-action=publish]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.status === 'published'")
        commands = [body for body in self.server.workspace_commands[writes:] if body['action'] != 'save_ui']
        self.assertEqual([(body['action'], body.get('publication_state')) for body in commands], [('save_draft', 'published')])
        published = self.state(workflow_id=key)['workflow']
        self.assertEqual(published['published_version'], 2)
        self.assertEqual(published['published']['description'], '게시하며 저장한 최신 내용')
        self.assertNotIn('게시 안 한 변경 있음', self.text('.ew-author-definition-head .ew-author-muted'))
        self.click('[data-action=mode][data-mode=work]')
        self.wait('document.querySelector(' + json.dumps('[data-action=workflow][data-workflow-id="' + key + '"]') + ')')
        self.click('[data-action=mode][data-mode=author]')
        self.wait("document.querySelector('.ew-author-definition-head .ew-author-tag')?.dataset.state === 'published'")
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action=unpublish]')
        self.wait("document.querySelector('.ew-author-definition-head .ew-author-tag')?.dataset.state === 'draft'")
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('.ew-procedure-menu>summary')"))
        self.assertEqual(self.text('.ew-author-definition-head .ew-author-muted'), 'EMS')
        hidden = self.state(workflow_id=key)['workflow']
        self.assertIsNone(hidden['published_version'])
        self.assertEqual(len(hidden['versions']), 2)
        self.click('[data-action=mode][data-mode=work]')
        self.wait('!document.querySelector(' + json.dumps('[data-action=workflow][data-workflow-id="' + key + '"]') + ')')
        self.screenshot('procedure-manual-unpublication')

    def test_authoring12_empty_rules_spacing_and_wrapped_guidance(self):
        """Figma 1902:3197 text/divider positions, without overlapping hit areas."""
        self.open_initialized_author_list()
        key = self.author(name='판정 규칙 간격 검증', jobs=1)
        self.refresh()
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.wait("window.__eesNativeWorkV1.captureReference().workflow_id === " + json.dumps(key))
        original = deepcopy(self.state(workflow_id=key)['workflow'])
        writes = len(self.server.workspace_commands)
        observations = []
        for width in (1366, 480, 360):
            self.authoring_viewport(width, 768, overlay=width <= 480)
            self.click('[data-author-action=tab][data-tab=rules]')
            self.wait("document.querySelector('.ew-author-rule-card>.ew-author-empty')")
            directory = self.screenshot('a12-rules-empty-' + str(width))
            geometry = self.browser.evaluate("""(() => {
                const card=document.querySelector('.ew-author-rule-card'),
                    title=card.querySelector('h3').getBoundingClientRect(),
                    guidance=card.querySelector('.ew-author-empty p:last-child'),
                    link=card.querySelector('.ew-author-empty+.ew-author-link'),
                    policy=document.querySelector('.ew-author-rule-policy'),
                    text=guidance.getBoundingClientRect(),button=link.getBoundingClientRect(),
                    style=getComputedStyle(link),range=document.createRange(),
                    scroll=document.querySelector('.ew-author-scroll');
                range.selectNodeContents(guidance);
                const lines=[...range.getClientRects()];
                return {
                    panelWidth:document.querySelector('[data-ees-work-surface]').getBoundingClientRect().width,
                    linkTextTop:button.top+parseFloat(style.borderTopWidth)+parseFloat(style.paddingTop)-title.top,
                    policyTop:policy.getBoundingClientRect().top-title.top,
                    linkHeight:button.height,guidanceHeight:text.height,guidanceLine:parseFloat(getComputedStyle(guidance).lineHeight) || parseFloat(getComputedStyle(guidance).fontSize),
                    lines:new Set(lines.map(line=>Math.round(line.top))).size,
                    overlap:text.bottom-button.top,
                    clipped:lines.some(r=>r.bottom>text.bottom+1||r.right>text.right+1),
                    overflow:scroll.scrollWidth-scroll.clientWidth,
                    policyIcon:getComputedStyle(policy.querySelector('summary'),'::before').backgroundImage
                };
            })()""")
            observations.append({'width': width, **geometry})
            (directory / 'a12-rules-empty-geometry.json').write_text(
                json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            self.assertLessEqual(geometry['overlap'], .5, geometry)
            self.assertFalse(geometry['clipped'], geometry)
            self.assertLessEqual(geometry['overflow'], 1, geometry)
            self.assertGreaterEqual(geometry['linkHeight'], 34, geometry)
            self.assertGreaterEqual(geometry['lines'], 1, geometry)
            self.assertGreaterEqual(geometry['guidanceHeight'], geometry['guidanceLine'] * geometry['lines'] - 1, geometry)
            self.assertIn('/_ees14/v4/f0554.svg', geometry['policyIcon'])
            if width == 1366:
                self.assertAlmostEqual(geometry['panelWidth'], 830, delta=1, msg=geometry)
                self.assertGreater(geometry['linkTextTop'], 0, geometry)
                self.assertGreater(geometry['policyTop'], geometry['linkTextTop'], geometry)
            self.click('.ew-author-rule-policy>summary')
            self.wait("document.querySelector('.ew-author-rule-policy').open")
            self.click('.ew-author-rule-policy>summary')
            self.click('.ew-author-rule-card>.ew-author-link')
            self.wait("document.querySelector('.ew-work-content')")
            stored = self.state(workflow_id=key)['workflow']
            commands = self.server.workspace_commands[writes:]
            observations[-1].update(workflowUnchanged=stored == original,
                                    workspaceActions=[body.get('action') for body in commands])
            (directory / 'a12-rules-empty-geometry.json').write_text(
                json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            self.assertEqual(stored, original)
            # Opening a workflow legitimately remembers its private selection
            # through debounced save_ui; shared workflow/run writes are forbidden.
            self.assertEqual([body for body in commands if body.get('action') != 'save_ui'], [])

    def test_c66_job_methods_arguments_d5_and_read_only_at_480_and_1366(self):
        """C66 uses real controls/SQLite; installed Confluence metadata is synthetic."""
        # Verify the browser's own Enter activation independently of product
        # handlers; this temporary bare button exists only in the test fixture.
        self.browser.evaluate("""(() => {
            const button=document.createElement('button');button.id='c66-native-enter-probe';
            button.type='button';button.textContent='Native Enter 검증';
            button.style.cssText='position:fixed;top:8px;left:8px;z-index:2147483647';
            button.events=[];for(const type of ['keydown','keypress','click','keyup'])
                button.addEventListener(type,event=>button.events.push({type:event.type,key:event.key||'',charCode:event.charCode||0,trusted:event.isTrusted}));
            document.body.append(button);
        })()""")
        self.click('#c66-native-enter-probe')
        self.browser.evaluate("document.querySelector('#c66-native-enter-probe').events=[]")
        self.key('Enter', 13)
        enter_probe = self.browser.evaluate("document.querySelector('#c66-native-enter-probe').events")
        self.browser.evaluate("document.querySelector('#c66-native-enter-probe').remove()")
        self.assertEqual(len([event for event in enter_probe if event['type'] == 'click']), 1, enter_probe)
        self.assertEqual([event['charCode'] for event in enter_probe if event['type'] == 'keypress'], [13], enter_probe)
        self.assertTrue(all(event['trusted'] for event in enter_probe), enter_probe)
        native = importlib.import_module(self.backend.__package__ + '.ees_workflow_native')
        source = (Path(__file__).resolve().parents[1] / 'agent-pack/skills/confluence-read/scripts/confluence_tool.py').read_text(encoding='utf-8')
        schemas = {
            'search_pages': {'type': 'object', 'properties': {
                'query': {'type': 'string'}, 'space_key': {'type': 'string', 'default': ''},
                'limit': {'type': 'integer', 'default': 5}}, 'required': ['query']},
            'get_page': {'type': 'object', 'properties': {'page_id': {'type': 'string'}}, 'required': ['page_id']},
        }
        reference = {'tool_id': 'c66-installed-confluence', 'revision': 1,
                     'content_hash': native.MANAGED_READ_SOURCE_HASHES['confluence'],
                     'schema_hash': 'b' * 64, 'config_hash': 'c' * 64, 'environment': 'd' * 64}

        async def managed():
            return [{'id': reference['tool_id'], 'content': source}]

        async def inspect(actor, tool_id, function):
            return {'reference': {**reference, 'function': function}, 'schema': schemas[function], 'state': 'allowed'}

        self.bridge.managed_tools, self.bridge.inspect = managed, inspect
        self.server.workflow.group_lookup = lambda _: [{'id': 'c66-readers', 'name': '합성 조회 팀'}]
        self.server.workflow.group_list_lookup = lambda: [{'id': 'c66-readers', 'name': '합성 조회 팀'}]
        items = asyncio.run(self.server.workflow.shared_tools.discover(self.server.user))
        # This is the same approved-metadata fixture as B10, not a registration
        # or a call to a user's Native tool. Workflow saves below use real APIs.
        with self.server.workflow._db(write=True) as db:
            for item in items:
                if item['target'] != 'Confluence':
                    continue
                item.update(state='available', version=1, revision=1, group_ids=['c66-readers'], responsible_user_id=self.server.user['id'])
                db.execute('INSERT INTO work_shared_tools VALUES(?,?,?)', (item['id'], 1, json.dumps(item, ensure_ascii=False)))
                db.execute('INSERT INTO work_shared_tool_versions VALUES(?,?,?)', (item['id'], 1, json.dumps({
                    'version': 1, 'at': 1792051200, 'input_schema': item['input_schema'],
                    'output_schema': item['output_schema'], 'reference': item['reference']}, ensure_ascii=False)))
        observations = []

        def capture(label):
            self.wait("[...document.querySelectorAll('#ees-work-designer,#ees-work-dialog')].every(surface=>surface.getAnimations({subtree:true}).every(animation=>!animation.pending&&animation.playState!=='running'))")
            observed = self.browser.evaluate("""(() => {
                const scroll=document.querySelector('.ew-author-scroll'), active=document.activeElement;
                const bounds=selector=>{const element=document.querySelector(selector);if(!element)return null;const r=element.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
                return {viewport:[innerWidth,innerHeight],overflow:scroll.scrollWidth-scroll.clientWidth,
                    method:document.querySelector('.ew-job-method [name=mode]:checked')?.value,
                    renderedMethod:document.querySelector('.ew-job-main')?.dataset.jobMode,
                    workflowListBack:!!document.querySelector('.ew-author-scroll > [data-author-action=list]'),
                    guidance:bounds('#ew-author-node [name=job_guidance]'),completion:bounds('#ew-author-node [name=completion_rule]'),
                    methodBounds:bounds('.ew-job-method>div'),nameBounds:bounds('#ew-author-node [name=name]'),
                    focus:{action:active?.dataset.authorAction,id:active?.dataset.id,name:active?.name},
                    factoryTabs:document.querySelectorAll('.ew-author-factories').length,
                    methodLabels:[...document.querySelectorAll('.ew-job-method [name=mode]')].map(e=>e.parentElement.querySelector('span').textContent),
                    resultChoices:[...document.querySelectorAll('[name=result_confirmation]')].map(e=>({value:e.value,checked:e.checked,disabled:e.disabled})),
                    retiredControls:document.querySelectorAll('.ew-job-detail .ew-job-arguments,.ew-job-detail [data-author-action=job_section]').length,
                    cards:[...document.querySelectorAll('.ew-job-detail #ew-author-node > .ew-job-card')].map(e=>{const s=getComputedStyle(e);return {border:s.borderTopWidth,radius:s.borderTopLeftRadius};}),
                    mainPadding:getComputedStyle(document.querySelector('.ew-job-main')).padding,
                    inputFont:getComputedStyle(document.querySelector('#ew-author-node [name=name]')).fontSize,
                    dialogOverflow:document.querySelector('#ees-work-dialog')?document.querySelector('#ees-work-dialog').scrollWidth-document.querySelector('#ees-work-dialog').clientWidth:0};
            })()""")
            self.assertLessEqual(observed['overflow'], 1, observed)
            self.assertLessEqual(observed['dialogOverflow'], 1, observed)
            self.assertEqual(observed['factoryTabs'], 0, observed)
            self.assertEqual(observed['methodLabels'], ['사람이 확인', '도구로 처리'])
            self.assertEqual(observed['retiredControls'], 0, observed)
            self.assertTrue(all(card == {'border': '0px', 'radius': '0px'} for card in observed['cards']), observed)
            self.assertEqual(observed['mainPadding'], '0px', observed)
            self.assertEqual(observed['inputFont'], '13px', observed)
            self.assertFalse(observed['workflowListBack'], observed)
            self.assertAlmostEqual(observed['nameBounds']['height'], 39, delta=.5, msg=observed)
            self.assertAlmostEqual(observed['methodBounds']['height'], 35, delta=.5, msg=observed)
            # A pending method-change confirmation keeps the old body while
            # the browser radio already reflects the user's proposed choice.
            if observed['renderedMethod'] == 'human':
                self.assertAlmostEqual(observed['guidance']['height'], 64, delta=.5, msg=observed)
                self.assertAlmostEqual(observed['completion']['height'], 39, delta=.5, msg=observed)
            observed['label'] = label; observations.append(observed)
            directory = self.screenshot(label)
            (directory / 'c66-job-detail-observations.json').write_text(json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            (directory / 'c66-native-enter-events.json').write_text(json.dumps(enter_probe, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

        for width in (1366, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.navigate('/c/existing-chat')
            self.wait("document.querySelector('#ees-work-entry')")
            self.open_sidebar()
            self.open_initialized_author_list()
            key = self.author(name='12판 작업 상세 ' + str(width), jobs=1)
            initial = self.state(workflow_id=key)['workflow']
            original = deepcopy(initial['draft'])
            original['authoring_review'] = {'inputs': True, 'rules': False}
            manual = {'id': 'manual-note', 'name': '직접 만든 메모', 'type': 'text', 'scope': 'run', 'required': False}
            original['nodes']['job-0'].update(inputs=[manual], description='별도로 작성한 설명',
                deadline_notes='기존 기한 메모', completion={'rule': '필요한 자료가 맞는지 확인합니다.\n\n둘째 줄: 확인 근거를 보존합니다.', 'extension': {'keep': '원문 기준'}})
            self.command('save_draft', workflow_id=key, expected_revision=initial['revision'], definition=original)
            self.refresh()
            self.click('[data-author-action=open][data-id="' + key + '"]')
            self.wait("window.__eesNativeWorkV1.captureReference().workflow_id === " + json.dumps(key))
            self.assertEqual(self.text('.ew-author-definition-head h2'), '12판 작업 상세 ' + str(width))
            # The stage header is 52px with a circular ordinal; the ordinal is 24px since
            # design mock 22 revision 1 (2026-11-26, the same circle on every screen). This
            # check runs before opening the detail, against real rendered CSS.
            stage_geometry = self.browser.evaluate("""(() => {
                const head=document.querySelector('.ew-stage-head'),number=head.querySelector('.ew-author-stage-number'),r=number.getBoundingClientRect(),s=getComputedStyle(number);
                const radius=parseFloat(s.borderTopLeftRadius)*(s.borderTopLeftRadius.endsWith('%')?r.width/100:1);
                return {height:head.getBoundingClientRect().height,number:{width:r.width,height:r.height,border:s.borderTopWidth,radius}};
            })()""")
            self.assertAlmostEqual(stage_geometry['height'], 52, delta=.5, msg=stage_geometry)
            self.assertEqual(stage_geometry['number'], {'width': 24, 'height': 24, 'border': '1px', 'radius': 12})
            self.open_author_job_ui('job-0')
            self.authoring_viewport(width, 768, overlay=width <= 480)
            self.assertIn('검증 단계', self.text('.ew-job-detail-header'))
            self.assertEqual(self.read('#ew-author-node [name=name]', 'maxLength'), 160)
            self.assertIn('무엇을 확인하나요', self.text('.ew-job-main'))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=result_confirmation]')"))
            merged = original['nodes']['job-0']['instructions'] + '\n\n별도로 작성한 설명'
            self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), merged)
            self.assertEqual(self.read('#ew-author-node [name=completion_rule]', 'value'), original['nodes']['job-0']['completion']['rule'])
            capture('c66-b3-human-' + str(width))
            # Viewing the merged guidance does not rewrite either stored source.
            self.assertEqual(self.state(workflow_id=key)['workflow']['draft'], original)
            self.click('.ew-job-method [name=mode][value=human]')
            self.key('ArrowRight', 39)
            self.wait("document.querySelector('.ew-job-method [value=tool]')?.checked")
            self.assertIn('도구를 연결하면 결과 확인 방식을 정할 수 있습니다.', self.text('.ew-job-main'))
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[name=result_confirmation]')].map(e=>({value:e.value,checked:e.checked,disabled:e.disabled}))"), [
                {'value': 'manual', 'checked': True, 'disabled': True},
                {'value': 'automatic', 'checked': False, 'disabled': True},
            ])
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=completion_rule],.ew-job-tool-output')"))
            capture('c66-b3-tool-unconnected-' + str(width))
            self.open_job_tool_setup('shared:managed-search_pages')
            self.job_tool_value('query', '취소할 검색어')
            before = deepcopy(self.state(workflow_id=key)['workflow'])
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ees-work-dialog') && document.activeElement?.matches('[data-author-action=job_tool_setup]')")
            self.assertEqual(self.state(workflow_id=key)['workflow'], before)
            self.assertIn('도구를 연결하면 결과 확인 방식을 정할 수 있습니다.', self.text('.ew-job-main'))
            # Native keyboard activation opens the actual modal; its focus and
            # Escape return contract replace the retired details picker.
            for key_name, key_code in (('Enter', 13), (' ', 32)):
                self.key(key_name, key_code)
                self.wait("document.querySelector('#ees-work-dialog[open] [data-job-tool-candidate]')")
                self.assertTrue(self.browser.evaluate("document.querySelector('#ees-work-dialog').contains(document.activeElement)"))
                self.key('Escape', 27)
                self.wait("!document.querySelector('#ees-work-dialog') && document.activeElement?.matches('[data-author-action=job_tool_setup]')")
            self.open_job_tool_setup('shared:managed-search_pages')
            self.job_tool_value('query', '설치 가이드')
            self.job_tool_value('limit', '숫자 아님')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.assertTrue(self.read('#ees-work-dialog', 'open'))
            self.assertEqual(self.read('[data-job-tool-value=limit]', 'ariaInvalid'), 'true')
            self.job_tool_value('limit', '0')
            self.assertNotEqual(self.read('[data-job-tool-value=limit]', 'ariaInvalid'), 'true')
            capture('c66-b3-tool-picker-' + str(width))
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog')")
            self.assertIn('설치 가이드', self.text('.ew-job-main'))
            self.assertTrue(self.read('[name=result_confirmation][value=manual]', 'checked'))
            self.assertTrue(self.read('[name=result_confirmation][value=automatic]', 'disabled'))
            self.assertTrue(self.read('#ew-author-node [name=completion_rule]', 'checkVisibility()'))
            badge_values = "[...document.querySelectorAll('.ew-job-detail .ew-author-tag:not([data-state=review_required])')].map(tag=>tag.textContent.trim())"
            self.assertEqual(self.browser.evaluate(badge_values), ['v1'])
            self.assertTrue(self.read('.ew-job-tool-summary .ew-job-output', 'checkVisibility()'))
            capture('c66-b3-tool-connected-' + str(width))
            self.click('[data-author-action=save]')
            self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
            stored = self.state(workflow_id=key)['workflow']['draft']
            self.assertEqual(stored['nodes']['job-0']['argument_bindings']['query'], {'constant': '설치 가이드'})
            self.assertEqual(stored['nodes']['job-0']['argument_bindings']['limit'], {'constant': 0})
            self.assertIn(manual, stored['nodes']['job-0']['inputs'])
            self.assertEqual(stored['nodes']['job-0']['description'], original['nodes']['job-0']['description'])
            self.assertEqual(stored['nodes']['job-0']['instructions'], original['nodes']['job-0']['instructions'])
            self.assertEqual(stored['nodes']['job-0']['deadline_notes'], original['nodes']['job-0']['deadline_notes'])
            self.assertEqual(stored['nodes']['job-0']['completion'], original['nodes']['job-0']['completion'])
            self.assertEqual(stored['authoring_review'], original['authoring_review'])
            self.click('.ew-procedure-menu>summary')
            self.click('[data-author-action=validate]')
            self.wait("document.querySelector('.ew-author-validation')")
            self.assertTrue(self.state(workflow_id=key)['workflow']['validation']['errors'])
            self.assertFalse(self.read('[data-author-action=publish]', 'disabled'))
            self.click('[data-author-action=tab][data-tab=content]')
            self.open_author_job_ui('job-0')
            self.open_job_tool_setup()
            self.assertEqual(self.read('[data-job-tool-value=limit]', 'value'), '0')
            self.job_tool_value('limit', '5')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog')")
            self.click('[data-author-action=save]')
            self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
            saved_tool = deepcopy(self.state(workflow_id=key)['workflow'])
            clean_status = self.text('[data-author-status]')
            for cancel in (False, True):
                self.open_job_tool_setup()
                if cancel:
                    self.job_tool_value('query', '버릴 변경')
                self.click('#ees-work-dialog [data-dialog-cancel]' if cancel else '#ees-work-dialog [data-dialog-confirm]')
                self.wait("!document.querySelector('#ees-work-dialog')")
                self.assertEqual(self.state(workflow_id=key)['workflow'], saved_tool)
                self.assertEqual(self.text('[data-author-status]'), clean_status)
            self.click('.ew-procedure-menu>summary')
            self.click('[data-author-action=validate]')
            self.wait("document.querySelector('[data-author-action=publish]')?.disabled===false")
            self.assertEqual(self.state(workflow_id=key)['workflow']['validation']['errors'], [])
            saved_tool = deepcopy(self.state(workflow_id=key)['workflow'])
            self.click('[data-author-action=tab][data-tab=content]')
            self.open_author_job_ui('job-0')
            writes = len(self.server.workspace_commands)
            reference['config_hash'] = 'e' * 64
            self.refresh()
            unavailable = '도구 확인 필요 · 관리자에게 입력·결과와 연결 설정 확인을 요청하세요.'
            self.wait("document.querySelector('.ew-job-tool-state')?.textContent.includes(" + json.dumps(unavailable) + ")")
            self.assertIn(unavailable, self.text('.ew-job-tool-state'))
            self.assertEqual(self.text('.ew-job-tool-state strong'), '지금은 이 작업을 실행할 수 없습니다')
            self.assertEqual(self.browser.evaluate(badge_values), [])
            self.assertEqual(self.text('.ew-job-tool-name [data-state=review_required]'), '도구 확인 필요')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-job-output')"))
            notice_geometry = self.browser.evaluate("""(()=>{const name=document.querySelector('.ew-job-tool-name'),notice=document.querySelector('.ew-job-tool-state'),values=document.querySelector('.ew-job-values'),icon=notice.querySelector('img'),r=icon.getBoundingClientRect();return {ordered:name.getBoundingClientRect().bottom<=notice.getBoundingClientRect().top&&notice.getBoundingClientRect().bottom<values.getBoundingClientRect().top,icon:{src:icon.getAttribute('src'),width:r.width,height:r.height,loaded:icon.complete&&icon.naturalWidth>0}}})()""")
            self.assertTrue(notice_geometry['ordered'], notice_geometry)
            self.assertTrue(notice_geometry['icon']['src'].endswith('/676c3.svg'), notice_geometry)
            self.assertEqual({key: notice_geometry['icon'][key] for key in ('width', 'height', 'loaded')}, {'width': 16, 'height': 16, 'loaded': True})
            self.assertTrue(self.read('.ew-job-tool-state [data-author-action=shared_open]', 'checkVisibility()'))
            self.assertIn('설치 가이드', self.text('.ew-job-main'))
            capture('c66-b3-tool-review-required-' + str(width))
            current_state = self.server.workflow.workspace_state

            async def read_only_state(user, **query):
                result = await current_state(user, **query)
                if result.get('workflow'):
                    result['workflow']['can_edit'] = False; result['workflow']['can_manage'] = False
                result['capabilities']['is_admin'] = False
                return result

            with patch.object(self.server.workflow, 'workspace_state', side_effect=read_only_state):
                self.refresh()
                self.wait("document.querySelector('.ew-job-method [value=tool]')?.disabled")
                self.assertIn(unavailable, self.text('.ew-job-tool-state'))
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-job-tool-state [data-author-action=shared_open]')"))
                self.assertEqual(self.read('#ew-author-node [name=name]', 'value'), saved_tool['draft']['nodes']['job-0']['name'])
                self.assertTrue(self.browser.evaluate("!document.querySelector('[data-author-action=job_tool_setup]') || document.querySelector('[data-author-action=job_tool_setup]').disabled"))
                self.assertTrue(self.read('[name=result_confirmation][value=manual]', 'disabled'))
                self.assertIn('설치 가이드', self.text('.ew-job-main'))
                capture('c66-b3-read-only-' + str(width))
            self.assertEqual(self.state(workflow_id=key)['workflow'], saved_tool)
            self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])
            reference['config_hash'] = 'c' * 64
            self.refresh()
            self.wait("document.querySelector('.ew-job-method [value=tool]')?.disabled===false")
            self.click('.ew-job-method [name=mode][value=human]')
            self.wait("document.querySelector('#ees-work-dialog[open]')")
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('#ees-work-dialog-body')"))
            capture('c66-b3-method-change-confirm-' + str(width))
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ees-work-dialog') && document.activeElement?.matches('.ew-job-method [name=mode][value=tool]')")
            self.assertTrue(self.read('.ew-job-method [value=tool]', 'checked'))
            self.assertEqual(self.state(workflow_id=key)['workflow'], saved_tool)
            self.click('.ew-job-method [name=mode][value=human]')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('.ew-job-method [value=human]')?.checked")
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=job_tool_setup],[name=result_confirmation]')"))
            self.fill('#ew-author-node [name=job_guidance]', '두 원문을 확인하고 편집한 안내')
            self.click('[data-author-action=save]')
            self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
            cleaned = self.state(workflow_id=key)['workflow']['draft']
            job = cleaned['nodes']['job-0']
            self.assertEqual(job['inputs'], [manual])
            self.assertNotIn('shared_tool_id', job)
            self.assertNotIn('shared_tool_generated', job)
            self.assertEqual(job['argument_bindings']['query'], {'constant': '설치 가이드'})
            self.assertEqual(job['argument_bindings']['limit'], {'constant': 5})
            self.assertEqual(job['result_block'], 'human_confirm')
            self.assertEqual(job['instructions'], '두 원문을 확인하고 편집한 안내')
            self.assertFalse(job.get('description'))
            self.assertEqual(job['deadline_notes'], original['nodes']['job-0']['deadline_notes'])
            self.assertEqual(job['completion'], original['nodes']['job-0']['completion'])
            self.assertEqual(cleaned['authoring_review'], original['authoring_review'])
            self.assertEqual(self.state(workflow_id=key)['workflow']['published_version'], 1)
            self.click('[data-author-action=publish]')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.status === 'published'")
            self.assertGreater(self.state(workflow_id=key)['workflow']['published_version'], 1)
            self.assertEqual(self.state(workflow_id=key)['workflow']['published']['nodes']['job-0'], job)
            # A read tool permits automatic completion, and changing that UI
            # choice must hide (not erase) the independently authored criterion.
            self.click('.ew-job-method [name=mode][value=tool]')
            self.open_job_tool_setup('shared:managed-get_page')
            self.job_tool_value('page_id', '12345')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog')")
            criterion = self.read('[name=completion_rule]', 'value')
            self.assertTrue(self.read('[name=result_confirmation][value=manual]', 'checked'))
            self.click('[name=result_confirmation][value=automatic]')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=completion_rule]')"))
            self.click('[data-author-action=save]')
            self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
            read_job = self.state(workflow_id=key)['workflow']['draft']['nodes']['job-0']
            self.assertFalse(read_job['human_confirmation'])
            self.assertEqual(read_job['completion']['rule'], criterion)
            capture('c66-b3-read-automatic-' + str(width))
            self.click('[name=result_confirmation][value=manual]')
            self.assertEqual(self.read('[name=completion_rule]', 'value'), criterion)
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_c66_factory_view_resets_in_job_detail_and_preserves_saved_values(self):
        self.open_initialized_author_list()
        self.command('save_factory', factory_id='c66-factory', system_id='EMS', name='C66 합성 공장', attributes={})
        key = self.author(name='C66 공장 보기 보존', jobs=1)
        initial = self.state(workflow_id=key)['workflow']
        original = deepcopy(initial['draft'])
        original['execution_scope'] = 'system'
        original['nodes']['job-0']['inputs'] = [{'id': 'site-note', 'name': '공장 메모', 'type': 'text', 'scope': 'workflow'}]
        self.command('save_draft', workflow_id=key, expected_revision=initial['revision'], definition=original)
        self.command('save_settings', workflow_id=key, factory_id='c66-factory', values={'site-note': '이미 저장된 공장 값'})
        saved = deepcopy(self.state(workflow_id=key)['workflow'])
        self.refresh()
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.wait("window.__eesNativeWorkV1.captureReference().workflow_id === " + json.dumps(key))
        self.assertEqual(self.text('.ew-author-definition-head h2'), 'C66 공장 보기 보존')
        self.wait("document.querySelector('[data-author-action=factory_settings]')")
        writes = len(self.server.workspace_commands)
        # Retain the historical C66 test ID. HTML 12 chooses the factory in the
        # shared sidebar, so navigating a job must not reset that context or
        # reintroduce a second set of factory tabs in the workflow body.
        self.open_sidebar()
        self.click('#ees-work-site-trigger')
        self.click('[data-action=choose_factory][data-factory-id=c66-factory]')
        self.wait("document.querySelector('#ees-work-site-trigger')?.innerText.includes('C66 합성 공장') && document.querySelector('[data-author-action=factory_settings]')")
        self.authoring_viewport(1920, 1080, overlay=False)
        self.wait("document.querySelector('.ew-factory-values')?.innerText.includes('이미 저장된 공장 값')")
        self.screenshot('procedure-factory-differences-1920')
        for width in (1366, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth===' + str(width))
            if width == 480 and self.read('#sidebar', 'getBoundingClientRect().width') > 200:
                self.click('[data-ees-sidebar-toggle]')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-factories,[data-author-action=factory]')"))
            self.click('[data-author-action=factory_settings]')
            self.wait("document.querySelector('#ees-work-dialog[open] [name=\"value:site-note\"]')")
            self.assertEqual(self.read('#ees-work-dialog [name="value:site-note"]', 'value'), '이미 저장된 공장 값')
            self.assertTrue(self.read('#ees-work-dialog [name="override:site-note"]', 'checked'))
            self.click('#ees-work-dialog [data-dialog-cancel]')
            self.wait("!document.querySelector('#ees-work-dialog')")
            self.screenshot('c66-stage-saved-factory-' + str(width))
            self.open_author_job_ui('job-0')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-factories')"))
            self.assertLessEqual(self.browser.evaluate("document.querySelector('.ew-author-scroll').scrollWidth-document.querySelector('.ew-author-scroll').clientWidth"), 1)
            self.click('[data-author-action=node][data-id=""]')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-factories')"))
            # Compact HTML12 navigation hides the label while retaining the
            # selected factory in its DOM; the settings values above also
            # verify that this context still addresses the same factory.
            self.assertIn('C66 합성 공장', self.read('#ees-work-site-trigger', 'textContent'))
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=node][data-id=job-0]')"))
            self.screenshot('c66-stage-factory-context-preserved-' + str(width))
        # Navigation can switch the factory while the center editor stays mounted.
        self.open_sidebar()
        self.click('#ees-work-site-trigger')
        self.click('[data-action=choose_factory][data-factory-id=""]')
        self.wait("document.querySelector('#ees-work-site-trigger')?.innerText.includes('전체 공장') && document.querySelector('[data-author-action=factory_settings]')")
        if self.read('#sidebar', 'getBoundingClientRect().width') > 200:
            self.click('[data-ees-sidebar-toggle]')
        self.wait("document.querySelector('[data-ees-work-surface] [data-author-action=factory_settings]')?.checkVisibility()")
        self.wait("window.__eesNativeWorkV1.captureReference().workflow_id === " + json.dumps(key) +
                  " && window.__eesNativeWorkV1.captureReference().factory_id === ''")
        self.assertEqual(self.text('.ew-author-definition-head h2'), 'C66 공장 보기 보존')
        self.assertNotIn('이미 저장된 공장 값', self.text('#ees-work-designer'))
        self.assertEqual(self.state(workflow_id=key)['workflow'], saved)
        self.click('[data-author-action=factory_settings]')
        self.wait("document.querySelector('#ees-work-dialog[open] [name=\"value:site-note\"]')")
        self.assertEqual(self.read('#ees-work-dialog [name="value:site-note"]', 'value'), '')
        self.assertFalse(self.read('#ees-work-dialog [name="override:site-note"]', 'checked'))
        self.click('#ees-work-dialog [data-dialog-cancel]')
        self.wait("!document.querySelector('#ees-work-dialog')")
        self.assertEqual(self.state(workflow_id=key)['workflow'], saved)
        self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])
        self.assertEqual(self.bridge.calls, [])

    def test_c44_manual_authoring_inline_cancel_save_reopen_and_fix_validation(self):
        self.server.models = []
        self.navigate('/')
        self.return_to_native()
        self.wait("document.querySelector('#ees-work-entry')")
        self.open_sidebar()
        self.open_initialized_author_list()
        # Pre-existing empty drafts still start with a stage name.
        identifier = self.command('create_workflow', system_id='EMS', name='EES Workflow 셋업 · 합성 검증',
                                  category='incident')['workflow_id']
        self.refresh()
        self.click('[data-author-action=open][data-id="' + identifier + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertIn('업무 도우미가 아직 연결되지 않았습니다', self.text('[data-ees-procedure-fallback]'))
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['draft']['category'], 'incident')
        self.assertEqual(self.read('#ew-overview-category', 'value'), 'incident')
        # A menu item closes the menu over a short motion; the next click on its control waits for that.
        self.wait("!document.querySelector('.ew-procedure-menu')?.open")
        self.click('.ew-procedure-menu > summary')
        self.click('[data-author-action=edit_workflow]')
        self.choose('#ew-summary-editor [name=execution_scope]', 'system')
        self.fill('#ew-summary-editor [name=description]', '개인 PC 개발 준비 · 취소할 내용')
        self.click('[data-author-action=summary_cancel]')
        self.assertEqual(self.read('#ew-overview-category', 'value'), 'incident')
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('.ew-procedure-menu > summary')"),
                        self.browser.evaluate('document.activeElement?.outerHTML'))
        self.wait("!document.querySelector('.ew-procedure-menu')?.open")
        self.click('.ew-procedure-menu > summary')
        self.click('[data-author-action=edit_workflow]')
        self.choose('#ew-summary-editor [name=execution_scope]', 'system')
        self.click('[data-author-action=summary_apply]')
        self.open_procedure_info()
        self.choose('#ew-overview-category', 'setup')
        self.fill('#ew-procedure-info [name=overview_description]', '개인 PC에서 개발 환경 준비')
        self.click('[data-author-action=tab][data-tab=history]')
        self.click('[data-author-action=tab][data-tab=content]')
        self.assertEqual(self.read('#ew-overview-category', 'value'), 'setup')
        self.assertEqual(self.read('#ew-procedure-info [name=overview_description]', 'value'), '개인 PC에서 개발 환경 준비')
        # Folded, the line says what was typed: it is in the draft, not yet saved.
        self.click('.ew-procedure-brief-close')
        self.wait("document.querySelector('.ew-content-overview')?.dataset.infoOpen === 'false'")
        self.assertEqual(self.text('.ew-procedure-brief').replace('\n', ' '), '업무 분류 셋업 업무 목적 개인 PC에서 개발 환경 준비 절차 정보 수정')
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['revision'], 1)
        # C66 removes the needed-summary surface; editing the procedure must
        # keep its former review decisions instead of recreating that screen.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-content-needs,[data-author-action=summary_open]')"))
        self.assertNotIn('정해야 할 것', self.text('.ew-work-content'))
        original_command = self.server.workflow.workspace_command

        async def reject_save(user, body, **kwargs):
            if body.get('action') == 'save_draft':
                return {'ok': False, 'error': {'code': 'invalid_definition', 'message': '합성 저장 실패 · 재시도'}}
            return await original_command(user, body, **kwargs)

        with patch.object(self.server.workflow, 'workspace_command', side_effect=reject_save):
            self.click('[data-author-action=save]')
            self.wait("document.querySelector('[role=alert]')?.textContent.includes('합성 저장 실패')")
            self.assertEqual(self.state(workflow_id=identifier)['workflow']['revision'], 1)
            self.assertIn('저장하지 않은 변경 있음', self.text('[data-author-status]'))
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        draft = self.state(workflow_id=identifier)['workflow']['draft']
        self.assertEqual(draft['category'], 'setup')
        self.assertEqual(draft['execution_scope'], 'system')
        self.wait("!document.querySelector('.ew-procedure-menu')?.open")
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action=validate]')
        self.wait("document.querySelector('.ew-author-validation')")
        self.assertTrue(self.state(workflow_id=identifier)['workflow']['validation']['errors'])
        self.click('[data-author-action=validation_open][data-id="errors:0"]')
        self.click('[data-author-action=tab][data-tab=content]')
        self.add_stage_ui('개발 환경 준비')
        stage_id = self.browser.evaluate("document.querySelector('[data-author-action=stage_edit]').dataset.id")
        self.click('[data-author-action=stage_edit][data-id="' + stage_id + '"]')
        self.assertIn('아직 설정 없음', self.text('#ew-stage-editor .ew-stage-advanced > summary'))
        self.click('#ew-stage-editor .ew-stage-advanced > summary')
        self.click('#ew-stage-editor [data-author-action=node][data-id="' + stage_id + '"]')
        self.wait("document.querySelector('#ew-author-node [name=instructions]')")
        self.assertEqual(self.read('#ew-author-node [name=instructions]', 'value'), '')
        self.fill('#ew-author-node [name=instructions]', '작업을 시작하기 전에 개발 준비 사항을 확인합니다.')
        # This is the stage's retained input-definition editor, not the retired
        # extra-settings section of a job. Job guidance is edited directly below.
        self.click('#ew-author-node details:has([data-author-action=input_add]) > summary')
        self.click('#ew-author-node [data-author-action=input_add]')
        self.fill('#ees-work-dialog [name=name]', '개발 준비 메모')
        self.fill('#ees-work-dialog [name=description]', '이번 진행 건의 개발 준비 사항입니다.')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog')")
        self.click('[data-author-action=node][data-id=""]')
        self.add_job_ui('Python 버전 확인')
        self.fill('#ew-author-node [name=job_guidance]', '터미널에서 Python 버전을 확인하고 결과를 기록합니다.')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        saved = self.state(workflow_id=identifier)['workflow']['draft']
        self.assertEqual(saved['nodes'][stage_id]['instructions'], '작업을 시작하기 전에 개발 준비 사항을 확인합니다.')
        self.assertEqual(len(saved['nodes'][stage_id]['inputs']), 1)
        self.assertEqual(saved['nodes'][stage_id]['inputs'][0]['name'], '개발 준비 메모')
        self.assertEqual(saved['nodes'][stage_id]['inputs'][0]['scope'], 'run')
        self.assertNotIn('value', saved['nodes'][stage_id]['inputs'][0])
        self.click('[data-author-action=node][data-id=""]')
        self.wait("document.querySelector('.ew-work-content')")
        self.click('[data-author-action=list]')
        draft_badge = '.ew-author-list [data-author-action=open][data-id="' + identifier + '"] .ew-author-tag'
        self.wait('document.querySelector(' + json.dumps(draft_badge) + ')?.textContent === "미게시"')
        self.assertEqual(self.text(draft_badge), '미게시')
        self.assertIsNone(self.state(workflow_id=identifier)['workflow']['published_version'])
        self.click('[data-author-action=open][data-id="' + identifier + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.click('[data-author-action=tab][data-tab=content]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['draft'], saved)
        self.assertEqual(self.read('#ew-overview-category', 'value'), 'setup')
        for width in (1366, 540):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait("!document.querySelector('.ew-procedure-menu')?.open")
            self.click('.ew-procedure-menu > summary')
            self.click('[data-author-action=edit_workflow]')
            self.assertEqual(self.read('#ew-summary-editor [name=description]', 'value'), '개인 PC에서 개발 환경 준비')
            self.click('#ew-summary-editor [name=name]')
            self.key('Tab', 9)
            self.assertEqual(self.browser.evaluate('document.activeElement.name'), 'category')
            self.assertLessEqual(self.browser.evaluate("document.querySelector('.ew-author-scroll').scrollWidth-document.querySelector('.ew-author-scroll').clientWidth"), 1)
            self.screenshot('c44-inline-business-' + str(width))
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ew-summary-editor')")
        self.wait("!document.querySelector('.ew-procedure-menu')?.open")
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action=validate]')
        self.wait("document.querySelector('.ew-author-validation')")
        checked = self.state(workflow_id=identifier)['workflow']
        self.assertEqual(checked['validation']['errors'], [])
        self.assertIsNone(checked['published_version'])
        self.assertEqual(checked['draft'], saved)
        self.assertEqual(self.server.completions, [])
        self.assertFalse(any(body.get('action') in ('publish_workflow', 'start_run', 'schedule_save') for body in self.server.workspace_commands))
        self.screenshot('c44-manual-validation')

        concurrency_evidence = []

        def assert_unavailable_inline(message):
            observed = self.browser.evaluate("""(() => {
                const form=document.querySelector('#ew-stage-editor'), warning=form?.querySelector('#ew-stage-inline-warning');
                const name=form?.querySelector('[name=name]');
                return {warning:warning?.textContent,first:form?.firstElementChild===warning,
                    alerts:form?.querySelectorAll('[role=alert]').length,
                    invalid:name?.getAttribute('aria-invalid'),describedby:name?.getAttribute('aria-describedby'),
                    error:!!form?.querySelector('#ew-stage-name-error'),
                    actions:[...form.querySelectorAll('.ew-summary-actions [data-author-action]')].map(e=>e.dataset.authorAction),
                    submit:!!form?.querySelector('[data-author-action=inline_apply]'),
                    hint:!!form?.querySelector(':scope > .ew-author-muted'),text:form?.textContent};
            })()""")
            self.assertEqual(observed['warning'], message, observed)
            self.assertTrue(observed['first'], observed)
            self.assertEqual(observed['alerts'], 1, observed)
            self.assertIsNone(observed['invalid'], observed)
            self.assertIsNone(observed['describedby'], observed)
            self.assertFalse(observed['error'], observed)
            self.assertEqual(observed['actions'], ['inline_cancel'], observed)
            self.assertFalse(observed['submit'], observed)
            self.assertFalse(observed['hint'], observed)
            self.assertNotIn('먼저 적용하거나', observed['text'])

        def capture_unavailable_inline(label):
            for width in (1366, 480):
                self.authoring_viewport(width, 768, overlay=width <= 480)
                self.wait("""!document.querySelector('[data-ees-motion=opening],[data-ees-motion=closing]') &&
                    [...document.querySelectorAll('#ees-work-designer')].every(surface=>
                        surface.getAnimations({subtree:true}).every(animation=>!animation.pending&&animation.playState!=='running'))""")
                self.browser.evaluate("document.querySelector('#ew-stage-inline-warning').scrollIntoView({block:'start',inline:'nearest'})")
                warning_geometry = self.browser.evaluate("""(() => {
                    const e=document.querySelector('#ew-stage-inline-warning'),r=e.getBoundingClientRect(),s=e.closest('.ew-author-scroll').getBoundingClientRect();
                    return {top:r.top,bottom:r.bottom,height:r.height,withinScroll:r.top>=s.top-1&&r.bottom<=s.bottom+1,
                        withinViewport:r.top>=-1&&r.bottom<=innerHeight+1,
                        hitTest:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
                })()""")
                self.assertGreater(warning_geometry['height'], 0, warning_geometry)
                for key in ('withinScroll', 'withinViewport', 'hitTest'):
                    self.assertTrue(warning_geometry[key], warning_geometry)
                self.screenshot(label + '-' + str(width))
                # Keep a second capture if the complete action row is below the
                # scroll viewport; all controls must be reachable, not clipped.
                geometry = """(() => {
                    const form=document.querySelector('#ew-stage-editor'),scroll=form.closest('.ew-author-scroll');
                    const row=form.querySelector('.ew-summary-actions'),button=row.querySelector('[data-author-action=inline_cancel]');
                    const bounds=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
                    const rect=bounds(row),hit=bounds(button),scrollRect=bounds(scroll),panelRect=bounds(document.querySelector('[data-ees-work-surface]'));
                    const contains=outer=>rect.left>=outer.left-1&&rect.right<=outer.right+1&&rect.top>=outer.top-1&&rect.bottom<=outer.bottom+1;
                    return {viewport:[innerWidth,innerHeight],row:rect,scroll:scrollRect,panel:panelRect,
                        withinScroll:contains(scrollRect),withinPanel:contains(panelRect),withinViewport:contains({left:0,right:innerWidth,top:0,bottom:innerHeight}),
                        hitTest:button.contains(document.elementFromPoint((hit.left+hit.right)/2,(hit.top+hit.bottom)/2)),
                        overflow:scroll.scrollWidth-scroll.clientWidth};
                })()"""
                observed = self.browser.evaluate(geometry)
                if not all(observed[key] for key in ('withinScroll', 'withinPanel', 'withinViewport', 'hitTest')):
                    self.browser.evaluate("document.querySelector('#ew-stage-editor .ew-summary-actions').scrollIntoView({block:'center',inline:'nearest'})")
                    self.wait("""(() => {const e=document.querySelector('[data-author-action=inline_cancel]'),r=e.getBoundingClientRect();
                        return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));})()""")
                    observed = self.browser.evaluate(geometry)
                    capture_label = label + '-actions-' + str(width)
                else:
                    capture_label = label + '-' + str(width)
                for key in ('withinScroll', 'withinPanel', 'withinViewport', 'hitTest'):
                    self.assertTrue(observed[key], observed)
                self.assertLessEqual(observed['overflow'], 1, observed)
                observed.update(label=capture_label, warning=warning_geometry, warning_capture=label + '-' + str(width))
                concurrency_evidence.append(observed)
                directory = self.screenshot(capture_label)
                (directory / 'e1-concurrent-inline-observations.json').write_text(
                    json.dumps(concurrency_evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

        self.click('[data-author-action=tab][data-tab=content]')
        if self.read('[data-author-action=stage_toggle][data-id="' + stage_id + '"]', 'ariaExpanded') != 'true':
            self.click('[data-author-action=stage_toggle][data-id="' + stage_id + '"]')
        self.click('[data-author-action=stage_edit][data-id="' + stage_id + '"]')
        self.fill('#ew-stage-editor [name=name]', '이전 버전에서 작성한 단계 이름')
        self.fill('#ew-stage-editor [name=description]', '이전 버전에서 작성한 단계 설명')
        remote = deepcopy(checked['draft'])
        remote['nodes'][stage_id].update(name='다른 작성자의 최신 단계', description='다른 작성자가 저장한 최신 설명')
        self.users['other-user']['role'] = 'admin'
        changed = self.command('save_draft', user=self.users['other-user'], workflow_id=identifier,
            expected_revision=checked['revision'], definition=remote)
        writes = len(self.server.workspace_commands)
        self.click('#ew-stage-editor [name=description]')
        self.refresh()
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === " + json.dumps(str(changed['revision'])))
        self.assertEqual(self.text('[data-stage-id="' + stage_id + '"] .ew-stage-name'), '다른 작성자의 최신 단계')
        # C61 replaces the obsolete click -> name-error expectation. The form
        # becomes unavailable immediately, while both drafts remain protected.
        stale_message = '저장된 초안이 바뀌었습니다. 입력한 내용은 보존했습니다. 취소한 뒤 최신 내용을 확인하고 다시 편집해 주세요.'
        assert_unavailable_inline(stale_message)
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('#ew-stage-editor [name=description]')"))
        self.assertEqual(self.read('#ew-stage-editor [name=name]', 'value'), '이전 버전에서 작성한 단계 이름')
        self.assertEqual(self.read('#ew-stage-editor [name=description]', 'value'), '이전 버전에서 작성한 단계 설명')
        self.click('#ew-stage-editor [name=name]')
        self.key('Enter', 13)
        assert_unavailable_inline(stale_message)
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['draft'], remote)
        self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])
        capture_unavailable_inline('e1-stale-stage-buffer-preserved')
        self.click('[data-author-action=inline_cancel]')
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=stage_edit][data-id=" + json.dumps(stage_id) + "]')"))
        self.assertEqual(self.text('[data-stage-id="' + stage_id + '"] .ew-stage-name'), '다른 작성자의 최신 단계')
        self.assertIn('다른 작성자가 저장한 최신 설명', self.text('[data-stage-id="' + stage_id + '"] .ew-stage-description'))
        latest = self.state(workflow_id=identifier)['workflow']
        self.assertEqual(latest['draft'], remote)
        self.assertEqual(latest['revision'], changed['revision'])
        self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])

        self.click('[data-author-action=stage_edit][data-id="' + stage_id + '"]')
        self.fill('#ew-stage-editor [name=name]', '삭제 전에 작성한 단계 이름')
        removed = deepcopy(latest['draft'])
        stage = removed['nodes'][stage_id]
        removed['nodes'][stage['parent']]['children'].remove(stage_id)
        for child_id in stage['children']:
            del removed['nodes'][child_id]
        del removed['nodes'][stage_id]
        changed = self.command('save_draft', user=self.users['other-user'], workflow_id=identifier,
            expected_revision=latest['revision'], definition=removed)
        writes = len(self.server.workspace_commands)
        self.browser.evaluate("document.querySelector('[data-author-action=inline_apply]').focus()")
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=inline_apply]')"))
        self.refresh()
        self.wait("document.querySelector('#ew-stage-editor')?.textContent.includes('편집하던 단계가 최신 초안에서 삭제되었습니다.')")
        self.assertGreater(self.browser.evaluate("document.querySelector('#ew-stage-editor').getBoundingClientRect().height"), 0)
        deleted_message = '편집하던 단계가 최신 초안에서 삭제되었습니다. 입력한 내용은 보존했습니다. 필요하면 복사한 뒤 취소해 주세요.'
        assert_unavailable_inline(deleted_message)
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=inline_cancel]')"))
        self.assertNotIn('저장된 초안이 바뀌었습니다.', self.text('#ew-stage-editor'))
        self.assertEqual(self.read('#ew-stage-editor [name=name]', 'value'), '삭제 전에 작성한 단계 이름')
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-content-stage').length"), 0)
        self.click('#ew-stage-editor [name=name]')
        self.key('Enter', 13)
        assert_unavailable_inline(deleted_message)
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['draft'], removed)
        self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])
        capture_unavailable_inline('e1-deleted-stage-buffer-preserved')
        self.click('[data-author-action=inline_cancel]')
        # With no stage left, the stage name field stays open, empty, and takes the focus.
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('#ew-stage-editor [name=name]')"))
        self.assertEqual(self.read('#ew-stage-editor [name=name]', 'value'), '')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=add_stage],[data-author-action=inline_cancel]')"))
        latest = self.state(workflow_id=identifier)['workflow']
        self.assertEqual(latest['draft'], removed)
        self.assertEqual(latest['revision'], changed['revision'])
        self.assertEqual([body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui'], [])

    def test_c44_input_definition_dialog_preserves_cancelled_values_and_narrow_focus(self):
        identifier = self.author(name='합성 입력 절차', jobs=1)
        revision = self.state(workflow_id=identifier)['workflow']['revision']
        self.refresh()
        self.click('[data-action="mode"][data-mode="author"]')
        self.click('[data-author-action=open][data-id="' + identifier + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-content-start-inputs')"))
        self.click('[data-author-action=stage_toggle][data-id=stage]')
        self.click('[data-author-action=stage_edit][data-id=stage]')
        self.click('#ew-stage-editor .ew-stage-advanced > summary')
        self.click('#ew-stage-editor [data-author-action=node][data-id=stage]')
        self.click('#ew-author-node details:has([data-author-action=input_add]) > summary')
        self.click('[data-author-action=input_add]')
        self.fill('#ees-work-dialog [name=name]', '취소할 입력')
        self.key('Escape', 27)
        self.assertFalse(any(node.get('inputs') for node in self.state(workflow_id=identifier)['workflow']['draft']['nodes'].values()))
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 540, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
        self.click('[data-author-action=input_add]')
        self.assertEqual(self.browser.evaluate('document.activeElement.name'), 'name')
        self.fill('#ees-work-dialog [name=name]', '설치 경로')
        self.fill('#ees-work-dialog [name=description]', '실행자가 실제 설치할 폴더를 입력합니다.')
        self.click('#ees-work-dialog [name=required]')
        self.assertIn('실제 값 입력이나 초안 저장은 하지 않습니다', self.text('#ees-work-dialog'))
        self.assertLessEqual(self.browser.evaluate("document.querySelector('#ees-work-dialog').scrollWidth-document.querySelector('#ees-work-dialog').clientWidth"), 1)
        self.screenshot('c44-input-definition-540')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.assertEqual(self.state(workflow_id=identifier)['workflow']['revision'], revision)
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        fields = [field for node in self.state(workflow_id=identifier)['workflow']['draft']['nodes'].values() for field in node.get('inputs', [])]
        self.assertEqual(len(fields), 1)
        self.assertEqual(fields[0]['name'], '설치 경로')
        self.assertTrue(fields[0]['required'])
        self.assertNotIn('value', fields[0])

    def test_no_model_procedure_uses_figma_notice_without_hiding_saved_chat(self):
        self.server.models = []
        created = self.command('create_workflow', name='연결 없이 직접 작성', system_id='EMS')
        self.navigate('/')
        self.return_to_native()
        self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-entry')")
        self.open_sidebar()
        self.fill('#chat-input', '연결 뒤 보낼 개인 질문')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-action="mode"][data-mode="author"]')
        selector = '[data-author-action="open"][data-id="' + created['workflow_id'] + '"]'
        self.wait('document.querySelector(' + json.dumps(selector) + ')')
        self.click(selector)
        self.wait("document.querySelector('[data-ees-procedure-fallback]')")
        self.assertIn('업무 도우미가 아직 연결되지 않았습니다', self.text('[data-ees-procedure-fallback]'))
        self.assertNotIn('무엇을 도와드릴까요', self.text('#messages-container'))
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-input').length"), 1)
        self.screenshot('procedure-visual-no-model')
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#messages-container')?.textContent.includes('기존')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-ees-procedure-fallback]')"))
        self.assertEqual(self.server.completions, [])

    def test_e1_content_variants_keep_names_focus_and_drafts_at_480_and_1366(self):
        """Figma A–D and examples 1–12 use real controls and synthetic records."""
        fixtures = {}
        for count in (0, 1, 3, 6):
            created = self.command('create_workflow', name='단계 화면 대조 ' + str(count), system_id='EMS')
            key = created['workflow_id']; definition = deepcopy(created['workflow']['draft'])
            root = next(node for node in definition['nodes'].values() if node['type'] == 'p')
            root['children'] = ['stage-' + str(index) for index in range(count)]
            definition['description'] = '새 공장에 EES 시스템을 설치하고 연결을 확인하는 업무'
            definition['schedule'] = {'frequency': 'daily', 'interval': 1, 'anchor': '2026-10-20T09:00',
                                      'timezone': 'Asia/Seoul', 'stage_deadlines': {'stage-0': {'offset_days': 0}}} if count else {}
            for index in range(count):
                stage_id = 'stage-' + str(index)
                jobs = ['job-' + str(index) + '-' + str(value) for value in range(2 if index == 0 else 1)]
                definition['nodes'][stage_id] = {'id': stage_id, 'type': 't', 'parent': root['id'], 'children': jobs,
                    'name': '사전준비' if index == 0 else ('긴 단계 이름 · 설치 환경과 시스템 연결 및 인계 조건을 빠짐없이 확인합니다' if index == count - 1 else '단계 ' + str(index + 1)),
                    'description': '셋업 범위와 설치 가이드를 확인합니다.\n승인된 자료를 함께 봅니다.',
                    'instructions': '기존 수행 안내 유지', 'deps': []}
                for job_id in jobs:
                    definition['nodes'][job_id] = {'id': job_id, 'type': 'j', 'parent': stage_id,
                        'children': [], 'deps': [], 'name': '셋업 가이드 찾기 ' + job_id,
                        'description': '', 'instructions': '직접 확인합니다.', 'mode': 'human', 'inputs': [],
                        'result_block': 'human_confirm', 'human_confirmation': True, 'completion': {'rule': ''}}
            self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
            fixtures[count] = (key, definition)
        evidence = []

        def capture(label, extra=None):
            self.wait("[...document.querySelectorAll('.ew-work-content img')].every(image=>image.complete&&image.naturalWidth>0)")
            self.wait("""!document.querySelector('[data-ees-motion=opening],[data-ees-motion=closing],.ew-dialog-exit-backdrop') &&
                [...document.querySelectorAll('#ees-work-designer,#ees-work-dialog,#ees-work-help')]
                    .every(surface=>surface.getAnimations({subtree:true}).every(animation=>!animation.pending&&animation.playState!=='running'))""")
            observed = self.browser.evaluate("""(() => {
                const scroll=document.querySelector('.ew-author-scroll'), active=document.activeElement;
                const box=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {width:r.width,height:r.height,fontSize:s.fontSize,lineHeight:s.lineHeight,background:s.backgroundColor};};
                const alert=document.querySelector('#ew-stage-editor [role=alert]');
                let inlineAlert=null;
                if(alert){
                    const rect=alert.getBoundingClientRect(),scrollRect=scroll.getBoundingClientRect(),panelRect=document.querySelector('[data-ees-work-surface]').getBoundingClientRect(),style=getComputedStyle(alert);
                    const contains=outer=>rect.left>=outer.left-1&&rect.right<=outer.right+1&&rect.top>=outer.top-1&&rect.bottom<=outer.bottom+1;
                    const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
                    inlineAlert={text:alert.textContent,rect:{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom},
                        withinScroll:contains(scrollRect),withinPanel:contains(panelRect),withinViewport:contains({left:0,right:innerWidth,top:0,bottom:innerHeight}),
                        visible:rect.width>0&&rect.height>0&&style.visibility==='visible'&&Number(style.opacity)>0,
                        hitTest:!!hit&&(hit===alert||alert.contains(hit)),focusInsideEditor:!!active?.closest('#ew-stage-editor')};
                }
                return {viewport:[innerWidth,innerHeight],scrollTop:scroll.scrollTop,overflow:scroll.scrollWidth-scroll.clientWidth,
                    stages:[...document.querySelectorAll('.ew-stage-toggle')].map(e=>({id:e.dataset.id,expanded:e.getAttribute('aria-expanded'),...box(e)})),
                    jobs:[...document.querySelectorAll('.ew-job-row')].map(e=>({id:e.dataset.jobId,returned:e.dataset.returned,...box(e)})),
                    focus:{action:active?.dataset.authorAction,id:active?.dataset.id,name:active?.name},
                    inline:!!document.querySelector('#ew-stage-editor'),invalid:!!document.querySelector('#ew-stage-editor [aria-invalid=true]'),
                    inlineAlert,surfaces:[...document.querySelectorAll('#ees-work-dialog[open],#ees-work-help')].map(e=>({id:e.id,opacity:getComputedStyle(e).opacity})),
                    proposal:!!document.querySelector('.ew-author-proposal'),footer:document.querySelector('#ees-work-designer>footer')?.innerText,
                    icons:[...document.querySelectorAll('.ew-work-content img')].map(e=>({src:e.src,natural:e.naturalWidth,rendered:e.getBoundingClientRect().width}))};
            })()""")
            self.assertLessEqual(observed['overflow'], 1, observed)
            self.assertLessEqual(sum(stage['expanded'] == 'true' for stage in observed['stages']), 1)
            self.assertTrue(all(stage['height'] >= 52 for stage in observed['stages']), observed)
            self.assertTrue(all(icon['natural'] == icon['rendered'] for icon in observed['icons']), observed)
            observed.update(extra or {})
            observed['label'] = label; evidence.append(observed)
            directory = self.screenshot(label)
            (directory / 'e1-content-variants-observations.json').write_text(
                json.dumps(evidence, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            return observed

        def capture_inline_bottom(label, actions):
            self.browser.evaluate("document.querySelector('#ew-stage-editor').scrollIntoView({block:'end',inline:'nearest'})")
            geometry = self.browser.evaluate("""(() => {
                const form=document.querySelector('#ew-stage-editor'),scroll=document.querySelector('.ew-author-scroll').getBoundingClientRect(),box=form.getBoundingClientRect();
                return {formBottom:box.bottom,scrollBottom:scroll.bottom,bottomVisible:box.bottom<=scroll.bottom+1,
                    buttons:[...form.querySelectorAll('.ew-summary-actions button, :scope > button, .ew-sequence-paste > button')].map(button=>{
                        const r=button.getBoundingClientRect();return {action:button.dataset.authorAction,top:r.top,bottom:r.bottom,
                            withinScroll:r.top>=scroll.top&&r.bottom<=scroll.bottom,
                            hitTest:button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})};
            })()""")
            self.assertTrue(geometry['bottomVisible'], geometry)
            self.assertCountEqual([button['action'] for button in geometry['buttons']], actions, geometry)
            for button in geometry['buttons']:
                self.assertTrue(button['withinScroll'], geometry)
                self.assertTrue(button['hitTest'], geometry)
            capture(label, {'inlineBottom': geometry})

        for width in (1366, 480):
            # Establish the authoring destination while its sidebar is exposed.
            # At 480 px the open overlay correctly covers that sidebar; all
            # content actions and evidence below still use the requested width.
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === 1366')
            self.navigate('/c/existing-chat')
            self.wait("document.querySelector('#ees-work-entry')")
            self.open_sidebar(); self.click('[data-action=mode][data-mode=author]'); self.refresh()
            self.wait("document.querySelector('#ees-work-designer')")
            if self.browser.evaluate("!!document.querySelector('[data-author-action=list]')"):
                self.click('[data-author-action=list]')
            self.authoring_viewport(width, 768, overlay=width <= 480)
            for count in (0, 1, 3, 6):
                key, definition = fixtures[count]
                selector = '[data-author-action=open][data-id="' + key + '"]'
                self.wait('document.querySelector(' + json.dumps(selector) + ')')
                self.click(selector)
                self.wait("document.querySelector('.ew-work-content')")
                self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-stage-toggle').length"), count)
                self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-stage-toggle[aria-expanded=true]').length"), 0)
                capture('e1-a-stage-count-' + str(count) + '-' + str(width))
                if count != 6:
                    self.click('[data-author-action=list]')
            key, original = fixtures[6]
            self.click('[data-author-action=stage_toggle][data-id=stage-5]')
            self.click('[data-author-action=stage_menu][data-id=stage-5]')
            self.assertTrue(self.read('[data-author-action=move_down][data-id=stage-5]', 'disabled'))
            capture('c66-stage-last-menu-' + str(width))
            self.key('Escape', 27)
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-5]')"))
            self.click('[data-author-action=stage_toggle][data-id=stage-0]')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=move_up][data-id=stage-0]')"))
            self.click('[data-author-action=stage_menu][data-id=stage-0]')
            self.assertEqual(self.read('[data-author-action=move_up][data-id=stage-0]', 'disabled'), True)
            self.key('Escape', 27)
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-id=stage-0] [role=menu]')"))
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-0]')"))
            capture('e1-b-expanded-' + str(width))
            self.click('[data-author-action=stage_menu][data-id=stage-0]')
            capture('c66-example16-stage-menu-' + str(width))
            self.click('.ew-content-heading h3')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-id=stage-0] [role=menu]')"))
            self.assertEqual(self.read('[data-author-action=stage_toggle][data-id=stage-0]', 'ariaExpanded'), 'true')
            self.click('[data-author-action=stage_edit][data-id=stage-0]')
            self.assertEqual(self.browser.evaluate('document.activeElement.name'), 'name')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-stage-editor [name=mode],#ew-stage-editor [name=result_block]')"))
            capture('e1-c1-stage-edit-' + str(width))
            self.fill('#ew-stage-editor [name=description]', '여러 줄 설명 보존\n두 번째 줄')
            self.click('[data-author-action=stage_toggle][data-id=stage-1]')
            self.assertIn('편집 중인 항목을 먼저 적용하거나 취소해 주세요.', self.text('#ew-stage-editor'))
            self.assertEqual(self.read('[data-author-action=stage_toggle][data-id=stage-0]', 'ariaExpanded'), 'true')
            guard = capture('e1-example7-dirty-guard-' + str(width))['inlineAlert']
            self.assertIsNotNone(guard)
            for boundary in ('withinScroll', 'withinPanel', 'withinViewport', 'visible', 'hitTest', 'focusInsideEditor'):
                self.assertTrue(guard[boundary], guard)
            self.click('[data-author-action=inline_apply]')
            self.assertIn('두 번째 줄', self.text('[data-stage-id=stage-0] .ew-stage-description'))
            self.click('[data-author-action=job_menu][data-id=job-0-0]')
            capture('e1-example4-job-menu-' + str(width))
            self.key('Escape', 27)
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-job-menu')"))
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=job_menu][data-id=job-0-0]')"))
            self.assertTrue(self.read('[data-ees-work-surface] #ees-work-designer', 'checkVisibility()'))
            if width == 480:
                # Escape dismissed the inner job menu. A separate Escape closes
                # the chat overlay and returns to the same job in the editor.
                self.click('[data-ees-chat-toggle]')
                self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'overlay'")
                self.key('Escape', 27)
                self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'closed'")
                self.assertTrue(self.read('[data-stage-id=stage-0]', 'checkVisibility()'))
            # C66 moves the actions into the expanded-stage menu. Preserve the
            # physical click/order/scroll checks, measuring its persistent
            # trigger because the menu must close after the move.
            self.browser.evaluate("document.querySelector('[data-author-action=stage_menu][data-id=stage-0]').scrollIntoView({block:'center'})")
            self.click('[data-author-action=stage_menu][data-id=stage-0]')
            before_move = self.browser.evaluate("""(() => {
                const button=document.querySelector('[data-author-action=move_down][data-id=stage-0]'),
                    trigger=document.querySelector('[data-author-action=stage_menu][data-id=stage-0]'),
                    current=document.querySelector('[data-stage-id=stage-0]').getBoundingClientRect(),
                    next=document.querySelector('[data-stage-id=stage-1]').getBoundingClientRect(),
                    rect=button.getBoundingClientRect();
                return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,top:trigger.getBoundingClientRect().top,
                    scroll:document.querySelector('.ew-author-scroll').scrollTop,
                    step:next.height+next.top-current.bottom,hitTest:button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))};
            })()""")
            self.assertTrue(before_move['hitTest'], before_move)
            for kind in ('mousePressed', 'mouseReleased'):
                self.browser.call('Input.dispatchMouseEvent', {'type':kind,'x':before_move['x'],'y':before_move['y'],
                    'button':'left','buttons':int(kind == 'mousePressed'),'clickCount':1})
            self.wait("document.querySelector('[data-author-live]')?.textContent === '2번째로 옮겼습니다'")
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-scroll > .ew-author-note[role=status]')"))
            move = self.browser.evaluate("""(() => {
                const button=document.querySelector('[data-author-action=stage_menu][data-id=stage-0]'),
                    live=document.querySelector('[data-author-live]'),rect=live.getBoundingClientRect(),style=getComputedStyle(live);
                return {top:button.getBoundingClientRect().top,scroll:document.querySelector('.ew-author-scroll').scrollTop,
                    focus:document.activeElement===button,menu:!!document.querySelector('[data-stage-id=stage-0] [role=menu]'),live:live.textContent,livePosition:style.position,
                    liveWidth:rect.width,liveHeight:rect.height};
            })()""")
            self.assertAlmostEqual(move['top'] + move['scroll'] - before_move['top'] - before_move['scroll'], before_move['step'], delta=1)
            self.assertTrue(move['focus'], move)
            self.assertFalse(move['menu'], move)
            self.assertEqual(move['livePosition'], 'absolute', move)
            self.assertLessEqual(move['liveWidth'], 1, move)
            self.assertLessEqual(move['liveHeight'], 1, move)

            self.assertEqual(self.read('[data-author-action=stage_toggle][data-id=stage-0]', 'ariaExpanded'), 'true')
            capture('e1-example8-stage-moved-' + str(width), {'reorder': {'before': before_move, 'after': move}})
            self.browser.evaluate("document.querySelector('[data-author-action=node][data-id=job-0-0]').scrollIntoView({block:'center',inline:'nearest'})")
            return_scroll = self.read('.ew-author-scroll', 'scrollTop')
            self.click('[data-author-action=node][data-id=job-0-0]')
            self.wait("document.querySelector('#ew-author-node')")
            self.fill('#ew-author-node [name=job_guidance]', '돌아와도 유지할 작업 초안')
            self.click('[data-author-action=node][data-id=""]')
            self.wait("document.querySelector('.ew-job-row[data-returned=true]')")
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=node][data-id=job-0-0]')"))
            self.assertIn('저장하지 않은 변경 있음', self.text('[data-author-status]'))
            self.assertAlmostEqual(self.read('.ew-author-scroll', 'scrollTop'), return_scroll, delta=1)
            capture('e1-d-job-return-' + str(width))
            self.click('[data-author-action=stage_menu][data-id=stage-0]')
            self.click('[data-author-action=delete_node][data-id=stage-0]')
            self.wait("document.querySelector('#ees-work-dialog[open]')")
            self.assertIn('2개 작업', self.text('#ees-work-dialog'))
            self.assertIn('이 단계의 기간 설정도 함께 지웁니다.', self.text('#ees-work-dialog'))
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-dialog-cancel]')"))
            capture('e1-example3-stage-delete-' + str(width))
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ees-work-dialog') && document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-0]')")
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-0]')"))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-id=stage-0] [role=menu]')"))
            # A physical cancel click travels through the document click handler;
            # cover it separately from Escape without mutating the saved draft.
            before_cancel = deepcopy(self.state(workflow_id=key)['workflow'])
            before_cancel_text = self.text('.ew-work-content')
            cancel_writes = len(self.server.workspace_commands)
            self.click('[data-author-action=stage_menu][data-id=stage-0]')
            self.click('[data-author-action=delete_node][data-id=stage-0]')
            self.wait("document.querySelector('#ees-work-dialog[open]')")
            self.click('#ees-work-dialog [data-dialog-cancel]')
            self.wait("!document.querySelector('#ees-work-dialog') && document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-0]')")
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=stage_menu][data-id=stage-0]')"))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-id=stage-0] [role=menu]')"))
            self.assertEqual(self.read('[data-author-action=stage_toggle][data-id=stage-0]', 'ariaExpanded'), 'true')
            self.assertEqual(self.text('.ew-work-content'), before_cancel_text)
            self.assertIn('저장하지 않은 변경 있음', self.text('[data-author-status]'))
            self.assertEqual(self.state(workflow_id=key)['workflow'], before_cancel)
            self.assertEqual([body for body in self.server.workspace_commands[cancel_writes:] if body.get('action') != 'save_ui'], [])
            self.click('[data-author-action=add_stage]')
            self.assertEqual(self.read('#ew-stage-editor [name=name]', 'placeholder'), '단계 이름 · 예: 점검')
            capture('e1-c2-stage-add-' + str(width))
            capture_inline_bottom('e1-c2-stage-add-bottom-' + str(width), ('inline_apply', 'inline_cancel'))
            self.click('[data-author-action=inline_apply]')
            self.assertIn('단계 이름을 입력해 주세요.', self.text('#ew-stage-editor'))
            capture('e1-example6-empty-name-' + str(width))
            self.fill('#ew-stage-editor [name=name]', '운영 인계')
            self.click('[data-author-action=inline_apply]')
            # A stage with no job opens with its job name field ready; no sentence, no extra click.
            self.wait("document.activeElement?.matches('#ew-stage-editor [name=name]')")
            self.assertNotIn('아직 작업이 없습니다', self.text('.ew-stage-body'))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=add_job]')"))
            capture('e1-example2-empty-stage-' + str(width))
            self.assertEqual(self.read('#ew-stage-editor [name=name]', 'placeholder'), '작업 이름 · 예: 설비 외관 확인')
            capture('e1-example5-job-add-' + str(width))
            # Both single-line and multiple-line entry are reachable at the bottom of the stage.
            capture_inline_bottom('e1-example5-job-add-bottom-' + str(width), ('inline_apply', 'sequence_paste'))
            stage_id = self.read('[data-author-action=stage_toggle][aria-expanded=true]', 'dataset.id')
            job_name = '#ew-stage-editor [name=name]'
            for name in ('인계 범위 확인', '인계 문서 확인'):
                self.fill(job_name, name)
                self.click(job_name)
                self.key('Enter', 13)
                self.wait("document.activeElement?.matches('#ew-stage-editor [name=name]') && document.activeElement.value === ''")
            local_rows = json.dumps('[data-stage-id="' + stage_id + '"] .ew-job-row')
            rows = self.browser.evaluate("[...document.querySelectorAll(" + local_rows + ")].map(row => ({id:row.dataset.jobId,text:row.innerText}))")
            self.assertEqual(len({row['id'] for row in rows}), 2)
            self.assertIn('인계 범위 확인', rows[0]['text'])
            self.assertIn('인계 문서 확인', rows[1]['text'])
            self.key('Escape', 27)
            self.assertTrue(self.browser.evaluate("document.activeElement?.matches(" + json.dumps('[data-author-action=add_job][data-parent="' + stage_id + '"]') + ")"))
            self.click('[data-author-action=help][data-id=stages_and_jobs]')
            self.wait("document.querySelector('#ees-work-help')")
            self.assertIn('단계는 작업을 묶는 이름입니다. 개수·이름·순서는 업무에 맞게 정합니다.', self.text('#ees-work-help'))
            self.assertIn('단계와 작업은 적힌 순서대로 진행합니다.', self.text('#ees-work-help'))
            self.assertNotIn('기존에 정한', self.text('#ees-work-help'))
            # The box stays on the work surface its question mark belongs to (it used to open
            # over the left menu when the question mark sat near the left edge).
            placed = self.browser.evaluate("(()=>{const h=document.querySelector('#ees-work-help').getBoundingClientRect(),p=document.querySelector('#ees-work-panel').getBoundingClientRect(),t=document.querySelector('[data-author-action=help][data-id=stages_and_jobs]').getBoundingClientRect();return {help:[Math.round(h.left),Math.round(h.right),Math.round(h.top)],panel:[Math.round(p.left),Math.round(p.right)],trigger:[Math.round(t.left),Math.round(t.right),Math.round(t.bottom)],viewport:innerWidth};})()")
            self.assertGreaterEqual(placed['help'][0], min(placed['panel'][0], placed['viewport'] - (placed['help'][1] - placed['help'][0]) - 12), placed)
            self.assertLessEqual(placed['help'][1], placed['viewport'], placed)
            self.assertGreaterEqual(placed['help'][2], placed['trigger'][2], placed)
            capture('e1-example10-stage-help-' + str(width))
            self.key('Escape', 27)
            self.click('[data-author-action=stage_toggle][data-id=stage-0]')
            proposed = deepcopy(original)
            proposed['nodes']['job-0-0']['name'] = 'DB 연결·계정 확인'
            proposed['nodes']['job-0-0']['instructions'] = '제안된 수행 안내'
            reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
            payload = {'workflow_id': key, 'base_revision': 2, 'context_id': reference['context_id'], 'definition': proposed}
            result = self.browser.evaluate("window.__eesNativeWorkV1.propose('existing-chat'," + json.dumps(payload, ensure_ascii=False) + ")")
            self.assertTrue(result['ok'], result)
            self.assertIn('바뀌는 것', self.text('.ew-author-proposal'))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-proposal pre,.ew-author-proposal textarea')"))
            self.assertTrue(self.browser.evaluate("!!document.querySelector('.ew-proposal-bar [data-author-action=ai_apply]')"))
            self.assertTrue(self.browser.evaluate("!!document.querySelector('.ew-proposal-bar [data-author-action=ai_discard]')"))
            self.browser.evaluate("document.querySelector('.ew-author-scroll').scrollTop=0")
            capture('e1-example12-proposal-' + str(width))
            self.browser.evaluate("document.querySelector('.ew-job-row[data-job-id=job-0-0]').scrollIntoView({block:'center'})")
            self.assertTrue(self.browser.evaluate("!!document.querySelector('.ew-job-row[data-job-id=job-0-0] .ew-proposal-mark')"))
            capture('e1-example12-changed-row-' + str(width))
            self.click('[data-author-action=ai_discard]')
            current_state = self.server.workflow.workspace_state

            async def read_only_state(user, **query):
                result = await current_state(user, **query)
                if result.get('workflow'):
                    result['workflow']['can_edit'] = False; result['workflow']['can_manage'] = False
                return result

            with patch.object(self.server.workflow, 'workspace_state', side_effect=read_only_state):
                self.refresh()
                self.wait("!document.querySelector('[data-author-action=add_stage]')")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-stage-actions,.ew-job-menu-button,[data-author-action=stage_menu],[data-author-action=stage_edit],[data-author-action=add_job]')"))
                self.click('[data-author-action=stage_toggle][data-id=stage-1]')
                self.click('[data-author-action=stage_toggle][data-id=stage-0]')
                capture('e1-example9-read-only-' + str(width))
            self.assertEqual(self.state(workflow_id=key)['workflow']['draft'], original)
            self.assertEqual(self.state(workflow_id=key)['workflow']['revision'], 2)
        self.assertEqual(self.server.completions, [])

    def test_e1_proposal_position_counts_and_grouped_rows_at_480_and_1366(self):
        created = self.command('create_workflow', name='제안 변경 위치 합성 검증', system_id='EMS')
        key = created['workflow_id']; original = deepcopy(created['workflow']['draft'])
        root = next(node for node in original['nodes'].values() if node['type'] == 'p')
        root['children'] = ['stage-0', 'stage-1', 'stage-2']
        original['schedule'] = {'frequency': 'daily', 'interval': 1, 'anchor': '2026-10-20T09:00',
            'timezone': 'Asia/Seoul', 'stage_deadlines': {'stage-0': {'offset_days': 0}}}
        for index, name in enumerate(('사전준비', '시스템 설치', '운영 인계')):
            stage = 'stage-' + str(index)
            children = [stage + '-job-' + str(number) for number in range(2)]
            original['nodes'][stage] = {'id': stage, 'type': 't', 'name': name, 'parent': root['id'], 'children': children, 'deps': []}
            for number, job in enumerate(children):
                original['nodes'][job] = {'id': job, 'type': 'j', 'name': name + ' 작업 ' + str(number + 1),
                    'parent': stage, 'children': [], 'deps': [], 'mode': 'human', 'inputs': [],
                    'instructions': '합성 확인', 'result_block': 'human_confirm'}
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=original)

        def propose(definition, count):
            reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
            payload = {'workflow_id': key, 'base_revision': 2, 'context_id': reference['context_id'], 'definition': definition}
            result = self.browser.evaluate("window.__eesNativeWorkV1.propose('existing-chat'," + json.dumps(payload, ensure_ascii=False) + ")")
            self.assertTrue(result['ok'], result)
            self.assertEqual(self.text('.ew-proposal-changes h3'), '바뀌는 것 ' + str(count))
            self.assertIn(str(count) + '곳', self.text('.ew-proposal-bar'))
            return self.browser.evaluate("[...document.querySelectorAll('.ew-proposal-change-list>li')].map(e=>({kind:e.dataset.change,text:e.textContent}))")

        observations = []
        for width in (1366, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.navigate('/c/existing-chat'); self.wait("document.querySelector('#ees-work-entry')")
            self.open_sidebar(); self.click('[data-action=mode][data-mode=author]'); self.refresh()
            if self.browser.evaluate("!!document.querySelector('[data-author-action=list]')"):
                self.click('[data-author-action=list]')
            self.click('[data-author-action=open][data-id="' + key + '"]')
            self.wait("document.querySelectorAll('.ew-stage-toggle').length===3")
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === ' + str(width))
            removed = deepcopy(original)
            removed['nodes'][root['id']]['children'].remove('stage-0')
            for identifier in ['stage-0', *original['nodes']['stage-0']['children']]:
                del removed['nodes'][identifier]
            # Deliberately retain the deadline key sent by the current chat tool.
            rows = propose(removed, 3)
            self.assertEqual([row['kind'] for row in rows], ['removed'], rows)
            self.assertIn('기간 설정도 함께 지웁니다', rows[0]['text'])
            for identifier in ('stage-1', 'stage-2'):
                self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-id=" + identifier + "] .ew-proposal-mark')"))
            self.screenshot('e1-example12-delete-only-' + str(width))
            self.click('[data-author-action=ai_discard]')

            inserted = deepcopy(original)
            inserted['nodes']['inserted'] = {'id': 'inserted', 'type': 't', 'name': '맨 앞 단계', 'parent': root['id'], 'children': [], 'deps': []}
            inserted['nodes'][root['id']]['children'].insert(0, 'inserted')
            self.assertEqual([row['kind'] for row in propose(inserted, 1)], ['added'])
            self.click('[data-author-action=ai_discard]')
            swapped = deepcopy(original)
            swapped['nodes']['stage-1']['children'].reverse()
            self.assertEqual([row['kind'] for row in propose(swapped, 1)], ['changed'])
            self.click('[data-author-action=ai_discard]')
            moved = deepcopy(original)
            job = moved['nodes']['stage-1']['children'].pop(0)
            moved['nodes']['stage-2']['children'].append(job); moved['nodes'][job]['parent'] = 'stage-2'
            self.assertEqual([row['kind'] for row in propose(moved, 1)], ['changed'])
            self.click('[data-author-action=ai_discard]')

            grouped = deepcopy(removed)
            for identifier, name in (('new-a', '인계 문서 확인'), ('new-b', '담당자 인계')):
                grouped['nodes'][identifier] = {**deepcopy(original['nodes']['stage-2-job-0']), 'id': identifier, 'name': name}
                grouped['nodes']['stage-2']['children'].append(identifier)
            grouped['nodes']['stage-1-job-0']['name'] = '설치·계정 확인'
            rows = propose(grouped, 6)
            self.assertEqual([row['kind'] for row in rows], ['removed', 'added', 'changed'], rows)
            self.assertIn('인계 문서 확인', rows[1]['text']); self.assertIn('담당자 인계', rows[1]['text'])
            self.assertIn('— 운영 인계', rows[1]['text'])
            self.browser.evaluate("document.querySelector('.ew-author-scroll').scrollTop=0")
            self.wait("!document.querySelector('[data-ees-motion=opening],[data-ees-motion=closing]')")
            self.assertLessEqual(self.browser.evaluate("document.querySelector('.ew-author-scroll').scrollWidth-document.querySelector('.ew-author-scroll').clientWidth"), 1)
            directory = self.screenshot('e1-example12-grouped-' + str(width))
            observations.append({'width': width, 'rows': rows, 'count': 6, 'deletionOnlyCount': 3,
                'frontInsertionCount': 1, 'adjacentSwapCount': 1, 'crossStageMoveCount': 1})
            (directory / 'e1-proposal-review-observations.json').write_text(json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            self.click('[data-author-action=ai_discard]')
            self.assertEqual(self.state(workflow_id=key)['workflow']['draft'], original)
            self.assertEqual(self.state(workflow_id=key)['workflow']['revision'], 2)

    def test_procedure_visual_geometry_matches_figma_and_preserves_native_draft(self):
        created = self.command('create_workflow', name='시각 대조 절차', system_id='EMS')
        identifier = created['workflow_id']
        workspace = self.state(workflow_id=identifier)
        original = workspace['workflow']
        self.fill('#chat-input', '화면 전환 전 개인 입력')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelector('[data-author-action=open][data-id=" + json.dumps(identifier) + "]')")
        self.click('[data-author-action="open"][data-id="' + identifier + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        for width, height in ((1920, 1080), (1440, 1080), (1366, 768), (480, 768)):
            self.authoring_viewport(width, height, overlay=width == 480)
            metrics = self.browser.evaluate("""(() => {
              const rect = element => {const box=element.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height};};
              const bounds = selector => rect(document.querySelector(selector));
              const style = selector => {const value=getComputedStyle(document.querySelector(selector));return {font:value.fontFamily,size:value.fontSize,weight:value.fontWeight,line:value.lineHeight,background:value.backgroundColor,paddingTop:value.paddingTop,paddingBottom:value.paddingBottom,paddingLeft:value.paddingLeft,paddingRight:value.paddingRight,border:value.borderTopWidth};};
              return {panel:bounds('[data-ees-work-surface]'),frame:bounds('[data-ees-source-shell]'),sidebar:bounds('#sidebar'),
                chatState:document.querySelector('[data-ees-source-shell]').dataset.eesChatState,chat:bounds('[data-ees-chat-surface]'),header:bounds('[data-ees-work-toolbar]'),
                card:bounds('.ew-work-content'),purpose:bounds('.ew-procedure-brief'),steps:bounds('.ew-content-heading'),list:bounds('.ew-stage-list'),footer:bounds('.ew-author>footer'),
                titleRow:bounds('.ew-author-definition-head>.ew-author-heading'),title:bounds('.ew-author-definition-head h2'),badgeBounds:bounds('.ew-author-definition-head .ew-author-tag'),
                menu:bounds('.ew-procedure-menu'),menuOpacity:getComputedStyle(document.querySelector('.ew-procedure-menu')).opacity,
                footerItems:[...document.querySelector('.ew-author>footer').children].map(rect),
                retiredSummary:!!document.querySelector('.ew-content-needs,[data-author-action=summary_open]'),
                redundantOverview:!!document.querySelector('.ew-content-overview h3,.ew-content-meta,.ew-work-order-note'),
                availableWidth:document.querySelector('[data-ees-work-surface]').parentElement.getBoundingClientRect().width,
                badge:style('.ew-author-definition-head .ew-author-tag'),detail:style('.ew-procedure-brief>span:nth-child(2)'),
                tabs:style('.ew-author-tabs>button'),heading:style('.ew-author h2'),
                footerStyle:style('.ew-author>footer'),footerButton:style('.ew-author>footer>button'),primaryButton:document.querySelector('.ew-author>footer>.ew-primary')&&style('.ew-author>footer>.ew-primary'),
                extraHeader:document.querySelectorAll('#ees-work-panel>.ew-panel-header').length,
                factoryTabs:document.querySelectorAll('.ew-author-factories').length,
                factoryLabel:document.querySelector('.ew-author-factories')?.getAttribute('aria-label')??null,
                factoryViews:[...document.querySelectorAll('.ew-author-factories [data-author-action=factory]')].map(e=>({id:e.dataset.id,label:e.textContent.trim(),selected:e.getAttribute('aria-selected')})),
                overflow:document.querySelector('.ew-author-scroll').scrollWidth-document.querySelector('.ew-author-scroll').clientWidth};
            })()""")
            state = 'closed' if width == 480 else 'docked'
            self.assertEqual(metrics['chatState'], state)
            panel, sidebar, chat = metrics['panel'], metrics['sidebar'], metrics['chat']
            self.assertAlmostEqual(panel['x'], sidebar['x'] + sidebar['width'], delta=1)
            if state == 'docked':
                self.assertAlmostEqual(panel['x'] + panel['width'], chat['x'], delta=1)
                self.assertAlmostEqual(chat['x'] + chat['width'], width, delta=1)
            else:
                self.assertAlmostEqual(panel['x'] + panel['width'], width, delta=1)
            if width in (1920, 1366):
                expected = {1920: (256, 1104, 560), 1366: (56, 830, 480)}[width]
                for actual, planned in zip((sidebar['width'], panel['width'], chat['width']), expected):
                    self.assertAlmostEqual(actual, planned, delta=1)
            self.assertEqual(metrics['header']['height'], 48)
            self.assertEqual(metrics['extraHeader'], 0)
            # The sidebar scope has no duplicate factory tabs in the panel.
            self.assertEqual(metrics['factoryTabs'], 0)
            self.assertIsNone(metrics['factoryLabel'])
            self.assertEqual(metrics['factoryViews'], [])
            self.assertEqual(self.read('#ees-work-designer', 'ariaLabel'), '업무 절차 작성')
            self.assertGreater(metrics['card']['x'], panel['x'])
            self.assertLessEqual(metrics['card']['width'], min(960, panel['width']))
            # The flat overview precedes stages, with no retired summary card.
            self.assertFalse(metrics['retiredSummary'])
            self.assertFalse(metrics['redundantOverview'])
            self.assertEqual(self.text('.ew-content-heading>small'), '0개 단계')
            # The purpose is read on the folded line; its field is one press away (design mock 23, revision 3).
            self.assertTrue(self.browser.evaluate("document.querySelector('.ew-procedure-brief [data-author-action=info_toggle]').checkVisibility() && !document.querySelector('#ew-procedure-info [name=overview_description]').checkVisibility()"))
            self.assertLess(metrics['purpose']['y'], metrics['steps']['y'])
            # An empty procedure has no stage rows: the empty list is not drawn and the row for the first stage follows the heading.
            self.assertEqual(metrics['list']['height'], 0)
            self.assertLess(metrics['steps']['y'], self.browser.evaluate("document.querySelector('#ew-stage-editor')?.getBoundingClientRect().y ?? -1"))
            self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-author-action=stage_toggle]').length"), 0)
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-author-tabs>button')].map(e=>e.textContent.trim())"), ['업무 내용', '시험해 보기', '판정 단어', '게시 기록'])
            self.assertGreaterEqual(metrics['footer']['height'], 44)
            self.assertEqual(len(metrics['footerItems']), 3)
            for item in metrics['footerItems']:
                self.assertGreaterEqual(item['y'], metrics['footer']['y'] - 1)
                self.assertLessEqual(item['y'] + item['height'], metrics['footer']['y'] + metrics['footer']['height'] + 1)
            self.assertGreaterEqual(metrics['badgeBounds']['x'], metrics['title']['x'] + metrics['title']['width'] - 1)
            self.assertEqual(metrics['menuOpacity'], '1')
            self.assertAlmostEqual(metrics['menu']['x'] + metrics['menu']['width'], metrics['titleRow']['x'] + metrics['titleRow']['width'], delta=.5)
            self.assertGreaterEqual(int(metrics['heading']['size'].removesuffix('px')), 20)
            self.assertTrue(metrics['heading']['font'].startswith('"EES Noto Sans KR"'))
            self.assertGreaterEqual(int(metrics['detail']['size'].removesuffix('px')), 12)
            self.assertGreaterEqual(int(metrics['tabs']['size'].removesuffix('px')), 12)
            self.assertLessEqual(metrics['overflow'], 1)
            self.assertEqual(self.read('.ew-author-definition-head .ew-author-tag', 'dataset.state'), 'draft')
            self.assertIn('저장됨', self.text('[data-author-status]'))
            directory = self.screenshot('procedure-visual-content-empty-' + str(width))
            (directory / ('procedure-visual-content-empty-' + str(width) + '-geometry.json')).write_text(
                json.dumps(metrics, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.wait("[...document.querySelectorAll('#ees-work-designer img')].every(image=>image.complete&&image.naturalWidth>0)")
        assets = self.browser.evaluate("[...document.querySelectorAll('.ew-author-back img,.ew-content-heading img')].map(image=>[image.naturalWidth,image.getBoundingClientRect().width])")
        self.assertTrue(assets)
        self.assertTrue(all(natural == rendered for natural, rendered in assets), assets)
        self.click('[data-ees-chat-toggle]')
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'overlay'")
        self.click('[data-ees-chat-close]')
        self.wait("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'closed'")
        self.assertTrue(self.read('#ees-work-designer', 'checkVisibility()'))
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.state(workflow_id=identifier)['workflow'], original)
        self.assertEqual(self.server.completions, [])

    def test_b10_shared_tools_list_detail_picker_style_and_keyboard(self):
        # The product uses its real HTTP/SQLite paths; only installed Native
        # metadata and session are synthetic here (real Native is a separate gate).
        def badge_colors(selector):
            return self.browser.evaluate("(()=>{const s=getComputedStyle(document.querySelector("+json.dumps(selector)+"));return {background:s.backgroundColor.match(/[\\d.]+/g).map(Number),foreground:s.color.match(/[\\d.]+/g).map(Number)};})()")

        def assert_neutral_badge(colors):
            # The B10 cards distinguish unreviewed gray from the warm warning
            # badge. Check rendered colors, independent of CSS token/class names.
            # The theme's secondary text is a cool gray (#5E6573, channel spread 21);
            # the warm warning badge text (#96590C) has a spread of 138.
            for channels in colors.values():
                self.assertLessEqual(max(channels[:3])-min(channels[:3]), 24, colors)
                if len(channels) == 4:
                    self.assertGreaterEqual(channels[3], 0.95, colors)
            self.assertGreater(sum(colors['background'][:3])/3, 180, colors)
            self.assertLess(sum(colors['background'][:3])/3, 250, colors)
            self.assertGreater(sum(colors['background'][:3])-sum(colors['foreground'][:3]), 240, colors)

        self.server.native_plugins_enabled = True
        self.native_menu_fixture()
        self.navigate('/c/existing-chat')  # Reload Native config after enabling the fixture flag.
        self.wait("document.querySelector('#chat-input.ProseMirror') && document.querySelector('#ees-work-entry') && window.__eesNativeWorkV1?.refresh")
        self.open_sidebar()
        self.wait("document.querySelector('#ees-work-panel') && document.querySelector('#ees-work-system-trigger')?.getBoundingClientRect().height > 0")
        native = importlib.import_module(self.backend.__package__ + '.ees_workflow_native')
        source = (Path(__file__).resolve().parents[1] / 'agent-pack/skills/confluence-read/scripts/confluence_tool.py').read_text(encoding='utf-8')
        schemas = {'search_pages': {'type':'object','properties':{'query':{'type':'string'},'space_key':{'type':'string','default':''},'limit':{'type':'integer','default':5}},'required':['query']}, 'get_page': {'type':'object','properties':{'page_id':{'type':'string'}},'required':['page_id']}}
        reference = {'tool_id':'arbitrary-installed-id','function':'search_pages','revision':1,'content_hash':native.MANAGED_READ_SOURCE_HASHES['confluence'],'schema_hash':'b'*64,'config_hash':'c'*64,'environment':'d'*64}
        async def managed(): return [{'id':'arbitrary-installed-id','content':source}]
        async def inspect(actor, tool_id, function):
            return {'reference':{**reference,'function':function},'schema':schemas[function],'state':'allowed'}
        self.bridge.managed_tools, self.bridge.inspect = managed, inspect
        self.server.workflow.group_lookup = lambda _: [{'id':'shared-readers','name':'조회 팀'}]
        self.server.workflow.group_list_lookup = lambda: [{'id':'shared-readers','name':'조회 팀'}]
        items = asyncio.run(self.server.workflow.shared_tools.discover(self.server.user))
        self.refresh(); self.open_tools(shared_list=True)
        self.wait("document.querySelector('[data-author-action=shared_open][data-id=managed-search_pages]')")
        self.assertEqual(self.read('#ees-work-designer', 'ariaLabel'), '도구 작성')
        self.assertEqual(self.text('[data-author-action=shared_open][data-id=managed-search_pages] [data-state]'), '확인 전')
        unreviewed_list_colors = badge_colors('[data-author-action=shared_open][data-id=managed-search_pages] [data-state]')
        assert_neutral_badge(unreviewed_list_colors)
        self.screenshot('shared-b10-1-before-review')
        self.click('[data-author-action=shared_open][data-id=managed-search_pages]')
        self.assertEqual(self.text('.ew-shared-card .ew-author-tag'), '확인 전')
        unreviewed_detail_colors = badge_colors('.ew-shared-card .ew-author-tag')
        assert_neutral_badge(unreviewed_detail_colors)
        self.assertTrue(self.read('[data-author-action=shared_review]', 'checkVisibility()'))
        self.screenshot('shared-b10-2-before-review')
        self.click('[data-author-action=shared_list]')
        with self.server.workflow._db(write=True) as db:
            for item in items:
                if item['target']!='Confluence': continue
                item.update(state='available', version=1, revision=1, group_ids=['shared-readers'] if item['function']=='search_pages' else ['other-readers'], responsible_user_id=self.server.user['id'])
                db.execute('INSERT INTO work_shared_tools VALUES(?,?,?)',(item['id'],1,json.dumps(item,ensure_ascii=False)))
                db.execute('INSERT INTO work_shared_tool_versions VALUES(?,?,?)',(item['id'],1,json.dumps({'version':1,'at':1792051200,'input_schema':item['input_schema'],'output_schema':item['output_schema'],'reference':item['reference']},ensure_ascii=False)))
        wid = self.author(name='공용 도구 선택 시험', jobs=1)
        self.refresh()
        self.open_tools(shared_list=True)
        self.wait("document.querySelector('[data-author-action=shared_open]')")
        self.assertEqual(self.read('#ees-work-designer', 'ariaLabel'), '도구 작성')
        self.assertNotIn('기능 연결', self.text('#ees-work-entry'))
        self.assertIn('‘확인 전’ 도구는 저장돼 있지만 업무절차에서 아직 고를 수 없습니다.', self.text('#ees-work-designer'))
        self.assertIn('이전 방식 도구 · 관리 시스템별', self.text('#ees-work-designer'))
        self.screenshot('shared-b10-1-list')
        self.click('[data-author-action="shared_open"][data-id="managed-search_pages"]')
        for label in ('하는 일','입력과 결과','쓰는 곳','지금 버전','버전 기록','프로그램 갱신으로만 바뀝니다'):
            self.assertIn(label,self.text('#ees-work-designer'))
        self.screenshot('shared-b10-2-detail-top')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=shared_review]')"))
        for label in ('찾을 말', '공간', '개수', '글자', '숫자'):
            self.assertIn(label, self.text('#ees-work-designer'))
        reference['config_hash'] = 'e'*64
        self.refresh()
        self.wait("!!document.querySelector('[data-author-action=shared_review]')")
        self.assertEqual(self.text('.ew-shared-card .ew-author-tag'), '도구 확인 필요')
        review_colors = badge_colors('.ew-shared-card .ew-author-tag')
        self.assertGreater(review_colors['foreground'][0]-review_colors['foreground'][2], 40, review_colors)
        self.assertNotEqual(unreviewed_list_colors, review_colors)
        self.assertNotEqual(unreviewed_detail_colors, review_colors)
        self.click('[data-author-action=shared_review]')
        for label in ('항목별 비교', '현재', '새 내용', '찾을 말', '공간', '개수', '결과', '확인 근거 (필수)'):
            self.assertIn(label, self.text('#ees-work-dialog'))
        self.assertIn('바뀐 항목: 연결 설정', self.text('#ees-work-dialog'))
        self.assertNotIn('e'*64, self.text('#ees-work-dialog'))
        review_layout = self.browser.evaluate("(()=>{const access=document.querySelector('.ew-shared-access'),g=access.querySelector('fieldset').getBoundingClientRect(),o=access.querySelector('[name=owner]').closest('label').getBoundingClientRect();return {display:getComputedStyle(access).display,group_bottom:g.bottom,owner_top:o.top,gap:o.top-g.bottom};})()")
        self.assertEqual(review_layout['display'], 'grid')
        self.assertGreaterEqual(review_layout['gap'], 10, review_layout)
        self.screenshot('shared-b10-2-review-comparison')
        self.click('#ees-work-dialog [data-dialog-cancel]')
        reference['config_hash'] = 'c'*64
        self.refresh()
        self.wait("!document.querySelector('[data-author-action=shared_review]')")
        self.assertTrue(self.read('[data-author-action=shared_native]','checkVisibility()'))
        self.browser.evaluate("document.querySelector('[data-author-action=shared_native]').focus()")
        self.key('Tab',9)
        detail_focus = self.browser.evaluate("({visible:document.activeElement.matches(':focus-visible'),outline:getComputedStyle(document.activeElement).outlineStyle})")
        self.assertTrue(detail_focus['visible'], detail_focus)
        self.assertNotEqual(detail_focus['outline'],'none', detail_focus)
        geometry = self.browser.evaluate("[...document.querySelectorAll('.ew-shared-card')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {width:r.width,x:r.x,border:s.borderRadius,background:s.backgroundColor,padding:s.padding};})")
        self.assertGreater(len(geometry),4)
        self.assertTrue(all(item['width']>250 for item in geometry),geometry)
        self.assertEqual(len({round(item['x']) for item in geometry}),1)
        directory = self.screenshot('shared-b10-2-detail')
        # A retained fixture action cannot navigate to the retired Native tools page,
        # even when this account has the upstream workspace.tools grant.
        location = self.browser.evaluate('location.pathname')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=native_open][data-native-id=tools]')"))
        self.click('[data-author-action=shared_native]')
        self.assertEqual(self.browser.evaluate('location.pathname'), location)
        self.assertTrue(self.read('[data-author-action=shared_list]', 'checkVisibility()'))
        self.click('[data-action=procedures]')
        self.wait("document.querySelector('[data-author-action=open][data-id=\""+wid+"\"]')")
        self.click('[data-author-action="open"][data-id="'+wid+'"]')
        self.click('.ew-author-tabs [data-author-action=tab][data-tab=content]')
        self.open_author_job_ui('job-0')
        # C66 shows the picker only for a tool method. This fixture starts as
        # human; choose the method through its actual control before B10 checks.
        self.click('.ew-job-method [name=mode][value=tool]')
        self.wait("document.querySelector('.ew-job-method [value=tool]')?.checked")
        self.open_job_tool_setup()
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-job-tool-candidate=\"shared:managed-search_pages\"]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-job-tool-candidate=\"shared:managed-get_page\"]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog .ew-author-tag')"))
        self.click('[data-job-tool-candidate="shared:managed-search_pages"]')
        self.job_tool_value('query', '설치 가이드')
        self.job_tool_value('space_key', 'EMS')
        self.job_tool_value('limit', '5')
        picker_geometry = self.browser.evaluate("""(()=>{const dialog=document.querySelector('#ees-work-dialog'),row=dialog.querySelector('[data-job-tool-candidate="shared:managed-search_pages"]'),r=row.getBoundingClientRect();return {overflow:dialog.scrollWidth-dialog.clientWidth,row:{width:r.width,height:r.height},questions:[...dialog.querySelectorAll('[data-job-tool-value]')].map(e=>e.dataset.jobToolValue)};})()""")
        self.assertLessEqual(picker_geometry['overflow'], 1)
        self.assertGreater(picker_geometry['row']['width'], 0)
        self.assertEqual(picker_geometry['questions'], ['query', 'space_key', 'limit'])
        self.key('Tab', 9)
        self.assertTrue(self.browser.evaluate("document.activeElement.matches(':focus-visible')"))
        self.assertNotEqual(self.browser.evaluate("getComputedStyle(document.activeElement).outlineStyle"), 'none')
        self.screenshot('shared-b10-5-picker')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog')")
        self.assertIn('페이지 찾기', self.text('.ew-job-main'))
        self.assertNotIn('확정 목록에서 도구 인자 연결', self.text('#ees-work-designer'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-author-node [name=result_argument],#ew-author-node [name=result_job_id]')"))
        self.screenshot('shared-b10-5-selected-no-handoff')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        # Read-retry is an existing stored capability outside the 12판 detail.
        # Seed its saved value through the same service, then prove an ordinary
        # UI edit/save keeps it. Do not reintroduce a removed settings editor.
        saved = self.state(workflow_id=wid)['workflow']
        definition = deepcopy(saved['draft'])
        definition['nodes']['job-0']['read_retry'] = {'count': 1, 'deadline_seconds': 30}
        self.command('save_draft', workflow_id=wid, expected_revision=saved['revision'], definition=definition)
        self.refresh()
        self.wait("document.querySelector('#ew-author-node [name=name]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=read_retry_count],[name=read_retry_deadline],[data-author-action=job_section]')"))
        self.fill('#ew-author-node [name=name]', '공용 도구와 기존 재조회 설정 보존')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        stored = self.state(workflow_id=wid)['workflow']['draft']['nodes']['job-0']
        self.assertEqual(stored['shared_tool_id'], 'managed-search_pages')
        self.assertNotIn('tool_reference', stored)
        self.assertNotIn('tool_contract_revision', stored)
        self.assertEqual(set(stored['argument_bindings']), {'query', 'space_key', 'limit'})
        self.assertEqual(stored['read_retry'], {'count': 1, 'deadline_seconds': 30})
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action=validate]')
        self.wait("document.querySelector('[data-author-action=publish]')?.disabled === false")
        self.assertEqual(self.state(workflow_id=wid)['workflow']['validation']['errors'], [])
        self.publish_from_editor()
        self.wait_for_publication()
        self.screenshot('shared-b10-5-read-retry-published')
        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
            system_id='EMS', factory_id='*', roles=['manager', 'participant'])
        self.server.user['role'] = 'user'
        self.server.workflow.group_lookup = lambda _: []
        self.refresh(); self.open_tools(shared_list=True)
        self.wait("document.querySelector('.ew-draft-list .ew-author-empty')")
        self.assertIn('등록된 도구가 없습니다.', self.text('.ew-draft-list'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=draft_new]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-draft-list [data-author-action=shared_open],.ew-draft-list [data-author-action=draft_open]')"))
        self.assertEqual(self.operations()['tool_drafts'], [])
        self.screenshot('shared-b10-1-empty-list')
        (directory/'shared-b10-comparison.json').write_text(json.dumps({'scope':'actual built product with synthetic Native session/metadata; real HTTP and SQLite','figma':{'B10-1':'1369:732','B10-2':'1368:724','B10-5':'1372:741'},'detail_cards':geometry,'review_layout':review_layout,'keyboard_focus':detail_focus,'badge_colors':{'unreviewed_list':unreviewed_list_colors,'unreviewed_detail':unreviewed_detail_colors,'review_required':review_colors},'picker_geometry':picker_geometry,'checked':['common panel heading','before-review tags in list and detail','neutral before-review badges distinct from review warning','empty visible list notice','authored drafts excluded from procedure selection notice','legacy management entry','detail sections','admin Native link','no C45 menu','usable-only explicit-apply tool setup','tool questions in one dialog','retired read badge absent','saved shared ID without fixed reference','real query/space_key/limit schema','no redundant review button','per-field current/new comparison','Native Tools title','changed category notice','group and owner separate rows','shared list handoff controls absent','only query/space_key/limit binding keys','stored read retry preserved by visible UI edit and published'],'onsite':'unverified'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

    def test_tool_scope_drafts_survive_location_changes_from_procedures(self):
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_tools(shared_list=True)
        self.wait("document.querySelector('.ew-scope-wrap').getBoundingClientRect().height > 50")
        self.screenshot('tools-scope-list-1920')
        self.click('[data-author-action=draft_new]')
        self.fill('[name=draft_name]', 'EMS 저장 전 도구')
        self.assertEqual(self.read('[name=draft_system]', 'value'), 'EMS')

        def switch_from_procedures(system):
            self.click('#ees-work-entry [data-action=procedures]')
            self.click('#ees-work-system-trigger')
            self.click('[data-action=choose_system][data-system-id=' + system + ']')
            self.wait("document.querySelector('#ees-work-system-trigger')?.textContent.includes(" + json.dumps(system) + ")")
            self.open_tools(shared_list=True)
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-tool-draft-form')"))
            self.click('[data-author-action=draft_new]')
            self.assertEqual(self.read('[name=draft_system]', 'value'), system)

        switch_from_procedures('FDC')
        self.fill('[name=draft_name]', 'FDC 저장 전 도구')
        switch_from_procedures('EMS')
        self.assertEqual(self.read('[name=draft_name]', 'value'), 'EMS 저장 전 도구')
        switch_from_procedures('FDC')
        self.assertEqual(self.read('[name=draft_name]', 'value'), 'FDC 저장 전 도구')
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            geometry = self.browser.evaluate("""(()=>{
              const form=document.querySelector('#ew-tool-draft-form');
              return {overflow:form.scrollWidth-form.clientWidth, fields:
                [...form.querySelectorAll('.ew-draft-scope select')].map(e=>{
                  const r=e.getBoundingClientRect(),s=getComputedStyle(e);
                  return {left:r.left,right:r.right,width:r.width,height:r.height,font:s.fontFamily};})};})()""")
            self.assertLessEqual(geometry['overflow'], 1, geometry)
            self.assertEqual(len(geometry['fields']), 2, geometry)
            for field in geometry['fields']:
                self.assertGreater(field['width'], 40, geometry)
                self.assertGreaterEqual(field['left'], -1, geometry)
                self.assertLessEqual(field['right'], width + 1, geometry)
            directory = self.screenshot('tools-scope-basic-' + str(width))
            (directory / ('tools-scope-basic-' + str(width) + '.json')).write_text(
                json.dumps(geometry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        requests = [event['params']['request'] for event in self.browser.events
                    if event.get('method') == 'Network.requestWillBeSent']
        self.assertFalse(any('"tool_draft_' in request.get('postData', '') for request in requests))

    def test_tools_phase1_code_input_output_save_and_reload(self):
        """Real HTTP/SQLite round trip; never execute the authored Python."""
        def assert_primary_legible(selector):
            self.wait("document.querySelector(" + json.dumps(selector) + ")?.disabled === false")
            colors = self.browser.evaluate("(()=>{const s=getComputedStyle(document.querySelector(" + json.dumps(selector) + "));const rgba=value=>{const c=value.match(/[\\d.]+/g).map(Number);return [...c.slice(0,3),c.length>3?c[3]:1];};return {background:rgba(s.backgroundColor),foreground:rgba(s.color)};})()")
            self.assertTrue(colors['background'] != colors['foreground'] and colors['background'][3] > 0, colors)

        fixture = json.loads((Path(__file__).parent / 'fixtures/tools_phase1_contract.json').read_text(encoding='utf-8'))['draft']
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_tools(shared_list=True)
        assert_primary_legible('[data-author-action=draft_new]')
        self.click('[data-author-action=draft_new]')
        for name in ('name', 'description', 'target'):
            self.fill('[name=draft_' + name + ']', fixture[name])
        tabs = "#ees-work-designer [role=tablist] [role=tab][data-author-action=draft_tab]"
        self.assertEqual(self.browser.evaluate(
            "[...document.querySelectorAll(" + json.dumps(tabs) + ")].map(e=>[e.dataset.id,e.textContent.trim(),e.disabled])"),
            [['basic', '기본 정보', False], ['io', '입력·결과', False],
             ['trial', '시험', False], ['use', '사용·기록', False]])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-tool-draft-form [name=owner],#ew-tool-draft-form [name=responsible_user_id]')"))
        self.screenshot('tools-phase1-basic-1920')
        self.click('[data-author-action=draft_code]')
        self.fill('[name=draft_code]', fixture['code'])
        self.click('[data-author-action=draft_check]')
        self.wait("document.querySelector('[name=draft_function]')?.value === 'list_documents' && !document.querySelector('[data-author-action=draft_save_next]').disabled")
        assert_primary_legible('[data-author-action=draft_save_next]')
        # The first response checked an empty function selection. Auto-selecting
        # its sole function changes the draft; that response is now stale.
        self.assertEqual(self.text('.ew-draft-code .ew-draft-check > strong'), '변경 뒤 다시 확인해 주세요')
        self.assertIn('코드를 실행하지 않는 정적 검사', self.text('.ew-draft-code'))
        code_layouts = []
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            self.browser.evaluate("document.querySelector('.ew-draft-code').scrollTo({top:0,behavior:'instant'})")
            geometry = self.browser.evaluate("(()=>{const e=document.querySelector('.ew-draft-code'),r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:e.scrollWidth-e.clientWidth};})()")
            self.assertGreaterEqual(geometry['left'], -1, geometry)
            self.assertGreaterEqual(geometry['top'], -1, geometry)
            self.assertLessEqual(geometry['right'], width + 1, geometry)
            self.assertLessEqual(geometry['bottom'], height + 1, geometry)
            self.assertLessEqual(geometry['overflow'], 1, geometry)
            self.assertEqual(self.read('[name=draft_code]', 'value'), fixture['code'])
            directory = self.screenshot('tools-phase1-code-' + str(width))
            # CI477 kept the dialog inside the viewport but let its flex body
            # shrink under the footer. Check contents and real pointer targets
            # after scrolling the unchanged dialog to its footer as a user can.
            self.browser.evaluate("document.querySelector('.ew-draft-code-footer').scrollIntoView({block:'end',inline:'nearest',behavior:'instant'})")
            footer_layout = self.browser.evaluate("""(()=>{
                const dialog=document.querySelector('.ew-draft-code'),
                    footer=dialog.querySelector('.ew-draft-code-footer'),
                    rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};},
                    buttons=[...footer.querySelectorAll('button')].map(button=>{
                        const r=button.getBoundingClientRect(),range=document.createRange();
                        range.selectNodeContents(button);
                        const lines=[...range.getClientRects()];
                        return {action:button.dataset.authorAction,...rect(button),
                            lines:new Set(lines.map(line=>Math.round(line.top))).size,
                            textClipped:lines.some(line=>line.left<r.left-1||line.right>r.right+1||line.top<r.top-1||line.bottom>r.bottom+1),
                            hitTest:button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
                            disabled:button.disabled};
                    });
                return {footer:rect(footer),columns:rect(dialog.querySelector('.ew-draft-code-columns')),
                    main:rect(dialog.querySelector('.ew-draft-code-main')),note:rect(footer.querySelector('small')),
                    buttons,scrollTop:dialog.scrollTop};
            })()""")
            code_layouts.append({'width': width, 'height': height, 'dialog': geometry, **footer_layout})
            (directory / 'tools-phase1-code-geometry.json').write_text(
                json.dumps(code_layouts, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            self.assertGreaterEqual(footer_layout['footer']['top'] + 1,
                                    max(footer_layout['columns']['bottom'], footer_layout['main']['bottom']), footer_layout)
            self.assertEqual([button['action'] for button in footer_layout['buttons']], ['draft_code_close', 'draft_save_next'])
            for button in footer_layout['buttons']:
                self.assertGreaterEqual(button['lines'], 1, button)
                self.assertLessEqual(button['lines'], 2, button)
                self.assertFalse(button['textClipped'], button)
                self.assertTrue(button['hitTest'], button)
                self.assertFalse(button['disabled'], button)
            if width <= 600:
                self.assertLessEqual(footer_layout['note']['bottom'],
                                     min(button['top'] for button in footer_layout['buttons']) + 1, footer_layout)
            if footer_layout['scrollTop'] > 0:
                self.screenshot('tools-phase1-code-footer-' + str(width))
        self.authoring_viewport(1920, 1080, overlay=False)
        self.click('[data-author-action=draft_save_next]')
        self.wait("document.querySelector('[name=draft_input_0_question]') && document.querySelector('[data-draft-status]')?.textContent.includes('r1')")
        identifier = self.operations()['tool_drafts'][0]['id']
        first_saved = self.tool_command('tool_draft_get', tool_id=identifier)['tool_draft']
        self.assertEqual(first_saved['draft']['function'], 'list_documents')
        self.assertNotIn('function_selection', [error['code'] for error in first_saved['check']['errors']])
        self.assertNotIn('작성한 공개 함수 중 사용할 함수를 선택', self.text('#ew-tool-draft-form .ew-draft-check'))
        question = fixture['input_ui']['doc_types']
        self.fill('[name=draft_input_0_label]', question['label'])
        self.fill('[name=draft_input_0_question]', question['question'])
        for index, label in enumerate(question['option_labels'].values()):
            self.fill('[name=draft_input_0_option_' + str(index) + ']', label)
        self.assertEqual(self.read('[name=draft_input_0_widget]', 'value'), 'multiselect')
        self.browser.evaluate("document.querySelector('#ees-work-designer .ew-author-scroll').scrollTo({top:0,behavior:'instant'})")
        self.screenshot('tools-phase1-input-1920')
        self.click('[data-author-action=draft_part][data-id=outputs]')
        self.click('.ew-draft-binding:has([name=draft_output_path]) > summary')
        self.fill('[name=draft_output_path]', fixture['output_ui']['path'])
        for index, field in enumerate(fixture['output_ui']['fields']):
            self.click('[data-author-action=draft_output_add]')
            prefix = '[name=draft_output_' + str(index) + '_'
            for name in ('label', 'path'):
                self.fill(prefix + name + ']', field[name])
            self.choose(prefix + 'role]', field['role'])
            if field['hidden']:
                self.click(prefix + 'hidden]')
        self.click('[data-author-action=draft_save]')
        self.wait("document.querySelector('[data-draft-status]')?.textContent.includes('저장됨 · r2')")
        saved = self.tool_command('tool_draft_get', tool_id=identifier)['tool_draft']
        self.assertEqual(saved['draft'], {**fixture, 'scope': {'system_id': 'EMS', 'factory_id': ''}})
        self.assertTrue(saved['check']['valid'], saved['check'])
        self.assertIsNone(saved['active_version'])
        self.assertEqual((saved['created_by'], saved['updated_by']), (self.server.user['id'], self.server.user['id']))
        self.assertEqual(self.bridge.calls, [])
        # A page reload discards the editor's in-memory cache. Reopen through
        # the product list and compare values returned by the real API.
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#chat-input.ProseMirror') && document.querySelector('#ees-work-entry')")
        self.open_sidebar()
        self.wait("document.querySelector('#ees-work-panel') && window.__eesNativeWorkV1?.refresh")
        self.open_tools(shared_list=True)
        self.screenshot('tools-phase1-list-1920')
        self.click('[data-author-action=draft_open][data-id="' + identifier + '"]')
        self.wait("document.querySelector('[name=draft_name]')?.value === " + json.dumps(fixture['name']))
        self.assertEqual(self.read('[name=draft_system]', 'value'), 'EMS')
        self.assertEqual(self.read('[name=draft_factory]', 'value'), '')
        self.click('[data-author-action=draft_tab][data-id=io]')
        self.assertEqual(self.read('[name=draft_input_0_question]', 'value'), question['question'])
        self.click('[data-author-action=draft_part][data-id=outputs]')
        self.assertEqual(self.read('[name=draft_output_path]', 'value'), 'documents')
        self.assertTrue(self.read('[name=draft_output_3_hidden]', 'checked'))
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            self.assertLessEqual(self.browser.evaluate("document.querySelector('#ees-work-designer').scrollWidth-document.querySelector('#ees-work-designer').clientWidth"), 1)
            self.assertTrue(self.read('[data-author-action=draft_save]', 'checkVisibility()'))
            self.screenshot('tools-phase1-output-' + str(width))
        self.assertEqual(self.tool_command('tool_draft_get', tool_id=identifier)['tool_draft'], saved)
        self.assertEqual(self.server.completions, [])

    def test_tools_phase1_conflict_retains_editor_and_revoked_admin_hides_code(self):
        fixture = json.loads((Path(__file__).parent / 'fixtures/tools_phase1_contract.json').read_text(encoding='utf-8'))['draft']
        initial = self.tool_command('tool_draft_save', draft=fixture)['tool_draft']
        self.refresh()
        self.open_tools(shared_list=True)
        self.click('[data-author-action=draft_open][data-id="' + initial['id'] + '"]')
        self.wait("document.querySelector('[name=draft_name]')")
        self.fill('[name=draft_name]', '이 화면에서 작성 중')
        newer = deepcopy(fixture)
        newer['name'] = '다른 창에서 먼저 저장'
        saved = self.tool_command('tool_draft_save', revision=1, tool_id=initial['id'], draft=newer)['tool_draft']
        self.click('[data-author-action=draft_save]')
        self.wait("document.querySelector('#ees-work-designer [role=alert]')?.textContent.includes('입력은 유지')")
        self.assertEqual(self.read('[name=draft_name]', 'value'), '이 화면에서 작성 중')
        self.assertEqual(self.tool_command('tool_draft_get', tool_id=initial['id'])['tool_draft'], saved)
        self.screenshot('tools-phase1-conflict-input-retained')
        # The account directory is the fixture, while refreshed authorization
        # and response filtering run through production code.
        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
            system_id='EMS', factory_id='*', roles=['manager', 'participant'])
        self.server.user['role'] = 'user'
        self.refresh()
        self.open_tools(shared_list=True)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=draft_new],[data-author-action=draft_open],[name=draft_code]')"))
        self.assertNotIn('이 화면에서 작성 중', self.text('#ees-work-designer'))
        self.assertEqual(self.operations()['tool_drafts'], [])
        self.assertEqual(self.bridge.calls, [])

    def test_tools_phase1_import_copies_source_and_never_activates_it(self):
        fixture = json.loads((Path(__file__).parent / 'fixtures/tools_phase1_contract.json').read_text(encoding='utf-8'))['draft']
        source = {'name': '합성 기존 도구', 'code': fixture['code'], 'function': fixture['function']}
        source_reads = []

        async def candidates(actor):
            return [{'id': 'synthetic-source', 'name': source['name'], 'functions': [source['function']]}]

        async def read_source(actor, source_id, function):
            self.assertEqual((source_id, function), ('synthetic-source', fixture['function']))
            source_reads.append((actor['id'], source_id, function))
            return deepcopy(source)

        self.bridge.tool_import_sources = candidates
        self.bridge.read_tool_import_source = read_source
        self.refresh()
        self.open_tools(shared_list=True)
        self.click('[data-author-action=draft_new]')
        self.click('[data-author-action=draft_import_picker]')
        self.wait("document.querySelector('[data-author-action=draft_import][data-id=synthetic-source]')")
        self.click('[data-author-action=draft_import][data-id=synthetic-source][data-function=list_documents]')
        self.wait("document.querySelector('[name=draft_name]')?.value === '합성 기존 도구'")
        self.assertEqual(len(source_reads), 1)
        self.assertEqual(source['code'], fixture['code'])
        identifier = self.operations()['tool_drafts'][0]['id']
        saved = self.tool_command('tool_draft_get', tool_id=identifier)['tool_draft']
        self.assertEqual(saved['draft']['code'], fixture['code'])
        self.assertIsNone(saved['active_version'])
        self.assertFalse(saved['check']['valid'])  # Result mapping is unfinished.
        self.click('[data-author-action=draft_code]')
        self.assertEqual(self.read('[name=draft_code]', 'value'), fixture['code'])
        source['code'] = '# Original changed after copy'
        self.assertEqual(self.tool_command('tool_draft_get', tool_id=identifier)['tool_draft']['draft']['code'], fixture['code'])
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_tools_phase2_connection_returns_to_code_and_trial_at_each_viewport(self):
        fixture, key = self.phase2_authored_tool()
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        self.assertTrue(self.read('[data-author-action=draft_trial_start]', 'disabled'))
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        self.screenshot('tools-phase2-t05b-before-connection-1920')
        positions = []
        for origin in ('code', 'trial'):
            for width, height in ((1920, 1080), (1366, 768), (360, 768)):
                self.authoring_viewport(width, height, overlay=width <= 480)
                if origin == 'code':
                    self.click('[data-author-action=draft_tab][data-id=basic]')
                    self.click('[data-author-action=draft_code]')
                else:
                    self.click('[data-author-action=draft_tab][data-id=trial]')
                container = '.ew-draft-code' if origin == 'code' else '#ees-work-designer .ew-author-scroll'
                self.browser.evaluate("document.querySelector('[data-author-action=draft_connection]').scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})")
                before = self.read(container, 'scrollTop')
                connection = self.tool_command('tool_draft_connection_get', tool_id=key)['connection']
                self.click('[data-author-action=draft_connection]')
                self.wait("document.querySelector('#ew-tool-connection-form')")
                self.assertEqual(self.read('[name=draft_connection_token]', 'value'), '')
                self.assertEqual(self.read('[name=draft_connection_token]', 'type'), 'password')
                self.fill('[name=draft_connection_url]', fixture['connection']['base_url'])
                self.fill('[name=draft_connection_token]', fixture['connection']['token'])
                modal_geometry = self.phase2_modal_geometry(width, height)
                self.screenshot('tools-phase2-t02b-' + origin + '-' + str(width))
                self.click('[data-author-action=draft_modal_cancel]')
                self.wait("!document.querySelector('#ew-tool-connection-form')")
                self.assertEqual(self.tool_command('tool_draft_connection_get', tool_id=key)['connection'], connection)
                self.assertAlmostEqual(self.read(container, 'scrollTop'), before, delta=1)
                self.assertEqual(self.browser.evaluate('document.activeElement?.dataset.authorAction'), 'draft_connection')
                self.click('[data-author-action=draft_connection]')
                self.wait("document.querySelector('#ew-tool-connection-form')")
                self.assertEqual(self.read('[name=draft_connection_token]', 'value'), '')
                self.fill('[name=draft_connection_url]', fixture['connection']['base_url'])
                if not connection['token_set']:
                    self.fill('[name=draft_connection_token]', fixture['connection']['token'])
                self.click('[data-author-action=draft_connection_save]')
                self.wait("!document.querySelector('#ew-tool-connection-form') && !document.querySelector('[data-author-action=draft_connection]').disabled")
                saved = self.tool_command('tool_draft_connection_get', tool_id=key)['connection']
                self.assertTrue(saved['configured'] and saved['token_set'], saved)
                self.assertNotIn(fixture['connection']['token'], json.dumps(saved))
                self.assertAlmostEqual(self.read(container, 'scrollTop'), before, delta=1)
                self.assertEqual(self.browser.evaluate('document.activeElement?.dataset.authorAction'), 'draft_connection')
                positions.append({'origin': origin, 'width': width, 'before': before, 'after': self.read(container, 'scrollTop'), 'modal': modal_geometry})
                if origin == 'code':
                    self.assertEqual(self.read('[name=draft_code]', 'value'), fixture['draft']['code'])
                    self.click('[data-author-action=draft_code_close]')
                else:
                    self.assertTrue(self.read('[name=draft_trial_0_option_0]', 'checked'))
                    self.assertTrue(self.read('[name=draft_trial_0_option_1]', 'checked'))
        self.authoring_viewport(1920, 1080, overlay=False)
        self.assertFalse(self.read('[data-author-action=draft_trial_start]', 'disabled'))
        directory = self.screenshot('tools-phase2-t05e-after-connection-1920')
        (directory / 'tools-phase2-connection-return.json').write_text(json.dumps(positions, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertEqual(self.authored_native.run_calls, [])
        self.assertIsNone(self.tool_command('tool_draft_get', tool_id=key)['tool_draft']['active_version'])

    def test_tools_phase2_trial_activation_revision_groups_and_disable_roundtrip(self):
        fixture, key = self.phase2_authored_tool(connected=True)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        tested = self.phase2_trial(key)
        self.assertTrue(tested['trial']['eligible_for_activation'], tested['trial'])
        self.assertEqual((tested['trial']['count'], tested['trial']['completeness']), (2, 'complete'))
        self.assertEqual(tested['trial']['inputs'], fixture['inputs'])
        self.assertEqual(tested['trial']['raw_result'], fixture['result'])
        self.assertEqual(self.authored_native.run_calls[0]['code'], fixture['draft']['code'])
        self.assertIsNone(tested['active_version'])
        self.fill('[name=draft_trial_evidence]', fixture['evidence'])
        self.phase2_viewport_evidence('tools-phase2-t05-success')
        self.click('.ew-draft-trial-raw > summary')
        self.assertIn('EMS 셋업 설계서', self.text('.ew-draft-trial-raw'))
        self.assertNotIn(fixture['connection']['token'], self.text('.ew-draft-trial-raw'))
        self.click('[data-author-action=draft_use_open]')
        self.wait("document.querySelector('#ew-tool-use-form')")
        self.click('[name="draft_use_group:group-ems"]')
        self.fill('[name=draft_use_evidence]', fixture['evidence'])
        self.phase2_viewport_evidence('tools-phase2-t05a-use-confirm', modal=True,
                                      evidence=fixture['evidence'])
        self.click('[data-author-action=draft_use_confirm]')
        self.wait("document.querySelector('[data-active-version]')?.dataset.activeVersion === '1'")
        first = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual((first['active_version'], first['use']['state'], first['use']['groups']), (1, 'active', fixture['groups']))
        self.assertEqual(len(first['use']['versions']), 1)
        self.phase2_viewport_evidence('tools-phase2-t06-active')
        self.click('[role=tab][data-author-action=draft_tab][data-id=io]')
        changed_question = fixture['draft']['input_ui']['doc_types']['question'] + ' (수정본)'
        self.fill('[name=draft_input_0_question]', changed_question)
        self.click('[data-author-action=draft_save]')
        self.wait("document.querySelector('[data-draft-status]')?.textContent.includes('r2')")
        edited = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(edited['active_version'], 1)
        self.assertEqual(edited['use'], first['use'])
        self.assertEqual(len(self.authored_native.run_calls), 1)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        self.assertIn('업무에서는 사용 버전 v1 유지', self.text('#ees-work-designer'))
        self.screenshot('tools-phase2-t05d-saved-revision-keeps-active-1920')
        retested = self.phase2_trial(key)
        self.assertEqual(retested['trial']['draft_revision'], 2)
        self.phase2_use(fixture)
        promoted = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(promoted['active_version'], 2)
        self.assertEqual([item['version'] for item in promoted['use']['versions']], [1, 2])
        self.assertEqual(promoted['use']['versions'][0], first['use']['versions'][0])
        self.click('[data-author-action=draft_use_access]')
        self.wait("document.querySelector('#ew-tool-use-form')")
        self.click('[name="draft_use_group:group-apc"]')
        self.click('[data-author-action=draft_use_confirm]')
        self.wait("!document.querySelector('#ew-tool-use-form')")
        access = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(access['use']['groups'], ['group-apc', 'group-ems'])
        self.assertEqual(access['use']['active_version'], 2)
        self.assertEqual(access['use']['versions'], promoted['use']['versions'])
        self.click('[data-author-action=draft_use_disable]')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('[data-use-state]')?.dataset.useState === 'disabled'")
        disabled = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(disabled['use']['active_version'], 2)
        self.assertEqual(disabled['use']['versions'], promoted['use']['versions'])
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial(key)
        self.phase2_use(fixture, groups=['group-apc', 'group-ems'])
        confirmed = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual((confirmed['use']['state'], confirmed['active_version']), ('disabled', 2))
        self.assertEqual(confirmed['use']['versions'], promoted['use']['versions'])
        self.screenshot('tools-phase2-disabled-after-reconfirmation-1920')
        self.assertEqual(self.server.completions, [])

    def test_tools_phase2_failure_empty_partial_and_unknown_keep_trial_inputs(self):
        fixture, key = self.phase2_authored_tool(connected=True)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        self.authored_native.result = {'status': 'failed', 'raw_result': None, 'duration_ms': 12,
                                      'error_code': 'native_authentication_failed'}
        failed = self.phase2_trial(key, status='failed')
        self.assertFalse(failed['trial']['eligible_for_activation'])
        self.assertTrue(self.read('[name=draft_trial_0_option_0]', 'checked'))
        self.assertTrue(self.read('[name=draft_trial_0_option_1]', 'checked'))
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        self.screenshot('tools-phase2-t05c-failure-inputs-retained-1920')
        self.click('[data-author-action=draft_connection]')
        self.wait("document.querySelector('#ew-tool-connection-form')")
        invalid_url = fixture['connection']['base_url'] + '?token=not-a-base-url'
        self.fill('[name=draft_connection_url]', invalid_url)
        self.click('[data-author-action=draft_connection_save]')
        self.wait("document.querySelector('.ew-draft-modal [role=alert]')")
        self.assertEqual(self.read('[name=draft_connection_url]', 'value'), invalid_url)
        self.click('[data-author-action=draft_modal_cancel]')
        self.wait("!document.querySelector('#ew-tool-connection-form')")
        self.assertTrue(self.read('[name=draft_trial_0_option_0]', 'checked'))
        self.phase2_trial_inputs(fixture['empty_inputs']['doc_types'])
        self.authored_native.result = {'status': 'succeeded', 'raw_result': {'documents': []}, 'duration_ms': 14}
        empty = self.phase2_trial(key)
        self.assertEqual((empty['trial']['count'], empty['trial']['completeness'], empty['trial']['fields_checked']), (0, 'empty', False))
        self.assertTrue(empty['trial']['eligible_for_activation'])
        self.assertIn('개별 항목의 표시', self.text('#ees-work-designer'))
        self.assertFalse(self.read('[data-author-action=draft_use_open]', 'disabled'))
        self.screenshot('tools-phase2-empty-not-a-failure-1920')
        self.phase2_use(fixture)
        self.assertEqual(self.tool_command('tool_draft_get', tool_id=key)['tool_draft']['active_version'], 1)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        self.authored_native.result = {'status': 'succeeded', 'raw_result': {**fixture['result'], 'completeness': 'partial'}, 'duration_ms': 16}
        partial = self.phase2_trial(key, status='failed')
        self.assertEqual(partial['trial']['completeness'], 'partial')
        self.assertFalse(partial['trial']['eligible_for_activation'])
        self.assertEqual(partial['active_version'], 1)
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        self.assertIn('부분 결과', self.text('#ees-work-designer'))
        self.screenshot('tools-phase2-partial-blocks-activation-1920')
        self.authored_native.result = {'status': 'unknown', 'raw_result': None, 'duration_ms': 20, 'error_code': 'tool_trial_timeout'}
        unknown = self.phase2_trial(key, status='unknown')
        self.assertFalse(unknown['trial']['eligible_for_activation'])
        self.assertEqual(unknown['trial']['inputs'], fixture['inputs'])
        calls = len(self.authored_native.run_calls)
        self.refresh()
        self.assertEqual(len(self.authored_native.run_calls), calls)
        self.assertIn('자동으로 다시 실행하지', self.text('#ees-work-designer'))
        self.assertTrue(self.read('[name=draft_trial_0_option_0]', 'checked'))
        self.assertTrue(self.read('[name=draft_trial_0_option_1]', 'checked'))
        self.screenshot('tools-phase2-unknown-no-automatic-retry-1920')
        self.assertEqual(self.server.completions, [])

    def test_tools_phase2_duplicate_trial_and_old_trial_activation_are_blocked(self):
        fixture, key = self.phase2_authored_tool(connected=True)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        self.authored_native.hold.clear()
        self.click('[data-author-action=draft_trial_start]')
        self.assertTrue(self.authored_native.started.wait(3), 'the actual HTTP trial did not reach the worker boundary')
        self.wait("document.querySelector('[data-trial-status]')?.dataset.trialStatus === 'running'")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=draft_trial_start]')"))
        self.assertTrue(self.read('[data-author-action=draft_trial_refresh]', 'disabled'))
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        request = deepcopy(next(body for body in reversed(self.server.workspace_commands) if body['action'] == 'tool_draft_trial_start'))
        replay = asyncio.run(self.server.workflow.operations.command(self.server.user, request))
        self.assertTrue(replay['ok'], replay)
        self.assertEqual(replay['trial']['status'], 'running')
        self.assertEqual(len(self.authored_native.run_calls), 1)
        self.screenshot('tools-phase2-running-single-request-1920')
        self.authored_native.hold.set()
        self.wait("document.querySelector('[data-trial-status]')?.dataset.trialStatus === 'succeeded'")
        completed = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(completed['trial']['id'], replay['trial']['id'])
        completed_replay = asyncio.run(self.server.workflow.operations.command(self.server.user, request))
        self.assertEqual(completed_replay['trial']['id'], completed['trial']['id'])
        self.assertEqual(completed_replay['trial']['status'], 'succeeded')
        self.assertEqual(len(self.authored_native.run_calls), 1)
        other = {'id': 'other-tool-admin', 'role': 'admin', 'name': 'Other tool administrator'}
        self.users[other['id']] = other
        with self.assertRaises(self.backend.WorkflowError) as private:
            asyncio.run(self.server.workflow.operations.command(other, {'action': 'tool_draft_trial_get',
                'tool_id': key, 'trial_id': completed['trial']['id']}))
        self.assertEqual(private.exception.code, 'tool_trial_not_found')
        self.click('[data-author-action=draft_tab][data-id=basic]')
        self.fill('[name=draft_description]', fixture['draft']['description'] + ' 수정본')
        self.click('[data-author-action=draft_save]')
        self.wait("document.querySelector('[data-draft-status]')?.textContent.includes('r2')")
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.assertTrue(self.read('[data-author-action=draft_use_open]', 'disabled'))
        stale = self.tool_command('tool_draft_trial_get', tool_id=key, trial_id=completed['trial']['id'])['trial']
        self.assertFalse(stale['eligible_for_activation'])
        self.assertIn('tool_trial_draft_changed', [reason['code'] for reason in stale['activation_reasons']])
        with self.assertRaises(self.backend.WorkflowError) as old_trial:
            asyncio.run(self.server.workflow.operations.command(self.server.user, {
                'action': 'tool_draft_use_set', 'request_id': str(uuid4()), 'tool_id': key,
                'expected_revision': 2, 'expected_connection_revision': completed['connection']['revision'],
                'expected_use_revision': 0, 'trial_id': completed['trial']['id'],
                'groups': fixture['groups'], 'evidence': fixture['evidence']}))
        self.assertEqual(old_trial.exception.code, 'tool_trial_stale')
        self.assertIsNone(self.tool_command('tool_draft_get', tool_id=key)['tool_draft']['active_version'])
        self.assertEqual(len(self.authored_native.run_calls), 1)

    def test_tools_phase2_revoked_admin_discards_inflight_trial_response(self):
        fixture, key = self.phase2_authored_tool(connected=True)
        self.click('[data-author-action=draft_tab][data-id=trial]')
        self.phase2_trial_inputs(fixture['inputs']['doc_types'])
        self.authored_native.hold.clear()
        self.click('[data-author-action=draft_trial_start]')
        self.assertTrue(self.authored_native.started.wait(3))
        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
            system_id='EMS', factory_id='*', roles=['manager', 'participant'])
        self.server.user['role'] = 'user'
        self.refresh()
        self.authored_native.hold.set()
        # Keep revocation in place until the real request has recorded its
        # terminal result; restoring the actor earlier would race the worker.
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            with self.server.workflow._db() as db:
                trial = json.loads(db.execute('SELECT data FROM work_tool_trials WHERE tool_id=? ORDER BY rowid DESC LIMIT 1', (key,)).fetchone()[0])
            if trial['status'] != 'running':
                break
            time.sleep(.02)
        self.assertNotEqual(trial['status'], 'running')
        self.wait("!document.querySelector('#ew-tool-trial-form,#ew-tool-connection-form,[data-author-action=draft_open]')")
        self.open_tools(shared_list=True)
        self.assertEqual(self.operations()['tool_drafts'], [])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=draft_new],.ew-draft-code,.ew-draft-trial-raw')"))
        self.assertNotIn('EMS 셋업 설계서', self.text('#ees-work-designer'))
        self.assertEqual(len(self.authored_native.run_calls), 1)
        self.screenshot('tools-phase2-revoked-inflight-result-hidden-1920')
        self.server.user['role'] = 'admin'
        stored = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertIsNone(stored['active_version'])
        self.assertFalse(stored['trial']['eligible_for_activation'])
        self.assertEqual(self.server.completions, [])

    def test_tools_phase3_workflow_target_cancel_connect_save_and_publish(self):
        fixture, tool_id, active = self.phase3_authored_tool()
        key = self.author(name=fixture['workflow']['name'], jobs=1)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        definition['nodes']['stage']['name'] = fixture['workflow']['stage']
        job = definition['nodes']['job-0']
        job.update(name=fixture['workflow']['job'], mode='tool', result_block='human_confirm',
                   human_confirmation=True, completion={'rule': fixture['workflow']['criteria']})
        self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=definition)
        self.open_initialized_author_list()
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.click('[data-author-action=tab][data-tab=content]')
        self.open_author_job_ui('job-0')
        self.fill('#ew-author-node [name=job_guidance]', '문서 종류별 증빙을 확인합니다.')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action=validate]')
        self.wait("document.querySelector('.ew-author-validation')")
        validation = self.state(workflow_id=key)['workflow']['validation']
        self.assertEqual(validation['errors'], [])
        self.assertEqual([warning for warning in validation['warnings'] if warning.startswith('job-0:')],
                         ['job-0: 도구가 연결되지 않았습니다. 게시는 되지만, 도구를 연결해 다시 게시하기 전까지 이 작업과 이 작업이 있는 단계는 실행할 수 없습니다.'])
        self.assertFalse(self.read('[data-author-action=publish]', 'disabled'))
        self.screenshot('tools-phase3-t08a-incomplete-publication-1920')
        self.publish_from_editor()
        self.wait_for_publication()
        before = deepcopy(self.state(workflow_id=key)['workflow'])
        self.click('[data-author-action=tab][data-tab=content]')
        self.open_author_job_ui('job-0')
        unsaved_guidance = '문서 종류별 증빙을 확인합니다. (편집 중)'
        self.fill('#ew-author-node [name=job_guidance]', unsaved_guidance)
        self.open_tools(shared_list=True)
        self.click('[data-author-action=draft_open][data-id="' + tool_id + '"]')
        self.click('[data-author-action=draft_tab][data-id=use]')
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            self.click('[data-author-action=draft_workflow_connect]')
            self.wait("document.querySelector('#ew-tool-workflow-target')")
            self.choose('[data-tool-workflow]', key)
            self.choose('[data-tool-stage]', 'stage')
            self.choose('[data-tool-job]', 'job-0')
            self.screenshot('tools-phase3-t06a-target-' + str(width))
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ees-work-dialog')")
            self.assertEqual(self.state(workflow_id=key)['workflow'], before)
            self.assertEqual(self.authored_native.execution_calls, [])
        self.authoring_viewport(1920, 1080, overlay=False)
        self.click('[data-author-action=draft_workflow_connect]')
        self.wait("document.querySelector('#ew-tool-workflow-target')")
        self.choose('[data-tool-workflow]', key)
        self.choose('[data-tool-stage]', 'stage')
        self.choose('[data-tool-job]', 'job-0')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('#ew-workflow-tool-setup [data-job-tool-candidate]')")
        self.assertEqual(self.state(workflow_id=key)['workflow'], before)
        self.click('[data-job-tool-candidate="shared:' + tool_id + '"]')
        self.assertIn('어떤 문서를 찾을까요?', self.text('#ew-workflow-tool-questions'))
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-job-tool-value=doc_types][data-job-tool-option]')].map(e=>e.parentElement.textContent.trim())"),
                         ['설계서', '테스트 결과', '배포 계획서'])
        runtime = '[data-job-tool-runtime=doc_types]'
        if not self.read(runtime, 'checked'):
            self.click(runtime)
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            overflow = self.browser.evaluate("(()=>{const e=document.querySelector('#ees-work-dialog');return e.scrollWidth-e.clientWidth;})()")
            self.assertLessEqual(overflow, 1)
            self.screenshot('tools-phase3-t07-connect-' + str(width))
        self.click('[data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog')")
        self.assertEqual(self.state(workflow_id=key)['workflow'], before)
        self.assertEqual(self.read('#ew-author-node [name=completion_rule]', 'value'), fixture['workflow']['criteria'])
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), unsaved_guidance)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=result_argument],[name=result_job_id]')"))
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        saved = self.state(workflow_id=key)['workflow']
        stored = saved['draft']['nodes']['job-0']
        self.assertEqual(stored['shared_tool_id'], tool_id)
        self.assertEqual((stored['result_block'], stored['human_confirmation']), ('human_confirm', True))
        self.assertEqual(stored['completion']['rule'], fixture['workflow']['criteria'])
        self.assertEqual(stored['instructions'], unsaved_guidance)
        self.assertNotIn('tool_reference', stored)
        self.assertNotIn('tool_contract_revision', stored)
        self.assertNotIn(fixture['connection']['token'], json.dumps(saved))
        binding = stored['argument_bindings']['doc_types']['input']
        generated = next(field for field in stored['inputs'] if field['id'] == binding)
        self.assertEqual(generated['authored_schema'], active['check']['input_schema']['properties']['doc_types'])
        self.assertEqual(generated['source'], {'shared_tool_id': tool_id})
        self.assertEqual(stored['shared_tool_generated']['shared_tool_id'], tool_id)
        self.authoring_viewport(1920, 1080, overlay=False)
        self.screenshot('tools-phase3-t08-connected-saved-1920')
        self.click('.ew-procedure-menu>summary'); self.click('[data-author-action=validate]')
        self.wait("document.querySelector('.ew-author-validation')")
        self.assertEqual(self.state(workflow_id=key)['workflow']['validation']['errors'], [])
        self.publish_from_editor()
        self.wait_for_publication()
        self.assertEqual(self.authored_native.execution_calls, [])
        self.assertEqual(self.server.completions, [])

    def phase2_authored_tool(self, *, connected=False):
        """Real HTTP/service/SQLite; Native credentials and worker output are synthetic."""
        fixture = json.loads((Path(__file__).parent / 'fixtures/tools_phase2_contract.json').read_text(encoding='utf-8'))
        self.authored_native = SyntheticAuthoredNative(self.backend.WorkflowError)
        self.server.workflow.tool_drafts.lifecycle.native = self.authored_native
        self.addCleanup(self.authored_native.hold.set)
        groups = [{'id': 'group-ems', 'name': 'EMS 운영'}, {'id': 'group-apc', 'name': 'APC 운영'}]
        self.server.workflow.group_lookup = lambda _: deepcopy(groups)
        self.server.workflow.group_list_lookup = lambda: deepcopy(groups)
        record = self.tool_command('tool_draft_save', draft=fixture['draft'])['tool_draft']
        self.assertEqual(record['phase'], 2)
        self.assertTrue(record['check']['valid'], record['check'])
        self.assertEqual(self.authored_native.run_calls, [])
        if connected:
            record = self.tool_command('tool_draft_connection_save', revision=record['revision'],
                tool_id=record['id'], expected_connection_revision=0, **fixture['connection'])['tool_draft']
        self.authoring_viewport(1920, 1080, overlay=False)
        self.refresh(); self.open_tools(shared_list=True)
        self.click('[data-author-action=draft_open][data-id="' + record['id'] + '"]')
        self.wait("document.querySelector('[name=draft_name]')?.value === " + json.dumps(fixture['draft']['name']))
        return fixture, record['id']

    def phase2_trial_inputs(self, values):
        for index, value in enumerate(('design_doc', 'test_result', 'deployment_plan')):
            selector = '[name=draft_trial_0_option_' + str(index) + ']'
            if self.read(selector, 'checked') != (value in values):
                self.click(selector)

    def phase2_trial(self, key, *, status='succeeded'):
        before = len(self.authored_native.run_calls)
        self.click('[data-author-action=draft_trial_start]')
        self.wait("document.querySelector('[data-trial-status]')?.dataset.trialStatus === " + json.dumps(status) +
                  " && !document.querySelector('[data-author-action=draft_trial_start]')?.disabled")
        record = self.tool_command('tool_draft_get', tool_id=key)['tool_draft']
        self.assertEqual(len(self.authored_native.run_calls), before + 1)
        self.assertEqual(record['trial']['status'], status)
        return record

    def phase2_use(self, fixture, *, groups=None):
        self.click('[data-author-action=draft_use_open]')
        self.wait("document.querySelector('#ew-tool-use-form')")
        selected = fixture['groups'] if groups is None else groups
        for group in ('group-ems', 'group-apc'):
            selector = '[name="draft_use_group:' + group + '"]'
            if self.read(selector, 'checked') != (group in selected):
                self.click(selector)
        self.fill('[name=draft_use_evidence]', fixture['evidence'])
        self.click('[data-author-action=draft_use_confirm]')
        self.wait("!document.querySelector('#ew-tool-use-form') && document.querySelector('[data-use-state]')")

    def phase2_modal_geometry(self, width, height):
        self.browser.evaluate("document.querySelector('.ew-draft-modal-footer').scrollIntoView({block:'end',inline:'nearest',behavior:'instant'})")
        geometry = self.browser.evaluate("""(()=>{const modal=document.querySelector('.ew-draft-modal'),r=modal.getBoundingClientRect(),footer=modal.querySelector('.ew-draft-modal-footer'),f=footer.getBoundingClientRect(),previous=footer.previousElementSibling.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:modal.scrollWidth-modal.clientWidth,footerGap:f.top-previous.bottom,controls:[...footer.querySelectorAll('button')].map(e=>{const box=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const lines=[...range.getClientRects()];return {action:e.dataset.authorAction,hit:e.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)),lines:new Set(lines.map(x=>Math.round(x.top))).size,clipped:lines.some(x=>x.left<box.left-1||x.right>box.right+1||x.top<box.top-1||x.bottom>box.bottom+1)};})};})()""")
        self.assertGreaterEqual(geometry['left'], -1, geometry)
        self.assertGreaterEqual(geometry['top'], -1, geometry)
        self.assertLessEqual(geometry['right'], width + 1, geometry)
        self.assertLessEqual(geometry['bottom'], height + 1, geometry)
        self.assertLessEqual(geometry['overflow'], 1, geometry)
        self.assertGreaterEqual(geometry['footerGap'], -1, geometry)
        for control in geometry['controls']:
            self.assertTrue(control['hit'], control)
            self.assertGreaterEqual(control['lines'], 1, control)
            self.assertLessEqual(control['lines'], 2, control)
            self.assertFalse(control['clipped'], control)
        return geometry

    def phase2_viewport_evidence(self, name, *, modal=False, evidence=None):
        observations = []
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.authoring_viewport(width, height, overlay=width <= 480)
            selector = '.ew-draft-modal' if modal else '#ees-work-designer'
            geometry = self.browser.evaluate("(()=>{const e=document.querySelector(" + json.dumps(selector) + "),r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:e.scrollWidth-e.clientWidth};})()")
            self.assertGreaterEqual(geometry['left'], -1, geometry)
            self.assertGreaterEqual(geometry['top'], -1, geometry)
            self.assertLessEqual(geometry['right'], width + 1, geometry)
            self.assertLessEqual(geometry['bottom'], height + 1, geometry)
            self.assertLessEqual(geometry['overflow'], 1, geometry)
            if modal:
                geometry = self.phase2_modal_geometry(width, height)
            if evidence is not None:
                # This short confirmation must wrap fully at narrow widths;
                # retaining a value in a horizontally clipped input is insufficient.
                visible_evidence = self.browser.evaluate("""(()=>{const e=document.querySelector('[name=draft_use_evidence]');return {value:e.value,width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight};})()""")
                self.assertEqual(visible_evidence['value'], evidence)
                self.assertGreater(visible_evidence['height'], 0, visible_evidence)
                self.assertLessEqual(visible_evidence['scrollWidth'], visible_evidence['width'] + 1, visible_evidence)
                self.assertLessEqual(visible_evidence['scrollHeight'], visible_evidence['height'] + 1, visible_evidence)
                geometry['evidence'] = visible_evidence
            observations.append({'width': width, 'height': height, **geometry})
            directory = self.screenshot(name + '-' + str(width))
            (directory / (name + '-geometry.json')).write_text(json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.authoring_viewport(1920, 1080, overlay=False)

    def operations(self):
        return asyncio.run(self.server.workflow.operations.state(self.server.user, system_id='EMS'))

    def tool_connections(self):
        """Register metadata only in this synthetic transport, never Native assets."""
        self.connected_tools = []

        def function(tool_id, name, function_name, kind):
            return {'name': name, 'function_name': function_name, 'kind': kind,
                    'reference': {'tool_id': tool_id, 'function': function_name,
                                  'revision': 1, 'content_hash': 'a' * 64,
                                  'schema_hash': 'b' * 64},
                    'schema': {'type': 'object', 'properties': {
                        'target': {'type': 'string', 'title': '대상'}}, 'required': ['target']}}

        async def registered(actor):
            return deepcopy(self.connected_tools)

        async def inspect(actor, tool_id, function_name):
            item = next((item for item in self.connected_tools
                         if item['reference']['tool_id'] == tool_id
                         and item['reference']['function'] == function_name), None)
            if item is None:
                raise self.backend.WorkflowError('native_access_denied', '연결된 기능을 확인해 주세요.')
            return deepcopy(item)

        self.bridge.registered_capabilities = registered
        self.bridge.inspect = inspect
        self.bridge.inspect_registered = inspect
        return function

    def tool_command(self, action, revision=0, **kwargs):
        result = asyncio.run(self.server.workflow.operations.command(self.server.user, {
            'action': action, 'expected_revision': revision,
            'request_id': str(uuid4()), **kwargs}))
        self.assertTrue(result['ok'], result)
        return result

    def open_tools(self, *, shared_list=False):
        self.click('[data-action="mode"][data-mode="author"]')
        self.click('[data-action="tools"]')
        self.wait("document.querySelector('[data-api-action=legacy], .ew-draft-list')")
        if self.read('[data-api-action=legacy]', 'checkVisibility()'):
            self.click('[data-api-action=legacy]')
        if shared_list:
            self.wait("document.querySelector('#ees-work-designer')?.ariaLabel === '도구 작성' && document.querySelector('.ew-draft-list')")
        else:
            self.wait("document.querySelector('[data-author-action=tool_create]')")
            if self.browser.evaluate("!!document.querySelector('.ew-draft-legacy:not([open])')"):
                self.click('.ew-draft-legacy > summary')

    def native_menu_fixture(self, **grants):
        """UI capability fixture only; real Native ACL is tested separately."""
        self.menu_grants = dict.fromkeys(('models', 'knowledge', 'prompts', 'skills', 'tools', 'admin'), True)
        self.menu_grants.update(grants)
        native = importlib.import_module(self.backend.__package__ + '.ees_workflow_native')

        async def access(_actor):
            return {'native_access': dict(self.menu_grants), 'native_access_available': True}

        provider = patch.object(native, 'native_workspace_access', access)
        provider.start()
        self.addCleanup(provider.stop)
        # A superseded refresh() applies nothing. CI runs 568 and 583 then
        # read the menu while it still listed a revoked item.
        self.refresh_until(lambda state: (state.get('capabilities') or {}).get('native_access') == self.menu_grants)

    def assert_reference_preserved(self, before):
        after = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        # Navigation creates a fresh request context; the selected work/help
        # reference itself must remain unchanged.
        self.assertTrue(after.get('context_id'))
        self.assertNotEqual(after['context_id'], before['context_id'])
        self.assertEqual({key: value for key, value in after.items() if key != 'context_id'},
                         {key: value for key, value in before.items() if key != 'context_id'})

    def assert_source_shell(self):
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-source-shell] [data-ees-source-sidebar] #ees-work-entry')"))
        self.assertFalse(self.browser.evaluate("[...document.querySelectorAll('#sidebar-search-button,.sidebar-new-chat-icon')].some(node=>!node.closest('[data-ees-source-sidebar]'))"),
                         'The Native sidebar is no longer a mount anchor or a hidden duplicate')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))

    def assert_work_panel_not_displayed(self):
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-ees-chat-surface] #chat-input')"))
        # The source shell may retain its work host across Native navigation.
        # Its contents must not cover the original asset-management screen.
        self.assertFalse(self.browser.evaluate("(()=>{const panel=document.querySelector('#ees-work-panel');return !!panel&&panel.checkVisibility({visibilityProperty:true})&&panel.getBoundingClientRect().height>0;})()"))

    def search_native_skills(self, selector, query):
        first_event = len(self.browser.events)
        self.fill(selector, query)
        deadline = time.monotonic() + 9
        while time.monotonic() < deadline:
            # Drain real CDP request/response events. ResourceTiming's bounded
            # buffer is not evidence that a request was (or was not) sent.
            self.browser.evaluate('document.readyState')
            events = self.browser.events[first_event:]
            requests = [event['params'] for event in events
                        if event.get('method') == 'Network.requestWillBeSent'
                        and urlsplit(event['params']['request']['url']).path == '/api/v1/skills/list'
                        and parse_qs(urlsplit(event['params']['request']['url']).query).get('query') == [query]]
            if requests:
                request = requests[-1]
                response = next((event['params']['response'] for event in events
                                 if event.get('method') == 'Network.responseReceived'
                                 and event['params']['requestId'] == request['requestId']), None)
                finished = any(event.get('method') == 'Network.loadingFinished'
                               and event['params']['requestId'] == request['requestId'] for event in events)
                if response and finished:
                    self.assertEqual(response['status'], 200)
                    body = self.browser.call('Network.getResponseBody', {'requestId': request['requestId']})
                    payload = json.loads(base64.b64decode(body['body']) if body['base64Encoded'] else body['body'])
                    self.assertEqual(payload, {'items': [], 'total': 0})
                    self.assertEqual(self.read(selector, 'value'), query)
                    self.native_search_evidence = {'request': {'url': request['request']['url'],
                        'method': request['request']['method']}, 'status': response['status'],
                        'response': payload, 'displayed_query': self.read(selector, 'value')}
                    return
            time.sleep(.025)
        self.fail('Native skills search request/response not observed for ' + query)

    def skills_roundtrip(self, label):
        if label == 'procedure-start':
            self.wait("window.__eesNativeWorkV1.captureReference()?.kind === 'none'")
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        model = self.read('#model-selector-model-button', 'getAttribute("aria-label")')
        self.assertIn('Fixture AI', model)
        chat_params = deepcopy(self.server.chats['existing-chat']['chat']['params'])
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        self.browser.evaluate('window.__menuRoundtripDocument=' + json.dumps(label))
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]') && document.querySelector('#ees-work-entry [data-action=procedures]')")
        self.assertEqual(self.browser.evaluate('window.__menuRoundtripDocument'), label)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assert_work_panel_not_displayed()
        self.assert_source_shell()
        self.wait("document.querySelector('[data-action=native_open][data-native-id=skills]')?.getAttribute('aria-current') === 'page'")
        self.assertEqual(self.read('[data-action=native_open][data-native-id=skills]', 'getAttribute("aria-current")'), 'page')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-work-entry [aria-current=page]')].map(e=>e.dataset.nativeId)"), ['skills'])
        self.assertFalse(self.browser.evaluate("document.querySelector('#workspace-container')?.previousElementSibling?.querySelector('a[href=\"/workspace/skills\"]')?.getBoundingClientRect().height > 0"))
        query = 'native-menu-' + label
        self.search_native_skills('#workspace-container input[aria-label]', query)
        self.screenshot('menu-c18-skills-' + label)
        self.click('#ees-work-entry [data-action=' + ('tools' if label == 'tool' else 'procedures') + ']')
        # Persistent source slots exist before the returning workspace read is
        # validated. The reference becomes available at that actual boundary.
        self.wait("location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-designer') && !document.querySelector('#ees-work-native-return')")
        if reference and reference.get('context_id'):
            self.wait("window.__eesNativeWorkV1?.captureReference()?.context_id")
        self.assertEqual(self.browser.evaluate('window.__menuRoundtripDocument'), label)
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), before)
        self.assertEqual(self.read('#model-selector-model-button', 'getAttribute("aria-label")'), model)
        self.assertEqual(self.server.chats['existing-chat']['chat']['params'], chat_params)
        if reference and reference.get('context_id'):
            self.assert_reference_preserved(reference)
        else:
            self.assertEqual(self.browser.evaluate('window.__eesNativeWorkV1.captureReference()'), reference)
        self.assertEqual(self.server.completions, [])
        return before

    def screenshot(self, label, *, wait_for_fonts=True):
        directory = super().screenshot(label, wait_for_fonts=wait_for_fonts)
        observed = self.browser.evaluate("""(()=>{
          const panel=document.querySelector('#ees-work-panel');
          const author=document.querySelector('#ees-work-designer');
          const active=document.activeElement;
          const region=e=>e?{text:e.innerText,html:e.outerHTML}:null;
          const box=e=>{if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,bottom:r.bottom,width:r.width,height:r.height,display:c.display,visibility:c.visibility,position:c.position,flex:c.flex,font:c.font,maskImage:c.maskImage,background:c.backgroundColor};};
          const geometry=selector=>{const e=document.querySelector(selector);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,scrollTop:e.scrollTop,overflowY:c.overflowY,background:c.backgroundColor,outline:c.outline,focusVisible:e.matches(':focus-visible'),borderWidth:c.borderWidth,borderRadius:c.borderRadius,minHeight:c.minHeight};};
          return {scope:'built Native UI; synthetic session and data',
            path:location.pathname,ready:document.readyState,fonts:document.fonts.status,
            nativeMount:{chatPane:!!document.querySelector('#chat-container #chat-pane'),sidebarSearch:!!document.querySelector('#sidebar-search-button'),sidebarToggle:!!document.querySelector('#sidebar-toggle-button')},
            sourceShell:{root:box(document.querySelector('[data-ees-source-shell]')),sidebar:box(document.querySelector('[data-ees-source-sidebar]')),panelSlot:box(document.querySelector('[data-ees-source-slot]')),persistentChat:window.__eesNativeDraftV1?.persistent===true,startupGate:document.documentElement.dataset.eesStartup||null},
            viewport:[innerWidth,innerHeight],active:{tag:active?.tagName,id:active?.id,name:active?.name},
            panel:region(panel),authoring:region(author),
            nativeTheme:{modalSurface:box(document.querySelector('.modal[role=dialog]>div')),selectedSettingsTab:box(document.querySelector('#settings-tabs-container [aria-selected=true]')),valves:box(document.querySelector('.chat-control-valves')),valveInput:box(document.querySelector('.chat-control-valves input'))},
            nativeMenu:{draftReady:window.__eesNativeDraftV1?.ready?.(),settingsTabs:box(document.querySelector('#settings-tabs-container')),returnBar:box(document.querySelector('#ees-work-native-return')),workspace:box(document.querySelector('#workspace-container')),workspaceNav:box(document.querySelector('#workspace-container')?.previousElementSibling),workspaceTabs:[...document.querySelectorAll('#workspace-container')][0]?.previousElementSibling?[...document.querySelector('#workspace-container').previousElementSibling.querySelectorAll('a')].map(e=>({href:e.getAttribute('href'),box:box(e)})):[],search:region(document.querySelector('#workspace-container')),items:[...document.querySelectorAll('.ew-nav-button')].map(e=>({text:e.textContent,button:box(e),children:[...e.children].map(child=>({tag:child.tagName,text:child.textContent,layout:box(child)}))})),captions:[...document.querySelectorAll('.ew-nav-group-title')].map(e=>({text:e.textContent,layout:box(e)}))},
            layout:{panel:geometry('#ees-work-panel'),scroll:geometry('.ew-author-scroll'),radio:geometry('[name=procedure_template]:checked'),selected:geometry('.ew-procedure-card[data-selected=true]'),unselected:geometry('.ew-procedure-card[data-selected=false]'),name:geometry('#ew-procedure-name'),footer:geometry('#ees-work-designer>footer'),back:geometry('.ew-author-procedure-start .ew-author-back'),questionGroup:geometry('.ew-procedure-questions'),firstQuestion:geometry('.ew-procedure-questions>button'),cardGaps:[...document.querySelectorAll('.ew-procedure-choices>.ew-procedure-card')].filter(e=>e.previousElementSibling).map(e=>e.getBoundingClientRect().top-e.previousElementSibling.getBoundingClientRect().bottom)},
            nativeDraft:window.__eesNativeDraftV1?.read?.(),
            nativeInput:region(document.querySelector('#chat-input'))};
        })()""")
        observed['native_search'] = getattr(self, 'native_search_evidence', None)
        (directory / (label + '-dom.json')).write_text(
            json.dumps(observed, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        return directory

    def test_native_menu_skills_returns_to_unsaved_procedure_tool_and_start_with_nonimage_draft(self):
        # With one available model the approved source UI omits the selector.
        # Supply two synthetic choices to verify the real Native selected model
        # before and after navigation, without a test-only product state hook.
        second_model = deepcopy(MODELS[0])
        second_model.update(id='fixture-other-model', name='Other Fixture AI')
        second_model['info'].update(id='fixture-other-model', name='Other Fixture AI')
        self.server.models = [deepcopy(MODELS[0]), second_model]
        self.navigate('/c/existing-chat')
        self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('#model-selector-model-button') && document.querySelector('#ees-work-entry')")
        self.open_sidebar()
        self.native_menu_fixture()
        self.tool_connections()
        self.wait('window.__eesNativeDraftV1?.ready()')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        draft.update(prompt='메뉴 왕복 중 보존할 개인 질문',
                     files=[{'type': 'file', 'id': 'fixture-file', 'name': 'menu-draft.txt',
                             'url': '/api/v1/files/fixture-file/content', 'status': 'processed', 'size': 7}],
                     selectedToolIds=['fixture-selected-tool'], selectedSkillIds=['fixture-selected-skill'],
                     selectedFilterIds=['fixture-selected-filter'])
        self.assertTrue(self.browser.evaluate('window.__eesNativeDraftV1.restore(' + json.dumps(json.dumps(draft, ensure_ascii=False)) + ')'))
        self.wait("document.querySelector('#chat-input')?.textContent.includes('메뉴 왕복 중 보존할 개인 질문')")
        full_draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        for field in ('files', 'selectedToolIds', 'selectedSkillIds', 'selectedFilterIds'):
            self.assertEqual(full_draft[field], draft[field])
        original_chat = deepcopy(self.server.chats['existing-chat'])

        created = self.command('create_workflow', system_id='EMS', name='메뉴 왕복 절차')
        workflow_id = created['workflow_id']
        self.refresh()
        self.click('[data-action=mode][data-mode=author]')
        # Finish the mode's real service read before setting up the editor draft.
        # This test exercises Native return, not an in-flight list replacement.
        self.assertIsNotNone(self.refresh())
        self.wait('document.querySelector(' + json.dumps('[data-author-action=open][data-id="' + workflow_id + '"]') + ')')
        self.click('[data-author-action=open][data-id="' + workflow_id + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.click('[data-author-action=tab][data-tab=content]')
        self.wait("document.querySelector('[data-author-action=add_stage],#ew-stage-editor [name=name]')")
        self.add_stage_ui('아직 저장하지 않은 메뉴 단계')
        self.add_job_ui('아직 저장하지 않은 메뉴 작업')
        self.fill('#ew-author-node [name=job_guidance]', '복귀 후에도 유지할 미저장 설명')
        saved = self.state(workflow_id=workflow_id)['workflow']
        self.screenshot('menu-c18-admin-workspace')
        self.assertEqual(self.skills_roundtrip('procedure'), full_draft)
        self.assertEqual(self.read('#ew-author-node [name=name]', 'value'), '아직 저장하지 않은 메뉴 작업')
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), '복귀 후에도 유지할 미저장 설명')
        self.assertEqual(self.state(workflow_id=workflow_id)['workflow'], saved)
        self.screenshot('menu-c18-procedure-returned')

        self.click('[data-action=tools]')
        self.click('[data-api-action=legacy]')
        self.wait("document.querySelector('[data-author-action=tool_create]')")
        self.create_legacy_tool()
        self.click('[data-author-action=tool_example][data-id=jira-query]')
        self.fill('#ew-author-tool [name=name]', '미저장 개인 도구 이름')
        self.fill('#ew-author-tool [name=description]', '배포 전에 필요한 승인 상태를 확인')
        self.assertEqual(self.skills_roundtrip('tool'), full_draft)
        self.assertEqual(self.read('#ew-author-tool [name=name]', 'value'), '미저장 개인 도구 이름')
        self.assertEqual(self.read('#ew-author-tool [name=description]', 'value'), '배포 전에 필요한 승인 상태를 확인')
        self.assertEqual(self.operations()['tools'], [])
        self.screenshot('menu-c18-tool-returned')

        self.click('[data-action=procedures]')
        self.click('[data-author-action=create]')
        self.fill('#ew-procedure-create [name=name]', '왕복 중인 새 절차 시작 이름')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        self.assertEqual(self.skills_roundtrip('procedure-start'), full_draft)
        self.click('[data-author-action=create]')
        self.assertEqual(self.read('#ew-procedure-create [name=name]', 'value'), '왕복 중인 새 절차 시작 이름')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        self.assertEqual(len(self.state()['workflows']), 4)
        self.assertEqual(self.server.chats['existing-chat'], original_chat)
        self.assertEqual(self.server.completions, [])
        directory = self.screenshot('menu-c18-procedure-start-returned')
        (directory / 'menu-c18-draft-preservation.json').write_text(json.dumps({
            'scope': 'actual compiled Native routes/composer; text/nonimage Native snapshot; synthetic session, capability response, attachment and selected asset IDs; existing model/params stay Native-owned; not a Native ACL test',
            'before': full_draft, 'after': self.browser.evaluate('window.__eesNativeDraftV1.read()'),
            'chat_models': self.server.chats['existing-chat']['chat']['models'],
            'chat_params': self.server.chats['existing-chat']['chat']['params'],
            'completion_count': len(self.server.completions), 'workflow_revision': saved['revision'],
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_native_menu_admin_redirect_opens_original_settings_and_returns_without_saving(self):
        self.native_menu_fixture()
        self.fill('#chat-input', '관리자 화면 왕복 전에 작성한 개인 질문')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.open_initialized_author_list()
        self.click('[data-author-action=create]')
        self.fill('#ew-procedure-create [name=name]', '관리자 설정을 다녀올 새 절차')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        initial_workflows = self.state()['workflows']
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        self.click('.ees-settings-trigger')
        self.click('[data-action=native_open][data-native-id=admin]')
        self.wait("document.querySelector('#settings-tabs-container [role=tab][aria-controls=tab-admin-general][aria-selected=true]') && document.querySelector('[data-ees-work-surface] [data-ees-admin-settings] input[type=text][placeholder*=\"localhost:3000\"]')")
        self.assertEqual(self.browser.evaluate('location.pathname + location.search'), '/c/existing-chat')
        self.wait("document.querySelector('#ees-work-entry')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        original_url = self.read('[data-ees-admin-settings] input[type=text][placeholder*="localhost:3000"]', 'value')
        self.assertEqual(original_url, 'https://fixture.invalid')
        self.fill('[data-ees-admin-settings] input[type=text][placeholder*="localhost:3000"]', 'https://unsaved-fixture.invalid')
        self.assertEqual(self.read('[data-ees-admin-settings] input[type=text][placeholder*="localhost:3000"]', 'value'), 'https://unsaved-fixture.invalid')
        self.screenshot('menu-c18-native-admin-unsaved')
        self.click('#settings-tabs-container > button')
        self.wait("location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready() && document.querySelector('[data-author-action=create]') && !document.querySelector('#settings-tabs-container') && !document.querySelector('#ees-work-native-return')")
        self.click('[data-author-action=create]')
        self.assertEqual(self.read('#ew-procedure-create [name=name]', 'value'), '관리자 설정을 다녀올 새 절차')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        # Opening the original modal now leaves the source route and Chat in
        # place. Its reference remains the same, rather than a new route token.
        self.assertEqual(self.browser.evaluate('window.__eesNativeWorkV1.captureReference()'), reference)
        self.screenshot('menu-c18-native-admin-returned')

        self.click('.ees-settings-trigger')
        self.click('[data-action=native_open][data-native-id=admin]')
        self.wait("document.querySelector('[data-ees-admin-settings] input[type=text][placeholder*=\"localhost:3000\"]')?.value === 'https://fixture.invalid'")
        self.assertFalse(any(method != 'GET' and path in {
            '/api/v1/auths/admin/config', '/api/v1/auths/admin/config/update',
            '/api/v1/configs/banners', '/api/events/webhooks'} for method, path in self.server.requests))
        self.assertEqual(self.server.completions, [])
        self.assertEqual(self.state()['workflows'], initial_workflows)
        self.click('#settings-tabs-container [role=tab][aria-controls=tab-general]')
        self.wait("document.querySelector('#settings-tabs-container [role=tab][aria-controls=tab-general][aria-selected=true]')")
        self.assertEqual(self.browser.evaluate('location.pathname'), '/c/existing-chat')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.screenshot('menu-c18-admin-to-personal-settings')
        self.click('#settings-tabs-container > button')
        self.wait("location.pathname === '/c/existing-chat' && !document.querySelector('#settings-tabs-container')")

    def test_native_admin_dialog_contains_keyboard_focus(self):
        # Preserve the historical ID while checking the embedded administrator settings.
        self.native_menu_fixture()
        self.click('[data-action=mode][data-mode=author]')
        self.click('.ees-settings-trigger')
        self.click('[data-action=native_open][data-native-id=admin]')
        pane = '[data-ees-work-surface] [data-ees-admin-settings]'
        field = pane + ' input[type=text][placeholder*="localhost:3000"]'
        self.wait("!!document.querySelector(" + json.dumps(field) + ")?.checkVisibility()")
        self.assertTrue(self.browser.evaluate("!!document.querySelector(" +
            json.dumps(pane + ' [role=tab][aria-controls=tab-admin-general][aria-selected=true]') + ")"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector(" + json.dumps(pane) +
            ").closest('dialog,[role=dialog]')"))
        self.click(field)
        self.assertTrue(self.browser.evaluate("document.activeElement.matches(" + json.dumps(field) + ")"))
        count = self.browser.evaluate("document.querySelector(" + json.dumps(pane) +
            ").querySelectorAll('button,input,select,textarea,a[href],[tabindex]').length")
        self.assertGreater(count, 2)
        sequence = []
        observe = """(() => {
          const pane = document.querySelector('[data-ees-admin-settings]'), e = document.activeElement;
          return {inAdmin:pane.contains(e), inChat:!!e.closest('[data-ees-chat-surface]'),
                  inNav:!!e.closest('[data-ees-source-sidebar]'), tag:e.tagName, id:e.id};
        })()"""
        for _ in range(count + 4):
            self.key('Tab', 9)
            step = self.browser.evaluate(observe)
            sequence.append(step)
            if not step['inAdmin']:
                break
        # An embedded pane participates in the shell Tab order. The next stop is the docked chat.
        self.assertTrue(sequence[-1]['inChat'], sequence)
        self.key('Tab', 9, 8)
        self.assertTrue(self.browser.evaluate(observe)['inAdmin'], sequence)
        self.assertEqual(self.read(field, 'value'), 'https://fixture.invalid')
        self.assertTrue(self.read('#ees-work-entry [data-action=procedures]', 'checkVisibility()'))
        directory = self.screenshot('menu-c18-admin-keyboard-focus')
        (directory / 'menu-c18-admin-focus-cycle.json').write_text(json.dumps({
            'scope': 'Trusted Chromium keyboard navigation through Native settings in the central work pane.',
            'sequence': sequence,
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.click('#settings-tabs-container > button')
        self.wait("!document.querySelector('[data-ees-admin-settings]') && !!document.querySelector('#ees-work-designer')")
        self.native_menu_fixture(admin=False)
        self.click('.ees-settings-trigger')
        self.wait("!!document.querySelector('.ees-settings-popover [role=menuitem]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ees-settings-popover [data-native-id=admin]')"))
        self.assertEqual(self.server.completions, [])

    def test_native_menu_image_attachment_blocks_departure_without_losing_image_or_prompt(self):
        # Keep the historical test ID in the audit. Phase 2-1 replaces the old
        # departure block with a persistent Native Chat that preserves images.
        self.native_menu_fixture()
        self.fill('#chat-input', '이미지와 함께 보존할 개인 질문')
        # A real PNG goes through the unchanged Native input-file handler;
        # with real uploaded PNG metadata, this renders Native's image component.
        sample = Path(self.temporary.name) / 'menu-preserved-image.png'
        sample.write_bytes(self.server.wheel.read('open_webui/frontend/static/user.png'))
        self.browser.call('DOM.enable')
        document = self.browser.call('DOM.getDocument')['root']['nodeId']
        upload = self.browser.call('DOM.querySelector', {'nodeId': document, 'selector': '#chat-container input[type=file][multiple]'})['nodeId']
        self.assertGreater(upload, 0)
        self.browser.call('DOM.setFileInputFiles', {'nodeId': upload, 'files': [str(sample)]})
        image_selector = '#message-input-container [data-cy=image]'
        self.wait('document.querySelector(' + json.dumps(image_selector) + ')?.complete')
        self.assertGreater(self.read(image_selector, 'naturalWidth'), 0)
        image = self.read(image_selector, 'src')
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.assertEqual(before['files'][0]['content_type'], 'image/png')
        self.assertEqual(self.server.uploaded_file[1], 'image/png')
        self.assertTrue(self.server.uploaded_file[0].startswith(b'\x89PNG\r\n\x1a\n'))
        self.assertEqual(before['files'][0]['file']['meta']['size'], len(self.server.uploaded_file[0]))
        self.assertTrue(self.browser.evaluate('window.__eesNativeDraftV1.persistent === true'))
        self.browser.evaluate("window.__eesPreservedComposer=document.querySelector('#chat-input');window.__eesPreservedImage=document.querySelector('#message-input-container [data-cy=image]');true")
        self.click('[data-action=mode][data-mode=author]')
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]')")
        self.assert_source_shell()
        self.assert_work_panel_not_displayed()
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-native-navigation-error][role=alert]')"))
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-input')===window.__eesPreservedComposer && document.querySelector('#message-input-container [data-cy=image]')===window.__eesPreservedImage"))
        self.assertEqual(self.read('#chat-input', 'textContent'), before['prompt'])
        self.search_native_skills('#workspace-container input[aria-label]', 'preserved-image-roundtrip')
        self.click('#ees-work-entry [data-action=procedures]')
        self.wait("location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-designer')")
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-input')===window.__eesPreservedComposer && document.querySelector('#message-input-container [data-cy=image]')===window.__eesPreservedImage"))
        self.assertEqual(self.read(image_selector, 'src'), image)
        self.assertGreater(self.read(image_selector, 'naturalWidth'), 0)
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), before)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assertEqual(self.server.completions, [])
        self.screenshot('menu-phase2-native-image-preserved-roundtrip')

    def test_native_personal_settings_keep_original_tabs_and_close_controls(self):
        self.native_menu_fixture()
        # Observe the head gate from document creation. A later timeout/release
        # must not mask hiding Native's modal before its focus trap activates.
        observer = self.browser.call('Page.addScriptToEvaluateOnNewDocument', {'source': """
          window.__eesSettingsGateChanges=0;
          new MutationObserver(records=>{window.__eesSettingsGateChanges+=records.length;})
            .observe(document,{subtree:true,attributes:true,attributeFilter:['data-ees-startup']});
        """})['identifier']
        self.addCleanup(lambda: self.browser.call('Page.removeScriptToEvaluateOnNewDocument', {'identifier': observer}))
        self.navigate('/?settings=general')
        self.wait("document.querySelector('#settings-tabs-container [role=tab][aria-controls=tab-general][aria-selected=true]')")
        self.assertEqual(self.browser.evaluate('window.__eesSettingsGateChanges'), 0,
                         'Native settings hard loads must never arm the chat startup gate')
        # Native can open its modal before the authenticated EES workspace
        # finishes mounting. Its portaled Native form retains the approved
        # shared EES typography without moving it into the source shell.
        self.wait("document.querySelector('[data-ees-source-shell] #ees-work-entry') && document.querySelector('#ees-work-panel')")
        self.assert_source_shell()
        modal = '[role=dialog][aria-modal=true]:has(#settings-tabs-container)'
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assertGreater(self.browser.evaluate("document.querySelector('#settings-tabs-container > button').getBoundingClientRect().height"), 0)
        typography = self.browser.evaluate("""(()=>{const tabs=document.querySelector('#settings-tabs-container'),modal=tabs.closest('[role=dialog][aria-modal=true]'),tab=tabs.querySelector('[role=tab][aria-selected=true]');return {modal:getComputedStyle(modal.firstElementChild).fontFamily,tab:getComputedStyle(tab).fontFamily,native:getComputedStyle(document.body).fontFamily,insideShell:!!modal.closest('[data-ees-source-shell]'),tabCount:tabs.querySelectorAll('[role=tab]').length};})()""")
        self.assertFalse(typography['insideShell'])
        self.assertIn('EES Inter', typography['modal'])
        self.assertIn('EES Inter', typography['tab'])
        self.assertGreater(typography['tabCount'], 1)
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(modal) + ')).visibility'), 'visible')
        self.click('#settings-tabs-container [role=tab][aria-selected=true]')
        for modifiers in (0, 8):
            self.key('Tab', 9, modifiers)
            self.assertTrue(self.browser.evaluate('document.querySelector(' + json.dumps(modal) + ').contains(document.activeElement)'))
        self.screenshot('menu-c18-native-personal-settings')
        self.click('#settings-tabs-container > button')
        self.wait('!document.querySelector(' + json.dumps(modal) + ') && window.__eesNativeDraftV1?.ready()')
        self.assertEqual(self.server.completions, [])

    def test_native_menu_upload_in_flight_finishes_in_persistent_composer(self):
        self.native_menu_fixture()
        self.fill('#chat-input', '업로드 중 이동해도 보존할 개인 질문')
        original_post = NativeUIHandler.do_POST
        upload_started, upload_hold = threading.Event(), threading.Event()
        self.addCleanup(upload_hold.set)

        def held_upload(handler):
            if urlsplit(handler.path).path == '/api/v1/files/':
                upload_started.set()
                if not upload_hold.wait(timeout=8):
                    raise AssertionError('The browser did not release the held upload')
            return original_post(handler)

        provider = patch.object(NativeUIHandler, 'do_POST', held_upload)
        provider.start()
        self.addCleanup(provider.stop)
        sample = Path(self.temporary.name) / 'menu-upload-in-flight.png'
        sample.write_bytes(self.server.wheel.read('open_webui/frontend/static/user.png'))
        self.browser.call('DOM.enable')
        document = self.browser.call('DOM.getDocument')['root']['nodeId']
        upload = self.browser.call('DOM.querySelector', {'nodeId': document,
            'selector': '#chat-container input[type=file][multiple]'})['nodeId']
        self.assertGreater(upload, 0)
        self.browser.call('DOM.setFileInputFiles', {'nodeId': upload, 'files': [str(sample)]})
        self.assertTrue(upload_started.wait(timeout=2), 'Native upload request was not received')
        self.wait('window.__eesNativeDraftV1?.attachmentState().uploading')
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.assertEqual(len(before['files']), 1)
        self.assertEqual(before['files'][0]['status'], 'uploading')
        self.browser.evaluate("window.__eesUploadingComposer=document.querySelector('#chat-input');true")
        self.click('[data-action=mode][data-mode=author]')
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]')")
        self.assert_source_shell()
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-input')===window.__eesUploadingComposer"))
        self.assertEqual(self.read('#chat-input', 'textContent'), before['prompt'])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-native-navigation-error][role=alert]')"))
        upload_hold.set()
        image_selector = '#message-input-container [data-cy=image]'
        self.wait('document.querySelector(' + json.dumps(image_selector) + ')?.naturalWidth > 0')
        self.click('#ees-work-entry [data-action=procedures]')
        self.wait("location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-designer')")
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-input')===window.__eesUploadingComposer"))
        after = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.assertEqual({key: value for key, value in after.items() if key != 'files'},
                         {key: value for key, value in before.items() if key != 'files'})
        self.assertEqual(len(after['files']), 1)
        self.assertEqual(after['files'][0]['itemId'], before['files'][0]['itemId'])
        self.assertNotEqual(after['files'][0]['status'], 'uploading')
        self.assertEqual(after['files'][0]['id'], 'fixture-file')
        self.assertEqual(after['files'][0]['content_type'], 'image/png')
        self.assertEqual(after['files'][0]['file']['meta']['size'], len(sample.read_bytes()))
        self.assertEqual(self.server.uploaded_file, (sample.read_bytes(), 'image/png'))
        self.assertGreater(self.read(image_selector, 'naturalWidth'), 0)
        self.assertEqual(self.server.completions, [])
        self.screenshot('menu-phase2-upload-in-flight-preserved')

    def test_native_folder_uses_one_chat_and_preserves_draft_through_asset_navigation(self):
        # Exercise the real compiled folder row, route and Native Chat. Only
        # folder metadata and model transport are synthetic; no source overlay.
        self.native_menu_fixture()
        original_get = NativeUIHandler.do_GET
        folder = {'id': 'source-folder', 'user_id': self.server.user['id'],
                  'name': '합성 보존 폴더', 'parent_id': None, 'is_expanded': True,
                  'data': {'model_ids': ['fixture-model']}, 'meta': {},
                  'created_at': 1, 'updated_at': 1}

        def folder_get(handler):
            path = urlsplit(handler.path).path
            responses = {
                '/api/v1/folders/': [folder],
                '/api/v1/folders/source-folder': folder,
                '/api/v1/folders/source-folder/shared/chats': {'chats': [], 'has_more': False},
            }
            if path in responses:
                handler.server.requests.append(('GET', path))
                return handler.send_content(responses[path])
            if path == '/folders/source-folder':
                handler.server.requests.append(('GET', path))
                return handler.send_content(handler.server.read_frontend('open_webui/frontend/index.html'), 'text/html')
            return original_get(handler)

        provider = patch.object(NativeUIHandler, 'do_GET', folder_get)
        provider.start()
        self.addCleanup(provider.stop)
        self.browser.evaluate("localStorage.setItem('sidebar-folders-folder-state','true');true")
        self.navigate('/c/existing-chat')
        self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-entry [data-action=chats]')")
        self.open_sidebar()
        self.click('#ees-work-entry [data-action=chats]')
        folder_button = '#folder-source-folder-button'
        self.wait('document.querySelector(' + json.dumps(folder_button) + ')?.checkVisibility({visibilityProperty:true})')
        self.browser.evaluate("window.__eesFolderChatRoot=document.querySelector('#chat-container');window.__eesFolderDraftBridge=window.__eesNativeDraftV1;true")
        self.click(folder_button)
        self.wait("location.pathname === '/folders/source-folder' && window.__eesNativeDraftV1?.ready()")
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-container').length"), 1)
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-input').length"), 1)
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-container')===window.__eesFolderChatRoot && window.__eesNativeDraftV1===window.__eesFolderDraftBridge"))
        self.fill('#chat-input', '폴더에서 생성할 개인 합성 대화')
        sample = Path(self.temporary.name) / 'folder-preserved-image.png'
        sample.write_bytes(self.server.wheel.read('open_webui/frontend/static/user.png'))
        self.browser.call('DOM.enable')
        document = self.browser.call('DOM.getDocument')['root']['nodeId']
        upload = self.browser.call('DOM.querySelector', {'nodeId': document,
            'selector': '#chat-container input[type=file][multiple]'})['nodeId']
        self.assertGreater(upload, 0)
        self.browser.call('DOM.setFileInputFiles', {'nodeId': upload, 'files': [str(sample)]})
        image_selector = '#message-input-container [data-cy=image]'
        self.wait('document.querySelector(' + json.dumps(image_selector) + ')?.naturalWidth > 0')
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.browser.evaluate("window.__eesFolderImage=document.querySelector('#message-input-container [data-cy=image]');true")
        self.click('[data-action=mode][data-mode=author]')
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]')")
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-container').length"), 1)
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-container')===window.__eesFolderChatRoot && window.__eesNativeDraftV1===window.__eesFolderDraftBridge"))
        self.click('#ees-work-entry [data-action=procedures]')
        self.wait("location.pathname === '/folders/source-folder' && window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-designer')")
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-container').length"), 1)
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-input').length"), 1)
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-container')===window.__eesFolderChatRoot && window.__eesNativeDraftV1===window.__eesFolderDraftBridge && document.querySelector('#message-input-container [data-cy=image]')===window.__eesFolderImage"))
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), before)
        self.assertEqual(self.server.completions, [])
        self.screenshot('menu-phase2-folder-native-roundtrip')
        self.click('#send-message-button')
        self.wait("location.pathname.startsWith('/c/') && document.querySelector('#messages-container')?.textContent.includes('실제 대화 입력이 전달되었습니다.')")
        self.assertEqual(len(self.server.completions), 1)
        self.assertEqual(self.server.completions[0]['model'], 'fixture-model')
        self.assertEqual(self.server.completions[0]['folder_id'], folder['id'])
        self.assertEqual(self.server.completions[0]['user_message']['content'], before['prompt'])
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#chat-container').length"), 1)
        self.assertTrue(self.browser.evaluate("document.querySelector('#chat-container')===window.__eesFolderChatRoot && window.__eesNativeDraftV1===window.__eesFolderDraftBridge"))
        self.assertEqual(folder['name'], '합성 보존 폴더')
        self.screenshot('menu-phase2-folder-new-chat-single-instance')

    def test_native_initial_changelog_keeps_focus_while_chat_startup_is_hidden(self):
        # Historical test ID retained: the source shell now makes the first
        # frame itself correct, so the former whole-body startup gate is absent.
        # Actual Native ChangelogModal selection: an administrator who has not
        # seen this version. Only HTTP settings/release-note data are synthetic.
        original_get = NativeUIHandler.do_GET

        def fixture_get(handler):
            path = urlsplit(handler.path).path
            if path == '/api/v1/users/user/settings':
                handler.server.requests.append(('GET', path))
                return handler.send_content({'ui': {'models': ['fixture-model'],
                    'showChangelog': True, 'version': '0.11.2', 'autoFollowUps': False}})
            if path == '/api/changelog':
                handler.server.requests.append(('GET', path))
                return handler.send_content({'0.11.3': {'date': '2026-10-13',
                    'fixed': [{'raw': '<p>Synthetic release-note fixture</p>'}]}})
            return original_get(handler)

        patched = patch.object(NativeUIHandler, 'do_GET', fixture_get)
        patched.start()
        self.addCleanup(patched.stop)
        self.server.delay_next_workspace = True
        self.server.workspace_response_started.clear()
        self.server.workspace_response_hold.clear()
        observer = self.browser.call('Page.addScriptToEvaluateOnNewDocument', {'source': """
          window.__eesChangelogGateChanges=0;
          new MutationObserver(records=>{window.__eesChangelogGateChanges+=records.length;})
            .observe(document,{subtree:true,attributes:true,attributeFilter:['data-ees-startup']});
        """})['identifier']
        self.addCleanup(lambda: self.browser.call('Page.removeScriptToEvaluateOnNewDocument', {'identifier': observer}))
        self.navigate('/c/existing-chat')
        modal = '[role=dialog][aria-modal=true]:not(:has(#settings-tabs-container))'
        self.wait("document.querySelector('[data-ees-source-shell]') && document.querySelector(" + json.dumps(modal) + ')')
        self.assertTrue(self.server.workspace_response_started.wait(timeout=2), 'Held workspace read was not reached')
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.body).visibility'), 'visible')
        self.assertFalse(self.browser.evaluate('Boolean(document.documentElement.dataset.eesStartup)'))
        self.assertEqual(self.browser.evaluate('window.__eesChangelogGateChanges'), 0)
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(modal) + ')).visibility'), 'visible')
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(modal + ' button') + ')).visibility'), 'visible')
        self.wait('document.querySelector(' + json.dumps(modal) + ')?.textContent.includes("Synthetic release-note fixture")')
        self.assertIn('Synthetic release-note fixture', self.text(modal))
        # A temporary, non-interactive CSS probe inside the actual Native modal
        # verifies that the EES shell theme respects a child's own hidden state.
        self.assertEqual(self.browser.evaluate("""(()=>{
          const modal=document.querySelector('[role=dialog][aria-modal=true]');
          const probe=document.createElement('span');probe.style.visibility='hidden';
          modal.append(probe);const visibility=getComputedStyle(probe).visibility;probe.remove();
          return visibility;
        })()"""), 'hidden')
        self.wait('document.querySelector(' + json.dumps(modal) + ')?.contains(document.activeElement)')
        for modifiers in (0, 8):
            self.key('Tab', 9, modifiers)
            self.assertTrue(self.browser.evaluate('document.querySelector(' + json.dumps(modal) + ').contains(document.activeElement)'))
        self.assertFalse(self.browser.evaluate('Boolean(document.documentElement.dataset.eesStartup)'))
        self.screenshot('startup-native-changelog-source-shell')
        self.click(modal + ' button')
        self.wait('!document.querySelector(' + json.dumps(modal) + ')')
        self.assertEqual(self.browser.evaluate('window.__eesChangelogGateChanges'), 0)
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.body).visibility'), 'visible')
        self.server.workspace_response_hold.set()
        self.wait("!document.documentElement.dataset.eesStartup && document.querySelector('#ees-work-entry') && document.querySelector('#ees-work-panel') && window.__eesNativeDraftV1?.ready()")
        self.assertEqual(self.server.completions, [])

    def test_native_personal_key_uses_original_valves_controls_and_theme(self):
        # Original compiled Native UserValves component and published API paths;
        # a synthetic tool/schema/value only, not real credentials or ACL proof.
        original_get = NativeUIHandler.do_GET

        def fixture_get(handler):
            path = urlsplit(handler.path).path
            responses = {
                '/api/v1/tools/': [{'id': 'fixture-personal-key', 'name': '합성 개인 키 도구',
                                   'has_user_valves': True, 'specs': []}],
                '/api/v1/tools/id/fixture-personal-key/valves/user': {'API_KEY': 'synthetic-key-only'},
                '/api/v1/tools/id/fixture-personal-key/valves/user/spec': {
                    'type': 'object', 'properties': {'API_KEY': {'title': '합성 개인 키',
                        'description': '실제 키가 아닌 화면 검증 값입니다.', 'type': 'string',
                        'input': {'type': 'password'}}}, 'required': ['API_KEY']},
            }
            if path in responses:
                handler.server.requests.append(('GET', path))
                return handler.send_content(responses[path])
            return original_get(handler)

        provider = patch.object(NativeUIHandler, 'do_GET', fixture_get)
        provider.start()
        self.addCleanup(provider.stop)
        self.browser.evaluate("localStorage.setItem('chatControls.valves','true')")
        self.navigate('/c/existing-chat')
        self.wait("window.__eesNativeDraftV1?.ready() && document.querySelector('button[aria-label=Controls]')")
        self.click('button[aria-label=Controls]')
        self.wait("document.querySelector('select:has(option[value=fixture-personal-key])')")
        self.choose('select:has(option[value=fixture-personal-key])', 'fixture-personal-key')
        self.wait("document.querySelector('.chat-control-valves #valve-API_KEY')")
        key = '.chat-control-valves #valve-API_KEY'
        # Pinned SensitiveInput keeps type=text and masks with .password.
        # Verify the actual masking and its original show/hide control.
        self.assertEqual(self.read(key, 'type'), 'text')
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(key) + ')).webkitTextSecurity'), 'disc')
        self.assertEqual(self.read(key, 'value'), 'synthetic-key-only')
        self.assertTrue(self.read(key, 'required'))
        styles = self.browser.evaluate("""(()=>{const e=document.querySelector('.chat-control-valves'),input=e.querySelector('input');return {font:getComputedStyle(e).fontFamily,inputFont:getComputedStyle(input).fontFamily,background:getComputedStyle(e).backgroundColor,inputBackground:getComputedStyle(input).backgroundColor};})()""")
        self.assertIn('EES Inter', styles['font'])
        self.assertIn('EES Inter', styles['inputFont'])
        self.assertEqual(styles['background'], 'rgb(255, 255, 255)')
        self.assertEqual(styles['inputBackground'], 'rgb(255, 255, 255)')
        reveal = '.chat-control-valves button[aria-pressed]'
        self.click(reveal)
        self.assertEqual(self.read(reveal, 'getAttribute("aria-pressed")'), 'true')
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(key) + ')).webkitTextSecurity'), 'none')
        self.click(reveal)
        self.assertEqual(self.browser.evaluate('getComputedStyle(document.querySelector(' + json.dumps(key) + ')).webkitTextSecurity'), 'disc')
        self.screenshot('menu-c18-native-personal-key')
        self.assertFalse(any(method != 'GET' and '/valves/user' in path for method, path in self.server.requests))
        self.assertEqual(self.server.completions, [])

    def test_native_menu_missing_mount_and_direct_entry_keep_original_skills_search(self):
        self.native_menu_fixture()
        self.assert_source_shell()
        self.browser.evaluate("window.__eesPreservedSourceSidebar=document.querySelector('[data-ees-source-sidebar]');true")
        self.click('[data-action=mode][data-mode=author]')
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#ees-work-entry') && document.querySelector('#workspace-container input[aria-label]')")
        # Keep this historical ID: the source-owned search control may retain
        # Native's keyboard shortcut ID, but it must not be a DOM mount anchor.
        self.browser.evaluate("document.querySelector('#sidebar-search-button').id='fixture-unrecognized-sidebar-search';true")
        self.assert_source_shell()
        self.assertTrue(self.browser.evaluate("document.querySelector('[data-ees-source-sidebar]')===window.__eesPreservedSourceSidebar"))
        self.search_native_skills('#workspace-container input[aria-label]', 'missing-mount-search')
        self.assert_work_panel_not_displayed()
        self.screenshot('menu-phase2-native-without-dom-mount')

        # A fresh direct Native route has no EES departure ticket.
        self.navigate('/workspace/skills')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]') && document.querySelector('#ees-work-entry')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assert_work_panel_not_displayed()
        self.assert_source_shell()
        self.search_native_skills('#workspace-container input[aria-label]', 'direct-native-search')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assertEqual(self.server.completions, [])
        self.screenshot('menu-c18-direct-native-search')

        # All four asset kinds remain the compiled Native screens in 2-1.
        # A direct Native entry must not require a previous chat departure.
        self.open_sidebar()
        for target in ('models', 'knowledge', 'prompts', 'skills'):
            if target == 'models':
                self.click('.ees-settings-trigger')
            elif target == 'prompts':
                self.click('#ees-work-entry [data-action=procedures]')
                self.wait("location.pathname === '/' && window.__eesNativeDraftV1?.ready()")
                self.click('#ees-saved-prompts-button')
            self.click('[data-action=native_open][data-native-id=' + target + ']')
            selected = ('.ees-settings-trigger[aria-current=page]' if target == 'models' else
                        '[data-ees-source-workspace-heading]' if target == 'prompts' else
                        '#ees-work-entry [data-action=native_open][data-native-id=' + target + '][aria-current=page]')
            self.wait('location.pathname === ' + json.dumps('/workspace/' + target)
                      + ' && document.querySelector("#workspace-container input")'
                      + ' && document.querySelector(' + json.dumps(selected) + ')')
            self.assert_work_panel_not_displayed()
            self.assert_source_shell()
        self.click('#ees-work-entry [data-action=procedures]')
        self.wait("location.pathname === '/' && window.__eesNativeDraftV1?.ready() && document.querySelector('#ees-work-designer')")
        self.wait("document.querySelectorAll('[data-author-action=open]').length === 3")
        self.assertEqual(len(self.state()['workflows']), 3)
        self.assertEqual(self.state()['runs'], [])

    def test_native_shell_browser_back_preserves_draft_and_mobile_navigation(self):
        self.native_menu_fixture()
        self.fill('#chat-input', '뒤로 가기로 복원할 개인 질문')
        draft = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.open_initialized_author_list()
        self.click('[data-author-action=create]')
        self.fill('#ew-procedure-create [name=name]', '브라우저 뒤로 가기 중인 미저장 절차')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        self.click('[data-action=native_open][data-native-id=skills]')
        self.wait("location.pathname === '/workspace/skills' && document.querySelector('#workspace-container input[aria-label]')")
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 600, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === 600')
        # The source shell owns responsive navigation from its first render;
        # the original workspace tabs/sidebar are not mounted then covered.
        self.open_sidebar()
        self.assert_source_shell()
        self.wait("document.querySelector('[data-ees-source-sidebar]')?.getBoundingClientRect().x >= 0")
        self.assertFalse(self.browser.evaluate("[...(document.querySelector('#workspace-container').previousElementSibling?.querySelectorAll('a[href^=\"/workspace\"]') || [])].some(e=>e.getBoundingClientRect().height>0)"))
        self.assertFalse(self.browser.evaluate('document.documentElement.scrollWidth > innerWidth'))
        self.screenshot('menu-c18-native-mobile')
        self.browser.evaluate('history.back()')
        self.wait("location.pathname === '/c/existing-chat' && window.__eesNativeDraftV1?.ready() && document.querySelector('[data-author-action=create]')")
        self.click('[data-author-action=create]')
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), draft)
        self.assertEqual(self.read('#ew-procedure-create [name=name]', 'value'), '브라우저 뒤로 가기 중인 미저장 절차')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-native-return')"))
        self.assertEqual(self.server.completions, [])
        self.screenshot('menu-c18-mobile-browser-back')

    def test_native_menu_uses_server_capabilities_for_admin_author_member_and_tools_only(self):
        self.native_menu_fixture()
        self.click('[data-action=mode][data-mode=author]')

        def menu_ids():
            return self.browser.evaluate("[...document.querySelectorAll('#ees-work-entry [data-action=native_open]')].map(e=>e.dataset.nativeId)")

        self.assertEqual(menu_ids(), ['skills', 'knowledge'])
        self.click('.ees-settings-trigger')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ees-settings-popover [data-native-id]')].map(e=>e.dataset.nativeId)"), ['models', 'admin'])
        self.key('Escape', 27)
        self.assertNotIn('기능 연결', self.text('#ees-work-entry'))
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-assets-toggle')].map(e=>e.textContent.trim())"),
                         ['도구·자료'])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=native_skills],[data-action=native_workspace]')"))
        self.screenshot('menu-c18-admin-menu')

        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
                     system_id='EMS', factory_id='*', roles=['manager', 'participant'])
        self.server.user['role'] = 'user'
        self.menu_grants = {key: key in ('skills', 'prompts') for key in self.menu_grants}
        self.refresh()
        self.wait("!document.querySelector('[data-action=native_open][data-native-id=admin]')")
        self.assertEqual(menu_ids(), ['skills'])
        self.assertTrue(self.browser.evaluate("!!document.querySelector('#ees-saved-prompts-button')"))
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-action=tools]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=workspace_admin]')"))
        self.screenshot('menu-c18-author-menu')

        self.server.user['role'] = 'admin'
        grant = next(item for item in self.state()['access'] if item['principal_id'] == self.server.user['id'])
        self.command('save_access', access_id=grant['id'], principal_kind='user', principal_id=self.server.user['id'],
                     system_id='EMS', factory_id='*', roles=['viewer'], expected_revision=grant['revision'])
        self.server.user['role'] = 'user'
        self.menu_grants = dict.fromkeys(self.menu_grants, False)
        self.refresh()
        self.wait("!document.querySelector('[data-action=mode][data-mode=author]')")
        self.assertEqual(menu_ids(), [])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-designer')"))
        self.screenshot('menu-c18-member-work-only')

        self.menu_grants['tools'] = True
        self.refresh()
        self.wait("document.querySelector('[data-action=mode][data-mode=author]')")
        self.click('[data-action=mode][data-mode=author]')
        self.assertEqual(menu_ids(), [])
        self.assertIn('사용할 수 있는 도구·자료가 없습니다.', self.text('#ees-work-entry'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=tools],[data-action=workspace_admin]')"))
        directory = self.screenshot('menu-c18-tools-only-menu')
        (directory / 'menu-c18-role-scope.json').write_text(json.dumps({
            'scope': 'server capability rendering with synthetic Native permission provider; actual Native account/API ACL is a separate gate',
            'cases': ['admin', 'EES manager with skills/prompts', 'viewer without Native workspace grants', 'Native tools-only non-admin'],
            'tools_only_capabilities': self.state()['capabilities'],
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_easy_tools_unconnected_example_and_live_read_confirmation_roundtrip(self):
        function = self.tool_connections()
        self.refresh()
        self.open_tools()
        self.create_legacy_tool()
        self.assertIn('예시에서 시작', self.text('#ees-work-designer'))
        self.assertIn('아직 연결된 기능이 없습니다', self.text('#ees-work-designer'))
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-author-action=tool_example]').length"), 4)
        self.assertEqual(self.operations()['tools'], [])
        self.screenshot('easy-tools-empty-starter')
        self.click('[data-author-action="tool_example"][data-id="collection-queue"]')
        self.assertIn('필요한 기능이 아직 연결되지 않았습니다', self.text('#ees-work-designer'))
        self.assertTrue(self.read('[data-author-action="tool_review"]', 'disabled'))
        self.click('[data-author-action="tool_save"]')
        self.wait("document.querySelector('#ees-work-designer footer')?.textContent.includes('저장된 초안')")
        unconnected = self.operations()['tools'][0]
        self.assertEqual(unconnected['name'], '수집 대기열 조회')
        self.assertEqual(unconnected['kind'], 'read')
        self.assertEqual(unconnected['reference'], {})
        self.assertEqual(unconnected['state'], 'draft')
        self.assertTrue(self.read('[data-author-action="tool_review"]', 'disabled'))
        # Menu selection has its own debounced personal UI save. Its timing
        # must not change the required single business command for this draft.
        self.assertEqual([body['action'] for body in self.server.workspace_commands
                          if body['action'] not in ('save_ui', 'initialize_procedures')], ['tool_save'])
        self.screenshot('easy-tools-unconnected-saved')

        self.connected_tools.append(function('jira', '합성 Jira', 'jira_search_crs', 'read'))
        self.refresh()
        self.click('[data-author-action="tool_list"]')
        self.create_legacy_tool()
        self.wait("document.querySelector('[data-author-action=tool_pick]')")
        self.assertEqual(self.read('[data-author-action="tool_example"][data-id="jira-query"] .ew-tool-connection', 'dataset.connected'), 'true')
        self.fill('#ew-tool-search', 'jira_search')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-author-action=tool_pick]')].map(e=>e.dataset.id)"), ['jira:jira_search_crs'])
        self.click('[data-author-action="tool_pick"][data-id="jira:jira_search_crs"]')
        self.click('#ew-author-tool [name=name]')
        self.key('a', 65, 2)
        self.browser.call('Input.insertText', {'text': '합성 CR 확인'})
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('#ew-author-tool [name=name]')"))
        self.assertIn('하는 일: 정보 읽기', self.text('#ees-work-designer'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-author-tool [name=kind],#ew-author-tool [name=timeout_seconds],#ew-author-tool [name=responsible_user_id]')"))
        self.assertFalse(self.read('.ew-tool-advanced', 'open'))
        self.assertEqual(self.read('#ew-author-tool [name=guide_url]', 'value'), '')
        self.click('[data-author-action="tool_save"]')
        self.wait("document.querySelector('[data-author-action=tool_review]')?.disabled === false")
        self.assertEqual(sum(body['action']=='tool_save' for body in self.server.workspace_commands), 2)
        self.screenshot('easy-tools-read-ready')
        self.click('[data-author-action="tool_review"]')
        self.wait("document.querySelector('#ees-work-designer')?.textContent.includes('담당자 확인 대기')")
        saved = next(item for item in self.operations()['tools'] if item['name'] == '합성 CR 확인')
        self.assertEqual(saved['reference'], self.connected_tools[0]['reference'])
        self.assertEqual(saved['input_schema'], self.connected_tools[0]['schema'])
        self.assertEqual(saved['state'], 'review_requested')
        self.assertEqual(saved.get('guide_url', ''), '')
        self.assertNotEqual(saved['id'], unconnected['id'])
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_easy_request_choices_missing_output_and_legacy_time_values_roundtrip(self):
        function = self.tool_connections()
        primary = function('ops', '합성 EES', 'restart_service', 'request')
        self.connected_tools.extend([primary,
            function('ops', '합성 EES', 'restart_status', 'request'),
            function('unrelated', '다른 연결', 'other_status', 'request')])
        legacy = self.tool_command('tool_save', tool={
            'name': '기존 요청 도구', 'system_id': 'EMS', 'kind': 'request',
            'reference': primary['reference'], 'status_function': 'restart_status',
            'responsible_user_id': self.server.user['id'],
            'guide_url': 'https://example.invalid/guide',
            'output_schema': {'type': 'object', 'properties': {'kept': {'type': 'boolean'}}},
            'timeout_seconds': 47, 'completion_wait_seconds': 651})['tool']
        self.refresh()
        self.open_tools()
        self.click('[data-author-action="tool_open"][data-id="' + legacy['id'] + '"]')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=timeout_seconds],[name=completion_wait_seconds],[name=kind]')"))
        self.fill('#ew-author-tool [name=description]', '기존 값을 보존하는 설명 수정')
        self.click('[data-author-action="tool_save"]')
        self.wait("document.querySelector('#ees-work-designer footer')?.textContent.includes('저장된 초안')")
        saved = next(item for item in self.operations()['tools'] if item['id'] == legacy['id'])
        self.assertEqual(saved['timeout_seconds'], 47)
        self.assertEqual(saved['completion_wait_seconds'], 651)
        self.assertEqual(saved['output_schema'], legacy['output_schema'])
        self.assertEqual(saved['description'], '기존 값을 보존하는 설명 수정')

        self.click('[data-author-action="tool_list"]')
        self.create_legacy_tool()
        self.click('[data-author-action="tool_pick"][data-id="ops:restart_service"]')
        self.assertIn('하는 일: EES에 작업 부탁', self.text('#ees-work-designer'))
        self.assertEqual(self.read('[name=status_function]', 'value'), 'restart_status')
        self.assertEqual(self.browser.evaluate("[...document.querySelector('[name=status_function]').options].map(e=>e.value)"), ['', 'restart_status'])
        self.assertIn(self.server.user['name'], self.text('#ees-work-designer'))
        self.assertFalse(self.read('.ew-tool-advanced', 'open'))
        self.assertEqual(self.read('[name=output_schema_json]', 'value'), '')
        self.fill('#ew-author-tool [name=guide_url]', 'https://example.invalid/request-guide')
        self.click('[data-author-action="tool_save"]')
        self.wait("document.querySelector('#ees-work-designer footer')?.textContent.includes('저장된 초안')")
        self.assertIn('결과 형식이 비어 있습니다', self.text('#ew-tool-submit-reason'))
        self.assertTrue(self.read('[data-author-action="tool_review"]', 'disabled'))
        created = next(item for item in self.operations()['tools'] if item['id'] != legacy['id'])
        self.assertEqual(created['status_function'], 'restart_status')
        self.assertEqual(created['responsible_user_id'], self.server.user['id'])
        self.assertNotIn('output_schema', created)
        self.screenshot('easy-tools-request-output-required')
        self.click('.ew-tool-advanced > summary')
        self.fill('#ew-author-tool [name=output_schema_json]', '{"type":"object","properties":{"status":{"type":"string"}},"required":["status"]}')
        self.click('[data-author-action="tool_save"]')
        self.wait("document.querySelector('[data-author-action=tool_review]')?.disabled === false")
        self.screenshot('easy-tools-request-ready')
        self.click('[data-author-action="tool_review"]')
        self.wait("document.querySelector('#ees-work-designer')?.textContent.includes('담당자 확인 대기')")
        submitted = next(item for item in self.operations()['tools'] if item['id'] == created['id'])
        self.assertEqual(submitted['state'], 'review_requested')
        self.assertEqual(submitted['status_reference'], self.connected_tools[1]['reference'])
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_help_keyboard_escape_and_questions_fill_native_composer_without_sending(self):
        # Historical ID retained: phase 2-2 sends only the question immediately
        # while preserving the independently authored Native composer draft.
        install_helper_status_fixture(self)
        def enter_button():
            # CDP needs Enter's character data to synthesize the native button
            # activation (keydown alone does not emit keypress/click).
            for kind in ('keyDown', 'keyUp'):
                self.browser.call('Input.dispatchKeyEvent', {
                    'type': kind, 'key': 'Enter', 'code': 'Enter',
                    'windowsVirtualKeyCode': 13, 'nativeVirtualKeyCode': 13,
                    **({'text': '\r', 'unmodifiedText': '\r'} if kind == 'keyDown' else {}),
                })

        self.tool_connections()
        self.fill('#chat-input', '보존할 개인 대화 초안')
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.refresh()
        self.open_tools()
        self.create_legacy_tool()
        self.click('[data-author-action="tool_example"][data-id="jira-query"]')
        self.click('#ew-author-tool [name=name]')
        for _ in range(12):
            self.key('Tab', 9)
            if self.browser.evaluate("document.activeElement?.matches('[data-author-action=help][data-id=read_tool]')"):
                break
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('[data-author-action=help][data-id=read_tool]')"))
        enter_button()
        self.wait("document.querySelector('#ees-work-help')")
        self.assertEqual(self.read('#ees-work-help', 'getAttribute("role")'), 'dialog')
        source_term = next(item for item in self.state()['help']['terms'] if item['id'] == 'read_tool')
        self.assertEqual(self.text('#ees-work-help .ew-help-summary'), source_term['summary'])
        self.assertIn(source_term['example'], self.text('#ees-work-help .ew-help-example'))
        # C3 reads the help content first; the close control remains keyboard reachable.
        self.assertTrue(self.browser.evaluate("document.activeElement?.id === 'ees-work-help-body'"))
        self.screenshot('easy-tools-help-keyboard-open')
        # Normal workspace refresh replaces authoring controls. An open help
        # popover must keep its content and return focus to the current button.
        self.refresh()
        self.wait("document.querySelector('#ees-work-help')")
        self.assertEqual(self.text('#ees-work-help .ew-help-summary'), source_term['summary'])
        self.key('Escape', 27)
        self.wait("!document.querySelector('#ees-work-help')")
        focus = self.browser.evaluate("(()=>{const e=document.activeElement,s=getComputedStyle(e);return {trigger:e.matches('[data-author-action=help][data-id=read_tool]'),visible:e.matches(':focus-visible'),style:s.outlineStyle,width:parseFloat(s.outlineWidth)};})()")
        self.assertTrue(focus['trigger'], focus)
        self.assertTrue(focus['visible'], focus)
        self.assertNotEqual(focus['style'], 'none', focus)
        self.assertGreater(focus['width'], 0, focus)
        enter_button()
        self.wait("document.querySelector('#ees-work-help')")
        self.click('#ees-work-help [data-help-ask]')
        self.wait("document.querySelector('#messages-container')?.textContent.includes('실제 대화 입력이 전달되었습니다.') && !window.__eesSourceShellV1.helpState().busy")
        after = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        directory = self.screenshot('easy-tools-help-native-chat')
        (directory / 'easy-tools-help-draft-roundtrip.json').write_text(json.dumps({
            'scope': 'built Native composer; synthetic personal draft and transport',
            'before': before, 'after': after, 'completion_count': len(self.server.completions),
            'input': self.browser.evaluate("(()=>{const e=document.querySelector('#chat-input');return {html:e?.innerHTML,text:e?.textContent};})()"),
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertEqual(after, before)
        self.assertEqual(len(self.server.completions), 1)
        help_message = self.server.completions[0]['user_message']
        self.assertEqual(help_message['meta']['ees_work_reference']['kind'], 'help')
        self.assertEqual(help_message['meta']['ees_work_reference']['term_id'], 'read_tool')
        for text in ('read_tool', '현재 화면:', '초안 이름:', before['prompt']):
            self.assertNotIn(text, help_message['content'])
        response = '#message-' + self.server.completions[0]['id']
        self.assertEqual(self.text(response + ' #response-message-model-name').strip(), 'Fixture AI')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-ees-helper-label]')"))
        self.assertEqual(self.operations()['tools'], [])
        self.click('.ew-tool-advanced > summary')
        self.click('[data-author-action="help"][data-id="output_schema"]')
        self.wait("document.querySelector('#ees-work-help')")
        self.refresh()
        self.wait("document.querySelector('.ew-tool-advanced')?.open && document.querySelector('#ees-work-help')")
        response_help = next(term for term in self.state()['help']['terms'] if term['id'] == 'output_schema')
        self.assertEqual(self.text('#ees-work-help-title'), response_help['name'])
        self.assertEqual(self.text('#ees-work-help .ew-help-summary'), response_help['summary'])
        self.screenshot('easy-tools-help-advanced-refresh')
        self.key('Escape', 27)
        self.wait("!document.querySelector('#ees-work-help')")
        advanced_focus = self.browser.evaluate("(()=>{const e=document.activeElement;return {trigger:e.matches('[data-author-action=help][data-id=output_schema]'),visible:e.getClientRects().length>0,open:document.querySelector('.ew-tool-advanced')?.open};})()")
        self.assertEqual(advanced_focus, {'trigger': True, 'visible': True, 'open': True})
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-help')"))
        self.click('[data-author-action="tool_list"]')
        self.create_legacy_tool()
        self.click('[data-author-action="tool_question"][data-id="1"]')
        self.wait("document.querySelector('#messages-container')?.textContent.includes('Jira에서 CR 승인 상태를 확인하는 도구를 만들고 싶어') && !window.__eesSourceShellV1.helpState().busy")
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), before)
        self.assertEqual(len(self.server.completions), 2)
        self.assertEqual(self.server.completions[1]['user_message']['content'],
                         'Jira에서 CR 승인 상태를 확인하는 도구를 만들고 싶어')
        self.assertEqual(self.server.completions[1]['user_message']['meta']['ees_work_reference']['kind'], 'help')
        self.assertEqual(self.operations()['tools'], [])

    def test_wide_work_area_keeps_the_procedure_list_beside_the_opened_procedure(self):
        """From 1264px of work area the procedure list stays beside the opened procedure; narrower, the procedure replaces the list."""
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_initialized_author_list()
        first = self.command('create_workflow', system_id='EMS', name='넓은 화면 절차 가')['workflow_id']
        second = self.command('create_workflow', system_id='EMS', name='넓은 화면 절차 나')['workflow_id']
        self.refresh()
        row = '[data-author-action=open][data-id="%s"]'
        chat = "document.querySelector('[data-ees-source-shell]').dataset.eesChatState"
        split = "document.querySelector('#ees-work-designer').dataset.authorSplit"
        width = "document.querySelector('#ees-work-authoring-panel').getBoundingClientRect().width"
        title = "document.querySelector('.ew-author-definition-head h2')?.textContent"
        description = '#ew-procedure-info [name=overview_description]'

        def layout():
            return self.browser.evaluate("""(() => {
              const box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x:r.x, right:r.right, width:r.width, bottom:r.bottom}; };
              const pane = document.querySelector('.ew-author-pane'), area = document.querySelector('#ees-work-authoring-panel').getBoundingClientRect();
              return {pane:box(pane), content:box(document.querySelector('#ees-work-designer > .ew-author-scroll')),
                foot:box(document.querySelector('#ees-work-designer > footer')),
                current:[...document.querySelectorAll('.ew-author-pane [aria-current=true] strong')].map(e => e.textContent),
                columns:pane ? [...pane.querySelectorAll('.ew-list-thead > span')].filter(e => e.checkVisibility()).map(e => e.textContent) : [],
                toList:!!document.querySelector('#ees-work-designer [data-author-action=list]')?.checkVisibility(),
                overflow:document.documentElement.scrollWidth > innerWidth ||
                  [...document.querySelectorAll('#ees-work-designer *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > area.right + 1)};
            })()""")

        # With the chat docked the work area is 1104px: the procedure replaces the list and links back to it.
        self.click(row % first)
        self.wait(title + " === '넓은 화면 절차 가' && document.querySelector(" + json.dumps(description) + ")")
        single = layout()
        self.assertEqual((self.browser.evaluate(split), single['pane'], single['toList']), ('false', None, True), single)
        # Closing the chat widens it to 1664px: the same procedure stays open and the list appears beside it.
        self.click('[data-ees-chat-close]')
        self.wait(chat + " === 'closed' && " + width + " === 1664 && " + split + " === 'true'")
        beside = layout()
        self.assertEqual((beside['pane']['x'], beside['pane']['width'], beside['content']['x'], beside['content']['right'], beside['foot']['x']),
                         (256, 420, 676, 1920, 676), beside)
        # The 420px list shows the name and whether it is published, and marks the opened procedure.
        self.assertEqual((beside['current'], beside['columns']), (['넓은 화면 절차 가'], ['이름', '게시']), beside)
        self.assertFalse(beside['toList'] or beside['overflow'], beside)
        self.screenshot('ws1-ws2-wide')
        # Unsaved changes stay with their procedure while another one is opened from the list.
        self.open_procedure_info()
        self.fill(description, '목록 옆에서 고친 설명')
        self.assertEqual(self.text('[data-author-status]'), '저장하지 않은 변경 있음')
        self.click(row % second)
        self.wait(title + " === '넓은 화면 절차 나'")
        self.assertEqual((layout()['current'], self.text('[data-author-status]')), (['넓은 화면 절차 나'], '저장됨'))
        self.click(row % first)
        self.wait(title + " === '넓은 화면 절차 가' && document.querySelector(" + json.dumps(description) + ")?.value === '목록 옆에서 고친 설명'")
        self.assertEqual(self.text('[data-author-status]'), '저장하지 않은 변경 있음')
        # Coming back, the fields are folded again and the line says what was typed.
        self.assertEqual(self.read('.ew-content-overview', 'dataset.infoOpen'), 'false')
        self.assertIn('목록 옆에서 고친 설명', self.text('.ew-procedure-brief'))
        # What was typed survives the list leaving as the chat opens.
        self.click('[data-ees-chat-toggle]')
        self.wait(chat + " === 'docked' && " + width + " === 1104 && " + split + " === 'false'")
        single = layout()
        self.assertEqual((single['pane'], single['toList'], self.read(description, 'value')), (None, True, '목록 옆에서 고친 설명'), single)
        self.assertFalse(self.state(workflow_id=first)['workflow']['draft'].get('description'))
        # The list's own action still starts a new procedure from the list.
        self.click('[data-ees-chat-close]')
        self.wait(chat + " === 'closed' && " + width + " === 1664 && " + split + " === 'true'")
        self.click('.ew-author-pane [data-author-action=create]')
        self.wait("document.activeElement?.id === 'ew-procedure-name' && " + split + " === 'false'")

    def test_initial_procedures_open_editable_and_save_as_creates_an_unpublished_draft(self):
        self.browser.evaluate("Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true});true")
        self.fill('#chat-input', '새 절차 전에 작성한 개인 질문')
        before = self.browser.evaluate('window.__eesNativeDraftV1.read()')
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelectorAll('[data-author-action=open]').length === 3")
        self.assertEqual(self.read('#ees-work-designer', 'ariaLabel'), '업무 절차 작성')
        self.assertEqual(self.text('.ew-list-toolbar h2'), '3개')
        self.assertNotIn('워크플로우', self.text('#ees-work-designer'))
        self.assertNotIn('기본 제공 절차', self.text('#ees-work-designer'))
        record = next(item for item in self.state()['workflows'] if item['name'] == '신규 공장 횡전개')
        self.click('[data-author-action="open"][data-id="' + record['id'] + '"]')
        self.wait("document.querySelector('[data-author-action=save]')")
        self.click('.ew-author-tabs [data-author-action="tab"][data-tab="content"]')
        for stage in ('사전준비', 'AP·DB 인프라 준비', '시스템 설치', '시스템 간 인터페이스 확인'):
            self.assertIn(stage, self.text('#ees-work-designer'))
        self.assertEqual(self.operations()['schedules'], [])
        self.assertIsNone(record['published_version'])
        self.assertTrue(self.browser.evaluate("""(() => {
            const section = document.querySelector('.ew-work-content');
            const stages = section.querySelector('.ew-stage-list');
            const add = section.querySelector(':scope > .pair-grid50 > .edit50 > .ew-sequence-add > [data-author-action=add_stage]');
            return !!add && !!stages && add.getBoundingClientRect().top >= stages.getBoundingClientRect().bottom - 1;
        })()"""))
        self.screenshot('procedure-initial-editable')
        self.click('.ew-procedure-menu summary')
        self.click('[data-author-action="copy"]')
        self.wait("document.querySelector('#ees-work-dialog [name=name]')")
        self.fill('#ees-work-dialog [name=name]', '합성 횡전개 절차 최종')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=procedure_template]')"))
        self.assertIn('게시 기록', self.text('#ees-work-dialog'))
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertEqual(self.browser.evaluate('window.__eesNativeDraftV1.read()'), before)
        self.assertEqual(self.server.completions, [])
        self.click('[data-author-action="tab"][data-tab="content"]')
        created = [body for body in self.server.workspace_commands if body.get('action') == 'copy_workflow']
        self.assertEqual(len(created), 1)
        self.assertEqual(created[0]['workflow_id'], record['id'])
        self.assertEqual(created[0]['name'], '합성 횡전개 절차 최종')
        self.assertEqual(created[0]['system_id'], 'EMS')
        self.assertEqual(UUID(created[0]['request_id']).version, 4)
        self.assertNotIn('definition', created[0])
        record = next(item for item in self.state()['workflows'] if item['name'] == '합성 횡전개 절차 최종')
        saved = self.state(workflow_id=record['id'])['workflow']
        self.assertEqual(saved['revision'], 1)
        self.assertIsNone(saved['published_version'])
        definition = saved['draft']
        self.assertEqual((definition['category'], definition['execution_scope']),
                         ('setup', 'factory'))
        self.assertNotIn('mode', definition)
        nodes = definition['nodes']
        self.assertEqual(sum(node['type'] == 'p' for node in nodes.values()), 1)
        self.assertEqual(sum(node['type'] == 't' for node in nodes.values()), 4)
        self.assertEqual(sum(node['type'] == 'j' for node in nodes.values()), 6)
        self.assertEqual(len({node['id'] for node in nodes.values()}), 11)
        for key, node in nodes.items():
            self.assertEqual(key, node['id'])
            self.assertRegex(key, r'^[ptj]-[0-9a-f]{12}$')
            self.assertTrue(all(value in nodes for value in node.get('children', []) + node.get('deps', [])))
            if node.get('parent'):
                self.assertIn(key, nodes[node['parent']]['children'])
        tool_jobs = [node for node in nodes.values() if node.get('mode') == 'tool']
        self.assertTrue(tool_jobs)
        self.assertTrue(all(not node.get('tool_reference') and not node.get('tool_contract_id') for node in tool_jobs))
        self.assertEqual(self.operations()['schedules'], [])
        self.assertEqual(self.bridge.calls, [])
        self.click('[data-author-action=stage_toggle][data-id="' + tool_jobs[0]['parent'] + '"]')
        self.assertIn('도구 연결 전', self.text('#ees-work-designer'))
        self.click('.ew-procedure-menu summary')
        self.click('[data-author-action="edit_workflow"]')
        self.wait("document.querySelector('#ew-summary-editor')")
        self.assertIn('분류 변경은 같은 시스템 안에서 목록 위치만 바꿉니다', self.text('#ew-summary-editor'))
        # A repaint while the old menu is closing must not leave it interactive
        # or let its delayed cleanup dismiss the next opening.
        self.assertFalse(self.read('.ew-procedure-menu', 'open'))
        self.click('#ew-summary-editor [name=name]')
        self.key('Tab', 9)
        self.assertEqual(self.browser.evaluate('document.activeElement.name'), 'category')
        self.key('Escape', 27)
        self.wait("!document.querySelector('#ew-summary-editor')")
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('.ew-procedure-menu > summary')"),
                        self.browser.evaluate('document.activeElement?.outerHTML'))
        self.assertEqual(self.state(workflow_id=record['id'])['workflow']['revision'], 1)
        self.assertFalse(self.read('.ew-procedure-menu', 'open'))
        self.click('.ew-procedure-menu>summary')
        self.wait("document.activeElement?.matches('.ew-procedure-menu [data-author-action=edit_workflow]')")
        self.click('[data-author-action="validate"]')
        self.wait("document.querySelector('.ew-author-validation')")
        validated = self.state(workflow_id=record['id'])['workflow']
        self.assertEqual(validated['validation']['errors'], [])
        self.assertIn('도구가 연결되지 않았습니다', ' '.join(validated['validation']['warnings']))
        self.assertFalse(self.read('[data-author-action=publish]', 'disabled'))
        self.assertIsNone(validated['published_version'])
        self.assertEqual(len(self.server.completions), 0)
        self.screenshot('procedure-examples-created-publication-warning')

        self.click('[data-author-action="list"]')
        self.click('[data-author-action="create"]')
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 600, 'height': 900, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === 600')
        self.fill('#ew-procedure-create [name=name]', '좁은 화면에서 보존할 이름')
        narrow = self.browser.evaluate("(()=>{const form=document.querySelector('#ew-procedure-create'),bounds=form.getBoundingClientRect();return {overflow:form.scrollWidth-form.clientWidth,left:bounds.left,right:bounds.right,bottom:bounds.bottom};})()")
        self.assertLessEqual(narrow['overflow'], 1)
        self.assertGreaterEqual(narrow['left'], 0)
        self.assertLessEqual(narrow['right'], 601)
        self.assertLessEqual(narrow['bottom'], 901)
        self.screenshot('procedure-name-dialog-narrow')
        self.click('#ew-procedure-create [data-author-action=procedure_cancel]')
        self.assertEqual(len(self.state()['workflows']), 4)
        self.assertEqual(self.server.completions, [])

    def test_registration_first_tasks_reorder_save_find_try_and_publish(self):
        self.open_initialized_author_list()
        name = '합성 서버 점검'
        jobs = ['서버 접속 확인', '디스크 여유 공간 확인', '오류 로그 확인']
        self.click('[data-author-action=create]')
        self.fill('#ew-procedure-name', name)
        self.assertEqual(self.read('#ew-procedure-category', 'value'), 'ops')
        self.choose('#ew-procedure-category', 'incident')
        self.click('[data-author-action=procedure_create]')
        self.wait("document.activeElement?.matches('#ew-stage-editor [aria-label=\"새 작업 이름\"]')")
        self.assertTrue(self.read('[data-author-action=save]', 'disabled'))
        self.assertFalse(self.read('[data-author-action=publish]', 'isConnected'))
        self.assertNotIn(name, [row['name'] for row in self.state()['workflows']])
        self.screenshot('registration-first-task')
        self.click('[data-author-action=sequence_paste]')
        self.fill('#ees-work-dialog textarea[name=lines]', '\n'.join(jobs[:2]))
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.fill('#ew-new-job', jobs[2])
        up = '#ees-work-dialog [data-order-index="2"][data-order-step="-1"]'
        self.click('[data-author-action=sequence_order]')
        self.click(up)
        self.click('#ees-work-dialog [data-dialog-cancel]')
        self.assertEqual(self.read('#ew-new-job', 'value'), jobs[2])
        self.click('[data-author-action=sequence_order]')
        self.click(up)
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog') && document.querySelectorAll('.ew-job-row').length === 3")
        self.assertFalse(any(body['action'] == 'create_workflow' for body in self.server.workspace_commands))
        self.screenshot('registration-before-first-save')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '1'")
        key, = [item['id'] for item in self.state()['workflows'] if item['name'] == name]
        saved = self.state(workflow_id=key)['workflow']
        self.assertEqual(saved['draft']['category'], 'incident')
        self.assertIsNone(saved['published_version'])
        nodes = saved['draft']['nodes']
        stage, = [node for node in nodes.values() if node['type'] == 't']
        self.assertEqual(stage['name'], '작업 순서')
        ordered = [jobs[0], jobs[2], jobs[1]]
        self.assertEqual([nodes[job_id]['name'] for job_id in stage['children']], ordered)
        self.click('[data-author-action=list]')
        self.click('[data-author-action=list_filter][data-id=draft]')
        self.choose('#ew-author-category', 'incident')
        self.fill('#ew-author-search', name)
        self.wait("document.querySelectorAll('.ew-author-list [data-author-action=open]').length === 1")
        self.click('.ew-author-list [data-author-action=open][data-id="' + key + '"]')
        self.wait("document.querySelectorAll('.ew-job-row').length === 3")
        self.fill('#ew-new-job', '담당자에게 결과 전달')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '2'")
        self.click('[data-author-action=tab][data-tab=try]')
        self.wait("document.querySelector('#ew-try .ew-stage-summary')")
        self.assertIn('담당자에게 결과 전달', self.text('#ew-try'))
        self.assertIn('팀에 안 보임', self.text('#ew-try-bar'))
        for completed in range(1, 5):
            self.click('#ew-try .ew-vd-confirm-main:not([disabled])[data-action=stage_decide]')
            self.wait("document.querySelector('#ew-try .ew-stage-completed')?.textContent.includes('" + str(completed) + " / 4')")
        self.wait("document.querySelector('#ew-try .ew-try-done')")
        self.assertEqual(self.state()['runs'], [])
        self.screenshot('registration-private-try-complete')
        self.click('[data-author-action=publish]')
        self.click('#ees-work-dialog [data-dialog-cancel]')
        self.wait("!document.querySelector('#ees-work-dialog')")
        self.assertIsNone(self.state(workflow_id=key)['workflow']['published_version'])
        self.publish_from_editor()
        self.assertEqual(self.state(workflow_id=key)['workflow']['published_version'], 1)
        self.assertEqual(self.state()['runs'], [])

    def test_missing_random_uuid_creates_and_saves_draft_in_native_ui(self):
        # Loopback is trustworthy in Chrome. Explicit API removal reproduces
        # the intranet capability boundary, not a real insecure-origin test.
        self.browser.evaluate("Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true});true")
        self.assertEqual(self.browser.evaluate('typeof crypto.randomUUID'), 'undefined')
        self.assertEqual(self.browser.evaluate('typeof crypto.getRandomValues'), 'function')
        self.open_initialized_author_list()
        self.click('[data-author-action="create"]')
        self.fill('#ew-procedure-create [name=name]', 'HTTP 초안 생성 검증')
        self.click('#ew-procedure-create [data-author-action=procedure_create]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertFalse(any(body.get('action') == 'create_workflow' for body in self.server.workspace_commands))
        self.fill('#ew-stage-editor [name=name]', 'HTTP 생성 작업')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '1'")
        creations = [body for body in self.server.workspace_commands
                     if body.get('action') == 'create_workflow']
        self.assertEqual(len(creations), 1)
        created = creations[0]
        self.assertEqual(created['name'], 'HTTP 초안 생성 검증')
        self.assertEqual(UUID(created['request_id']).version, 4)
        record = next(item for item in self.state()['workflows']
                      if item['name'] == created['name'])
        key = record['id']
        self.add_job_ui('HTTP 추가 작업')
        self.click('[data-author-action="save"]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '2'")
        saved = self.state(workflow_id=key)['workflow']
        self.assertEqual(saved['revision'], 2)
        self.assertEqual(saved['draft']['category'], 'ops')
        self.assertNotIn('mode', saved['draft'])
        self.assertFalse(saved['draft'].get('execution_scope'))
        self.assertIsNone(saved['published_version'])
        stage = next(node for node in saved['draft']['nodes'].values() if node['type'] == 't')
        job = next(node for node in saved['draft']['nodes'].values() if node['type'] == 'j')
        self.assertEqual(UUID(stage['id'].removeprefix('stage-')).version, 4)
        self.assertEqual(UUID(job['id'].removeprefix('job-')).version, 4)
        self.assertEqual(job['parent'], stage['id'])
        self.assertIn(job['id'], stage['children'])
        request_ids = [body['request_id'] for body in self.server.workspace_commands
                       if body.get('action') in ('create_workflow', 'save_draft')]
        self.assertEqual(len(request_ids), 2)
        self.assertEqual(len(set(request_ids)), 2)
        self.assertTrue(all(UUID(value).version == 4 for value in request_ids))
        self.browser.call('Page.reload')
        self.wait("document.querySelector('#ees-work-entry')")
        self.open_sidebar()
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelector('#ees-work-designer')")
        if self.browser.evaluate("!!document.querySelector('[data-author-action=list]')"):
            self.click('[data-author-action=list]')
        self.click('[data-author-action="open"][data-id="' + key + '"]')
        self.wait("document.querySelector('[data-author-action=save]')")
        self.assertEqual(self.state(workflow_id=key)['workflow']['draft'], saved['draft'])
        self.screenshot('http-id-native-create-save-reload')

    def test_saved_periodic_draft_preserves_legacy_start_fields_and_schedule_on_edit(self):
        """2026-11-02: the execution-mode tab is removed; stored values remain data."""
        key = self.author(name='합성 실행 방식 제거 검증', jobs=1)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        schedule = {'timezone': 'Asia/Seoul', 'anchor': '2026-10-06T09:00', 'frequency': 'weekly',
                    'interval': 1, 'weekday': 1, 'name_template': '기존 {date} 회차'}
        definition.update(mode='periodic', schedule=deepcopy(schedule))
        root = next(node for node in definition['nodes'].values() if node['type'] == 'p')
        root['inputs'] = [{'id': 'release_date', 'name': '배포일', 'type': 'datetime', 'scope': 'run'}]
        self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=definition)
        self.refresh()
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelectorAll('.ew-author-list>[data-author-action=open]').length === 4")
        self.click('[data-author-action="open"][data-id="' + key + '"]')
        self.wait('window.__eesNativeWorkV1?.captureReference()?.workflow_id === ' + json.dumps(key))
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-author-tabs>button')].map(e=>e.textContent.trim())"),
                         ['업무 내용', '시험해 보기', '판정 단어', '게시 기록'])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ew-author-schedule,[data-author-action=run_mode],[data-author-action=schedule_tools]')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-content-start-inputs')"))
        self.open_procedure_info()
        self.fill('#ew-procedure-info [name=overview_description]', '기존 예약 보존 확인')
        self.click('[data-author-action="save"]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        saved = self.state(workflow_id=key)['workflow']['draft']
        self.assertEqual(saved['mode'], 'periodic')
        self.assertEqual(saved['schedule'], schedule)
        root = next(node for node in saved['nodes'].values() if node['type'] == 'p')
        self.assertEqual([field['name'] for field in root.get('inputs', [])], ['배포일'])
        self.assertFalse(any(body.get('action') in ('schedule_preview', 'schedule_save') for body in self.server.workspace_commands))
        self.screenshot('no-run-mode-content-start-inputs')

    def test_earlier_reservation_is_listed_in_history_and_can_be_stopped_but_not_created(self):
        """Reservations made before 2026-11-02 keep running until stopped in the history tab."""
        key = self.author(name='합성 이전 예약 검증', jobs=1)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        definition.update(mode='periodic', schedule={'timezone': 'Asia/Seoul', 'anchor': '2026-10-06T09:00', 'frequency': 'weekly', 'interval': 1, 'weekday': 1})
        saved = self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=definition)
        self.command('validate_workflow', workflow_id=key, expected_revision=saved['revision'])
        published = self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        reservation = asyncio.run(self.server.workflow.operations.command(self.server.user, {
            'action': 'schedule_save', 'expected_revision': 0, 'request_id': str(uuid4()),
            'schedule': {'workflow_id': key, 'version': published['version'], 'rule': definition['schedule'],
                         'inputs': {}, 'job_ids': [], 'delegated': False}}))['schedule']
        self.refresh()
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelectorAll('.ew-author-list>[data-author-action=open]').length === 4")
        self.click('[data-author-action="open"][data-id="' + key + '"]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=history]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-author-legacy-schedules')"))
        self.click('[data-author-action=tab][data-tab=history]')
        self.wait("document.querySelector('.ew-author-legacy-schedules')")
        self.assertIn('이전에 맡긴 자동 실행', self.text('.ew-author-legacy-schedules'))
        self.assertIn('게시 v' + str(published['version']), self.text('.ew-author-legacy-schedules'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-author-action=schedule_create],[data-author-action=schedule_tools]')"))
        self.screenshot('no-run-mode-history-earlier-reservation')
        self.click('[data-author-action=schedule_disable][data-id="' + reservation['id'] + '"]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('.ew-author-legacy-schedules')")
        schedules = self.operations()['schedules']
        self.assertEqual([item['enabled'] for item in schedules if item['id'] == reservation['id']], [False])
        self.assertEqual(len(schedules), 1)
        self.assertEqual(self.bridge.calls, [])

    def test_read_retry_policy_saved_in_ui_records_failed_and_successful_attempts_separately(self):
        # Retain this historical ID and server/attempt assertions. 12판 hides
        # retry editing, so verify preservation while editing supported fields.
        key = self.author(name='합성 읽기 재조회 UI 검증', jobs=1)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        definition['nodes']['job-0'].update(mode='tool', tool_reference={
            'tool_id': 'jira', 'function': 'jira_dashboard', 'revision': 1,
            'content_hash': 'a' * 64, 'schema_hash': 'b' * 64,
            'config_hash': 'c' * 64, 'environment': 'd' * 64,
        }, read_retry={'count': 2})
        self.command('save_draft', workflow_id=key,
                     expected_revision=workflow['revision'], definition=definition)
        self.refresh()
        self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelector('[data-author-action=open][data-id=\"" + key + "\"]')")
        self.click('[data-author-action="open"][data-id="' + key + '"]')
        self.click('.ew-author-tabs [data-author-action=tab][data-tab=content]')
        self.open_author_job_ui('job-0')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=read_retry_count],[name=read_retry_deadline],[data-author-action=job_section]')"))
        before = deepcopy(self.state(workflow_id=key)['workflow']['draft']['nodes']['job-0'])
        self.fill('#ew-author-node [name=name]', '기존 재조회 설정을 보존한 작업')
        self.click('[data-author-action="save"]')
        self.wait("document.querySelector('[data-author-action=validate]')?.disabled === false")
        observed = self.state(workflow_id=key)['workflow']['draft']['nodes']['job-0']
        self.assertEqual(observed['read_retry'], {'count': 2})
        self.assertEqual(observed['tool_reference'], before['tool_reference'])
        self.click('.ew-procedure-menu>summary')
        self.click('[data-author-action="validate"]')
        self.wait("document.querySelector('.ew-author-validation-row')?.textContent.includes('조회 재시도는 검증된 읽기 작업에만')")
        self.assertEqual(self.text('.ew-author-validation h2'), '내용 확인')
        self.assertIn('실행 전 보완 1', self.text('.ew-author-validation summary'))
        incomplete = self.state(workflow_id=key)['workflow']
        self.assertEqual(len(incomplete['validation']['errors']), 1)
        self.assertIn('job-0: 조회 재시도는 검증된 읽기 작업에만 0~3회, 전체 1~300초',
                      incomplete['validation']['errors'][0])
        self.assertFalse(self.read('[data-author-action=publish]', 'disabled'))
        self.screenshot('integrated-figma-read-retry-publication-blocker')
        corrected = deepcopy(incomplete['draft'])
        corrected['nodes']['job-0']['read_retry']['deadline_seconds'] = 30
        self.command('save_draft', workflow_id=key,
                     expected_revision=incomplete['revision'], definition=corrected)
        self.refresh()
        self.click('[data-author-action=tab][data-tab=content]')
        self.open_author_job_ui('job-0')
        self.fill('#ew-author-node [name=job_guidance]', '기존 정책에 따라 자료를 읽고 확인합니다.')
        # The field click dismisses a restored menu. During the closing
        # animation details.open is still true. Let it settle before saving
        # so the save repaint cannot capture that transient state.
        self.wait("!document.querySelector('.ew-procedure-menu > [data-ees-motion=closing]')")
        self.click('[data-author-action="save"]')
        self.wait("""document.querySelector('[data-author-status]')?.dataset.status === 'saved' &&
            document.querySelector('[data-author-action=validate]')?.disabled === false""")
        saved = self.state(workflow_id=key)['workflow']
        self.assertEqual(saved['draft']['nodes']['job-0']['read_retry'], {'count': 2, 'deadline_seconds': 30})
        self.assertEqual(saved['draft']['nodes']['job-0']['tool_reference'], before['tool_reference'])
        # Returning to this job restores the menu's previous open state.
        # Open only a closed menu; an unconditional summary click closes it.
        if not self.read('.ew-procedure-menu', 'open'):
            self.click('.ew-procedure-menu>summary')
        self.wait("""document.querySelector('.ew-procedure-menu')?.open === true &&
            !document.querySelector('.ew-procedure-menu > [data-ees-motion=opening],.ew-procedure-menu > [data-ees-motion=closing]') &&
            document.querySelector('[data-author-action=validate]')?.getClientRects().length""")
        self.click('[data-author-action="validate"]')
        self.wait("document.querySelector('[data-author-action=publish]')?.disabled === false")
        self.assertEqual(self.state(workflow_id=key)['workflow']['validation']['errors'], [])
        self.publish_from_editor()
        self.wait_for_publication()

        async def invoke(actor, reference, arguments, context):
            await self.bridge.check(actor, reference)
            self.bridge.calls.append({'actor': actor['id'], 'arguments': deepcopy(arguments),
                                      'context': deepcopy(context)})
            if len(self.bridge.calls) == 1:
                return {'status': 'failed', 'transport': 'failed', 'failure_confirmed': True,
                        'completeness': 'unknown', 'error': {'code': 'upstream_error'}}
            return {'status': 'succeeded', 'completeness': 'complete',
                    'data': {'summary': '두 번째 합성 읽기 결과'}}

        self.bridge.invoke = invoke
        run = self.start(key)
        self.click('[data-action="mode"][data-mode="work"]')
        self.open_run(key, run)
        self.click('[data-action="execute"]')
        self.wait("document.querySelector('#ees-work-panel .ew-status[data-status=waiting_confirmation]')")
        result = self.state(run_id=run['id'])['run']
        self.assertEqual(len(self.bridge.calls), 2)
        self.assertEqual([attempt['status'] for attempt in result['attempts']], ['failed', 'succeeded'])
        self.assertEqual(result['jobs']['job-0']['status'], 'waiting_confirmation')
        self.assertEqual(result['jobs']['job-0']['decisions'], [])
        self.assertEqual(result['attempts'][0]['result']['error']['code'], 'upstream_error')
        self.assertEqual(result['definition']['nodes']['job-0']['read_retry'], {'count': 2, 'deadline_seconds': 30})
        directory = self.screenshot('integrated-figma-read-retry-human-boundary')
        (directory / 'integrated-figma-read-retry-roundtrip.json').write_text(json.dumps({
            'scope': 'built Native UI; synthetic Native session and read transport; real SQLite executor',
            'explicit_policy': result['definition']['nodes']['job-0']['read_retry'],
            'attempt_statuses': [attempt['status'] for attempt in result['attempts']],
            'external_transport_calls': len(self.bridge.calls),
            'business_status': result['jobs']['job-0']['status'],
            'human_decisions': result['jobs']['job-0']['decisions'],
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
