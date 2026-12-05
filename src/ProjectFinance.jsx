import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  Plus,
  Trash2,
  Pencil,
  TrendingUp,
  TrendingDown,
  Wallet,
  Target,
  FolderPlus,
  Receipt,
  Calendar,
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
import MoneyInput from './MoneyInput';
import { apiUrl } from './apiConfig';

const API_BASE = apiUrl('/projects');

const STATUS_MAP = {
  planning: { vi: 'Đang lên kế hoạch', en: 'Planning', color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
  active: { vi: 'Đang thực hiện', en: 'In Progress', color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
  completed: { vi: 'Đã hoàn thành', en: 'Completed', color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
  paused: { vi: 'Tạm dừng', en: 'Paused', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' }
};

const PERSONAL_PROJECT_TYPES = [
  'Cá nhân & Đời sống',
  'Mua sắm / Sửa sang nhà cửa',
  'Học tập & Phát triển bản thân',
  'Du lịch / Sự kiện cá nhân',
  'Freelance / Kiếm thêm',
  'Kinh doanh nhỏ'
];

const ProjectFinance = ({ language = 'vi', currency = 'VND' }) => {
  const isVi = language === 'vi';
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  // Modals
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [showAddBudget, setShowAddBudget] = useState(false);
  const [showAddTx, setShowAddTx] = useState(false);

  // Form Tạo / Sửa dự án cá nhân
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState(PERSONAL_PROJECT_TYPES[0]);
  const [pDesc, setPDesc] = useState('');
  const [pBudget, setPBudget] = useState('');
  const [pRevenue, setPRevenue] = useState('');
  const [pStatus, setPStatus] = useState('active');
  const [pStartDate, setPStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [pEndDate, setPEndDate] = useState('');

  // Form Hạng mục ngân sách
  const [bName, setBName] = useState('');
  const [bAmount, setBAmount] = useState('');

  // Form Giao dịch dự án
  const [txType, setTxType] = useState('expense');
  const [txBudgetId, setTxBudgetId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txDesc, setTxDesc] = useState('');

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  });

  const toVND = (val) => (currency === 'USD' ? Number(val) * 26000 : Number(val));
  const fromVND = (val) => (currency === 'USD' ? Math.round((Number(val) / 26000) * 100) / 100 : Number(val));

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

  const openCreateModal = () => {
    setEditingProjectId(null);
    setPName('');
    setPCategory(PERSONAL_PROJECT_TYPES[0]);
    setPDesc('');
    setPBudget('');
    setPRevenue('');
    setPStatus('active');
    setPStartDate(new Date().toISOString().split('T')[0]);
    setPEndDate('');
    setShowProjectModal(true);
  };

  const openEditModal = () => {
    if (!detail?.project) return;
    const pr = detail.project;
    setEditingProjectId(pr.id);
    setPName(pr.name || '');
    setPCategory(pr.client_name || PERSONAL_PROJECT_TYPES[0]);
    setPDesc(pr.description || '');
    setPBudget(pr.total_budget ? String(fromVND(pr.total_budget)) : '');
    setPRevenue(pr.expected_revenue ? String(fromVND(pr.expected_revenue)) : '');
    setPStatus(pr.status || 'active');
    setPStartDate(pr.start_date ? String(pr.start_date).substring(0, 10) : '');
    setPEndDate(pr.end_date ? String(pr.end_date).substring(0, 10) : '');
    setShowProjectModal(true);
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    if (!pName.trim()) return;

    const payload = {
      name: pName.trim(),
      client_name: pCategory.trim(),
      description: pDesc.trim(),
      status: pStatus,
      total_budget: pBudget ? toVND(pBudget) : 0,
      expected_revenue: pRevenue ? toVND(pRevenue) : 0,
      start_date: pStartDate || null,
      end_date: pEndDate || null
    };

    try {
      const url = editingProjectId ? `${API_BASE}/${editingProjectId}` : API_BASE;
      const method = editingProjectId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        setShowProjectModal(false);
        await fetchProjects();
        if (editingProjectId) {
          fetchProjectDetail(editingProjectId);
        } else if (data.projectId) {
          setSelectedProjectId(data.projectId);
        }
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
    const msg = isVi
      ? 'Xóa dự án cá nhân này cùng toàn bộ hạng mục ngân sách và lịch sử thu chi?'
      : 'Delete this personal project and all its budgets & transactions?';
    if (!window.confirm(msg)) return;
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
    if (!window.confirm(isVi ? 'Xóa hạng mục ngân sách này?' : 'Delete this budget item?')) return;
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
          status: 'approved'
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

  const handleDeleteTx = async (txId) => {
    if (!window.confirm(isVi ? 'Xóa khoản thu/chi này khỏi dự án?' : 'Delete this project transaction?')) return;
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
        [isVi ? 'Dự kiến' : 'Budget']: b.allocated_amount,
        [isVi ? 'Đã chi' : 'Spent']: b.spent_amount
      }))
    : [];

  const hasRevenueFlow = detail && (detail.project.expected_revenue > 0 || detail.summary.totalIncome > 0);

  return (
    <div className="animate-fade-in-up" style={{ paddingBottom: '40px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thanh chọn Dự án cá nhân */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: 'var(--text-dark)' }}>
            <Briefcase size={20} color="var(--accent-blue)" />
            <span>{isVi ? 'Dự án cá nhân:' : 'Personal Projects:'}</span>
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
          onClick={openCreateModal}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            background: 'var(--accent-blue)', color: 'white',
            padding: '10px 18px', borderRadius: '12px', fontWeight: 600, border: 'none', cursor: 'pointer'
          }}
        >
          <Plus size={18} /> {isVi ? 'Tạo dự án mới' : 'New Project'}
        </button>
      </div>

      {!detail ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-light)' }}>
          <Briefcase size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
          <p>
            {loading
              ? (isVi ? 'Đang tải dữ liệu dự án...' : 'Loading project...')
              : (isVi
                  ? 'Bạn chưa có dự án cá nhân nào. Hãy tạo dự án (VD: Sửa phòng, Du lịch, Làm Freelance...) để kiểm soát ngân sách!'
                  : 'No personal projects yet. Create one to track your budget and cashflow!')}
          </p>
        </div>
      ) : (
        <>
          {/* Header chi tiết Dự án Cá nhân */}
          <div className="glass-card" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  {detail.project.name}
                </h2>
                {detail.project.client_name && (
                  <span style={{ padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600, background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-light)' }}>
                    {detail.project.client_name}
                  </span>
                )}
                <select
                  value={detail.project.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  style={{
                    padding: '4px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, border: 'none', cursor: 'pointer',
                    background: STATUS_MAP[detail.project.status]?.bg || 'var(--input-bg)',
                    color: STATUS_MAP[detail.project.status]?.color || 'var(--text-dark)'
                  }}
                >
                  <option value="planning">{isVi ? STATUS_MAP.planning.vi : STATUS_MAP.planning.en}</option>
                  <option value="active">{isVi ? STATUS_MAP.active.vi : STATUS_MAP.active.en}</option>
                  <option value="completed">{isVi ? STATUS_MAP.completed.vi : STATUS_MAP.completed.en}</option>
                  <option value="paused">{isVi ? STATUS_MAP.paused.vi : STATUS_MAP.paused.en}</option>
                </select>
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--text-light)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {detail.project.description && <span>{detail.project.description}</span>}
                {(detail.project.start_date || detail.project.end_date) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem' }}>
                    <Calendar size={14} />
                    {detail.project.start_date ? new Date(detail.project.start_date).toLocaleDateString('vi-VN') : '...'}
                    {' → '}
                    {detail.project.end_date ? new Date(detail.project.end_date).toLocaleDateString('vi-VN') : (isVi ? 'Chưa định ngày xong' : 'Ongoing')}
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setShowAddBudget(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 14px',
                  borderRadius: '12px', border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)', color: 'var(--text-dark)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <FolderPlus size={17} /> {isVi ? 'Thêm hạng mục chi' : 'Add Budget Item'}
              </button>
              <button
                onClick={() => setShowAddTx(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: 'none',
                  background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <Receipt size={17} /> {isVi ? 'Ghi nhận thu / chi' : 'Add Income / Expense'}
              </button>
              <button
                onClick={openEditModal}
                title={isVi ? 'Chỉnh sửa thông tin dự án' : 'Edit project'}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '10px 12px',
                  borderRadius: '12px', border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)', color: 'var(--text-dark)', cursor: 'pointer'
                }}
              >
                <Pencil size={17} />
              </button>
              <button
                onClick={() => handleDeleteProject(detail.project.id)}
                title={isVi ? 'Xóa dự án' : 'Delete project'}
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

          {/* 4 Thẻ KPI Tài chính Dự án Cá nhân */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Target size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Ngân sách dự kiến' : 'Planned Budget'}</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                  {formatCurrency(detail.project.total_budget, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: detail.summary.remainingBudget < 0 ? '#f43f5e' : '#10b981', fontWeight: 600 }}>
                  {detail.summary.remainingBudget >= 0
                    ? `${isVi ? 'Còn lại:' : 'Remaining:'} ${formatCurrency(detail.summary.remainingBudget, currency, language)}`
                    : `${isVi ? 'Vượt ngân sách:' : 'Over budget:'} ${formatCurrency(Math.abs(detail.summary.remainingBudget), currency, language)}`}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #f43f5e, #e11d48)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <TrendingDown size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Đã chi thực tế' : 'Total Spent'}</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: '#f43f5e' }}>
                  {formatCurrency(detail.summary.totalExpense, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: detail.summary.burnRate > 100 ? '#f43f5e' : '#3b82f6', fontWeight: 600 }}>
                  {isVi ? 'Đã dùng:' : 'Used:'} {detail.summary.burnRate}% {isVi ? 'ngân sách' : 'of budget'}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #10b981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <TrendingUp size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Đã thu về' : 'Total Received'}</div>
                <div style={{ fontSize: '1.28rem', fontWeight: 800, color: '#10b981' }}>
                  {formatCurrency(detail.summary.totalIncome, currency, language)}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                  {detail.project.expected_revenue > 0
                    ? `${isVi ? 'Mục tiêu thu:' : 'Target:'} ${formatCurrency(detail.project.expected_revenue, currency, language)}`
                    : (isVi ? 'Dự án thuần chi tiêu' : 'Expense-only project')}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Wallet size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>
                  {hasRevenueFlow
                    ? (isVi ? 'Chênh lệch (Thu - Chi)' : 'Net Balance (In - Out)')
                    : (isVi ? 'Mức kiểm soát ngân sách' : 'Budget Control')}
                </div>
                <div style={{
                  fontSize: '1.28rem',
                  fontWeight: 800,
                  color: hasRevenueFlow
                    ? (detail.summary.netProfit >= 0 ? '#10b981' : '#f43f5e')
                    : (detail.summary.remainingBudget >= 0 ? '#10b981' : '#f43f5e')
                }}>
                  {hasRevenueFlow
                    ? `${detail.summary.netProfit >= 0 ? '+' : ''}${formatCurrency(detail.summary.netProfit, currency, language)}`
                    : (detail.summary.remainingBudget >= 0
                        ? (isVi ? 'Trong hạn mức' : 'On Budget')
                        : (isVi ? 'Vượt hạn mức' : 'Over Budget'))}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 600 }}>
                  {hasRevenueFlow
                    ? (detail.summary.netProfit >= 0
                        ? `${isVi ? 'Đang có lãi' : 'Profit'} • ROI: ${detail.summary.roi}%`
                        : (isVi ? 'Chi đang vượt thu' : 'Spending exceeds income'))
                    : `${detail.transactions.length} ${isVi ? 'giao dịch đã ghi nhận' : 'transactions recorded'}`}
                </div>
              </div>
            </div>
          </div>

          {/* 2 Cột: Hạng mục ngân sách & Biểu đồ đối chiếu */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '24px' }}>
            {/* Danh sách hạng mục chi tiêu */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
                {isVi ? 'Hạng mục dự trù & Thực chi' : 'Budget Breakdown & Progress'}
              </h3>
              {detail.budgets.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-light)' }}>
                  {isVi ? 'Chưa có hạng mục nào. Hãy chia nhỏ ngân sách để dễ kiểm soát chi tiêu!' : 'No budget items yet. Break down your budget to track spending!'}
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
                          <span>{isVi ? 'Đã chi:' : 'Spent:'} {formatCurrency(b.spent_amount, currency, language)}</span>
                          <span>{isVi ? 'Dự kiến:' : 'Budget:'} {formatCurrency(b.allocated_amount, currency, language)}</span>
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
                {isVi ? 'So sánh Dự kiến vs Đã chi' : 'Planned vs Actual Spending'}
              </h3>
              {chartData.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 16px', color: 'var(--text-light)' }}>
                  {isVi ? 'Thêm hạng mục dự trù để hiển thị biểu đồ đối chiếu.' : 'Add budget items to view comparison chart.'}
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
                      <Bar dataKey={isVi ? 'Dự kiến' : 'Budget'} fill="#3b82f6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey={isVi ? 'Đã chi' : 'Spent'} fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Bảng Nhật ký Thu/Chi Dự án */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
              {isVi ? 'Lịch sử thu chi của dự án' : 'Project Income & Expense History'}
            </h3>
            {detail.transactions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-light)' }}>
                {isVi ? 'Chưa có khoản thu/chi nào trong dự án này.' : 'No transactions recorded for this project yet.'}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--input-border)', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                      <th style={{ padding: '12px' }}>{isVi ? 'Ngày' : 'Date'}</th>
                      <th style={{ padding: '12px' }}>{isVi ? 'Loại' : 'Type'}</th>
                      <th style={{ padding: '12px' }}>{isVi ? 'Hạng mục' : 'Budget Item'}</th>
                      <th style={{ padding: '12px' }}>{isVi ? 'Chi tiết' : 'Details'}</th>
                      <th style={{ padding: '12px', textAlign: 'right' }}>{isVi ? 'Số tiền' : 'Amount'}</th>
                      <th style={{ padding: '12px', textAlign: 'center' }}>{isVi ? 'Xóa' : 'Delete'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.transactions.map((tx) => (
                      <tr key={tx.id} style={{ borderBottom: '1px solid var(--input-border)' }}>
                        <td style={{ padding: '12px', fontSize: '0.9rem' }}>
                          {new Date(tx.date).toLocaleDateString(isVi ? 'vi-VN' : 'en-US')}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600,
                            background: tx.type === 'income' ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)',
                            color: tx.type === 'income' ? '#10b981' : '#f43f5e'
                          }}>
                            {tx.type === 'income' ? (isVi ? 'Thu' : 'Income') : (isVi ? 'Chi' : 'Expense')}
                          </span>
                        </td>
                        <td style={{ padding: '12px', color: 'var(--text-light)' }}>
                          {tx.budget_category_name || '—'}
                        </td>
                        <td style={{ padding: '12px', fontWeight: 500 }}>{tx.description}</td>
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

      {/* Modal Tạo / Chỉnh sửa Dự án Cá nhân */}
      {showProjectModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                {editingProjectId
                  ? (isVi ? 'Chỉnh sửa dự án cá nhân' : 'Edit Personal Project')
                  : (isVi ? 'Tạo dự án cá nhân mới' : 'Create Personal Project')}
              </h3>
              <button onClick={() => setShowProjectModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveProject} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                  {isVi ? 'Tên dự án *' : 'Project Name *'}
                </label>
                <input
                  type="text" required value={pName} onChange={(e) => setPName(e.target.value)}
                  placeholder={isVi ? 'VD: Setup góc làm việc, Du lịch Nhật Bản, Làm web freelance...' : 'e.g. Home Office Setup, Japan Trip...'}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Loại dự án' : 'Project Type'}
                  </label>
                  <select
                    value={pCategory} onChange={(e) => setPCategory(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    {PERSONAL_PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Trạng thái' : 'Status'}
                  </label>
                  <select
                    value={pStatus} onChange={(e) => setPStatus(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    <option value="planning">{isVi ? STATUS_MAP.planning.vi : STATUS_MAP.planning.en}</option>
                    <option value="active">{isVi ? STATUS_MAP.active.vi : STATUS_MAP.active.en}</option>
                    <option value="completed">{isVi ? STATUS_MAP.completed.vi : STATUS_MAP.completed.en}</option>
                    <option value="paused">{isVi ? STATUS_MAP.paused.vi : STATUS_MAP.paused.en}</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? `Ngân sách dự kiến (${currency})` : `Planned Budget (${currency})`}
                  </label>
                  <MoneyInput
                    allowDecimal={currency === 'USD'}
                    value={pBudget}
                    onChange={setPBudget}
                    placeholder="VD: 15 000 000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? `Mục tiêu thu (nếu có) (${currency})` : `Expected Income (${currency})`}
                  </label>
                  <MoneyInput
                    allowDecimal={currency === 'USD'}
                    value={pRevenue}
                    onChange={setPRevenue}
                    placeholder={isVi ? 'Để 0 nếu chỉ chi tiêu' : '0 if expense-only'}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Ngày bắt đầu' : 'Start Date'}
                  </label>
                  <input
                    type="date" value={pStartDate} onChange={(e) => setPStartDate(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Ngày dự kiến xong' : 'Target End Date'}
                  </label>
                  <input
                    type="date" value={pEndDate} onChange={(e) => setPEndDate(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                  {isVi ? 'Ghi chú / Mục tiêu' : 'Notes / Goal'}
                </label>
                <input
                  type="text" value={pDesc} onChange={(e) => setPDesc(e.target.value)}
                  placeholder={isVi ? 'Mục tiêu cụ thể của dự án...' : 'Project goal or notes...'}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowProjectModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                  {editingProjectId ? (isVi ? 'Lưu thay đổi' : 'Save Changes') : (isVi ? 'Tạo dự án' : 'Create Project')}
                </button>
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
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{isVi ? 'Thêm hạng mục chi dự kiến' : 'Add Budget Item'}</h3>
              <button onClick={() => setShowAddBudget(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddBudget} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                  {isVi ? 'Tên hạng mục *' : 'Item Name *'}
                </label>
                <input
                  type="text" required value={bName} onChange={(e) => setBName(e.target.value)}
                  placeholder={isVi ? 'VD: Vé máy bay, Bàn ghế, Hosting...' : 'e.g. Flight tickets, Desk, Hosting...'}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                  {isVi ? `Số tiền dự trù (${currency}) *` : `Allocated Amount (${currency}) *`}
                </label>
                <MoneyInput
                  required
                  allowDecimal={currency === 'USD'}
                  value={bAmount}
                  onChange={setBAmount}
                  placeholder="VD: 5 000 000"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddBudget(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                  {isVi ? 'Lưu hạng mục' : 'Save Item'}
                </button>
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
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{isVi ? 'Ghi nhận thu / chi dự án' : 'Add Project Transaction'}</h3>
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
                  {isVi ? 'Khoản chi' : 'Expense'}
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
                  {isVi ? 'Khoản thu' : 'Income'}
                </button>
              </div>

              {txType === 'expense' && (
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Thuộc hạng mục dự trù' : 'Budget Item'}
                  </label>
                  <select
                    value={txBudgetId}
                    onChange={(e) => setTxBudgetId(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    <option value="">{isVi ? '-- Không gắn hạng mục --' : '-- None --'}</option>
                    {detail.budgets.map((b) => (
                      <option key={b.id} value={b.id}>{b.category_name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? `Số tiền (${currency}) *` : `Amount (${currency}) *`}
                  </label>
                  <MoneyInput
                    required
                    allowDecimal={currency === 'USD'}
                    value={txAmount}
                    onChange={setTxAmount}
                    placeholder="VD: 1 500 000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {isVi ? 'Ngày *' : 'Date *'}
                  </label>
                  <input
                    type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                  {isVi ? 'Chi tiết *' : 'Description *'}
                </label>
                <input
                  type="text" required value={txDesc} onChange={(e) => setTxDesc(e.target.value)}
                  placeholder={isVi ? 'VD: Mua bàn làm việc, Nhận tiền cọc làm web...' : 'e.g. Bought desk, Received deposit...'}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddTx(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer' }}>
                  {isVi ? 'Lưu giao dịch' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectFinance;
