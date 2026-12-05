import { apiUrl } from './apiConfig';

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

/**
 * Phân tích câu nói thu/chi dạng văn bản qua Backend AI Proxy (kèm fallback nội bộ).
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

  try {
    const token = localStorage.getItem('token');
    const res = await fetch(apiUrl('/ai/parse-voice'), {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ transcript: trimmed })
    });

    if (res.ok) {
      return await res.json();
    }
    throw new Error('Backend AI Proxy không khả dụng');
  } catch (err) {
    console.warn('Chuyển sang bộ phân tích nội bộ:', err);
    return parseTransactionFallback(trimmed, categories);
  }
}

/**
 * Phân tích trực tiếp file ghi âm giọng nói qua Backend AI Proxy (Gemini Multimodal Audio).
 */
export async function parseVoiceAudio(audioBase64, mimeType) {
  const token = localStorage.getItem('token');
  const res = await fetch(apiUrl('/ai/parse-voice'), {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ audioBase64, mimeType })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Lỗi phân tích ghi âm qua Backend AI');
  }
  return data;
}

/**
 * Quét ảnh hóa đơn thông minh (OCR Receipt) qua Backend AI Proxy.
 */
export async function scanReceiptImage(imageBase64, mimeType) {
  const token = localStorage.getItem('token');
  const res = await fetch(apiUrl('/ai/ocr-receipt'), {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ imageBase64, mimeType })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Không thể quét hóa đơn');
  }
  return data;
}
