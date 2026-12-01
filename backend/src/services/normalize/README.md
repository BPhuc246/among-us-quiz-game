# Chuẩn hóa câu hỏi (`POST /normalize`)

Biến đề trắc nghiệm ở mọi dạng (văn bản dán vào, file PDF, Word, ảnh chụp…) thành danh sách câu hỏi đúng định dạng game:

```json
[
  {
    "title": "Ai là người có công lao trong việc phát triển học thuyết kinh tế chính trị Mác – Lênin?",
    "description": "Chọn đáp án đúng.",
    "options": ["Hêghen", "Ăngghen", "Lênin", "Quesnay"],
    "answer": "Lênin",
    "explain": "Lênin được coi là người có công lao trong phát triển học thuyết."
  }
]
```

Người dùng bấm **"AI chuẩn hóa"** ở màn hình Menu, kết quả được ghi vào ô câu hỏi, sau đó tạo phòng như bình thường.

## Cài đặt

1. Cài thư viện (đã có trong `backend/package.json`: `openai`, `mammoth`, `pdfjs-dist`):

   ```bash
   cd backend
   npm install
   ```

2. Copy `backend/.env.example` thành `backend/.env` và điền key lấy tại <https://platform.openai.com/api-keys>:

   ```env
   OPENAI_API_KEY=sk-...
   OPENAI_MODEL=gpt-5-nano
   OPENAI_REASONING_EFFORT=minimal
   ```

   | Biến | Ý nghĩa |
   |---|---|
   | `OPENAI_API_KEY` | Bắt buộc. **Không commit** file `.env` (đã có trong `.gitignore`) |
   | `OPENAI_MODEL` | Mặc định `gpt-5-nano` (rẻ, nhanh) |
   | `OPENAI_REASONING_EFFORT` | Tuỳ chọn. `minimal` nhanh nhất; đổi sang `low` nếu thấy AI hay chọn sai đáp án với đề dán vào |

3. Khởi động lại backend sau khi sửa `.env` (`node --watch` không tự nạp lại `.env`).

## Cấu trúc thư mục

```
backend/src/
├── routes/normalize.js          route POST /normalize, gọi normalizeQuestions()
└── services/normalize/
    ├── index.js                 điểm vào: normalizeQuestions(text, file), ghép các bước
    ├── readFile.js              đọc file theo loại, chia đề thành từng phần
    ├── pdf.js                   đọc PDF, đánh dấu đáp án in đậm bằng ✓
    ├── openai.js                PROMPT, SCHEMA và askAI() gọi OpenAI
    ├── answers.js               chốt đáp án theo ✓, đổi sang định dạng game, lọc câu lỗi
    ├── text.js                  mẫu chữ và hàm xử lý chữ dùng chung
    └── types.js                 kiểu dữ liệu JSDoc (UploadedFile, QuizQuestion, ResultQuestion...)
```

Các file liên quan ngoài thư mục này:

| File | Vai trò |
|---|---|
| `frontend/src/pages/Menu.jsx` | Ô chọn file, nút "AI chuẩn hóa" (`handleNormalize`), đọc file thành base64 |
| `frontend/vite/config.dev.mjs` | Proxy `/normalize` từ frontend (8080) sang backend (3000) |
| `backend/src/server.js` | `express.json({ limit: "20mb" })` để nhận file base64, gắn `normalizeRouter` |
| `backend/src/managers/rooms.manager.js` | `isValidQuestionInput`: luật kiểm tra câu hỏi khi tạo phòng |

## Quy trình xử lý

```
Menu.jsx: handleNormalize()                      gửi { text, file: { name, data(base64) } }
  └─► routes/normalize.js: POST /normalize
        └─► index.js: normalizeQuestions(text, file)
              ├─ 1. readFile.js: buildChunks()
              │     ├─ pdf.js: pdfToMarkedText()      PDF -> chữ, chữ đậm bọc **...**
              │     ├─ pdf.js: markBoldAnswers()      lựa chọn in đậm -> "✓ c. ..."
              │     └─ splitIntoChunks()              chia 25 câu/phần, đếm số câu mỗi phần
              ├─ 2. mapLimit(), tối đa 4 phần cùng lúc, mỗi phần:
              │     ├─ openai.js: askAI()             gọi OpenAI (báo số câu), nhận JSON đúng SCHEMA
              │     └─ answers.js: fixAnswers()       chốt đáp án theo ✓
              └─ 3. answers.js: toGameQuestions()     định dạng game + lọc câu lỗi
```

### 1. Đọc file (`readFile.js`, `pdf.js`)

| Loại file | Cách xử lý |
|---|---|
| `.pdf` có chữ | Tự lấy chữ bằng `pdfjs-dist`, nhận chữ in đậm qua tên font (`...Bold`) |
| `.pdf` scan (chỉ có ảnh) | Gửi nguyên file cho OpenAI tự đọc |
| `.docx` | `mammoth` lấy chữ ra (AI không đọc trực tiếp file Word) |
| `.png .jpg .jpeg .webp` | Gửi dạng ảnh cho OpenAI đọc chữ trong ảnh |
| `.txt .csv .md` | Đọc thẳng thành chữ |

Không hỗ trợ `.doc` (Word 97–2003): lưu lại thành `.docx`.

Nếu ô câu hỏi vẫn còn JSON kết quả lần trước mà người dùng tải file mới lên, phần JSON đó bị bỏ qua để không trùng câu.

