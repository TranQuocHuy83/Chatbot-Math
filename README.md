# Mathmate — Gia sư Toán AI

Ứng dụng hỏi đáp Toán bằng tiếng Việt, gồm giao diện React/Vite và backend FastAPI kết nối Gemini API.

## Tính năng

- Giao diện responsive, có gợi ý câu hỏi, trạng thái kết nối, thông báo lỗi và nút bắt đầu hội thoại mới.
- Lịch sử hội thoại tự đặt tiêu đề theo chủ đề (tối đa 8 từ), đồng thời hỗ trợ tìm kiếm, đổi tên, ghim và xóa; lịch sử được lưu trong trình duyệt.
- Hiển thị Markdown và công thức LaTeX; có thể xuất PDF cho một lời giải hoặc cả cuộc trò chuyện với tiêu đề, logo, ngày xuất và định dạng in riêng.
- Lời giải tập trung vào đáp án, các bước làm và ví dụ.
- Có thể chọn giải đầy đủ hoặc gợi ý từng bước; lựa chọn chế độ được lưu trên trình duyệt.
- Gia sư có thể dùng function calling để kiểm tra giải phương trình, đạo hàm, nguyên hàm, rút gọn và tính giá trị bằng SymPy; huy hiệu xác minh chỉ hiện khi công cụ tính toán thành công.
- Có thể chụp trực tiếp bằng camera điện thoại, chọn hoặc dán ảnh đề bài; ảnh được nén trên trình duyệt và gia sư chép lại đề bằng LaTeX để xác nhận trước khi giải.
- Có thể dựng đồ thị hàm số và hình học/vectơ tương tác từ dữ liệu của gia sư; hỗ trợ kéo thả, di chuyển và thu phóng.
- Sau lời giải có thể tạo bộ 3 câu luyện tập dạng trắc nghiệm, đúng/sai và trả lời ngắn bằng Gemini structured output; chấm tại trình duyệt (kể cả biểu thức đa thức tương đương), không gọi Gemini khi chấm và lưu kết quả cùng lịch sử hội thoại.
- Backend giữ khóa Gemini ở phía server và duy trì ngữ cảnh theo từng hội thoại.
- Có thể tiếp tục dùng chatbot terminal cũ bằng `python main.py`.

## Yêu cầu

- Python 3.10 trở lên.
- Node.js 20.19+ hoặc 22.12+.
- Khóa Gemini API từ [Google AI Studio](https://aistudio.google.com/apikey).

## Cài đặt

Chạy tại thư mục gốc của dự án trong PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Cài frontend một lần:

```powershell
Set-Location .\frontend
npm install
Set-Location ..
```

## Cấu hình khóa API một lần

1. Tại thư mục gốc dự án, sao chép `.env.example` và đặt tên bản sao là `.env`.
2. Mở `.env`, thay `PASTE_YOUR_GEMINI_API_KEY_HERE` bằng khóa Gemini API của bạn. Không thêm dấu ngoặc kép:

   ```dotenv
   GEMINI_API_KEY=khóa_API_của_bạn
   GEMINI_MODEL=gemini-3.5-flash-lite
   # GEMINI_FALLBACK_MODEL=your-supported-fallback-model
   ```

`.env` nằm cạnh `README.md`. Ứng dụng tự đọc khóa từ file này mỗi khi khởi động, nên không cần dán khóa vào PowerShell mỗi lần. File `.env` đã được `.gitignore` loại trừ: không chia sẻ file này và không đưa nó lên GitHub. File `.env.example` chỉ là mẫu, không chứa khóa thật.

## Chạy ứng dụng ở chế độ phát triển

**Cửa sổ PowerShell thứ nhất — backend**, tại thư mục gốc:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.api:app --reload --host 127.0.0.1 --port 8000
```

Backend API có thể kiểm tra tại:

- Health check: <http://127.0.0.1:8000/api/health>
- Tài liệu API: <http://127.0.0.1:8000/docs>

**Cửa sổ PowerShell thứ hai — frontend**, tại thư mục gốc:

```powershell
Set-Location .\frontend
npm run dev
```

Mở địa chỉ Vite in ra trong terminal, thường là <http://localhost:5173>.

Frontend chuyển tiếp các đường dẫn `/api` đến backend cổng `8000`. Vì vậy cần chạy cả backend và frontend cùng lúc.

## Build frontend

```powershell
Set-Location .\frontend
npm run build
```

Để xem bản build cục bộ, giữ backend đang chạy rồi thực hiện:

```powershell
npm run preview
```

## Điều chỉnh model

Backend mặc định dùng `gemini-3.5-flash-lite`. Có thể chọn model khác mà tài khoản Gemini API của bạn hỗ trợ bằng biến môi trường `GEMINI_MODEL` trước khi khởi chạy backend. Để tạo đề thi, có thể đặt `GEMINI_FALLBACK_MODEL` thành một model dự phòng được tài khoản hỗ trợ. Khi model chính gặp lỗi 503, backend thử lại một lần rồi gọi model dự phòng tối đa hai lần. Nếu các lần gọi vẫn gặp 503, API trả mã 503 cùng thông báo thân thiện để giao diện cho phép thử lại.

## Lỗi thường gặp

- **Cần cấu hình API**: kiểm tra `.env` nằm cạnh `README.md`, có dòng `GEMINI_API_KEY=...`, rồi khởi động lại backend.
- **Backend chưa kết nối**: kiểm tra backend có chạy ở cổng `8000` không.
- **Lỗi model, hạn mức hoặc xác thực**: kiểm tra model khả dụng, trạng thái khóa và quota trong Google AI Studio.
- **Lệnh `Activate.ps1` bị chặn**: dùng `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` và `.\.venv\Scripts\python.exe -m uvicorn backend.api:app --reload --host 127.0.0.1 --port 8000`.

## Kiểm thử backend

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
