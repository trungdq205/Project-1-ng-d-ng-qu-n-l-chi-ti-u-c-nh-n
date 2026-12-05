import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Wallet,
  Landmark,
  Smartphone,
  CreditCard,
  PiggyBank,
  Plus,
  ArrowLeftRight,
  SlidersHorizontal,
  Trash2,
  Pencil,
  AlertTriangle,
  CheckCircle2,
  Repeat,
  Play,
  Pause,
  ShieldAlert,
  X
} from 'lucide-react';
import { formatCurrency, getTranslation } from './utils';
import { getExpenseColor } from './colors';
import MoneyInput from './MoneyInput';
import { apiUrl } from './apiConfig';

const WALLET_TYPES = [
  { value: 'cash', vi: 'Tiền mặt', en: 'Cash', icon: Wallet, color: '#10b981' },
  { value: 'bank', vi: 'Tài khoản Ngân hàng', en: 'Bank Account', icon: Landmark, color: '#3b82f6' },
  { value: 'e_wallet', vi: 'Ví điện tử', en: 'E-Wallet', icon: Smartphone, color: '#ec4899' },
  { value: 'credit', vi: 'Thẻ tín dụng', en: 'Credit Card', icon: CreditCard, color: '#8b5cf6' },
  { value: 'savings', vi: 'Tiết kiệm / Tích lũy', en: 'Savings', icon: PiggyBank, color: '#f59e0b' }
];

const FREQUENCY_MAP = {
  daily: { vi: 'Hàng ngày', en: 'Daily' },
  weekly: { vi: 'Hàng tuần', en: 'Weekly' },
  monthly: { vi: 'Hàng tháng', en: 'Monthly' },
  yearly: { vi: 'Hàng năm', en: 'Yearly' }
};

