"""File inspection is local and leaves only serializable field references in the saved rule."""

import base64
import io
import json
import zipfile

import pytest

from ees.engine import api_http, response_files
from ees.engine.authoring import WorkflowError
from ees.engine.response_files import inspect_files, is_file_response, normalize_files


def b64(raw):
    return base64.b64encode(raw).decode("ascii")


PDF = b"%PDF-1.7\nsample\n%%EOF"
PNG = b"\x89PNG\r\n\x1a\n..."
PDF_RULE = {"kind": "binary", "media_type": "application/pdf"}
MULTI = {"kind": "multipart", "media_type": "multipart/mixed"}
MIME = {"content-type": 'multipart/mixed; boundary="sample"'}
PARTS = (
    b'--sample\r\nContent-Type: application/json\r\n\r\n{"status": "ok"}\r\n'
    b'--sample\r\nContent-Disposition: attachment; filename="one.pdf"\r\nContent-Type: application/pdf\r\n\r\n'
    + PDF
    + b'\r\n--sample\r\nContent-Disposition: attachment; filename="two.png"\r\nContent-Type: image/png\r\n\r\n'
    + PNG
    + b"\r\n--sample--\r\n"
)


@pytest.mark.parametrize(
    "bad",
    [
        None,
        [],
        {},
        [None],
        [PDF_RULE] * 2,
        [{"kind": "binary", "path": []}],
        [{"kind": "url", "url": "https://files.example.org/never"}],
        [{"kind": "base64", "path": ["token", "data"]}],
        [{"kind": "base64", "path": ["__proto__"]}],
        [{"kind": "base64", "path": [False]}],
        [{"kind": "base64", "path": [-1]}],
        [{"kind": "base64", "path": ["items", "*", "file"], "name_path": ["others", "*", "name"]}],
        [{"kind": "base64", "path": ["data"], "name_path": ["data"]}],
        [{"kind": "base64", "path": ["a"] * 13}],
        [{"kind": "base64", "path": ["file"], "base64": "YQ=="}],
        [{"kind": "binary", "media_type": "application/pdf\r\nX-Extra: value"}],
        [{"kind": "binary", "media_type": "multipart/mixed"}],
        [{"kind": "base64", "path": [i]} for i in range(13)],
    ],
)
def test_invalid_mappings(bad):
    with pytest.raises(WorkflowError) as error:
        normalize_files(bad)
    assert error.value.code == "api_invalid"


def test_wildcards_preserve_names_and_never_join_sibling_rows():
    rule = {"kind": "base64", "path": ["a", "*", "report"], "name_path": ["a", "*", "label"]}
    hints = normalize_files([rule])
    doc = {
        "a": [{"label": "가.txt", "report": b64(b"one")}, {"label": "나.txt", "report": b64(b"two")}],
        "count": 2,
    }
    preview, files = inspect_files(doc, b"", {}, hints, (), detect=False)
    assert preview == {"a": [{"label": "가.txt"}, {"label": "나.txt"}], "count": 2}
    assert [(f["name"], f["base64"]) for f in files] == [("가.txt", b64(b"one")), ("나.txt", b64(b"two"))]
    assert all(f["declared"] and f["rule"] == rule for f in files)
    assert "report" in doc["a"][0]
    assert normalize_files([files[0]["rule"]]) == [rule]
    assert inspect_files(preview, b"", {}, hints, (), detect=False) == (preview, [])


def test_top_level_and_scalar_array_keep_positions():
    preview, files = inspect_files(b64(PDF), b"", {}, [{"kind": "base64", "path": []}], ())
    assert preview == {} and files[0]["declared"]
    preview, files = inspect_files(
        [b64(PNG), b64(PDF)], b"", {}, [{"kind": "base64", "path": [1]}], (), detect=False
    )
    assert preview == [b64(PNG), None] and files[0]["name"] == "download.pdf"
    assert len(files) == 1 and files[0]["size"] == len(PDF)


