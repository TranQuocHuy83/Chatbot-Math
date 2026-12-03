# Đặc tả yêu cầu và quy trình phát triển Mathmate

> **Mục đích:** Tài liệu này giải thích Mathmate giải quyết vấn đề gì, người dùng thao tác ra sao, mã nguồn được tổ chức thế nào, cách kiểm thử và triển khai, cũng như cách tiếp tục bảo trì/mở rộng dự án.
>
> **Phạm vi phiên bản:** Tài liệu mô tả phiên bản hiện có trong repository. Những nội dung ghi **“chưa có”**, **“đề xuất”** hoặc **“cần làm trước production”** không phải tính năng đã được triển khai.

## 1. Tóm tắt dự án

**Mathmate** là ứng dụng hỏi đáp Toán bằng tiếng Việt. Người học nhập câu hỏi trên giao diện web; frontend gửi câu hỏi tới backend Python; backend gọi Gemini API và trả lời. Trợ lý được hướng dẫn để giải thích công thức kèm ví dụ, giải bài tập theo bước, trình bày ký hiệu Toán bằng LaTeX và hỏi lại khi đề thiếu dữ kiện.

Ứng dụng gồm:

- **Frontend:** React, TypeScript và Vite. Hiển thị giao diện, nhận câu hỏi, trình bày câu trả lời.
- **Backend:** FastAPI. Kiểm tra dữ liệu, quản lý khóa API ở phía server và gọi Gemini.
- **Mô hình AI:** Gemini Interactions API. Sinh câu trả lời và nối các lượt trong cùng hội thoại.
- **Cấu hình riêng:** file `.env` ở thư mục gốc. Chứa khóa API; không được chia sẻ hay đưa lên GitHub.

Ở phiên bản hiện tại, Mathmate là **ứng dụng chạy cục bộ trên máy phát triển**. Chưa có đăng nhập, cơ sở dữ liệu hội thoại, triển khai public, nhiều môi trường (staging/production), hay pipeline CI/CD.

## 2. Bối cảnh nghiệp vụ và người dùng

### 2.1 Vấn đề cần giải quyết

Người học thường cần một nơi có thể:

1. Hỏi lại một khái niệm hoặc công thức mà không ngại hỏi.
2. Xem ký hiệu được giải thích và thấy ví dụ áp dụng.
3. Gửi bài tập để nhận các bước giải, thay vì chỉ thấy đáp số.
4. Hỏi tiếp dựa trên nội dung vừa trao đổi.

Mathmate dùng mô hình AI để hỗ trợ các nhu cầu này. Câu trả lời là nội dung do AI sinh ra, vì vậy **không thể đảm bảo luôn đúng**; kết quả quan trọng cần được đối chiếu với giáo viên/tài liệu học tập.

### 2.2 Vai trò người dùng

| Vai trò | Mục tiêu | Quyền hiện tại |
|---|---|---|
| Người học | Hỏi công thức, khái niệm và bài tập; đọc lời giải; bắt đầu cuộc chat mới | Sử dụng giao diện chat trên máy đang chạy ứng dụng |
| Người vận hành/developer | Cài ứng dụng, cấu hình khóa Gemini, chạy backend/frontend, kiểm tra lỗi | Chạy tiến trình local và quản lý file cấu hình |

Phiên bản này chưa có tài khoản, phân quyền theo người dùng hoặc trang quản trị.

### 2.3 Luồng nghiệp vụ chính

1. Người dùng mở website Mathmate.
2. Frontend gọi `GET /api/health` để biết backend có hoạt động, khóa Gemini đã được cấu hình hay chưa và model nào đang dùng.
3. Người dùng nhập câu hỏi hoặc chọn một câu hỏi gợi ý.
4. Frontend gửi `POST /api/chat` với nội dung và, nếu có, ID lượt hội thoại trước.
5. Backend kiểm tra dữ liệu và gọi Gemini với hướng dẫn gia sư Toán.
6. Backend trả câu trả lời cùng ID lượt mới.
7. Frontend hiển thị Markdown và công thức LaTeX. Người dùng có thể hỏi tiếp hoặc chọn **Mới** để bắt đầu ngữ cảnh khác.

