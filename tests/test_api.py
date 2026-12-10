import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from google.genai.errors import APIError

from backend.api import (
    ConversationTitleResponse,
    EXAM_BUSY_MESSAGE,
    PracticeSet,
    create_app,
    normalize_calculation_layout,
    normalize_deep,
    normalize_math,
    normalize_vector_latex,
    repair_json_math_escapes,
)
from backend.config import load_project_env
from backend.math_tools import MATH_TOOL_DEFINITIONS
from backend.prompts import (
    CONVERSATION_TITLE_SYSTEM_INSTRUCTION,
    EXAM_SYSTEM_INSTRUCTION,
    HINT_SYSTEM_INSTRUCTION,
    IMAGE_READING_SYSTEM_INSTRUCTION,
    MATH_TOOL_INSTRUCTION,
    MATH_FORMAT_INSTRUCTION,
    PRACTICE_SYSTEM_INSTRUCTION,
    SYSTEM_INSTRUCTION,
    VARIATION_TABLE_INSTRUCTION,
)


class FakeInteractions:
    def __init__(self, responses=None) -> None:
        self.calls = []
        self.responses = responses or [
            SimpleNamespace(id="interaction-1", output_text="Đáp án mẫu.")
        ]

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self.responses.pop(0)


class FakeModels:
    def __init__(self, responses=None) -> None:
        self.calls = []
        self.responses = responses or []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


class FakeClient:
    def __init__(self, responses=None, model_responses=None) -> None:
        self.interactions = FakeInteractions(responses)
        self.models = FakeModels(model_responses)

    def close(self) -> None:
        pass


