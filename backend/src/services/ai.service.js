const fs = require('fs');
const path = require('path');
const db = require('../../database');
const walletService = require('./wallet.service');
const budgetService = require('./budget.service');

function getGeminiApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (process.env.VITE_GEMINI_API_KEY) return process.env.VITE_GEMINI_API_KEY.trim();

  // Tương thích chuyển tiếp nếu key hiện vẫn đang đặt ở .env thư mục gốc
  try {
    const rootEnvPath = path.resolve(__dirname, '../../../.env');
    if (fs.existsSync(rootEnvPath)) {
      const content = fs.readFileSync(rootEnvPath, 'utf8');
      const match = content.match(/^(?:GEMINI_API_KEY|VITE_GEMINI_API_KEY)\s*=\s*(.+)$/m);
      if (match && match[1]) {
        return match[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  } catch {
    // ignore
  }
  return '';
}

async function callGeminiREST({ contents, systemInstruction, temperature = 0.2, responseMimeType }) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('Chưa cấu hình GEMINI_API_KEY trên Backend (.env).');
    err.statusCode = 503;
    throw err;
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
  let lastErr;

  for (const model of models) {
    try {
      const body = {
        contents,
        generationConfig: {
          temperature,
          ...(responseMimeType ? { responseMimeType } : {})
        },
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {})
      };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }
      );

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Gemini API (${model}) lỗi ${res.status}: ${errBody}`);
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (text) return text;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Không thể kết nối dịch vụ Gemini AI');
}

const getTodayLocalYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatVND = (val) => new Intl.NumberFormat('vi-VN').format(Number(val) || 0) + ' VNĐ';

const WALLET_ALIASES = {
  vcb: 'vietcombank',
  tcb: 'techcombank',
  vpb: 'vpbank',
  vtb: 'vietinbank',
  tpb: 'tpbank',
  mb: 'mbbank',
  agri: 'agribank',
  scb: 'sacombank'
};

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function walletMatchesMention(walletName, mentionedName) {
  const wNorm = normalizeText(walletName);
  const mNorm = normalizeText(mentionedName);
  if (!mNorm) return true;

  const mExpanded = WALLET_ALIASES[mNorm] || mNorm;
  if (wNorm.includes(mExpanded) || mExpanded.includes(wNorm)) return true;

  // Kiểm tra trùng token chính (loại bỏ từ chung như 'ngan hang', 'tai khoan', 'vi', 'the')
  const stopWords = new Set(['ngan', 'hang', 'tai', 'khoan', 'vi', 'the', 'tin', 'dung', 'bank', 'card']);
  const mTokens = mExpanded.split(' ').filter((t) => t.length >= 2 && !stopWords.has(t));
  const wTokens = wNorm.split(' ').filter((t) => t.length >= 2 && !stopWords.has(t));
  return mTokens.some((mt) => wTokens.some((wt) => wt === mt || wt.includes(mt) || mt.includes(wt)));
}

class AIService {
  async chatFinBot(userId, { messages = [], month, year }) {
    const now = new Date();
    const m = month ? parseInt(month, 10) : now.getMonth() + 1;
    const y = year ? parseInt(year, 10) : now.getFullYear();

    // Lấy dữ liệu tài chính thực tế từ DB để AI tư vấn chính xác
    const [monthlyRows] = await db.query(
      `SELECT COALESCE(t.type, c.type) as txType, SUM(t.amount) as total
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ? AND COALESCE(t.type, c.type) IN ('income', 'expense')
       GROUP BY txType`,
      [userId, m, y]
    );

    let totalIncome = 0;
    let totalExpense = 0;
    monthlyRows.forEach((r) => {
      if (r.txType === 'income') totalIncome += Number(r.total);
      if (r.txType === 'expense') totalExpense += Number(r.total);
    });

    const [expenseByCat] = await db.query(
      `SELECT c.name, SUM(t.amount) as amount
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND COALESCE(t.type, c.type) = 'expense' AND MONTH(t.date) = ? AND YEAR(t.date) = ?
       GROUP BY c.id, c.name
       ORDER BY amount DESC`,
      [userId, m, y]
    );

    const { wallets, summary: walletSummary } = await walletService.listWalletsWithSummary(userId);
    const budgets = await budgetService.getMonthlyBudgets(userId, m, y);

    const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;
    const expenseText = expenseByCat.length
      ? expenseByCat.map((c) => `- ${c.name}: ${formatVND(c.amount)}`).join('\n')
      : '- Chưa có chi tiêu trong tháng này.';

    const walletsText = wallets
      .map((w) =>
        w.type === 'credit'
          ? `- ${w.name} (Thẻ tín dụng): Dư nợ ${formatVND(w.balance)} / Hạn mức ${formatVND(w.credit_limit)}`
          : `- ${w.name} (${w.type}): ${formatVND(w.balance)}`
      )
      .join('\n');

    const budgetsText = budgets.length
      ? budgets.map((b) => `- ${b.category_name}: đã dùng ${formatVND(b.spent_amount)} / ${formatVND(b.amount_limit)} (${b.percent}%)`).join('\n')
      : '- Chưa thiết lập hạn mức ngân sách.';

    const systemInstruction = `Bạn là FinBot, trợ lý tài chính cá nhân chuyên nghiệp trên ứng dụng FinApp.
Dữ liệu thực tế từ Database của người dùng (Tháng ${m}/${y}):
- Tổng Thu tháng: ${formatVND(totalIncome)}
- Tổng Chi tháng: ${formatVND(totalExpense)}
- Tỷ lệ tiết kiệm: ${savingsRate}%
- Tài sản khả dụng: ${formatVND(walletSummary.liquidCash)}
- Tổng dư nợ tín dụng: ${formatVND(walletSummary.totalDebt)} (Sử dụng hạn mức: ${walletSummary.creditUtilization}%)
- Tài sản ròng (Net Worth): ${formatVND(walletSummary.netWorth)}

Các nguồn tiền hiện có:
${walletsText}

Phân bổ chi tiêu tháng:
${expenseText}

Theo dõi ngân sách danh mục:
${budgetsText}

Nhiệm vụ: Đưa ra lời khuyên ngắn gọn, thực tế, dễ hiểu, cảnh báo nếu ngân sách vượt ngưỡng 80% hoặc dư nợ thẻ tín dụng cao (>50%). Dùng markdown in đậm (**) các con số quan trọng.`;

    const contents = messages.map((msg) => ({
      role: msg.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(msg.text || '') }]
    }));

    const reply = await callGeminiREST({ contents, systemInstruction, temperature: 0.7 });
    return { reply };
  }

  async parseVoiceInput(userId, { transcript = '', audioBase64 = '', mimeType = 'audio/webm' }) {
    const [categories] = await db.query(
      'SELECT id, name, type FROM categories WHERE user_id IS NULL OR user_id = ?',
      [userId]
    );
    const { wallets } = await walletService.listWalletsWithSummary(userId);
    const todayYmd = getTodayLocalYMD();

    const categoryListText = categories.map((c) => `- id: ${c.id} | tên: "${c.name}" | loại: ${c.type}`).join('\n');
    const walletListText = wallets.map((w) => `- id: ${w.id} | tên: "${w.name}" | loại: ${w.type}`).join('\n');

    const guardrailPrompt = `Hôm nay là ngày ${todayYmd} (YYYY-MM-DD).

Danh sách danh mục hợp lệ:
${categoryListText}

Danh sách nguồn tiền hợp lệ:
${walletListText}

QUY TẮC CHỐNG DỮ LIỆU RÁC & KHỚP NGUỒN TIỀN (BẮT BUỘC):
1. Nếu đoạn âm thanh/văn bản im lặng, chỉ có tạp âm, không nghe rõ, là câu chào hỏi, nói chuyện phiếm, thử micro ("alo 1 2 3"), hoặc KHÔNG mô tả rõ ràng một khoản thu/chi thực tế kèm số tiền cụ thể:
   -> BẮT BUỘC đặt "is_valid_transaction": false, "amount": 0, "confidence": 0, và ghi rõ "reject_reason".
   -> TUYỆT ĐỐI KHÔNG tự bịa số tiền.
2. Chỉ đặt "is_valid_transaction": true khi có hành động thu/chi rõ ràng kèm số tiền > 0.
3. Nếu người dùng CÓ nhắc tên một ngân hàng, thẻ hoặc ví cụ thể (VD: "bằng Vietcombank", "từ MB Bank", "qua ZaloPay", "bằng MoMo", "tiền mặt"):
   - Ghi đúng tên nguồn tiền người dùng đã nói vào "mentioned_wallet_name".
   - CHỈ điền "wallet_id" nếu nguồn tiền đó THỰC SỰ CÓ trong "Danh sách nguồn tiền hợp lệ" ở trên (đúng tên hoặc đúng tên viết tắt của chính ngân hàng/ví đó).
   - TUYỆT ĐỐI KHÔNG tự ý chọn bừa một ngân hàng/ví khác thay thế (VD: người dùng nói "Vietcombank" thì KHÔNG ĐƯỢC chọn "Techcombank"!).
   - Nếu không có trong danh sách nguồn tiền hợp lệ: BẮT BUỘC đặt "wallet_id": null và "wallet_not_found": true.
4. Nếu người dùng KHÔNG nhắc tới nguồn tiền nào: đặt "mentioned_wallet_name": "", "wallet_not_found": false, "wallet_id": ${wallets[0]?.id || 'null'}.`;

    const jsonShape = `{
  "transcript": "<nội dung thực sự nghe được; để rỗng nếu im lặng>",
  "is_valid_transaction": <true hoặc false>,
  "reject_reason": "<lý do từ chối nếu không hợp lệ>",
  "confidence": <0.0 - 1.0>,
  "category_id": <id danh mục hoặc null>,
  "mentioned_wallet_name": "<tên ngân hàng/ví người dùng nhắc tới hoặc rỗng>",
  "wallet_not_found": <true nếu người dùng nhắc tới ngân hàng/ví nhưng không có trong danh sách; ngược lại false>,
  "wallet_id": <id nguồn tiền khớp hoặc null>,
  "amount": <số tiền VNĐ nguyên dương hoặc 0>,
  "date": "<YYYY-MM-DD>",
  "description": "<mô tả ngắn gọn>"
}`;

    const parts = [];
    if (audioBase64) {
      const cleanMime = String(mimeType || 'audio/webm').split(';')[0];
      parts.push({ inlineData: { mimeType: cleanMime, data: audioBase64 } });
      parts.push({ text: `Hãy nghe kỹ đoạn ghi âm tiếng Việt của người dùng.\n${guardrailPrompt}\n\nTrả về DUY NHẤT JSON:\n${jsonShape}` });
    } else {
      parts.push({ text: `${guardrailPrompt}\n\nCâu nói người dùng: "${transcript}"\n\nTrả về DUY NHẤT JSON:\n${jsonShape}` });
    }

    const rawText = await callGeminiREST({
      contents: [{ role: 'user', parts }],
      temperature: 0.1,
      responseMimeType: 'application/json'
    });

    const parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
    const finalTranscript = (parsed.transcript || transcript || '').trim();

    if (!finalTranscript || parsed.is_valid_transaction === false || !parsed.amount || Number(parsed.amount) <= 0) {
      return {
        transcript: finalTranscript,
        is_valid_transaction: false,
        reject_reason:
          parsed.reject_reason ||
          (finalTranscript
            ? `Nội dung "${finalTranscript}" không phải giao dịch thu/chi hợp lệ.`
            : 'Không nghe rõ giọng nói hoặc đoạn thu âm chỉ có tạp âm.'),
        confidence: Number(parsed.confidence || 0),
        amount: 0,
        source: 'backend-gemini'
      };
    }

    const matchedCat = categories.find((c) => Number(c.id) === Number(parsed.category_id)) || categories[0];
    const mentionedWallet = (parsed.mentioned_wallet_name || '').trim();
    const candidateWallet = wallets.find((w) => Number(w.id) === Number(parsed.wallet_id)) || null;

    // Kiểm tra chéo: nếu người dùng có nhắc tới một nguồn tiền cụ thể mà không khớp trong DB -> báo lỗi rõ ràng!
    const walletMatchedByName = mentionedWallet
      ? wallets.find((w) => walletMatchesMention(w.name, mentionedWallet))
      : null;

    const resolvedWallet = mentionedWallet
      ? (candidateWallet && walletMatchesMention(candidateWallet.name, mentionedWallet)
        ? candidateWallet
        : walletMatchedByName)
      : (candidateWallet || wallets[0]);

    const amountNum = Math.round(Number(parsed.amount));
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : todayYmd;

    if (mentionedWallet && (parsed.wallet_not_found === true || !resolvedWallet)) {
      const availableNames = wallets.map((w) => w.name).join(', ');
      return {
        transcript: finalTranscript,
        is_valid_transaction: false,
        wallet_not_found: true,
        mentioned_wallet_name: mentionedWallet,
        reject_reason: `Nguồn tiền "${mentionedWallet}" không có trong danh sách nguồn tiền của bạn (hiện có: ${availableNames}). Vui lòng thêm nguồn tiền này ở mục Nguồn tiền & Ngân sách hoặc chọn nguồn tiền khác.`,
        confidence: Number(parsed.confidence ?? 0.9),
        category_id: matchedCat?.id || '',
        category_name: matchedCat?.name || '',
        type: matchedCat?.type || 'expense',
        wallet_id: null,
        amount: amountNum,
        date: validDate,
        description: (parsed.description || finalTranscript).trim(),
        source: 'backend-gemini'
      };
    }

    return {
      transcript: finalTranscript,
      is_valid_transaction: true,
      wallet_not_found: false,
      reject_reason: '',
      confidence: Number(parsed.confidence ?? 0.9),
      category_id: matchedCat.id,
      category_name: matchedCat.name,
      type: matchedCat.type,
      wallet_id: resolvedWallet?.id || null,
      wallet_name: resolvedWallet?.name || '',
      amount: amountNum,
      date: validDate,
      description: (parsed.description || finalTranscript).trim(),
      source: 'backend-gemini'
    };
  }

  async scanReceiptOCR(userId, { imageBase64, mimeType = 'image/jpeg' }) {
    if (!imageBase64) {
      const err = new Error('Vui lòng chọn ảnh hóa đơn hợp lệ');
      err.statusCode = 400;
      throw err;
    }

    const [categories] = await db.query(
      "SELECT id, name, type FROM categories WHERE type = 'expense' AND (user_id IS NULL OR user_id = ?)",
      [userId]
    );
    const { wallets } = await walletService.listWalletsWithSummary(userId);
    const todayYmd = getTodayLocalYMD();

    const categoryListText = categories.map((c) => `- id: ${c.id} | tên: "${c.name}"`).join('\n');

    const prompt = `Bạn là hệ thống OCR trích xuất hóa đơn thanh toán Việt Nam thông minh.
Hôm nay là ${todayYmd}.

Danh sách danh mục Chi tiêu hợp lệ:
${categoryListText}

Hãy phân tích ảnh được cung cấp:
1. Nếu ảnh KHÔNG phải hóa đơn mua hàng/biên lai thanh toán/chuyển khoản hoặc quá mờ không đọc được tổng tiền: đặt "is_valid_receipt": false và ghi rõ "reject_reason".
2. Nếu là hóa đơn hợp lệ: trích xuất chính xác tên cửa hàng/đơn vị (merchant), tổng số tiền thanh toán cuối cùng (amount bằng VNĐ nguyên dương), ngày giao dịch (YYYY-MM-DD, nếu hóa đơn không có ngày thì dùng ${todayYmd}), danh sách các mặt hàng chính (items), chọn category_id phù hợp nhất, và tạo mô tả ngắn gọn (description).

Trả về DUY NHẤT một JSON object hợp lệ (không markdown):
{
  "is_valid_receipt": <true hoặc false>,
  "reject_reason": "<lý do nếu không phải hóa đơn>",
  "merchant": "<tên cửa hàng/đơn vị>",
  "amount": <số tiền VNĐ nguyên dương hoặc 0>,
  "date": "<YYYY-MM-DD>",
  "suggested_category_id": <id danh mục phù hợp>,
  "items": ["<mặt hàng 1>", "<mặt hàng 2>"],
  "description": "<mô tả ngắn gọn, VD: WinMart - Sữa chua, Bánh mì>"
}`;

    const cleanMime = String(mimeType || 'image/jpeg').split(';')[0];
    const rawText = await callGeminiREST({
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: cleanMime, data: imageBase64 } },
            { text: prompt }
          ]
        }
      ],
      temperature: 0.1,
      responseMimeType: 'application/json'
    });

    const parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
    if (parsed.is_valid_receipt === false || !parsed.amount || Number(parsed.amount) <= 0) {
      return {
        is_valid_receipt: false,
        reject_reason: parsed.reject_reason || 'Không nhận diện được hóa đơn thanh toán hoặc tổng số tiền trên ảnh.',
        amount: 0
      };
    }

    const matchedCat =
      categories.find((c) => Number(c.id) === Number(parsed.suggested_category_id)) ||
      categories.find((c) => c.name === 'Ăn uống') ||
      categories[0];

    return {
      is_valid_receipt: true,
      reject_reason: '',
      merchant: parsed.merchant || '',
      amount: Math.round(Number(parsed.amount)),
      date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : todayYmd,
      suggested_category_id: matchedCat?.id || '',
      suggested_category_name: matchedCat?.name || '',
      suggested_wallet_id: wallets[0]?.id || '',
      items: Array.isArray(parsed.items) ? parsed.items.slice(0, 6) : [],
      description: (parsed.description || parsed.merchant || 'Thanh toán hóa đơn').trim()
    };
  }
}

module.exports = new AIService();
module.exports.walletMatchesMention = walletMatchesMention;
