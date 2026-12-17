"""Product browser evidence for the API screens.

Workspace 63 is the default. Preserved registration and mapping use the 48/50 draft preview and field connections. The list follows
design mock 17 revision 2. API detail follows mock 26 revision 2 (docs/mockups/ees-work/TASK.md#workspace-product-step1-20261116).
"""
import asyncio
from copy import deepcopy
import json
import os
from pathlib import Path
import tempfile
from unittest.mock import AsyncMock, patch

from confluence_provider import CHILDREN, PAGE, PAGE_ID, confluence_provider
from ees_work_integrated_fixture import IntegratedNativeCase
from test_ees_api_spec_execution import backup_service
import test_ees_work_figma_authoring_native as authoring


class RegisteredApiNativeTests(IntegratedNativeCase):
    authoring_viewport = authoring.FigmaAuthoringNativeTests.authoring_viewport
    open_initialized_author_list = authoring.FigmaAuthoringNativeTests.open_initialized_author_list

    def register_service(self, name):
        return self.phase3_command('api_service_save', service={'name': name})['service']['id']

    def seed_api(self, service, method, url, name, purpose, **options):
        record = dict(service_id=service, name=name, method=method, url=url, purpose=purpose,
                      inputs=[], result_path='', fields=[])
        record.update(options)
        return self.phase3_command('api_save', api=record)['api']

    def capture_state(self, name, selector):
        self.wait('document.querySelector(' + json.dumps(selector) + ')?.checkVisibility()')
        self.wait("""!document.querySelector('[data-ees-motion=closing]') &&
            document.getAnimations().every(a=>!a.pending && a.playState !== 'running' ||
                a.effect.getTiming().iterations === Infinity)""")
        self.browser.evaluate('document.fonts.ready.then(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))')
        report = self.browser.evaluate("""(() => {
          const rect = selector => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const {x, y, width, height} = element.getBoundingClientRect();
            return {x, y, width, height};
          };
          return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
            sidebar:rect('[data-ees-source-sidebar]'), work:rect('[data-ees-work-surface]'),
            chat:rect('[data-ees-chat-surface]'), form:rect('[data-api-catalog]'),
            save:rect('[data-api-action=save]'), title:rect('[data-api-catalog] h2'),
            search:rect('.ew-api-toolbar input[type=search]'), create:rect('[data-api-action=create]'),
            thead:rect('.ew-api-thead'), columns:[...document.querySelectorAll('.ew-api-columns>div')].map(e=>{
              const {x, y, width, height} = e.getBoundingClientRect(); return {x, y, width, height};}),
            mapping:rect('[data-api-mapping]'), foot:rect('.ew-api-foot'),
            preview:rect('.pair-grid50 .preview50'), editor:rect('.pair-grid50 .edit50'),
            fields:['url','name','purpose'].map(name=>rect('[name=api-'+name+']')),
            stage:rect('[data-stage-id=stage]'), jobs:['job-0','job-1'].map(id=>rect('[data-job-id='+id+']')),
            rows:[...document.querySelectorAll('.ew-job-row .ew-job-row-label')].map(e=>e.innerText)};
        })()""")
        report['scene'] = name
        directory = self.screenshot('api-v11-' + name)
        (directory / ('api-v11-' + name + '.json')).write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertEqual(report['viewport'], [1920, 1080])
        self.assertEqual(report['dpr'], 1)
        for region, x, width in (('sidebar', 0, 256), ('work', 256, 1104), ('chat', 1360, 560)):
            self.assertAlmostEqual(report[region]['width'], width, delta=1, msg=region)
            self.assertAlmostEqual(report[region]['x'], x, delta=1, msg=region)
        if name.startswith('tools-'):
            self.assertAlmostEqual(report['form']['x'], 328, delta=1)
            self.assertAlmostEqual(report['form']['width'], 960, delta=1)
        if name in ('tools-create-empty', 'tools-create', 'tools-edit') or name.startswith('task-'):
            # 48/50. The preview and editor share the old outer frame. Leave a
            # genuine gutter and keep the preview readable beside the form.
            editor, preview = report['editor'], report['preview']
            self.assertAlmostEqual(editor['x'], 328, delta=2)
            self.assertGreater(editor['width'], 575)
            self.assertGreater(preview['width'], 305)
            self.assertGreater(preview['x'] - editor['x'] - editor['width'], 24)
            self.assertAlmostEqual(preview['x'] + preview['width'], 1278 if name.startswith('task-') else 1288, delta=2)
            self.assertAlmostEqual(preview['y'], editor['y'], delta=8)
        if name in ('tools-create-empty', 'tools-create'):
            for field, y in zip(report['fields'], (237, 325, 413)):
                self.assertAlmostEqual(field['y'], y, delta=2, msg=name)
                self.assertAlmostEqual(field['height'], 46, delta=2, msg=name)
                self.assertLessEqual(field['x'] + field['width'], editor['x'] + editor['width'] + 1)
        if name == 'tools-list':
            # The count and registration action share the header above the grouped list.
            self.assertIsNone(report['search'])
            self.assertAlmostEqual(report['title']['x'], 328, delta=1)
            self.assertLess(report['title']['y'], 100)
            self.assertAlmostEqual(report['create']['x'] + report['create']['width'], 1288, delta=1)
            self.assertLess(abs(report['create']['y'] + report['create']['height'] / 2 -
                                report['title']['y'] - report['title']['height'] / 2), 2)
            self.assertAlmostEqual(report['thead']['width'], 960, delta=1)
            self.assertGreater(report['thead']['y'], report['create']['y'] + report['create']['height'])
        if name == 'tools-detail':
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ew-api-detail .part>h3')].map(e=>e.innerText)"),
                             ['필요한 값', '조회 결과 예시'])
            self.assertFalse(self.browser.evaluate("document.querySelector('[data-detail-api]').open"))
        if name == 'tools-edit':
            # Follow the call vertically in the left pane while keeping the
            # independent input → operation → example preview on the right.
            request, response = report['columns']
            for column in (request, response):
                self.assertAlmostEqual(column['x'], editor['x'], delta=1)
                self.assertAlmostEqual(column['width'], editor['width'], delta=1)
            self.assertGreaterEqual(response['y'], request['y'] + request['height'])
            url, api_name, purpose = report['fields']
            self.assertAlmostEqual(url['x'], api_name['x'], delta=1)
            self.assertGreater(api_name['y'], url['y'] + url['height'])
            self.assertGreater(purpose['y'], api_name['y'] + api_name['height'])
            self.assertAlmostEqual(purpose['x'], 328, delta=1)
            self.assertAlmostEqual(purpose['width'], editor['width'], delta=1)
            self.assertGreater(report['mapping']['y'], purpose['y'] + purpose['height'])
        if name.startswith('task-'):
            self.assertAlmostEqual(report['stage']['x'], 328, delta=2)
            self.assertAlmostEqual(report['stage']['width'], editor['width'], delta=2)
            self.assertAlmostEqual(report['stage']['y'], 319, delta=2)
            for job in report['jobs']:
                self.assertLessEqual(job['height'], 64)
        if name == 'tools-edit':
            # Save stays below the settings, at the right edge of the form and the bottom edge of the pane.
            self.assertGreater(report['save']['x'], report['form']['x'] + 800)
            self.assertGreater(report['save']['y'], report['mapping']['y'] + report['mapping']['height'] - 1)
            self.assertGreater(report['save']['y'], report['foot']['y'])
            self.assertAlmostEqual(report['foot']['y'] + report['foot']['height'], report['viewport'][1], delta=1)

    def open_catalog(self):
        self.click('[data-action=mode][data-mode=author]')
        self.click('[data-action=tools]')
        self.wait("document.querySelector('[data-api-screen=list] [data-api-action=create]')")

    def test_register_edit_reopen_and_compare_catalog_frames(self):
        backup = self.register_service('사내 백업')
        wiki = self.register_service('사내 위키')
        self.seed_api(backup, 'POST', 'https://backup.example/backups/retries', '실패 백업 재처리',
                      '실패한 백업 작업의 재처리를 요청합니다.')
        self.seed_api(wiki, 'GET', 'https://wiki.example/content/search', '배포 문서 찾기',
                      '공간과 검색어로 사내 위키의 배포 문서를 찾습니다.')
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_catalog()
        self.click('[data-api-action=create]')
        url = '[name=api-url]'
        self.assertEqual(self.read(url, 'value'), '')
        self.assertEqual(self.read('[name=api-name]', 'value'), '')
        self.capture_state('tools-create-empty', '[data-api-screen=create]')
        self.fill(url, 'https://backup.example/backups')
        self.fill('[name=api-name]', '백업 결과 조회')
        # Looking around the map is safe even with a pending registration.
        # A second create action must not replace the existing form.
        graph = "document.querySelector('dialog[data-ees-workspace]>div')?.shadowRoot"
        self.click('[data-ees-graph-open]')
        self.wait(graph + "?.querySelector('[data-space=tools]')")
        self.click('[data-space=tools]', root=graph)
        self.click('.bar .btn.primary', root=graph)
        self.wait(graph + ".querySelector('.notice')?.innerText.includes('저장하거나 취소')")
        self.click('.bar .icon:last-child', root=graph)
        self.wait("!document.querySelector('[data-ees-workspace]')")
        self.assertEqual(self.read('[name=api-name]', 'value'), '백업 결과 조회')
        self.assertEqual(self.read(url, 'value'), 'https://backup.example/backups')
        self.fill('[name=api-purpose]', '백업 작업별 성공 여부와 완료 시각을 확인합니다.')
        self.capture_state('tools-create', '[data-api-screen=create]')
        self.choose('[name=api-service_id]', backup)
        self.click('[data-api-action=save]')
        self.wait("document.querySelector('[data-api-screen=list]') && document.querySelectorAll('[data-api-action=open]').length === 3")
        self.capture_state('tools-list', '[data-api-screen=list]')
        rows = self.browser.evaluate("""[...document.querySelectorAll('[data-api-action=open]')]
          .map(e=>({id:e.dataset.id,text:e.innerText}))""")
        row = next(r for r in rows if '백업 결과 조회' in r['text'])
        self.assertLess(row['text'].index('백업 결과 조회'), row['text'].index('/backups'))
        self.assertEqual(self.text('[data-api-screen=list] h2'), 'API 명세 3개')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-api-screen=list] .ew-api-head')"))
        methods = self.browser.evaluate("""Object.fromEntries([...document.querySelectorAll('.ew-api-row')].map(row => {
          const style = getComputedStyle(row.querySelector('.ew-api-method'));
          return [row.dataset.method, [style.backgroundColor, style.color, getComputedStyle(row).backgroundColor]];}))""")
        # Reading is outlined and a request that changes something is filled; rows carry no tint.
        # The ink is #171b22 since design mock 22 revision 1 (2026-11-26).
        self.assertEqual(methods['GET'], ['rgba(0, 0, 0, 0)', 'rgb(23, 27, 34)', 'rgba(0, 0, 0, 0)'])
        self.assertEqual(methods['POST'], ['rgb(23, 27, 34)', 'rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)'])
        group = '[data-group="' + backup + '"]'
        self.click(group + ' > summary')
        self.wait("!document.querySelector(" + json.dumps(group) + ").open")
        self.assertEqual(self.text('.ew-api-toolbar h2'), 'API 명세 3개')
        self.click(group + ' > summary')
        opener = '[data-api-action=open][data-id="' + row['id'] + '"]'
        self.click(opener)
        self.wait("document.querySelector('[data-api-screen=detail]')?.textContent.includes('연결된 작업이 없습니다.')")
        self.click('[data-detail-api]>summary')
        self.assertEqual(self.text('[data-api-screen=detail] .ew-api-route').split(), ['GET', '사내', '백업', 'https://backup.example/backups'])
        self.click('[data-detail-api]>summary')
        self.assertEqual([line for line in self.text('[data-api-screen=detail] .ew-api-title').split('\n') if line],
                         ['사내 백업', '백업 결과 조회', '백업 작업별 성공 여부와 완료 시각을 확인합니다.'])
        self.capture_state('tools-detail', '[data-api-screen=detail]')
        self.click('[data-api-action=edit]')
        self.assertEqual(self.read('[name=api-service_id]', 'value'), backup)
        self.assertEqual(self.read(url, 'value'), 'https://backup.example/backups')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-api-screen=edit] [data-api-advanced]')"))
        self.assertTrue(self.read('[data-api-action=save]', 'disabled'))
        self.assertTrue(self.read('[data-api-dirty]', 'hidden'))
        self.capture_state('tools-edit', '[data-api-screen=edit]')
        self.fill('[name=api-purpose]', '완료 시각과 처리 상태를 함께 확인합니다.')
        self.assertFalse(self.read('[data-api-action=save]', 'disabled'))
        self.assertFalse(self.read('[data-api-dirty]', 'hidden'))
        self.assertEqual(self.text('[data-api-dirty]'), '저장하지 않은 변경 있음')
        self.click('[data-api-action=save]')
        self.wait("document.querySelector('[data-api-screen=list]')")
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('[data-action=tools]')")
        self.open_catalog()
        self.click(opener)
        self.click('[data-api-action=edit]')
        self.assertEqual(self.read('[name=api-purpose]', 'value'), '완료 시각과 처리 상태를 함께 확인합니다.')

    def test_edit_save_row_stays_at_the_bottom_edge_and_settings_stay_readable_when_narrow(self):
        backup = self.register_service('사내 백업')
        api = self.seed_api(backup, 'GET', 'https://backup.example/backups', '백업 결과 조회',
                            '백업 작업별 성공 여부와 완료 시각을 확인합니다.',
                            inputs=[{'name': 'date', 'in': 'query', 'type': 'string', 'required': True, 'label': '조회 날짜'},
                                    {'name': 'status', 'in': 'query', 'type': 'string', 'required': False, 'label': '작업 상태'}],
                            result_path='items',
                            fields=[{'path': 'job_name', 'type': 'string', 'label': '작업 이름'},
                                    {'path': 'succeeded', 'type': 'boolean', 'label': '성공 여부'},
                                    {'path': 'finished_at', 'type': 'string', 'label': '완료 시각'}],
                            example={'items': [{'job_name': 'EMS 운영 DB 백업', 'succeeded': True, 'finished_at': '2026-11-05 02:14'}]})
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_catalog()
        self.click('[data-api-action=open][data-id="' + api['id'] + '"]')
        self.click('[data-api-action=edit]')
        self.wait("document.querySelector('[data-api-screen=edit] [data-api-mapping]')")

        def measure():
            return self.browser.evaluate("""(() => {
              const box = e => { const {x, y, width, height, right, bottom} = e.getBoundingClientRect(); return {x, y, width, height, right, bottom}; };
              const area = box(document.querySelector('#ees-work-designer > .ew-author-scroll'));
              const catalog = document.querySelector('[data-api-catalog]');
              return {columns:[...document.querySelectorAll('[data-api-mapping]>div')].map(box), area, catalog:box(catalog),
                foot:box(document.querySelector('.ew-api-foot')),
                preview:box(document.querySelector('.preview50')),
                form:box(document.querySelector('.edit50')),
                controls:[...document.querySelectorAll('.ew-api-map :is(input,select)')].map(e => e.getBoundingClientRect().width),
                titles:[...document.querySelectorAll('.ew-api-map-head')].every(e => e.checkVisibility()),
                names:[...document.querySelectorAll('.ew-api-map label>span')].map(e => {
                  const {width, height, bottom} = e.getBoundingClientRect();
                  return {text:e.textContent, shown:width > 8 && height > 8, above:bottom <= e.parentElement.querySelector('input,select').getBoundingClientRect().y + 1};
                }),
                overflow:document.documentElement.scrollWidth > innerWidth ||
                  [...catalog.querySelectorAll('*')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > area.right + 1)};
            })()""")

        wide = measure()
        self.assertGreaterEqual(wide['columns'][1]['y'], wide['columns'][0]['bottom'])
        self.assertGreater(wide['preview']['x'], wide['form']['right'] + 24)
        self.assertAlmostEqual(wide['preview']['y'], wide['form']['y'], delta=8)
        self.assertGreaterEqual(min(wide['controls']), 56)
        self.assertIn('EMS 운영 DB 백업', self.text('.preview-content50'))
        # The form can be longer than the work area. The action row is pinned.
        self.assertAlmostEqual(wide['foot']['bottom'], wide['area']['bottom'], delta=1)
        self.assertFalse(wide['overflow'])
        # Column titles name the controls here, so the controls' own names are for assistive technology only.
        self.assertTrue(wide['titles'])
        self.assertEqual(len(wide['names']), 19)
        self.assertFalse(any(name['shown'] for name in wide['names']), wide['names'])
        for width, height, overlay in ((1366, 768, False), (480, 800, True)):
            with self.subTest(width=width):
                self.authoring_viewport(width, height, overlay=overlay)
                self.wait("document.querySelector('[data-api-screen=edit] [data-api-mapping]')?.checkVisibility()")
                narrow = measure()
                # Six controls on a parameter line do not fit beside the result settings here: the columns stack.
                self.assertGreater(narrow['columns'][1]['y'], narrow['columns'][0]['bottom'] - 1, narrow['columns'])
                self.assertGreaterEqual(min(narrow['controls']), 56, narrow['controls'])
                self.assertGreater(narrow['preview']['y'], narrow['form']['bottom'])
                self.assertFalse(narrow['overflow'])
                # Every control is named on screen: by the column titles, or by its own name once the lines wrap.
                self.assertEqual(narrow['titles'], width == 1366)
                for name in narrow['names']:
                    self.assertTrue(name['text'].strip())
                    self.assertEqual(name['shown'], width == 480, name)
                    if width == 480:
                        self.assertTrue(name['above'], name)
                # The settings are longer than the work area; the save row stays flush with its bottom edge.
                self.assertGreater(narrow['catalog']['bottom'], narrow['area']['bottom'])
                self.assertAlmostEqual(narrow['foot']['bottom'], narrow['area']['bottom'], delta=1)

        # A refused save is reported with the save row, in view without scrolling the long settings.
        self.fill('[name=api-url]', 'not a url')
        self.click('[data-api-action=save]')
        self.wait("document.querySelector('[data-api-screen=edit] .ew-api-error')")
        refused = self.browser.evaluate("""(() => {
          const box = e => { const {y, bottom} = e.getBoundingClientRect(); return {y, bottom}; };
          return {error:box(document.querySelector('[data-api-screen=edit] .ew-api-error')),
            foot:box(document.querySelector('.ew-api-foot')), area:box(document.querySelector('#ees-work-designer > .ew-author-scroll'))};
        })()""")
        self.assertGreater(refused['error']['y'], refused['area']['y'], refused)
        self.assertLessEqual(refused['error']['bottom'], refused['foot']['y'] + 1, refused)
        self.assertAlmostEqual(refused['foot']['bottom'], refused['area']['bottom'], delta=1, msg=refused)

    def test_wide_work_area_keeps_the_api_list_beside_the_opened_api(self):
        """From 1264px of work area the API list stays beside the opened API; narrower, the API replaces the list."""
        backup = self.register_service('사내 백업')
        retry = self.seed_api(backup, 'POST', 'https://backup.example/backups/retries', '실패 백업 재처리',
                              '실패한 백업 작업의 재처리를 요청합니다.')
        purpose = '백업 작업별 성공 여부와 완료 시각을 확인합니다.'
        api = self.seed_api(backup, 'GET', 'https://backup.example/backups', '백업 결과 조회', purpose,
                            inputs=[{'name': 'date', 'in': 'query', 'type': 'string', 'required': True, 'label': '조회 날짜'}],
                            result_path='items', fields=[{'path': 'job_name', 'type': 'string', 'label': '작업 이름'}])
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_catalog()
        row = '[data-api-action=open][data-id="%s"]'
        chat = "document.querySelector('[data-ees-source-shell]').dataset.eesChatState"
        split = "document.querySelector('[data-api-catalog]')?.dataset.apiSplit"
        width = "document.querySelector('#ees-work-authoring-panel').getBoundingClientRect().width"

        def layout():
            return self.browser.evaluate("""(() => {
              const box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width}; };
              const pane = document.querySelector('.ew-api-pane'), main = document.querySelector('.ew-api-main');
              const area = document.querySelector('#ees-work-authoring-panel').getBoundingClientRect();
              return {pane:box(pane), main:box(main), foot:box(document.querySelector('.ew-api-foot')),
                current:[...document.querySelectorAll('.ew-api-row[aria-current=true] strong')].map(e => e.textContent),
                rows:pane ? pane.querySelectorAll('.ew-api-row').length : 0,
                address:!!pane?.querySelector('.ew-api-path')?.checkVisibility(),
                toList:!!document.querySelector('[data-api-catalog] [data-api-action=list]')?.checkVisibility(),
                title:(main || document.querySelector('[data-api-catalog]')).querySelector('.ew-api-head h2')?.textContent || '',
                overflow:document.documentElement.scrollWidth > innerWidth ||
                  [...document.querySelectorAll('[data-api-catalog] *')].some(e => e.getClientRects().length && e.getBoundingClientRect().right > area.right + 1)};
            })()""")

        # With the chat docked the work area is 1104px: the API replaces the list and links back to it.
        self.click(row % api['id'])
        self.wait("document.querySelector('[data-api-screen=detail]')?.textContent.includes('연결된 작업이 없습니다.')")
        single = layout()
        self.assertEqual((self.browser.evaluate(split), single['pane'], single['toList'], single['title']),
                         ('false', None, True, '백업 결과 조회'), single)
        # Closing the chat widens it to 1664px: the same API stays open and the list appears beside it.
        self.click('[data-ees-chat-close]')
        self.wait(chat + " === 'closed' && " + width + " === 1664 && " + split + " === 'true'")
        beside = layout()
        self.assertEqual((beside['pane']['x'], beside['pane']['width'], beside['main']['x'], beside['main']['right']),
                         (256, 420, 676, 1920), beside)
        self.assertEqual((beside['current'], beside['rows'], beside['title']), (['백업 결과 조회'], 2, '백업 결과 조회'), beside)
        # The 420px list shows the method and the name; the opened API is marked, so no link back to the list is needed.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-api-pane input[type=search]')"))
        self.assertFalse(beside['address'] or beside['toList'] or beside['overflow'], beside)
        self.screenshot('ws3-ws4-wide')

        self.click('[data-api-action=edit]')
        self.wait("document.querySelector('[data-api-screen=edit][data-api-split=true] [data-api-mapping]')")
        self.wait("document.activeElement?.matches('.ew-api-main .ew-api-head h2')")
        editing = layout()
        self.assertAlmostEqual(editing['foot']['bottom'], editing['main']['bottom'], delta=1, msg=editing)
        self.assertGreaterEqual(editing['foot']['x'], editing['main']['x'])
        self.assertFalse(editing['overflow'], editing)
        self.screenshot('ws3-ws5-wide')

        # Another row is a way out of the editor, so unsaved changes are confirmed first, as with Cancel.
        changed = '완료 시각과 처리 상태를 함께 확인합니다.'
        self.fill('[name=api-purpose]', changed)
        self.click(row % retry['id'])
        self.wait("document.activeElement?.matches('.ew-api-main [data-api-action=stay]')")
        self.assertEqual(self.read('[data-api-catalog]', 'dataset.apiScreen'), 'edit')
        self.click('[data-api-action=stay]')
        self.wait("document.querySelector('[name=api-purpose]')?.value === " + json.dumps(changed))
        # What was typed and the place the editor was scrolled to survive the list leaving and returning
        # as the chat opens and closes. A short window makes the settings longer than the work area.
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 600, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait("innerHeight === 600 && document.querySelector('.ew-api-main').scrollHeight > document.querySelector('.ew-api-main').clientHeight + 140")
        self.browser.evaluate("document.querySelector('.ew-api-main').scrollTop = 140")
        self.click('[data-ees-chat-toggle]')
        self.wait(chat + " === 'docked' && " + width + " === 1104 && " + split + " === 'false'")
        self.assertEqual((self.read('[name=api-purpose]', 'value'), layout()['pane']), (changed, None))
        self.assertEqual(self.read('#ees-work-designer > .ew-author-scroll', 'scrollTop'), 140)
        self.click('[data-ees-chat-close]')
        self.wait(chat + " === 'closed' && " + width + " === 1664 && " + split + " === 'true'")
        self.assertEqual((self.read('[name=api-purpose]', 'value'), self.read('.ew-api-main', 'scrollTop')), (changed, 140))
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerHeight === 1080')
        self.click(row % retry['id'])
        self.wait("document.querySelector('.ew-api-main [data-api-action=discard]')")
        self.click('[data-api-action=discard]')
        self.wait("document.querySelector('[data-api-screen=detail] .ew-api-main .ew-api-head h2')?.textContent === '실패 백업 재처리'")
        self.assertEqual(layout()['current'], ['실패 백업 재처리'])
        # The opened row keeps keyboard focus, so the next row is one key away.
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('.ew-api-pane .ew-api-row[aria-current=true]')"))
        apis = asyncio.run(self.server.workflow.api_catalog.state(self.server.user))['apis']
        self.assertEqual(next(item for item in apis if item['id'] == api['id'])['purpose'], purpose)
        # The inline row leaves the selected API visible in the other pane.
        self.click('.ew-api-pane [data-api-action=service-new]')
        self.wait("document.activeElement?.matches('.ew-api-pane [name=api-service_edit]')")
        self.assertEqual(self.text('.ew-api-main .ew-api-head h2'), '실패 백업 재처리')
        self.key('Escape', 27)
        self.wait("document.activeElement?.matches('.ew-api-pane [data-api-action=service-new]')")
        self.wait("document.querySelector('[data-api-screen=detail][data-api-split=true] .ew-api-main .ew-api-head h2')?.textContent === '실패 백업 재처리'")

        self.click('.ew-api-pane [data-api-action=service-edit][data-id="' + backup + '"]')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-api-action=service-delete]')"))
        self.fill('[name=api-service_edit]', '백업 서비스')
        self.click('[data-api-action=service-save]')
        self.wait("document.querySelector('.ew-api-main .ew-api-route')?.textContent.includes('백업 서비스')")
        catalog = asyncio.run(self.server.workflow.api_catalog.state(self.server.user))
        self.assertEqual({(item['id'], item['service_id']) for item in catalog['apis']},
                         {(api['id'], backup), (retry['id'], backup)})

    def test_open_workflow_connect_apis_and_persist_handoff(self):
        service = self.register_service('EMS 설비 이력')
        reader = self.seed_api(service, 'GET', 'https://ems.example/equipment/{equipmentId}/alarms',
            '설비 알람 조회', '설비에서 발생한 알람을 조회합니다.',
            inputs=[dict(name='equipmentId', label='설비 번호', required=True, type='string', **{'in':'path'})],
            fields=[dict(path='code', label='알람 코드', type='string'), dict(path='state', label='알람 상태', type='string')],
            example=[{'code':'F101','state':'점검 필요'}, {'code':'F205','state':'정지'}])
        writer = self.seed_api(service, 'POST', 'https://ems.example/equipment/{equipmentId}/alarms',
            '알람 확인 등록', '확인한 알람을 등록합니다.',
            inputs=[dict(name='equipmentId', label='설비 번호', required=True, type='string', **{'in':'path'}),
                    dict(name='code', label='알람 코드', required=True, type='string', **{'in':'body'})],
            fields=[dict(path='receipt', label='접수 번호', type='string')], example={'receipt':'ACK-104'})
        key = self.author(name='설비 알람 처리')
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        nodes = definition['nodes']
        nodes['stage']['name'] = '설비 알람 점검'
        nodes['job-0'].update(name='설비 알람 조회', mode='tool')
        nodes['job-1'].update(name='알람 확인 등록', mode='tool')
        self.command('save_draft', expected_revision=workflow['revision'], workflow_id=key, definition=definition)
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_initialized_author_list()
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.click('[data-author-action=tab][data-tab=content]')
        first = '[data-job-id=job-0] [data-author-action=job_api_setup]'
        if not self.read(first, 'isConnected'):
            self.click('[data-author-action=stage_toggle][data-id=stage]')
        self.capture_state('task-connection', first)
        self.assertFalse(self.read('[data-api-job-binding]', 'isConnected'))
        for job, op in (('job-0', reader), ('job-1', writer)):
            self.click('[data-job-id="' + job + '"] [data-author-action=job_api_setup]')
            self.assertTrue(self.read('#ees-work-dialog[open] [data-dialog-confirm]', 'disabled'))
            self.click('[data-api-candidate="' + op['id'] + '"]')
            self.assertFalse(self.read('#ees-work-dialog[open] [data-api-choices]', 'checkVisibility()'))
            self.assertEqual(self.text('[data-api-config] .tool47 strong'), op['name'])
            self.choose('[data-api-source="equipmentId"]', 'constant')
            self.fill('[data-api-value="equipmentId"]', 'EQ-100')
            if job == 'job-1':
                self.choose('[data-api-source="code"]', 'result')
                self.click('#ees-work-dialog [data-dialog-confirm]')
                self.assertTrue(self.browser.evaluate("document.activeElement.matches('[data-api-result=code]')"))
                self.assertIn('앞 작업', self.text('[data-api-picker-error]'))
                self.assertEqual(self.read('[data-api-value="equipmentId"]', 'value'), 'EQ-100')
                self.choose('[data-api-result="code"]', '["job-0","code"]')
                self.assertIn('설비 알람 조회 · 알람 코드', self.read('[data-api-result=code]', 'selectedOptions[0].textContent'))
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog[open]')")
        # Both directions describe the same output → input without exposing literal values in the board.
        # The tool cards can scroll the last focused job into view. Compare the same scroll origin.
        self.browser.evaluate("document.querySelector('[data-stage-id=stage]').closest('.ew-author-scroll').scrollTop = 0")
        self.capture_state('task-mapped', '[data-job-id=job-1] .ew-job-from')
        self.click('[data-author-action=preview_job][data-id=job-0]')
        self.assertEqual(self.read('.preview50 .preview-sample50 tbody', 'rows.length'), 2)
        self.assertIn('F101', self.text('.preview-content50'))
        self.assertIn('F205', self.text('.preview-content50'))
        self.assertNotIn('EQ-100', self.text('.preview-content50'))
        self.click('.stepper50 button:last-child')
        self.assertIn('알람 확인 등록', self.text('.preview-content50'))
        self.assertEqual(self.read('[data-author-action=preview_job][data-id=job-1]', 'ariaPressed'), 'true')
        initial = self.read('.pair-grid50 .edit50', 'offsetWidth')
        self.click('.pair-grid50 .preview50 summary')
        self.assertGreater(self.read('.pair-grid50 .edit50', 'offsetWidth'), initial + 180)
        self.click('.pair-grid50 .preview50 summary')
        self.assertEqual(self.read('.pair-grid50 .edit50', 'offsetWidth'), initial)
        self.assertFalse(self.read('[data-api-job-binding]', 'isConnected'))
        self.assertFalse(self.read('.ew-job-row [data-author-action=job_api_setup]', 'isConnected'))
        self.assertEqual(self.text('[data-job-id=job-1] .ew-job-from'), '앞 작업 ‘설비 알람 조회’ 결과 사용')
        board = '[data-flow-job47=job-0]'
        self.assertNotIn('EQ-100', self.text(board))
        self.assertIn('알람 확인 등록', self.text(board + ' [data-to47=job-1][data-path47=code][data-input47=code]'))
        self.assertIn('설비 알람 조회', self.text('[data-flow-job47=job-1] [data-from47=job-0][data-path47=code][data-input47=code]'))
        self.click(board + ' [data-field47=code]')
        self.assertTrue(self.read(board + ' [data-field47=code]', 'checked'))
        self.assertIn('알람 확인 등록', self.text(board + ' [role=alert]'))
        # The full editor must also prevent removing a referenced output or changing to a tool without it.
        self.click(board + ' [data-author-action=job_api_setup]')
        self.assertEqual(self.read('[data-api-value=equipmentId]', 'value'), 'EQ-100')
        self.assertIn('알람 확인 등록', self.text('[data-api-config] .send47'))
        self.click('[data-api-output=code]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.assertTrue(self.browser.evaluate("document.activeElement.matches('[data-api-output=code]')"))
        self.assertIn('알람 확인 등록', self.text('[data-api-picker-error]'))
        self.click('[data-api-output=code]')
        self.click('[data-api-change]')
        self.click('[data-api-candidate="' + writer['id'] + '"]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.assertTrue(self.read('#ees-work-dialog[open] [data-api-change]', 'checkVisibility()'))
        self.assertIn('알람 코드', self.text('[data-api-picker-error]'))
        self.click('#ees-work-dialog [data-dialog-cancel]')
        self.wait("!document.querySelector('#ees-work-dialog[open]')")
        self.assertTrue(self.read(board + ' [data-field47=code]', 'checked'))
        self.assertEqual(self.text(board + ' .tool47 strong'), '설비 알람 조회')
        self.click('[data-author-action=node][data-id=job-0]')
        self.wait("document.querySelector('.ew-tool-card .ew-tool-card-io')?.checkVisibility()")
        self.assertIn('EQ-100', self.text('.ew-tool-card-io'))
        self.assertFalse(self.read('.ew-tool-card [data-author-action=job_api_example]', 'checkVisibility()'))
        self.click('.ew-tool-card>details>summary')
        self.click('.ew-tool-card [data-author-action=job_api_example]')
        self.wait("document.querySelector('#ees-work-dialog[open] .ew-api-result-example')?.textContent.includes('F101')")
        self.key('Escape', 27)
        self.wait("!document.querySelector('#ees-work-dialog[open]')")
        self.click('.ew-job-detail-header [data-author-action=node]')
        self.wait("document.querySelector('[data-job-id=job-1] .ew-job-from')?.checkVisibility()")
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        saved = self.state(workflow_id=key)['workflow']['draft']['nodes']
        self.assertEqual(saved['job-0']['api_binding']['operation_id'], reader['id'])
        self.assertEqual(saved['job-0']['api_binding']['outputs'], ['code', 'state'])
        self.assertEqual(saved['job-1']['api_binding']['operation_id'], writer['id'])
        source = saved['job-1']['api_binding']['inputs']['code']['result']
        self.assertEqual(source, {'job_id':'job-0', 'field':'code', 'confirmed':True})

    def test_registered_query_reaches_service_and_result_reopens_from_records(self):
        http = self.enterContext(backup_service())
        url = f'http://127.0.0.1:{http.server_port}'
        service = self.register_service('실행 검증')
        self.enterContext(patch.dict(os.environ, {'EES_WORK_API_SERVICES':json.dumps({service:{'base_url':url}})}))
        key = self.author(name='백업 확인', jobs=1)
        saved = self.state(workflow_id=key)['workflow']
        definition = deepcopy(saved['draft'])
        definition['nodes']['job-0'].update(name='백업 확인 작업', mode='tool')
        self.command('save_draft', workflow_id=key, expected_revision=saved['revision'], definition=definition)
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_catalog()
        self.click('[data-api-action=create]')
        self.fill('[name=api-name]', '백업 결과 조회')
        self.fill('[name=api-purpose]', '백업 서비스 응답의 이름을 확인합니다.')
        self.fill('[name=api-url]', url + '/backups')
        self.choose('[name=api-service_id]', service)
        self.click('[data-api-advanced] > summary')
        self.fill('[name=api-result_path]', 'backup.entries')
        self.click('[data-api-action=add-field]')
        self.fill('[name=api-fields-0-path]', 'label')
        self.fill('[name=api-fields-0-label]', '백업 이름')
        self.click('[data-api-action=save]')
        self.wait("document.querySelector('[data-api-screen=list] [data-api-action=open]')")
        api = self.read('[data-api-action=open]', 'dataset.id')
        self.click('[data-action=procedures]')
        self.click('[data-author-action=open][data-id="' + key + '"]')
        self.click('[data-author-action=tab][data-tab=content]')
        link = '[data-job-id=job-0] [data-author-action=job_api_setup]'
        if not self.read(link, 'isConnected'):
            self.click('[data-author-action=stage_toggle][data-id=stage]')
        self.click(link)
        self.click('[data-api-candidate="' + api + '"]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("document.querySelector('[data-job-id=job-0]') && !document.querySelector('[data-job-id=job-0] [data-author-action=job_api_setup]')")
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        current = self.state(workflow_id=key)['workflow']
        self.assertEqual(current['draft']['nodes']['job-0']['api_binding']['operation_id'], api)
        # Use the same workspace commands as the publication and new-run forms.
        self.command('publish_workflow', workflow_id=key, expected_revision=current['revision'])
        run = self.start(key)
        self.refresh()
        self.click('[data-action=mode][data-mode=work]')
        self.open_run(key, run)
        self.assertEqual(http.requests, [])
        self.click('[data-action=execute]')
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes('nightly-ok')")
        self.assertIn('백업 이름', self.text('.ew-api-table'))
        self.assertEqual(http.requests, [('/backups', {})])
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-panel')")
        self.click('[data-action=mode][data-mode=work]')
        self.open_run(key, run)
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes('nightly-ok')")
        self.assertEqual(len(self.state(run_id=run['id'])['run']['attempts']), 1)
        self.assertEqual(http.requests, [('/backups', {})])

    def test_manage_service_and_import_selected_openapi_operation(self):
        self.click('[data-action=mode][data-mode=author]')
        self.open_workspace_assets()
        self.click('[data-action=tools]')
        add = '.ew-api-groups > [data-api-action=service-new]:last-child'
        name_input = '[name=api-service_edit]'
        self.wait("document.querySelector('.ew-api-groups > [data-api-action=service-new]:last-child')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-api-toolbar [data-api-action=service-new], [data-api-action=services]')"))
        self.click(add)
        self.wait("document.activeElement?.matches('[name=api-service_edit]')")
        self.key('Enter', 13)
        self.wait("document.querySelector('.service-form [role=alert]')?.textContent.includes('서비스 이름')")
        self.fill(name_input, '설비 이력')
        self.click(name_input)
        self.key('Enter', 13)
        self.wait("document.activeElement?.ariaLabel === '설비 이력 이름 변경' && !document.querySelector('.service-form')")
        rename = '[data-api-action=service-edit][aria-label="설비 이력 이름 변경"]'
        service_id = self.read(rename, 'dataset.id')
        self.assertIn('0개', self.text('.empty-service'))
        self.click(add)
        self.fill(name_input, '설비 이력')
        self.click('[data-api-action=service-save]')
        self.wait("document.querySelector('.service-form [role=alert]')?.textContent.includes('같은 이름')")
        self.assertEqual(self.read(name_input, 'value'), '설비 이력')
        self.click(name_input)
        self.key('Escape', 27)
        self.wait("document.activeElement?.matches('[data-api-action=service-new]')")
        self.click(rename)
        # An empty service has a textual delete action; the small parameter-row × style would wrap every syllable.
        self.assertGreater(self.read('[data-api-action=service-delete]', 'offsetWidth'), 40)
        self.assertLessEqual(self.read('[data-api-action=service-delete]', 'offsetHeight'), 40)
        self.fill(name_input,'현장 설비')
        self.click('[data-api-action=service-save]')
        self.wait("document.activeElement?.ariaLabel === '현장 설비 이름 변경'")
        self.assertEqual(self.read('[aria-label="현장 설비 이름 변경"]','dataset.id'), service_id)
        self.click('[data-api-action=create]')
        self.click('[data-api-action=import]')
        self.click('[data-api-action=import-example]')
        self.wait("document.querySelectorAll('[data-op-index]').length===2")
        self.click('[data-op-index="0"]')
        self.click('[data-api-action=import-confirm]')
        self.wait("document.querySelector('[data-api-screen=list] [data-api-action=open]')")
        apis = asyncio.run(self.server.workflow.api_catalog.state(self.server.user))['apis']
        self.assertEqual(len(apis),1)
        self.click('[data-api-action=open]')
        self.wait("document.querySelector('[data-api-screen=detail]')?.textContent.includes('연결된 작업이 없습니다.')")
        self.assertIn(apis[0]['name'],self.text('[data-api-screen=detail]'))
        self.assertIn('필요한 값',self.text('[data-api-screen=detail]'))
        self.click('[data-detail-api]>summary')
        self.assertIn('요청 파라미터',self.text('[data-api-screen=detail]'))

    def test_confluence_readonly_import_mapping_and_execution(self):
        """Exercise the shipped content/children contract over authenticated loopback HTTPS."""
        directory = self.enterContext(tempfile.TemporaryDirectory())
        upstream = self.enterContext(confluence_provider(directory))
        self.enterContext(patch.dict(os.environ, {'SSL_CERT_FILE':upstream.ca,
            'EES_CONFLUENCE_AUTHORIZATION':upstream.bearer,
            'EES_WORK_API_SERVICES':json.dumps({'confluence': {'base_url':upstream.base_url, 'credential_headers':{'Authorization':'EES_CONFLUENCE_AUTHORIZATION'}}})}))
        spec = json.loads((Path(__file__).resolve().parents[1] / 'examples/confluence/confluence-readonly.openapi.json').read_text(encoding='utf-8'))
        spec['servers'][0]['url'] = upstream.base_url
        key = self.author(name='Confluence 점검 문서 확인', jobs=2, start_fields=[
            {'id':'legacy-note','name':'이전 시작 메모','type':'text','scope':'run','required':True}])
        base = self.state(workflow_id=key)['workflow']
        definition = deepcopy(base['draft'])
        names = ['기준 문서 확인','하위 문서 목록 조회']
        for i, name in enumerate(names):
            definition['nodes']['job-'+str(i)].update(name=name, mode='tool')
        self.command('save_draft', workflow_id=key, expected_revision=base['revision'], definition=definition)
        self.authoring_viewport(1920,1080,overlay=False)
        self.open_catalog()
        self.click('[data-api-action=create]')
        self.click('[data-api-action=import]')
        self.click('[data-import-more] > summary')
        self.fill('[name=api-import_text]', json.dumps(spec,ensure_ascii=False))
        self.click('[data-api-action=import-text]')
        self.wait("document.querySelectorAll('[data-op-index]').length === 2")
        for i in range(2):
            self.click(f'[data-op-index="{i}"]')
        self.click('[data-api-action=import-confirm]')
        self.wait("document.querySelectorAll('[data-api-screen=list] [data-api-action=open]').length === 2")
        rows = self.browser.evaluate("[...document.querySelectorAll('[data-api-action=open]')].map(n=>({id:n.dataset.id,name:n.innerText}))")
        ids = [next(row['id'] for row in rows if name in row['name']) for name in names]
        self.click('[data-action=procedures]')
        self.click('[data-author-action=open][data-id="'+key+'"]')
        self.click('[data-author-action=tab][data-tab=content]')
        if not self.read('[data-job-id=job-0] [data-author-action=job_api_setup]', 'isConnected'):
            self.click('[data-author-action=stage_toggle][data-id=stage]')
        for i, id_ in enumerate(ids):
            self.click(f'[data-job-id=job-{i}] [data-author-action=job_api_setup]')
            self.click(f'[data-api-candidate="{id_}"]')
            if i == 0:
                self.choose('[data-api-source="id"]','input')
            else:
                self.choose('[data-api-source="id"]','result')
                self.choose('[data-api-result="id"]','["job-0","id"]')
                self.choose('[data-api-source="limit"]','constant')
                self.fill('[data-api-value="limit"]','5')
            self.click('#ees-work-dialog [data-dialog-confirm]')
            self.wait("!document.querySelector('#ees-work-dialog[open]')")
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.dirty === 'false'")
        saved = self.state(workflow_id=key)['workflow']
        jobs = saved['draft']['nodes']
        input_id = jobs['job-0']['api_binding']['inputs']['id']['input']
        self.assertEqual(jobs['job-1']['api_binding']['inputs']['id']['result']['field'],'id')
        self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        self.refresh()
        self.click('[data-action=mode][data-mode=work]')
        self.click('[data-action=workflow][data-workflow-id="' + key + '"]')
        self.click('[data-action=overview_start]')
        self.wait("window.__eesNativeWorkV1.captureReference()?.run_id && !document.querySelector('#ees-work-dialog[open]')")
        run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
        run = self.state(run_id=run_id)['run']
        self.assertEqual(run['inputs'], {})
        self.assertEqual(upstream.records, [])
        self.check_confluence_results(key, run, 'job-0', 'job-1', upstream, 'confluence', input_id)

    def test_upgrade_shows_only_shipped_confluence_guide_and_starts_it_from_operations(self):
        """Exercise the operator's first run from an existing installation with old assets."""
        old_workflow = self.author(name='전환 전 업무', jobs=1)
        old_service = self.register_service('전환 전 서비스')
        self.seed_api(old_service, 'GET', 'https://previous.example/check', '전환 전 조회', '이전 목록 점검')
        directory = self.enterContext(tempfile.TemporaryDirectory())
        upstream = self.enterContext(confluence_provider(directory))
        actor = self.server.user['id']
        config = {'confluence-readonly-pilot': {'base_url': upstream.base_url + '/content',
                  'actor_ids': [actor], 'user_credential_headers': {actor: {'Authorization': 'EES_GUIDE_TEST_AUTH'}}}}
        self.enterContext(patch.dict(os.environ, {'SSL_CERT_FILE': upstream.ca,
            'EES_GUIDE_TEST_AUTH': upstream.bearer, 'EES_WORK_API_SERVICES': json.dumps(config)}))
        self.server.workflow = self.backend.WorkflowService(Path(self.temporary.name) / 'work.sqlite3',
            self.users.get, self.server.chats.get, native_bridge=self.bridge, confluence_guide=True)
        self.backend._service = self.server.workflow
        self.authoring_viewport(1920, 1080, overlay=False)
        self.refresh()
        self.open_catalog()
        api_names = self.browser.evaluate("[...document.querySelectorAll('[data-api-screen=list] .ew-api-row strong')].map(e=>e.textContent)")
        self.assertCountEqual(api_names, ['기준 문서 확인', '하위 문서 목록 조회'])
        retired = ('[data-api-action=legacy],.ew-draft-list,.ew-draft-legacy,'
                   '[data-author-action=tool_create],[data-author-action=draft_new],'
                   '[data-author-action=draft_import],[data-author-action=job_tool_setup]')
        self.assertFalse(self.browser.evaluate('!!document.querySelector(' + json.dumps(retired) + ')'))
        self.click('[data-api-action=create]')
        self.wait("document.querySelector('[name=api-url]')?.checkVisibility()")
        self.assertFalse(self.browser.evaluate('!!document.querySelector(' + json.dumps(retired) + ')'))
        self.click('[data-api-action=cancel]')
        self.wait("document.querySelector('[data-api-screen=list]')")
        # Simulate a stale/partial API response on a previously selected Tools tab.
        # The old server included admin data and had neither guide nor API catalog.
        # Loading failures must offer a retry instead of changing editor type.
        current_workspace = self.server.workflow.workspace_state
        async def stale_workspace(*args, **kwargs):
            payload = await current_workspace(*args, **kwargs)
            payload.pop('confluence_guide', None)
            return payload
        async def stale_operations(*_args, **_kwargs):
            return {'ok': True, 'tool_draft_phase': 3,
                    'tool_drafts': [{'id':'old-tool','name':'전환 전 코드 도구'}],
                    'shared_tools': [], 'all_tools': []}
        with (patch.object(self.server.workflow, 'workspace_state', stale_workspace),
              patch.object(self.server.workflow.operations, 'state', stale_operations)):
            self.refresh()
            self.wait("document.querySelector('#ees-work-designer [data-action=refresh]')?.checkVisibility()")
            self.assertFalse(self.browser.evaluate('!!document.querySelector(' + json.dumps(retired) + ')'))
            panel = self.text('#ees-work-designer')
            for label in ('기존 도구 관리','이전 방식 도구','기존 도구에서 가져오기','전환 전 코드 도구'):
                self.assertNotIn(label, panel)
        # The guide catalog has an independent read, including on retry after
        # an incomplete catalog response. Other integrations can stay offline.
        with patch.object(self.server.workflow.operations, 'state', new_callable=AsyncMock) as operations:
            operations.return_value = {'ok': False, 'error': {'code':'unavailable','message':'운영 상태 조회 실패'}}
            with patch.object(self.server.workflow.api_catalog, 'state', new_callable=AsyncMock,
                              return_value={'services': []}) as catalog:
                self.click('#ees-work-designer [data-action=refresh]')
                self.wait("document.querySelector('#ees-work-designer [data-action=refresh]')?.checkVisibility()")
                self.refresh()
                catalog.assert_awaited()
            self.click('#ees-work-designer [data-action=refresh]')
            self.wait("document.querySelector('[data-api-action=open][data-id=guide-confluence-page]')")
            self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-api-screen=list] .ew-api-row').length"), 2)
            operations.assert_not_awaited()
        self.click('[data-api-action=open][data-id=guide-confluence-page]')
        self.click('[data-detail-api]>summary')
        # A path is shown with its service; the route keeps the base-address wording as its description.
        self.assertEqual(self.text('[data-api-screen=detail] .ew-api-route').split()[-1], '/{id}')
        self.assertEqual(self.read('[data-api-screen=detail] .ew-api-route', 'title'), '서비스 기본 주소 + /{id}')
        self.click('[data-api-action=list]')
        self.click('[data-api-action=open][data-id=guide-confluence-children]')
        self.wait("document.querySelector('[data-detail-uses] .count')?.textContent === '1개'")
        self.assertEqual(self.text('.sections .part .ew-api-table tbody tr').split(), ['일상','점검표','(예시)','23456','페이지'])
        self.assertFalse(self.browser.evaluate("document.querySelector('[data-detail-api]').open"))
        self.click('[data-detail-uses]>summary')
        self.assertIn('기준 문서 확인', self.text('[data-detail-uses]'))
        self.assertIn('5개로 설정', self.text('[data-detail-uses]'))
        self.click('[data-detail-api]>summary')
        self.click('[data-detail-api] .raw>summary')
        self.assertEqual(json.loads(self.text('[data-detail-api] pre'))['results'][0]['type'], 'page')
        self.click('[data-action=procedures]')
        key = 'guide-confluence-documents'
        self.wait("document.querySelector('[data-author-action=open][data-id=guide-confluence-documents]')")
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-author-list [data-author-action=open]')].map(e=>e.dataset.id)"), [key])
        self.click('[data-action=mode][data-mode=work]')
        self.click('[data-action=workflow][data-workflow-id=guide-confluence-documents]')
        self.assertNotIn(old_workflow, self.browser.evaluate("[...document.querySelectorAll('[data-action=workflow]')].map(e=>e.dataset.workflowId)"))
        # 2026-12-01 (design mock 24 revision 2): the stages and their jobs are one screen. Before the round the
        # rows are read only and have no button: 시작 starts the round, the stage unfolds and the job that asks for
        # a value opens under its row with the field ready. No window asks for the value (2026-11-19).
        self.wait("document.querySelector('#ees-work-panel .ew-run-stage[data-stage=documents]')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-run-tree .ew-run-act button')"))
        self.click('#ees-work-panel .ew-stage-run-button[data-action=overview_start]')
        field = '#stage-values-page [data-work-input][name="page-id"]'
        no_window = "!document.querySelector('#ees-work-dialog[open]')"
        self.wait('document.activeElement?.matches(' + json.dumps(field) + ')')
        self.assertTrue(self.browser.evaluate(no_window + ' && !!window.__eesNativeWorkV1.captureReference()?.run_id'))
        self.assertEqual(self.read('[data-stage=documents]', 'dataset.open'), 'true')
        self.assertEqual(self.read(field, 'placeholder'), '예: 123456789')
        self.assertEqual(self.read('[data-stage-job=page]', 'dataset.expanded'), 'true')
        self.assertTrue(self.read('[data-stage-job=children] .ew-vd-run', 'disabled'))
        self.assertEqual(self.text('[data-stage-job=children] [data-decision-status]'), '1.1 기준 문서 확인 후')
        # 실행 without the value runs nothing and says so at the field.
        self.click('[data-stage-job=page] .ew-vd-run')
        self.wait("document.querySelector('#stage-values-page .ew-vd-ask-error')?.textContent === '값을 넣어 주세요'")
        self.assertEqual(self.read(field, 'ariaInvalid'), 'true')
        self.assertTrue(self.browser.evaluate(no_window))
        self.assertEqual(upstream.records, [])
        # Enter in the field does what the row's 실행 does: the value is saved with the round and the job runs.
        self.click(field); self.browser.call('Input.insertText', {'text': PAGE_ID})
        self.wait("!document.querySelector('#stage-values-page .ew-vd-ask-error')")
        self.key('Enter', 13)
        self.wait("document.querySelector('[data-stage-job=page] .ew-flow-output')?.innerText.includes(" + json.dumps(PAGE['title']) + ")")
        self.assertTrue(self.browser.evaluate(no_window))
        run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
        run = self.state(run_id=run_id)['run']
        self.assertEqual(run['inputs'], {'page-id': PAGE_ID})
        self.assertEqual([(attempt['job_id'], attempt['status']) for attempt in run['attempts']], [('page', 'succeeded')])
        self.assertEqual(upstream.records, [('/rest/api/content/' + PAGE_ID, {}, True)])
        result = self.text('[data-stage-job=page] .ew-flow-output')
        for word in ('문서 제목', PAGE['title'], '페이지 ID', PAGE_ID):
            self.assertIn(word, result)
        self.assertEqual(self.read(field, 'value'), PAGE_ID)
        self.screenshot('confluence-guide-page')
        # The answer is given on the row as before. The answered job closes and the next opens with the value it is
        # given, which it could not run without.
        self.click('[data-action=stage_verdict][data-job-id=page]')
        self.click('#ees-stage-verdict-menu [data-action=stage_decide][data-verdict=completed]')
        self.wait("document.querySelector('[data-stage-job=children]')?.dataset.expanded === 'true' && document.querySelector('[data-stage-job=page]')?.dataset.expanded === 'false'")
        given = self.text('[data-stage-job=children] .ew-flow-sources')
        self.assertIn(PAGE_ID, given); self.assertIn('기준 문서 확인', given); self.assertIn('자동 입력', given)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-job=children] [data-work-input]')"))
        # A static row can be reused. Once opened, the same API details must
        # stay open through a refresh and close normally on the next click.
        details = '[data-stage-job=children] .ew-flow-api'
        self.click(details + ' summary')
        self.refresh()
        self.assertTrue(self.read(details, 'open'))
        self.click(details + ' summary')
        self.assertFalse(self.read(details, 'open'))
        self.click('[data-stage-job=children] .ew-vd-run')
        self.wait("document.querySelector('[data-stage-job=children] .ew-flow-output')?.innerText.includes('주간 점검표')")
        rows = self.text('[data-stage-job=children] .ew-flow-output')
        for row in CHILDREN:
            self.assertIn(row['title'], rows)
        self.screenshot('confluence-guide-children')
        # Filtering the read-only flow preview must not change which rows are confirmed.
        table = '[data-stage-job=children] .ew-flow-data'
        self.click(table + ' summary')
        self.fill(table + ' input[type=search]', CHILDREN[1]['id'])
        self.wait("document.querySelectorAll('[data-stage-job=children] .ew-flow-data tbody tr').length === 1")
        self.assertIn(CHILDREN[1]['title'], self.text(table + ' tbody'))
        self.assertNotIn(CHILDREN[0]['title'], self.text(table + ' tbody'))
        self.browser.evaluate('window.__eesNativeWorkV1.refresh()')
        self.assertEqual(self.read(table + ' input[type=search]', 'value'), CHILDREN[1]['id'])
        self.assertIn(CHILDREN[1]['title'], self.text(table + ' tbody'))
        self.assertNotIn(CHILDREN[0]['title'], self.text(table + ' tbody'))
        self.click(table + ' summary')
        # The list is confirmed from its row with the reason the product asks for.
        self.click('[data-action=stage_confirm_list][data-job-id=children]')
        self.fill('#ees-list-confirm-reason', '하위 문서 두 건을 확인했습니다.')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('[data-action=stage_confirm_list]') && document.querySelector('[data-stage-job=children]')?.dataset.expanded === 'false'")
        final = self.state(run_id=run_id)['run']
        self.assertEqual(len(final['attempts']), 2)
        self.assertEqual([final['jobs'][job]['status'] for job in ('page', 'children')], ['completed', 'completed'])
        self.assertEqual(upstream.records, [
            ('/rest/api/content/' + PAGE_ID, {}, True),
            ('/rest/api/content/' + PAGE_ID + '/child/page', {'limit': ['5']}, True)])
        # The row opens and closes the area under it; the way to the job screen is 작업 화면 열기 at its end.
        self.click('[data-stage-job=children] .ew-run-job-toggle')
        self.click('#stage-under-children [data-action=job]')
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes('주간 점검표')")
        self.assertEqual(self.text('#ees-work-panel h2'), run['definition']['nodes']['children']['name'])

    def check_confluence_results(self, key, run, page_job, children_job, upstream, capture_name, input_id):
        self.open_run(key, run, job=page_job)
        self.fill('#ees-work-inputs [name="' + input_id + '"]', PAGE_ID)
        self.click('[data-action=save_inputs]')
        self.wait("!document.querySelector('[data-action=save_inputs]')?.disabled")
        self.assertEqual(self.state(run_id=run['id'])['run']['inputs'], {input_id: PAGE_ID})
        self.assertEqual(upstream.records, [])
        self.click('[data-action=execute]')
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes(" + json.dumps(PAGE['title']) + ")")
        page_table = self.text('.ew-api-table')
        self.assertIn('페이지 ID',page_table)
        self.assertIn(PAGE_ID,page_table)
        self.screenshot(capture_name + '-page')
        self.click('[data-action=confirm]')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('[data-action=confirm]')")
        self.open_run(key, run, job=children_job)
        self.click('[data-action=execute]')
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes('주간 점검표')")
        child_table = self.text('.ew-api-table')
        for row in CHILDREN:
            self.assertIn(row['title'],child_table)
        self.screenshot(capture_name + '-children')
        self.click('[data-action=confirm_list]')
        self.fill('#ees-list-confirm-reason', '하위 문서 두 건을 확인했습니다.')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('[data-action=confirm_list]')")
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-panel')")
        self.click('[data-action=mode][data-mode=work]')
        self.open_run(key, run, job=children_job)
        self.wait("document.querySelector('.ew-api-table')?.innerText.includes('주간 점검표')")
        final = self.state(run_id=run['id'])['run']
        self.assertEqual(len(final['attempts']),2)
        self.assertEqual([final['jobs'][job]['status'] for job in (page_job, children_job)], ['completed','completed'])
        self.assertEqual(upstream.records, [
            ('/rest/api/content/'+PAGE_ID,{},True),
            ('/rest/api/content/'+PAGE_ID+'/child/page',{'limit':['5']},True)])

    def test_flow50_index_filters_and_traces_duplicate_values_in_a_long_published_procedure(self):
        """Use saved operations, a published procedure and two real loopback requests."""
        http = self.enterContext(backup_service())
        url = f'http://127.0.0.1:{http.server_port}'
        service = self.register_service('설비 관리')
        self.enterContext(patch.dict(os.environ, {'EES_WORK_API_SERVICES': json.dumps({service: {'base_url': url}})}))
        records = [
            {'asset': f'EQP-{i:03}', 'id': 'M-' + str(10000 + (i if i != 102 else 8)),
             'sent': f'09:{i // 33:02}:{(i * 2) % 60:02}', 'state': '기록 없음' if i in (12, 102) else '수신 확인'}
            for i in range(328)]
        fields = [{'path': key, 'label': label, 'type': 'string'} for key, label in (
            ('asset', '설비 코드'), ('id', '메시지 번호'), ('sent', '송신 시각'), ('state', '수신 기록'))]
        operation = self.seed_api(service, 'GET', url + '/backups', '전송 이력 조회', '메시지의 전송 기록을 확인합니다.',
            inputs=[{'name': 'ids', 'label': '메시지 번호', 'type': 'array', 'in': 'query', 'required': True}],
            fields=fields, result_path='items', example={'items': records[:2]})
        created = self.command('create_workflow', name='인터락 메시지 전송 확인', system_id='EMS')
        key = created['workflow_id']
        definition = created['workflow']['draft']
        nodes = definition['nodes']
        root = next(iter(nodes))
        nodes[root]['children'] = []
        for number in range(1, 41):
            stage, job = 's' + str(number), 'job' + str(number)
            nodes[root]['children'].append(stage)
            nodes[stage] = {'id': stage, 'type': 't', 'parent': root, 'children': [job], 'deps': [],
                'name': {1: '조회 대상 확인', 2: '메시지 대조', 3: '후속 조치'}.get(number, f'{number}호기 검토')}
            nodes[job] = {'id': job, 'type': 'j', 'parent': stage, 'children': [], 'deps': [], 'mode': 'human',
                'result_block': 'human_confirm', 'name': f'{number}호기 이상 내역 확인',
                'instructions': '설비 담당자에게 조치 여부를 확인하고 점검을 마무리합니다.'}
            if number in (1, 2):
                source = {'result': {'job_id': 'job1', 'field': 'id', 'confirmed': True}} if number == 2 else {'constant': ['lineA']}
                nodes[job].update(mode='tool', human_confirmation=True, deps=['job1'] if number == 2 else [],
                    name='대상 메시지 추출' if number == 1 else 'MES 수신 대조',
                    instructions='메시지 번호로 전송 이력을 조회하고 수신 기록을 확인합니다.',
                    api_binding={'operation_id': operation['id'], 'version': operation['version'],
                                 'outputs': [field['path'] for field in fields], 'inputs': {'ids': source}})
        nodes['s40']['description'] = '마지막 단계 안내'
        nodes['job40'].update(instructions='', description='점검표 원본을 대조합니다.', result_block='checklist',
                              confirmation_items=[{'id': 'inspect', 'name': '관리 번호 대조'}],
                              completion={'rule': '점검표와 일치'}, confirmation_notes='변경 시 재확인')
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        self.command('publish_workflow', workflow_id=key, expected_revision=2)
        run = self.start(key)
        http.payload = {'items': records}
        first = self.phase3_command('execute_job', run_id=run['id'], revision=run['revision'], job_id='job1')['attempt']
        self.assertEqual(first['status'], 'succeeded')
        revision = self.state(run_id=run['id'])['run']['revision']
        checked = self.command('decide', job_id='job1', run_id=run['id'], expected_revision=revision,
                               result_revision=first['number'], item_id='job', verdict='completed')['run']
        http.payload = {'items': [records[12], records[102]]}
        consumer = self.phase3_command('execute_job', run_id=run['id'], revision=checked['revision'], job_id='job2')['attempt']
        self.assertEqual(consumer['status'], 'succeeded')
        self.assertEqual(http.requests[1][1]['ids'], [row['id'] for row in records])
        before = self.state(run_id=run['id'])['run']
        self.authoring_viewport(1920, 1080, overlay=False)
        self.open_run(key, before, job='')
        self.wait('document.querySelector(".desk50 .index50")?.offsetWidth > 0')
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('.index50 [data-group50]').length"), 40)
        self.fill('[data-search50]', '35호기')
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('.index-job50:not([hidden])').length"), 1)
        self.click('.index-job50[data-job-id=job35]')
        self.assertIn('35호기 이상 내역 확인', self.text('.ew-run-tree'))
        self.click('[data-action=stage_index_locate]')
        self.click('.index-job50[data-job-id=job1]')
        card = '[data-stage-job=job1]'
        self.wait("document.querySelector('[data-stage-job=job1] .wires50 path')?.getTotalLength()>0")
        self.wait("document.querySelectorAll('[data-stage-job=job1] .ew-flow-data tbody tr').length===8")
        self.assertIn('10초 단위', self.text(card + ' .time50'))
        self.click(card + ' .bars50 button:nth-child(2)')
        self.wait("document.querySelectorAll('[data-stage-job=job1] tbody tr').length===2")
        self.assertIn('선택 2건', self.text(card + ' .time50'))
        self.screenshot('flow50-results-328')
        self.click(card + ' tbody tr:nth-child(2) [data-action=stage_trace]')
        self.wait("document.querySelector('.inspect50')?.innerText.includes('ids[102]')")
        self.assertIn('1차 입력 · M-10008', self.text('.inspect50'))
        self.screenshot('flow50-trace')
        self.click('.inspect50 [data-action=stage_trace_close]')
        self.assertEqual(self.browser.evaluate('document.activeElement.dataset.at'), '102')
        self.click(card + ' .edge47.to')
        self.wait("document.querySelector('[data-stage-job=job2] [data-back47]')")
        self.assertIn('1차 입력에 사용', self.text('[data-stage-job=job2] .ew-flow-sources'))
        self.click('[data-stage-job=job2] [data-back47]')
        self.wait("document.querySelector('[data-stage-job=job1]')?.offsetWidth>0")
        self.authoring_viewport(400, 840, overlay=True)
        self.assertEqual(self.read('.index50', 'offsetWidth'), 0)
        self.click('.desk-button50')
        self.fill('[data-search50]', '전송 이력 조회')
        self.click('.index-job50[data-job-id=job2]')
        self.assertEqual(self.read('.index50', 'offsetWidth'), 0)
        self.assertTrue(self.browser.evaluate("""(() => {
            const scope = document.querySelector('#ees-work-content'), rect = scope.getBoundingClientRect();
            return scope.scrollWidth <= scope.clientWidth + 1 &&
              [...scope.querySelectorAll('[data-stage-job=job2] .ew-run-job-row button,.index50 button')].every(e => {
                const r = e.getBoundingClientRect(); return !r.width || (r.left >= rect.left && r.right <= rect.right + 1);
              });
        })()"""))
        self.screenshot('flow50-narrow')
        self.assertEqual(len(http.requests), 2)
        self.assertEqual(self.state(run_id=run['id'])['run']['revision'], before['revision'])
        # A new source attempt changes the available input. The recipient
        # still has the original array until a person actually runs it again.
        self.authoring_viewport(1920, 1080, overlay=False)
        http.payload = {'items': [dict(records[0], id='M-20980')]}
        second = self.phase3_command('execute_job', run_id=run['id'], revision=before['revision'], job_id='job1')['attempt']
        self.assertEqual(second['status'], 'succeeded')
        revision = self.state(run_id=run['id'])['run']['revision']
        confirmed = self.command('decide', job_id='job1', run_id=run['id'], expected_revision=revision,
                                 result_revision=second['number'], item_id='job', verdict='completed')['run']
        self.assertTrue(confirmed['jobs']['job2']['result_stale'])
        self.refresh()
        self.click('.index-job50[data-job-id=job2]')
        self.wait("document.querySelector('[data-stage-job=job2] .comparison50')?.offsetWidth>0")
        self.assertIn('당시 328개', self.text('[data-stage-job=job2] .comparison50'))
        self.assertIn('현재 M-20980', self.text('[data-stage-job=job2] .comparison50'))
        self.assertNotIn('앞 작업에서 자동 입력', self.text('[data-stage-job=job2] .ew-flow-sources'))
        self.screenshot('flow50-source-rerun')
        # #63 uses the same published procedure and the three real attempts.
        # Opening a graph must not re-run anything or promote the newer value.
        graph = "document.querySelector('dialog[data-ees-workspace]>div')?.shadowRoot"
        self.click('[data-ees-graph-open]')
        self.wait(graph + "?.querySelector('.vertex')")
        self.click('.bar .tabs button:nth-child(2)', root=graph)
        self.wait(graph + ".querySelectorAll('.vertex').length===80")
        self.click('[data-space=guide]', root=graph)
        self.click('.treeHead .icon:last-child', root=graph)
        self.wait(graph + ".querySelectorAll('.jobRow').length===40")
        self.click('.stage:last-child .jobRow', root=graph)
        self.wait(graph + ".querySelector('.taskTitle')?.innerText.includes('40호기')")
        self.assertIn('점검표 원본을 대조합니다.', self.browser.evaluate(graph + ".querySelector('.task').innerText"))
        self.click('.bookMeta .btn.light', root=graph)
        self.wait(graph + ".querySelector('.readerBody .reading')?.innerText.includes('40호기')")
        self.assertIn('마지막 단계 안내', self.browser.evaluate(graph + ".querySelector('.readerBody').innerText"))
        self.assertEqual(self.browser.evaluate(
            "Array.from(" + graph + ".querySelectorAll('.reading .check'), e => [e.querySelector('b').textContent, e.lastElementChild.textContent])"),
            [['확인 항목', '관리 번호 대조'], ['완료 기준', '점검표와 일치'], ['확정 후 참고', '변경 시 재확인']])
        self.click('.stage:nth-child(2) .jobRow', root=graph)
        self.wait(graph + ".querySelector('.reading')?.innerText.includes('MES 수신 대조')")
        self.wait("""(root => {
            const body = root.querySelector('.readerBody');
            const heading = body.querySelector('.reading').closest('section').querySelector('h3');
            const rect = heading.getBoundingClientRect(), viewport = body.getBoundingClientRect();
            return rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1;
        })(""" + graph + ")")
        self.click('[data-space=records]', root=graph)
        self.click('button.logRow', root=graph)
        self.wait(graph + ".querySelectorAll('.receiptIndex .jump').length===40")
        self.click('.receiptIndex button:nth-child(2)', root=graph)
        self.wait(graph + ".querySelector('.receipt .jump')?.innerText.includes('대상 메시지 추출 · 1차')")
        self.click('.receipt .jump', root=graph)
        self.wait(graph + ".querySelector('.attempts [aria-pressed=true]')?.innerText.startsWith('1차')")
        self.click('button[aria-label=\"시도 관계도\"]', root=graph)
        self.wait(graph + ".querySelectorAll('.vertex').length===4")
        self.assertEqual(self.browser.evaluate(graph + ".querySelectorAll('.wire.field').length"), 1)
        self.screenshot('workflow63-attempts')
        self.key('Escape', 27)
        self.wait("!document.querySelector('[data-ees-workspace]')")
        self.click('[data-stage-job=job2] .comparison50 [data-action=stage_evidence]')
        self.wait("""document.querySelector('#stage-evidence-job1 [data-attempt-number="1"]')?.offsetWidth>0""")
        self.assertEqual(len(http.requests), 3)
        self.assertEqual(self.state(run_id=run['id'])['run']['revision'], confirmed['revision'])


