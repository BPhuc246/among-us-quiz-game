// POST /normalize: chuẩn hóa câu hỏi (văn bản dán vào hoặc file đề) bằng OpenAI.
// Nhận { text, file: { name, data(base64) } }, trả về mảng câu hỏi đúng định dạng game.
// Phần xử lý nằm trong services/normalize/.
import express from "express";
import { normalizeQuestions } from "../services/normalize/index.js";

const router = express.Router();

router.post("/normalize", async (req, res) => {
    try {
        const { text, file } = req.body ?? {};
        res.json(await normalizeQuestions(text, file));
    } catch (err) {
        const e = /** @type {any} */ (err);
        console.error(e);
        res.status(500).json({ error: e?.message ?? "Lỗi không xác định" });
    }
});

export default router;
