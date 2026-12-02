// Sau khi AI trả kết quả: chốt đáp án theo dấu ✓ và đổi sang định dạng game.
import {
    QUESTION_START,
    OPTION_START,
    normalizeForMatch,
    cleanOption,
    stripQuestionNumber,
} from "./text.js";

/**
 * @typedef {import("./types.js").QuizQuestion} QuizQuestion
 * @typedef {import("./types.js").ResultQuestion} ResultQuestion
 * @typedef {import("./types.js").ContentPart} ContentPart
 */

/**
 * Đáp án ✓ của một câu trong đề.
 * @typedef {Object} MarkedAnswer
 * @property {string | null} text   nội dung lựa chọn có ✓ (null = câu không có ✓)
 * @property {number} position      vị trí lựa chọn có ✓ trong đề (a = 0, b = 1, ...)
 * @property {number} total         số lựa chọn của câu trong đề
 */

/**
 * Với mỗi câu trong phần đề, lấy lựa chọn có ✓ (đáp án in đậm trong PDF).
 * @param {string} chunkText
 * @returns {MarkedAnswer[]} mỗi câu một phần tử
 */
function markedAnswers(chunkText) {
    /** @type {MarkedAnswer[]} */
    const answers = [];
    for (const line of chunkText.split("\n")) {
        if (QUESTION_START.test(line)) {
            answers.push({ text: null, position: -1, total: 0 });
            continue;
        }
        const current = answers[answers.length - 1];
        if (!current) continue;
        const isMarked = line.startsWith("✓ ");
        if (!isMarked && !OPTION_START.test(line)) continue; // không phải dòng lựa chọn

        // Chỉ lấy lựa chọn ✓ đầu tiên của mỗi câu
        if (isMarked && current.text === null) {
            current.text = cleanOption(line);
            current.position = current.total;
        }
        current.total++;
    }
    return answers;
}

/**
 * So chữ giữ nguyên dấu câu, chỉ gộp khoảng trắng và bỏ chữ hoa.
 * @param {string} str
 * @returns {string}
 */
const loose = (str) =>
    str.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Vị trí của phần tử duy nhất thỏa điều kiện; -1 nếu không có hoặc có nhiều hơn 1.
 * @param {string[]} options
 * @param {(o: string) => boolean} test
 * @returns {number}
 */
function onlyMatch(options, test) {
    const hits = options.flatMap((o, i) => (test(o) ? [i] : []));
    return hits.length === 1 ? hits[0] : -1;
}

/**
 * Tìm vị trí lựa chọn khớp với đáp án được đánh dấu, -1 nếu không chắc chắn.
 * So từ chặt tới lỏng, mỗi mức chỉ nhận khi khớp đúng 1 lựa chọn: vd "T - H - T’"
 * và "T - H’ - T" giống nhau nếu bỏ dấu câu, nên phải so cả dấu câu trước.
 * @param {string[]} options
 * @param {string} marked
 * @returns {number}
 */
function findOption(options, marked) {
    const exact = loose(marked);
    const m = normalizeForMatch(marked);
    if (!exact) return -1;

    let idx = onlyMatch(options, (o) => loose(o) === exact);
    if (idx === -1 && m) {
        idx = onlyMatch(options, (o) => normalizeForMatch(o) === m);
    }
    if (idx === -1 && m) {
        idx = onlyMatch(options, (o) => {
            const n = normalizeForMatch(o);
            return n !== "" && (m.includes(n) || n.includes(m));
        });
    }
    return idx;
}

/**
 * Đề có đáp án ✓ -> tự chốt đáp án theo đề, không tin AI (model nhỏ thỉnh thoảng chọn nhầm).
 * Sửa trực tiếp trên mảng questions.
 * @param {QuizQuestion[]} questions kết quả AI của 1 phần đề
 * @param {ContentPart[]} userContent nội dung đã gửi AI cho phần đề đó
 * @returns {void}
 */
export function fixAnswers(questions, userContent) {
    for (const q of questions) q.options = q.options.map(cleanOption);

    // Lấy phần chữ của phần đề để đối chiếu đáp án ✓
    const chunkText = userContent
        .flatMap((c) => (c.type === "text" ? [c.text] : []))
        .join("\n");

    const answers = markedAnswers(chunkText);
    if (answers.length === questions.length) {
        questions.forEach((q, i) => {
            const marked = answers[i];
            if (!marked.text) return;
            let idx = findOption(q.options, marked.text);
            // AI viết lại chữ lựa chọn (vd bỏ mất 1 từ) -> dùng vị trí a/b/c/d trong đề,
            // chỉ khi AI giữ đúng số lựa chọn như đề
            if (idx === -1 && q.options.length === marked.total) {
                idx = marked.position;
            }
            if (idx !== -1 && idx !== q.answer_index) {
                q.answer_index = idx;
                q.explain = `Đáp án đúng: ${q.options[idx]}.`; // lời giải cũ của AI viết cho đáp án sai
            }
        });
    } else if (answers.some((a) => a.text)) {
        console.warn(
            `Phần đề có ${answers.length} câu nhưng AI trả ${questions.length} câu, giữ đáp án của AI`,
        );
    }
}

/**
 * Đổi kết quả AI sang định dạng game { title, description, options, answer, explain }
 * và bỏ câu không hợp lệ theo luật tạo phòng (rooms.manager.js isValidQuestionInput).
 * @param {QuizQuestion[]} questions
 * @returns {ResultQuestion[]}
 */
export function toGameQuestions(questions) {
    /** @type {ResultQuestion[]} */
    const result = questions.map((q) => ({
        title: stripQuestionNumber(q.title), // AI thỉnh thoảng giữ số thứ tự ("114. ...")
        description: q.description || "Chọn đáp án đúng.",
        // Đề gốc có khi in trùng lựa chọn (vd a và d giống nhau) -> game sẽ từ chối, nên gộp lại
        options: [...new Set(q.options.map((o) => o.trim()).filter(Boolean))],
        // answer_index -> chữ
        answer: (q.options[q.answer_index] ?? q.options[0] ?? "").trim(),
        explain: q.explain ?? "",
    }));

    // 1 câu lỗi không được làm hỏng cả bộ đề
    const valid = result.filter(
        (q) =>
            q.title && q.options.length >= 2 && q.options.includes(q.answer),
    );
    if (valid.length < result.length) {
        console.warn(
            `Bỏ ${result.length - valid.length} câu không hợp lệ sau khi chuẩn hóa`,
        );
    }
    return valid;
}