## 3. Mục tiêu, phạm vi và tiêu chí nghiệm thu

### 3.1 Mục tiêu sản phẩm

- Hỗ trợ hỏi đáp Toán bằng tiếng Việt với cách giải thích thân thiện, có cấu trúc.
- Làm rõ công thức bằng ý nghĩa ký hiệu, điều kiện dùng và ví dụ.
- Hỗ trợ lời giải từng bước và đáp án cuối cùng.
- Cung cấp giao diện gọn, responsive, có thông báo trạng thái/lỗi rõ ràng.
- Không gửi khóa Gemini xuống trình duyệt.

### 3.2 Trong phạm vi hiện tại

- Một giao diện chat, gợi ý theo Đại số/Hình học/Giải tích/Ôn tập.
- Gửi và nhận tin nhắn qua API.
- Hiển thị Markdown, bảng, danh sách và LaTeX.
- Nối lượt chat thông qua ID do Gemini trả về.
- Xóa ngữ cảnh hiện tại bằng thao tác **Mới**.
- Kiểm tra trạng thái backend và hiển thị lỗi API.
- Cấu hình `GEMINI_API_KEY` và `GEMINI_MODEL` từ `.env`.
- Một chatbot dòng lệnh cũ, chạy bằng `python main.py`.

### 3.3 Ngoài phạm vi hiện tại

- Đăng ký/đăng nhập, hồ sơ học tập, phân quyền.
- Lưu lịch sử chat của ứng dụng vào cơ sở dữ liệu hoặc khôi phục sau khi tải lại trang.
- Tải ảnh đề bài, OCR, giọng nói, tệp đính kèm hoặc chấm điểm tự động.
- Công cụ CAS để xác minh chính xác mọi phép biến đổi.
- Giới hạn sử dụng theo người dùng, thanh toán hoặc quản lý quota.
- Triển khai nhiều người dùng trên Internet với bảo mật production.
- Nhật ký kiểm toán, trang quản trị, backup và khôi phục dữ liệu.

### 3.4 Tiêu chí nghiệm thu cho chức năng chat

- Khi backend và cấu hình API sẵn sàng, người dùng gửi được câu hỏi và thấy câu trả lời.
- Câu hỏi trống không được gửi.
- Các lượt tiếp theo trong cùng phiên mang `conversation_id` trước đó.
- Bắt đầu chat mới xóa nội dung và không gửi ID hội thoại cũ.
- Công thức Markdown/LaTeX trong phản hồi được trình bày.
- Nếu backend, API key, model hoặc Gemini API gặp lỗi, người dùng nhận được thông báo; khóa API không xuất hiện trong phản hồi bình thường của frontend.
- Tải lại trang sẽ mất lịch sử phía giao diện — đây là giới hạn đã biết, không phải lưu trữ bền vững.

## 4. Yêu cầu chức năng

| ID | Yêu cầu | Hiện trạng |
|---|---|---|
| FR-01 | Người dùng nhập câu hỏi Toán bằng tiếng Việt | Đã làm |
| FR-02 | Enter gửi tin; Shift+Enter xuống dòng | Đã làm |
| FR-03 | Chọn gợi ý để gửi câu hỏi mẫu | Đã làm |
| FR-04 | Hiện trạng thái kiểm tra/kết nối/cấu hình backend | Đã làm |
| FR-05 | Hiện chỉ báo đang suy nghĩ khi chờ AI | Đã làm |
| FR-06 | Hiển thị câu trả lời dạng Markdown và công thức LaTeX | Đã làm |
| FR-07 | Gửi ID hội thoại trước để duy trì ngữ cảnh | Đã làm |
| FR-08 | Bắt đầu chat mới bằng cách xóa state phía trình duyệt | Đã làm |
| FR-09 | Hiển thị lỗi cho người dùng và giữ lại câu hỏi để thử lại | Đã làm |
| FR-10 | Backend từ chối câu hỏi trống, quá dài hoặc có trường không được phép | Đã làm ở mức Pydantic |
| FR-11 | Trợ lý nêu công thức, giải thích ký hiệu và cho ví dụ khi phù hợp | Được hướng dẫn qua system prompt; nội dung vẫn do AI tạo |
| FR-12 | Trợ lý giải bài theo bước, nêu đáp án và hỏi lại khi đề mơ hồ | Được hướng dẫn qua system prompt; không phải bộ giải toán xác định |
| FR-13 | Lưu lịch sử để khôi phục khi đóng/mở trang | Chưa làm |
| FR-14 | Cho phép hủy một yêu cầu đang chạy | Chưa làm |

