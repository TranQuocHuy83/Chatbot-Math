import base64
import json
import os
import re
import asyncio
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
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
MAX_IMAGE_BYTES = 5_000_000
MAX_TOOL_ROUNDS = 3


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
    question_count: int = Field(ge=3, le=10)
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

    questions: list[PracticeQuestion] = Field(min_length=3, max_length=10)


def normalize_vector_latex(text: str) -> str:
    """Keep directed-segment notation on top of the segment in LaTeX."""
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


def normalize_calculation_layout(text: str) -> str:
    """Put formula-only lines containing multiple inline calculations on separate display lines."""
    normalized_lines: list[str] = []
    for line in text.splitlines():
        formulas = re.findall(r"\$([^$\n]+)\$", line)
        outside_formula = re.sub(r"\$[^$\n]+\$", "", line)
        if (
            len(formulas) >= 2
            and re.fullmatch(r"[\s;,.，、:：-]*", outside_formula)
        ):
            normalized_lines.extend(
                f"$$\n{formula.strip()}\n$$" for formula in formulas
            )
        else:
            normalized_lines.append(line)
    return "\n\n".join(normalized_lines)


def _function_call_steps(reply: Any) -> list[Any]:
    steps = getattr(reply, "steps", None) or []
    return [
        step
        for step in steps
        if getattr(step, "type", None) == "function_call"
    ]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    load_project_env()
    api_key = os.getenv("GEMINI_API_KEY")
    app.state.gemini_client = genai.Client(api_key=api_key) if api_key else None
    app.state.model = os.getenv("GEMINI_MODEL", DEFAULT_MODEL)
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

        answer = normalize_calculation_layout(
            normalize_vector_latex(reply.output_text)
        )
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
            return ConversationTitleResponse.model_validate(response.parsed)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail="Gemini trả về tiêu đề không hợp lệ (tối đa 8 từ).",
            ) from exc

    @application.post("/api/exam", response_model=ExamSet)
    def create_exam(body: ExamRequest, request: Request) -> ExamSet:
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
                    f"Chủ đề thi thử: {body.topic}\n"
                    f"Số câu: {body.question_count}\n"
                    f"Thời lượng đề xuất: {body.time_minutes} phút\n"
                    "Hãy tạo đề thi thử theo hướng dẫn."
                ),
                config={
                    "response_mime_type": "application/json",
                    "response_json_schema": ExamSet.model_json_schema(),
                    "system_instruction": EXAM_SYSTEM_INSTRUCTION,
                },
            )
        except APIError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if response.parsed is None:
            raise HTTPException(
                status_code=502,
                detail="Gemini không trả về đề thi đúng cấu trúc.",
            )
        try:
            exam = ExamSet.model_validate(response.parsed)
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
            return PracticeSet.model_validate(response.parsed)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail="Gemini trả về bộ câu hỏi không hợp lệ.",
            ) from exc

    return application


app = create_app()
