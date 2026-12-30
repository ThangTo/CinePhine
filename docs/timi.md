# Timi trên CinePhine

## Mục tiêu và phạm vi

Thứ tự ưu tiên là nghe được trên nhiều trình duyệt, phản hồi nhanh, làm đúng việc rồi mới xử lý hội thoại phức tạp. Giữ TensorFlow.js nhận “Hey Timi”, HTTP cho văn bản, hệ thống LLM và ElevenLabs hiện có. Không cần chạy dịch vụ nhận diện trên VPS. Đường phát HLS, lọc quảng cáo và chính sách tải phân đoạn giữ nguyên.

## Phase 1 — Nhận diện giọng nói

1. Khi bật, khởi tạo âm thanh từ thao tác người dùng và đọc lựa chọn trong phiên. Chờ tương tác nếu trang vừa được tải lại và trình duyệt chặn âm thanh. Dừng mic, hủy phiên, thu hồi worker và khôi phục âm lượng khi tắt.
2. Dùng Web Speech tiếng Việt nếu có. Chỉ coi là hoạt động khi trả kết quả. Phân biệt lỗi dịch vụ, quyền mic, thiết bị, im lặng và người dùng hủy. Không gửi kết quả tạm thời hay thực thi hai lần khi cả error và end cùng phát.
3. Nếu thiếu API hoặc dịch vụ lỗi, chuyển sang TinyASR tiếng Việt. Ghi nhớ trong phiên, thử Web Speech lại ở phiên mới. Nếu lỗi đầu tiên xảy ra sau khi nói, báo người dùng nói lại khi bộ nhận diện sẵn sàng.
4. Tải theo nhu cầu WASM một luồng, model vi và Silero VAD có phiên bản cố định. Dùng Cache Storage, có thể phục vụ từ R2/CDN. Không yêu cầu SharedArrayBuffer, không thay đổi header toàn trang. Khi tải chỉ hiện “Đang thiết lập nhận diện giọng nói cho Timi” và phần trăm.
5. Thu âm ngắn, giảm tiếng phim, dùng khử vọng, lọc nhiễu và điều chỉnh gain khi hỗ trợ. Chuyển về PCM mono 16 kHz. Tách suy luận khỏi giao diện bằng Web Worker, kết thúc theo khoảng lặng hoặc tối đa 7 giây. Chỉ trả văn bản cho luồng lệnh chung.
6. Kiểm thử bằng mẫu tiếng Việt, giả lập lỗi mạng, không có API, mic bị từ chối, mất mạng khi có cache, bật tắt liên tục, kiểm tra không tải TinyASR lúc Web Speech chạy tốt.

## Phase 2 — Độ trễ

1. Khớp chặt các lệnh đơn giản tại trình duyệt. Bao gồm phát, dừng, tua tương đối và theo vị trí, âm lượng, tắt tiếng, toàn màn hình, tập, bản âm thanh, điều hướng và cuộn. Chuyển câu không chắc chắn cho backend.
2. Backend ưu tiên quy tắc có sẵn trước LLM với yêu cầu rõ ràng. Kiểm tra cả khi nhà cung cấp LLM không hoạt động.
3. Thực hiện hành động trước TTS. Dùng API /ai/tts cho câu động, tái sử dụng phản hồi cố định qua bộ nhớ đệm và R2, có thể tạo trước khi triển khai. Dùng giọng trình duyệt nếu không phát được.
4. Dùng React Router, giữ phiên và model khi chuyển trang. Cập nhật bình luận tại chỗ. Thay thời gian chờ cứng bằng trạng thái hoàn thành, tránh nghe tiếng phản hồi của chính Timi. Dùng giới hạn riêng cho nghe, mạng, chờ trình phát và đọc phản hồi.
5. Kiểm thử lệnh nhanh không đi qua API xử lý lệnh, kiểm tra thứ tự hành động và âm thanh, thời gian từ kết quả STT đến thực thi.

## Phase 3 — Độ chính xác

1. Chuẩn hóa tiếng Việt, giữ nguyên nội dung tên và bình luận. Hiểu số bằng chữ, từ đệm, đồng nghĩa và lỗi STT có kiểm soát. Không đảo ý câu phủ định.
2. Xếp hạng vài kết quả tìm kiếm theo tên Việt, tên gốc, tên khác khi có, mức gần đúng và ngữ cảnh. Nếu có nhiều ứng viên hoặc chỉ gần giống, hỏi lại. Nếu độ tin cậy thấp, đưa về tìm kiếm. Không tự đoán tên để mở.
3. Lấy ngữ cảnh thật từ trang xem và video, gồm phim, tập, bản tiếng, thời lượng, vị trí, phát/dừng, buffering, âm lượng, mute và fullscreen. Trả lời câu hỏi đơn giản về thời gian và tập phim.
4. Kiểm tra tập và bản tiếng thực có, đầu/cuối danh sách, giới hạn âm lượng, lỗi phát và toàn màn hình. Đợi kết quả thực trước khi xác nhận. Yêu cầu xác nhận nội dung trước khi đăng bình luận qua tài khoản đang đăng nhập, hủy nếu đổi phim hoặc hết hạn.
5. Đánh giá bằng 100 câu chia đều cho điều khiển, tua/tập, tên phim Trung Quốc, tên tiếng Anh và câu có tiếng phim nền. Thử giọng Bắc, Trung, Nam, loa và tai nghe. Ghi riêng lỗi STT, sai ý định và hành động thất bại. Không ghi âm người dùng để đo mặc định.