## 5. Yêu cầu phi chức năng

### Bảo mật

- Khóa Gemini chỉ nằm phía backend trong `.env`; frontend không được biết hoặc truyền khóa.
- `.env` được liệt kê trong [.gitignore](./.gitignore). Không gửi `.env`, ảnh chụp có khóa, hoặc khóa thật vào chat, issue công khai hay GitHub.
- `.env.example` chỉ là mẫu placeholder, không phải khóa sử dụng được.
- Backend hiện chỉ cho CORS từ địa chỉ local của Vite. Đây không thay thế xác thực hay các biện pháp production.

### Dễ sử dụng và khả năng tiếp cận

- Giao diện tiếng Việt, responsive trên desktop và mobile.
- Có nhãn, trạng thái loading, vùng hiển thị lỗi và focus cơ bản cho thao tác bàn phím.
- Hỗ trợ giảm chuyển động qua `prefers-reduced-motion`.
- Nên tiếp tục kiểm tra độ tương phản, điều hướng bàn phím và screen reader khi thay đổi giao diện.

### Độ tin cậy

- Lỗi Gemini API được chuyển thành lỗi HTTP thay vì trả nội dung thành công giả.
- Backend đóng Gemini client khi ứng dụng dừng.
- Câu trả lời AI có thể sai; cần hiển thị cảnh báo và không quảng cáo kết quả là đã được chứng minh.

### Hiệu năng

- Frontend tải bộ hiển thị Markdown/KaTeX theo dạng lazy chunk.
- Mỗi câu hỏi chờ phản hồi đồng bộ từ Gemini; chưa có streaming, timeout sản phẩm riêng, retry có kiểm soát hoặc hàng đợi.
- Thời gian đáp phụ thuộc mạng, model và hạn mức API.

## 6. Kiến trúc hệ thống

### 6.1 Sơ đồ thành phần

```mermaid
flowchart LR
    U[Người học] -->|Trình duyệt| FE[React + TypeScript + Vite]
    FE -->|/api/health, /api/chat| ViteProxy[Vite proxy local]
    ViteProxy --> BE[FastAPI backend]
    BE -->|đọc GEMINI_API_KEY từ .env| ENV[.env ở thư mục gốc]
    BE -->|Interactions API| G[Google Gemini API]
    G --> BE
    BE --> FE
    FE --> U
```

### 6.2 Ranh giới trách nhiệm

**Frontend** chịu trách nhiệm:

- Trạng thái tin nhắn, ô nhập, loading và lỗi hiển thị.
- Gọi API tương đối `/api/...`; không chứa khóa bí mật.
- Hiển thị phản hồi Markdown/LaTeX.
- Lưu ID hội thoại chỉ trong state của trang hiện tại.

**Backend** chịu trách nhiệm:

- Nạp cấu hình `.env` và khởi tạo Gemini client.
- Kiểm tra request và xác thực cấu hình API.
- Gửi system prompt, model, input và ID lượt trước cho Gemini.
- Chuyển kết quả thành JSON hoặc HTTP error.

**Gemini API** chịu trách nhiệm:

