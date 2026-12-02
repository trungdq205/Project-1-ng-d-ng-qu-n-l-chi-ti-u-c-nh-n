import { GoogleGenAI } from '@google/genai';

const getTodayLocalYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const shiftDaysYMD = (baseYmd, deltaDays) => {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

const FINANCE_INTENT_KEYWORDS = [
  'tiêu', 'chi', 'mua', 'trả', 'hết', 'tốn', 'đóng', 'nạp', 'thuê', 'gửi', 'tặng', 'biếu',
  'nhận', 'thu', 'lương', 'thưởng', 'bán', 'lãi', 'hoàn tiền', 'đổ xăng', 'ăn', 'uống',
  'khám', 'tập', 'đi chợ', 'siêu thị', 'học phí', 'tiền'
];

/**
 * Trích xuất số tiền VNĐ từ câu nói tiếng Việt tự nhiên.
 * Tránh nhận nhầm số đếm linh tinh (như "alo 1 2 3 4") thành tiền.
 */
function extractVietnameseAmount(text) {
  const s = text.toLowerCase().replace(/,/g, '.');

  // Dạng "1 triệu rưỡi" hoặc "1tr rưỡi"
  const trieuRuoi = s.match(/(\d+(?:\.\d+)?)\s*(?:triệu|tr|củ)\s*rưỡi/);
  if (trieuRuoi) {
    return Math.round((parseFloat(trieuRuoi[1]) + 0.5) * 1_000_000);
  }

  // Dạng "2tr5" hoặc "2 triệu 5" hoặc "2 triệu 500"
  const trieuLe = s.match(/(\d+)\s*(?:triệu|tr|củ)\s*(\d+)/);
  if (trieuLe) {
    const major = parseInt(trieuLe[1], 10) * 1_000_000;
    const minorRaw = trieuLe[2];
    let minor = 0;
    if (minorRaw.length === 1) minor = parseInt(minorRaw, 10) * 100_000;
    else if (minorRaw.length === 2) minor = parseInt(minorRaw, 10) * 10_000;
    else if (minorRaw.length === 3) minor = parseInt(minorRaw, 10) * 1_000;
    else minor = parseInt(minorRaw, 10);
    return major + minor;
  }

  // Dạng "1.5 triệu" / "25 triệu" / "2 củ"
  const trieu = s.match(/(\d+(?:\.\d+)?)\s*(?:triệu|tr|củ)\b/);
  if (trieu) {
    return Math.round(parseFloat(trieu[1]) * 1_000_000);
  }

  // Dạng "300k" / "300 nghìn" / "300 ngàn"
  const nghin = s.match(/(\d+(?:\.\d+)?)\s*(?:k|nghìn|ngàn|cành|lít)\b/);
  if (nghin) {
    return Math.round(parseFloat(nghin[1]) * 1_000);
  }

  // Dạng có đơn vị tiền rõ ràng: "300000đ", "300.000 đ", "300000 đồng", "300000 vnd"
  const withUnit = s.match(/\b(\d{1,3}(?:\.\d{3})+|\d{4,})\s*(?:đ|đồng|vnđ|vnd)\b/);
  if (withUnit) {
    return parseInt(withUnit[1].replace(/\./g, ''), 10);
  }

  // Dạng số tiền lớn có dấu chấm phân cách hàng nghìn (300.000) nhưng KHÔNG phải ngày tháng
  const hasFinanceVerb = FINANCE_INTENT_KEYWORDS.some((kw) => s.includes(kw));
  if (hasFinanceVerb) {
    const dotted = s.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
    if (dotted) {
      return parseInt(dotted[1].replace(/\./g, ''), 10);
    }
    const plain = s.match(/\b(\d{4,})\b/);
    if (plain) {
      return parseInt(plain[1], 10);
    }
  }

  return 0;
}

/**
 * Trích xuất ngày YYYY-MM-DD từ câu nói.
 */
function extractVietnameseDate(text, todayYmd) {
  const s = text.toLowerCase();
  if (/\bhôm qua\b|\btối qua\b|\bsáng qua\b|\bchiều qua\b/.test(s)) {
    return shiftDaysYMD(todayYmd, -1);
  }
  if (/\bhôm kia\b/.test(s)) {
    return shiftDaysYMD(todayYmd, -2);
  }
  const fullDate = s.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (fullDate) {
    const d = fullDate[1].padStart(2, '0');
    const m = fullDate[2].padStart(2, '0');
    return `${fullDate[3]}-${m}-${d}`;
  }
  const shortDate = s.match(/(?:ngày\s*)?(\d{1,2})[/-](\d{1,2})\b/);
  if (shortDate) {
    const d = shortDate[1].padStart(2, '0');
    const m = shortDate[2].padStart(2, '0');
    const y = todayYmd.split('-')[0];
    return `${y}-${m}-${d}`;
  }
  return todayYmd;
}

/**
 * Ánh xạ từ khóa tiếng Việt sang tên danh mục chuẩn trong DB.
 * Trả về { category, matchedKeyword } để biết có khớp từ khóa tài chính thật hay không.
 */
function matchCategoryFallback(text, categories) {
  const s = text.toLowerCase();
  const isIncomeHint = /\b(nhận lương|lương|tiền lương|thưởng|tiền thưởng|được cho|được tặng|thu nhập|bán được|lãi|hoàn tiền)\b/.test(s);

  const rules = [
    { name: 'Tiền thưởng', keywords: ['tiền thưởng', 'thưởng', 'bonus', 'hoa hồng', 'lì xì'] },
    { name: 'Lương', keywords: ['lương', 'nhận lương', 'ứng lương', 'salary'] },
    { name: 'Ăn uống', keywords: ['ăn uống', 'ăn sáng', 'ăn trưa', 'ăn tối', 'ăn vặt', 'cơm', 'phở', 'bún', 'trà sữa', 'cafe', 'cà phê', 'nhậu', 'lẩu', 'nướng', 'bữa', 'nước uống', 'siêu thị', 'đi chợ', 'đồ ăn'] },
    { name: 'Di chuyển và phương tiện', keywords: ['đổ xăng', 'xăng', 'gửi xe', 'grab', 'be', 'xanh sm', 'taxi', 'xe buýt', 'vé xe', 'vé máy bay', 'tàu', 'rửa xe', 'sửa xe', 'thay nhớt', 'di chuyển', 'đi lại', 'phí cầu đường'] },
    { name: 'Nhà ở và sinh hoạt', keywords: ['tiền nhà', 'tiền trọ', 'thuê nhà', 'thuê phòng', 'sinh hoạt', 'nội thất', 'đồ gia dụng', 'xà phòng', 'nước giặt', 'tạp hóa', 'vệ sinh'] },
    { name: 'Hóa đơn và dịch vụ định kỳ', keywords: ['hóa đơn', 'tiền điện', 'tiền nước', 'internet', 'wifi', 'mạng', 'điện thoại', '4g', '5g', 'netflix', 'spotify', 'youtube', 'icloud', 'tiền rác', 'dịch vụ định kỳ'] },
    { name: 'Sức khỏe và y tế', keywords: ['thuốc', 'mua thuốc', 'bệnh viện', 'khám bệnh', 'khám răng', 'nha khoa', 'y tế', 'sức khỏe', 'bảo hiểm y tế', 'xét nghiệm', 'vitamin'] },
    { name: 'Giáo dục và phát triển bản thân', keywords: ['học phí', 'sách', 'mua sách', 'khóa học', 'học tiếng anh', 'ielts', 'giáo dục', 'học tập', 'tài liệu', 'vở', 'bút'] },
    { name: 'Thể thao', keywords: ['gym', 'tập gym', 'cầu lông', 'bóng đá', 'bơi', 'chạy bộ', 'thể thao', 'yoga', 'fitness', 'vợt'] },
    { name: 'Giải trí', keywords: ['xem phim', 'rạp phim', 'cgv', 'vé phim', 'game', 'nạp game', 'karaoke', 'du lịch', 'chơi', 'giải trí', 'concert'] },
    { name: 'Gia đình và con cái', keywords: ['gia đình', 'bố mẹ', 'ba mẹ', 'con cái', 'sữa cho con', 'tã', 'bỉm', 'đồ chơi', 'biếu bố mẹ', 'về quê'] },
    { name: 'Xã hội và quan hệ', keywords: ['đám cưới', 'tiền mừng', 'sinh nhật', 'quà tặng', 'tặng quà', 'ma chay', 'đám giỗ', 'gặp mặt', 'họp lớp', 'quan hệ', 'xã hội'] },
    { name: 'Thú cưng', keywords: ['thú cưng', 'chó', 'mèo', 'hạt cho mèo', 'cát mèo', 'thức ăn chó', 'thú y', 'spa thú cưng'] },
    { name: 'Mua sắm', keywords: ['mua sắm', 'quần áo', 'giày', 'dép', 'túi xách', 'shopee', 'lazada', 'tiktok shop', 'mỹ phẩm', 'son', 'nước hoa', 'đồng hồ', 'điện thoại mới'] },
    { name: 'Chi phí phát sinh khác', keywords: ['phát sinh', 'phạt', 'làm mất'] }
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => s.includes(kw))) {
      const found = categories.find((c) => c.name.toLowerCase() === rule.name.toLowerCase());
      if (found) return { category: found, matchedKeyword: true };
    }
  }

  if (isIncomeHint) {
    return {
      category: categories.find((c) => c.type === 'income') || categories[0],
      matchedKeyword: true
    };
  }
  return {
    category:
      categories.find((c) => c.name === 'Chi phí phát sinh khác') ||
      categories.find((c) => c.type === 'expense') ||
      categories[0],
    matchedKeyword: false
  };
}

