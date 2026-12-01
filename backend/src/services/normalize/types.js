// Kiểu dữ liệu (JSDoc) dùng chung cho phần chuẩn hóa câu hỏi.

/**
 * File đề do frontend gửi lên.
 * @typedef {Object} UploadedFile
 * @property {string} name
 * @property {string} data  nội dung file dạng base64
 */

/**
 * Câu hỏi AI trả về (đúng khung SCHEMA trong openai.js).
 * @typedef {Object} QuizQuestion
 * @property {string} title
 * @property {string} description
 * @property {string[]} options
 * @property {number} answer_index
 * @property {string} explain
 */

/**
 * Câu hỏi đúng định dạng game, trả về cho frontend.
 * @typedef {Object} ResultQuestion
 * @property {string} title
 * @property {string} description
 * @property {string[]} options
 * @property {string} answer
 * @property {string} explain
 */

/**
 * @typedef {import("openai/resources/chat/completions").ChatCompletionContentPart} ContentPart
 * @typedef {import("openai/resources/chat/completions").ChatCompletionContentPartText} TextPart
 */

/**
 * Một phần đề = nội dung 1 lần gọi AI.
 * @typedef {Object} Chunk
 * @property {ContentPart[]} content  nội dung tin nhắn gửi AI (chữ, ảnh hoặc file)
 * @property {number} count  số câu đếm được trong phần đề (0 = không đếm được, vd ảnh)
 */

export {};
