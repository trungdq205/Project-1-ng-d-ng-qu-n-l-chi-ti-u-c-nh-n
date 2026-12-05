import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  AlertCircle,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ArrowDownToLine,
  ArrowUpRight,
  PiggyBank,
  Percent
} from 'lucide-react';
import { getExpenseColor } from './colors';
import { getTranslation, formatCurrency, formatCurrencyCompact } from './utils';
import { ChartsRow } from './Charts';
import { apiUrl } from './apiConfig';

const INCOME_COLORS = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899'];

const Reports = ({ selectedMonth, language = 'vi', currency = 'VND' }) => {
  const [reportMode, setReportMode] = useState('monthly'); // 'monthly' | 'yearly'

  const initialYear = selectedMonth
    ? parseInt(selectedMonth.split('-')[0], 10)
    : new Date().getFullYear();
  const initialMonth = selectedMonth
    ? parseInt(selectedMonth.split('-')[1], 10)
    : new Date().getMonth() + 1;

  const [filterMonth, setFilterMonth] = useState(initialMonth);
  const [filterYear, setFilterYear] = useState(initialYear);

  const [monthlyData, setMonthlyData] = useState(null);
  const [yearlyData, setYearlyData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMonthlyReport = useCallback(async (m, y) => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl(`/reports/monthly?month=${m}&year=${y}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMonthlyData(data);
      }
    } catch (error) {
      console.error('Lỗi tải báo cáo tháng:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchYearlyReport = useCallback(async (y) => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl(`/reports/yearly?year=${y}`), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setYearlyData(data);
      }
    } catch (error) {
      console.error('Lỗi tải báo cáo năm:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (reportMode === 'monthly') {
      fetchMonthlyReport(filterMonth, filterYear);
    } else {
      fetchYearlyReport(filterYear);
    }
  }, [reportMode, filterMonth, filterYear, fetchMonthlyReport, fetchYearlyReport]);

  const handlePrevMonth = () => {
    if (filterMonth === 1) {
      setFilterMonth(12);
      setFilterYear((y) => y - 1);
    } else {
      setFilterMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (filterMonth === 12) {
      setFilterMonth(1);
      setFilterYear((y) => y + 1);
    } else {
      setFilterMonth((m) => m + 1);
    }
  };

  const customTooltipStyle = {
    background: 'rgba(255, 255, 255, 0.95)',
    border: 'none',
    borderRadius: '12px',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
    fontWeight: '500',
    padding: '8px 12px',
    color: '#1e293b'
  };

  const renderSummaryCards = (data, periodLabel) => {
    const income = data?.totalIncome || 0;
    const expense = data?.totalExpense || 0;
    const net = data?.netSavings || 0;
    const rate = data?.savingsRate || 0;
    const count = data?.transactionCount || 0;

    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '28px' }}>
        <div className="glass-card stat-card" style={{ padding: '20px 24px' }}>
          <div className="stat-icon-wrapper" style={{ background: 'var(--gradient-income)', width: '50px', height: '50px' }}>
            <ArrowDownToLine size={24} />
          </div>
          <div className="stat-info">
            <div className="stat-title">{language === 'vi' ? `Thu (${periodLabel})` : `Income (${periodLabel})`}</div>
            <div className="stat-value" style={{ fontSize: '1.35rem', color: '#10b981' }}>
              {formatCurrency(income, currency, language)}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card" style={{ padding: '20px 24px' }}>
          <div className="stat-icon-wrapper" style={{ background: 'var(--gradient-expense)', width: '50px', height: '50px' }}>
            <ArrowUpRight size={24} />
          </div>
          <div className="stat-info">
            <div className="stat-title">{language === 'vi' ? `Chi (${periodLabel})` : `Expense (${periodLabel})`}</div>
            <div className="stat-value" style={{ fontSize: '1.35rem', color: '#f43f5e' }}>
              {formatCurrency(expense, currency, language)}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card" style={{ padding: '20px 24px' }}>
          <div className="stat-icon-wrapper" style={{ background: 'var(--gradient-savings)', width: '50px', height: '50px' }}>
            <PiggyBank size={24} />
          </div>
          <div className="stat-info">
            <div className="stat-title">{language === 'vi' ? 'Chênh lệch ròng' : 'Net Savings'}</div>
            <div className="stat-value" style={{ fontSize: '1.35rem', color: net >= 0 ? '#3b82f6' : '#f43f5e' }}>
              {net >= 0 ? '+' : ''}{formatCurrency(net, currency, language)}
            </div>
          </div>
        </div>

        <div className="glass-card stat-card" style={{ padding: '20px 24px' }}>
          <div className="stat-icon-wrapper" style={{ background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', width: '50px', height: '50px' }}>
            <Percent size={24} />
          </div>
          <div className="stat-info">
            <div className="stat-title">{language === 'vi' ? 'Tỷ lệ Tiết kiệm' : 'Savings Rate'}</div>
            <div className="stat-value" style={{ fontSize: '1.35rem' }}>
              {rate}% <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-light)' }}>({count} GD)</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTopSpends = (topSpends = [], scopeLabel) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px', marginBottom: '28px' }}>
      {topSpends.map((spend, index) => {
        const spendColor = getExpenseColor(spend.name, index);
        return (
          <div key={index} className="glass-card stat-card" style={{ padding: '20px', borderLeft: `4px solid ${spendColor}` }}>
            <div className="stat-icon-wrapper" style={{ background: `${spendColor}18`, color: spendColor, width: '48px', height: '48px' }}>
              <AlertCircle size={24} />
            </div>
            <div className="stat-info">
              <div className="stat-title">
                {language === 'vi' ? `Top ${index + 1} Tốn kém (${scopeLabel})` : `Top ${index + 1} Spending (${scopeLabel})`}
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-dark)' }}>{spend.name}</div>
              <div style={{ fontSize: '1.08rem', color: '#f43f5e', fontWeight: 600 }}>
                -{formatCurrency(spend.total, currency, language)}
              </div>
            </div>
          </div>
        );
      })}
      {topSpends.length === 0 && (
        <div className="glass-card" style={{ gridColumn: '1 / -1', padding: '20px', textAlign: 'center', color: 'var(--text-light)' }}>
          {getTranslation('noTopSpends', language)}
        </div>
      )}
    </div>
  );

  // Dữ liệu Pie Chart cho Báo cáo Năm
  const yearlyExpenseTotal = yearlyData?.expenseByCat?.reduce((acc, c) => acc + Number(c.amount), 0) || 1;
  const yearlyExpensePie = (yearlyData?.expenseByCat || []).map((item, idx) => ({
    name: item.name,
    amount: Number(item.amount),
    percent: Math.round((Number(item.amount) / yearlyExpenseTotal) * 100),
    color: getExpenseColor(item.name, idx)
  }));

  const yearlyIncomeTotal = yearlyData?.incomeByCat?.reduce((acc, c) => acc + Number(c.amount), 0) || 1;
  const yearlyIncomePie = (yearlyData?.incomeByCat || []).map((item, idx) => ({
    name: item.name,
    amount: Number(item.amount),
    percent: Math.round((Number(item.amount) / yearlyIncomeTotal) * 100),
    color: item.color || INCOME_COLORS[idx % INCOME_COLORS.length]
  }));

  return (
    <div className="reports-container animate-fade-in-up" style={{ paddingBottom: '40px', maxWidth: '1600px', margin: '0 auto' }}>
      {/* Thanh điều khiển: Chuyển chế độ Tháng / Năm + Bộ chọn thời gian */}
      <div className="glass-card" style={{ padding: '18px 24px', marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--input-bg)', padding: '6px', borderRadius: '14px', border: '1px solid var(--input-border)' }}>
          <button
            type="button"
            onClick={() => setReportMode('monthly')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.92rem',
              background: reportMode === 'monthly' ? 'var(--gradient-savings)' : 'transparent',
              color: reportMode === 'monthly' ? 'white' : 'var(--text-dark)',
              boxShadow: reportMode === 'monthly' ? '0 4px 12px rgba(59, 130, 246, 0.3)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <CalendarDays size={18} />
            {language === 'vi' ? 'Báo cáo theo Tháng' : 'Monthly Report'}
          </button>

          <button
            type="button"
            onClick={() => setReportMode('yearly')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.92rem',
              background: reportMode === 'yearly' ? 'var(--gradient-savings)' : 'transparent',
              color: reportMode === 'yearly' ? 'white' : 'var(--text-dark)',
              boxShadow: reportMode === 'yearly' ? '0 4px 12px rgba(59, 130, 246, 0.3)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            <CalendarRange size={18} />
            {language === 'vi' ? 'Báo cáo theo Năm' : 'Yearly Report'}
          </button>
        </div>

        {/* Bộ chọn Tháng/Năm hoặc Năm */}
        {reportMode === 'monthly' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={handlePrevMonth}
              style={{ padding: '8px', borderRadius: '50%', background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex' }}
            >
              <ChevronLeft size={18} />
            </button>
            <input
              type="month"
              value={`${filterYear}-${String(filterMonth).padStart(2, '0')}`}
              onChange={(e) => {
                if (e.target.value) {
                  const [y, m] = e.target.value.split('-');
                  setFilterYear(parseInt(y, 10));
                  setFilterMonth(parseInt(m, 10));
                }
              }}
              style={{
                padding: '9px 14px',
                borderRadius: '12px',
                border: '1px solid var(--input-border)',
                background: 'var(--input-bg)',
                color: 'var(--text-dark)',
                fontWeight: 600,
                fontSize: '0.95rem',
                outline: 'none'
              }}
            />
            <button
              type="button"
              onClick={handleNextMonth}
              style={{ padding: '8px', borderRadius: '50%', background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex' }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setFilterYear((y) => y - 1)}
              style={{ padding: '8px', borderRadius: '50%', background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex' }}
            >
              <ChevronLeft size={18} />
            </button>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(parseInt(e.target.value, 10))}
              style={{
                padding: '9px 18px',
                borderRadius: '12px',
                border: '1px solid var(--input-border)',
                background: 'var(--input-bg)',
                color: 'var(--text-dark)',
                fontWeight: 700,
                fontSize: '0.95rem',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {(yearlyData?.availableYears || [filterYear]).map((y) => (
                <option key={y} value={y}>
                  {language === 'vi' ? `Năm ${y}` : `Year ${y}`}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setFilterYear((y) => y + 1)}
              style={{ padding: '8px', borderRadius: '50%', background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex' }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-light)' }}>
          {getTranslation('loadingReport', language)}
        </div>
      ) : reportMode === 'monthly' && monthlyData ? (
        <>
          {/* BÁO CÁO THEO THÁNG */}
          {renderSummaryCards(monthlyData, `T${String(filterMonth).padStart(2, '0')}/${filterYear}`)}

          {renderTopSpends(monthlyData.topSpends, `Tháng ${String(filterMonth).padStart(2, '0')}/${filterYear}`)}

          <ChartsRow
            categoryData={monthlyData.expenseByCat}
            weeklyData={monthlyData.weeklyData}
            incomeData={monthlyData.incomeByCat}
            language={language}
            currency={currency}
          />
        </>
      ) : reportMode === 'yearly' && yearlyData ? (
        <>
          {/* BÁO CÁO THEO NĂM */}
          {renderSummaryCards(yearlyData, `${filterYear}`)}

          {renderTopSpends(yearlyData.topSpends, `Năm ${filterYear}`)}

          {/* Biểu đồ cột kép Thu - Chi 12 tháng trong năm */}
          <div className="glass-card" style={{ marginBottom: '28px' }}>
            <div className="chart-title">
              {language === 'vi' ? `Dòng tiền Thu - Chi 12 tháng năm ${filterYear}` : `12-Month Cashflow (${filterYear})`}
            </div>
            <div style={{ height: '350px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyData.monthlyBreakdown} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: '0.85rem', fill: '#64748b' }} axisLine={false} tickLine={false} dy={10} />
                  <YAxis tick={{ fontSize: '0.85rem', fill: '#64748b' }} width={85} axisLine={false} tickLine={false} tickFormatter={(tick) => formatCurrencyCompact(tick, currency, language)} />
                  <Tooltip cursor={{ fill: 'rgba(226, 232, 240, 0.4)' }} contentStyle={customTooltipStyle} formatter={(value) => formatCurrency(value, currency, language)} />
                  <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                  <Bar name={getTranslation('income', language)} dataKey="Thu" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar name={getTranslation('expense', language)} dataKey="Chi" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Biểu đồ đường Tích lũy ròng năm */}
          <div className="glass-card" style={{ marginBottom: '28px' }}>
            <div className="chart-title">
              {language === 'vi' ? `Xu hướng Tích lũy ròng năm ${filterYear}` : `Net Worth Accumulation (${filterYear})`}
            </div>
            <div style={{ height: '320px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={yearlyData.monthlyBreakdown} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: '0.85rem', fill: '#64748b' }} axisLine={false} tickLine={false} dy={10} />
                  <YAxis tick={{ fontSize: '0.85rem', fill: '#64748b' }} width={85} axisLine={false} tickLine={false} tickFormatter={(tick) => formatCurrencyCompact(tick, currency, language)} />
                  <Tooltip contentStyle={customTooltipStyle} formatter={(value) => formatCurrency(value, currency, language)} />
                  <Legend iconType="circle" wrapperStyle={{ paddingTop: '16px' }} />
                  <Line type="monotone" dataKey="Số_Dư" name={getTranslation('netWorth', language)} stroke="#3b82f6" strokeWidth={4} activeDot={{ r: 7, strokeWidth: 0, fill: '#3b82f6' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Phân bổ Chi tiêu & Thu nhập cả năm */}
          <div className="charts-row" style={{ marginBottom: '28px' }}>
            <div className="glass-card chart-card">
              <div className="chart-title">{language === 'vi' ? `Phân bổ Chi tiêu năm ${filterYear}` : `Expense Allocation (${filterYear})`}</div>
              {yearlyExpensePie.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 16px', color: 'var(--text-light)' }}>{getTranslation('noSpendingData', language)}</div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={{ width: '210px', height: '210px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={yearlyExpensePie} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={85} paddingAngle={2}>
                          {yearlyExpensePie.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={customTooltipStyle} formatter={(val) => formatCurrency(val, currency, language)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {yearlyExpensePie.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color }} />
                          <span style={{ color: 'var(--text-dark)' }}>{item.name}</span>
                        </div>
                        <span style={{ fontWeight: 600, color: 'var(--text-dark)' }}>{item.percent}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="glass-card chart-card">
              <div className="chart-title">{language === 'vi' ? `Phân bổ Thu nhập năm ${filterYear}` : `Income Allocation (${filterYear})`}</div>
              {yearlyIncomePie.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 16px', color: 'var(--text-light)' }}>{getTranslation('noIncomeData', language)}</div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={{ width: '210px', height: '210px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={yearlyIncomePie} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={85} paddingAngle={2}>
                          {yearlyIncomePie.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={customTooltipStyle} formatter={(val) => formatCurrency(val, currency, language)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {yearlyIncomePie.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color }} />
                          <span style={{ color: 'var(--text-dark)' }}>{item.name}</span>
                        </div>
                        <span style={{ fontWeight: 600, color: 'var(--text-dark)' }}>{item.percent}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bảng tổng hợp 12 tháng trong năm */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <div className="chart-title" style={{ marginBottom: '16px' }}>
              {language === 'vi' ? `Bảng tổng hợp chi tiết 12 tháng (${filterYear})` : `12-Month Breakdown Table (${filterYear})`}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--input-border)', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                    <th style={{ padding: '12px' }}>{language === 'vi' ? 'Tháng' : 'Month'}</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>{getTranslation('income', language)}</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>{getTranslation('expense', language)}</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>{language === 'vi' ? 'Chênh lệch' : 'Net'}</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>{language === 'vi' ? 'Tỷ lệ tiết kiệm' : 'Savings %'}</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyData.monthlyBreakdown.map((m) => (
                    <tr
                      key={m.month}
                      onClick={() => {
                        setFilterMonth(m.month);
                        setReportMode('monthly');
                      }}
                      title={language === 'vi' ? 'Bấm để xem chi tiết báo cáo tháng này' : 'Click to view monthly report'}
                      style={{ borderBottom: '1px solid var(--input-border)', cursor: 'pointer', transition: 'background 0.15s' }}
                      className="table-row-hover"
                    >
                      <td style={{ padding: '12px', fontWeight: 600, color: 'var(--accent-blue)' }}>
                        {language === 'vi' ? `Tháng ${String(m.month).padStart(2, '0')}/${filterYear}` : `Month ${String(m.month).padStart(2, '0')}/${filterYear}`}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>
                        {formatCurrency(m.Thu, currency, language)}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', color: '#f43f5e', fontWeight: 600 }}>
                        {formatCurrency(m.Chi, currency, language)}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: m.TichLuy >= 0 ? 'var(--text-dark)' : '#f43f5e' }}>
                        {m.TichLuy >= 0 ? '+' : ''}{formatCurrency(m.TichLuy, currency, language)}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontWeight: 600, color: m.savingsRate >= 0 ? '#3b82f6' : '#f43f5e' }}>
                        {m.savingsRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default Reports;
