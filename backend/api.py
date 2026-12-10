import base64
import json
import os
import re
import asyncio
import time
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from google import genai
from google.genai.errors import APIError
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.config import load_project_env
from backend.math_tools import MATH_TOOL_DEFINITIONS, MathToolError, run_math_tool
from backend.prompts import (
    CONVERSATION_TITLE_SYSTEM_INSTRUCTION,
    EXAM_SYSTEM_INSTRUCTION,
    HINT_SYSTEM_INSTRUCTION,
    IMAGE_READING_SYSTEM_INSTRUCTION,
    MATH_TOOL_INSTRUCTION,
    PRACTICE_SYSTEM_INSTRUCTION,
    SYSTEM_INSTRUCTION,
)

DEFAULT_MODEL = "gemini-3.5-flash-lite"
EXAM_BUSY_MESSAGE = "Dịch vụ tạo đề thi đang quá tải. Vui lòng thử lại sau ít phút."
MODEL_RETRY_DELAY_SECONDS = 1
MAX_IMAGE_BYTES = 5_000_000
MAX_TOOL_ROUNDS = 3
EXAM_GENERATION_SCHEMA = {
    "type": "object",
    "properties": {
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "type": {
                        "type": "string",
                        "enum": ["mcq", "true_false", "short_answer"],
                    },
                    "options": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                    "answer": {"type": "string"},
                    "explanation": {"type": "string"},
                    "difficulty": {"type": "integer"},
                    "topic": {"type": "string"},
                },
                "required": [
                    "question",
                    "type",
                    "options",
                    "answer",
                    "explanation",
                    "difficulty",
                    "topic",
                ],
                "additionalProperties": False,
            },
        }
    },
    "required": ["questions"],
    "additionalProperties": False,
}


class ChatImage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: str = Field(min_length=1, max_length=7_000_000)
    mime_type: Literal["image/jpeg", "image/png", "image/webp"]

    @field_validator("data")
    @classmethod
    def image_data_must_be_valid_base64(cls, value: str) -> str:
        try:
            decoded = base64.b64decode(value, validate=True)
        except ValueError as exc:
            raise ValueError("Ảnh gửi lên không phải dữ liệu base64 hợp lệ.") from exc
        if not decoded:
            raise ValueError("Ảnh gửi lên không được để trống.")
        if len(decoded) > MAX_IMAGE_BYTES:
            raise ValueError("Ảnh sau khi nén không được vượt quá 5 MB.")
        return value


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=8000)
    conversation_id: str | None = Field(default=None, max_length=512)
    mode: Literal["full", "hint"] = "full"
    image: ChatImage | None = None

    @field_validator("message")
    @classmethod
    def message_must_not_be_blank(cls, value: str) -> str:
        message = value.strip()
        if not message:
            raise ValueError("Tin nhắn không được để trống.")
        return message


class ChatResponse(BaseModel):
    answer: str
    conversation_id: str
    verified: bool = False


class ConversationTitleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    first_message: str = Field(min_length=1, max_length=8000)

    @field_validator("first_message")
    @classmethod
    def first_message_must_not_be_blank(cls, value: str) -> str:
        message = value.strip()
        if not message:
            raise ValueError("Tin nhắn đầu tiên không được để trống.")
        return message


class ConversationTitleResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def title_must_be_at_most_eight_words(cls, value: str) -> str:
        title = " ".join(value.split())
        if not title:
            raise ValueError("Tiêu đề không được để trống.")
        if len(title.split()) > 8:
            raise ValueError("Tiêu đề phải có tối đa 8 từ.")
        return title


class PracticeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=8000)
    answer: str = Field(min_length=1, max_length=20000)

    @field_validator("question", "answer")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        content = value.strip()
        if not content:
            raise ValueError("Nội dung bài giải không được để trống.")
        return content


class PracticeQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=2000)
    type: Literal["mcq", "true_false", "short_answer"]
    options: list[str] = Field(max_length=4)
    answer: str = Field(min_length=1, max_length=500)
    explanation: str = Field(min_length=1, max_length=2000)
    difficulty: int = Field(ge=1, le=3)
    topic: str = Field(min_length=1, max_length=100)

    @model_validator(mode="before")
    @classmethod
    def normalize_mcq_option_labels(cls, value: Any) -> Any:
        if not isinstance(value, dict) or value.get("type") != "mcq":
            return value

        options = value.get("options")
        if not isinstance(options, list):
            return value

        normalized = dict(value)
        normalized["options"] = [
            re.sub(r"^\s*[A-D][.)]\s*", "", option, count=1)
            if isinstance(option, str)
            else option
            for option in options
        ]
        return normalized

    @model_validator(mode="after")
    def validate_answer_format(self) -> "PracticeQuestion":
        if self.type == "mcq" and (
            len(self.options) != 4 or self.answer not in {"A", "B", "C", "D"}
        ):
            raise ValueError("Câu trắc nghiệm cần bốn phương án và đáp án A-D.")
        if self.type == "true_false" and (
            self.options != ["Đúng", "Sai"] or self.answer not in self.options
        ):
            raise ValueError("Câu đúng/sai cần có đáp án Đúng hoặc Sai.")
        if self.type == "short_answer" and self.options:
            raise ValueError("Câu trả lời ngắn không có phương án lựa chọn.")
        return self


class PracticeSet(BaseModel):
    model_config = ConfigDict(extra="forbid")

    questions: list[PracticeQuestion] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def contains_each_question_type(self) -> "PracticeSet":
        question_types = {question.type for question in self.questions}
        if question_types != {"mcq", "true_false", "short_answer"}:
            raise ValueError("Bộ luyện tập cần có đủ ba dạng câu hỏi.")
        return self


class ExamRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    topic: str = Field(min_length=1, max_length=100)
    question_count: int = Field(ge=3, le=30)
    time_minutes: int = Field(ge=3, le=60)

    @field_validator("topic")
    @classmethod
    def topic_must_not_be_blank(cls, value: str) -> str:
        topic = value.strip()
        if not topic:
            raise ValueError("Chủ đề thi thử không được để trống.")
        return topic


class ExamSet(BaseModel):
    model_config = ConfigDict(extra="forbid")

    questions: list[PracticeQuestion] = Field(min_length=3, max_length=30)


_MATH_SEGMENTS = re.compile(
    r"(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))"
)
_SUPERSCRIPTS = {"²": "2", "³": "3", "⁴": "4"}
_MATH_ATOM = (
    r"(?:\([^()\n]*\)|[A-Za-z0-9]+)"
    r"(?:\^\{[^{}\n]+\}|\^-?\d+|\^[A-Za-z])?"
)
_MATH_RELATION = re.compile(
    rf"(?<![A-Za-z0-9_$])({_MATH_ATOM})\s*"
    r"(<=>|=\/=|\/=|!=|<=|>=|≠|≤|≥|\\Leftrightarrow|\\neq|\\ne|\\leq|\\le|\\geq|\\ge)(?![A-Za-z])"
    rf"\s*({_MATH_ATOM})(?![A-Za-z0-9])"
)


def normalize_vector_latex(text: str) -> str:
    text = re.sub(
        r"\\vec\s*\{\s*([A-Za-z])\s*([A-Za-z])\s*\}",
        r"\\overrightarrow{\1\2}",
        text,
    )
    text = re.sub(
        r"\\vec\s*\{\s*([A-Za-z])\s*\}",
        r"\\overrightarrow{\1}",
        text,
    )
    return text