- Sinh nội dung trả lời.
- Quản lý liên kết các Interactions thông qua `previous_interaction_id`.

Ứng dụng hiện không có cơ sở dữ liệu riêng. Không nhầm ID hội thoại của Gemini với bản ghi hội thoại được ứng dụng lưu lâu dài.

### 6.3 Cấu trúc mã nguồn

| Đường dẫn | Vai trò |
|---|---|
| `backend/api.py` | Tạo FastAPI app, schema request/response, health check, endpoint chat và vòng đời Gemini client |
| `backend/config.py` | Tìm đúng thư mục dự án và nạp file `.env` bằng `python-dotenv`; không ghi đè biến môi trường đã có |
| `backend/prompts.py` | System prompt dùng chung, quy định cách gia sư phản hồi |
| `tests/test_api.py` | Kiểm tra nạp `.env`, endpoint và truyền context bằng Gemini client giả |
| `main.py` | Giao diện chat terminal cũ; cùng dùng config và prompt của backend |
| `frontend/src/App.tsx` | Giao diện React, state chat, gửi request, thông báo trạng thái/lỗi |
| `frontend/src/MarkdownMessage.tsx` | Hiển thị Markdown, bảng và công thức LaTeX |
| `frontend/src/App.css` | Layout, chủ đề, responsive và hoạt ảnh |
| `frontend/src/index.css` | CSS nền tảng, font, màu và focus |
| `frontend/src/main.tsx` | Điểm vào React |
| `frontend/vite.config.ts` | Cấu hình React plugin và proxy `/api` về backend local |
| `frontend/package.json` | Scripts và thư viện frontend |
| `requirements.txt` | Thư viện Python |
| `.env.example` | Mẫu cấu hình; cần sao chép thành `.env` và thay placeholder |
| `.gitignore` | Bỏ qua `.env`, môi trường ảo, cache Python và build frontend |
| `README.md` | Cài đặt, cấu hình và chạy nhanh |

### 6.4 Luồng một request chi tiết

```mermaid
sequenceDiagram
    actor Student as Người học
    participant React as React frontend
    participant FastAPI as FastAPI backend
    participant Env as .env
    participant Gemini as Gemini Interactions API

    Student->>React: Nhập câu hỏi
    React->>FastAPI: GET /api/health (khi mở trang)
    FastAPI-->>React: status, configured, model
    Student->>React: Gửi câu hỏi
    React->>FastAPI: POST /api/chat {message, conversation_id?}
    FastAPI->>Env: Nạp GEMINI_API_KEY khi app khởi động
    FastAPI->>Gemini: model + input + system_instruction + previous_interaction_id?
    Gemini-->>FastAPI: output_text + id
    FastAPI-->>React: {answer, conversation_id}
    React-->>Student: Hiển thị Markdown/LaTeX
```

## 7. Thiết kế API và dữ liệu

### `GET /api/health`

Phản hồi thành công:

```json
{
  "status": "ok",
  "configured": true,
  "model": "gemini-3.5-flash-lite"
}
```

`configured: true` chỉ cho biết backend nhìn thấy khóa và tạo client; không chứng minh khóa còn hiệu lực hoặc model có thể gọi thành công.

### `POST /api/chat`

Request:

```json
{
  "message": "Giải phương trình 2x + 5 = 13",
  "conversation_id": "id-từ-lượt-trước-hoặc-null",
  "mode": "full"
}
```

- `message`: bắt buộc, sau khi bỏ khoảng trắng phải còn nội dung; tối đa 8.000 ký tự.
- `conversation_id`: tùy chọn; frontend gửi ID của interaction trước để Gemini nối ngữ cảnh.
- `mode`: tùy chọn; `full` để nhận lời giải đầy đủ (mặc định) hoặc `hint` để nhận từng gợi ý một.
- Trường JSON ngoài schema bị từ chối.

Response thành công:

```json
{
  "answer": "Các bước giải...",
  "conversation_id": "id-của-interaction-mới"
}
```

