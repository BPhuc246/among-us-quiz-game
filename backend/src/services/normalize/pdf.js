// Đọc file PDF có chữ: lấy chữ ra và đánh dấu đáp án in đậm bằng "✓".
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { QUESTION_START, OPTION_START } from "./text.js";

/**
 * Lấy chữ từ PDF, bọc phần in đậm trong **...** (đề thường in đậm đáp án đúng).
 * @param {Buffer} buffer nội dung file PDF
 * @returns {Promise<string>} văn bản, mỗi dòng PDF một dòng, chữ đậm dạng **...**
 */
export async function pdfToMarkedText(buffer) {
    const doc = await getDocument({
        data: new Uint8Array(buffer),
        verbosity: 0,
    }).promise;
    /** @type {string[]} */
    const lines = [];
    for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        await page.getOperatorList(); // nạp font vào commonObjs để đọc được tên font
        const { items } = await page.getTextContent();

        let line = "";
        /** @type {number | null} */
        let lastY = null;
        let inBold = false;
        const flush = () => {
            if (inBold) line += "**";
            inBold = false;
            if (line.trim()) lines.push(line.replace(/\*\*\s*\*\*/g, " ").trimEnd());
            line = "";
        };

        for (const item of items) {
            if (!("str" in item)) continue;
            // Tọa độ y đổi -> sang dòng mới
            const y = Math.round(item.transform[5]);
            if (lastY !== null && Math.abs(y - lastY) > 2) flush();
            lastY = y;

            let fontName = "";
            try {
                fontName = page.commonObjs.get(item.fontName)?.name ?? "";
            } catch {
                // font chưa nạp được -> coi như chữ thường
            }
            const bold = /bold|black|heavy/i.test(fontName);

            if (item.str.trim()) {
                if (bold && !inBold) {
                    line += "**";
                    inBold = true;
                }
                if (!bold && inBold) {
                    line += "**";
                    inBold = false;
                }
            }
            line += item.str;
            if (item.hasEOL) {
                flush();
                lastY = null;
            }
        }
        flush();
        page.cleanup();
    }
    await doc.destroy();
    return lines.join("\n");
}

/**
 * Lựa chọn in đậm (**...**) chính là đáp án: gắn "✓" lên đầu dòng đó,
 * rồi bỏ hết dấu ** (chữ đậm trong câu hỏi chỉ là nhấn mạnh, dễ làm AI nhầm).
 * @param {string} text kết quả của pdfToMarkedText
 * @returns {string}
 */
export function markBoldAnswers(text) {
    const lines = text
        // Nhãn lựa chọn bị dính ở cuối dòng trước ("...thặng dư? **a.**") -> đưa xuống đầu dòng sau
        .replace(
            /(\S)[ \t]+((?:\*\*)?[a-hA-H][ \t]*[.)](?:\*\*)?)[ \t]*\n/g,
            "$1\n$2 ",
        )
        // Lựa chọn in đậm nằm giữa dòng ("...lĩnh vực khác? **a. Kinh tế**") -> tách ra dòng riêng
        .replace(/(\S)[ \t]+(\*\*[a-hA-H][ \t]*[.)][ \t])/g, "$1\n$2")
        .split("\n");

    /** @type {string[]} */
    const out = [];
    let seenQuestion = false;
    for (const line of lines) {
        const plain = line.replace(/\*\*/g, "");
        const trimmed = line.trim();
        const isQuestion = QUESTION_START.test(line);
        if (isQuestion) seenQuestion = true;
        // Cả dòng in đậm (không phải dòng câu hỏi): lựa chọn không có nhãn, hoặc phần sau của lựa chọn in đậm
        const wholeBold =
            seenQuestion &&
            !isQuestion &&
            trimmed.startsWith("**") &&
            trimmed.endsWith("**");
        const last = out.length > 0 ? out[out.length - 1] : undefined;

        if (!isQuestion && OPTION_START.test(line) && line.includes("**")) {
            out.push(`✓ ${plain.trim()}`);
        } else if (wholeBold && last !== undefined && last.startsWith("✓ ")) {
            out[out.length - 1] = `${last} ${plain.trim()}`; // lựa chọn in đậm bị xuống dòng
        } else if (wholeBold) {
            out.push(`✓ ${plain.trim()}`); // lựa chọn in đậm không có nhãn a./b.
        } else {
            out.push(plain);
        }
    }
    return out.join("\n");
}