def _normalize_formula_content(text: str) -> str:
    text = normalize_vector_latex(text)
    text = re.sub(
        r"\s*(?:<=>|\\Leftrightarrow(?![A-Za-z])|⇔)\s*",
        lambda _: " ⇔ ",
        text,
    )
    text = re.sub(
        r"\s*(?:=\/=|\/=|!=|\\neq(?![A-Za-z])|\\ne(?![A-Za-z])|≠)\s*",
        lambda _: " ≠ ",
        text,
    )
    text = re.sub(
        r"\s*(?:<=|\\leq(?![A-Za-z])|\\le(?![A-Za-z])|≤)\s*",
        lambda _: " ≤ ",
        text,
    )
    text = re.sub(
        r"\s*(?:>=|\\geq(?![A-Za-z])|\\ge(?![A-Za-z])|≥)\s*",
        lambda _: " ≥ ",
        text,
    )
    return re.sub(
        r"([A-Za-z0-9)])([²³⁴]+)",
        lambda match: (
            f"{match.group(1)}^{{"
            f"{''.join(_SUPERSCRIPTS[digit] for digit in match.group(2))}}}"
        ),
        text,
    )


def _normalize_plain_math(text: str) -> str:
    text = normalize_vector_latex(text)

    def replace_relation(match: re.Match[str]) -> str:
        operator = match.group(2)
        if operator in {"<=>", r"\Leftrightarrow"}:
            relation_symbol = "⇔"
        elif operator in {"/=", "=/=", "!=", "≠", r"\neq", r"\ne"}:
            relation_symbol = "≠"
        elif operator in {"<=", "≤", r"\leq", r"\le"}:
            relation_symbol = "≤"
        else:
            relation_symbol = "≥"
        return f"${match.group(1)} {relation_symbol} {match.group(3)}$"

    text = _MATH_RELATION.sub(replace_relation, text)
    text = re.sub(
        r"=\/=|\/=|!=|<=|>=|<=>|≠|≤|≥|"
        r"\\(?:Leftrightarrow|neq|ne|leq|le|geq|ge)(?![A-Za-z])",
        lambda match: {
            "<=>": "⇔",
            r"\Leftrightarrow": "⇔",
            "<=": "≤",
            "≤": "≤",
            r"\leq": "≤",
            r"\le": "≤",
            ">=": "≥",
            "≥": "≥",
            r"\geq": "≥",
            r"\ge": "≥",
        }.get(match.group(0), "≠"),
        text,
    )

    def replace_power(match: re.Match[str]) -> str:
        exponent = match.group(2)
        if not exponent.startswith("{"):
            exponent = f"{{{exponent}}}"
        return f"${match.group(1)}^{exponent}$"

    text = re.sub(
        r"(?<![A-Za-z0-9_$])(\([^()\n]+\)|[A-Za-z0-9]+)\^"
        r"(\{[^}]+\}|-?\d+|[A-Za-z])(?![A-Za-z0-9])",
        replace_power,
        text,
    )
    return re.sub(
        r"(?<![A-Za-z0-9_$])([A-Za-z0-9)])([²³⁴]+)",
        lambda match: (
            f"${match.group(1)}^{{"
            f"{''.join(_SUPERSCRIPTS[digit] for digit in match.group(2))}}}$"
        ),
        text,
    )


def normalize_math(text: str) -> str:
    normalized: list[str] = []
    cursor = 0
    for match in _MATH_SEGMENTS.finditer(text):
        normalized.append(_normalize_plain_math(text[cursor:match.start()]))
        segment = match.group(0)
        if segment.startswith(("```", "~~~", "`")):
            normalized.append(segment)
        elif segment.startswith(r"\(") and segment.endswith(r"\)"):
            normalized.append(
                f"${_normalize_formula_content(segment[2:-2])}$"
            )
        elif segment.startswith(r"\[") and segment.endswith(r"\]"):
            normalized.append(
                f"$${_normalize_formula_content(segment[2:-2])}$$"
            )
        elif segment.startswith("$$"):
            normalized.append(
                f"$${_normalize_formula_content(segment[2:-2])}$$"
            )
        else:
            normalized.append(
                f"${_normalize_formula_content(segment[1:-1])}$"
            )
        cursor = match.end()
    normalized.append(_normalize_plain_math(text[cursor:]))
    return "".join(normalized)


def normalize_deep(value: Any, skip: tuple[str, ...] = ("answer",)) -> Any:
    if isinstance(value, str):
        return normalize_math(value)
    if isinstance(value, list):
        return [normalize_deep(item, skip) for item in value]
    if isinstance(value, dict):
        return {
            key: item if key in skip else normalize_deep(item, skip)
            for key, item in value.items()
        }
    return value


