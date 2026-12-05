export const LEGAL_AND_ABOUT_CONTENT = {
  vi: {
    terms: {
      title: 'Điều khoản sử dụng',
      updated: 'Cập nhật: 12/2026',
      sections: [
        {
          heading: '1. Phạm vi sử dụng ứng dụng',
          body: 'FinApp là nền tảng hỗ trợ quản lý tài chính cá nhân, nguồn tiền, ngân sách, tài chính nhóm và dự án. Bạn cam kết sử dụng ứng dụng cho mục đích hợp pháp và tự chịu trách nhiệm đối với độ chính xác của các khoản thu/chi bạn ghi nhận.'
        },
        {
          heading: '2. Tài khoản & Bảo mật đăng nhập',
          body: 'Mỗi tài khoản gắn với email cá nhân riêng biệt. Bạn có trách nhiệm giữ bí mật mật khẩu và mã phiên đăng nhập, đồng thời thông báo hoặc đổi mật khẩu ngay nếu phát hiện truy cập bất thường.'
        },
        {
          heading: '3. Tính năng AI & Gợi ý tài chính',
          body: 'Trợ lý FinBot, nhận diện giọng nói và OCR hóa đơn sử dụng trí tuệ nhân tạo để hỗ trợ bóc tách dữ liệu và gợi ý tham khảo. Các phân tích từ FinBot không thay thế cho tư vấn tài chính, thuế hoặc pháp lý chuyên nghiệp.'
        },
        {
          heading: '4. Quyền chia sẻ dữ liệu',
          body: 'Khi bạn chia sẻ dữ liệu tài chính cho người khác qua email trong mục Cài đặt, người nhận chỉ có quyền xem theo đúng phạm vi bạn chọn (Tổng quan hoặc Giao dịch). Bạn có thể thu hồi quyền truy cập bất kỳ lúc nào.'
        }
      ]
    },
    privacy: {
      title: 'Chính sách bảo mật',
      updated: 'Cập nhật: 12/2026',
      sections: [
        {
          heading: '1. Dữ liệu chúng tôi thu thập',
          body: 'FinApp chỉ lưu trữ thông tin cần thiết để vận hành tài khoản gồm: họ tên, email, mật khẩu đã mã hóa, nguồn tiền, giao dịch thu/chi, ngân sách, lời nhắc và các thiết lập cá nhân hóa của bạn.'
        },
        {
          heading: '2. Bảo vệ mật khẩu & Xác thực',
          body: 'Mật khẩu người dùng được băm một chiều bằng thuật toán bcrypt trước khi lưu vào cơ sở dữ liệu MySQL. Mọi API dữ liệu đều yêu cầu xác thực JWT theo từng phiên người dùng.'
        },
        {
          heading: '3. Xử lý dữ liệu Giọng nói & Hình ảnh hóa đơn',
          body: 'Đoạn âm thanh ghi âm hoặc ảnh hóa đơn khi bạn chủ động gửi lên chỉ được dùng tức thời để trích xuất danh mục, số tiền và mô tả giao dịch, không lưu lại tệp âm thanh/hình ảnh gốc trên hệ thống FinApp.'
        },
        {
          heading: '4. Quyền kiểm soát của bạn',
          body: 'Bạn toàn quyền thêm, chỉnh sửa, xuất dữ liệu hoặc xóa giao dịch, danh mục tự tạo, lời nhắc và thu hồi toàn bộ chia sẻ dữ liệu bất cứ lúc nào.'
        }
      ]
    },
    about: {
      title: 'Về chúng tôi',
      updated: 'Phiên bản 3.0 (Đồ án 3)',
      sections: [
        {
          heading: 'FinApp — Trợ lý Tài chính Thông minh',
          body: 'FinApp được xây dựng với mục tiêu giúp cá nhân, nhóm bạn và các dự án nhỏ theo dõi dòng tiền minh bạch, kiểm soát ngân sách chủ động và giảm thao tác nhập liệu thủ công nhờ AI.'
        },
        {
          heading: 'Các trụ cột tính năng chính',
          body: '• Đa nguồn tiền (Tiền mặt, Ngân hàng, Ví điện tử, Thẻ tín dụng, Tiết kiệm) với đối soát số dư.\n• Ngân sách theo danh mục gắn giới hạn chi tiêu tháng & giao dịch định kỳ tự động.\n• Tài chính Nhóm (Min-Cash-Flow chia tiền thông minh) & Tài chính Dự án (ROI, Burn Rate).\n• Nhập liệu bằng giọng nói đa phương thức, OCR hóa đơn & Trợ lý FinBot.'
        },
        {
          heading: 'Công nghệ phát triển',
          body: 'Giao diện React + Vite + Recharts, Backend Node.js / Express phân lớp, Cơ sở dữ liệu MySQL giao dịch ACID, tích hợp Gemini AI và đóng gói Docker Compose.'
        }
      ]
    }
  },
  en: {
    terms: {
      title: 'Terms of Use',
      updated: 'Updated: 12/2026',
      sections: [
        {
          heading: '1. Scope of Service',
          body: 'FinApp helps you manage personal finances, wallets, monthly budgets, shared group expenses, and project finances. You agree to use the service lawfully and remain responsible for the accuracy of entered records.'
        },
        {
          heading: '2. Account Security',
          body: 'Your account is tied to your registered email. Please keep your password and session token confidential and update your password immediately if you notice unauthorized activity.'
        },
        {
          heading: '3. AI Assistance Disclaimer',
          body: 'FinBot chat, voice entry, and receipt OCR use AI for convenience and informational insights only. They do not constitute certified financial, tax, or legal advice.'
        },
        {
          heading: '4. Data Sharing Controls',
          body: 'When sharing your financial data with another user by email, recipients receive read-only access strictly within your selected scope. You can revoke access at any time.'
        }
      ]
    },
    privacy: {
      title: 'Privacy Policy',
      updated: 'Updated: 12/2026',
      sections: [
        {
          heading: '1. Information We Store',
          body: 'FinApp stores only data required to provide your workspace: profile name, email, hashed password, wallets, transactions, budgets, reminders, and UI preferences.'
        },
        {
          heading: '2. Security & Encryption',
          body: 'Passwords are hashed with bcrypt before storage in MySQL. Protected routes verify user-scoped JWT tokens on every request.'
        },
        {
          heading: '3. Voice & Receipt Processing',
          body: 'Audio recordings and receipt images submitted during entry are used strictly to extract transaction fields in real time and are not stored as raw media files on FinApp servers.'
        },
        {
          heading: '4. User Control',
          body: 'You can inspect, export, delete your custom categories, reminders, and transactions, or revoke shared access at any time.'
        }
      ]
    },
    about: {
      title: 'About Us',
      updated: 'Version 3.0',
      sections: [
        {
          heading: 'FinApp — Smart Personal & Group Finance',
          body: 'FinApp is built to help individuals, friend groups, and side projects monitor cashflow transparently, stick to monthly budgets, and minimize manual bookkeeping with AI.'
        },
        {
          heading: 'Core Capabilities',
          body: '• Multi-wallet tracking (Cash, Bank, E-Wallet, Credit Card, Savings) & balance reconciliation.\n• Category budgets tied to monthly spending limits & automated recurring transactions.\n• Group Finance (Min-Cash-Flow debt optimization) & Project ROI tracking.\n• Multimodal Voice Entry, Receipt OCR & FinBot AI Assistant.'
        },
        {
          heading: 'Technology Stack',
          body: 'React + Vite + Recharts frontend, layered Node.js / Express API, MySQL with ACID transactions, Gemini AI, and Docker Compose.'
        }
      ]
    }
  }
};
