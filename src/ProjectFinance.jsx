import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Target,
  FolderPlus,
  Receipt,
  CheckCircle,
  Clock,
  X
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { formatCurrency } from './utils';

const API_BASE = 'http://localhost:5000/api/projects';

const STATUS_MAP = {
  planning: { label: 'Lên kế hoạch', color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
  active: { label: 'Đang thực hiện', color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
  completed: { label: 'Hoàn thành', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
  paused: { label: 'Tạm dừng', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' }
};

const ProjectFinance = ({ language = 'vi', currency = 'VND' }) => {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  // Modals
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [showAddBudget, setShowAddBudget] = useState(false);
  const [showAddTx, setShowAddTx] = useState(false);

  // Form Tạo dự án
  const [pName, setPName] = useState('');
  const [pClient, setPClient] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pBudget, setPBudget] = useState('');
  const [pRevenue, setPRevenue] = useState('');
  const [pStatus, setPStatus] = useState('active');

  // Form Hạng mục ngân sách
  const [bName, setBName] = useState('');
  const [bAmount, setBAmount] = useState('');

  // Form Giao dịch dự án
  const [txType, setTxType] = useState('expense');
  const [txBudgetId, setTxBudgetId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txDesc, setTxDesc] = useState('');
  const [txStatus, setTxStatus] = useState('approved');

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  });

  const toVND = (val) => (currency === 'USD' ? Number(val) * 26000 : Number(val));

  const fetchProjects = useCallback(async () => {
    try {
      const res = await fetch(API_BASE, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setProjects(data);
        setSelectedProjectId((prev) => {
          if (prev && data.some((p) => p.id === prev)) return prev;
          return data.length > 0 ? data[0].id : null;
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách dự án:', err);
    }
  }, []);

  const fetchProjectDetail = useCallback(async (projectId) => {
    if (!projectId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/${projectId}`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setDetail(data);
        if (data.budgets && data.budgets.length > 0) {
          setTxBudgetId(String(data.budgets[0].id));
        } else {
          setTxBudgetId('');
        }
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết dự án:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (selectedProjectId) {
      fetchProjectDetail(selectedProjectId);
    } else {
      setDetail(null);
    }
  }, [selectedProjectId, fetchProjectDetail]);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!pName.trim()) return;
    try {
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: pName.trim(),
          client_name: pClient.trim(),
          description: pDesc.trim(),
          status: pStatus,
          total_budget: pBudget ? toVND(pBudget) : 0,
          expected_revenue: pRevenue ? toVND(pRevenue) : 0
        })
      });
      if (res.ok) {
        const data = await res.json();
        setShowCreateProject(false);
        setPName('');
        setPClient('');
        setPDesc('');
        setPBudget('');
        setPRevenue('');
        await fetchProjects();
        setSelectedProjectId(data.projectId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedProjectId) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        fetchProjectDetail(selectedProjectId);
        fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteProject = async (projectId) => {
    if (!window.confirm('Xóa dự án này cùng toàn bộ ngân sách và giao dịch?')) return;
    try {
      const res = await fetch(`${API_BASE}/${projectId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setSelectedProjectId(null);
        await fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddBudget = async (e) => {
    e.preventDefault();
    if (!bName.trim() || !bAmount || !selectedProjectId) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}/budgets`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          category_name: bName.trim(),
          allocated_amount: toVND(bAmount)
        })
      });
      if (res.ok) {
        setShowAddBudget(false);
        setBName('');
        setBAmount('');
        fetchProjectDetail(selectedProjectId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteBudget = async (budgetId) => {
    if (!window.confirm('Xóa hạng mục ngân sách này?')) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}/budgets/${budgetId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) fetchProjectDetail(selectedProjectId);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddTx = async (e) => {
    e.preventDefault();
    if (!txAmount || Number(txAmount) <= 0 || !txDesc.trim() || !selectedProjectId) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}/transactions`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type: txType,
          budget_id: txType === 'expense' && txBudgetId ? Number(txBudgetId) : null,
          amount: toVND(txAmount),
          date: txDate,
          description: txDesc.trim(),
          status: txStatus
        })
      });
      if (res.ok) {
        setShowAddTx(false);
        setTxAmount('');
        setTxDesc('');
        fetchProjectDetail(selectedProjectId);
        fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleTxStatus = async (tx) => {
    const nextStatus = tx.status === 'approved' ? 'pending' : 'approved';
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}/transactions/${tx.id}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        fetchProjectDetail(selectedProjectId);
        fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteTx = async (txId) => {
    if (!window.confirm('Xóa giao dịch dự án này?')) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedProjectId}/transactions/${txId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        fetchProjectDetail(selectedProjectId);
        fetchProjects();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const chartData = detail
    ? detail.budgets.map((b) => ({
        name: b.category_name,
        'Ngân sách': b.allocated_amount,
        'Thực chi': b.spent_amount
      }))
    : [];

  return (
    <div className="animate-fade-in-up" style={{ paddingBottom: '40px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thanh chọn Dự án */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: 'var(--text-dark)' }}>
            <Briefcase size={20} color="var(--accent-blue)" />
            <span>{language === 'vi' ? 'Dự án:' : 'Projects:'}</span>
          </div>
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedProjectId(p.id)}
              style={{
                padding: '8px 16px', borderRadius: '12px', cursor: 'pointer', fontWeight: 600,
                border: selectedProjectId === p.id ? 'none' : '1px solid var(--input-border)',
                background: selectedProjectId === p.id ? 'var(--gradient-savings)' : 'var(--input-bg)',
                color: selectedProjectId === p.id ? 'white' : 'var(--text-dark)',
                display: 'flex', alignItems: 'center', gap: '8px'
              }}
            >
              <span>{p.name}</span>
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowCreateProject(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            background: 'var(--accent-blue)', color: 'white',
            padding: '10px 18px', borderRadius: '12px', fontWeight: 600, border: 'none', cursor: 'pointer'
          }}
        >
          <Plus size={18} /> Tạo dự án mới
        </button>
      </div>

      {!detail ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-light)' }}>
          <Briefcase size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
          <p>{loading ? 'Đang tải dữ liệu dự án...' : 'Chưa có dự án nào. Hãy tạo dự án để quản lý ngân sách, chi phí và lợi nhuận!'}</p>
        </div>
      ) : (
        <>
          {/* Header chi tiết Dự án */}
          <div className="glass-card" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  {detail.project.name}
                </h2>
                <select
                  value={detail.project.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  style={{
                    padding: '4px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, border: 'none', cursor: 'pointer',
                    background: STATUS_MAP[detail.project.status]?.bg || 'var(--input-bg)',
                    color: STATUS_MAP[detail.project.status]?.color || 'var(--text-dark)'
                  }}
                >
                  <option value="planning">Lên kế hoạch</option>
                  <option value="active">Đang thực hiện</option>
                  <option value="completed">Hoàn thành</option>
                  <option value="paused">Tạm dừng</option>
                </select>
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--text-light)', marginTop: '4px' }}>
                {detail.project.client_name ? `Khách hàng: ${detail.project.client_name}` : ''}
                {detail.project.client_name && detail.project.description ? ' • ' : ''}
                {detail.project.description}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setShowAddBudget(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)', color: 'var(--text-dark)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <FolderPlus size={17} /> Thêm hạng mục ngân sách
              </button>
              <button
                onClick={() => setShowAddTx(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: 'none',
                  background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <Receipt size={17} /> Ghi nhận thu / chi dự án
              </button>
              <button
                onClick={() => handleDeleteProject(detail.project.id)}
                title="Xóa dự án"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '10px 12px',
                  borderRadius: '12px', border: '1px solid rgba(244,63,94,0.3)',
                  background: 'rgba(244,63,94,0.08)', color: '#f43f5e', cursor: 'pointer'
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>

          {/* 4 Thẻ KPI Tài chính Dự án */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Target size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Ngân sách & Giải ngân</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                  {formatCurrency(detail.project.total_budget, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: detail.summary.burnRate > 90 ? '#f43f5e' : '#3b82f6', fontWeight: 600 }}>
                  Đã giải ngân: {detail.summary.burnRate}%
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #10b981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <TrendingUp size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Tổng Thu thực tế</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: '#10b981' }}>
                  {formatCurrency(detail.summary.totalIncome, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                  Kỳ vọng: {formatCurrency(detail.project.expected_revenue, currency, language)}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #f43f5e, #e11d48)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <TrendingDown size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Tổng Chi phí đã duyệt</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: '#f43f5e' }}>
                  {formatCurrency(detail.summary.totalExpense, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                  Chờ duyệt: {formatCurrency(detail.summary.pendingExpense, currency, language)}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <DollarSign size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Lợi nhuận ròng & ROI</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: detail.summary.netProfit >= 0 ? '#10b981' : '#f43f5e' }}>
                  {formatCurrency(detail.summary.netProfit, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 600 }}>
                  Biên LN: {detail.summary.profitMargin}% • ROI: {detail.summary.roi}%
                </div>
              </div>
            </div>
          </div>

          {/* 2 Cột: Hạng mục ngân sách & Biểu đồ đối chiếu */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
            {/* Danh sách hạng mục ngân sách */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
                Phân bổ & Tiến độ Ngân sách Hạng mục
              </h3>
              {detail.budgets.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-light)' }}>
                  Chưa có hạng mục ngân sách nào. Hãy thêm hạng mục để kiểm soát chi phí!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {detail.budgets.map((b) => {
                    const pct = Math.min(b.utilization_rate, 100);
                    const isOver = b.utilization_rate > 100;
                    const isWarn = b.utilization_rate >= 80 && b.utilization_rate <= 100;
                    const barColor = isOver ? '#f43f5e' : isWarn ? '#f59e0b' : (b.color || '#3b82f6');

                    return (
                      <div key={b.id} style={{ padding: '14px', borderRadius: '14px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: b.color || '#3b82f6' }} />
                            <span>{b.category_name}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: isOver ? '#f43f5e' : 'var(--text-dark)' }}>
                              {b.utilization_rate}%
                            </span>
                            <button
                              onClick={() => handleDeleteBudget(b.id)}
                              style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div style={{ width: '100%', height: '8px', background: 'var(--input-border)', borderRadius: '99px', overflow: 'hidden', marginBottom: '8px' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: barColor, borderRadius: '99px', transition: 'width 0.3s ease' }} />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                          <span>Đã chi: {formatCurrency(b.spent_amount, currency, language)}</span>
                          <span>Hạn mức: {formatCurrency(b.allocated_amount, currency, language)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Biểu đồ BarChart */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
                Biểu đồ Ngân sách vs Thực chi
              </h3>
              {chartData.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 16px', color: 'var(--text-light)' }}>
                  Thêm hạng mục ngân sách để hiển thị biểu đồ đối chiếu.
                </div>
              ) : (
                <div style={{ width: '100%', height: '290px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000000)}M`} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency, language)} />
                      <Legend />
                      <Bar dataKey="Ngân sách" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Thực chi" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Bảng Dòng tiền Thu/Chi Dự án */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
              Nhật ký Dòng tiền Dự án
            </h3>
            {detail.transactions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-light)' }}>Chưa có giao dịch nào trong dự án này.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--input-border)', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                      <th style={{ padding: '12px' }}>Ngày</th>
                      <th style={{ padding: '12px' }}>Loại</th>
                      <th style={{ padding: '12px' }}>Hạng mục</th>
                      <th style={{ padding: '12px' }}>Mô tả</th>
                      <th style={{ padding: '12px' }}>Trạng thái</th>
                      <th style={{ padding: '12px', textAlign: 'right' }}>Số tiền</th>
                      <th style={{ padding: '12px', textAlign: 'center' }}>Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.transactions.map((tx) => (
                      <tr key={tx.id} style={{ borderBottom: '1px solid var(--input-border)' }}>
                        <td style={{ padding: '12px', fontSize: '0.9rem' }}>
                          {new Date(tx.date).toLocaleDateString('vi-VN')}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600,
                            background: tx.type === 'income' ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)',
                            color: tx.type === 'income' ? '#10b981' : '#f43f5e'
                          }}>
                            {tx.type === 'income' ? 'Thu dự án' : 'Chi phí'}
                          </span>
                        </td>
                        <td style={{ padding: '12px', color: 'var(--text-light)' }}>
                          {tx.budget_category_name || '—'}
                        </td>
                        <td style={{ padding: '12px', fontWeight: 500 }}>{tx.description}</td>
                        <td style={{ padding: '12px' }}>
                          <button
                            onClick={() => handleToggleTxStatus(tx)}
                            title="Bấm để chuyển đổi trạng thái duyệt"
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600,
                              border: 'none', cursor: 'pointer',
                              background: tx.status === 'approved' ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                              color: tx.status === 'approved' ? '#10b981' : '#f59e0b'
                            }}
                          >
                            {tx.status === 'approved' ? <CheckCircle size={13} /> : <Clock size={13} />}
                            {tx.status === 'approved' ? 'Đã duyệt' : 'Chờ duyệt'}
                          </button>
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: tx.type === 'income' ? '#10b981' : '#f43f5e' }}>
                          {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount, currency, language)}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <button
                            onClick={() => handleDeleteTx(tx.id)}
                            style={{ background: 'transparent', border: 'none', color: '#f43f5e', cursor: 'pointer' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Tạo Dự án Mới */}
      {showCreateProject && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '480px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Khởi tạo dự án tài chính</h3>
              <button onClick={() => setShowCreateProject(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Tên dự án *</label>
                <input
                  type="text" required value={pName} onChange={(e) => setPName(e.target.value)}
                  placeholder="VD: Xây dựng App Bán Hàng, Sự kiện TechDay..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Khách hàng / Chủ đầu tư</label>
                  <input
                    type="text" value={pClient} onChange={(e) => setPClient(e.target.value)}
                    placeholder="Tên khách hàng..."
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Trạng thái</label>
                  <select
                    value={pStatus} onChange={(e) => setPStatus(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    <option value="planning">Lên kế hoạch</option>
                    <option value="active">Đang thực hiện</option>
                    <option value="completed">Hoàn thành</option>
                    <option value="paused">Tạm dừng</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Tổng ngân sách ({currency})</label>
                  <input
                    type="number" min="0" value={pBudget} onChange={(e) => setPBudget(e.target.value)}
                    placeholder="VD: 50000000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Doanh thu dự kiến ({currency})</label>
                  <input
                    type="number" min="0" value={pRevenue} onChange={(e) => setPRevenue(e.target.value)}
                    placeholder="VD: 90000000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Mô tả</label>
                <input
                  type="text" value={pDesc} onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Phạm vi công việc..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowCreateProject(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Tạo dự án</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Hạng Mục Ngân Sách */}
      {showAddBudget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Thêm hạng mục ngân sách</h3>
              <button onClick={() => setShowAddBudget(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddBudget} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Tên hạng mục *</label>
                <input
                  type="text" required value={bName} onChange={(e) => setBName(e.target.value)}
                  placeholder="VD: Nhân sự, Server, Marketing..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Ngân sách phân bổ ({currency}) *</label>
                <input
                  type="number" min="1" required value={bAmount} onChange={(e) => setBAmount(e.target.value)}
                  placeholder="VD: 15000000"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddBudget(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Lưu hạng mục</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Giao Dịch Dự Án */}
      {showAddTx && detail && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '460px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Ghi nhận thu / chi dự án</h3>
              <button onClick={() => setShowAddTx(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddTx} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setTxType('expense')}
                  style={{
                    padding: '10px', borderRadius: '10px', fontWeight: 600, cursor: 'pointer',
                    border: txType === 'expense' ? 'none' : '1px solid var(--input-border)',
                    background: txType === 'expense' ? '#f43f5e' : 'var(--input-bg)',
                    color: txType === 'expense' ? 'white' : 'var(--text-dark)'
                  }}
                >
                  Chi phí dự án
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('income')}
                  style={{
                    padding: '10px', borderRadius: '10px', fontWeight: 600, cursor: 'pointer',
                    border: txType === 'income' ? 'none' : '1px solid var(--input-border)',
                    background: txType === 'income' ? '#10b981' : 'var(--input-bg)',
                    color: txType === 'income' ? 'white' : 'var(--text-dark)'
                  }}
                >
                  Thu / Thanh toán
                </button>
              </div>

              {txType === 'expense' && (
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Thuộc hạng mục ngân sách</label>
                  <select
                    value={txBudgetId}
                    onChange={(e) => setTxBudgetId(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    <option value="">-- Không gắn hạng mục --</option>
                    {detail.budgets.map((b) => (
                      <option key={b.id} value={b.id}>{b.category_name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Số tiền ({currency}) *</label>
                  <input
                    type="number" min="1" required value={txAmount} onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="VD: 5000000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Ngày *</label>
                  <input
                    type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Mô tả *</label>
                <input
                  type="text" required value={txDesc} onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="VD: Thanh toán đợt 1, Mua bản quyền phần mềm..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Trạng thái phê duyệt</label>
                <select
                  value={txStatus}
                  onChange={(e) => setTxStatus(e.target.value)}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                >
                  <option value="approved">Đã duyệt (tính vào sổ sách ngay)</option>
                  <option value="pending">Chờ duyệt</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddTx(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Lưu giao dịch</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectFinance;