class Workspace63NativeTests(IntegratedNativeCase):
    """Drive the packaged #63 author and operator views with real browser input."""

    root = "document.querySelector('dialog[data-ees-workspace]>div')?.shadowRoot"

    def inside(self, selector, text=None):
        self.wait(self.root + "?.querySelector(" + json.dumps(selector) + ")")
        self.click(selector, root=self.root, text=text)

    def button(self, text, within=''):
        self.inside(within + ' button', text)

    def field(self, name, value):
        selector = '.aField [aria-label=' + json.dumps(name, ensure_ascii=False) + ']'
        self.wait(self.root + "?.querySelector(" + json.dumps(selector) + ")")
        self.fill(selector, value, root=self.root)

    def landing(self):
        # Entering an existing chat did not open an overlay in setUp.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-ees-workspace]')"))
        self.navigate('/')
        self.wait(self.root + "?.querySelector('main[aria-busy=false] .bar')")
        self.assertEqual(self.browser.evaluate(self.root + ".querySelector('h1').innerText"), '업무 지도')
        self.assertFalse(self.server.workspace_commands and any(
            body['action'] in {'execute_job', 'start_run', 'publish_workflow'} for body in self.server.workspace_commands))

    def new_procedure(self, title):
        self.inside('[data-space=guide]')
        self.button('절차 등록', '.bar')
        self.inside('.sheet .jump', 'EMS')
        self.field('절차 이름', title)
        self.button('첫 작업 편집')

    def publish(self):
        self.button('게시', '.bar')
        self.button('게시하기', '.sheet')
        self.wait(self.root + "?.querySelector('.bookTitle')")
        self.button('수행 준비')
        self.button('업무 시작', '.aPrep')

    def test_draft_trial_publish_run_and_reopen_without_returning_to_native(self):
        self.landing()
        name = '교대 전 지그 확인'
        self.new_procedure(name)
        self.field('작업 이름', '지그 확인')
        self.field('완료 기준', '담당자 확인')
        self.button('초안 저장', '.bar')
        self.wait(self.root + ".querySelector('.aBanner small')?.innerText==='저장한 초안'")
        workflow = self.state(system_id='EMS')['workflows'][0]
        self.assertIsNone(workflow['published_version'])
        self.inside('[data-space=guide]')
        self.button('저장한 초안', '.bar')
        self.inside('.aDrafts .jump')
        self.wait(self.root + ".querySelector('.aPaper input')?.value===" + json.dumps(name))
        self.button('시험', '.bar')
        self.button('시험 시작', '.aPrep')
        self.button('완료', '.aChoices')
        self.button('판정 기록')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        self.assertEqual(self.state(workflow_id=workflow['id'])['runs'], [])
        self.button('편집으로', '.bar')
        self.button('시험', '.bar')
        self.button('이전 시험 계속', '.aPrep')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        self.button('편집으로', '.bar')
        self.publish()
        self.button('완료', '.aChoices')
        self.field('확인 내용', '확인했습니다')
        self.button('판정 기록')
        self.button('수행 마치기', '.bar')
        self.button('마치기', '.sheet')
        self.wait(self.root + ".querySelector('.attempts')")
        runs = self.state(workflow_id=workflow['id'])['runs']
        self.assertEqual([r['status'] for r in runs], ['completed'])
        self.button('저장 기록 열기')
        self.wait(self.root + ".querySelector('.aDecision')?.textContent.includes('확인했습니다')")
        self.assertFalse(self.browser.evaluate(self.root + ".querySelector('.aChoices')!==null"))
        self.return_to_native()
        self.assertTrue(self.browser.evaluate("!!document.querySelector('#chat-input')"))

    def test_viewer_can_read_a_published_procedure_without_a_false_start_action(self):
        created = self.command('create_workflow', name='조회 전용 점검', system_id='EMS')
        key = created['workflow_id']
        definition = created['workflow']['draft']
        root = next(n for n in definition['nodes'].values() if n['type'] == 'p')
        nodes = definition['nodes'] = {root['id']: root}
        root['children'] = []
        for index in range(1, 41):
            stage, job = f't{index}', f'j{index}'
            root['children'].append(stage)
            nodes[stage] = dict(id=stage, type='t', parent=root['id'], name=f'{index}호기 점검', children=[job], deps=[])
            nodes[job] = dict(id=job, type='j', parent=stage, name='확인', children=[], deps=[], mode='human')
        self.command('save_draft', 1, workflow_id=key, definition=definition)
        self.command('publish_workflow', 2, workflow_id=key)
        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
                     system_id='EMS', factory_id='*', roles=['viewer'])
        self.server.user['role'] = 'user'
        self.landing()
        self.inside('[data-space=guide]')
        self.inside('.library .jump')
        self.wait(self.root + "?.querySelector('.bookTitle')?.innerText.includes('조회 전용 점검')")
        self.assertNotIn('절차 등록', self.browser.evaluate(self.root + ".querySelector('.bar').innerText"))
        self.button('수행 준비')
        self.wait(self.root + "?.querySelector('.aPrep .btn.primary:disabled')?.innerText.includes('조회 전용')")
        self.assertIn('조회만 가능', self.browser.evaluate(self.root + ".querySelector('.aPrep').innerText"))
        self.assertTrue(self.browser.evaluate("""(() => {
          const prep = """ + self.root + """.querySelector('.aPrep');
          const list = prep.querySelector('.aStack'), action = prep.querySelector('.btn.primary');
          const before = action.getBoundingClientRect();
          list.scrollTop = list.scrollHeight;
          return prep.querySelectorAll('details').length === 40 && list.scrollTop > 0 &&
            before.top >= list.getBoundingClientRect().bottom - 1 && before.bottom <= innerHeight &&
            before.top === action.getBoundingClientRect().top;
        })()"""))
        self.assertEqual(self.state(workflow_id=key)['runs'], [])
        self.inside('[data-space=tools]')
        self.assertNotIn('도구 등록', self.browser.evaluate(self.root + ".querySelector('.bar').innerText"))

    def test_conflicting_draft_preserves_unsaved_fields_and_other_users_version(self):
        self.landing()
        self.new_procedure('교대 전 확인')
        self.button('초안 저장', '.bar')
        self.wait(self.root + ".querySelector('.aBanner small')?.innerText==='저장한 초안'")
        workflow = self.state(system_id='EMS')['workflows'][0]
        draft = deepcopy(workflow['draft'])
        draft['description'] = '다른 창의 저장'
        self.command('save_draft', workflow['revision'], workflow_id=workflow['id'], definition=draft)
        self.field('작업 이름', '이 창의 입력')
        self.button('초안 저장', '.bar')
        self.wait(self.root + ".querySelector('.aFoot [role=alert]')")
        self.assertEqual(self.browser.evaluate(self.root + ".querySelector('.aPaper input').value"), '이 창의 입력')
        self.assertEqual(self.state(workflow_id=workflow['id'])['workflow']['draft']['description'], '다른 창의 저장')

    def test_register_api_once_bind_twice_and_trace_confirmed_attempt(self):
        http = self.enterContext(backup_service())
        http.payload = {'code': 'JIG-203'}
        url = f'http://127.0.0.1:{http.server_port}'
        service = self.phase3_command('api_service_save', service={'name': '지그 유지보전'})['service']['id']
        self.enterContext(patch.dict(os.environ, {'EES_WORK_API_SERVICES': json.dumps({service: {'base_url': url}})}))
        self.landing()
        self.inside('[data-space=tools]')
        self.button('도구 등록', '.bar')
        self.field('API 이름', '지그 정보 조회')
        self.choose('.aTool select[aria-label=서비스]', service, root=self.root)
        self.field('요청 주소', url + '/backups')
        self.field('용도', '관리 번호로 지그 정보를 조회합니다.')
        self.button('입력 0', '.aTabs')
        self.button('입력 추가')
        self.field('표시명', '관리 번호')
        self.field('입력 이름', 'id')
        self.inside('.aPort input[type=checkbox]')
        self.button('결과 0', '.aTabs')
        self.button('결과 추가')
        self.field('표시명', '지그 코드')
        self.field('필드 경로', 'code')
        self.button('명세 저장')
        self.wait("!" + self.root + ".querySelector('.aTool')")
        self.assertEqual(http.requests, [])

        self.new_procedure('지그 보전 이력 검토')
        for i, title in enumerate(('관리 번호 조회', '인수 정보 재확인')):
            if i:
                self.button('작업 추가', '.aInserts')
            self.field('작업 이름', title)
            self.button('API 연결')
            self.inside('.sheet .jump')
            self.wait(self.root + ".querySelector('.aWire select')")
        source = '.aWire select'
        self.wait(self.root + ".querySelector('.aWire select')?.lastElementChild?.textContent.includes('관리 번호 조회')")
        value = self.browser.evaluate(self.root + ".querySelector('.aWire select').lastElementChild.value")
        self.choose(source, value, root=self.root)
        self.wait(self.root + ".querySelector('.aWire small')?.innerText.includes('확정 결과')")
        self.publish()
        self.field('관리 번호 *', '230')
        self.button('입력 저장')
        self.button('API 실행')
        self.wait(self.root + ".querySelector('.aResult td')?.innerText==='JIG-203'")
        self.inside('.aRoadBody section button:last-child')
        self.assertFalse(self.browser.evaluate("!!" + self.root + ".querySelector('.aFoot .primary:not(:disabled)') "
            "&& " + self.root + ".querySelector('.aFoot .primary').innerText.includes('실행')"))
        self.inside('.aRoadBody section button:first-of-type')
        self.button('완료', '.aChoices')
        self.button('결과 확정')
        self.button('다음 작업')
        http.payload = {'code': 'JIG-404'}
        self.button('API 실행')
        self.wait(self.root + ".querySelector('.aResult td')?.innerText==='JIG-404'")
        self.wait(self.root + ".querySelector('.aSource')?.innerText.includes('JIG-203')")
        self.inside('.aSource')
        self.wait(self.root + ".querySelector('.aResult td')?.innerText==='JIG-203'")
        self.assertEqual(http.requests, [('/backups', {'id': ['230']}), ('/backups', {'id': ['JIG-203']})])
        run_id = self.state(system_id='EMS')['runs'][0]['id']
        attempts = self.state(run_id=run_id)['run']['attempts']
        first = next(a for a in attempts if a['snapshot']['arguments']['id'] == '230')
        second = next(a for a in attempts if a['snapshot']['arguments']['id'] == 'JIG-203')
        self.assertNotEqual(first['job_id'], second['job_id'])
        self.assertEqual(second['snapshot']['argument_sources']['id']['attempt_id'], first['id'])
        self.assertEqual(second['snapshot']['argument_sources']['id']['job_id'], first['job_id'])

    def open_published_job(self, *, trial=False, **job):
        """Older published procedures can have no execution_scope."""
        created = self.command('create_workflow', name='지그 정기점검', system_id='EMS')
        key = created['workflow_id']
        definition = created['workflow']['draft']
        definition.pop('execution_scope', None)
        root = next(n for n in definition['nodes'].values() if n['type'] == 'p')
        root['children'] = ['t']
        definition['nodes'] = {
            root['id']: root,
            't': dict(id='t', type='t', parent=root['id'], name='설비 확인', children=['j'], deps=[]),
            'j': dict(id='j', type='j', parent='t', name='지그 확인', children=[], deps=[], **job),
        }
        self.command('save_draft', 1, workflow_id=key, definition=definition)
        self.command('publish_workflow', 2, workflow_id=key)
        self.landing()
        self.inside('[data-space=guide]')
        self.inside('.library .jump')
        if trial:
            self.button('편집·시험', '.bookHead')
            self.button('시험', '.bar')
        else:
            self.button('수행 준비')
        self.wait(self.root + ".querySelector('.aPrep .btn.primary')")
        return key

    def test_legacy_factory_and_numeric_choices_follow_unsaved_inputs(self):
        calls = []

        class ChoiceBridge:
            async def check(inner, actor, reference):
                return {'reference': reference}

            async def invoke(inner, actor, reference, arguments, context):
                calls.append(arguments)
                code = arguments['project_key']
                return {'status': 'succeeded', 'completeness': 'complete',
                        'data': {'statuses': [{'id': code + 7, 'name': f'점검 {code}'}]}}

        self.server.workflow.operations.bridge = ChoiceBridge()
        self.command('save_factory', factory_id='f1', system_id='EMS', name='조립 공장', attributes={})
        fields = [
            {'id': 'project', 'name': '지그', 'type': 'single', 'required': True,
             'options': [{'id': 5, 'name': 'A'}, {'id': 0, 'name': 'B'}]},
            {'id': 'status', 'name': '종류', 'type': 'single', 'required': True,
             'options_source': 'tool', 'depends_on': ['project'],
             'options_query': {'reference': {'tool_id': 'native', 'function': 'metadata', 'content_hash': 'pinned'},
                               'argument_bindings': {'project_key': {'input': 'project'}},
                               'result_path': ['statuses'], 'value_field': 'id', 'label_field': 'name'}},
        ]
        key = self.open_published_job(mode='human', result_block='human_confirm', inputs=fields)
        self.choose('.aPrep select[aria-label=공장]', 'f1', root=self.root)
        self.button('업무 시작', '.aPrep')
        parent = '.aPaper select[aria-label="지그 *"]'
        child = '.aPaper select[aria-label="종류 *"]'
        self.wait(self.root + ".querySelector(" + json.dumps(parent) + ")")
        self.assertEqual(calls, [])
        self.choose(parent, '5', root=self.root)
        self.wait(self.root + ".querySelector(" + json.dumps(child) + ")?.innerText.includes('점검 5')")
        self.choose(child, '12', root=self.root)
        self.choose(parent, '0', root=self.root)
        self.wait(self.root + ".querySelector(" + json.dumps(child) + ")?.innerText.includes('점검 0')")
        self.assertEqual(self.browser.evaluate(self.root + ".querySelector(" + json.dumps(child) + ").value"), '')
        self.assertEqual([{'project_key': 5}, {'project_key': 0}], calls)
        self.choose(child, '7', root=self.root)
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        self.button('완료', '.aChoices')
        self.button('판정 기록')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        run = self.state(run_id=self.state(workflow_id=key)['runs'][0]['id'])['run']
        self.assertEqual(run['factory_id'], 'f1')
        self.assertEqual(run['inputs'], {'project': 0, 'status': 7})
        self.assertEqual(run['attempts'][0]['snapshot']['options']['status']['options'][0]['id'], 7)

    def test_checklist_after_changed_input_requires_fresh_ticks_and_retains_history(self):
        key = self.open_published_job(
            mode='human', result_block='checklist',
            confirmation_items=[{'id': 'a', 'name': '위치 확인'}, {'id': 'b', 'name': '상태 확인'}],
            inputs=[{'id': 'note', 'name': '비고', 'type': 'text', 'required': False}])
        self.button('업무 시작', '.aPrep')

        def tick_both():
            for index in (1, 2):
                self.inside(f'.aList .aTick:nth-of-type({index}) input:enabled')
                self.wait(self.root + f".querySelectorAll('.aList input:checked').length === {index}")
            self.wait(self.root + ".querySelector('.aRoad .done')")

        tick_both()
        run_id = self.state(workflow_id=key)['runs'][0]['id']
        before = self.state(run_id=run_id)['run']
        changed = self.command('save_inputs', before['revision'], run_id=run_id, inputs={'note': '위치 변경'})
        self.assertEqual(changed['run']['jobs']['j']['status'], 'review_required')
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelectorAll('.aList input:enabled:not(:checked)').length === 2")
        tick_both()
        job = self.state(run_id=run_id)['run']['jobs']['j']
        self.assertEqual(job['status'], 'completed')
        self.assertEqual(sorted(d['result_revision'] for d in job['decisions']), [1, 1, 2, 2])

    def test_change_only_allows_final_decision_after_server_effect_verification(self):
        http = self.enterContext(backup_service())
        url = f'http://127.0.0.1:{http.server_port}'
        service = self.phase3_command('api_service_save', service={'name': '지그 유지보전'})['service']['id']
        self.enterContext(patch.dict(os.environ, {'EES_WORK_API_SERVICES': json.dumps({service: {'base_url': url}})}))
        api = RegisteredApiNativeTests.seed_api(
            self, service, 'POST', url + '/backups', '점검 저장', '점검 결과 기록',
            inputs=[{'name': 'line', 'in': 'body', 'type': 'string', 'required': True, 'label': '라인'}])
        key = self.open_published_job(
            mode='tool', result_block='change_request', human_confirmation=True, approval_count=0,
            inputs=[{'id': 'line', 'name': '라인', 'type': 'text', 'required': True}],
            api_binding=dict(operation_id=api['id'], version=api['version'],
                             inputs={'line': {'input': 'line'}}, outputs=[]))
        self.button('업무 시작', '.aPrep')
        self.field('라인 *', 'A')
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        self.field('요청 사유', '점검 완료')
        self.button('요청 확인')
        self.wait(self.root + ".querySelector('.sheet')?.innerText.includes('요청 보내기')")
        self.assertEqual(http.requests, [])
        self.button('요청 보내기', '.sheet')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('요청을 보냈습니다')")
        self.assertEqual(http.requests, [('/backups', {'line': 'A'})])
        self.assertNotIn('맡기 해제', self.browser.evaluate(self.root + ".querySelector('.aPaper').innerText"))
        self.assertFalse(self.browser.evaluate("!!" + self.root + ".querySelector('.aChoices')"))
        run_id = self.state(workflow_id=key)['runs'][0]['id']
        with self.server.workflow._db() as db:
            request_id = db.execute('SELECT id FROM work_external_requests WHERE run_id=?', (run_id,)).fetchone()[0]
        # The deployed verifier generates this observation, never the operator UI.
        self.server.workflow.operations._observe(request_id, 'effect_verified', {
            'reported_complete': True, 'effect_verified': True, 'effect_evidence': {'check': 'matched'}})
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelector('.aPaper:enabled .aChoices button:enabled')")
        self.button('완료', '.aChoices')
        self.button('결과 확정')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        run = self.state(run_id=run_id)['run']
        self.assertEqual(run['jobs']['j']['status'], 'completed')
        self.assertEqual(run['jobs']['j']['decisions'][0]['attempt_id'], run['jobs']['j']['current_attempt'])
        self.assertEqual(len(http.requests), 1)

        changed = self.command('save_inputs', run['revision'], run_id=run_id, inputs={'line': 'B'})
        self.assertEqual(changed['run']['jobs']['j']['status'], 'review_required')
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + """.querySelector('.aPaper:enabled [aria-label="요청 사유"]')""")
        self.assertFalse(self.browser.evaluate("!!" + self.root + ".querySelector('.aChoices')"))
        self.field('요청 사유', '라인 변경')
        self.button('요청 확인')
        self.wait(self.root + ".querySelector('.sheet')?.innerText.includes('요청 보내기')")
        self.assertEqual(http.requests, [('/backups', {'line': 'A'})])
        with self.server.workflow._db() as db:
            records = [json.loads(r[0]) for r in db.execute(
                'SELECT data FROM work_external_requests WHERE run_id=?', (run_id,))]
        self.assertCountEqual([r['state'] for r in records], ['effect_verified', 'ready'])
        self.assertEqual(next(r['inputs'] for r in records if r['state'] == 'ready'), {'line': 'B'})
        self.assertEqual(next(r['id'] for r in records if r['state'] == 'effect_verified'), request_id)

        # Reopening the same confirmation keeps its preparation. A later
        # save makes that preparation unusable, even without another send.
        self.button('취소', '.sheet')
        self.button('요청 확인')
        self.wait(self.root + ".querySelector('.sheet pre')?.innerText.includes('B')")
        self.button('취소', '.sheet')
        self.field('라인 *', 'C')
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        self.field('요청 사유', '라인 재확인')
        self.button('요청 확인')
        self.wait(self.root + ".querySelector('.sheet pre')?.innerText.includes('C')")
        self.assertEqual(http.requests, [('/backups', {'line': 'A'})])
        self.button('요청 보내기', '.sheet')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('요청을 보냈습니다')")
        self.assertEqual(http.requests, [('/backups', {'line': 'A'}), ('/backups', {'line': 'C'})])
        with self.server.workflow._db() as db:
            requests = [json.loads(r[0]) for r in db.execute(
                'SELECT data FROM work_external_requests WHERE run_id=?', (run_id,))]
        self.assertEqual(len(requests), 3)
        by_line = {r['inputs']['line']: r for r in requests}
        self.assertEqual(by_line['A']['state'], 'effect_verified')
        self.assertNotIn('attempt_id', by_line['B'])
        self.assertEqual(by_line['C']['state'], 'accepted')
        self.assertGreater(by_line['C']['run_revision'], by_line['B']['run_revision'])

    def test_trial_loads_required_choices_in_this_window_without_creating_a_run(self):
        key = self.open_published_job(
            trial=True, mode='human', result_block='human_confirm',
            inputs=[{'id': 'target', 'name': '담당 시스템', 'type': 'single', 'required': True,
                     'options_source': 'common', 'options_query': {'kind': 'systems'}}])
        self.button('시험 시작', '.aPrep')
        selector = '.aPaper select[aria-label="담당 시스템 *"]'
        self.wait(self.root + ".querySelector(" + json.dumps(selector) + ")?.innerText.includes('EMS')")
        self.choose(selector, json.dumps('EMS'), root=self.root)
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        self.button('완료', '.aChoices')
        self.button('판정 기록')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        self.button('편집으로', '.bar')
        self.button('시험', '.bar')
        self.button('이전 시험 계속', '.aPrep')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        self.assertEqual(self.state(workflow_id=key)['runs'], [])
        self.assertFalse(self.browser.evaluate(self.root + ".textContent.includes('try_window')"))

    def test_existing_iso_dates_are_visible_and_keep_offsets_until_edited(self):
        key = self.open_published_job(
            mode='human', result_block='human_confirm',
            inputs=[{'id': 'due', 'name': '점검일', 'type': 'datetime'},
                    {'id': 'at', 'name': '인계 시각', 'type': 'datetime'},
                    {'id': 'note', 'name': '비고', 'type': 'text'}])
        self.button('업무 시작', '.aPrep')
        self.wait(self.root + ".querySelector('.aPaper:enabled [aria-label=점검일]')")
        run_id = self.state(workflow_id=key)['runs'][0]['id']
        before = self.state(run_id=run_id)['run']
        values = {'due': '2026-10-02', 'at': '2026-10-02T09:00:00+09:00'}
        self.command('save_inputs', before['revision'], run_id=run_id, inputs=values)
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelector('.aPaper:enabled input[type=date]')?.value==='2026-10-02'")
        actual = self.browser.evaluate(self.root + """.querySelector('.aPaper [aria-label="인계 시각"]').value""")
        self.assertEqual(actual, values['at'])
        self.field('비고', '인계 확인')
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        run = self.state(run_id=run_id)['run']
        self.assertEqual(run['inputs'], {**values, 'note': '인계 확인'})

    def test_factory_excluded_run_can_finish_without_an_attempt(self):
        self.command('save_factory', factory_id='f1', system_id='EMS', name='시험 공장', attributes={'tier': 'test'})
        key = self.open_published_job(mode='human', result_block='human_confirm',
            condition={'field': 'tier', 'op': 'eq', 'value': 'production'})
        self.choose('.aPrep select[aria-label=공장]', 'f1', root=self.root)
        self.button('업무 시작', '.aPrep')
        self.wait(self.root + ".querySelector('.aPaper')?.innerText.includes('공장 조건 미충족')")
        self.button('수행 마치기', '.bar')
        self.wait(self.root + ".querySelector('.sheet')?.innerText.includes('제외 내역')")
        self.button('마치기', '.sheet')
        self.wait(self.root + ".querySelector('main')?.innerText.includes('실행 시도 0건')")
        run = self.state(run_id=self.state(workflow_id=key)['runs'][0]['id'])['run']
        self.assertEqual(run['status'], 'completed')
        self.assertEqual(run['jobs']['j']['status'], 'excluded')
        self.assertEqual(run['progress']['total'], 0)
        self.assertEqual(run['attempts'], [])
        self.assertIn('수행 대상 없음', self.browser.evaluate(self.root + ".querySelector('.receiptHead').innerText"))
        self.button('기록 목록', '.bar')
        self.wait(self.root + ".querySelector('main')?.innerText.includes('수행 대상 없음')")

    def test_authored_multi_saves_only_the_selected_tool_enum_value(self):
        fixture, tool_id, record = self.phase3_authored_tool()
        ui = fixture['draft']['input_ui']['doc_types']
        schema = record['check']['input_schema']['properties']['doc_types']
        field = {'id': 'doc_types', 'name': ui['label'], 'type': 'multi', 'scope': 'run',
                 'required': True, 'source': {'shared_tool_id': tool_id}, 'authored_schema': schema,
                 'options': [{'value': k, 'label': label} for k, label in ui['option_labels'].items()]}
        key = self.open_published_job(
            mode='tool', shared_tool_id=tool_id, result_block='human_confirm', human_confirmation=True,
            inputs=[field], argument_bindings={'doc_types': {'input': 'doc_types'}},
            completion={'rule': fixture['workflow']['criteria']})
        self.button('업무 시작', '.aPrep')
        self.wait(self.root + ".querySelectorAll('.aPaper .aTick input:enabled').length === 3")
        self.inside('.aPaper .aTick:nth-of-type(2) input')
        self.wait(self.root + ".querySelectorAll('.aPaper .aTick input:checked').length === 1")
        self.button('입력 저장')
        self.wait(self.root + ".querySelector('[data-perform63]').innerText.includes('입력을 저장했습니다')")
        run = self.state(run_id=self.state(workflow_id=key)['runs'][0]['id'])['run']
        self.assertEqual(run['inputs']['doc_types'], ['test_result'])
        self.assertEqual(run['attempts'], [])

    def test_tool_checklist_records_only_required_items_of_current_attempt(self):
        self.bridge.result['items'] = [
            {'id': 'x', 'name': '장착 확인', 'required': True},
            {'id': 'hint', 'name': '참고 사항', 'required': False},
            {'id': 'y', 'title': '보전 확인'},
        ]
        key = self.open_published_job(
            mode='tool', result_block='checklist', human_confirmation=True,
            tool_reference={'tool_id': 'synthetic-read', 'function': 'read',
                            'revision': 1, 'content_hash': 'a' * 64, 'schema_hash': 'b' * 64},
            inputs=[], argument_bindings={})
        self.button('업무 시작', '.aPrep')
        self.button('작업 실행', '.aFoot')
        self.wait(self.root + ".querySelectorAll('.aList .aTick input:enabled').length === 2")
        self.bridge.allowed = False
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelector('.aPaper')?.innerText.includes('권한 다시 확인')")
        self.assertFalse(self.browser.evaluate("!!" + self.root + ".querySelector('.aList .aTick input')"))
        self.assertFalse(self.browser.evaluate("!!" + self.root + ".querySelector('.aChoices')"))
        self.bridge.allowed = True
        self.button('권한 다시 확인', '.aPaper')
        self.wait(self.root + ".querySelectorAll('.aList .aTick input:enabled').length === 2")
        for count in (1, 2):
            self.inside('.aList .aTick input:enabled')
            self.wait(self.root + f".querySelectorAll('.aList input:checked').length === {count}")
        self.wait(self.root + ".querySelector('.aRoad .done')")
        run = self.state(workflow_id=key)['runs'][0]
        self.assertEqual(len(self.bridge.calls), 1)
        self.assertEqual(run['jobs']['j']['status'], 'completed')
        self.assertEqual({(d['item_id'], d['attempt_id'], d['result_revision']) for d in run['jobs']['j']['decisions']},
                         {(k, run['attempts'][0]['id'], 1) for k in ('x', 'y')})

    def test_ai_waits_for_explicit_model_and_executes_only_that_choice(self):
        calls = []

        class Models:
            async def available(inner, actor):
                return [{'id': 'first', 'name': 'A'}, {'id': 'chosen', 'name': 'B'}]

            async def resolve(inner, actor, selected):
                return {'id': selected}

            async def propose(inner, actor, model_id, context, instruction):
                calls.append(model_id)
                return {'ok': True, 'context': {k: context[k] for k in ('context_id', 'target_id', 'revision', 'kind')},
                        'proposal': '합성 점검 결과'}

        self.server.workflow.operations.model = Models()
        key = self.open_published_job(mode='ai', result_block='ai_review', human_confirmation=True,
                                      instructions='점검 내용을 정리합니다.', inputs=[])
        self.button('업무 시작', '.aPrep')
        selector = '.aPaper select[aria-label="실행 모델"]'
        self.wait(self.root + ".querySelector(" + json.dumps(selector) + ")?.options.length === 3")
        self.assertEqual(self.browser.evaluate(self.root + ".querySelector(" + json.dumps(selector) + ").value"), '')
        self.assertTrue(self.browser.evaluate(self.root + ".querySelector('.aFoot button').disabled"))
        self.assertEqual(calls, [])
        self.choose(selector, 'chosen', root=self.root)
        self.button('작업 실행', '.aFoot')
        self.wait(self.root + ".querySelector('.aPaper')?.innerText.includes('합성 점검 결과')")
        self.assertEqual(calls, ['chosen'])
        self.assertEqual(len(self.state(workflow_id=key)['runs'][0]['attempts']), 1)

    def test_claimant_releases_partly_confirmed_work_without_erasing_prior_ticks(self):
        key = self.open_published_job(
            mode='human', result_block='checklist',
            confirmation_items=[{'id': 'a', 'name': '장착 확인'}, {'id': 'b', 'name': '보전 확인'}])
        self.button('업무 시작', '.aPrep')
        self.inside('.aList .aTick input:enabled')
        self.wait(self.root + ".querySelector('.aList input:checked')")
        before = self.state(workflow_id=key)['runs'][0]
        self.assertEqual(before['jobs']['j']['claim_actor'], self.server.user['id'])
        self.browser.evaluate("window.confirm=()=>true")
        self.button('맡기 해제', '.aPaper')
        self.wait(self.root + ".querySelector('.aFoot')?.innerText.includes('맡기를 해제했습니다')")
        after = self.state(run_id=before['id'])['run']
        self.assertIsNone(after['jobs']['j']['claim_actor'])
        self.assertEqual(before['jobs']['j']['decisions'], after['jobs']['j']['decisions'])
        self.assertEqual(after['jobs']['j']['status'], 'waiting_confirmation')
        self.assertEqual(self.browser.evaluate(self.root + ".querySelectorAll('.aList input:checked').length"), 1)
        successor = self.users['other-user']
        self.command('save_access', principal_kind='user', principal_id=successor['id'],
                     system_id='EMS', factory_id='*', roles=['participant'])
        completed = self.command('human_confirm', after['revision'], user=successor, run_id=after['id'],
                                 job_id='j', item_id='b', verdict='completed')['run']
        self.assertEqual(completed['jobs']['j']['status'], 'completed')
        self.assertEqual(len(completed['attempts']), 1)
        self.assertEqual({d['item_id']: d['actor_id'] for d in completed['jobs']['j']['decisions']},
                         {'a': self.server.user['id'], 'b': successor['id']})
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelectorAll('.aList input:checked').length === 2")
        self.assertNotIn('맡기 해제', self.browser.evaluate(self.root + ".querySelector('.aPaper').innerText"))

    def test_factory_settings_keep_inheritance_use_settings_revision_and_require_management(self):
        self.command('save_factory', factory_id='f1', system_id='EMS', name='조립 공장', attributes={})
        key = self.open_published_job(
            mode='human', result_block='human_confirm',
            inputs=[{'id': 'team', 'name': '담당조', 'type': 'text', 'scope': 'workflow', 'required': True},
                    {'id': 'site', 'name': '설비동', 'type': 'text', 'scope': 'factory', 'required': True}])
        self.command('save_settings', workflow_id=key, factory_id='', values={'team': '설비팀'})
        self.choose('.aPrep select[aria-label=공장]', 'f1', root=self.root)
        self.button('업무 시작', '.aPrep')
        self.wait(self.root + ".querySelector('.aPaper')?.innerText.includes('설비팀')")
        self.browser.evaluate("window.confirm=()=>true")
        self.button('설정 변경', '.aPaper')
        self.field('설비동 *', '지그동')
        self.button('설정 저장', '.sheet')
        self.wait(self.root + ".querySelector('.aFoot')?.innerText.includes('업무 설정을 저장했습니다')")
        state = self.state(workflow_id=key)
        self.assertEqual({r['factory_id']:r['values'] for r in state['workflow']['settings']},
                         {'': {'team': '설비팀'}, 'f1': {'site': '지그동'}})
        run = state['runs'][0]
        self.assertEqual(run['inputs'], {})
        self.assertEqual(run['jobs']['j']['effective_inputs'], {'team': '설비팀', 'site': '지그동'})
        self.button('설정 변경', '.aPaper')
        self.field('설비동 *', '내 변경')
        self.command('save_settings', 1, workflow_id=key, factory_id='f1', values={'site': '다른 담당자'})
        self.button('설정 저장', '.sheet')
        self.wait(self.root + ".querySelector('.sheet .aMessage.err')")
        self.assertEqual(self.browser.evaluate(self.root + ".querySelector('.sheet [aria-label=\"설비동 *\"]').value"), '내 변경')
        self.button('취소', '.sheet')
        self.command('save_access', principal_kind='user', principal_id=self.server.user['id'],
                     system_id='EMS', factory_id='*', roles=['participant'])
        self.server.user['role'] = 'user'
        self.inside('[aria-label="회차 새로고침"]')
        self.wait(self.root + ".querySelector('.aPaper')?.innerText.includes('다른 담당자')")
        self.assertNotIn('설정 변경', self.browser.evaluate(
            "Array.from(" + self.root + ".querySelectorAll('.aPaper button'), b=>b.innerText)"))
        self.button('완료', '.aChoices')
        self.button('판정 기록')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        self.assertEqual(self.state(run_id=run['id'])['run']['attempts'][0]['inputs'],
                         {'team': '설비팀', 'site': '다른 담당자'})

    def test_common_settings_fill_required_workflow_input_without_writing_run_values(self):
        key = self.open_published_job(
            mode='human', result_block='human_confirm',
            inputs=[{'id': 'area', 'name': '구역', 'type': 'text', 'scope': 'workflow', 'required': True}])
        self.button('업무 시작', '.aPrep')
        self.browser.evaluate("window.confirm=()=>true")
        self.button('설정 변경', '.aPaper')
        self.field('구역 *', '동관')
        self.button('설정 저장', '.sheet')
        self.wait(self.root + ".querySelector('.aFoot')?.innerText.includes('업무 설정을 저장했습니다')")
        self.button('완료', '.aChoices')
        self.button('판정 기록')
        self.wait(self.root + ".querySelector('.aRoad .done')")
        state = self.state(workflow_id=key)
        self.assertEqual(state['workflow']['settings'], [{'factory_id': '', 'values': {'area': '동관'}, 'revision': 1}])
        self.assertEqual(state['runs'][0]['inputs'], {})
        self.assertEqual(state['runs'][0]['attempts'][0]['inputs'], {'area': '동관'})
