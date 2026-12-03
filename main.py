import os
import sys

from google import genai
from google.genai.errors import APIError
from rich.console import Console
from rich.markdown import Markdown
from rich.panel import Panel
from rich.prompt import Prompt

from backend.config import load_project_env
from backend.prompts import SYSTEM_INSTRUCTION

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

DEFAULT_MODEL = "gemini-3.5-flash-lite"

console = Console()


def show_welcome(model: str) -> None:
    console.print(
        Panel.fit(
            "[bold bright_cyan]GIA SƯ TOÁN[/bold bright_cyan]\n"
            "[white]Hỏi công thức, nhờ giải bài tập hoặc ôn lại kiến thức.[/white]\n"
            f"[dim]Model: {model}[/dim]\n"
            "[dim]Lệnh: /help · /reset · /exit[/dim]",
            border_style="bright_blue",
            padding=(1, 3),
        )
    )
    console.print(
        "[dim]Thử hỏi: “Công thức nghiệm phương trình bậc hai là gì?” "
        "hoặc “Giải phương trình 2x + 5 = 13”.[/dim]\n"
    )


def show_help() -> None:
    console.print(
        Panel(
            "[bold]/help[/bold]  Hiện hướng dẫn này\n"
            "[bold]/reset[/bold] Xóa ngữ cảnh, bắt đầu cuộc trò chuyện mới\n"
            "[bold]/exit[/bold]  Thoát chương trình\n\n"
            "Bạn có thể hỏi công thức, khái niệm, hoặc gửi đề bài để được hướng dẫn giải.",
            title="Hướng dẫn",
            border_style="cyan",
        )
    )


def run_chat(client: genai.Client, model: str) -> None:
    previous_interaction_id = None

    while True:
        try:
            question = Prompt.ask("[bold green]Bạn[/bold green]").strip()
        except (KeyboardInterrupt, EOFError):
            console.print("\n[yellow]Đã kết thúc phiên chat.[/yellow]")
            return

        if not question:
            continue

        command = question.lower()
        if command in {"/exit", "/quit"}:
            console.print("[cyan]Chào bạn, hẹn gặp lại![/cyan]")
            return
        if command == "/help":
            show_help()
            continue
        if command == "/reset":
            previous_interaction_id = None
            console.print("[cyan]Đã bắt đầu cuộc trò chuyện mới.[/cyan]")
            continue

        request_options = {}
        if previous_interaction_id is not None:
            request_options["previous_interaction_id"] = previous_interaction_id

        try:
            with console.status("[bold cyan]Gia sư đang suy nghĩ...[/bold cyan]", spinner="dots"):
                reply = client.interactions.create(
                    model=model,
                    input=question,
                    system_instruction=SYSTEM_INSTRUCTION,
                    **request_options,
                )
        except APIError as exc:
            console.print(
                Panel(
                    str(exc),
                    title="[bold red]Gemini API báo lỗi[/bold red]",
                    border_style="red",
                )
            )
            continue

        previous_interaction_id = reply.id
        if not reply.output_text:
            console.print("[yellow]API không trả về nội dung văn bản cho câu hỏi này.[/yellow]")
            continue

        console.print(
            Panel(
                Markdown(reply.output_text),
                title="[bold bright_cyan]Gia sư Toán[/bold bright_cyan]",
                border_style="bright_cyan",
                padding=(1, 2),
            )
        )


def main() -> None:
    load_project_env()
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        console.print(
            "[bold red]Chưa tìm thấy GEMINI_API_KEY.[/bold red]\n"
            "Hãy tạo file .env ở thư mục dự án rồi chạy lại."
        )
        raise SystemExit(1)

    model = os.getenv("GEMINI_MODEL", DEFAULT_MODEL)
    show_welcome(model)

    with genai.Client(api_key=api_key) as client:
        run_chat(client, model)


if __name__ == "__main__":
    main()
