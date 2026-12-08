"""Verify the OpenAI path through the real HTTP entry point without network calls."""

import json
from collections.abc import Mapping

from fastapi.testclient import TestClient
from pydantic import SecretStr
from pytest import MonkeyPatch
from quantops_ai.providers import ProviderTimeout
from quantops_api.application.demo_service import DEMO_PORTFOLIO_ID
from quantops_api.infrastructure.openai import OPENAI_ENDPOINT, OpenAITransport
from quantops_api.main import create_app
from quantops_api.settings import Settings

PATH = f"/api/v1/portfolios/{DEMO_PORTFOLIO_ID}/risk-briefs"
TOKEN = "fixture-token-for-assistant"
KEY = "fixture-key-not-a-secret"
HEADERS = {"X-QuantOps-Demo-Token": TOKEN, "Idempotency-Key": "assistant-http-test"}


def test_assistant_calls_openai_only_with_authorized_grounded_context(
    monkeypatch: MonkeyPatch,
) -> None:
    with TestClient(create_app(settings=Settings(demo_api_token=TOKEN))) as local:
        expected = local.post(PATH, headers=HEADERS, json={}).json()["brief"]

    calls: list[dict[str, object]] = []

    def post(_self: OpenAITransport, **kwargs: object) -> Mapping[str, object]:
        calls.append(kwargs)
        return {"choices": [{"message": {"content": json.dumps(expected)}}]}

    monkeypatch.setattr(OpenAITransport, "post_json", post)
    settings = Settings(demo_api_token=TOKEN, external_llm_api_key=SecretStr(KEY))
    with TestClient(create_app(settings=settings)) as client:
        assert client.post(PATH, json={}).status_code == 401
        response = client.post(PATH, headers=HEADERS, json={})
        assert response.status_code == 201
        result = response.json()
        assert result["execution_mode"] == "openai-grounded"
        assert result["provider"] == "openai-compatible-v1"
        assert result["external_provider_used"] is True
        assert result["validation"]["valid"] is True
        assert result["trace"]["fallback_used"] is False
        assert KEY not in response.text
        item = f"/api/v1/risk-briefs/{result['id']}"
        assert client.get(item).status_code == 401
        assert client.get(item, headers=HEADERS).json() == result
        assert client.post(PATH, headers=HEADERS, json={}).headers["Idempotent-Replay"] == "true"
        refused = client.post(
            PATH,
            headers={**HEADERS, "Idempotency-Key": "assistant-refusal-test"},
            json={"question": "Should I buy a stock?"},
        )
        assert refused.json()["brief"]["answer_type"] == "refusal"

    assert len(calls) == 1
    assert calls[0]["url"] == OPENAI_ENDPOINT
    assert calls[0]["headers"] == {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {KEY}",
    }
    request_payload = json.dumps(calls[0]["payload"])
    assert "gpt-4.1-mini" in request_payload
    assert "risk.var_historical" in request_payload
    assert TOKEN not in request_payload
    assert KEY not in request_payload


def test_assistant_timeout_falls_back_and_default_token_cannot_spend(
    monkeypatch: MonkeyPatch,
) -> None:
    attempts = 0

    def timeout(_self: OpenAITransport, **_kwargs: object) -> Mapping[str, object]:
        nonlocal attempts
        attempts += 1
        raise ProviderTimeout("fixture timeout")

    monkeypatch.setattr(OpenAITransport, "post_json", timeout)
    local_settings = Settings(external_llm_api_key=SecretStr(KEY))
    with TestClient(create_app(settings=local_settings)) as client:
        demo = client.post(
            PATH,
            headers={**HEADERS, "X-QuantOps-Demo-Token": local_settings.demo_api_token},
            json={},
        ).json()
        assert demo["external_provider_used"] is False
        assert attempts == 0

    settings = Settings(demo_api_token=TOKEN, external_llm_api_key=SecretStr(KEY))
    with TestClient(create_app(settings=settings)) as client:
        response = client.post(PATH, headers=HEADERS, json={})
        assert response.status_code == 201
        brief = response.json()
        assert brief["provider"] == "deterministic-risk-brief-v1"
        assert brief["external_provider_used"] is True
        assert brief["trace"]["fallback_used"] is True
        assert brief["validation"]["valid"] is True
        assert attempts == 1
