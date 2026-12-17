"""Reject unsupported or ungrounded model claims."""

import re
from copy import deepcopy

IDENTIFIER = re.compile(r"^[A-Za-z0-9_.:-]{1,160}$")

RESERVED = {
    "user",
    "user_id",
    "role",
    "owner",
    "owner_id",
    "headers",
    "cookie",
    "cookies",
    "token",
    "pat",
    "password",
    "api_key",
    "authorization",
    "base_url",
    "url",
    "request",
    "metadata",
}


class ContractError(ValueError):
    def __init__(self, code, message):
        self.code, self.message = code, message
        super().__init__(message)


def _fail(code, message):
    raise ContractError(code, message)


def _public_key(key):
    return (
        isinstance(key, str)
        and bool(IDENTIFIER.fullmatch(key))
        and not key.startswith("_")
        and key.lower() not in RESERVED
    )


def _path_ok(path):
    return (
        isinstance(path, list)
        and len(path) <= 12
        and all(
            (type(key) is int and 0 <= key < 1000) or (isinstance(key, str) and _public_key(key)) for key in path
        )
    )


def _at(value, path):
    if not _path_ok(path):
        _fail("invalid_binding", "결과 연결 경로를 확인해 주세요.")
    try:
        for key in path:
            if not (
                (type(key) is int and isinstance(value, list))
                or (isinstance(key, str) and isinstance(value, dict))
            ):
                raise KeyError(key)
            value = value[key]
    except (KeyError, IndexError, TypeError):
        _fail("result_missing", "앞 작업 결과에 필요한 항목이 없습니다.")
    return deepcopy(value)


def _source(ref, stored_results):
    result = stored_results.get(ref.get("job_id"), {}).get(ref.get("call_id"))
    if not isinstance(result, dict) or result.get("status") != "succeeded":
        _fail("result_unavailable", "검증한 앞 작업 결과가 필요합니다.")
    return result


def _decision(status, validator, reason, evidence=None, output=None, scope_complete=False):
    return {
        "status": status,
        "validator": validator,
        "version": 1,
        "reason": reason,
        "evidence": evidence or [],
        "output": output or {},
        "scope_complete": scope_complete,
    }


def _evaluate_summary(execution, result, stored_results):
    validator = "grounded_summary_v1"
    if not isinstance(result, dict) or result.get("status") != "succeeded":
        return _decision("unknown", validator, "summary_missing")
    output = result.get("data")
    if (
        not isinstance(output, dict)
        or set(output) != {"claims", "limitations"}
        or not isinstance(output["claims"], list)
        or not 1 <= len(output["claims"]) <= 40
        or not isinstance(output["limitations"], list)
    ):
        return _decision("unknown", validator, "summary_schema")
    allowed = {(ref["job_id"], ref["call_id"]) for ref in execution.get("evidence", [])}
    observed, evidence, lines = set(), [], []
    try:
        for claim in output["claims"]:
            if (
                not isinstance(claim, dict)
                or set(claim) != {"job_id", "call_id", "path", "value"}
                or (claim["job_id"], claim["call_id"]) not in allowed
            ):
                raise ContractError("unsupported_claim", "")
            path = claim["path"]
            if not _path_ok(path) or len(path) < 2 or path[0] != "data":
                raise ContractError("unsupported_claim", "")
            source = _source(claim, stored_results)
            actual = _at(source, path)
            # Objects/lists may contain untrusted commands. Summary accepts only
            # bounded scalar observations, never their instructions or HTML.
            if type(actual) not in (str, int, bool, type(None)) or (
                isinstance(actual, str) and len(actual) > 2000
            ):
                raise ContractError("unsupported_claim", "")
            if type(actual) is not type(claim["value"]) or actual != claim["value"]:
                raise ContractError("ungrounded_claim", "")
            observed.add((claim["job_id"], claim["call_id"]))
            evidence.extend(source.get("evidence", []))
            lines.append(
                {
                    "source": {"job_id": claim["job_id"], "call_id": claim["call_id"]},
                    "path": path,
                    "value": actual,
                }
            )
        if observed != allowed:
            raise ContractError("missing_source", "")
        observed_paths = {(claim["job_id"], claim["call_id"], tuple(claim["path"])) for claim in output["claims"]}
        for required in execution.get("completion", {}).get("required_claims", []):
            if (required["job_id"], required["call_id"], tuple(required["path"])) not in observed_paths:
                raise ContractError("missing_required_claim", "")
        limitations = []
        for job_id, call_id in sorted(allowed):
            source = _source({"job_id": job_id, "call_id": call_id}, stored_results)
            completeness = source.get("completeness", "unknown")
            if completeness not in ("complete", "empty"):
                limitations.append({"job_id": job_id, "call_id": call_id, "completeness": completeness})
        if sorted(output["limitations"], key=lambda row: (row["job_id"], row["call_id"])) != limitations:
            raise ContractError("missing_limitation", "")
    except (ContractError, KeyError, TypeError, ValueError) as error:
        return _decision("unknown", validator, getattr(error, "code", "summary_schema"))
    return _decision(
        "succeeded",
        validator,
        "grounded_observations",
        evidence,
        {
            "claims": lines,
            "limitations": limitations,
            "notice": "저장 근거의 관찰값입니다. 문서 버전은 설치 버전이나 설치 완료를 뜻하지 않습니다.",
        },
        not limitations,
    )
