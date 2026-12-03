# Đưa dự án lên GitHub và quay về phiên bản cũ

Mở PowerShell tại thư mục dự án. Cần cài Git và tạo một repository **trống** trên GitHub trước (không chọn tạo README).

## Đưa dự án lên GitHub lần đầu

Tạo repository trống trên GitHub, rồi thay URL mẫu bằng URL của bạn. Chạy từng lệnh trong PowerShell tại thư mục dự án:

```powershell
git init                                      # Bắt đầu quản lý lịch sử code bằng Git
git add .                                     # Đưa các tệp thay đổi vào danh sách chuẩn bị lưu
git status                                    # Xem các tệp sẽ được lưu; kiểm tra không có khóa bí mật
git commit -m "Phien ban dau tien"             # Lưu mốc phiên bản đầu tiên trên máy
git branch -M main                            # Đặt tên nhánh chính là main
git remote add origin https://github.com/TEN_TAI_KHOAN/TEN_REPOSITORY.git  # Liên kết GitHub
git push -u origin main                       # Đẩy code lên GitHub lần đầu
```

Ví dụ: nếu URL repository là `https://github.com/linh/ChatbotGMN.git`, thay URL mẫu bằng URL đó. File `.env` chứa khóa API đã được `.gitignore` loại trừ; **không tải khóa API lên GitHub**.

## Mỗi khi cập nhật code

Ví dụ, sau khi sửa giao diện hoặc prompt:

```powershell
git status                            # Xem các tệp đã sửa
git add .                             # Chọn các thay đổi để lưu
git status                            # Kiểm tra lại trước khi lưu
git commit -m "Cap nhat giao dien"    # Lưu thành một mốc mới trên máy
git push                              # Đẩy mốc mới lên GitHub
```

Mỗi `commit` là một mốc để xem lại hoặc hoàn tác sau này. Đổi nội dung thông điệp cho đúng, ví dụ: `"Sua loi gui cau hoi"`.

## Hoàn tác một phiên bản đã đẩy lên

```powershell
git log --oneline                 # Liệt kê các mốc và mã ngắn của chúng
git revert MA_COMMIT_CAN_HOAN_TAC # Tạo mốc mới đảo ngược thay đổi của mốc đã chọn
git push                          # Đẩy mốc hoàn tác lên GitHub
```

Ví dụ `git log --oneline` hiện `a1b2c3d Cap nhat giao dien`, và bạn muốn bỏ thay đổi đó, chạy `git revert a1b2c3d` rồi `git push`. Dùng mã của commit cần hoàn tác. `revert` giữ nguyên lịch sử bằng cách tạo một mốc mới; phù hợp hơn việc xóa/sửa lịch sử của code đã đưa lên GitHub.
