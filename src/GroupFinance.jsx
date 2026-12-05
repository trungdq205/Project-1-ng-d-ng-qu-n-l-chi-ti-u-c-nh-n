import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  Trash2,
  UserPlus,
  ArrowRight,
  CheckCircle2,
  Wallet,
  Receipt,
  RefreshCw,
  X
} from 'lucide-react';
import { formatCurrency } from './utils';
import MoneyInput from './MoneyInput';
import { apiUrl } from './apiConfig';

const API_BASE = apiUrl('/groups');

const GroupFinance = ({ language = 'vi', currency = 'VND' }) => {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  // Modals
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);

  // Form Tạo nhóm
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  // Form Thêm thành viên
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');

  // Form Thêm giao dịch nhóm
  const [expenseType, setExpenseType] = useState('split'); // 'split' | 'fund_in' | 'fund_out'
  const [splitType, setSplitType] = useState('equal'); // 'equal' | 'custom'
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [selectedParticipants, setSelectedParticipants] = useState([]);
  const [customSplits, setCustomSplits] = useState({});

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  });

  const fetchGroups = useCallback(async () => {
    try {
      const res = await fetch(API_BASE, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setGroups(data);
        setSelectedGroupId((prev) => {
          if (prev && data.some((g) => g.id === prev)) return prev;
          return data.length > 0 ? data[0].id : null;
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách nhóm:', err);
    }
  }, []);

  const fetchGroupDetail = useCallback(async (groupId) => {
    if (!groupId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/${groupId}`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setDetail(data);
        if (data.members && data.members.length > 0) {
          setPaidByMemberId(String(data.members[0].id));
          setSelectedParticipants(data.members.map((m) => m.id));
        }
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết nhóm:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  useEffect(() => {
    if (selectedGroupId) {
      fetchGroupDetail(selectedGroupId);
    } else {
      setDetail(null);
    }
  }, [selectedGroupId, fetchGroupDetail]);

  const toVND = (val) => (currency === 'USD' ? Number(val) * 26000 : Number(val));

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) return;

    try {
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: groupName.trim(),
          description: groupDesc.trim()
        })
      });
      if (res.ok) {
        const data = await res.json();
        setShowCreateGroup(false);
        setGroupName('');
        setGroupDesc('');
        await fetchGroups();
        setSelectedGroupId(data.groupId);
      } else {
        const err = await res.json();
        alert(err.message || 'Không thể tạo nhóm');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa nhóm này và toàn bộ lịch sử chi tiêu nhóm?')) return;
    try {
      const res = await fetch(`${API_BASE}/${groupId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setSelectedGroupId(null);
        await fetchGroups();
      } else {
        const err = await res.json();
        alert(err.message || 'Không thể xóa nhóm');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!memberName.trim() || !selectedGroupId) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedGroupId}/members`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: memberName.trim(), email: memberEmail.trim() })
      });
      if (res.ok) {
        setShowAddMember(false);
        setMemberName('');
        setMemberEmail('');
        fetchGroupDetail(selectedGroupId);
        fetchGroups();
      } else {
        const err = await res.json();
        alert(err.message || 'Lỗi thêm thành viên');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteMember = async (memberId) => {
    if (!window.confirm('Xóa thành viên này khỏi nhóm?')) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedGroupId}/members/${memberId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        fetchGroupDetail(selectedGroupId);
        fetchGroups();
      } else {
        const err = await res.json();
        alert(err.message || 'Không thể xóa thành viên');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const toggleParticipant = (memberId) => {
    setSelectedParticipants((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!selectedGroupId || !amount || Number(amount) <= 0 || !description.trim()) {
      return alert('Vui lòng nhập đầy đủ số tiền và mô tả');
    }

    const finalAmount = toVND(amount);
    let participantsPayload = [];

    if (expenseType === 'split') {
      if (splitType === 'equal') {
        participantsPayload = selectedParticipants;
      } else {
        participantsPayload = selectedParticipants.map((mId) => ({
          member_id: mId,
          share_amount: toVND(customSplits[mId] || 0)
        }));
      }
    }

    try {
      const res = await fetch(`${API_BASE}/${selectedGroupId}/expenses`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          expense_type: expenseType,
          split_type: expenseType === 'split' ? splitType : 'none',
          paid_by_member_id: paidByMemberId ? Number(paidByMemberId) : null,
          amount: finalAmount,
          date,
          description: description.trim(),
          participants: participantsPayload
        })
      });

      if (res.ok) {
        setShowAddExpense(false);
        setAmount('');
        setDescription('');
        setCustomSplits({});
        fetchGroupDetail(selectedGroupId);
        fetchGroups();
      } else {
        const err = await res.json();
        alert(err.message || 'Không thể thêm giao dịch');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Xóa khoản chi tiêu/đóng quỹ này?')) return;
    try {
      const res = await fetch(`${API_BASE}/${selectedGroupId}/expenses/${expenseId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        fetchGroupDetail(selectedGroupId);
        fetchGroups();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSettleUp = async (suggestion) => {
    const confirmMsg = `Xác nhận ${suggestion.from_name} đã thanh toán ${formatCurrency(suggestion.amount, currency, language)} cho ${suggestion.to_name}?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`${API_BASE}/${selectedGroupId}/settlements`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          from_member_id: suggestion.from_member_id,
          to_member_id: suggestion.to_member_id,
          amount: suggestion.amount,
          date: new Date().toISOString().split('T')[0],
          note: `Thanh toán công nợ: ${suggestion.from_name} → ${suggestion.to_name}`
        })
      });
      if (res.ok) {
        fetchGroupDetail(selectedGroupId);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="animate-fade-in-up" style={{ paddingBottom: '40px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Thanh chọn Nhóm */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: 'var(--text-dark)' }}>
            <Users size={20} color="var(--accent-blue)" />
            <span>{language === 'vi' ? 'Nhóm của bạn:' : 'Your Groups:'}</span>
          </div>
          {groups.map((g) => (
            <button
              key={g.id}
              onClick={() => setSelectedGroupId(g.id)}
              style={{
                padding: '8px 16px',
                borderRadius: '12px',
                border: selectedGroupId === g.id ? 'none' : '1px solid var(--input-border)',
                background: selectedGroupId === g.id ? 'var(--gradient-savings)' : 'var(--input-bg)',
                color: selectedGroupId === g.id ? 'white' : 'var(--text-dark)',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s'
              }}
            >
              <span>{g.name}</span>
              <span style={{ fontSize: '0.75rem', opacity: 0.85 }}>({g.member_count})</span>
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowCreateGroup(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'var(--accent-blue)',
            color: 'white',
            padding: '10px 18px',
            borderRadius: '12px',
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer'
          }}
        >
          <Plus size={18} />
          {language === 'vi' ? 'Tạo nhóm mới' : 'New Group'}
        </button>
      </div>

      {!detail ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-light)' }}>
          <Users size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
          <p>{loading ? 'Đang tải dữ liệu nhóm...' : 'Bạn chưa có nhóm tài chính nào. Hãy tạo nhóm mới để bắt đầu chia sẻ chi tiêu!'}</p>
        </div>
      ) : (
        <>
          {/* Header thông tin nhóm + Nút hành động */}
          <div className="glass-card" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '4px' }}>
                {detail.group.name}
              </h2>
              {detail.group.description && (
                <p style={{ color: 'var(--text-light)', fontSize: '0.9rem' }}>{detail.group.description}</p>
              )}
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setShowAddMember(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: '1px solid var(--input-border)',
                  background: 'var(--input-bg)', color: 'var(--text-dark)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <UserPlus size={17} /> Thêm thành viên
              </button>
              <button
                onClick={() => setShowAddExpense(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
                  borderRadius: '12px', border: 'none',
                  background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer'
                }}
              >
                <Receipt size={17} /> Ghi nhận thu / chi nhóm
              </button>
              <button
                onClick={() => handleDeleteGroup(detail.group.id)}
                title="Xóa nhóm"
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

          {/* 3 Thẻ chỉ số nhóm */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #10b981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Wallet size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-light)' }}>Quỹ chung hiện có</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#10b981' }}>
                  {formatCurrency(detail.summary.fundBalance, currency, language)}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #f43f5e, #e11d48)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Receipt size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-light)' }}>Tổng chi tiêu nhóm</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                  {formatCurrency(detail.summary.totalGroupExpense, currency, language)}
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '50px', height: '50px', borderRadius: '16px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
                <Users size={24} />
              </div>
              <div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-light)' }}>Thành viên tham gia</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                  {detail.members.length} người
                </div>
              </div>
            </div>
          </div>

          {/* Grid 2 cột: Bảng cân đối & Gợi ý thanh toán công nợ */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '24px' }}>
            {/* Cân đối thành viên */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
                Cân đối tài chính thành viên
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {detail.memberBalances.map((mb) => {
                  const isPositive = mb.netBalance > 1;
                  const isNegative = mb.netBalance < -1;
                  return (
                    <div
                      key={mb.member_id}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '12px 14px', borderRadius: '14px', background: 'var(--input-bg)',
                        border: '1px solid var(--input-border)'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span>{mb.name}</span>
                          {mb.role === 'admin' && (
                            <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '99px', background: 'rgba(59,130,246,0.15)', color: '#3b82f6' }}>
                              Trưởng nhóm
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: '4px' }}>
                          Đã chi: {formatCurrency(mb.totalPaid, currency, language)} • Đóng quỹ: {formatCurrency(mb.fundContributed, currency, language)}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{
                            fontWeight: 700,
                            color: isPositive ? '#10b981' : isNegative ? '#f43f5e' : 'var(--text-light)'
                          }}>
                            {isPositive ? '+' : ''}{formatCurrency(mb.netBalance, currency, language)}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                            {isPositive ? 'Cần nhận lại' : isNegative ? 'Đang nợ nhóm' : 'Đã cân bằng'}
                          </div>
                        </div>
                        {mb.role !== 'admin' && (
                          <button
                            onClick={() => handleDeleteMember(mb.member_id)}
                            title="Xóa thành viên"
                            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Gợi ý thanh toán công nợ (Min-Cash-Flow) */}
            <div className="glass-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <RefreshCw size={18} color="var(--accent-blue)" />
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  Đề xuất thanh toán công nợ tối ưu
                </h3>
              </div>

              {detail.suggestedSettlements.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 16px', background: 'rgba(16,185,129,0.08)', borderRadius: '16px', color: '#10b981' }}>
                  <CheckCircle2 size={36} style={{ marginBottom: '8px' }} />
                  <div style={{ fontWeight: 600 }}>Tất cả thành viên đã thanh toán sòng phẳng!</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {detail.suggestedSettlements.map((s, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px',
                        padding: '14px', borderRadius: '14px', background: 'var(--input-bg)',
                        border: '1px solid var(--input-border)', flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, color: '#f43f5e' }}>{s.from_name}</span>
                        <ArrowRight size={16} color="var(--text-light)" />
                        <span style={{ fontWeight: 600, color: '#10b981' }}>{s.to_name}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-dark)' }}>
                          {formatCurrency(s.amount, currency, language)}
                        </span>
                        <button
                          onClick={() => handleSettleUp(s)}
                          style={{
                            padding: '6px 12px', borderRadius: '8px', border: 'none',
                            background: 'var(--accent-blue)', color: 'white', fontWeight: 600,
                            fontSize: '0.82rem', cursor: 'pointer'
                          }}
                        >
                          Đã trả
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Lịch sử giao dịch nhóm */}
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-dark)' }}>
              Lịch sử chi tiêu & Đóng quỹ nhóm
            </h3>
            {detail.expenses.length === 0 && detail.settlements.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-light)' }}>Chưa có giao dịch nào trong nhóm.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--input-border)', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                      <th style={{ padding: '12px' }}>Ngày</th>
                      <th style={{ padding: '12px' }}>Loại</th>
                      <th style={{ padding: '12px' }}>Mô tả</th>
                      <th style={{ padding: '12px' }}>Người thực hiện</th>
                      <th style={{ padding: '12px', textAlign: 'right' }}>Số tiền</th>
                      <th style={{ padding: '12px', textAlign: 'center' }}>Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.expenses.map((exp) => {
                      const badge =
                        exp.expense_type === 'fund_in'
                          ? { label: 'Đóng quỹ', bg: 'rgba(16,185,129,0.12)', color: '#10b981' }
                          : exp.expense_type === 'fund_out'
                          ? { label: 'Chi từ quỹ', bg: 'rgba(245,158,11,0.12)', color: '#f59e0b' }
                          : { label: 'Chia tiền', bg: 'rgba(59,130,246,0.12)', color: '#3b82f6' };

                      return (
                        <tr key={`exp-${exp.id}`} style={{ borderBottom: '1px solid var(--input-border)' }}>
                          <td style={{ padding: '12px', fontSize: '0.9rem' }}>
                            {new Date(exp.date).toLocaleDateString('vi-VN')}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span style={{ padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600, background: badge.bg, color: badge.color }}>
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ padding: '12px', fontWeight: 500 }}>
                            <div>{exp.description}</div>
                            {exp.splits && exp.splits.length > 0 && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '2px' }}>
                                Chia cho: {exp.splits.map((s) => `${s.member_name} (${formatCurrency(s.share_amount, currency, language)})`).join(', ')}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px', color: 'var(--text-light)' }}>
                            {exp.paid_by_name || 'Quỹ chung'}
                          </td>
                          <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: exp.expense_type === 'fund_in' ? '#10b981' : 'var(--text-dark)' }}>
                            {formatCurrency(exp.amount, currency, language)}
                          </td>
                          <td style={{ padding: '12px', textAlign: 'center' }}>
                            <button
                              onClick={() => handleDeleteExpense(exp.id)}
                              style={{ background: 'transparent', border: 'none', color: '#f43f5e', cursor: 'pointer' }}
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {detail.settlements.map((st) => (
                      <tr key={`st-${st.id}`} style={{ borderBottom: '1px solid var(--input-border)', opacity: 0.85 }}>
                        <td style={{ padding: '12px', fontSize: '0.9rem' }}>{new Date(st.date).toLocaleDateString('vi-VN')}</td>
                        <td style={{ padding: '12px' }}>
                          <span style={{ padding: '4px 10px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 600, background: 'rgba(139,92,246,0.12)', color: '#8b5cf6' }}>
                            Trả nợ
                          </span>
                        </td>
                        <td style={{ padding: '12px', fontWeight: 500 }}>{st.note}</td>
                        <td style={{ padding: '12px', color: 'var(--text-light)' }}>{st.from_name} → {st.to_name}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: '#8b5cf6' }}>
                          {formatCurrency(st.amount, currency, language)}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'center', color: 'var(--text-light)' }}>—</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Tạo Nhóm Mới */}
      {showCreateGroup && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '450px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Tạo nhóm tài chính mới</h3>
              <button onClick={() => setShowCreateGroup(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Tên nhóm *</label>
                <input
                  type="text" required value={groupName} onChange={(e) => setGroupName(e.target.value)}
                  placeholder="VD: Nhóm ăn trưa công ty, Phòng trọ 402..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Mô tả</label>
                <input
                  type="text" value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Mục đích sử dụng quỹ nhóm..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowCreateGroup(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Tạo nhóm</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Thành Viên */}
      {showAddMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Thêm thành viên vào nhóm</h3>
              <button onClick={() => setShowAddMember(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddMember} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Tên thành viên *</label>
                <input
                  type="text" required value={memberName} onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Nhập họ tên..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Email (tùy chọn - liên kết tài khoản FinApp)</label>
                <input
                  type="email" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="example@email.com"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddMember(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'var(--accent-blue)', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Thêm</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm Giao Dịch Nhóm */}
      {showAddExpense && detail && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000 }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', padding: '28px', background: 'var(--secondary-bg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Ghi nhận giao dịch nhóm</h3>
              <button onClick={() => setShowAddExpense(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}><X size={20} /></button>
            </div>

            {/* Chọn loại giao dịch */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '16px' }}>
              {[
                { key: 'split', label: 'Chia tiền nhóm' },
                { key: 'fund_in', label: 'Đóng quỹ chung' },
                { key: 'fund_out', label: 'Chi từ quỹ chung' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setExpenseType(t.key)}
                  style={{
                    padding: '10px 8px', borderRadius: '10px', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer',
                    border: expenseType === t.key ? 'none' : '1px solid var(--input-border)',
                    background: expenseType === t.key ? 'var(--accent-blue)' : 'var(--input-bg)',
                    color: expenseType === t.key ? 'white' : 'var(--text-dark)'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddExpense} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {expenseType !== 'fund_out' && (
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>
                    {expenseType === 'fund_in' ? 'Thành viên đóng tiền *' : 'Người trả tiền trước *'}
                  </label>
                  <select
                    value={paidByMemberId}
                    onChange={(e) => setPaidByMemberId(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  >
                    {detail.members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Số tiền ({currency}) *</label>
                  <MoneyInput
                    required
                    allowDecimal={currency === 'USD'}
                    value={amount}
                    onChange={setAmount}
                    placeholder="VD: 1 500 000"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Ngày giao dịch *</label>
                  <input
                    type="date" required value={date} onChange={(e) => setDate(e.target.value)}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.9rem', fontWeight: 600 }}>Mô tả *</label>
                <input
                  type="text" required value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="VD: Ăn tối lẩu nướng, Đóng quỹ tháng 11..."
                  style={{ width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--text-dark)' }}
                />
              </div>

              {expenseType === 'split' && (
                <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Cách chia tiền:</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setSplitType('equal')}
                        style={{
                          padding: '4px 10px', borderRadius: '8px', fontSize: '0.8rem', cursor: 'pointer', border: 'none',
                          background: splitType === 'equal' ? 'var(--accent-blue)' : 'transparent',
                          color: splitType === 'equal' ? 'white' : 'var(--text-light)'
                        }}
                      >
                        Chia đều
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitType('custom')}
                        style={{
                          padding: '4px 10px', borderRadius: '8px', fontSize: '0.8rem', cursor: 'pointer', border: 'none',
                          background: splitType === 'custom' ? 'var(--accent-blue)' : 'transparent',
                          color: splitType === 'custom' ? 'white' : 'var(--text-light)'
                        }}
                      >
                        Tùy chỉnh
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {detail.members.map((m) => {
                      const checked = selectedParticipants.includes(m.id);
                      return (
                        <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleParticipant(m.id)}
                            />
                            <span>{m.name}</span>
                          </label>
                          {splitType === 'custom' && checked && (
                            <MoneyInput
                              allowDecimal={currency === 'USD'}
                              placeholder="Số tiền"
                              value={customSplits[m.id] || ''}
                              onChange={(val) => setCustomSplits((prev) => ({ ...prev, [m.id]: val }))}
                              style={{ width: '130px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--input-border)', background: 'var(--secondary-bg)', color: 'var(--text-dark)' }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="button" onClick={() => setShowAddExpense(false)} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--input-border)', background: 'transparent', color: 'var(--text-dark)', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#10b981', color: 'white', fontWeight: 600, cursor: 'pointer' }}>Lưu giao dịch</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default GroupFinance;
