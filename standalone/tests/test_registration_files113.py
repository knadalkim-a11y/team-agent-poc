"""Trial response bytes belong to one authorized probe and are never saved in the catalog."""

import base64
import json

import pytest

from ees.storage import WORK, transaction

from .test_accounts import EMAIL, client_for, send, sign_in
from .test_accounts import site as site
from .test_file_probe109 import PROBE, connect, contract, trial
from .test_file_probe109 import receiver as receiver
from .test_http109 import contract as query_contract
from .test_http109 import gateway109 as gateway109
from .test_inspection110 import save_post

pytestmark = pytest.mark.anyio
PDF = b"%PDF-1.5\nsynthetic-response-113\n%%EOF\n"
ENCODED = base64.b64encode(PDF).decode()
FILE = {
    "kind": "base64",
    "path": ["data", "fileData"],
    "name_path": ["data", "fileName"],
    "media_type": "application/pdf",
}


async def test_file_hints_detected_on_registration_are_versioned_separately_from_trial(site, gateway109):
    app, root, password = site
    g = gateway109
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        initial = await save_post(admin, g)
        api = query_contract(initial["service_id"], g.url)
        api.update(name="보고서 생성", fields=[{"path": "code", "type": "string"}], result_path="")
        g.failure = (
            200,
            {"code": "ready", "data": {"fileName": "report.pdf", "fileData": ENCODED}, "token": g.secret},
        )
        for declared in (False, True):
            if declared:
                api["response_files"] = [FILE]
            out = await send(
                admin, "api_probe", api=api, arguments={"params_ids": "probe-test"}, inspect=True, discover=True
            )
            assert out["result"]["observed"] == {"code": "ready", "data": {"fileName": "report.pdf"}}
            (file,) = out["inspection"]["files"]
            assert file["declared"] is declared and file["base64"] == ENCODED
            assert file["rule"] == FILE and file["name"] == "report.pdf"
            assert g.secret not in str(out)
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["response_files"] == [FILE]
        result = await send(
            admin,
            "api_test",
            api_id=saved["id"],
            version=saved["version"],
            expected_revision=saved["revision"],
            arguments={"params_ids": "probe-test"},
            inspect=True,
            transient=True,
        )
        assert result["result"]["items"][0]["row"] == {"code": "ready"}
        assert ENCODED not in str(result)
        updated = await send(
            admin,
            "api_save",
            api=dict(api, id=saved["id"], response_files=[]),
            expected_revision=saved["revision"],
        )
        assert updated["api"]["version"] == 2 and "response_files" not in updated["api"]
        with transaction(root / WORK) as db:
            dump = "\n".join(db.iterdump())
        assert all(s not in dump for s in (ENCODED, "probe-test", "report.pdf", g.secret))


async def test_upload_receives_binary_or_json_without_replaying_the_request(site, receiver):
    app, root, password = site
    async with client_for(app) as admin:
        await sign_in(admin, EMAIL, password)
        api = contract(await connect(admin, receiver), receiver.url)
        receiver.response_type = "application/pdf"
        receiver.disposition = "attachment; filename*=UTF-8''%ED%99%95%EC%9D%B8.pdf"
        receiver.response_body = PDF
        out = await admin.post(PROBE, json=trial(api, inspect=True))
        assert out.status_code == 200, out.text[:300]
        reply = out.json()
        (file,) = reply["inspection"]["files"]
        assert file["base64"] == ENCODED and file["name"] == "확인.pdf"
        assert file["declared"] is False
        assert "observed" not in reply["result"]
        api["response_files"] = [file["rule"]]
        saved = (await send(admin, "api_save", api=api))["api"]
        assert saved["response_files"] == [{"kind": "binary", "media_type": "application/pdf"}]
        assert len(receiver.hits) == 1
        del receiver.disposition
        receiver.response_type = "application/json"
        receiver.response_body = json.dumps({"data": {"fileData": ENCODED, "fileName": "보고서.pdf"}}).encode()
        out = await admin.post(PROBE, json=trial(api, inspect=True))
        assert out.status_code == 200 and len(receiver.hits) == 2
        reply = out.json()
        assert reply["inspection"]["files"][0]["rule"] == FILE
        assert reply["result"]["observed"] == {"data": {"fileName": "보고서.pdf"}}
        with transaction(root / WORK) as db:
            assert ENCODED not in "\n".join(db.iterdump())
