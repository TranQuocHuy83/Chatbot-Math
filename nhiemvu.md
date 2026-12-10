# NHIỆM VỤ

Bạn là chuyên gia soạn bài thuyết trình báo cáo dự án công nghệ giáo dục. Hãy soạn một bộ slide PowerPoint (.pptx) có tên là "Báo Cáo" hoàn chỉnh, từ đầu đến cuối, giới thiệu và báo cáo về hệ thống **chatbot Gia sư Toán "mathmate"** trong thư mục dự án này sử dụng template giống CTU_PowerPoint_Template.pptx.

## THÔNG TIN BỐI CẢNH (người dùng điền)

- Nhóm báo cáo: [NHÓM 5] gồm các Thành Viên: Trần Quốc xxx, Lâm Cẩm xxx, Giáp Minh xx
- Đơn vị/trường/lớp: [Lớp ThS KHMT K33, khoa Khoa học máy tính, trường CNTT & TT]
- Dịp trình bày: [báo cáo đồ án môn Năng lực số nâng cao CT999]
- Người hướng dẫn: [TS. Trần Nguyễn xxx]
- Thời lượng: [số phút] → số slide mục tiêu: khoảng 1 slide / 1 phút nội dung chính, tối đa 22 slide
- Ngôn ngữ: tiếng Việt

## BƯỚC 1: KHẢO SÁT HỆ THỐNG TRƯỚC KHI VIẾT (bắt buộc)

Đọc toàn bộ mã nguồn, file cấu hình, prompt và README để nắm đúng hệ thống. **Chỉ đưa vào slide những gì thực sự có trong code.** Lập danh sách và xác minh:

1. Danh sách tính năng thực tế đang chạy (đối chiếu từng tính năng, không suy đoán). Gợi ý cần kiểm tra: chế độ giải đầy đủ / gợi ý từng bước, đọc đề từ ảnh và xác nhận lại, kiểm chứng bằng SymPy qua function calling, vẽ đồ thị hàm số, hình học phẳng, hình học 3D, tổng/hiệu vectơ, sinh bài luyện tập (trắc nghiệm, đúng/sai, trả lời ngắn), chế độ thi thử, đặt tên hội thoại tự động, thẻ gợi ý theo chủ đề (Đại số, Hình học, Giải tích, Ôn tập), lịch sử hội thoại, hiển thị công thức bằng KaTeX, và mọi tính năng khác bạn tìm thấy.
2. Kiến trúc: framework frontend, backend, cách gọi Gemini, mô hình chính và mô hình dự phòng, cơ chế thử lại khi lỗi 503/429, nơi lưu dữ liệu, cách triển khai (nếu đã triển khai).
3. Các prompt hệ thống và cách thiết kế (vai trò gia sư, quy tắc định dạng LaTeX, chế độ gợi ý, lược đồ JSON cho hình vẽ/quiz/đề thi).
4. Các vấn đề kỹ thuật đã gặp và cách đã giải quyết (ví dụ: lỗi hiển thị ký hiệu toán như `/=` hoặc số mũ, lỗi 503 quá tải mô hình, bảo mật API key).
5. Số liệu có thật: số tính năng, số file/dòng code, số loại câu hỏi, số chủ đề, kết quả kiểm thử nếu có.

Nếu một thông tin KHÔNG tìm thấy trong dự án, ghi rõ trong slide hoặc ghi chú là **[CẦN BỔ SUNG: ...]**. Tuyệt đối không bịa số liệu, kết quả khảo sát, số người dùng, độ chính xác hay phần trăm cải thiện.

## BƯỚC 2: CẤU TRÚC BÀI BÁO CÁO

Theo mạch báo cáo khoa học: vấn đề → giải pháp → thiết kế → kết quả → đánh giá → hướng phát triển. Điều chỉnh số slide cho khớp thời lượng.

1. **Trang bìa:** tên đề tài, tên sản phẩm, người báo cáo, đơn vị, ngày.
2. **Nội dung trình bày:** mục lục 5-6 mục.
3. **Đặt vấn đề:** khó khăn khi học Toán (không có người hướng dẫn kịp lúc, chỉ có đáp số, ngại hỏi, khó nhập công thức). Chỉ nêu số liệu nếu có nguồn dẫn rõ ràng.
4. **Mục tiêu và đối tượng người dùng:** hệ thống giải quyết điều gì, dành cho ai (học sinh lớp mấy, mục đích gì).
5. **Giới thiệu sản phẩm:** ảnh chụp màn hình giao diện chính, câu giới thiệu một dòng, điểm khác biệt chính.
6. **Tổng quan tính năng:** sơ đồ hoặc lưới biểu tượng gom các tính năng thành nhóm (học và giải bài / trực quan hóa / luyện tập và kiểm tra / tiện ích).
   7-12. **Mỗi tính năng nổi bật một slide** (chọn 5-6 cái đáng giá nhất, theo đúng những gì code có): mục đích → cách hoạt động → ảnh minh họa → lợi ích cho người học. Ưu tiên: chế độ gợi ý từng bước, đọc đề từ ảnh, kiểm chứng bằng SymPy, đồ thị và hình học 2D/3D, luyện tập và thi thử.
