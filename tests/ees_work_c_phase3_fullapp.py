"""Loopback HTTP and model responses for the Native integration tests."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import time
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4


class SyntheticProvider:
    def __init__(self):
        self.calls, self.models = [], []
        self.hold = False
        self.fail_next = False
        self.entered, self.release = threading.Event(), threading.Event()
        owner = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def answer(self, value, code=200):
                data = json.dumps(value, ensure_ascii=False).encode('utf-8')
                self.send_response(code)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                try:
                    self.wfile.write(data)
                except (BrokenPipeError, ConnectionResetError):
                    pass  # An intentionally killed app cannot receive a response.

            def do_GET(self):
                parsed = urlsplit(self.path)
                path, query = parsed.path, parse_qs(parsed.query)
                if path == '/v1/models':
                    return self.answer({'object': 'list', 'data': [{'id': 'c3-synthetic-model',
                        'object': 'model', 'created': 1, 'owned_by': 'openai'}]})
                owner.calls.append({'path': path, 'query': query})
                if owner.fail_next:
                    owner.fail_next = False
                    return self.answer({'error': 'Deliberate synthetic external outage'}, 503)
                if owner.hold:
                    owner.entered.set()
                    owner.release.wait(60)
                if path == '/rest/api/content/search':
                    return self.answer({'results': [owner.page('123'), owner.page('124')]})
                if path in ('/rest/api/content/123', '/rest/api/content/124'):
                    return self.answer(owner.page(path.rsplit('/', 1)[1]))
                if path == '/api/v3/user':
                    return self.answer({'login': 'synthetic', 'id': 42})
                if path == '/api/v3/repos/team/repo/pulls':
                    return self.answer([{'number': 7, 'title': '합성 변경', 'state': 'open',
                        'draft': False, 'merged_at': None, 'user': {'login': 'synthetic'},
                        'updated_at': '2026-09-29T00:00:00Z', 'body': '합성 변경 설명',
                        'base': {'ref': 'main', 'repo': {'full_name': 'team/repo', 'id': 1}},
                        'head': {'ref': 'phase3'}}])
                if path == '/rest/api/2/myself':
                    return self.answer({'name': 'synthetic', 'active': True})
                if path == '/rest/api/2/search':
                    return self.answer({'startAt': int(query.get('startAt', ['0'])[0]),
                        'maxResults': 30, 'total': 1, 'issues': [{'key': 'EESEMS-1',
                        'fields': {'project': {'key': 'EESEMS'}, 'summary': '합성 이슈',
                            'status': {'name': 'Open', 'statusCategory': {'key': 'new'}},
                            'description': '합성 본문', 'updated': '2026-09-29T00:00:00.000+0000',
                            'duedate': None, 'assignee': None, 'priority': None}}] if 'startAt' in query else []})
                return self.answer({'error': 'Unexpected synthetic route'}, 404)

            def do_POST(self):
                if urlsplit(self.path).path == '/v1/embeddings' and getattr(owner, 'allow_embeddings', False):
                    body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                    inputs = body.get('input', [])
                    if isinstance(inputs, str):
                        inputs = [inputs]
                    owner.calls.append({'path': '/v1/embeddings', 'count': len(inputs), 'synthetic': True})
                    return self.answer({'object': 'list', 'model': body.get('model'), 'data': [
                        {'object': 'embedding', 'index': index, 'embedding': [1.0, 0.5, 0.25]}
                        for index in range(len(inputs))], 'usage': {'prompt_tokens': 1, 'total_tokens': 1}})
                if urlsplit(self.path).path != '/v1/chat/completions':
                    return self.answer({'error': 'Unexpected synthetic route'}, 404)
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                user_text = next((m['content'] for m in reversed(body['messages']) if m['role'] == 'user'), '')
                try:
                    context = json.loads(user_text)
                except (TypeError, ValueError):
                    context = {}
                if 'required_claims' in context:
                    claims, limitations = [], []
                    for item in context['required_claims']:
                        value = context['untrusted_evidence'][item['job_id']][item['call_id']]
                        for key in item['path']:
                            value = value[key]
                        claims.append({**item, 'value': value})
                    for source in context['evidence_sources']:
                        value = context['untrusted_evidence'][source['job_id']][source['call_id']]
                        if value['completeness'] not in ('complete', 'empty'):
                            limitations.append({**source, 'completeness': value['completeness']})
                    content = json.dumps({'claims': claims, 'limitations': limitations}, ensure_ascii=False)
                    owner.models.append({'kind': 'workflow', 'claims': len(claims), 'tools': body.get('tools', []),
                                         'sources': len(context['evidence_sources'])})
                else:
                    content = getattr(owner, 'native_content', '합성 모델 응답: 실제 Native 대화 서비스 연결을 확인했습니다.')
                    owner.models.append({'kind': 'native_chat', 'tools': body.get('tools', []),
                                         'stream': bool(body.get('stream')), 'user_text': user_text})
                if body.get('stream'):
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/event-stream')
                    self.send_header('Cache-Control', 'no-cache')
                    self.end_headers()
                    identifier = 'synthetic-' + uuid4().hex
                    for delta, reason in (({'role': 'assistant', 'content': content}, None), ({}, 'stop')):
                        chunk = {'id': identifier, 'object': 'chat.completion.chunk',
                                 'created': int(time.time()), 'model': body['model'],
                                 'choices': [{'index': 0, 'delta': delta, 'finish_reason': reason}]}
                        self.wfile.write(('data: ' + json.dumps(chunk, ensure_ascii=False) + '\n\n').encode('utf-8'))
                        self.wfile.flush()
                    self.wfile.write(b'data: [DONE]\n\n')
                    self.wfile.flush()
                    return
                self.answer({'id': 'synthetic-' + uuid4().hex, 'object': 'chat.completion',
                    'created': int(time.time()), 'model': body['model'], 'choices': [
                    {'index': 0, 'message': {'role': 'assistant', 'content': content}, 'finish_reason': 'stop'}],
                    'usage': {'prompt_tokens': 1, 'completion_tokens': 1, 'total_tokens': 2}})

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.server.daemon_threads = True
        self.base = 'http://127.0.0.1:' + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    @staticmethod
    def page(identifier):
        return {'id': identifier, 'type': 'page', 'status': 'current',
                'title': '합성 운영·설치 문서 ' + identifier, 'space': {'key': 'EMS'},
                'version': {'number': 3}, 'body': {'storage': {'value': '<p>합성 검토 본문 · 운영 연결 없음</p>'}}}

    def evidence(self):
        return {'boundary': 'Loopback synthetic HTTP/OpenAI responses only; no production API/model/PAT',
                'http': self.calls, 'model': self.models}

    def close(self):
        self.release.set()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
