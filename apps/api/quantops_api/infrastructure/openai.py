"""Send only bounded risk-brief requests to the official OpenAI endpoint."""

import json
from collections.abc import Mapping
from typing import cast

import httpx
from quantops_ai.providers import (
    DeterministicRiskBriefProvider,
    OpenAICompatibleConfig,
    OpenAICompatibleProvider,
    ProviderError,
    ProviderInvalidOutput,
    ProviderTimeout,
    RiskBriefProvider,
)

from quantops_api.settings import DEMO_CREDENTIAL_PLACEHOLDER, Settings

OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions"


class OpenAITransport:
    def post_json(
        self,
        *,
        url: str,
        headers: Mapping[str, str],
        payload: Mapping[str, object],
        timeout_seconds: float,
        maximum_response_bytes: int,
    ) -> Mapping[str, object]:
        if url != OPENAI_ENDPOINT:
            raise ProviderError("unexpected provider endpoint")
        try:
            with (
                httpx.Client(
                    timeout=timeout_seconds, follow_redirects=False, trust_env=False
                ) as client,
                client.stream("POST", url, headers=headers, json=dict(payload)) as response,
            ):
                response.raise_for_status()
                body = bytearray()
                for chunk in response.iter_bytes(chunk_size=4096):
                    if len(body) + len(chunk) > maximum_response_bytes:
                        raise ProviderInvalidOutput("external provider response exceeded its limit")
                    body.extend(chunk)
            decoded: object = json.loads(body)
        except httpx.TimeoutException:
            raise ProviderTimeout("external provider timed out") from None
        except (httpx.HTTPError, ValueError):
            raise ProviderError("external provider request failed") from None
        if not isinstance(decoded, dict):
            raise ProviderInvalidOutput("external provider response was not a JSON object")
        return cast(dict[str, object], decoded)


def build_risk_provider(settings: Settings) -> RiskBriefProvider:
    key = settings.external_llm_api_key.get_secret_value().strip()
    token = settings.demo_api_token.strip()
    if settings.ai_provider != "openai" or not key or token == DEMO_CREDENTIAL_PLACEHOLDER:
        return DeterministicRiskBriefProvider()
    return OpenAICompatibleProvider(
        OpenAICompatibleConfig(
            endpoint=OPENAI_ENDPOINT,
            model=settings.openai_model,
            api_key=key,
            allowed_hosts=("api.openai.com",),
        ),
        OpenAITransport(),
    )