const WalletsAndBudgets = ({
  selectedMonth,
  onDataChanged,
  monthlyBudgetLimit = 10000000,
  setMonthlyBudgetLimit,
  savingsTargetRate = 20,
  setSavingsTargetRate,
  language = 'vi',
  currency = 'VND'
}) => {
  const isVi = language === 'vi';
  const [wallets, setWallets] = useState([]);
  const [summary, setSummary] = useState({
    liquidCash: 0,
    savingsTotal: 0,
    totalDebt: 0,
    totalCreditLimit: 0,
    creditUtilization: 0,
    netWorth: 0
  });
  const [budgets, setBudgets] = useState([]);
  const [recurringList, setRecurringList] = useState([]);
  const [categories, setCategories] = useState([]);

  // Modals
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [editingWallet, setEditingWallet] = useState(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [reconcileTarget, setReconcileTarget] = useState(null);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showRecurringModal, setShowRecurringModal] = useState(false);

  // Wallet Form
  const [wName, setWName] = useState('');
  const [wType, setWType] = useState('bank');
  const [wBalance, setWBalance] = useState('');
  const [wCreditLimit, setWCreditLimit] = useState('');
  const [wStatementDay, setWStatementDay] = useState('20');
  const [wDueDay, setWDueDay] = useState('5');

  // Transfer Form
  const [tSourceId, setTSourceId] = useState('');
  const [tDestId, setTDestId] = useState('');
  const [tAmount, setTAmount] = useState('');
  const [tFee, setTFee] = useState('');
  const [tDate, setTDate] = useState(new Date().toISOString().split('T')[0]);
  const [tDesc, setTDesc] = useState('');

  // Reconcile Form
  const [rActualBalance, setRActualBalance] = useState('');
  const [rNote, setRNote] = useState('');

  // Budget Form
  const [bCategoryId, setBCategoryId] = useState('');
  const [bLimit, setBLimit] = useState('');
  const [bThreshold, setBThreshold] = useState('80');
  const [budgetModalError, setBudgetModalError] = useState('');
  const [prefSaveStatus, setPrefSaveStatus] = useState('');
  const prefTimerRef = useRef(null);

  // Recurring Form
  const [recWalletId, setRecWalletId] = useState('');
  const [recCategoryId, setRecCategoryId] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recFreq, setRecFreq] = useState('monthly');
  const [recNextDate, setRecNextDate] = useState(new Date().toISOString().split('T')[0]);
  const [recDesc, setRecDesc] = useState('');

  const [yearNum, monthNum] = (selectedMonth || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)
    .split('-')
    .map(Number);

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  });

  const toVND = (val) => (currency === 'USD' ? Number(val) * 26000 : Number(val));
  const fromVND = (val) => (currency === 'USD' ? Math.round((Number(val) / 26000) * 100) / 100 : Number(val));

  const fetchAll = useCallback(async () => {
    try {
      const headers = getAuthHeaders();
      const [wRes, bRes, rRes, cRes] = await Promise.all([
        fetch(apiUrl('/wallets'), { headers }),
        fetch(apiUrl(`/budgets?month=${monthNum}&year=${yearNum}`), { headers }),
        fetch(apiUrl('/recurring'), { headers }),
        fetch(apiUrl('/categories'), { headers })
      ]);

      if (wRes.ok) {
        const wData = await wRes.json();
        setWallets(wData.wallets || []);
        setSummary(wData.summary || {});
        if (wData.wallets?.length > 0) {
          setTSourceId((prev) => prev || String(wData.wallets[0].id));
          setTDestId((prev) => prev || String(wData.wallets[Math.min(1, wData.wallets.length - 1)].id));
          setRecWalletId((prev) => prev || String(wData.wallets[0].id));
        }
      }
      if (bRes.ok) setBudgets(await bRes.json());
      if (rRes.ok) setRecurringList(await rRes.json());
      if (cRes.ok) {
        const cats = await cRes.json();
        setCategories(cats);
        const firstExp = cats.find((c) => c.type === 'expense');
        if (firstExp) {
          setBCategoryId((prev) => prev || String(firstExp.id));
          setRecCategoryId((prev) => prev || String(firstExp.id));
        }
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu nguồn tiền & ngân sách:', err);
    }
  }, [monthNum, yearNum]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAll]);

  const notifyParent = () => {
    if (onDataChanged) onDataChanged();
  };

  const openCreateWallet = () => {
    setEditingWallet(null);
    setWName('');
    setWType('bank');
    setWBalance('');
    setWCreditLimit('');
    setWStatementDay('20');
    setWDueDay('5');
    setShowWalletModal(true);
  };

  const openEditWallet = (w) => {
    setEditingWallet(w);
    setWName(w.name);
    setWType(w.type);
    setWBalance(String(fromVND(w.balance)));
    setWCreditLimit(w.credit_limit ? String(fromVND(w.credit_limit)) : '');
    setWStatementDay(w.statement_day ? String(w.statement_day) : '20');
    setWDueDay(w.due_day ? String(w.due_day) : '5');
    setShowWalletModal(true);
  };

  const handleSaveWallet = async (e) => {
    e.preventDefault();
    if (!wName.trim()) return;
    const typeMeta = WALLET_TYPES.find((t) => t.value === wType) || WALLET_TYPES[0];
    const payload = {
      name: wName.trim(),
      type: wType,
      balance: wBalance ? toVND(wBalance) : 0,
      credit_limit: wType === 'credit' && wCreditLimit ? toVND(wCreditLimit) : 0,
      statement_day: wType === 'credit' ? Number(wStatementDay) || null : null,
      due_day: wType === 'credit' ? Number(wDueDay) || null : null,
      color: typeMeta.color
    };

    try {
      const url = editingWallet
        ? apiUrl(`/wallets/${editingWallet.id}`)
        : apiUrl('/wallets');
      const method = editingWallet ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: getAuthHeaders(), body: JSON.stringify(payload) });
      if (res.ok) {
        setShowWalletModal(false);
        await fetchAll();
        notifyParent();
      } else {
        const err = await res.json();
        alert(err.message || 'Lỗi lưu nguồn tiền');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteWallet = async (w) => {
    if (!window.confirm(isVi ? `Xóa nguồn tiền "${w.name}"?` : `Delete wallet "${w.name}"?`)) return;
    try {
      const res = await fetch(apiUrl(`/wallets/${w.id}`), {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok) {
        await fetchAll();
        notifyParent();
      } else {
        alert(data.message || 'Không thể xóa');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!tSourceId || !tDestId || !tAmount || Number(tAmount) <= 0) return;
    try {
      const res = await fetch(apiUrl('/wallets/transfer'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          source_wallet_id: Number(tSourceId),
          destination_wallet_id: Number(tDestId),
          amount: toVND(tAmount),
          transfer_fee: tFee ? toVND(tFee) : 0,
          date: tDate,
          description: tDesc.trim()
        })
      });
      const data = await res.json();
      if (res.ok) {
        setShowTransferModal(false);
        setTAmount('');
        setTFee('');
        setTDesc('');
        await fetchAll();
        notifyParent();
      } else {
        alert(data.message || 'Lỗi chuyển tiền');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleReconcile = async (e) => {
    e.preventDefault();
    if (!reconcileTarget || rActualBalance === '') return;
    try {
      const res = await fetch(apiUrl(`/wallets/${reconcileTarget.id}/reconcile`), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          actual_balance: toVND(rActualBalance),
          note: rNote.trim()
        })
      });
      if (res.ok) {
        setReconcileTarget(null);
        setRActualBalance('');
        setRNote('');
        await fetchAll();
        notifyParent();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const totalAllocatedBudgets = budgets.reduce((sum, b) => sum + Number(b.amount_limit || 0), 0);
  const remainingAllocatable = Math.max(0, Number(monthlyBudgetLimit || 0) - totalAllocatedBudgets);
  const isAllocatedOverMonthlyLimit = totalAllocatedBudgets > Number(monthlyBudgetLimit || 0);

  const persistPreferences = useCallback(async (nextLimit, nextRate) => {
    setPrefSaveStatus('saving');
    try {
      const res = await fetch(apiUrl('/user/financial-preferences'), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          monthly_budget_limit: Number(nextLimit),
          savings_target_rate: Number(nextRate)
        })
      });
      if (res.ok) {
        const data = await res.json();
        const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
        if (savedUser && typeof savedUser === 'object') {
          savedUser.monthlyBudgetLimit = data.monthlyBudgetLimit;
          savedUser.savingsTargetRate = data.savingsTargetRate;
          localStorage.setItem('user', JSON.stringify(savedUser));
        }
        setPrefSaveStatus('saved');
      } else {
        setPrefSaveStatus('error');
      }
    } catch (err) {
      console.error('Lỗi lưu cấu hình tài chính:', err);
      setPrefSaveStatus('error');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (prefTimerRef.current) clearTimeout(prefTimerRef.current);
    };
  }, []);

  const schedulePreferenceSave = (nextLimit, nextRate) => {
    if (prefTimerRef.current) clearTimeout(prefTimerRef.current);
    setPrefSaveStatus('saving');
    prefTimerRef.current = setTimeout(() => {
      prefTimerRef.current = null;
      persistPreferences(nextLimit, nextRate);
    }, 350);
  };

  const handleMonthlyBudgetChange = (val) => {
    const numVal = Math.max(0, Number(val) || 0);
    if (setMonthlyBudgetLimit) setMonthlyBudgetLimit(numVal);
    schedulePreferenceSave(numVal, savingsTargetRate);
  };

  const handleSavingsTargetChange = (val) => {
    const numVal = Math.max(0, Math.min(100, Number(val) || 0));
    if (setSavingsTargetRate) setSavingsTargetRate(numVal);
    schedulePreferenceSave(monthlyBudgetLimit, numVal);
  };

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    if (!bCategoryId || !bLimit || Number(bLimit) <= 0) return;

    const newLimitVND = toVND(bLimit);
    const existingForCat = budgets.find((b) => Number(b.category_id) === Number(bCategoryId));
    const otherBudgetsSum = totalAllocatedBudgets - (existingForCat ? Number(existingForCat.amount_limit || 0) : 0);
    const projectedTotal = otherBudgetsSum + newLimitVND;

    if (projectedTotal > Number(monthlyBudgetLimit || 0)) {
      const maxAllowed = Math.max(0, Number(monthlyBudgetLimit || 0) - otherBudgetsSum);
      setBudgetModalError(
        isVi
          ? `Tổng ngân sách các danh mục (${formatCurrency(projectedTotal, currency, language)}) không được vượt quá Hạn mức chi tiêu tháng (${formatCurrency(monthlyBudgetLimit, currency, language)}). Bạn chỉ có thể đặt tối đa ${formatCurrency(maxAllowed, currency, language)} cho danh mục này.`
          : `Total category budgets (${formatCurrency(projectedTotal, currency, language)}) cannot exceed Monthly Spending Limit (${formatCurrency(monthlyBudgetLimit, currency, language)}). Max allowed: ${formatCurrency(maxAllowed, currency, language)}.`
      );
      return;
    }

    setBudgetModalError('');
    try {
      const res = await fetch(apiUrl('/budgets'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          category_id: Number(bCategoryId),
          amount_limit: newLimitVND,
          month: monthNum,
          year: yearNum,
          alert_threshold: Number(bThreshold) || 80,
          monthly_budget_limit: Number(monthlyBudgetLimit || 0)
        })
      });
      if (res.ok) {
        setShowBudgetModal(false);
        setBLimit('');
        setBudgetModalError('');
        await fetchAll();
        notifyParent();
      } else {
        const err = await res.json();
        setBudgetModalError(err.message || (isVi ? 'Không thể lưu ngân sách' : 'Failed to save budget'));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteBudget = async (id) => {
    try {
      const res = await fetch(apiUrl(`/budgets/${id}`), {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        await fetchAll();
        notifyParent();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveRecurring = async (e) => {
    e.preventDefault();
    if (!recWalletId || !recCategoryId || !recAmount || Number(recAmount) <= 0) return;
    try {
      const res = await fetch(apiUrl('/recurring'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          wallet_id: Number(recWalletId),
          category_id: Number(recCategoryId),
          amount: toVND(recAmount),
          frequency: recFreq,
          next_run_date: recNextDate,
          description: recDesc.trim()
        })
      });
      if (res.ok) {
        setShowRecurringModal(false);
        setRecAmount('');
        setRecDesc('');
        await fetchAll();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRunNowRecurring = async (id) => {
    try {
      const res = await fetch(apiUrl(`/recurring/${id}/run-now`), {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        await fetchAll();
        notifyParent();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleRecurring = async (item) => {
    try {
      const res = await fetch(apiUrl(`/recurring/${item.id}/toggle`), {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ is_active: !item.is_active })
      });
      if (res.ok) await fetchAll();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRecurring = async (id) => {
    try {
      const res = await fetch(apiUrl(`/recurring/${id}`), {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) await fetchAll();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="animate-fade-in-up" style={{ paddingBottom: '40px', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* 4 Thẻ Tổng quan Tài sản Đa nguồn tiền */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
        <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #10b981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
            <Wallet size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Tài sản khả dụng' : 'Liquid Cash'}</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#10b981' }}>
              {formatCurrency(summary.liquidCash, currency, language)}
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #f59e0b, #d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
            <PiggyBank size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Tiết kiệm & Tích lũy' : 'Savings'}</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-dark)' }}>
              {formatCurrency(summary.savingsTotal, currency, language)}
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #f43f5e, #e11d48)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
            <CreditCard size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Dư nợ Thẻ tín dụng' : 'Credit Debt'}</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: summary.totalDebt > 0 ? '#f43f5e' : 'var(--text-dark)' }}>
              {formatCurrency(summary.totalDebt, currency, language)}
            </div>
            <div style={{ fontSize: '0.76rem', color: summary.creditUtilization > 50 ? '#f43f5e' : 'var(--text-light)', fontWeight: 600 }}>
              {isVi ? 'Dùng hạn mức:' : 'Utilization:'} {summary.creditUtilization}%
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
            <Landmark size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>{isVi ? 'Tổng Tài sản ròng' : 'Net Worth'}</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 800, color: summary.netWorth >= 0 ? '#3b82f6' : '#f43f5e' }}>
              {formatCurrency(summary.netWorth, currency, language)}
            </div>
          </div>
        </div>
      </div>

      {/* Khu vực Nguồn tiền (Ví / Ngân hàng / Thẻ) */}
      <div className="glass-card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-dark)' }}>
            {isVi ? 'Danh sách Nguồn tiền' : 'Wallets & Accounts'}
          </h3>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {wallets.length >= 2 && (
              <button
                onClick={() => setShowTransferModal(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)', color: 'var(--text-dark)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <ArrowLeftRight size={17} color="#8b5cf6" />
                {isVi ? 'Chuyển tiền nội bộ' : 'Internal Transfer'}
              </button>
            )}
            <button
              onClick={openCreateWallet}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                borderRadius: '12px', border: 'none',
                background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer'
              }}
            >
              <Plus size={17} /> {isVi ? 'Thêm nguồn tiền' : 'Add Wallet'}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '16px' }}>
          {wallets.map((w) => {
            const meta = WALLET_TYPES.find((t) => t.value === w.type) || WALLET_TYPES[0];
            const IconComp = meta.icon;
            const isCredit = w.type === 'credit';
            const creditPct = isCredit && Number(w.credit_limit) > 0
              ? Math.min(100, Math.round((Number(w.balance) / Number(w.credit_limit)) * 100))
              : 0;

            return (
              <div
                key={w.id}
                style={{
                  padding: '18px',
                  borderRadius: '18px',
                  background: 'var(--input-bg)',
                  border: '1px solid var(--input-border)',
                  borderTop: `4px solid ${w.color || meta.color}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: `${w.color || meta.color}20`, color: w.color || meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <IconComp size={20} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-dark)' }}>{w.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>{isVi ? meta.vi : meta.en}</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      onClick={() => {
                        setReconcileTarget(w);
                        setRActualBalance(String(fromVND(w.balance)));
                      }}
                      title={isVi ? 'Kiểm kê & điều chỉnh số dư' : 'Reconcile balance'}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '4px' }}
                    >
                      <SlidersHorizontal size={15} />
                    </button>
                    <button
                      onClick={() => openEditWallet(w)}
                      title={isVi ? 'Chỉnh sửa' : 'Edit'}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '4px' }}
                    >
                      <Pencil size={15} />
                    </button>
                    {wallets.length > 1 && (
                      <button
                        onClick={() => handleDeleteWallet(w)}
                        title={isVi ? 'Xóa' : 'Delete'}
                        style={{ background: 'transparent', border: 'none', color: '#f43f5e', cursor: 'pointer', padding: '4px' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                    {isCredit ? (isVi ? 'Dư nợ hiện tại:' : 'Outstanding:') : (isVi ? 'Số dư hiện tại:' : 'Balance:')}
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: isCredit && Number(w.balance) > 0 ? '#f43f5e' : 'var(--text-dark)' }}>
                    {formatCurrency(w.balance, currency, language)}
                  </div>
                </div>

                {isCredit && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                    <div style={{ width: '100%', height: '6px', borderRadius: '99px', background: 'var(--input-border)', overflow: 'hidden', marginBottom: '6px' }}>
                      <div style={{ width: `${creditPct}%`, height: '100%', background: creditPct > 50 ? '#f43f5e' : '#8b5cf6' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{isVi ? 'Hạn mức:' : 'Limit:'} {formatCurrency(w.credit_limit, currency, language)}</span>
                      {w.due_day && <span>{isVi ? `Hạn trả: ngày ${w.due_day}` : `Due: ${w.due_day}th`}</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Khu vực Hạn mức chi tiêu tháng & Mục tiêu tiết kiệm tháng (chuyển từ Cài đặt sang) */}
      <div className="glass-card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <ShieldAlert size={20} color="#3b82f6" />
            <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-dark)' }}>
              {isVi ? 'Hạn mức Chi tiêu & Mục tiêu Tiết kiệm Tháng' : 'Monthly Spending Limit & Savings Target'}
            </h3>
            {prefSaveStatus === 'saving' && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                {isVi ? 'Đang lưu...' : 'Saving...'}
              </span>
            )}
            {prefSaveStatus === 'saved' && (
              <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>
                {isVi ? 'Đã đồng bộ tài khoản' : 'Synced'}
              </span>
            )}
            {prefSaveStatus === 'error' && (
              <span style={{ fontSize: '0.75rem', color: '#f43f5e', fontWeight: 600 }}>
                {isVi ? 'Lỗi lưu lên máy chủ' : 'Sync failed'}
              </span>
            )}
          </div>
          {isAllocatedOverMonthlyLimit && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '99px', background: 'rgba(244,63,94,0.12)', color: '#f43f5e', fontSize: '0.8rem', fontWeight: 600 }}>
              <AlertTriangle size={14} />
              {isVi ? 'Tổng ngân sách danh mục đang vượt hạn mức tháng!' : 'Category budgets exceed monthly limit!'}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
          {/* Hạn mức chi tiêu tháng */}
          <div style={{ padding: '16px', borderRadius: '16px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-dark)' }}>
                {getTranslation('monthlyBudgetLabel', language)}
              </label>
              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#3b82f6' }}>
                {formatCurrency(monthlyBudgetLimit, currency, language)}
              </span>
            </div>
            <input
              type="range"
              min="1000000"
              max="50000000"
              step="1000000"
              value={Math.min(50000000, Math.max(1000000, Number(monthlyBudgetLimit || 10000000)))}
              onChange={(e) => handleMonthlyBudgetChange(Number(e.target.value))}
              style={{ width: '100%', cursor: 'pointer', accentColor: '#3b82f6', marginBottom: '10px' }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-light)', whiteSpace: 'nowrap' }}>
                {isVi ? 'Hoặc nhập trực tiếp:' : 'Or enter exact:'}
              </span>
              <MoneyInput
                allowDecimal={currency === 'USD'}
                value={String(fromVND(monthlyBudgetLimit))}
                onChange={(val) => handleMonthlyBudgetChange(val ? toVND(val) : 0)}
                style={{ width: '160px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--input-border)', background: 'var(--secondary-bg)', color: 'var(--text-dark)', fontWeight: 600, fontSize: '0.88rem' }}
              />
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>{getTranslation('budgetLimitHint', language)}</div>
          </div>

          {/* Mục tiêu tiết kiệm tháng */}
          <div style={{ padding: '16px', borderRadius: '16px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-dark)' }}>
                {getTranslation('monthlySavingsLabel', language)}
              </label>
              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#10b981' }}>
                {savingsTargetRate}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={savingsTargetRate}
              onChange={(e) => handleSavingsTargetChange(Number(e.target.value))}
              style={{ width: '100%', cursor: 'pointer', accentColor: '#10b981', marginBottom: '12px' }}
            />
            <div style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>{getTranslation('savingsLimitHint', language)}</div>
          </div>
        </div>
      </div>

      {/* Khu vực 2 cột: Ngân sách Tháng & Giao dịch Định kỳ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '24px' }}>
        {/* Ngân sách Chi tiêu Tháng */}
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '10px', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                {isVi ? `Ngân sách Chi tiêu (T${String(monthNum).padStart(2, '0')}/${yearNum})` : `Monthly Budgets (${monthNum}/${yearNum})`}
              </h3>
              <div style={{ fontSize: '0.8rem', color: isAllocatedOverMonthlyLimit ? '#f43f5e' : 'var(--text-light)', marginTop: '4px' }}>
                {isVi
                  ? `Đã phân bổ: ${formatCurrency(totalAllocatedBudgets, currency, language)} / ${formatCurrency(monthlyBudgetLimit, currency, language)} (Còn lại: ${formatCurrency(remainingAllocatable, currency, language)})`
                  : `Allocated: ${formatCurrency(totalAllocatedBudgets, currency, language)} / ${formatCurrency(monthlyBudgetLimit, currency, language)}`}
              </div>
            </div>
            <button
              onClick={() => { setBudgetModalError(''); setShowBudgetModal(true); }}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                borderRadius: '10px', border: 'none', background: '#10b981', color: 'white',
                fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer'
              }}
            >
              <Plus size={16} /> {isVi ? 'Đặt hạn mức' : 'Set Budget'}
            </button>
          </div>

          {budgets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-light)' }}>
              {isVi ? 'Chưa đặt hạn mức ngân sách nào cho tháng này.' : 'No category budgets set for this month.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {budgets.map((b, idx) => {
                const catColor = getExpenseColor(b.category_name, idx);
                const barColor = b.alertStatus === 'exceeded' ? '#f43f5e' : b.alertStatus === 'warning' ? '#f59e0b' : '#10b981';
                return (
                  <div key={b.id} style={{ padding: '14px', borderRadius: '14px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: catColor }} />
                        <span>{b.category_name}</span>
                        {b.alertStatus !== 'ok' ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', padding: '2px 8px', borderRadius: '99px', background: `${barColor}20`, color: barColor }}>
                            <AlertTriangle size={12} />
                            {b.alertStatus === 'exceeded' ? (isVi ? 'Vượt mức!' : 'Exceeded!') : (isVi ? 'Sắp chạm mức' : 'Near limit')}
                          </span>
                        ) : (
                          <CheckCircle2 size={14} color="#10b981" />
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: barColor }}>{b.percent}%</span>
                        <button onClick={() => handleDeleteBudget(b.id)} style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div style={{ width: '100%', height: '8px', borderRadius: '99px', background: 'var(--input-border)', overflow: 'hidden', marginBottom: '8px' }}>
                      <div style={{ width: `${Math.min(100, b.percent)}%`, height: '100%', background: barColor, transition: 'width 0.3s' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                      <span>{isVi ? 'Đã chi:' : 'Spent:'} {formatCurrency(b.spent_amount, currency, language)}</span>
                      <span>{isVi ? 'Hạn mức:' : 'Limit:'} {formatCurrency(b.amount_limit, currency, language)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Giao dịch Định kỳ */}
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Repeat size={19} color="var(--accent-blue)" />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                {isVi ? 'Giao dịch Định kỳ Tự động' : 'Recurring Transactions'}
              </h3>
            </div>
            <button
              onClick={() => setShowRecurringModal(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px',
                borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white',
                fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer'
              }}
            >
              <Plus size={16} /> {isVi ? 'Thêm lịch' : 'Add Schedule'}
            </button>
          </div>

          {recurringList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-light)' }}>
              {isVi ? 'Chưa có lịch định kỳ (tiền trọ, mạng, lương...).' : 'No recurring schedules yet.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {recurringList.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: '14px', borderRadius: '14px', background: 'var(--input-bg)',
                    border: '1px solid var(--input-border)', opacity: r.is_active ? 1 : 0.6,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--text-dark)' }}>
                      {r.description || r.category_name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '4px' }}>
                      {r.category_name} • {r.wallet_name} • {isVi ? FREQUENCY_MAP[r.frequency]?.vi : FREQUENCY_MAP[r.frequency]?.en}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--accent-blue)', marginTop: '2px' }}>
                      {isVi ? 'Kỳ chạy tiếp theo:' : 'Next run:'} {new Date(r.next_run_date).toLocaleDateString('vi-VN')}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 700, color: r.category_type === 'income' ? '#10b981' : '#f43f5e' }}>
                      {r.category_type === 'income' ? '+' : '-'}{formatCurrency(r.amount, currency, language)}
                    </span>
                    <button
                      onClick={() => handleRunNowRecurring(r.id)}
                      title={isVi ? 'Ghi nhận ngay kỳ này' : 'Run now'}
                      style={{ padding: '6px', borderRadius: '8px', border: 'none', background: 'rgba(16,185,129,0.15)', color: '#10b981', cursor: 'pointer', display: 'flex' }}
                    >
                      <Play size={14} />
                    </button>
                    <button
                      onClick={() => handleToggleRecurring(r)}
                      title={r.is_active ? (isVi ? 'Tạm dừng' : 'Pause') : (isVi ? 'Kích hoạt lại' : 'Resume')}
                      style={{ padding: '6px', borderRadius: '8px', border: 'none', background: 'rgba(59,130,246,0.15)', color: '#3b82f6', cursor: 'pointer', display: 'flex' }}
                    >
                      {r.is_active ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                    <button
                      onClick={() => handleDeleteRecurring(r.id)}
                      style={{ padding: '6px', borderRadius: '8px', border: 'none', background: 'rgba(244,63,94,0.12)', color: '#f43f5e', cursor: 'pointer', display: 'flex' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Thêm / Sửa Nguồn tiền */}
      {showWalletModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '460px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                {editingWallet ? (isVi ? 'Cập nhật nguồn tiền' : 'Edit Wallet') : (isVi ? 'Thêm nguồn tiền mới' : 'Add Wallet')}
              </h3>
              <button onClick={() => setShowWalletModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveWallet} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Tên nguồn tiền *' : 'Wallet Name *'}</label>
                <input
                  type="text" required value={wName} onChange={(e) => setWName(e.target.value)}
                  placeholder="VD: Vietcombank, Ví MoMo, VPBank Visa..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: editingWallet ? '1fr' : '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Loại nguồn tiền' : 'Type'}</label>
                  <select
                    value={wType} onChange={(e) => setWType(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    {WALLET_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{isVi ? t.vi : t.en}</option>
                    ))}
                  </select>
                </div>
                {!editingWallet && (
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                      {wType === 'credit' ? (isVi ? `Dư nợ hiện tại (${currency})` : 'Initial Debt') : (isVi ? `Số dư ban đầu (${currency})` : 'Initial Balance')}
                    </label>
                    <MoneyInput
                      allowDecimal={currency === 'USD'}
                      value={wBalance}
                      onChange={setWBalance}
                      placeholder="VD: 5 000 000"
                      style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                    />
                  </div>
                )}
              </div>

              {wType === 'credit' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.82rem', fontWeight: 600 }}>{isVi ? 'Hạn mức thẻ' : 'Credit Limit'}</label>
                    <MoneyInput
                      allowDecimal={currency === 'USD'}
                      value={wCreditLimit}
                      onChange={setWCreditLimit}
                      placeholder="30 000 000"
                      style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.82rem', fontWeight: 600 }}>{isVi ? 'Ngày sao kê' : 'Statement'}</label>
                    <input
                      type="number" min="1" max="31" value={wStatementDay} onChange={(e) => setWStatementDay(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.82rem', fontWeight: 600 }}>{isVi ? 'Hạn thanh toán' : 'Due Day'}</label>
                    <input
                      type="number" min="1" max="31" value={wDueDay} onChange={(e) => setWDueDay(e.target.value)}
                      style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowWalletModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>{isVi ? 'Hủy' : 'Cancel'}</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>{isVi ? 'Lưu' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Chuyển tiền nội bộ */}
      {showTransferModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '480px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{isVi ? 'Chuyển tiền nội bộ giữa các ví' : 'Internal Wallet Transfer'}</h3>
              <button onClick={() => setShowTransferModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginBottom: '14px' }}>
              {isVi ? 'Chuyển tiền nội bộ hoặc thanh toán dư nợ thẻ tín dụng không làm thay đổi Tổng Thu/Chi tháng.' : 'Internal transfers do not affect monthly income/expense totals.'}
            </p>
            <form onSubmit={handleTransfer} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Từ ví *' : 'From Wallet *'}</label>
                  <select value={tSourceId} onChange={(e) => setTSourceId(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Đến ví *' : 'To Wallet *'}</label>
                  <select value={tDestId} onChange={(e) => setTDestId(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? `Số tiền chuyển (${currency}) *` : 'Amount *'}</label>
                  <MoneyInput
                    required allowDecimal={currency === 'USD'} value={tAmount} onChange={setTAmount} placeholder="VD: 2 000 000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? `Phí chuyển (${currency})` : 'Transfer Fee'}</label>
                  <MoneyInput
                    allowDecimal={currency === 'USD'} value={tFee} onChange={setTFee} placeholder="0"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Ngày' : 'Date'}</label>
                  <input type="date" required value={tDate} onChange={(e) => setTDate(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Ghi chú' : 'Note'}</label>
                  <input type="text" value={tDesc} onChange={(e) => setTDesc(e.target.value)} placeholder="VD: Nạp ví MoMo..." style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowTransferModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>{isVi ? 'Hủy' : 'Cancel'}</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#8b5cf6', color: 'white', fontWeight: 600, cursor: 'pointer' }}>{isVi ? 'Thực hiện chuyển' : 'Transfer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kiểm kê Điều chỉnh số dư */}
      {reconcileTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{isVi ? `Kiểm kê số dư: ${reconcileTarget.name}` : `Reconcile: ${reconcileTarget.name}`}</h3>
              <button onClick={() => setReconcileTarget(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleReconcile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? `Số dư thực tế hiện có (${currency}) *` : 'Actual Balance *'}</label>
                <MoneyInput
                  required allowDecimal={currency === 'USD'} value={rActualBalance} onChange={setRActualBalance}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Lý do điều chỉnh' : 'Note'}</label>
                <input type="text" value={rNote} onChange={(e) => setRNote(e.target.value)} placeholder="VD: Quên ghi khoản chi lẻ..." style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setReconcileTarget(null)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>{isVi ? 'Hủy' : 'Cancel'}</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>{isVi ? 'Cập nhật khớp thực tế' : 'Reconcile'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Đặt Ngân sách Danh mục */}
      {showBudgetModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{isVi ? `Đặt ngân sách T${String(monthNum).padStart(2, '0')}/${yearNum}` : 'Set Category Budget'}</h3>
              <button onClick={() => setShowBudgetModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveBudget} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Danh mục chi tiêu *' : 'Expense Category *'}</label>
                <select value={bCategoryId} onChange={(e) => setBCategoryId(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                  {categories.filter((c) => c.type === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? `Hạn mức tối đa (${currency}) *` : 'Limit *'}</label>
                <MoneyInput
                  required allowDecimal={currency === 'USD'} value={bLimit} onChange={setBLimit} placeholder="VD: 4 000 000"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Ngưỡng cảnh báo (%)' : 'Alert Threshold (%)'}</label>
                <input type="number" min="10" max="100" value={bThreshold} onChange={(e) => setBThreshold(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
              </div>
              {budgetModalError && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(244,63,94,0.1)', color: '#f43f5e', fontSize: '0.84rem', fontWeight: 500 }}>
                  {budgetModalError}
                </div>
              )}
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowBudgetModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>{isVi ? 'Hủy' : 'Cancel'}</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer' }}>{isVi ? 'Lưu hạn mức' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Lịch Định kỳ */}
      {showRecurringModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '460px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{isVi ? 'Thêm lịch giao dịch định kỳ' : 'New Recurring Transaction'}</h3>
              <button onClick={() => setShowRecurringModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveRecurring} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Nguồn tiền *' : 'Wallet *'}</label>
                  <select value={recWalletId} onChange={(e) => setRecWalletId(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Danh mục *' : 'Category *'}</label>
                  <select value={recCategoryId} onChange={(e) => setRecCategoryId(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type === 'income' ? 'Thu' : 'Chi'})</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? `Số tiền (${currency}) *` : 'Amount *'}</label>
                  <MoneyInput
                    required allowDecimal={currency === 'USD'} value={recAmount} onChange={setRecAmount} placeholder="VD: 3 500 000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Chu kỳ lặp' : 'Frequency'}</label>
                  <select value={recFreq} onChange={(e) => setRecFreq(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}>
                    <option value="daily">{isVi ? 'Hàng ngày' : 'Daily'}</option>
                    <option value="weekly">{isVi ? 'Hàng tuần' : 'Weekly'}</option>
                    <option value="monthly">{isVi ? 'Hàng tháng' : 'Monthly'}</option>
                    <option value="yearly">{isVi ? 'Hàng năm' : 'Yearly'}</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Ngày chạy tiếp theo *' : 'Next Run *'}</label>
                  <input type="date" required value={recNextDate} onChange={(e) => setRecNextDate(e.target.value)} style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>{isVi ? 'Mô tả' : 'Description'}</label>
                  <input type="text" value={recDesc} onChange={(e) => setRecDesc(e.target.value)} placeholder="VD: Tiền phòng trọ..." style={{ width: '100%', padding: '11px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowRecurringModal(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>{isVi ? 'Hủy' : 'Cancel'}</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>{isVi ? 'Lưu lịch' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WalletsAndBudgets;