7. **Kiến trúc hệ thống:** sơ đồ khối từ giao diện → backend → Gemini → công cụ SymPy → dữ liệu. Chú thích ngắn từng khối.
8. **Công nghệ sử dụng:** bảng công nghệ theo từng lớp (frontend, backend, AI, hiển thị công thức, vẽ hình, triển khai) và lý do chọn.
9. **Thiết kế prompt và dữ liệu có cấu trúc:** cách định hướng AI làm gia sư (không chỉ đưa đáp số), JSON schema cho hình vẽ và quiz. Chỉ nêu ví dụ ngắn, không dán nguyên prompt dài.
10. **Độ tin cậy và xử lý lỗi:** kiểm chứng bằng công cụ tính toán, chuẩn hóa ký hiệu toán, thử lại có độ trễ khi lỗi 503/429, mô hình dự phòng, thông báo thân thiện.
11. **Thách thức và giải pháp:** bảng 3-4 vấn đề thực tế đã gặp trong dự án → nguyên nhân → cách xử lý.
12. **Triển khai và chi phí:** cách đưa lên mạng, lưu API key an toàn, giới hạn dùng, chi phí (nêu đúng thực tế dự án đang dùng).
13. **Demo / kịch bản minh họa:** 2-3 tình huống người dùng thật (ví dụ học sinh gửi ảnh bài phương trình bậc hai, hỏi gợi ý từng bước, vẽ đồ thị, làm bài luyện tập). Dùng ảnh chụp màn hình theo thứ tự các bước.
14. **Đánh giá kết quả:** những gì đã đạt được so với mục tiêu ban đầu; kết quả kiểm thử nếu có. Nếu chưa có số liệu thực nghiệm, ghi **[CẦN BỔ SUNG]** thay vì tự điền.
15. **Hạn chế và hướng phát triển:** hạn chế thật của hệ thống (phụ thuộc hạn mức API, AI có thể sai, quy mô người dùng, dữ liệu lưu cục bộ...) và lộ trình tiếp theo (tài khoản người dùng, bản đồ kiến thức, ôn tập ngắt quãng, nhập giọng nói, kiểm thử với học sinh thật...).
16. **Kết luận và Hỏi đáp:** 3 ý chính cần nhớ, lời cảm ơn, thông tin liên hệ/đường dẫn.

## YÊU CẦU VỀ NỘI DUNG

- Mỗi slide **một thông điệp chính**. Tiêu đề viết thành câu nêu kết luận (ví dụ: "Gợi ý từng bước giúp học sinh tự tìm ra lời giải"), không chỉ là nhãn như "Tính năng 1".
- Văn phong báo cáo: trang trọng, ngắn gọn, chính xác. Tối đa 5 gạch đầu dòng mỗi slide, mỗi gạch không quá 15 từ. Ưu tiên sơ đồ, bảng, ảnh hơn đoạn văn.
- Các slide tính năng, kiến trúc và demo phải có hình ảnh hoặc sơ đồ.
- Thuật ngữ nhất quán xuyên suốt (ví dụ luôn dùng "kiểm chứng bằng SymPy", không đổi cách gọi).
- Mỗi slide có **ghi chú người nói (speaker notes)** 3-5 câu: lời dẫn mạch lạc, chuyển ý sang slide sau, kèm câu hỏi giám khảo có thể hỏi và gợi ý trả lời ở các slide quan trọng.
- Công thức toán trên slide (nếu có) hiển thị đúng: số mũ nhỏ, ký hiệu ≠ ≤ ≥, vectơ có mũi tên phía trên. Dùng ký hiệu Unicode hoặc chèn ảnh công thức thay vì chữ thô như `x^2` hay `/=`.

## YÊU CẦU VỀ HÌNH ẢNH

- Chạy ứng dụng (hoặc dùng ảnh có sẵn) để chụp ảnh màn hình thật: màn hình chính, chế độ gợi ý, đọc ảnh đề, đồ thị, hình 3D, bài luyện tập, thi thử. Nếu không chạy được, để khung ảnh trống kèm chú thích **[CHÈN ẢNH: mô tả cần chụp]**, không dùng ảnh minh họa giả.
- Sơ đồ kiến trúc và quy trình tự vẽ bằng hình khối trong PowerPoint (không dùng ảnh mờ).
- Ảnh chụp màn hình phải rõ nét, cắt gọn, đóng khung bo góc, thêm chú thích mũi tên nếu cần nhấn mạnh.

## YÊU CẦU VỀ THIẾT KẾ

- Khổ 16:9. Bảng màu lấy theo giao diện sản phẩm: nền sidebar xanh navy đậm, màu nhấn tím (#6C5CE7 hoặc gần giống, hãy lấy mã màu thực từ file CSS), nền sáng. Tối đa 3 màu chính.
- Phông chữ hỗ trợ tiếng Việt đầy đủ dấu (ví dụ Be Vietnam Pro, Inter hoặc Calibri); tiêu đề ≥ 32pt, nội dung ≥ 20pt, chú thích ≥ 14pt.
- Bố cục nhất quán: dùng mẫu slide (master) với vị trí tiêu đề, số trang và logo cố định. Chừa khoảng trắng, không nhồi chữ.
- Slide bìa và slide kết có thiết kế riêng, nổi bật. Có thể dùng slide phân cách ngắn cho mỗi phần lớn.
- Biểu đồ/bảng dùng đúng một kiểu trình bày thống nhất.

## ĐẦU RA

1. File `MathMate_BaoCao.pptx` đặt trong thư mục outputs, mở được bằng PowerPoint.
2. Sau khi tạo xong: **mở file, kiểm tra từng slide** (chữ không tràn khung, ảnh không vỡ, dấu tiếng Việt hiển thị đúng, công thức đúng), sửa lỗi nếu có.
3. Cuối cùng báo cáo ngắn gọn cho tôi:
   - Danh sách các mục đánh dấu **[CẦN BỔ SUNG]** mà tôi phải tự điền hoặc chụp ảnh thêm.
   - Danh sách tính năng bạn xác nhận có trong code và danh sách tính năng bạn đã loại khỏi slide vì không tìm thấy.
   - 5 câu hỏi mà người nghe có thể hỏi nhiều nhất về hệ thống này, kèm gợi ý trả lời dựa trên code thật.