## Phase 4 — Lệnh phức tạp và hội thoại

1. Tách chuỗi lệnh có thứ tự. Ví dụ “Mở tập 10 Trục Ngọc, chuyển sang lồng tiếng, tua qua 2 phút đầu rồi mở toàn màn hình”. Đợi đúng phim/tập và video sẵn sàng, dừng nếu lỗi, gặp câu hỏi hoặc người dùng hủy. Trình duyệt có thể yêu cầu click để vào toàn màn hình.
2. Sau câu hỏi của Timi, hiển thị chỉ báo mic, nghe câu tiếp theo mà không cần từ khóa trong khoảng 8–15 giây. Dừng khi im lặng, hủy hoặc hết lượt. Giữ danh sách gợi ý để hiểu “mở phim thứ hai”.
3. Tận dụng agent phim và công cụ có sẵn cho đề xuất theo thể loại, diễn viên, thời lượng, lịch sử xem, danh sách xem sau và trợ giúp. Giữ phân quyền, tách phiên của từng người dùng. Không cho văn bản LLM tự chọn URL tùy ý.
4. Ghi nhớ sở thích âm thanh khi người dùng chủ động yêu cầu. Tái sử dụng hồ sơ và lịch sử để mở lại đúng phim, tập và vị trí, ưu tiên chỉ định trực tiếp. Thử khách, người dùng đăng nhập, lịch sử rỗng, chuyển tài khoản và nguồn không có bản tiếng yêu thích.

## Nghiệm thu và phát hành

Mỗi phase có commit riêng và kiểm tra hồi quy trước khi chuyển bước. Chạy test frontend, build production, node --check và test Timi/chat backend. Kiểm tra thêm trên Chrome, Brave, thiết bị di động khi đang xem HLS với nguồn trực tiếp và nguồn cần proxy. Theo dõi thời gian tải lạnh, bộ nhớ, giật hình, độ trễ trung vị và p95. Nếu phát sinh lỗi, hoàn tác commit phụ thuộc theo thứ tự ngược.

| Chỉ số mục tiêu | Ngưỡng cần kiểm chứng |
| --- | --- |
| Phát lệnh cục bộ sau khi có văn bản | dưới 100 ms |
| Lệnh đơn giản từ cuối câu nói trên máy phù hợp | dưới 1 giây |
| Lệnh dữ liệu / hội thoại phức tạp | dưới 2 / 4 giây |
| Lệnh cơ bản tránh LLM / thực hiện đúng | trên 90% / 95% |
| Chi phí API STT / tải TinyASR khi Web Speech tốt | 0 USD / 0 byte |

Đây là tiêu chí đo, chưa phải số liệu vận hành. Chi phí lưu trữ, truyền model, LLM và TTS tính riêng.

### Phân phối TinyASR

Mặc định worker tải đúng phiên bản [TinyASR](https://github.com/dkaraush/tinyasr/tree/c2e03f26442ab2e4b9e14c3919a85eede2f86d84) theo nhu cầu từ GitHub. Có thể đặt REACT_APP_TIMI_ASR_BASE thành URL thư mục trên R2/CDN cho production. Giữ nguyên đường dẫn web/tinyasr.wasm, models/vi.tzf.gz và models/silero_vad.onnx.gz. Cho phép CORS GET từ frontend và giữ nguyên byte .gz, tránh Content-Encoding gzip cho tệp đã nén sẵn. Khi phân phối lại, kèm LICENSE Apache 2.0 và ghi công TinyASR cùng Silero VAD theo README của tác giả. Khi nâng cấp phải cập nhật mã phiên bản, kích thước và SHA-256 trong worker. Cache theo URL, kiểm tra hash trước khi dùng.

### Phản hồi cố định

Chạy `node scripts/warmTimiReplies.js` từ backend khi có khóa ElevenLabs và quyền ghi R2 để tạo trước các câu trong timiReplies.json. Thao tác này dùng hạn mức thật nếu cache chưa có. Khi chưa chạy, lần phát đầu tự tạo qua /ai/tts. Trình duyệt ghi nhớ URL các câu cố định trong phiên và dùng giọng hệ thống khi dịch vụ lỗi.
