import base64
import json
import os
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai.errors import APIError
from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.config import load_project_env
from backend.math_tools import MATH_TOOL_DEFINITIONS, MathToolError, run_math_tool
from backend.prompts import (
    HINT_SYSTEM_INSTRUCTION,
    IMAGE_READING_SYSTEM_INSTRUCTION,
    MATH_TOOL_INSTRUCTION,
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

        return ChatResponse(
            answer=reply.output_text,
            conversation_id=reply.id,
            verified=successful_tool_calls > 0 and not failed_tool_call,
        )

    return application


app = create_app()