def test_undeclared_workbook_and_csv_detected_only_at_registration():
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("xl/workbook.xml", "<workbook/>")
    xlsx = b64(buffer.getvalue())
    doc = {
        "files": [
            {"fileName": "실적.xlsx", "fileData": xlsx},
            {"fileName": "parts.csv", "fileData": b64(b"a,b\n1,2")},
        ],
        "ok": True,
    }
    preview, files = inspect_files(doc, b"", {}, [], ())
    assert preview == {"files": [{"fileName": "실적.xlsx"}, {"fileName": "parts.csv"}], "ok": True}
    assert files[0]["media_type"].endswith("spreadsheetml.sheet") and files[1]["media_type"] == "text/csv"
    assert files[0]["base64"] == xlsx and all(not f["declared"] for f in files)
    assert files[0]["rule"]["name_path"] == ["files", "*", "fileName"]
    assert files[0]["rule"]["path"] == ["files", "*", "fileData"]
    assert inspect_files(doc, b"", {}, [], (), detect=False) == (doc, [])


def test_unknown_strings_urls_and_secret_columns_are_not_files():
    doc = {
        "label": b64(b"just text"),
        "url": "https://example.com/data.xlsx",
        "fileName": "data.xlsx",
        "fileData": b64(bytes(4096)),
        "nested": {"fileName": "log.txt", "data": "done", "id": "MTIz"},
        "broken": {"fileName": "log.csv", "content": "not valid"},
        "token": {"data": b64(PDF)},
        "__proto__": {"report": b64(PDF)},
        "columns": ["apiKey"],
        "rows": [[b64(PDF)]],
    }
    _, files = inspect_files(doc, b"", {}, [], ())
    assert not files


def test_reflected_credentials_in_decoded_bytes_names_and_paths_are_blocked():
    secrets = ("Bearer login-8239184",)
    payload = b64(b"%PDF-1.7\nlogin-8239184")
    preview, files = inspect_files({"data": payload}, b"", {}, [], secrets)
    assert not files and "data" not in preview
    assert not inspect_files(None, b"Authorization: Bearer hidden", {"content-type": "text/csv"}, [], ())[1]
    assert not inspect_files({"login-8239184": b64(PDF)}, b"", {}, [], secrets)[1]
    headers = {"content-type": "application/pdf", "content-disposition": "attachment; filename=login-8239184.pdf"}
    _, files = inspect_files(None, PDF, headers, [], secrets)
    assert "login-8239184" not in str(files)


def test_binary_headers_and_fallback_rules():
    headers = {
        "content-type": "application/pdf; charset=utf-8",
        "content-disposition": "attachment; filename*=UTF-8''%EC%9E%90%EB%A3%8C.pdf",
    }
    assert is_file_response(headers)
    assert not is_file_response({"content-type": "application/problem+json"})
    assert not is_file_response({"content-type": "text/plain"})
    assert is_file_response({"content-type": "text/plain"}, [{"kind": "binary", "media_type": "text/plain"}])
    assert is_file_response({}, [PDF_RULE])
    _, files = inspect_files(None, PDF, headers, [PDF_RULE], ())
    assert files == [
        {
            "rule": PDF_RULE,
            "media_type": "application/pdf",
            "name": "자료.pdf",
            "size": len(PDF),
            "base64": b64(PDF),
            "declared": True,
        }
    ]
    _, files = inspect_files(None, PDF, {"content-disposition": 'attachment; filename="../../bad.pdf"'}, [], ())
    assert files[0]["name"] == "download.pdf" and not files[0]["declared"]
    assert inspect_files(None, b"unstructured error", {}, [], ()) == (None, [])
    assert inspect_files(None, PDF, {}, [], ())[1][0]["rule"] == PDF_RULE
    assert inspect_files(None, PDF, {}, [PDF_RULE], (), detect=False)[1][0]["declared"]


@pytest.mark.parametrize("headers", [MIME, {}])
def test_multipart_parts_preserve_exact_bytes(headers):
    preview, files = inspect_files(None, PARTS, headers, [MULTI], (), detect=False)
    assert preview is None and len(files) == 2
    assert all(f["declared"] and f["rule"] == MULTI for f in files)
    assert [(f["name"], f["base64"]) for f in files] == [("one.pdf", b64(PDF)), ("two.png", b64(PNG))]


def test_malformed_parts_and_oversized_files_fail_closed(monkeypatch):
    with pytest.raises(WorkflowError) as error:
        inspect_files(None, PARTS[:-14], MIME, [], ())
    assert error.value.code == "api_response_invalid"
    with pytest.raises(WorkflowError) as error:
        inspect_files([b64(PDF)] * 13, b"", {}, [], ())
    assert error.value.code == "api_response_too_large"
    monkeypatch.setattr(response_files.workbooks, "MAX_UPLOAD", len(PDF) - 1)
    with pytest.raises(WorkflowError) as error:
        inspect_files(None, PDF, {}, [], ())
    assert error.value.code == "api_response_too_large"