Mã lỗi chính:

| HTTP | Ý nghĩa |
|---|---|
| `422` | Request sai định dạng, thiếu/trống message, message quá dài hoặc có trường không hợp lệ |
| `503` | Backend không có `GEMINI_API_KEY` |
| `502` | Gemini API báo lỗi hoặc không trả văn bản |

Lỗi upstream hiện trả chi tiết exception về phía API. Trước khi mở ứng dụng ra Internet cần rà soát thông tin nhạy cảm trong lỗi, chuẩn hóa mã lỗi và không để lộ dữ liệu nội bộ.

## 8. Thiết kế prompt và chất lượng nghiệp vụ

Prompt trong [backend/prompts.py](./backend/prompts.py) yêu cầu:

1. Mặc định trả lời bằng tiếng Việt.
2. Khi hỏi công thức, nêu công thức, giải thích ký hiệu/điều kiện và có ví dụ thay số.
3. Khi hỏi bài, nêu đáp án, giải theo bước và kiểm tra kết quả khi có thể.
4. Dùng `$...$` cho công thức inline và `$$...$$` cho công thức riêng dòng.
5. Hỏi lại nếu thiếu dữ kiện hoặc có nhiều cách hiểu.
6. Thừa nhận không chắc chắn thay vì khẳng định bừa.

Prompt là chỉ dẫn gửi cùng request, **không phải luật cưỡng chế**. Model có thể bỏ sót yêu cầu, tính sai hoặc định dạng LaTeX lỗi. Muốn tăng độ tin cậy cần bổ sung bộ câu hỏi chuẩn, kiểm tra đáp án độc lập, kiểm thử nhiều model và theo dõi lỗi thực tế.

## 9. Quy trình phát triển phần mềm (SDLC)

Quy trình dưới đây vừa mô tả các quyết định trong ứng dụng hiện tại, vừa là quy trình nên lặp lại khi sửa/mở rộng. Không phải mọi tài liệu/quy trình production trong danh sách đều đã được thực hiện.

### Giai đoạn 1 — Phân tích yêu cầu

1. Xác định người dùng: người học cần hỏi Toán dễ dàng bằng tiếng Việt.
2. Xác định vấn đề và kết quả mong đợi: hiểu công thức, nhìn thấy ví dụ, nhận lời giải có bước.
3. Viết user story, ví dụ:
   - “Là người học, tôi muốn gửi bài toán để xem các bước giải.”
   - “Là người học, tôi muốn hỏi tiếp trong cùng cuộc trò chuyện.”
   - “Là người vận hành, tôi muốn giữ khóa API trên backend.”
4. Chuyển user story thành yêu cầu chức năng và tiêu chí nghiệm thu ở mục 3–4.
5. Ghi rõ giới hạn, giả định, rủi ro và các yêu cầu chưa làm.
6. Ưu tiên theo giá trị:
   - P0: chat hoạt động, bảo vệ khóa, xử lý lỗi.
   - P1: hiển thị công thức tốt, thiết kế responsive, reset chat.
   - P2: lưu lịch sử, tài khoản, tải ảnh, thống kê, triển khai public.

Khi nhận yêu cầu mới, trước tiên xác định người dùng nào bị ảnh hưởng, hành vi mong muốn, trường hợp lỗi, giới hạn dữ liệu và cách nghiệm thu. Không chỉ bắt tay viết code dựa trên một câu mô tả ngắn.

### Giai đoạn 2 — Thiết kế

1. Chọn ranh giới FE/BE: trình duyệt không giữ Gemini key; backend gọi Gemini.
2. Thiết kế luồng dữ liệu và endpoint trước khi nối giao diện.
3. Định nghĩa request/response, validation và lỗi có thể xảy ra.
4. Thiết kế state UI: kiểm tra kết nối, màn hình rỗng, đang tải, hội thoại, lỗi.
5. Chọn Markdown/KaTeX để biểu diễn lời giải và công thức.
6. Xác định dữ liệu nào tồn tại ở đâu:
   - Khóa: `.env` trên backend.
   - Tin nhắn và conversation ID: state tạm của React.
   - Nội dung interaction: được gửi đến Gemini; ứng dụng không có database chat riêng.