def normalize_calculation_layout(text: str) -> str:
    """Put formula-only lines containing multiple inline calculations on separate display lines."""
    normalized_lines: list[tuple[str, bool]] = []
    fence_marker: str | None = None
    for line in text.splitlines():
        fence = re.match(r"^\s*(```+|~~~+)", line)
        if fence_marker is not None:
            normalized_lines.append((line, True))
            if (
                fence
                and fence.group(1)[0] == fence_marker[0]
                and len(fence.group(1)) >= len(fence_marker)
            ):
                fence_marker = None
            continue
        if fence:
            fence_marker = fence.group(1)
            normalized_lines.append((line, True))
            continue
        formulas = re.findall(r"\$([^$\n]+)\$", line)
        outside_formula = re.sub(r"\$[^$\n]+\$", "", line)
        if (
            len(formulas) >= 2
            and re.fullmatch(r"[\s;,.，、:：-]*", outside_formula)
        ):
            normalized_lines.extend(
                (f"$$\n{formula.strip()}\n$$", False) for formula in formulas
            )
        else:
            normalized_lines.append((line, False))
    if not normalized_lines:
        return ""
    result = [normalized_lines[0][0]]
    for (_, previous_in_code), (current, current_in_code) in zip(
        normalized_lines, normalized_lines[1:]
    ):
        result.append("\n" if previous_in_code and current_in_code else "\n\n")
        result.append(current)
    return "".join(result)


def repair_json_math_escapes(value: Any) -> Any:
    if isinstance(value, str):
        repaired = (
            value.replace("\tfrac", r"\tfrac")
            .replace("\ttext", r"\text")
            .replace("\frac", r"\frac")
            .replace("\neq", r"\neq")
        )
        if "\t" in repaired or "\f" in repaired:
            raise ValueError("Gemini trả về ký tự điều khiển trong chuỗi JSON.")
        return repaired
    if isinstance(value, list):
        return [repair_json_math_escapes(item) for item in value]
    if isinstance(value, dict):
        return {
            key: repair_json_math_escapes(item)
            for key, item in value.items()
        }
    return value


def _function_call_steps(reply: Any) -> list[Any]:
    steps = getattr(reply, "steps", None) or []
    return [
        step
        for step in steps
        if getattr(step, "type", None) == "function_call"
    ]


def generate_exam_content(
    client: Any,
    primary_model: str,
    fallback_model: str | None,
    contents: str,
    config: dict[str, Any],
) -> Any:
    models = [primary_model]
    if fallback_model and fallback_model != primary_model:
        models.append(fallback_model)

    for model_index, model in enumerate(models):
        for attempt in range(2):
            try:
                return client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )
            except APIError as exc:
                if exc.code != 503 or (
                    attempt == 1 and model_index == len(models) - 1
                ):
                    raise
                time.sleep(MODEL_RETRY_DELAY_SECONDS)

    raise RuntimeError("Không thể tạo đề thi với các model đã cấu hình.")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    load_project_env()
    api_key = os.getenv("GEMINI_API_KEY")
    app.state.gemini_client = genai.Client(api_key=api_key) if api_key else None
    app.state.model = os.getenv("GEMINI_MODEL", DEFAULT_MODEL)
    app.state.fallback_model = os.getenv("GEMINI_FALLBACK_MODEL", "").strip() or None
    try:
        yield
    finally:
        if app.state.gemini_client is not None:
            app.state.gemini_client.close()


