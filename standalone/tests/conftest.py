import os

import pytest


@pytest.fixture(autouse=True)
def isolated_env(monkeypatch):
    for key in os.environ.copy():
        if key.startswith(("EES_LLM_", "EES_WORK_API_", "EES_PUBLIC_ORIGIN")):
            monkeypatch.delenv(key)


@pytest.fixture
def anyio_backend():
    return "asyncio"
