import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.api import create_app
from backend.config import load_project_env
from backend.prompts import (
    HINT_SYSTEM_INSTRUCTION,
    IMAGE_READING_SYSTEM_INSTRUCTION,
    SYSTEM_INSTRUCTION,
)


class FakeInteractions:
    def __init__(self) -> None:
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(id="interaction-1", output_text="Đáp án mẫu.")


class FakeClient:
    def __init__(self) -> None:
        self.interactions = FakeInteractions()

    def close(self) -> None:
        pass


class ChatApiTests(unittest.TestCase):
    def test_load_project_env_reads_env_file_without_overriding_existing_values(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            env_file = Path(temp_dir) / ".env"
            env_file.write_text(
                "GEMINI_API_KEY=from-file\nGEMINI_MODEL=file-model\n",
                encoding="utf-8",
            )
            with (
                patch("backend.config.PROJECT_ROOT", Path(temp_dir)),
                patch.dict(os.environ, {"GEMINI_MODEL": "existing-model"}),
            ):
                os.environ.pop("GEMINI_API_KEY", None)
                load_project_env()

                self.assertEqual(os.environ["GEMINI_API_KEY"], "from-file")
                self.assertEqual(os.environ["GEMINI_MODEL"], "existing-model")

    def test_chat_forwards_context_and_returns_answer(self) -> None:
        fake_client = FakeClient()
        with (
            patch.dict(
                os.environ,
                {"GEMINI_API_KEY": "test-key", "GEMINI_MODEL": "test-model"},
            ),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={
                        "message": "Giải phương trình x + 1 = 2",
                        "conversation_id": "previous-interaction",
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"answer": "Đáp án mẫu.", "conversation_id": "interaction-1"},
        )
        self.assertEqual(
            fake_client.interactions.calls[0]["previous_interaction_id"],
            "previous-interaction",
        )
        self.assertEqual(
            fake_client.interactions.calls[0]["input"],
            "Giải phương trình x + 1 = 2",
        )
        self.assertEqual(
            fake_client.interactions.calls[0]["system_instruction"],
            SYSTEM_INSTRUCTION,
        )

    def test_chat_uses_hint_instruction_when_hint_mode_is_selected(self) -> None:
        fake_client = FakeClient()
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={"message": "Giúp em giải phương trình", "mode": "hint"},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            fake_client.interactions.calls[0]["system_instruction"],
            HINT_SYSTEM_INSTRUCTION,
        )

    def test_chat_forwards_image_and_requests_confirmation_before_solving(self) -> None:
        fake_client = FakeClient()
        image_data = "aGVsbG8="
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={
                        "message": "Đọc đề trong ảnh",
                        "image": {
                            "data": image_data,
                            "mime_type": "image/jpeg",
                        },
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            fake_client.interactions.calls[0]["input"],
            [
                {"type": "text", "text": "Đọc đề trong ảnh"},
                {
                    "type": "image",
                    "data": image_data,
                    "mime_type": "image/jpeg",
                },
            ],
        )
        self.assertEqual(
            fake_client.interactions.calls[0]["system_instruction"],
            IMAGE_READING_SYSTEM_INSTRUCTION,
        )

    def test_chat_rejects_invalid_image_base64(self) -> None:
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("GEMINI_API_KEY", None)
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={
                        "message": "Đọc đề trong ảnh",
                        "image": {
                            "data": "not-base64!",
                            "mime_type": "image/jpeg",
                        },
                    },
                )

        self.assertEqual(response.status_code, 422)

    def test_chat_rejects_blank_message(self) -> None:
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("GEMINI_API_KEY", None)
            with TestClient(create_app()) as client:
                response = client.post("/api/chat", json={"message": "   "})

        self.assertEqual(response.status_code, 422)

    def test_chat_rejects_unsupported_mode(self) -> None:
        with TestClient(create_app()) as client:
            response = client.post(
                "/api/chat",
                json={"message": "Giải bài này", "mode": "unknown"},
            )

        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main()