7. Xem xét bảo mật, quota, quyền riêng tư và hành vi khi Gemini không sẵn sàng.

### Giai đoạn 3 — Triển khai

1. Tách prompt và cấu hình khỏi handler để dễ thay đổi.
2. Triển khai backend schema/validation trước.
3. Mock Gemini khi kiểm tra backend để test không gọi API thật, không tốn quota.
4. Triển khai giao diện theo state và hợp đồng API.
5. Giữ khóa ở server, đưa file secret vào `.gitignore`.
6. Chạy cài đặt dependencies trong môi trường dự án; không sửa Python toàn cục khi không cần.
7. Tự kiểm tra thay đổi bằng diff, formatter/linter/build/tests trước khi giao.

**Quy tắc sửa an toàn:** thay đổi nhỏ, đúng phạm vi; không ghi đè công việc chưa rõ nguồn gốc; cập nhật tài liệu khi hành vi/cấu hình thay đổi; không ghi khóa thật vào mã, test, log hay tài liệu.

### Giai đoạn 4 — Kiểm thử

Kiểm thử theo nhiều lớp:

| Lớp | Kiểm tra | Hiện trạng |
|---|---|---|
| Unit/config | `.env` được nạp; biến hệ điều hành có ưu tiên cao hơn file | Có test trong `tests/test_api.py` |
| API/backend | Schema, ngữ cảnh hội thoại, prompt và response | Có một số test với Gemini fake |
| Validation | Message trống và JSON sai | Có kiểm tra message trống; nên bổ sung các biên 8.000 ký tự, trường lạ, thiếu field |
| Frontend build | TypeScript compile và Vite production build | Chạy bằng `npm run build` |
| Frontend lint | Lỗi/khuyến nghị lint | Chạy bằng `npm run lint` |
| Tích hợp | FE -> proxy -> backend -> Gemini test/staging | Chưa có automated end-to-end trong repository |
| Thủ công | Desktop, mobile, Enter, Shift+Enter, lỗi mạng, reset, LaTeX | Đã kiểm tra một số thao tác trên trình duyệt; cần chạy lại sau thay đổi lớn |
| Bảo mật | Không lộ key, CORS đúng, validation, dependency scan | Chưa có quy trình kiểm toán tự động |

Chạy backend tests:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Chạy frontend build và lint:

```powershell
Set-Location .\frontend
npm run build
npm run lint
```

Nên kiểm thử cả kết quả thành công lẫn tình huống: không có key, key sai, quota hết, Gemini 404/model không hỗ trợ, upstream không trả text, backend offline, phản hồi JSON sai, người dùng reset hoặc tải lại trang.

**Nguyên tắc:** unit tests dùng fake/stub để có kết quả lặp lại. Chỉ gọi Gemini thật trong bài smoke test có kiểm soát, có khóa hợp lệ và chấp nhận quota/chi phí tương ứng.

### Giai đoạn 5 — Triển khai

#### Chạy local (đã hỗ trợ)

- Cài Python, Node.js và dependencies.
- Tạo `.env` từ `.env.example`.
- Chạy FastAPI ở `127.0.0.1:8000`.
- Chạy Vite ở `localhost:5173`.
- Dùng Vite proxy chuyển `/api` đến backend.

Đây là **chế độ phát triển**, không phải triển khai production. Người dùng phải giữ hai tiến trình đang chạy; frontend dev server không phải web host public.

#### Đưa lên môi trường production (chưa triển khai)

Trước khi public cần thiết kế và kiểm chứng riêng:

1. Nơi host frontend và backend, HTTPS/domain, cấu hình biến môi trường bằng secret manager.
2. Không đưa `.env` lên server repository hoặc bundle frontend.
3. CORS allowlist domain thực, xác thực người dùng, rate limit/quota và chống lạm dụng API.
4. Giới hạn request/timeouts, xử lý lỗi upstream, retry có backoff và log đã che secret/PII.
5. Chính sách lưu trữ, thời hạn xóa, quyền riêng tư và consent khi gửi dữ liệu tới Gemini.
6. Giám sát health, lỗi, chi phí/quota, cảnh báo, backup và hướng rollback.
7. Khóa phiên bản dependencies, build tái lập, quản lý môi trường dev/staging/prod.
8. Thử tải và rà soát bảo mật trước khi cho nhiều người dùng truy cập.

Không nên chỉ chạy `vite --host 0.0.0.0` hoặc mở cổng router để biến bản dev thành dịch vụ Internet.

### Giai đoạn 6 — Bảo trì và cải tiến

- **Sau mỗi lần nâng dependency:** cài lại từ manifest/lockfile, chạy tests, build và lint.
- **Khi Gemini đổi model/API:** kiểm tra model khả dụng, cập nhật cấu hình mặc định và chạy integration smoke test có kiểm soát.
- **Khi có lỗi:** ghi lại bước tái hiện, log đã che dữ liệu riêng tư, expected/actual, thêm test tái hiện rồi mới sửa.
- **Khi sửa prompt:** lưu bộ câu hỏi đánh giá cho công thức, đại số, hình học, giải tích, đề mơ hồ và phản hồi tiếng Việt; so sánh chất lượng trước/sau.
- **Khi sửa API:** cập nhật schema, UI error handling, API docs và tests cùng một thay đổi.
- **Khi sửa giao diện:** kiểm tra desktop/mobile, bàn phím, focus, loading và lỗi.
- **Định kỳ:** xem cảnh báo dependencies, quota/cost, key rotation, chính sách dữ liệu và issue chưa xử lý.
- **Phát hành:** ghi version/changelog, kiểm tra build/tests, có phương án quay lại version ổn định.

## 10. Cách một người mới nên đọc và sửa code

### Muốn đổi cách AI giải bài

Đọc/sửa [backend/prompts.py](./backend/prompts.py). Giữ chỉ dẫn ngắn, rõ, có ví dụ đầu ra mong muốn. Sau khi đổi, chạy backend tests và đánh giá một tập câu hỏi chuẩn bằng model. Không kỳ vọng prompt bảo đảm mọi đáp án đúng.

### Muốn đổi model

Sửa `GEMINI_MODEL` trong `.env`; nếu không có biến này, backend dùng mặc định trong [backend/api.py](./backend/api.py). Dùng model mà tài khoản/API key thực tế hỗ trợ; sau đó khởi động lại backend và thử smoke test.

### Muốn đổi giao diện

- Bố cục, state, gọi API: [frontend/src/App.tsx](./frontend/src/App.tsx).
- Màu, khoảng cách, responsive: [frontend/src/App.css](./frontend/src/App.css) và [frontend/src/index.css](./frontend/src/index.css).
- Cách trình bày Markdown/Toán: [frontend/src/MarkdownMessage.tsx](./frontend/src/MarkdownMessage.tsx).
- Sau sửa: `npm run build`, `npm run lint`, rồi thử desktop/mobile.

### Muốn thêm API hoặc đổi định dạng dữ liệu

Sửa schema/endpoint ở [backend/api.py](./backend/api.py), sau đó cập nhật nơi gọi API trong `frontend/src/App.tsx`, thêm tests vào [tests/test_api.py](./tests/test_api.py), sửa README và tài liệu này. Không đổi tên trường response ở một phía mà quên phía còn lại.

### Muốn lưu lịch sử chat thật

Hiện state chat chỉ nằm trong React và mất khi reload. Để lưu bền vững cần thiết kế thêm database, schema hội thoại/tin nhắn, người sở hữu, chính sách xóa, xác thực, migration và kiểm thử quyền truy cập. Không nên lưu hội thoại nhạy cảm vô thời hạn.

