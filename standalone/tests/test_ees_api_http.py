"""HTTP wire contract, trust boundaries and independent mutation observations."""

import base64
import io
import json
import os
import unittest
from unittest.mock import MagicMock, patch

from ees.engine import api_http as http

MIB = 1024 * 1024
FILE_LIMIT = 30 * MIB
WIRE_LIMIT = 40 * MIB + 8192


def connection(data, length=None):
    conn = MagicMock()
    response = conn.getresponse.return_value
    response.status = 200
    response.headers = http.http.client.HTTPMessage()
    if length is not None:
        response.headers["Content-Length"] = str(length)
    response.getheader.side_effect = response.headers.get
    response.read1.side_effect = io.BytesIO(data).read1
    return conn


class ApiHttpTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.base = "https://service.test:8443/api"
        self.config = {
            "base_url": self.base,
            "actor_ids": ["u"],
            "user_credential_headers": {"u": {"Authorization": "TEST_SERVICE_TOKEN"}},
        }
        self.actor = {"id": "u"}
        self.op = {
            "id": "op-1",
            "service_id": "svc",
            "method": "GET",
            "url": self.base + "/rows/{id}?fixed=yes&range={period}",
            "inputs": [
                {"name": "key", "wire_name": "id", "in": "path", "type": "string", "required": True},
                {"name": "period", "wire_name": "range", "in": "query", "type": "array", "required": False},
            ],
            "result_path": "page.results",
            "fields": [{"path": "meta.name", "type": "string", "label": "Name"}],
        }
        self.args = {"key": "열 A", "period": ["a b", "b/c"]}
        self.enterContext(patch.dict(os.environ, {"TEST_SERVICE_TOKEN": "Bearer actual-secret"}))
        self.install_config()

    def install_config(self):
        self.enterContext(patch.dict(os.environ, {"EES_WORK_API_SERVICES": json.dumps({"svc": self.config})}))

    async def test_wire_path_query_mapping_selection_redaction_and_service_auth(self):
        def exchange(origin, method, path, headers, body):
            self.assertEqual(origin, ("https", "service.test", 8443))
            self.assertEqual(method, "GET")
            self.assertEqual(path, "/api/rows/%EC%97%B4%20A?fixed=yes&range=a+b&range=b%2Fc")
            self.assertEqual(headers["Authorization"], "Bearer actual-secret")
            self.assertIsNone(body)
            return 200, b'{"page":{"results":[{"meta":{"name":"actual-secret"},"unrelated":"private"}]}}'

        with patch.object(http, "_exchange", exchange):
            for wire_inputs in (
                (self.op["inputs"], self.args),
                (
                    [self.op["inputs"][0], {**self.op["inputs"][1], "name": "range"}],
                    {"key": "열 A", "range": ["a b", "b/c"]},
                ),
            ):
                response = await http.invoke_http(
                    {**self.op, "inputs": wire_inputs[0]}, wire_inputs[1], self.actor
                )
                self.assertEqual(response["field_labels"], {"meta.name": "Name"})
                self.assertEqual(response["items"][0]["row"], {"meta.name": "[가림]"})
                self.assertNotIn("private", json.dumps(response))

    async def test_foreign_address_traversal_credential_scope_and_read_method_override_block_io(self):
        with patch.object(http, "_exchange") as call:
            for address in (
                "https://other.test/api",
                "https://service.test:8443/apix",
                self.base + "/%252e%252e/admin",
                self.base + "/x%2f..%2fadmin",
                "https://user@service.test:8443/api",
                self.base + "/x?access_token=private",
            ):
                with self.subTest(address=address), self.assertRaises(http.WorkflowError):
                    await http.invoke_http({**self.op, "url": address}, self.args, self.actor)
            with self.assertRaises(http.WorkflowError):
                await http.invoke_http(self.op, self.args, {"id": "other"})
            for header in ("Host", "X-HTTP-Method-Override", "Authorization", "Forwarded", "X-Original-URL"):
                with self.subTest(header=header), self.assertRaises(http.WorkflowError):
                    operation = {
                        **self.op,
                        "inputs": self.op["inputs"]
                        + [{"name": "custom", "wire_name": header, "in": "header", "type": "string"}],
                    }
                    await http.invoke_http(operation, {**self.args, "custom": "POST"}, self.actor)
            call.assert_not_called()

    async def test_http_requires_an_explicit_service_actor_and_exact_method_and_template(self):
        self.base = "http://service.test:8095/api"
        self.config.update(base_url=self.base + "/", http_credential_routes=["GET /rows/{id}", "GET /spec"])
        self.op["url"] = self.base + "/rows/{id}?fixed=yes&range={period}"
        self.install_config()
        origin, method, path, headers, _, _ = http.prepare_request(self.op, self.args, self.actor)
        self.assertEqual(origin, ("http", "service.test", 8095))
        self.assertEqual(method, "GET")
        self.assertEqual(path, "/api/rows/%EC%97%B4%20A?fixed=yes&range=a+b&range=b%2Fc")
        self.assertEqual(headers["Authorization"], "Bearer actual-secret")
        with patch.object(http, "_exchange") as call:
            for changes in (
                {"method": "POST"},
                {"service_id": "unconfigured"},
                {"url": self.base + "/rows/{id}/child"},
                {"url": self.base + "/Rows/{id}"},
                {"url": self.base + "/rows/{other}"},
                {"url": self.base + "/rows/%2e%2e/spec"},
                {"url": self.op["url"].replace("8095", "8096")},
                {"url": self.op["url"].replace("service.test", "other.test")},
                {"url": self.op["url"].replace("http:", "https:")},
            ):
                with self.subTest(changes=changes), self.assertRaises(http.WorkflowError):
                    await http.invoke_http({**self.op, **changes}, self.args, self.actor)
            with self.assertRaises(http.WorkflowError):
                await http.fetch_spec(self.base + "/spec", service_id="svc", actor=self.actor)
            for value in ("../spec", "..", "nested/path", "a%2Fb", "abc#fragment"):
                with self.subTest(value=value), self.assertRaises(http.WorkflowError):
                    await http.invoke_http(self.op, {"key": value}, self.actor)
            baseline = self.config
            for config in (
                {"actor_ids": None},
                {"actor_ids": ["other"]},
                {"http_credential_routes": True},
                {"http_credential_routes": "GET /rows/{id}"},
                {"http_credential_routes": ["GET /*"]},
                {"http_credential_routes": []},
                {"user_credential_headers": {}, "credential_headers": {"X-API-Key": "TEST_SERVICE_TOKEN"}},
            ):
                with self.subTest(config=config), self.assertRaises(http.WorkflowError):
                    self.config = {**baseline, **config}
                    self.install_config()
                    await http.invoke_http(self.op, self.args, self.actor)
            call.assert_not_called()

    async def test_trial_preview_and_independent_mutation_status_and_effect(self):
        self.op.update(
            method="POST",
            url=self.base + "/jobs",
            inputs=[{"name": "code", "wire_name": "item.code", "in": "body", "type": "string", "required": True}],
            fields=[],
            result_path="",
        )
        criterion = {"check": "backup-complete"}
        self.config["observations"] = {
            "op-1": {
                "correlation_header": "X-Request-ID",
                "job_number_field": "jobId",
                "status": {
                    "url": self.base + "/jobs/{id}",
                    "field": "state",
                    "states": {"done": "reported_complete"},
                },
                "effect": {
                    "url": self.base + "/evidence/{id}",
                    "field": "verified",
                    "equals": True,
                    "criterion": criterion,
                },
            }
        }
        self.install_config()
        log = []

        def exchange(origin, method, path, headers, body):
            log.append((method, path))
            if method == "POST":
                self.assertEqual(headers["X-Request-ID"], "request-correlation")
                self.assertEqual(json.loads(body), {"item": {"code": "A"}})
                return 202, b'{"jobId":"job-51"}'
            return 200, (b'{"state":"done"}' if path.startswith("/api/jobs/") else b'{"verified":true}')

        with patch.object(http, "_exchange", exchange):
            preview = await http.invoke_http(self.op, {"code": "A"}, self.actor, preview=True)
            self.assertTrue(preview["preview"])
            self.assertFalse(log)
            response = await http.invoke_http(
                self.op, {"code": "A"}, self.actor, correlation_id="request-correlation"
            )
            self.assertEqual(response["job_number"], "job-51")
            request = {"job_number": "job-51", "effect_criterion": criterion}
            self.assertEqual(
                await http.observe_http(self.op, self.actor, request), {"state": "reported_complete"}
            )
            self.assertTrue((await http.observe_http(self.op, self.actor, request, effect=True))["satisfied"])
            with self.assertRaises(http.WorkflowError):
                await http.observe_http(
                    self.op, self.actor, {**request, "effect_criterion": {"check": "different"}}, effect=True
                )
        self.assertEqual(
            log, [("POST", "/api/jobs"), ("GET", "/api/jobs/job-51"), ("GET", "/api/evidence/job-51")]
        )

    async def test_empty_missing_partial_and_http_error_are_distinct(self):
        expected = [
            (200, b'{"page":{"results":[]}}', "succeeded", "empty"),
            (200, b'{"partial":true,"page":{"results":[]}}', "partial", "partial"),
            (503, b"remote-secret", "failed", "unknown"),
        ]
        for status, body, outcome, completeness in expected:
            with patch.object(http, "_exchange", return_value=(status, body)):
                result = await http.invoke_http(self.op, self.args, self.actor)
                self.assertEqual((result["status"], result["completeness"]), (outcome, completeness))
                self.assertNotIn("remote-secret", json.dumps(result))
        with patch.object(http, "_exchange", return_value=(200, b'{"page":{"results":[{"other":1}]}}')):
            with self.assertRaises(http.WorkflowError) as caught:
                await http.invoke_http(self.op, self.args, self.actor)
        self.assertEqual(caught.exception.code, "api_result_mapping_invalid")

    def test_api_response_reads_thirty_mib_even_without_content_length(self):
        origin = ("http", "service.test", 80)
        payload = b'{"status":"ok"}'.ljust(FILE_LIMIT)
        conn = connection(payload)
        with patch.object(http.http.client, "HTTPConnection", return_value=conn):
            status, raw = http._exchange(origin, "GET", "/api", {}, None)
        self.assertEqual(status, 200)
        self.assertEqual(len(raw), FILE_LIMIT)
        self.assertTrue(raw == payload)
        conn.close.assert_called_once()
        op = {"fields": [{"path": "status", "type": "string"}]}
        result = http._project_response(op, None, "GET", status, raw, (), {})
        self.assertEqual(result["items"][0]["row"], {"status": "ok"})

    def test_api_wire_limit_checks_declared_and_actual_bytes(self):
        over = WIRE_LIMIT + 1
        oversized = b"x" * over
        for length, data, expected in (
            (over, b"{}", "api_response_too_large"),
            (None, oversized, "api_response_too_large"),
            (1, oversized, "api_response_too_large"),
            (90, b"{}", "api_io_unknown"),
            (-1, b"{}", "api_response_invalid"),
            ("invalid", b"{}", "api_response_invalid"),
        ):
            with self.subTest(length=length):
                conn = connection(data, length)
                with (
                    patch.object(http.http.client, "HTTPConnection", return_value=conn),
                    self.assertRaises(http.WorkflowError) as caught,
                ):
                    http._exchange(("http", "service.test", 80), "GET", "/api", {}, None)
                self.assertEqual(caught.exception.code, expected)
                if data is not oversized and expected != "api_io_unknown":
                    conn.getresponse.return_value.read1.assert_not_called()
                conn.close.assert_called_once()

    def test_no_body_responses_ignore_advertised_size_and_errors_keep_small_limit(self):
        origin = ("http", "service.test", 80)
        for method, status in [("HEAD", 200), ("GET", 204)]:
            conn = connection(b"", WIRE_LIMIT + 1)
            conn.getresponse.return_value.status = status
            with self.subTest(method=method), patch.object(http.http.client, "HTTPConnection", return_value=conn):
                self.assertEqual(http._exchange(origin, method, "/api", {}, None), (status, b""))
        conn = connection(b"!" * (MIB + 1))
        conn.getresponse.return_value.status = 500
        with (
            patch.object(http.http.client, "HTTPConnection", return_value=conn),
            self.assertRaises(http.WorkflowError) as caught,
        ):
            http._exchange(origin, "GET", "/api", {}, None)
        self.assertEqual(caught.exception.code, "api_response_too_large")

    def test_ordinary_json_limit_counts_utf8_bytes(self):
        # One byte over the limit, with a character count below it.
        payload = '{"label":"한글'.encode().ljust(FILE_LIMIT - 1, b"!") + b'"}'
        with self.assertRaises(http.WorkflowError) as caught:
            http._project_response({}, None, "GET", 200, payload, (), {})
        self.assertEqual(caught.exception.code, "api_response_too_large")

    def test_base64_file_limit_and_discovery_do_not_copy_the_file_into_inspection(self):
        def response(size):
            encoded = base64.b64encode(bytes(size))
            return b'{"status":"ok","fileName":"test.xlsx","fileData":"' + encoded + b'","token":"private"}'

        inspection = {}
        result = http._project_response(
            {},
            None,
            "POST",
            200,
            response(FILE_LIMIT).ljust(WIRE_LIMIT),
            (),
            {},
            discover=True,
            inspection=inspection,
        )
        self.assertEqual(result["status"], "succeeded")
        for view in (result["observed"], inspection["response"]):
            self.assertEqual(view["status"], "ok")
            self.assertEqual(view["fileName"], "test.xlsx")
            self.assertNotIn("token", view)
            self.assertLess(len(json.dumps(view).encode()), 96_000)
        self.assertTrue(inspection["notice"])
        too_large = response(FILE_LIMIT + 1)
        self.assertLess(len(too_large), WIRE_LIMIT)
        with self.assertRaises(http.WorkflowError) as caught:
            http._project_response({}, None, "POST", 200, too_large, (), {})
        self.assertEqual(caught.exception.code, "api_response_too_large")

    async def test_larger_responses_do_not_raise_spec_request_or_stored_result_limits(self):
        conn = connection(b" " * (MIB + 1))
        with (
            patch.object(http.http.client, "HTTPSConnection", return_value=conn),
            self.assertRaises(http.WorkflowError) as caught,
        ):
            await http.fetch_spec(self.base + "/spec", "svc", self.actor)
        self.assertEqual(caught.exception.code, "api_response_too_large")
        op = dict(
            self.op,
            method="POST",
            url=self.base + "/post",
            inputs=[],
            request_settings={"body": {"x": "z" * MIB}},
        )
        with self.assertRaises(http.WorkflowError) as caught:
            http.prepare_request(op, {}, self.actor)
        self.assertEqual(caught.exception.code, "api_input_too_large")
        op = {"fields": [{"path": "note", "type": "string"}]}
        with self.assertRaises(http.WorkflowError) as caught:
            http._project_response(op, None, "GET", 200, b'{"note":"' + b"!" * 256_001 + b'"}', (), {})
        self.assertEqual(caught.exception.code, "api_response_too_large")

    async def test_trial_and_execution_use_the_same_large_response_without_storing_raw_data(self):
        payload = json.dumps(
            {
                "page": {"results": [{"meta": {"name": "test.xlsx"}, "fileData": "A" * (2 * MIB)}]},
            }
        ).encode()
        inspection = {}
        with patch.object(http, "_exchange", return_value=(200, payload)):
            trial = await http.invoke_http(
                self.op, self.args, self.actor, discover=True, trial=True, inspection=inspection
            )
            result = await http.invoke_http(self.op, self.args, self.actor)
        self.assertEqual(trial["observed"]["page"]["results"], [{"meta": {"name": "test.xlsx"}}])
        self.assertEqual(result["items"][0]["row"], {"meta.name": "test.xlsx"})
        self.assertNotIn("fileData", json.dumps([trial, result, inspection]))
        self.assertIn("생략", inspection["notice"])

    def test_normal_trial_inspection_keeps_fields_larger_than_discovery_limit(self):
        payload = {"note": "b" * 99_000}
        inspection = {}
        op = {"fields": [{"path": "note", "type": "string"}]}
        result = http._project_response(
            op, None, "GET", 200, json.dumps(payload).encode(), (), {}, inspection=inspection
        )
        self.assertEqual(result["items"][0]["row"], payload)
        self.assertEqual(inspection["response"], payload)
        self.assertNotIn("notice", inspection)

    def test_selected_parent_objects_share_a_budget_before_serialization(self):
        op = {
            "result_path": "groups[].rows[]",
            "fields": [{"path": "groups[].metadata", "type": "object"}],
        }
        raw = json.dumps({"groups": [{"metadata": {"note": "a" * 90_000}, "rows": [{}] * 500}]}).encode()
        with patch.object(http, "_wire") as encode, self.assertRaises(http.WorkflowError) as caught:
            http._project_response(op, None, "GET", 200, raw, (), {})
        self.assertEqual(caught.exception.code, "api_response_too_large")
        encode.assert_not_called()

    def test_large_json_structure_guard_ignores_delimiters_inside_strings(self):
        op = {"fields": [{"path": "ok", "type": "boolean"}]}
        payload = json.dumps({"ok": True, "data": '[,{"' * 260_000}).encode()
        result = http._project_response(op, None, "GET", 200, payload, (), {})
        self.assertTrue(result["items"][0]["row"]["ok"])
        dense = b'{"ok":true,"data":[' + b"0," * 250_000 + b"0]}"
        with self.assertRaises(http.WorkflowError) as caught:
            http._project_response(op, None, "GET", 200, dense.ljust(MIB + 1), (), {})
        self.assertEqual(caught.exception.code, "api_response_too_large")

    async def test_redirects_are_never_followed_and_specs_use_same_deployment_registry(self):
        conn = MagicMock()
        conn.getresponse.return_value.status = 307
        with patch.object(http.http.client, "HTTPSConnection", return_value=conn):
            with self.assertRaises(http.WorkflowError) as caught:
                await http.fetch_spec(self.base + "/openapi.json", "svc", self.actor)
            self.assertEqual(caught.exception.code, "api_redirect_refused")
            self.assertEqual(conn.request.call_count, 1)
            conn.close.assert_called_once()

    async def test_whole_json_body_and_scalar_result_keep_json_types(self):
        for kind, value in [
            ("array", []),
            ("object", {}),
            ("boolean", False),
            ("string", ""),
            ("number", 0),
            ("null", None),
        ]:
            operation = {
                **self.op,
                "method": "POST",
                "url": self.base + "/value",
                "result_path": "",
                "fields": [{"path": "$", "root_value": True, "type": "string"}],
                "inputs": [{"name": "body", "in": "body", "required": True, "whole_body": True, "type": kind}],
            }
            with (
                self.subTest(kind=kind),
                patch.object(http, "_exchange", return_value=(200, b'"success"')) as send,
            ):
                result = await http.invoke_http(operation, {"body": value}, self.actor)
                self.assertEqual(json.loads(send.call_args.args[-1]), value)
                self.assertEqual(result["items"][0]["row"], {"$": "success"})

    async def test_new_catalog_service_resolves_unique_approved_origin_and_prefix(self):
        op = {**self.op, "service_id": "new-catalog-uuid"}
        with patch.object(http, "_exchange", return_value=(200, b'{"page":{"results":[]}}')) as send:
            result = await http.invoke_http(op, self.args, self.actor)
            self.assertEqual(result["completeness"], "empty")
            self.assertEqual(
                await http.fetch_spec(self.base + "/spec", "new-catalog-uuid", self.actor),
                '{"page":{"results":[]}}',
            )
            self.assertEqual(send.call_count, 2)
            for args in send.call_args_list:
                self.assertEqual(args.args[3]["Authorization"], "Bearer actual-secret")

    async def test_explicit_service_and_ambiguous_or_denied_target_never_fallback(self):
        op = {**self.op, "service_id": "catalog-id"}
        configs = [
            {"catalog-id": {"base_url": "https://other.test"}, "approved": self.config},
            {"catalog-id": {**self.config, "actor_ids": ["another"]}, "approved": self.config},
            {"catalog-id": {**self.config, "user_credential_headers": {}}, "approved": self.config},
            {"old": self.config, "new": {**self.config, "actor_ids": ["another"]}},
            {"approved": {**self.config, "actor_ids": ["another"]}},
            {"different": {"base_url": self.base + "/different"}},
        ]
        with patch.object(http, "_exchange") as send:
            for config in configs:
                with (
                    self.subTest(keys=list(config)),
                    patch.dict(os.environ, {"EES_WORK_API_SERVICES": json.dumps(config)}),
                ):
                    with self.assertRaises(http.WorkflowError):
                        await http.invoke_http(op, self.args, self.actor)
                    with self.assertRaises(http.WorkflowError):
                        await http.fetch_spec(self.base + "/spec", "catalog-id", self.actor)
            send.assert_not_called()