def test_discovery_returns_download_only_in_the_ephemeral_inspection():
    contents = b64(PDF)
    raw = json.dumps({"fileName": "A.pdf", "data": contents, "status": "ok"}).encode()
    inspection = {}
    result = api_http._project_response(
        {},
        None,
        "GET",
        200,
        raw,
        (),
        {},
        discover=True,
        inspection=inspection,
        response_headers={"content-type": "application/json"},
    )
    assert inspection["files"][0]["base64"] == contents
    assert result["observed"] == {"fileName": "A.pdf", "status": "ok"}
    assert contents not in str(result)
    op = {"response_files": [inspection["files"][0]["rule"]], "fields": [{"path": "status", "type": "string"}]}
    result = api_http._project_response(
        op, None, "GET", 200, raw, (), {}, response_headers={"content-type": "application/json"}
    )
    assert result["items"][0]["row"] == {"status": "ok"} and contents not in str(result)


def test_array_can_be_registered_once_then_receive_mixed_file_types():
    doc = {"list": [{"name": "one.pdf", "value": b64(PDF)}, {"name": "two.png", "value": b64(PNG)}]}
    preview, files = inspect_files(doc, b"", {}, [], ())
    assert files[0]["rule"] == files[1]["rule"]
    hints = normalize_files([files[0]["rule"]])
    assert hints == [{"kind": "base64", "path": ["list", "*", "value"], "name_path": ["list", "*", "name"]}]
    observed, pinned = inspect_files(doc, b"", {}, hints, (), detect=False)
    assert preview == observed
    assert [f["name"] for f in pinned] == ["one.pdf", "two.png"]


def test_multipart_transfer_encoding_and_nonfile_fields():
    body = (
        b"--sample\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        + base64.b64encode(PDF)
        + b'\r\n--sample\r\nContent-Disposition: form-data; name="api_key"; '
        b'filename="private.pdf"\r\n\r\n' + PDF + b"\r\n--sample--\r\n"
    )
    _, files = inspect_files(None, body, MIME, [], ())
    assert [f["base64"] for f in files] == [b64(PDF)]
    with pytest.raises(WorkflowError):
        inspect_files(None, body.replace(base64.b64encode(PDF), b"not base64!"), MIME, [], ())


def test_name_reference_cannot_read_a_masked_column():
    hint = {"kind": "base64", "path": ["payload"], "name_path": ["rows", 0, 0]}
    doc = {"columns": ["password"], "rows": [["forbidden.pdf"]], "payload": b64(PDF)}
    _, files = inspect_files(doc, b"", {}, normalize_files([hint]), ())
    assert files[0]["name"] == "download.pdf"


def test_nonmatching_base64_mime_is_a_candidate_for_review_and_cannot_replace_a_pinned_file():
    doc = {"file": b64(PNG)}
    hints = normalize_files([{"kind": "base64", "path": ["file"], "media_type": "application/pdf"}])
    _, files = inspect_files(doc, b"", {}, hints, ())
    assert not files[0]["declared"] and files[0]["media_type"] == "image/png"
    with pytest.raises(WorkflowError) as error:
        inspect_files(doc, b"", {}, hints, (), detect=False)
    assert error.value.code == "api_response_invalid"
    _, files = inspect_files(doc, b"", {}, [*hints, files[0]["rule"]], (), detect=False)
    assert files[0]["declared"]


def test_unsafe_binary_and_multipart_extensions_are_not_offered_for_download():
    headers = {"content-type": "application/pdf", "content-disposition": 'attachment; filename="report.pdf.exe"'}
    assert inspect_files(None, PDF, headers, [], ())[1][0]["name"] == "download.pdf"
    headers = {"content-type": "multipart/mixed; boundary=demo"}
    raw = b'--demo\r\nContent-Disposition: attachment; filename="a.html"\r\n\r\n' + PDF + b"\r\n--demo--\r\n"
    assert inspect_files(None, raw, headers, [], ())[1][0]["name"] == "download.pdf"