/**
 * Bộ phân tích dự phòng không cần AI (Rule-based Tiếng Việt) có kiểm soát chống dữ liệu rác.
 */
export function parseTransactionFallback(transcript, categories = []) {
  const cleanedDesc = (transcript || '').trim();
  const s = cleanedDesc.toLowerCase();
  const todayYmd = getTodayLocalYMD();
  const amount = extractVietnameseAmount(cleanedDesc);
  const date = extractVietnameseDate(cleanedDesc, todayYmd);
  const { category: matchedCat, matchedKeyword } = matchCategoryFallback(cleanedDesc, categories);
  const hasFinanceIntent = matchedKeyword || FINANCE_INTENT_KEYWORDS.some((kw) => s.includes(kw));

  const isValid = Boolean(cleanedDesc.length >= 4 && amount >= 1000 && hasFinanceIntent && matchedCat);

  return {
    is_valid_transaction: isValid,
    reject_reason: isValid
      ? ''
      : 'Không nhận diện được giao dịch thu/chi hợp lệ (thiếu số tiền hoặc nội dung không liên quan đến tài chính).',
    confidence: isValid ? (matchedKeyword ? 0.9 : 0.75) : 0,
    category_id: matchedCat ? matchedCat.id : '',
    category_name: matchedCat ? matchedCat.name : '',
    type: matchedCat ? matchedCat.type : 'expense',
    amount,
    date,
    description: cleanedDesc,
    source: 'local'
  };
}

