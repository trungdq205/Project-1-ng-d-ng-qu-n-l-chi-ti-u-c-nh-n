# BÁO CÁO ĐỊNH HƯỚNG & KẾ HOẠCH PHÁT TRIỂN DỰ ÁN
## TỪ ỨNG DỤNG QUẢN LÝ TÀI CHÍNH CÁ NHÂN (FINAPP) LÊN ĐỒ ÁN 3 VÀ ĐỒ ÁN TỐT NGHIỆP

---

> **Học phần:** Đồ án Chuyên ngành (Đồ án 3) & Khóa luận Tốt nghiệp (Đồ án Tốt nghiệp)  
> **Chuyên ngành:** Công nghệ Phần mềm / Hệ thống Thông tin / Khoa học Máy tính  
> **Dự án gốc:** FinApp — Bảng điều khiển Quản lý Tài chính Cá nhân Thông minh  
> **Ngày lập báo cáo:** Tháng 11/2026  

---

## MỤC LỤC
1. [TỔNG QUAN VÀ ĐÁNH GIÁ HIỆN TRẠNG (BASELINE)](#1-tổng-quan-và-đánh-giá-hiện-trạng-baseline)
2. [MA TRẬN TIÊU CHÍ ĐÁNH GIÁ QUA CÁC CẤP ĐỘ ĐỒ ÁN](#2-ma-trận-tiêu-chí-đánh-giá-qua-các-cấp-độ-đồ-án)
3. [GIAI ĐOẠN 1: NÂNG CẤP LÊN ĐỒ ÁN 3 (CHUYÊN NGÀNH)](#3-giai-đoạn-1-nâng-cấp-lên-đồ-án-3-chuyên-ngành)
   * 3.1. Tái cấu trúc Kiến trúc Hệ thống (Layered Architecture & Clean Code)
   * 3.2. Mở rộng Cơ sở Dữ liệu & Nghiệp vụ Quản lý Đa Nguồn Tiền
   * 3.3. Tính toàn vẹn Dữ liệu Tài chính (ACID & Concurrency Control)
   * 3.4. Module Quét Hóa đơn Tự động (Smart Receipt OCR với Multimodal AI)
   * 3.5. Đóng gói & Chuẩn hóa Triển khai (Docker Compose)
4. [GIAI ĐOẠN 2: BỨT PHÁ LÊN ĐỒ ÁN TỐT NGHIỆP (KHÓA LUẬN)](#4-giai-đoạn-2-bứt-phá-lên-đồ-án-tốt-nghiệp-khóa-luận)
   * 4.1. Đề tài Học thuật & Tính mới (Novelty)
   * 4.2. FinAI Agent: Function Calling & RAG Tri thức Tài chính
   * 4.3. Module Dự báo Dòng tiền & Cảnh báo Thâm hụt (Machine Learning)
   * 4.4. Tự động hóa qua Open Banking / Webhook Biến động Số dư
   * 4.5. Mở rộng Hệ sinh thái Đa nền tảng (Mobile App)
   * 4.6. Thực nghiệm & Đo lường Đánh giá Khoa học (Evaluation Metrics)
5. [LỘ TRÌNH THỰC HIỆN CHI TIẾT (ROADMAP & TIMELINE)](#5-lộ-trình-thực-hiện-chi-tiết-roadmap--timeline)
6. [ĐỀ CƯƠNG BÁO CÁO THUYẾT MINH ĐỒ ÁN MẪU](#6-đề-cương-báo-cáo-thuyết-minh-đồ-án-mẫu)

---

## 1. TỔNG QUAN VÀ ĐÁNH GIÁ HIỆN TRẠNG (BASELINE)

### 1.1. Hiện trạng dự án FinApp hiện tại
Dự án **FinApp** hiện tại là một nền tảng quản lý tài chính cơ bản đáp ứng tốt yêu cầu của **Đồ án cơ sở (Đồ án 1/Đồ án 2)** với các thông số:
* **Frontend:** React 19 + Vite, giao diện Glassmorphism, biểu đồ Recharts, icon Lucide React.
* **Backend:** Node.js + Express.js dạng monolithic file đơn (`server.js`).
* **Database:** MySQL 8.0 với 3 bảng căn bản: `users`, `categories`, `transactions`.
* **Bảo mật:** JWT Authentication cơ bản, bcryptjs hash mật khẩu.
* **AI:** Tích hợp Google Gemini 2.5 Flash thông qua `@google/genai` gọi trực tiếp từ client (Frontend).

```mermaid
graph LR
    subgraph Hiện_Tại["Hiện trạng (Đồ án cơ sở)"]
        FE[React Client + Glassmorphism]
        BE[Express Monolith server.js]
        DB[(MySQL 8.0: 3 Bảng)]
        Gemini[Google Gemini API]
        
        FE -->|JWT REST API| BE
        BE -->|Raw SQL Query| DB
        FE -->|Direct API Key Call| Gemini
    end
```

### 1.2. Các điểm hạn chế kỹ thuật cần khắc phục (Technical Debt)
1. **Lỗ hổng bảo mật AI:** API Key (`VITE_GEMINI_API_KEY`) đang nằm ở phía Frontend, dễ dàng bị lộ mã nguồn khi build ứng dụng.
2. **Cấu trúc mã nguồn chưa module hóa:** Toàn bộ API, routing, xử lý logic và truy vấn SQL nằm chung trong 1 file `server.js` (gần 400 dòng), vi phạm nguyên lý Single Responsibility (SRP).
3. **Nghiệp vụ tài chính đơn giản:**
   * Chỉ có một nguồn tiền duy nhất (Global Balance), chưa mô hình hóa được thế giới thực (tiền mặt, thẻ tín dụng, ngân hàng, ví điện tử).
   * Thiếu nghiệp vụ chuyển tiền nội bộ, quản lý hạn mức ngân sách, giao dịch định kỳ.
4. **Chưa có kiểm thử tự động (Unit Test / Integration Test):** Thiếu cơ sở để chứng minh tính tin cậy của phần mềm trước hội đồng.
5. **Chưa có cơ chế kiểm soát đồng thời (Concurrency Control):** Tiềm ẩn lỗi sai lệch số dư khi có nhiều thao tác ghi cùng lúc.

---

## 2. MA TRẬN TIÊU CHÍ ĐÁNH GIÁ QUA CÁC CẤP ĐỘ ĐỒ ÁN

| Tiêu chuẩn đánh giá | Đồ án 1 (Hiện tại) | Đồ án 3 (Chuyên ngành Phần mềm) | Đồ án Tốt nghiệp (Khóa luận) |
| :--- | :--- | :--- | :--- |
| **Kiến trúc mã nguồn** | Monolithic script đơn lẻ | Controller - Service - Repository / Clean Architecture | Modular Monolith / Microservices nhẹ + Caching layer |
| **Mô hình Dữ liệu** | 3 bảng (users, categories, transactions) | 7-9 bảng (thêm wallets, budgets, recurring, audit_logs) | 12+ bảng + Hỗ trợ Vector Database cho RAG |
| **Nghiệp vụ cốt lõi** | CRUD thu/chi theo tháng | Đa nguồn tiền, Chuyển tiền nội bộ, Ngân sách, Chu kỳ tín dụng | Hoạch định tài chính (JARS, 50/30/20), Quản lý nợ, Phân tích rủi ro |
| **Tự động hóa dữ liệu** | Người dùng nhập tay 100% | Quét hóa đơn OCR tự động qua Multimodal AI, Import/Export Excel | Tự động bắt biến động số dư qua Webhook Open Banking (VietQR/SePAY) |
| **Ứng dụng Trí tuệ Nhân tạo** | Client Prompting cơ bản | Backend AI Proxy, Structured Output trích xuất hóa đơn | FinAI Agent: Function Calling, RAG tri thức tài chính, Machine Learning dự báo |
| **Tính an toàn giao dịch** | Không có Transaction lock | Database Transaction (ACID) cho luồng chuyển tiền | Pessimistic / Optimistic Locking, Idempotency Keys |
| **Triển khai & Vận hành** | Chạy lệnh `npm run dev` thủ công | Docker Compose (App + DB + Nginx) | CI/CD GitHub Actions, Cloud Deployment, Monitoring |
| **Báo cáo & Đánh giá** | Thuyết minh tính năng cơ bản | Báo cáo phân tích thiết kế hệ thống chuẩn UML/ERD | Thực nghiệm khoa học: Benchmark tải (k6), Độ chính xác OCR (F1), Khảo sát SUS |

---

## 3. GIAI ĐOẠN 1: NÂNG CẤP LÊN ĐỒ ÁN 3 (CHUYÊN NGÀNH)
*Trọng tâm: Chuẩn hóa Kiến trúc phần mềm, Mở rộng nghiệp vụ Fintech và Tối ưu Cơ sở dữ liệu.*

```mermaid
graph TD
    Client[React 19 Frontend Web + PWA] -->|HTTPS / JWT HttpOnly Cookie| Nginx[Nginx Reverse Proxy / Rate Limiter]
    Nginx --> Controller[Controllers Layer]
    Controller --> Service[Services / Business Logic Layer]
    Service --> Repo[Repositories / ORM Layer]
    Repo --> MySQL[(MySQL 8.0: Multi-Wallet & Budgeting)]
    Service --> Cache[(Redis Cache: Sessions & Dashboard Stats)]
    Service --> AIProxy[AI Proxy Service: Gemini 2.5 Flash OCR]
```

### 3.1. Tái cấu trúc Kiến trúc Hệ thống (Layered Architecture)
Chuyển đổi thư mục `backend/` theo chuẩn **3-Layer Architecture** (hoặc Clean Architecture):

```
backend/
├── src/
│   ├── config/             # Cấu hình Database, JWT, Gemini Client
│   ├── controllers/        # Tiếp nhận HTTP Request, Validate dữ liệu đầu vào
│   │   ├── auth.controller.js
│   │   ├── wallet.controller.js
│   │   ├── transaction.controller.js
│   │   ├── budget.controller.js
│   │   └── ocr.controller.js
│   ├── services/           # Xử lý toàn bộ Business Logic & Nghiệp vụ tài chính
│   │   ├── wallet.service.js
│   │   ├── transaction.service.js
│   │   ├── budget.service.js
│   │   └── ai.service.js
│   ├── repositories/       # Tầng giao tiếp Database (Data Access Object / ORM)
│   ├── middlewares/        # Auth verify, Rate limit, Error handler, Upload Multer
│   ├── models/             # Schema/ORM Model definition (Prisma / Sequelize)
│   └── routes/             # Định tuyến API theo RESTful chuẩn
├── tests/                  # Unit Test & Integration Test (Jest + Supertest)
├── Dockerfile
└── docker-compose.yml
```

### 3.2. Mở rộng Cơ sở Dữ liệu & Nghiệp vụ Quản lý Đa Nguồn Tiền
Nâng cấp từ 3 bảng lên mô hình đầy đủ hỗ trợ đa nguồn tiền và kiểm soát ngân sách:

```sql
-- 1. Bảng Quản lý Nguồn tiền (Wallets / Accounts)
CREATE TABLE wallets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,                 -- 'Techcombank', 'Ví MoMo', 'VPBank Visa'
    type ENUM('cash', 'bank', 'e_wallet', 'credit', 'savings') NOT NULL DEFAULT 'cash',
    balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    credit_limit DECIMAL(15, 2) DEFAULT 0.00,       -- Hạn mức tối đa (cho thẻ tín dụng)
    statement_day TINYINT NULL,                     -- Ngày sao kê hàng tháng (1 - 31)
    due_day TINYINT NULL,                           -- Ngày đến hạn thanh toán (1 - 31)
    color VARCHAR(20) DEFAULT '#3b82f6',
    icon VARCHAR(50) DEFAULT 'wallet',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 2. Cập nhật Bảng Giao dịch (Hỗ trợ 3 luồng: Thu, Chi, Chuyển tiền)
CREATE TABLE transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NOT NULL,                          -- Nguồn tiền trừ/cộng
    category_id INT NULL,                            -- NULL nếu là chuyển tiền nội bộ
    type ENUM('income', 'expense', 'transfer') NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    date DATE NOT NULL,
    description TEXT,
    destination_wallet_id INT NULL,                 -- Nguồn tiền đích nếu type = 'transfer'
    transfer_fee DECIMAL(15, 2) DEFAULT 0.00,        -- Phí chuyển khoản nếu có
    receipt_image_url VARCHAR(255) NULL,            -- Ảnh hóa đơn đính kèm (nếu có)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT,
    FOREIGN KEY (destination_wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- 3. Bảng Quản lý Ngân sách Hạn mức Chi tiêu (Budgets)
CREATE TABLE budgets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    category_id INT NOT NULL,
    amount_limit DECIMAL(15, 2) NOT NULL,            -- Hạn mức cho phép trong tháng
    month TINYINT NOT NULL,                          -- Tháng áp dụng (1 - 12)
    year INT NOT NULL,                               -- Năm áp dụng
    alert_threshold TINYINT DEFAULT 80,              -- Cảnh báo khi chạm 80% hạn mức
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_cat_month (user_id, category_id, month, year),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- 4. Bảng Giao dịch Định kỳ (Recurring Transactions)
CREATE TABLE recurring_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_id INT NOT NULL,
    category_id INT NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    frequency ENUM('daily', 'weekly', 'monthly', 'yearly') NOT NULL,
    day_of_month TINYINT NULL,                       -- Ngày sinh giao dịch (tiền trọ, netflix)
    description VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    last_executed_date DATE NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### 3.3. Tính Toàn vẹn Dữ liệu (ACID Transaction)
Xử lý giao dịch Chuyển tiền nội bộ an toàn bằng cơ chế **Database Transaction Locking**:
```javascript
// src/services/transaction.service.js
async function executeInternalTransfer({ userId, sourceId, destId, amount, fee = 0, date, desc }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // Khóa dòng ví nguồn để chống Race Condition
    const [source] = await connection.query(
      'SELECT balance, type FROM wallets WHERE id = ? AND user_id = ? FOR UPDATE',
      [sourceId, userId]
    );
    if (!source.length) throw new Error('Ví nguồn không tồn tại');

    const totalDeduct = Number(amount) + Number(fee);
    if (source[0].type !== 'credit' && source[0].balance < totalDeduct) {
      throw new Error('Số dư ví nguồn không đủ để thực hiện chuyển tiền');
    }

    // 1. Trừ tiền ví nguồn (tiền chuyển + phí)
    await connection.query('UPDATE wallets SET balance = balance - ? WHERE id = ?', [totalDeduct, sourceId]);

    // 2. Cộng tiền ví đích
    await connection.query('UPDATE wallets SET balance = balance + ? WHERE id = ?', [amount, destId]);

    // 3. Ghi nhận giao dịch
    await connection.query(
      `INSERT INTO transactions (user_id, wallet_id, destination_wallet_id, type, amount, transfer_fee, date, description)
       VALUES (?, ?, ?, 'transfer', ?, ?, ?, ?)`,
      [userId, sourceId, destId, amount, fee, date, desc]
    );

    await connection.commit();
    return { success: true };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
```

### 3.4. Module Quét Hóa đơn Tự động (Smart Receipt OCR)
* **Quy trình:**
  1. Người dùng upload/chụp ảnh hóa đơn (JPG/PNG).
  2. Backend nhận file qua `multer`, chuyển đổi ảnh thành Base64.
  3. Gửi sang Gemini 2.5 Flash thông qua Prompt yêu cầu trả về **Structured JSON**:
     ```json
     {
       "merchant_name": "Siêu thị WinMart",
       "total_amount": 345000,
       "transaction_date": "2026-11-18",
       "suggested_category": "Ăn uống/Đi chợ",
       "items": [
         {"name": "Sữa chua Vinamilk lốc 4", "price": 32000},
         {"name": "Thịt ba chỉ heo 0.5kg", "price": 85000}
       ]
     }
     ```
  4. Trả về cho Frontend tự động điền form giao dịch để người dùng xác nhận 1-click.

### 3.5. Đóng gói & Chuẩn hóa Triển khai (Docker Compose)
Tạo file `docker-compose.yml` gồm 3 services:
1. `finapp-frontend`: Nginx phục vụ bản build React.
2. `finapp-backend`: Node.js Express API.
3. `finapp-mysql`: MySQL 8.0 Server cấu hình tự động import bảng và seed data ban đầu.

---

## 4. GIAI ĐOẠN 2: BỨT PHÁ LÊN ĐỒ ÁN TỐT NGHIỆP (KHÓA LUẬN)
*Trọng tâm: Nghiên cứu Học thuật, AI Agentic, RAG Tri thức Chuyên sâu và Mô hình Dự báo.*

```mermaid
graph TD
    User([Người dùng / Khách hàng]) <--> Mobile[Mobile App / React Native]
    User <--> Web[Web App Dashboard]
    
    subgraph Core_Services["Hệ thống Microservices / Modular Monolith"]
        Gateway[API Gateway / Auth Service]
        FinService[Financial & Transaction Service]
        WebhookService[Bank Sync Webhook / Open Banking]
        MLService[Python ML Forecast Service]
        AgentService[FinAI Agent & RAG Service]
    end
    
    subgraph Data_Storage["Lưu trữ & Truy xuất"]
        MySQL[(MySQL: Transactions, Users, Wallets)]
        VectorDB[(Vector DB / ChromaDB: Financial Rules, Tax Laws)]
        ModelStore[Trained Models: Prophet / XGBoost]
    end
    
    Mobile --> Gateway
    Web --> Gateway
    Gateway --> FinService
    Gateway --> WebhookService
    Gateway --> AgentService
    
    FinService --> MySQL
    WebhookService --> FinService
    AgentService --> VectorDB
    AgentService --> FinService
    MLService --> MySQL
    MLService --> ModelStore
```

### 4.1. Đề tài Học thuật Khuyến nghị cho Đồ án Tốt nghiệp
> **Đề tài 1:** *"Nghiên cứu và xây dựng hệ thống Trợ lý Tài chính Cá nhân Thông minh ứng dụng AI Agentic và Kỹ thuật RAG (Retrieval-Augmented Generation)"*  
> **Đề tài 2:** *"Xây dựng nền tảng quản lý tài chính cá nhân đa nền tảng tích hợp thị giác máy tính và mô hình dự báo chuỗi thời gian bằng Học máy"*

### 4.2. Nâng cấp FinAI thành "Agentic AI" với Function Calling & RAG
FinBot hiện nay chỉ phản hồi văn bản tĩnh. Tại Đồ án Tốt nghiệp, FinBot trở thành một **FinAI Autonomous Agent**:

#### A. Khả năng Function Calling (Công cụ tự hành)
AI không chỉ "nói chuyện", AI có quyền tương tác trực tiếp với Database thông qua các Tool:
* Khi người dùng ra lệnh bằng giọng nói hoặc chat:
  > *"Hôm qua tôi vừa chuyển 500k từ VCB sang MoMo để ăn lẩu với bạn"*
* AI tự động nhận diện ý định (Intent), sinh Tool Call:
  ```json
  {
    "tool": "execute_internal_transfer",
    "params": {
      "source_wallet": "Vietcombank",
      "dest_wallet": "MoMo",
      "amount": 500000,
      "date": "2026-11-18",
      "note": "Ăn lẩu với bạn"
    }
  }
  ```
* Hệ thống thực thi hàm và báo cáo lại kết quả tức thì.

#### B. Kỹ thuật RAG (Retrieval-Augmented Generation) với Vector Database
* Sử dụng **ChromaDB** hoặc **pgvector** để nhúng (Embedding) tài liệu chuyên gia tài chính:
  * Phương pháp quản lý tài chính 6 hũ (JARS).
  * Quy tắc ngân sách 50/30/20.
  * Hướng dẫn tính thuế thu nhập cá nhân (TNCN) Việt Nam hiện hành.
  * Hướng dẫn sử dụng đòn bẩy thẻ tín dụng an toàn.
* Khi người dùng hỏi: *"Lương 25 triệu/tháng thì phân bổ tiết kiệm và đầu tư thế nào để mua nhà sau 5 năm?"*, RAG sẽ trích xuất tri thức chuẩn xác kết hợp với số liệu thu chi thực tế của người dùng để sinh bản kế hoạch tài chính cá nhân hóa.

### 4.3. Mô hình Dự báo Dòng tiền & Cảnh báo Sớm (Machine Learning)
Xây dựng một service riêng bằng Python (FastAPI):
* **Bài toán:** Dự báo tổng mức chi tiêu trong 30 ngày tiếp theo dựa trên chuỗi thời gian (Time-series Forecasting).
* **Mô hình triển khai:** So sánh đối chuẩn giữa **Prophet (Meta)**, **ARIMA** và **LSTM**.
* **Đầu ra:** Đưa ra cảnh báo chủ động trước ngày 15 của tháng nếu xu hướng chi tiêu dự báo sẽ vượt ngân sách 20%.

### 4.4. Tự động hóa qua Open Banking / Webhook Thực tế
* Tích hợp cổng thanh toán / đồng bộ biến động số dư như **Casso.vn** hoặc **SePAY.vn**:
  * Khi người dùng thực hiện thanh toán chuyển khoản qua VietQR, hệ thống nhận tín hiệu qua Webhook.
  * Tự động tạo bản ghi giao dịch và push thông báo lên màn hình Web/App theo thời gian thực (Real-time qua **WebSocket/Socket.io**).

### 4.5. Đánh giá & Thực nghiệm Khoa học (Tiêu chí chấm điểm 9 - 10)
Đồ án Tốt nghiệp bắt buộc phải có chương **"Thực nghiệm và Đánh giá"** với các số liệu định lượng:

1. **Đánh giá Module OCR Hóa đơn:**
   * Tập dữ liệu test: 150 ảnh hóa đơn thực tế (chụp nghiêng, mờ, nhàu nát).
   * Đo đạc các chỉ số:
     $$\text{Precision} = \frac{TP}{TP + FP}, \quad \text{Recall} = \frac{TP}{TP + FN}, \quad F1 = 2 \times \frac{P \times R}{P + R}$$
   * Kết quả kỳ vọng: F1-Score đạt $\ge 92\%$ trên các trường thông tin tiền tệ và ngày tháng.
2. **Kiểm thử Tải & Hiệu năng (Load Testing):**
   * Sử dụng công cụ **k6** hoặc **Apache JMeter**.
   * Giả lập 500 - 1.000 Virtual Users (VUs) gửi đồng thời 100 requests/giây.
   * Đo đạc chỉ số: Response Time (p95 $< 300\text{ms}$), Throughput (RPS), Error Rate ($< 0.1\%$).
3. **Khảo sát Trải nghiệm Người dùng (SUS - System Usability Scale):**
   * Thực hiện khảo sát 30 sinh viên dùng thử hệ thống, tính toán điểm SUS trung bình (mục tiêu đạt trên $80/100$ điểm - mức Excellent).

---

## 5. LỘ TRÌNH THỰC HIỆN CHI TIẾT (ROADMAP & TIMELINE)

```mermaid
gantt
    title LỘ TRÌNH PHÁT TRIỂN: ĐỒ ÁN 3 VÀ ĐỒ ÁN TỐT NGHIỆP
    dateFormat  YYYY-MM-DD
    section Giai đoạn 1: Đồ án 3
    Tái cấu trúc Backend & Phân tầng Clean Arch     :a1, 2026-11-20, 10d
    Mở rộng CSDL: Wallets, Budgets, Transfers        :a2, after a1, 7d
    Tính năng Chuyển tiền & ACID Transaction Lock    :a3, after a2, 7d
    Chuyển Gemini API về Backend & Tích hợp OCR Hóa đơn:a4, after a3, 10d
    Thiết kế lại giao diện Đa ví & Ngân sách         :a5, after a4, 10d
    Docker Compose & Viết Báo cáo Đồ án 3            :a6, after a5, 7d
    
    section Giai đoạn 2: Đồ án Tốt nghiệp
    Xây dựng FinAI Agent với Function Calling        :b1, 2027-01-05, 14d
    Tích hợp Vector DB (ChromaDB) & RAG Tài chính   :b2, after b1, 14d
    Module Học máy (Python/Prophet) Dự báo chi tiêu :b3, after b2, 14d
    Tích hợp Webhook Đồng bộ Ngân hàng (SePAY)      :b4, after b3, 10d
    Phát triển Mobile App (React Native / Expo)      :b5, after b4, 21d
    Kiểm thử Tải (k6) & Thực nghiệm đánh giá khoa học:b6, after b5, 14d
    Hoàn thiện Luận văn Khóa luận Tốt nghiệp         :b7, after b6, 14d
```

---

## 6. ĐỀ CƯƠNG BÁO CÁO THUYẾT MINH ĐỒ ÁN MẪU

Cấu trúc quyển báo cáo chuẩn học thuật để nộp cho Giảng viên hướng dẫn và Hội đồng:

* **LỜI CẢM ƠN & LỜI CAM ĐOAN**
* **DANH MỤC CÁC TỪ VIẾT TẮT & THUẬT NGỮ**
* **DANH MỤC HÌNH VẼ VÀ BẢNG BIỂU**
* **MỞ ĐẦU**
  * Lý do chọn đề tài
  * Mục tiêu và phạm vi nghiên cứu
  * Đối tượng khảo sát và phương pháp tiếp cận
* **CHƯƠNG 1: TỔNG QUAN VỀ BÀI TOÁN QUẢN LÝ TÀI CHÍNH CÁ NHÂN & CÔNG NGHỆ LIÊN QUAN**
  * 1.1. Thực trạng quản lý tài chính cá nhân trong kỷ nguyên số
  * 1.2. Khảo sát các giải pháp hiện có (Money Lover, Sổ Thu Chi MISA) và khoảng trống công nghệ
  * 1.3. Nghiên cứu công nghệ: React, Node.js, Multimodal LLM, Vector Database, Time-series Forecasting
* **CHƯƠNG 2: PHÂN TÍCH YÊU CẦU & THIẾT KẾ KIẾN TRÚC HỆ THỐNG**
  * 2.1. Yêu cầu chức năng (Functional Requirements) và phi chức năng (Non-functional Requirements)
  * 2.2. Biểu đồ Use Case và kịch bản chi tiết
  * 2.3. Thiết kế kiến trúc tổng thể phần mềm (System Architecture)
  * 2.4. Thiết kế Cơ sở dữ liệu quan hệ (ERD) và ràng buộc toàn vẹn
* **CHƯƠNG 3: HIỆN THỰC HÓA HỆ THỐNG & CÁC GIẢI PHÁP KỸ THUẬT CỐT LÕI**
  * 3.1. Hiện thực hóa nghiệp vụ Đa nguồn tiền và giao dịch chuyển khoản an toàn (ACID)
  * 3.2. Xây dựng dịch vụ trích xuất hóa đơn tự động (Smart OCR) bằng Generative AI
  * 3.3. Xây dựng Trợ lý ảo FinAI Agent với cơ chế Function Calling & RAG
  * 3.4. Xây dựng mô hình học máy dự báo chi tiêu
* **CHƯƠNG 4: THỰC NGHIỆM, ĐÁNH GIÁ & KẾT QUẢ ĐẠT ĐƯỢC**
  * 4.1. Giao diện trực quan của hệ thống (Web Dashboard & Mobile App)
  * 4.2. Thực nghiệm đo lường hiệu năng và chịu tải hệ thống (k6 Benchmark)
  * 4.3. Đánh giá độ chính xác của các mô hình AI/OCR (Confusion Matrix, F1-Score)
  * 4.4. Đánh giá độ khả dụng của người dùng (Khảo sát thang điểm SUS)
* **KẾT LUẬN & HƯỚNG PHÁT TRIỂN**
* **TÀI LIỆU THAM KHẢO** (Chuẩn IEEE / APA)
* **PHỤ LỤC** (Mã nguồn mẫu, bảng câu hỏi khảo sát)

---
*Tài liệu này được biên soạn để làm kim chỉ nam thực hiện Đồ án 3 và Đồ án Tốt nghiệp. Bạn có thể sử dụng cấu trúc và các bảng biểu trong báo cáo này để đưa trực tiếp vào Đề cương chi tiết nộp cho Giảng viên hướng dẫn.*
