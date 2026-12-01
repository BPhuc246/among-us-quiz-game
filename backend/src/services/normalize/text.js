// Các mẫu chữ và hàm xử lý chữ dùng chung cho cả quá trình chuẩn hóa câu hỏi.

/** Dòng bắt đầu một câu hỏi: "1.", "Câu 12:", "Q3)", có thể bị bọc ** (in đậm). */
export const QUESTION_START =
    /^\s*(?:\*\*)?\s*(?:Câu|Question|Q)?\s*\d{1,3}\s*[.):]/i;

/** Dòng bắt đầu một lựa chọn: "a.", "B)", có thể bị bọc ** (in đậm). */
export const OPTION_START = /^\s*(?:\*\*)?\s*[a-hA-H]\s*[.)]/;

/**
 * Chuẩn hóa chữ để so khớp: bỏ dấu câu, khoảng trắng, chữ hoa.
 * @param {string} str
 * @returns {string}
 */
export const normalizeForMatch = (str) =>
    str
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Bỏ dấu đánh dấu đáp án ("✓", "*", "(đúng)") và nhãn "a." mà AI lỡ chép vào nội dung lựa chọn.
 * @param {string} opt
 * @returns {string}
 */
export const cleanOption = (opt) =>
    opt
        .replace(/^\s*✓\s*/, "")
        .replace(/^\s*[a-hA-H]\s*[.)]\s+/, "")
        .replace(/^\s*\*+\s*|\s*\*+\s*$/g, "") // "Hà Nội*", "*Hà Nội"
        .replace(/\s*\((?:đúng|đ)\)\s*$/i, "") // "Hà Nội (đúng)"
        .trim();

/**
 * Bỏ số thứ tự ở đầu câu hỏi ("114. ...", "Câu 3: ...").
 * @param {string} title
 * @returns {string}
 */
export const stripQuestionNumber = (title) =>
    title.replace(/^\s*(?:Câu|Question|Q)?\s*\d{1,3}\s*[.):]\s*/i, "").trim();