const buildGuardrailPrompt = (todayYmd, categoryListText) => `Hôm nay là ngày ${todayYmd} (định dạng YYYY-MM-DD).

Danh sách danh mục hợp lệ trong hệ thống:
${categoryListText}

QUY TẮC CHỐNG DỮ LIỆU RÁC (BẮT BUỘC):
1. Nếu đoạn âm thanh/văn bản im lặng, chỉ có tạp âm, không nghe rõ, là câu chào hỏi, nói chuyện phiếm, thử micro ("alo 1 2 3"), hoặc KHÔNG mô tả rõ ràng một khoản thu nhập hay chi tiêu tài chính thực tế kèm số tiền cụ thể:
   -> BẮT BUỘC đặt "is_valid_transaction": false, "amount": 0, "confidence": 0, và ghi rõ "reject_reason" bằng tiếng Việt.
   -> TUYỆT ĐỐI KHÔNG tự bịa số tiền hoặc ép thành giao dịch.
2. Chỉ đặt "is_valid_transaction": true khi người dùng nói rõ hành động thu/chi/mua/trả/nhận tiền kèm số tiền hợp lệ > 0.`;

/**
 * Phân tích câu nói thu/chi dạng văn bản bằng Gemini AI (kèm fallback nội bộ).
 */
export async function parseVoiceTransaction(transcript, categories = []) {
  const trimmed = (transcript || '').trim();
  if (!trimmed) {
    return {
      is_valid_transaction: false,
      reject_reason: 'Không nhận được nội dung giọng nói.',
      confidence: 0
    };
  }

  const todayYmd = getTodayLocalYMD();
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey || !categories.length) {
    return parseTransactionFallback(trimmed, categories);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const categoryListText = categories
      .map((c) => `- id: ${c.id} | tên: "${c.name}" | loại: ${c.type}`)
      .join('\n');

    const prompt = `Bạn là bộ trích xuất dữ liệu giao dịch tài chính từ câu nói tiếng Việt.
${buildGuardrailPrompt(todayYmd, categoryListText)}

Câu nói của người dùng: "${trimmed}"

Trả về DUY NHẤT một JSON object hợp lệ (không markdown) theo cấu trúc:
{
  "is_valid_transaction": <true hoặc false>,
  "reject_reason": "<lý do từ chối nếu is_valid_transaction=false, để rỗng nếu hợp lệ>",
  "confidence": <số từ 0.0 đến 1.0 thể hiện độ chắc chắn>,
  "category_id": <số id danh mục phù hợp nhất hoặc null>,
  "amount": <số tiền tính bằng VNĐ dưới dạng số nguyên, ví dụ 300k -> 300000; bằng 0 nếu không hợp lệ>,
  "date": "<ngày giao dịch YYYY-MM-DD>",
  "description": "<mô tả ngắn gọn, tự nhiên cho giao dịch>"
}`;

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      });
    } catch {
      response = await ai.models.generateContent({
        model: 'gemini-flash-latest',
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      });
    }

    const rawText = (response?.text || '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(rawText);

    if (parsed.is_valid_transaction === false || !parsed.amount || Number(parsed.amount) <= 0) {
      return {
        is_valid_transaction: false,
        reject_reason:
          parsed.reject_reason ||
          'Câu nói không chứa thông tin thu/chi hợp lệ. Vui lòng nói rõ số tiền và nội dung giao dịch.',
        confidence: Number(parsed.confidence || 0),
        amount: 0,
        description: trimmed,
        source: 'gemini'
      };
    }

    const { category: fallbackCat } = matchCategoryFallback(trimmed, categories);
    const matchedCat =
      categories.find((c) => Number(c.id) === Number(parsed.category_id)) || fallbackCat;

    const amountNum = Math.round(Number(parsed.amount));
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
      ? parsed.date
      : extractVietnameseDate(trimmed, todayYmd);

    return {
      is_valid_transaction: Boolean(matchedCat && amountNum > 0),
      reject_reason: '',
      confidence: Number(parsed.confidence ?? 0.9),
      category_id: matchedCat ? matchedCat.id : '',
      category_name: matchedCat ? matchedCat.name : '',
      type: matchedCat ? matchedCat.type : 'expense',
      amount: amountNum,
      date: validDate,
      description: (parsed.description || trimmed).trim(),
      source: 'gemini'
    };
  } catch (err) {
    console.warn('Gemini voice parse fallback sang bộ phân tích nội bộ:', err);
    return parseTransactionFallback(trimmed, categories);
  }
}