### Muốn tiếp tục dùng CLI

[main.py](./main.py) là chatbot terminal riêng, dùng chung prompt và loader `.env`; thay đổi web UI không tự động thay đổi giao diện CLI.

## 11. Rủi ro, giới hạn và hướng phát triển

| Rủi ro/giới hạn | Tác động | Hướng xử lý |
|---|---|---|
| AI có thể giải sai hoặc bịa giải thích | Người học hiểu sai Toán | Bộ đánh giá chuẩn, kiểm tra bằng công cụ toán, cảnh báo rõ |
| API key sai, quota hết hoặc model bị ngừng | Chat không hoạt động | Thông báo lỗi dễ hiểu, theo dõi quota, quy trình đổi model/key |
| Không có đăng nhập và rate limiting | Nếu mở public có thể bị lạm dụng | Xác thực, giới hạn theo người dùng/IP và theo dõi chi phí |
| Không có database hội thoại | Mất lịch sử khi tải lại | Chỉ triển khai nếu có yêu cầu nghiệp vụ và chính sách lưu dữ liệu |
| Request đồng bộ, không stream | Người dùng đợi lâu | Streaming/SSE hoặc WebSocket nếu UX yêu cầu |
| Lỗi upstream được chuyển tiếp chi tiết | Có thể trả thông tin kỹ thuật | Chuẩn hóa lỗi public và ghi log server đã lọc |
| Chưa có test frontend tự động | Lỗi UI có thể lọt | Thêm component test và E2E cho các luồng chính |
| Chưa có production deployment | Không phục vụ người dùng Internet | Thiết kế môi trường, bảo mật, quan sát và rollback trước |

## 12. Thuật ngữ

- **Frontend (FE):** phần giao diện chạy trong trình duyệt.
- **Backend (BE):** chương trình server xử lý request, giữ secret và gọi dịch vụ AI.
- **API:** hợp đồng để FE và BE trao đổi dữ liệu.
- **Endpoint:** một địa chỉ/chức năng API, ví dụ `POST /api/chat`.
- **Request/response:** dữ liệu gửi lên/dữ liệu trả về.
- **State:** dữ liệu tạm mà giao diện đang giữ.
- **Model:** mô hình AI được Gemini cung cấp.
- **System prompt:** chỉ dẫn vai trò và cách trả lời gửi cho model.
- **Interaction ID:** mã Gemini trả về dùng nối lượt sau; không phải mật khẩu nhưng nên xử lý như dữ liệu hội thoại.
- **LaTeX:** cú pháp để hiển thị công thức Toán.
- **`.env`:** file cấu hình riêng trên máy, chứa secret; không commit.
- **Dependency:** thư viện bên ngoài mà dự án cần để chạy.
- **Build:** bước biên dịch/đóng gói frontend thành bản phát hành.
- **Smoke test:** kiểm tra nhanh một luồng chính trên hệ thống thật sau khi triển khai.
- **CI/CD:** quy trình tự động kiểm tra và phát hành khi code thay đổi; dự án hiện chưa cấu hình.

## 13. Checklist trước khi giao một thay đổi

- [ ] Yêu cầu, người dùng bị ảnh hưởng và tiêu chí nghiệm thu đã rõ.
- [ ] Đã kiểm tra prior art và dùng đúng kiến trúc/hợp đồng đang có.
- [ ] Không sửa hoặc đưa secret vào code, test, screenshot hay tài liệu.
- [ ] Có test cho hành vi mới/lỗi được sửa; test không phụ thuộc Gemini thật nếu không cần.
- [ ] Backend tests, frontend build và lint phù hợp với thay đổi đều đạt.
- [ ] Đã thử trạng thái lỗi và, nếu có giao diện, desktop/mobile.
- [ ] README và đặc tả được cập nhật nếu cách cài/chạy/hành vi đã thay đổi.
- [ ] Nêu rõ phần chưa kiểm thử hoặc giới hạn còn tồn tại.
