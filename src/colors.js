// === BẢNG MÀU DANH MỤC CHI TIÊU ===
// Quy tắc: KHÔNG dùng màu đỏ cho danh mục — đỏ chỉ xuất hiện ở biểu đồ tuần
export const EXPENSE_CATEGORY_COLORS = {
  'Ăn uống': '#F57C00',                      // Cam đậm
  'Nhà ở và sinh hoạt': '#0288D1',           // Xanh dương
  'Di chuyển và phương tiện': '#FBC02D',     // Vàng tươi
  'Di chuyển': '#FBC02D',                    // Tương thích tên cũ
  'Mua sắm': '#8D6E63',                      // Nâu ấm
  'Sức khỏe và y tế': '#00897B',             // Xanh ngọc
  'Giáo dục và phát triển bản thân': '#3949AB', // Chàm
  'Giải trí': '#AB47BC',                     // Tím
  'Thể thao': '#43A047',                     // Xanh lá
  'Gia đình và con cái': '#FB8C00',          // Cam sáng
  'Xã hội và quan hệ': '#5E35B1',            // Tím đậm
  'Thú cưng': '#00ACC1',                     // Xanh lơ
  'Hóa đơn và dịch vụ định kỳ': '#EC407A',    // Hồng nóng
  'Hóa đơn': '#EC407A',                      // Tương thích tên cũ
  'Chi phí phát sinh khác': '#78909C',       // Xám xanh
};

// Dãy màu dự phòng — cũng không có đỏ
const EXPENSE_FALLBACK_COLORS = [
  '#F57C00', '#0288D1', '#FBC02D', '#8D6E63', '#00897B',
  '#3949AB', '#AB47BC', '#43A047', '#FB8C00', '#5E35B1',
  '#00ACC1', '#EC407A', '#78909C'
];

// Hàm lấy màu cho một danh mục chi tiêu
export const getExpenseColor = (categoryName, index = 0) => {
  return EXPENSE_CATEGORY_COLORS[categoryName] || EXPENSE_FALLBACK_COLORS[index % EXPENSE_FALLBACK_COLORS.length];
};