def create_app() -> FastAPI:
    application = FastAPI(title="Gia sư Toán API", lifespan=lifespan)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @application.get("/api/health")
    def health(request: Request) -> dict[str, str | bool]:
        return {
            "status": "ok",
            "configured": request.app.state.gemini_client is not None,
            "model": request.app.state.model,
        }

    @application.post("/api/chat", response_model=ChatResponse)
    def chat(body: ChatRequest, request: Request) -> ChatResponse:
        client = request.app.state.gemini_client
        if client is None:
            raise HTTPException(
                status_code=503,
                detail="Backend chưa được cấu hình GEMINI_API_KEY.",
            )

        request_options = {}
        if body.conversation_id:
            request_options["previous_interaction_id"] = body.conversation_id

        try:
            model_input: str | list[dict[str, str]] = body.message
            system_instruction = (
                HINT_SYSTEM_INSTRUCTION
                if body.mode == "hint"
                else SYSTEM_INSTRUCTION
            )
            tool_options: dict[str, Any] = {}
            if body.image is not None:
                model_input = [
                    {"type": "text", "text": body.message},
                    {
                        "type": "image",
                        "data": body.image.data,
                        "mime_type": body.image.mime_type,
                    },
                ]
                system_instruction = IMAGE_READING_SYSTEM_INSTRUCTION
            else:
                system_instruction += MATH_TOOL_INSTRUCTION
                tool_options["tools"] = MATH_TOOL_DEFINITIONS

            reply = client.interactions.create(
                model=request.app.state.model,
                input=model_input,
                system_instruction=system_instruction,
                **request_options,
                **tool_options,
            )

            successful_tool_calls = 0
            failed_tool_call = False
            for _ in range(MAX_TOOL_ROUNDS):
                function_calls = _function_call_steps(reply)
                if not function_calls:
                    break

                function_results = []
                for function_call in function_calls:
                    name = function_call.name
                    call_id = function_call.id
                    if not isinstance(name, str) or not isinstance(call_id, str):
                        raise HTTPException(
                            status_code=502,
                            detail="Gemini trả về lệnh công cụ không hợp lệ.",
                        )
                    try:
                        result = run_math_tool(name, function_call.arguments)
                        successful_tool_calls += 1
                        is_error = False
                    except MathToolError as exc:
                        result = {"error": str(exc)}
                        failed_tool_call = True
                        is_error = True
                    function_result: dict[str, Any] = {
                        "type": "function_result",
                        "name": name,
                        "call_id": call_id,
                        "result": [
                            {
                                "type": "text",
                                "text": json.dumps(result, ensure_ascii=False),
                            }
                        ],
                    }
                    if is_error:
                        function_result["is_error"] = True
                    function_results.append(function_result)

                reply = client.interactions.create(
                    model=request.app.state.model,
                    input=function_results,
                    system_instruction=system_instruction,
                    previous_interaction_id=reply.id,
                    **tool_options,
                )
        except APIError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if _function_call_steps(reply):
            raise HTTPException(
                status_code=502,
                detail="Gemini vượt quá số lượt gọi công cụ tính toán cho phép.",
            )
        if not reply.output_text:
            raise HTTPException(
                status_code=502,
                detail="Gemini không trả về nội dung văn bản.",
            )

        answer = normalize_calculation_layout(normalize_math(reply.output_text))
        chat_response = ChatResponse(
            answer=answer,
            conversation_id=reply.id,
            verified=successful_tool_calls > 0 and not failed_tool_call,
        )

        if "text/event-stream" in request.headers.get("accept", ""):
            async def stream_answer() -> AsyncIterator[str]:
                chunk_size = 24
                for index in range(0, len(answer), chunk_size):
                    payload = json.dumps(
                        {"type": "delta", "text": answer[index:index + chunk_size]},
                        ensure_ascii=False,
                    )
                    yield f"data: {payload}\n\n"
                    await asyncio.sleep(0.012)
                payload = json.dumps(
                    {
                        "type": "done",
                        "conversation_id": chat_response.conversation_id,
                        "verified": chat_response.verified,
                    },
                    ensure_ascii=False,
                )
                yield f"data: {payload}\n\n"

            return StreamingResponse(
                stream_answer(),
                media_type="text/event-stream",
                headers={
                    "Cache-Control": "no-cache",
                    "X-Accel-Buffering": "no",
                },
            )

        return chat_response

    @application.post(
        "/api/conversation-title",
        response_model=ConversationTitleResponse,
    )
    def create_conversation_title(
        body: ConversationTitleRequest,
        request: Request,
    ) -> ConversationTitleResponse:
        client = request.app.state.gemini_client
        if client is None:
            raise HTTPException(
                status_code=503,
                detail="Backend chưa được cấu hình GEMINI_API_KEY.",
            )

        try:
            response = client.models.generate_content(
                model=request.app.state.model,
                contents=f"Tin nhắn đầu tiên:\n{body.first_message}",
                config={
                    "response_mime_type": "application/json",
                    "response_json_schema": (
                        ConversationTitleResponse.model_json_schema()
                    ),
                    "system_instruction": CONVERSATION_TITLE_SYSTEM_INSTRUCTION,
                },
            )
        except APIError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if response.parsed is None:
            raise HTTPException(
                status_code=502,
                detail="Gemini không trả về tiêu đề đúng cấu trúc.",
            )
        try:
            return ConversationTitleResponse.model_validate(
                repair_json_math_escapes(response.parsed)
            )
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail="Gemini trả về tiêu đề không hợp lệ (tối đa 8 từ).",
            ) from exc

    @application.post("/api/exam", response_model=ExamSet)
    def create_exam(body: ExamRequest, request: Request) -> ExamSet | JSONResponse:
        client = request.app.state.gemini_client
        if client is None:
            raise HTTPException(
                status_code=503,
                detail="Backend chưa được cấu hình GEMINI_API_KEY.",
            )

        try:
            response = generate_exam_content(
                client=client,
                primary_model=request.app.state.model,
                fallback_model=request.app.state.fallback_model,
                contents=(
                    f"Chủ đề thi thử: {body.topic}\n"
                    f"Số câu: {body.question_count}\n"
                    f"Thời lượng đề xuất: {body.time_minutes} phút\n"
                    "Hãy tạo đề thi thử theo hướng dẫn."
                ),
                config={
                    "response_mime_type": "application/json",
                    "response_json_schema": EXAM_GENERATION_SCHEMA,
                    "system_instruction": EXAM_SYSTEM_INSTRUCTION,
                },
            )
        except APIError as exc:
            if exc.code == 503:
                return JSONResponse(
                    status_code=503,
                    content={"error": "busy", "message": EXAM_BUSY_MESSAGE},
                )
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if response.parsed is None:
            raise HTTPException(
                status_code=502,
                detail="Gemini không trả về đề thi đúng cấu trúc.",
            )
        try:
            parsed_exam = normalize_deep(
                repair_json_math_escapes(response.parsed)
            )
            exam = ExamSet.model_validate(parsed_exam)
            if len(exam.questions) != body.question_count:
                raise ValueError("Số câu đề thi không khớp với yêu cầu.")
            return exam
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail="Gemini trả về đề thi không hợp lệ.",
            ) from exc

    @application.post("/api/practice", response_model=PracticeSet)
    def create_practice(body: PracticeRequest, request: Request) -> PracticeSet:
        client = request.app.state.gemini_client
        if client is None:
            raise HTTPException(
                status_code=503,
                detail="Backend chưa được cấu hình GEMINI_API_KEY.",
            )

        try:
            response = client.models.generate_content(
                model=request.app.state.model,
                contents=(
                    f"Bài tập học sinh vừa làm:\n{body.question}\n\n"
                    f"Lời giải:\n{body.answer}\n\n"
                    "Hãy tạo bộ câu hỏi luyện tập theo hướng dẫn."
                ),
                config={
                    "response_mime_type": "application/json",
                    "response_json_schema": PracticeSet.model_json_schema(),
                    "system_instruction": PRACTICE_SYSTEM_INSTRUCTION,
                },
            )
        except APIError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if response.parsed is None:
            raise HTTPException(
                status_code=502,
                detail="Gemini không trả về bộ câu hỏi đúng cấu trúc.",
            )
        try:
            parsed_practice = normalize_deep(
                repair_json_math_escapes(response.parsed)
            )
            return PracticeSet.model_validate(parsed_practice)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail="Gemini trả về bộ câu hỏi không hợp lệ.",
            ) from exc

    return application


app = create_app()
