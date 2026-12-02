// Chuẩn hóa câu hỏi: văn bản dán vào hoặc file đề -> danh sách câu hỏi đúng định dạng game.
//
//   readFile.js  đọc file theo loại (pdf, docx, ảnh, txt) và chia đề thành từng phần
//   pdf.js       đọc PDF, đánh dấu đáp án in đậm bằng ✓
//   openai.js    gửi từng phần cho OpenAI
//   answers.js   chốt đáp án theo ✓, đổi sang định dạng game, bỏ câu không hợp lệ
//   text.js      mẫu chữ và hàm xử lý chữ dùng chung
//   types.js     kiểu dữ liệu (JSDoc)
import { buildChunks } from "./readFile.js";
import { askAI } from "./openai.js";
import { fixAnswers, toGameQuestions } from "./answers.js";

/**
 * @typedef {import("./types.js").UploadedFile} UploadedFile
 * @typedef {import("./types.js").ResultQuestion} ResultQuestion
 */

const MAX_PARALLEL = 4; // tối đa 4 lần gọi OpenAI cùng lúc

/**
 * Chạy fn cho từng phần tử, tối đa `limit` cái cùng lúc, giữ đúng thứ tự kết quả.
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
async function mapLimit(items, limit, fn) {
    /** @type {R[]} */
    const results = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i], i);
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(limit, items.length) }, worker),
    );
    return results;
}

/**
 * @param {string | undefined} text văn bản trong ô câu hỏi
 * @param {UploadedFile | null | undefined} file file đề, data dạng base64
 * @returns {Promise<ResultQuestion[]>}
 */
export async function normalizeQuestions(text, file) {
    const chunks = await buildChunks(text, file);
    const t0 = Date.now();

    const parts = await mapLimit(chunks, MAX_PARALLEL, async (chunk) => {
        const questions = await askAI(chunk);
        fixAnswers(questions, chunk.content);
        return questions;
    });
    const questions = parts.flat();
    console.log(
        `AI chuẩn hóa ${questions.length} câu (${chunks.length} phần) trong ${Date.now() - t0}ms`,
    );

    return toGameQuestions(questions);
}