class ChatApiTests(unittest.TestCase):
    def test_math_format_instruction_requires_json_escaped_latex(self) -> None:
        self.assertIn(r"\frac{a}{b}", MATH_FORMAT_INSTRUCTION)
        self.assertIn(r"\\ trong chuỗi JSON", MATH_FORMAT_INSTRUCTION)
        self.assertIn("Ngay cả bên trong $...$", MATH_FORMAT_INSTRUCTION)

    def test_variation_table_instruction_requires_one_complete_markdown_table(self) -> None:
        for instruction in (SYSTEM_INSTRUCTION, HINT_SYSTEM_INSTRUCTION):
            self.assertIn("không được trả bảng Markdown", instruction)
            self.assertIn('"type":"variationTable"', instruction)
            self.assertIn("Không dùng `undefined`", instruction)
            self.assertIn(
                '"xValues":["-\\\\infty","0","2","+\\\\infty"]',
                instruction,
            )
        self.assertIn("không được trả bảng Markdown", VARIATION_TABLE_INSTRUCTION)

    def test_question_prompts_require_unlabeled_mcq_options_and_propositions(self) -> None:
        for instruction in (PRACTICE_SYSTEM_INSTRUCTION, EXAM_SYSTEM_INSTRUCTION):
            self.assertIn("options chỉ chứa nội dung phương án", instruction)
            self.assertIn("giao diện sẽ tự thêm nhãn", instruction)
            self.assertIn("một mệnh đề hoàn chỉnh có tính đúng hoặc sai", instruction)
            self.assertIn("Kết quả của $2+3$ là bao nhiêu?", instruction)

    def test_repair_json_math_escapes_in_nested_model_output(self) -> None:
        parsed = {
            "questions": [
                {
                    "question": "\tfrac{a}{b}",
                    "explanation": "\frac{a}{b} \neq c",
                }
            ]
        }

        self.assertEqual(
            repair_json_math_escapes(parsed),
            {
                "questions": [
                    {
                        "question": r"\tfrac{a}{b}",
                        "explanation": r"\frac{a}{b} \neq c",
                    }
                ]
            },
        )

    def test_rejects_unrecognized_json_control_characters(self) -> None:
        with self.assertRaises(ValueError):
            repair_json_math_escapes({"question": "bad\tvalue"})

    def test_normalize_vector_latex_replaces_vec_with_overrightarrow(self) -> None:
        self.assertEqual(
            normalize_vector_latex(r"Vectơ $\vec{AB}$ và \vec{u}."),
            r"Vectơ $\overrightarrow{AB}$ và \overrightarrow{u}.",
        )

    def test_normalize_calculation_layout_separates_formula_only_line(self) -> None:
        self.assertEqual(
            normalize_calculation_layout(
                "$x_A=1+1$ $y_A=1$ $z_A=1$"
            ),
            "$$\nx_A=1+1\n$$\n\n$$\ny_A=1\n$$\n\n$$\nz_A=1\n$$",
        )
        code = "```text\n$x$ $y$\n```"
        self.assertEqual(normalize_calculation_layout(code), code)

    def test_normalize_math_fixes_formula_content_and_preserves_code(self) -> None:
        self.assertEqual(
            normalize_math(r"$2x²-3x-5 /= 0$"),
            "$2x^{2}-3x-5 ≠ 0$",
        )
        self.assertEqual(
            normalize_math(r"a /= b; x^2; x²; c <= d; e >= f"),
            "$a ≠ b$; $x^{2}$; $x^{2}$; $c ≤ d$; $e ≥ f$",
        )
        normalized_plain_equation = normalize_math("2x² - 3x - 5 /= 0")
        self.assertIn("≠", normalized_plain_equation)
        self.assertNotIn("/=", normalized_plain_equation)
        self.assertNotIn(r"\neq", normalized_plain_equation)
        self.assertEqual(
            normalize_math(r"$a \neq b, a \leq c, d \geq e$"),
            "$a ≠ b, a ≤ c, d ≥ e$",
        )
        set_notation = r"$x \in \mathbb{R} \setminus \left\{ -1, \frac{5}{2} \right\}$"
        self.assertEqual(normalize_math(set_notation), set_notation)
        plain_set_notation = normalize_math(
            r"x \in \mathbb{R} \setminus \left\{ -1, \frac{5}{2} \right\}"
        )
        self.assertIn(r"\left\{", plain_set_notation)
        self.assertNotIn("≤ft", plain_set_notation)
        code = "```text\nx^2 /=\n``` and `x² /=`"
        self.assertEqual(normalize_math(code), code)

    def test_normalize_deep_skips_short_answer_values(self) -> None:
        self.assertEqual(
            normalize_deep(
                {
                    "questions": [
                        {
                            "question": r"$x² /= 4$",
                            "options": [r"a <= b"],
                            "answer": "2*x + 2",
                        }
                    ]
                }
            ),
            {
                "questions": [
                    {
                        "question": "$x^{2} ≠ 4$",
                        "options": ["$a ≤ b$"],
                        "answer": "2*x + 2",
                    }
                ]
            },
        )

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
            {
                "answer": "Đáp án mẫu.",
                "conversation_id": "interaction-1",
                "verified": False,
            },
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
            SYSTEM_INSTRUCTION + MATH_TOOL_INSTRUCTION,
        )
        self.assertEqual(
            fake_client.interactions.calls[0]["tools"],
            MATH_TOOL_DEFINITIONS,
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
            HINT_SYSTEM_INSTRUCTION + MATH_TOOL_INSTRUCTION,
        )

    def test_chat_streams_answer_as_server_sent_events(self) -> None:
        fake_client = FakeClient(
            [
                SimpleNamespace(
                    id="stream-interaction",
                    output_text=(
                        r"Vectơ $\vec{AB}$; "
                        r"$2x²-3x-5 /= 0$ có độ dài 5."
                    ),
                )
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    headers={"Accept": "text/event-stream"},
                    json={"message": "Tính độ dài vectơ"},
                )

        self.assertEqual(response.status_code, 200)
        self.assertIn("text/event-stream", response.headers["content-type"])
        streamed_answer = "".join(
            json.loads(line[6:])["text"]
            for line in response.text.splitlines()
            if line.startswith("data: ") and json.loads(line[6:]).get("type") == "delta"
        )
        self.assertIn(r"\overrightarrow{AB}", streamed_answer)
        self.assertIn("$2x^{2}-3x-5 ≠ 0$", streamed_answer)
        self.assertIn('"type": "done"', response.text)

    def test_chat_forwards_image_and_requests_confirmation_before_solving(self) -> None:
        fake_client = FakeClient(
            [
                SimpleNamespace(
                    id="image-interaction",
                    output_text=r"Mình đọc được $2x²-3x-5 /= 0$.",
                )
            ]
        )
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
            response.json()["answer"],
            "Mình đọc được $2x^{2}-3x-5 ≠ 0$.",
        )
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
        self.assertIn(
            MATH_FORMAT_INSTRUCTION,
            fake_client.interactions.calls[0]["system_instruction"],
        )
        self.assertNotIn("tools", fake_client.interactions.calls[0])

    def test_chat_executes_sympy_tool_and_returns_verified_status(self) -> None:
        function_call = SimpleNamespace(
            type="function_call",
            id="call-evaluate",
            name="evaluate",
            arguments={"expression": "2 + 2", "values": {}},
        )
        fake_client = FakeClient(
            [
                SimpleNamespace(
                    id="tool-interaction",
                    steps=[function_call],
                    output_text=None,
                ),
                SimpleNamespace(
                    id="final-interaction",
                    steps=[],
                    output_text="Kết quả là 4.",
                ),
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={"message": "Tính 2 + 2"},
                )

        self.assertEqual(
            response.json(),
            {
                "answer": "Kết quả là 4.",
                "conversation_id": "final-interaction",
                "verified": True,
            },
        )
        tool_result_call = fake_client.interactions.calls[1]
        self.assertEqual(
            tool_result_call["previous_interaction_id"],
            "tool-interaction",
        )
        self.assertEqual(
            tool_result_call["tools"],
            MATH_TOOL_DEFINITIONS,
        )
        result = json.loads(
            tool_result_call["input"][0]["result"][0]["text"]
        )
        self.assertEqual(result["result"], "4")

    def test_chat_does_not_mark_failed_sympy_call_verified(self) -> None:
        function_call = SimpleNamespace(
            type="function_call",
            id="call-invalid",
            name="simplify",
            arguments={"expression": "__import__('os')"},
        )
        fake_client = FakeClient(
            [
                SimpleNamespace(
                    id="tool-interaction",
                    steps=[function_call],
                    output_text=None,
                ),
                SimpleNamespace(
                    id="final-interaction",
                    steps=[],
                    output_text="Không thể kiểm chứng biểu thức này.",
                ),
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/chat",
                    json={"message": "Rút gọn biểu thức"},
                )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["verified"])
        self.assertTrue(fake_client.interactions.calls[1]["input"][0]["is_error"])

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

    def test_conversation_title_accepts_eight_words_with_structured_output(self) -> None:
        fake_client = FakeClient(
            model_responses=[
                SimpleNamespace(
                    parsed={
                        "title": "Phân tích bài toán phương trình bậc hai"
                    }
                )
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/conversation-title",
                    json={"first_message": "Hướng dẫn giải phương trình bậc hai."},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"title": "Phân tích bài toán phương trình bậc hai"},
        )
        model_call = fake_client.models.calls[0]
        self.assertIn(
            "Hướng dẫn giải phương trình bậc hai.",
            model_call["contents"],
        )
        self.assertEqual(
            model_call["config"]["system_instruction"],
            CONVERSATION_TITLE_SYSTEM_INSTRUCTION,
        )
        self.assertEqual(
            model_call["config"]["response_json_schema"],
            ConversationTitleResponse.model_json_schema(),
        )

    def test_conversation_title_rejects_more_than_eight_words(self) -> None:
        fake_client = FakeClient(
            model_responses=[
                SimpleNamespace(
                    parsed={"title": "Tóm tắt chủ đề cuộc trò chuyện này hôm"}
                )
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/conversation-title",
                    json={"first_message": "Giải bài này giúp em"},
                )

        self.assertEqual(response.status_code, 502)
        self.assertIn("tối đa 8 từ", response.json()["detail"])

    def test_conversation_title_rejects_blank_model_output(self) -> None:
        fake_client = FakeClient(
            model_responses=[SimpleNamespace(parsed={"title": "   "})]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/conversation-title",
                    json={"first_message": "Giải bài này giúp em"},
                )

        self.assertEqual(response.status_code, 502)
        self.assertIn("tiêu đề không hợp lệ", response.json()["detail"])

    def test_exam_generates_requested_number_of_questions(self) -> None:
        questions = [
            {
                "question": r"Giải phương trình $x² /= 4$.",
                "type": "short_answer",
                "options": [],
                "answer": "2",
                "explanation": "Trừ 1 ở hai vế, ta được x = 2.",
                "difficulty": 1,
                "topic": "Đại số",
            },
            {
                "question": "5 là số nguyên.",
                "type": "true_false",
                "options": ["Đúng", "Sai"],
                "answer": "Đúng",
                "explanation": "Mọi số nguyên dương đều là số nguyên.",
                "difficulty": 1,
                "topic": "Số học",
            },
            {
                "question": "Kết quả của 2 + 3 là bao nhiêu?",
                "type": "mcq",
                "options": ["4", "5", "6", "7"],
                "answer": "B",
                "explanation": "2 cộng 3 bằng 5.",
                "difficulty": 1,
                "topic": "Số học",
            },
        ]
        fake_client = FakeClient(
            model_responses=[SimpleNamespace(parsed={"questions": questions})]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Đại số",
                        "question_count": 3,
                        "time_minutes": 10,
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["questions"]), 3)
        self.assertEqual(
            response.json()["questions"][0]["question"],
            "Giải phương trình $x^{2} ≠ 4$.",
        )
        call = fake_client.models.calls[0]
        self.assertIn("Chủ đề thi thử: Đại số", call["contents"])
        self.assertIn("Số câu: 3", call["contents"])
        self.assertEqual(
            call["config"]["system_instruction"],
            EXAM_SYSTEM_INSTRUCTION,
        )

    def test_exam_removes_repeated_mcq_option_labels(self) -> None:
        questions = [
            {
                "question": "Chọn kết quả của 2 + 3.",
                "type": "mcq",
                "options": ["A. 4", "B) 5", "C. 6", "D) 7"],
                "answer": "B",
                "explanation": "2 cộng 3 bằng 5.",
                "difficulty": 1,
                "topic": "Số học",
            },
            {
                "question": "Giá trị của 2 + 3 bằng 5.",
                "type": "true_false",
                "options": ["Đúng", "Sai"],
                "answer": "Đúng",
                "explanation": "2 cộng 3 bằng 5.",
                "difficulty": 1,
                "topic": "Số học",
            },
            {
                "question": "Tính 4 - 1.",
                "type": "short_answer",
                "options": [],
                "answer": "3",
                "explanation": "4 trừ 1 bằng 3.",
                "difficulty": 1,
                "topic": "Số học",
            },
        ]
        fake_client = FakeClient(
            model_responses=[SimpleNamespace(parsed={"questions": questions})]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Số học",
                        "question_count": 3,
                        "time_minutes": 10,
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["questions"][0]["options"],
            ["4", "5", "6", "7"],
        )

    def test_exam_accepts_thirty_questions_and_rejects_more(self) -> None:
        questions = [
            {
                "question": f"Tính {index} + 1.",
                "type": "short_answer",
                "options": [],
                "answer": str(index + 1),
                "explanation": "Cộng hai số được kết quả tương ứng.",
                "difficulty": 1,
                "topic": "Đại số",
            }
            for index in range(30)
        ]
        fake_client = FakeClient(
            model_responses=[SimpleNamespace(parsed={"questions": questions})]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Đại số",
                        "question_count": 30,
                        "time_minutes": 60,
                    },
                )
                too_many_questions_response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Đại số",
                        "question_count": 31,
                        "time_minutes": 60,
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["questions"]), 30)
        self.assertEqual(too_many_questions_response.status_code, 422)
        self.assertEqual(len(fake_client.models.calls), 1)
        generation_schema = fake_client.models.calls[0]["config"][
            "response_json_schema"
        ]
        questions_schema = generation_schema["properties"]["questions"]
        question_schema = questions_schema["items"]
        self.assertNotIn("maxItems", questions_schema)
        self.assertNotIn("maxLength", question_schema["properties"]["question"])
        self.assertNotIn("minimum", question_schema["properties"]["difficulty"])

    def test_exam_retries_primary_then_uses_fallback_model_on_503(self) -> None:
        exam_response = SimpleNamespace(
            parsed={
                "questions": [
                    {
                        "question": "Tính 1 + 1.",
                        "type": "short_answer",
                        "options": [],
                        "answer": "2",
                        "explanation": "Cộng hai số được 2.",
                        "difficulty": 1,
                        "topic": "Đại số",
                    }
                    for _ in range(3)
                ]
            }
        )
        fake_client = FakeClient(
            model_responses=[
                APIError(503, {"error": {"status": "UNAVAILABLE"}}),
                APIError(503, {"error": {"status": "UNAVAILABLE"}}),
                exam_response,
            ]
        )
        with (
            patch.dict(
                os.environ,
                {
                    "GEMINI_API_KEY": "test-key",
                    "GEMINI_MODEL": "primary-model",
                    "GEMINI_FALLBACK_MODEL": "fallback-model",
                },
            ),
            patch("backend.api.genai.Client", return_value=fake_client),
            patch("backend.api.time.sleep"),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Đại số",
                        "question_count": 3,
                        "time_minutes": 10,
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [call["model"] for call in fake_client.models.calls],
            ["primary-model", "primary-model", "fallback-model"],
        )

    def test_exam_returns_friendly_busy_error_after_all_models_return_503(self) -> None:
        api_errors = [
            APIError(
                503,
                {
                    "error": {
                        "code": 503,
                        "message": "Provider is busy.",
                        "status": "UNAVAILABLE",
                    }
                },
            )
            for _ in range(4)
        ]
        fake_client = FakeClient(model_responses=api_errors)
        with (
            patch.dict(
                os.environ,
                {
                    "GEMINI_API_KEY": "test-key",
                    "GEMINI_MODEL": "primary-model",
                    "GEMINI_FALLBACK_MODEL": "fallback-model",
                },
            ),
            patch("backend.api.genai.Client", return_value=fake_client),
            patch("backend.api.time.sleep"),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/exam",
                    json={
                        "topic": "Đại số",
                        "question_count": 3,
                        "time_minutes": 10,
                    },
                )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json(),
            {"error": "busy", "message": EXAM_BUSY_MESSAGE},
        )
        self.assertEqual(
            [call["model"] for call in fake_client.models.calls],
            [
                "primary-model",
                "primary-model",
                "fallback-model",
                "fallback-model",
            ],
        )

    def test_practice_generates_three_structured_question_types(self) -> None:
        questions = [
            {
                "question": r"Tính $x² /= 4$.",
                "type": "mcq",
                "options": [r"$x² /= 4$", "5", "6", "7"],
                "answer": "B",
                "explanation": "2 + 3 = 5.",
                "difficulty": 1,
                "topic": "Phép cộng",
            },
            {
                "question": "2 + 3 = 5.",
                "type": "true_false",
                "options": ["Đúng", "Sai"],
                "answer": "Đúng",
                "explanation": "Tổng của 2 và 3 bằng 5.",
                "difficulty": 1,
                "topic": "Phép cộng",
            },
            {
                "question": "Rút gọn 2(x + 1).",
                "type": "short_answer",
                "options": [],
                "answer": "2*x + 2",
                "explanation": "Phân phối 2 vào từng hạng tử.",
                "difficulty": 2,
                "topic": "Đại số",
            },
        ]
        fake_client = FakeClient(
            model_responses=[
                SimpleNamespace(parsed={"questions": questions}),
            ]
        )
        with (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
            patch("backend.api.genai.Client", return_value=fake_client),
        ):
            with TestClient(create_app()) as client:
                response = client.post(
                    "/api/practice",
                    json={
                        "question": "Tính 2 + 2.",
                        "answer": "4",
                    },
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [question["type"] for question in response.json()["questions"]],
            ["mcq", "true_false", "short_answer"],
        )
        self.assertEqual(
            response.json()["questions"][0]["question"],
            "Tính $x^{2} ≠ 4$.",
        )
        self.assertEqual(
            response.json()["questions"][0]["options"][0],
            "$x^{2} ≠ 4$",
        )
        generation_call = fake_client.models.calls[0]
        self.assertEqual(generation_call["model"], "gemini-3.5-flash-lite")
        self.assertEqual(
            generation_call["config"]["response_mime_type"],
            "application/json",
        )
        self.assertEqual(
            generation_call["config"]["response_json_schema"],
            PracticeSet.model_json_schema(),
        )
        self.assertNotIn("response_schema", generation_call["config"])
        self.assertEqual(
            generation_call["config"]["system_instruction"],
            PRACTICE_SYSTEM_INSTRUCTION,
        )
        self.assertIn("Tính 2 + 2.", generation_call["contents"])

    def test_practice_rejects_missing_or_invalid_structured_output(self) -> None:
        invalid_output = {
            "questions": [
                {
                    "question": "Chọn kết quả.",
                    "type": "mcq",
                    "options": ["1", "2"],
                    "answer": "A",
                    "explanation": "Giải thích.",
                    "difficulty": 1,
                    "topic": "Đại số",
                }
            ]
        }
        duplicate_types = {
            "questions": [
                {
                    "question": "Chọn kết quả.",
                    "type": "mcq",
                    "options": ["1", "2", "3", "4"],
                    "answer": "A",
                    "explanation": "Giải thích.",
                    "difficulty": 1,
                    "topic": "Đại số",
                }
                for _ in range(3)
            ]
        }
        for parsed in (None, invalid_output, duplicate_types):
            fake_client = FakeClient(
                model_responses=[SimpleNamespace(parsed=parsed)]
            )
            with (
                patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}),
                patch("backend.api.genai.Client", return_value=fake_client),
            ):
                with TestClient(create_app()) as client:
                    response = client.post(
                        "/api/practice",
                        json={"question": "Tính 1 + 1.", "answer": "2"},
                    )

            self.assertEqual(response.status_code, 502)

    def test_practice_rejects_blank_input_and_requires_api_key(self) -> None:
        with (
            patch.dict(os.environ, {}, clear=True),
            patch("backend.api.load_project_env"),
        ):
            os.environ.pop("GEMINI_API_KEY", None)
            with TestClient(create_app()) as client:
                blank_response = client.post(
                    "/api/practice",
                    json={"question": "  ", "answer": "2"},
                )
                missing_key_response = client.post(
                    "/api/practice",
                    json={"question": "Tính 1 + 1.", "answer": "2"},
                )

        self.assertEqual(blank_response.status_code, 422)
        self.assertEqual(missing_key_response.status_code, 503)


if __name__ == "__main__":
    unittest.main()