### 2. Dấu ✓ cho đáp án in đậm (`markBoldAnswers`)

Nhiều đề (vd trên Studocu) chỉ **in đậm** đáp án đúng. Khi lấy chữ ra, định dạng này mất, nên:

- Dòng **lựa chọn** có in đậm được gắn `✓` ở đầu: `c. **Lênin**` → `✓ c. Lênin`.
- Mọi dấu `**` còn lại bị xoá (chữ đậm trong câu hỏi chỉ là nhấn mạnh, dễ làm AI nhầm).
- Xử lý các lỗi trình bày hay gặp khi trích PDF: nhãn `a.` dính ở cuối dòng câu hỏi, lựa chọn in đậm nằm giữa dòng, lựa chọn in đậm không có nhãn, lựa chọn bị xuống dòng.

### 3. Chia đề (`splitIntoChunks`)

Gửi cả đề dài trong 1 lần, AI chỉ trả vài câu rồi dừng. Nên đề được chia thành từng phần **25 câu** (nhận ra đầu câu bằng `QUESTION_START`: `1.`, `Câu 12:`, `Q3)`). Đề không đánh số thì cắt theo độ dài (~8000 ký tự). Số câu đếm được của mỗi phần (`count`) được báo cho AI để trả đủ câu.

### 4. Gọi OpenAI (`openai.js`)

- `PROMPT`: lời dặn cách tách câu hỏi, lựa chọn, đáp án. Mỗi quy tắc trong đó sửa một lỗi đã gặp thật.
- Số câu của phần đề được ghi vào lời dặn (system), không ghi vào tin nhắn chứa đề, vì AI hay chép nhầm dòng đó vào tiêu đề câu hỏi.
- `SCHEMA` + `strict: true` (Structured Outputs): AI bắt buộc trả JSON đúng khung. AI trả `answer_index` (số) thay vì chép lại chữ đáp án.
- SDK `openai` tự thử lại khi OpenAI báo 429/5xx.

### 5. Chốt đáp án và định dạng (`answers.js`)

- **`fixAnswers`**: với câu có `✓`, code tự chọn đáp án theo đề và ghi đè lựa chọn của AI (model nhỏ vẫn chọn nhầm vài câu dù đã có ✓). Chỉ ghi đè khi số câu AI trả khớp số câu trong phần đề, để không gán nhầm sang câu khác.
- **`toGameQuestions`**: `answer_index` → `answer` (chữ), bỏ số thứ tự và dấu `✓`/`*`/`(đúng)` còn sót, **gộp lựa chọn trùng**, điền `description` mặc định, rồi **bỏ câu không đạt** luật tạo phòng (`rooms.manager.js` → `isValidQuestionInput`) để 1 câu lỗi không làm hỏng cả bộ đề.

## Kết quả đo được

Đề KTCT Mác – Lênin 270 câu (PDF 45 trang, đáp án in đậm), `gpt-5-nano` + `minimal`:

| Cách làm | Số câu | Đáp án đúng | Thời gian |
|---|---|---|---|
| Quy trình hiện tại | 270/270 | 270/270 | ~50–65 giây |
| Gửi thẳng cả file cho AI | ~11/270 | nhiều câu sai | — |
| Gửi thẳng file nhỏ 20 câu cho AI | 20/20 | ~13/20 (AI không đọc được chữ in đậm) | ~10 giây |

Với đề **ghi đáp án bằng chữ** (`*`, `Đáp án: B`, bảng đáp án cuối đề), không có dòng nào được gắn ✓, nên AI tự đọc đáp án.

## Lưu ý khi dùng

- **Chỉ cần chuẩn hóa 1 lần**: lưu lại JSON kết quả để dùng lần sau, không phải chờ và không tốn phí OpenAI. Kết quả mỗi lần chạy giống nhau về câu hỏi và đáp án (đề có in đậm); chỉ lời giải `explain` có thể khác chút.
- Trong game, mỗi người chơi nhận **5 câu ngẫu nhiên** từ bộ đề (`tasks.manager.js` → `initialize`); thứ tự lựa chọn A/B/C/D không bị xáo.
- Giới hạn kích thước request là **20MB** (file base64), đặt trong `backend/src/server.js`.
- OpenAI tính phí theo lượng chữ; với `gpt-5-nano` là model giá rẻ, đổi model với effort ở env để tối ưu kết quả đầu ra (chi phí có thể cao hơn)

## Lỗi thường gặp

| Thông báo | Nguyên nhân / cách sửa |
|---|---|
| `AI lỗi: Missing credentials...` | Chưa có `backend/.env` hoặc thiếu `OPENAI_API_KEY`; điền key rồi khởi động lại backend |
| `AI lỗi: 401 ...` | Key sai hoặc đã bị thu hồi |
| `AI lỗi: 429 ...` | Hết hạn mức / hết tiền trong tài khoản OpenAI |
| `AI lỗi: Chưa có câu hỏi hoặc file nào.` | Ô câu hỏi trống và chưa chọn file |
| `Danh sách câu hỏi không hợp lệ...` (khi tạo phòng) | JSON trong ô câu hỏi bị sửa tay sai luật: mỗi câu cần `title`, `explain`, ít nhất 2 lựa chọn **không trùng nhau**, `answer` nằm trong `options` |
| Thiếu câu hoặc sai đáp án với đề dán vào | Thử `OPENAI_REASONING_EFFORT=low` trong `.env` |