/**
 * Phân tích trực tiếp file ghi âm giọng nói bằng Gemini Multimodal Audio
 * kèm kiểm tra chống im lặng / nói linh tinh.
 */
export async function parseVoiceAudio(audioBase64, mimeType, categories = []) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Chưa cấu hình VITE_GEMINI_API_KEY trong file .env để xử lý âm thanh.');
  }

  const todayYmd = getTodayLocalYMD();
  const cleanMimeType = (mimeType || 'audio/webm').split(';')[0];
  const ai = new GoogleGenAI({ apiKey });

  const categoryListText = categories
    .map((c) => `- id: ${c.id} | tên: "${c.name}" | loại: ${c.type}`)
    .join('\n');

  const prompt = `Hãy nghe kỹ đoạn ghi âm tiếng Việt của người dùng.
${buildGuardrailPrompt(todayYmd, categoryListText)}

Trả về DUY NHẤT một JSON object hợp lệ (không markdown) theo mẫu:
{
  "transcript": "<nội dung thực sự nghe được trong ghi âm; để rỗng nếu im lặng/chỉ có tạp âm>",
  "is_valid_transaction": <true hoặc false>,
  "reject_reason": "<lý do từ chối nếu không nghe rõ hoặc không phải giao dịch tài chính>",
  "confidence": <số từ 0.0 đến 1.0>,
  "category_id": <số id danh mục phù hợp nhất hoặc null>,
  "amount": <số tiền tính bằng VNĐ dưới dạng số nguyên; bằng 0 nếu không hợp lệ>,
  "date": "<ngày giao dịch YYYY-MM-DD>",
  "description": "<mô tả ngắn gọn cho giao dịch>"
}`;

  const contents = [
    {
      role: 'user',
      parts: [
        { inlineData: { mimeType: cleanMimeType, data: audioBase64 } },
        { text: prompt }
      ]
    }
  ];

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    });
  } catch {
    response = await ai.models.generateContent({
      model: 'gemini-flash-latest',
      contents,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    });
  }

  const rawText = (response?.text || '').replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(rawText);
  const transcript = (parsed.transcript || '').trim();

  if (
    !transcript ||
    parsed.is_valid_transaction === false ||
    !parsed.amount ||
    Number(parsed.amount) <= 0
  ) {
    return {
      transcript,
      is_valid_transaction: false,
      reject_reason:
        parsed.reject_reason ||
        (transcript
          ? `Nội dung "${transcript}" không phải là giao dịch thu/chi hợp lệ.`
          : 'Không nghe rõ giọng nói hoặc đoạn thu âm chỉ có tạp âm.'),
      confidence: Number(parsed.confidence || 0),
      amount: 0,
      source: 'gemini-audio'
    };
  }

  const { category: fallbackCat } = matchCategoryFallback(transcript, categories);
  const matchedCat =
    categories.find((c) => Number(c.id) === Number(parsed.category_id)) || fallbackCat;

  const amountNum = Math.round(Number(parsed.amount));
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
    ? parsed.date
    : extractVietnameseDate(transcript, todayYmd);

  return {
    transcript,
    is_valid_transaction: Boolean(matchedCat && amountNum > 0),
    reject_reason: '',
    confidence: Number(parsed.confidence ?? 0.9),
    category_id: matchedCat ? matchedCat.id : '',
    category_name: matchedCat ? matchedCat.name : '',
    type: matchedCat ? matchedCat.type : 'expense',
    amount: amountNum,
    date: validDate,
    description: (parsed.description || transcript).trim(),
    source: 'gemini-audio'
  };
}
