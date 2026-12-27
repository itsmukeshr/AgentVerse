"""Google Gemini API wrapper via LangChain with graceful error, key, and rate-limit handling."""

from __future__ import annotations

import logging
from typing import Optional

from langchain_core.messages import HumanMessage, SystemMessage

logger = logging.getLogger(__name__)


class LLMUnavailableError(RuntimeError):
    """Raised when Gemini API is not configured or temporarily unavailable."""


class GeminiLLMService:
    """Thin, reliable wrapper around Google Gemini via langchain-google-genai."""

    def __init__(self, api_key: str, model: str = "gemini-3.5-flash-lite", temperature: float = 0.2) -> None:
        self.api_key = (api_key or "").strip()
        self.model = model
        self.temperature = temperature
        self._client = None

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key) and self.api_key != "your_gemini_api_key_here"

    def _get_client(self, temperature: Optional[float] = None):
        if not self.is_configured:
            raise LLMUnavailableError(
                "GEMINI_API_KEY is not configured. Add your key in backend/.env to enable Gemini generation."
            )
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=self.model,
            google_api_key=self.api_key,
            temperature=self.temperature if temperature is None else temperature,
            max_retries=2,
            timeout=60,
        )

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: Optional[float] = None,
    ) -> str:
        """Invoke Gemini with a system + user message and return clean text."""
        client = self._get_client(temperature=temperature)
        try:
            response = client.invoke(
                [
                    SystemMessage(content=system_prompt),
                    HumanMessage(content=user_prompt),
                ]
            )
        except Exception as exc:
            msg = str(exc)
            lower = msg.lower()
            if "429" in lower or "quota" in lower or "rate limit" in lower or "resourceexhausted" in lower:
                raise LLMUnavailableError(
                    "Gemini API rate limit or quota exceeded. Please wait briefly and try again."
                ) from exc
            if "api key" in lower or "401" in lower or "403" in lower or "permission" in lower:
                raise LLMUnavailableError(
                    "Gemini API rejected the configured API key. Please check GEMINI_API_KEY in backend/.env."
                ) from exc
            logger.error("Gemini invocation failed: %s", exc.__class__.__name__)
            raise LLMUnavailableError(f"Gemini API request failed: {exc.__class__.__name__}") from exc

        content = getattr(response, "content", "")
        if isinstance(content, list):
            parts = []
            for item in content:
                if isinstance(item, dict) and "text" in item:
                    parts.append(str(item["text"]))
                else:
                    parts.append(str(item))
            return "\n".join(parts).strip()
        return str(content).strip()
