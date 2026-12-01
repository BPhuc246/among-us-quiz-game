// Đọc văn bản dán vào + file tải lên, rồi chia thành các phần để gửi AI.
import mammoth from "mammoth";
import { pdfToMarkedText, markBoldAnswers } from "./pdf.js";
import { QUESTION_START } from "./text.js";

/**
 * @typedef {import("./types.js").UploadedFile} UploadedFile
 * @typedef {import("./types.js").ContentPart} ContentPart
 * @typedef {import("./types.js").TextPart} TextPart
 * @typedef {import("./types.js").Chunk} Chunk
 */

// Đề dài (vd 270 câu) không thể chuyển trong 1 lần gọi: AI chỉ trả vài câu rồi dừng.
// Nên chia thành từng phần QUESTIONS_PER_CHUNK câu.
const QUESTIONS_PER_CHUNK = 25;
const MAX_CHUNK_CHARS = 8000; // dùng khi không nhận ra số thứ tự câu

/**
 * Chia văn bản đề thành các phần, mỗi phần tối đa QUESTIONS_PER_CHUNK câu.
 * @param {string} text
 * @returns {string[]}
 */
function splitIntoChunks(text) {
    /** @type {string[]} */
    const chunks = [];
    /** @type {string[]} */
    let current = [];
    let count = 0;
    const push = () => {
        if (current.join("").trim()) chunks.push(current.join("\n"));
        current = [];
        count = 0;
    };
    for (const line of text.split(/\r?\n/)) {
        const isStart = QUESTION_START.test(line);
        if (isStart && count === QUESTIONS_PER_CHUNK) push();
        // Không có số thứ tự câu -> cắt theo độ dài, ở ranh giới dòng
        if (
            !isStart &&
            count === 0 &&
            current.join("\n").length > MAX_CHUNK_CHARS
        )
            push();
        if (isStart) count++;
        current.push(line);
    }
    push();
    return chunks;
}

/**
 * Đếm số câu hỏi trong một phần đề.
 * @param {string} text
 * @returns {number}
 */
const countQuestions = (text) =>
    text.split(/\r?\n/).filter((l) => QUESTION_START.test(l)).length;

/**
 * Ô câu hỏi đang chứa JSON kết quả cũ (không phải đề mới)?
 * @param {string} text
 * @returns {boolean}
 */
function isQuestionJson(text) {
    try {
        const v = JSON.parse(text);
        return (
            Array.isArray(v) &&
            v.every((q) => q && typeof q === "object" && "options" in q)
        );
    } catch {
        return false;
    }
}

/**
 * @param {string} t
 * @returns {TextPart}
 */
const textPart = (t) => ({ type: "text", text: t });

/**
 * Gộp văn bản dán vào và file tải lên thành các phần (mỗi phần = nội dung 1 lần gọi AI).
 * @param {string | undefined} text
 * @param {UploadedFile | null | undefined} file
 * @returns {Promise<Chunk[]>}
 */
export async function buildChunks(text, file) {
    /** @type {string[]} */
    const texts = [];
    /** @type {ContentPart | null} phần không phải chữ (ảnh, PDF scan): gửi nguyên, 1 lần gọi */
    let media = null;

    // Có file mà ô câu hỏi vẫn còn JSON kết quả lần trước -> bỏ qua, tránh trùng câu
    if (text?.trim() && !(file?.data && isQuestionJson(text))) texts.push(text);

    if (file?.data) {
        const name = file.name || "file";
        const ext = (name.split(".").pop() ?? "").toLowerCase();
        const buffer = Buffer.from(file.data, "base64");

        if (ext === "docx") {
            // Word: AI không đọc trực tiếp được -> lấy chữ ra trước
            const { value } = await mammoth.extractRawText({ buffer });
            texts.push(value);
        } else if (ext === "pdf") {
            // PDF có chữ: tự lấy chữ, lựa chọn in đậm (thường là đáp án) được gắn ✓
            const marked = await pdfToMarkedText(buffer);
            if (marked.replace(/\s|\*/g, "").length > 50) {
                texts.push(markBoldAnswers(marked));
            } else {
                // PDF scan (chỉ có ảnh): gửi nguyên file để AI tự đọc
                media = {
                    type: "file",
                    file: {
                        filename: name,
                        file_data: `data:application/pdf;base64,${file.data}`,
                    },
                };
            }
        } else if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
            // Ảnh chụp đề: AI đọc chữ trong ảnh
            const mime = ext === "jpg" ? "jpeg" : ext;
            media = {
                type: "image_url",
                image_url: { url: `data:image/${mime};base64,${file.data}` },
            };
        } else {
            // .txt, .csv, .md... -> đọc thẳng thành chữ
            texts.push(buffer.toString("utf8"));
        }
    }

    // Ảnh / PDF scan: gửi nguyên 1 lần, không đếm được số câu
    if (media) return [{ content: [...texts.map(textPart), media], count: 0 }];

    const chunks = splitIntoChunks(texts.join("\n\n"));
    if (chunks.length === 0) throw new Error("Chưa có câu hỏi hoặc file nào.");
    // count được báo cho AI (trong openai.js) để không bỏ sót câu
    return chunks.map((t) => ({ content: [textPart(t)], count: countQuestions(t) }));
}
