import React, { useState, useEffect, useCallback } from 'react';
import {
  User,
  Lock,
  Palette,
  Coins,
  Tags,
  Plus,
  Trash2,
  Share2,
  Download,
  Copy,
  Check,
  Eye,
  Ban,
  BellRing,
  FileText,
  ShieldCheck,
  Info,
  MessageSquareHeart,
  Star,
  X
} from 'lucide-react';
import { getTranslation, formatCurrency } from './utils';
import { apiUrl } from './apiConfig';
import { LEGAL_AND_ABOUT_CONTENT } from './settingsLegalContent';

const COLOR_SWATCHES = [
  '#3b82f6', '#10b981', '#f59e0b', '#f43f5e',
  '#8b5cf6', '#ec4899', '#06b6d4', '#f97316',
  '#14b8a6', '#64748b'
];

const SHARE_SCOPE_LABELS = {
  summary: { vi: 'Chỉ Tổng quan thu/chi', en: 'Monthly Summary Only' },
  transactions: { vi: 'Chỉ Lịch sử giao dịch', en: 'Transactions Only' },
  all: { vi: 'Toàn bộ Tổng quan & Giao dịch', en: 'Full Summary & Transactions' }
};

const REPEAT_LABELS = {
  daily: { vi: 'Hàng ngày', en: 'Daily' },
  weekly: { vi: 'Hàng tuần', en: 'Weekly' },
  monthly: { vi: 'Hàng tháng', en: 'Monthly' },
  once: { vi: 'Một lần', en: 'Once' }
};

const FEEDBACK_TYPES = [
  { value: 'feature', vi: 'Đề xuất tính năng', en: 'Feature Request' },
  { value: 'bug', vi: 'Báo lỗi hệ thống', en: 'Bug Report' },
  { value: 'ui', vi: 'Giao diện & Trải nghiệm', en: 'UI / UX' },
  { value: 'other', vi: 'Góp ý khác', en: 'Other' }
];

const inputStyle = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: '10px',
  border: '1px solid var(--input-border)',
  background: 'var(--input-bg)',
  color: 'var(--input-text)',
  outline: 'none'
};

const SettingsView = ({
  user,
  setUser,
  theme,
  setTheme,
  currency,
  setCurrency,
  language,
  setLanguage,
  selectedMonth,
  activeSection,
  setActiveSection,
  onDataChanged
}) => {
  const isVi = language === 'vi';
  const [localTab, setLocalTab] = useState('general');
  const currentTab = activeSection || localTab;
  const setCurrentTab = setActiveSection || setLocalTab;

  // 1. Profile & Security & Preferences
  const [profileName, setProfileName] = useState(user.name || '');
  const [profileEmail, setProfileEmail] = useState(user.email || '');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securitySuccess, setSecuritySuccess] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [securityLoading, setSecurityLoading] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState('');

  // 2. Categories state
  const [categories, setCategories] = useState([]);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState('expense');
  const [catColor, setCatColor] = useState('#3b82f6');
  const [catFeedback, setCatFeedback] = useState({ type: '', text: '' });

  // 3. Sharing state
  const [sharesOutgoing, setSharesOutgoing] = useState([]);
  const [sharesIncoming, setSharesIncoming] = useState([]);
  const [shareEmail, setShareEmail] = useState('');
  const [shareScope, setShareScope] = useState('summary');
  const [shareNote, setShareNote] = useState('');
  const [shareStatusMsg, setShareStatusMsg] = useState({ type: '', text: '' });
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [sharedPreview, setSharedPreview] = useState(null);

  // 4. Reminders state
  const [reminders, setReminders] = useState([]);
  const [remTitle, setRemTitle] = useState('');
  const [remType, setRemType] = useState('daily_log');
  const [remTime, setRemTime] = useState('20:00');
  const [remRepeat, setRemRepeat] = useState('daily');
  const [remNote, setRemNote] = useState('');
  const [remMsg, setRemMsg] = useState({ type: '', text: '' });
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // 5. Legal & Feedback state
  const [activeDocKey, setActiveDocKey] = useState('terms');
  const [fbCategory, setFbCategory] = useState('feature');
  const [fbRating, setFbRating] = useState(5);
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbList, setFbList] = useState([]);
  const [fbStatus, setFbStatus] = useState({ type: '', text: '' });

  const getAuthHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  });

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      setProfileName(user.name || '');
      setProfileEmail(user.email || '');
    }, 0);
    return () => clearTimeout(timer);
  }, [user]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/settings/categories'), { headers: getAuthHeaders() });
      if (res.ok) setCategories(await res.json());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadShares = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/settings/shares'), { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setSharesOutgoing(data.outgoing || []);
        setSharesIncoming(data.incoming || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadReminders = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/settings/reminders'), { headers: getAuthHeaders() });
      if (res.ok) setReminders(await res.json());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadFeedback = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/settings/feedback'), { headers: getAuthHeaders() });
      if (res.ok) setFbList(await res.json());
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentTab === 'categories') loadCategories();
      else if (currentTab === 'sharing') loadShares();
      else if (currentTab === 'reminders') loadReminders();
      else if (currentTab === 'legal') loadFeedback();
    }, 0);
    return () => clearTimeout(timer);
  }, [currentTab, loadCategories, loadShares, loadReminders, loadFeedback]);

  // Handlers: General
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileSuccess('');
    setProfileError('');
    if (!profileName.trim() || !profileEmail.trim()) {
      return setProfileError(getTranslation('profileErrorFields'));
    }

    setProfileLoading(true);
    try {
      const response = await fetch(apiUrl('/user/profile'), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: profileName.trim(), email: profileEmail.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Lỗi server (${response.status})`);

      const updatedUser = { ...user, name: profileName.trim(), email: profileEmail.trim() };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      setProfileSuccess(getTranslation('profileSuccessMsg'));
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setSecuritySuccess('');
    setSecurityError('');
    if (!oldPassword || !newPassword || !confirmPassword) return setSecurityError(getTranslation('passwordErrorFields'));
    if (newPassword !== confirmPassword) return setSecurityError(getTranslation('passwordErrorMismatch'));
    if (newPassword.length < 6) return setSecurityError(getTranslation('passwordErrorLength'));

    setSecurityLoading(true);
    try {
      const response = await fetch(apiUrl('/user/password'), {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ oldPassword, newPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Lỗi server (${response.status})`);

      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSecuritySuccess(getTranslation('securitySuccessMsg'));
    } catch (err) {
      setSecurityError(err.message);
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleSavePreferences = (e) => {
    e.preventDefault();
    setPrefSuccess(getTranslation('preferencesSuccessMsg'));
    setTimeout(() => setPrefSuccess(''), 3000);
  };

  // Handlers: Categories
  const handleAddCategory = async (e) => {
    e.preventDefault();
    setCatFeedback({ type: '', text: '' });
    if (!catName.trim()) {
      setCatFeedback({ type: 'error', text: isVi ? 'Vui lòng nhập tên danh mục' : 'Please enter category name' });
      return;
    }
    try {
      const res = await fetch(apiUrl('/settings/categories'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ name: catName.trim(), type: catType, color: catColor })
      });
      const data = await res.json();
      if (!res.ok) {
        setCatFeedback({ type: 'error', text: data.message || 'Lỗi thêm danh mục' });
        return;
      }
      setCatName('');
      setCatFeedback({ type: 'success', text: data.message });
      await loadCategories();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setCatFeedback({ type: 'error', text: err.message });
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(isVi ? `Xóa danh mục "${cat.name}"?` : `Delete category "${cat.name}"?`)) return;
    setCatFeedback({ type: '', text: '' });
    try {
      const res = await fetch(apiUrl(`/settings/categories/${cat.id}`), {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) {
        setCatFeedback({ type: 'error', text: data.message });
        return;
      }
      setCatFeedback({ type: 'success', text: data.message });
      await loadCategories();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setCatFeedback({ type: 'error', text: err.message });
    }
  };

  // Handlers: Sharing & Export
  const handleCreateShare = async (e) => {
    e.preventDefault();
    setShareStatusMsg({ type: '', text: '' });
    try {
      const res = await fetch(apiUrl('/settings/shares'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ recipient_email: shareEmail.trim(), scope: shareScope, note: shareNote.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setShareStatusMsg({ type: 'error', text: data.message });
        return;
      }
      setShareEmail('');
      setShareNote('');
      setShareStatusMsg({ type: 'success', text: data.message });
      await loadShares();
    } catch (err) {
      setShareStatusMsg({ type: 'error', text: err.message });
    }
  };

  const handleRevokeShare = async (id) => {
    const res = await fetch(apiUrl(`/settings/shares/${id}/revoke`), { method: 'PATCH', headers: getAuthHeaders() });
    if (res.ok) await loadShares();
  };

  const handleDeleteShare = async (id) => {
    const res = await fetch(apiUrl(`/settings/shares/${id}`), { method: 'DELETE', headers: getAuthHeaders() });
    if (res.ok) await loadShares();
  };

  const handleViewSharedData = async (shareId) => {
    const [yStr, mStr] = (selectedMonth || '').split('-');
    const query = mStr && yStr ? `?month=${Number(mStr)}&year=${Number(yStr)}` : '';
    const res = await fetch(apiUrl(`/settings/shares/incoming/${shareId}/data${query}`), { headers: getAuthHeaders() });
    if (res.ok) setSharedPreview(await res.json());
  };

  const handleExportCSV = async () => {
    const [yStr, mStr] = (selectedMonth || '').split('-');
    const query = mStr && yStr ? `?month=${Number(mStr)}&year=${Number(yStr)}` : '';
    const res = await fetch(apiUrl(`/settings/export${query}`), { headers: getAuthHeaders() });
    if (!res.ok) return;
    const data = await res.json();
    const rows = data.transactions || [];
    const header = ['Ngày', 'Danh mục', 'Loại', 'Số tiền (VNĐ)', 'Nguồn tiền', 'Mô tả'];
    const csvLines = [
      header.join(','),
      ...rows.map((r) => [
        new Date(r.date).toISOString().split('T')[0],
        `"${String(r.category || '').replace(/"/g, '""')}"`,
        r.type,
        r.amount,
        `"${String(r.wallet || '').replace(/"/g, '""')}"`,
        `"${String(r.description || '').replace(/"/g, '""')}"`
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finapp-report-${data.month}-${data.year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySummaryText = async () => {
    const [yStr, mStr] = (selectedMonth || '').split('-');
    const query = mStr && yStr ? `?month=${Number(mStr)}&year=${Number(yStr)}` : '';
    const res = await fetch(apiUrl(`/settings/export${query}`), { headers: getAuthHeaders() });
    if (!res.ok) return;
    const data = await res.json();
    const totalIn = (data.transactions || []).filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
    const totalOut = (data.transactions || []).filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    const text = `[FinApp - Báo cáo T${data.month}/${data.year}]\n• Tổng thu: ${formatCurrency(totalIn, currency, language)}\n• Tổng chi: ${formatCurrency(totalOut, currency, language)}\n• Chênh lệch: ${formatCurrency(totalIn - totalOut, currency, language)}\n• Số giao dịch: ${(data.transactions || []).length}`;
    await navigator.clipboard?.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  // Handlers: Reminders
  const handleRequestNotifPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      new Notification('FinApp', {
        body: isVi ? 'Thông báo nhắc nhở đã được bật thành công!' : 'Browser reminders enabled!'
      });
    }
  };

  const handleAddReminder = async (e) => {
    e.preventDefault();
    setRemMsg({ type: '', text: '' });
    if (!remTitle.trim()) {
      setRemMsg({ type: 'error', text: isVi ? 'Vui lòng nhập nội dung lời nhắc' : 'Please enter reminder title' });
      return;
    }
    try {
      const res = await fetch(apiUrl('/settings/reminders'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: remTitle.trim(),
          reminder_type: remType,
          reminder_time: remTime,
          repeat_rule: remRepeat,
          note: remNote.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setRemMsg({ type: 'error', text: data.message });
        return;
      }
      setRemTitle('');
      setRemNote('');
      setRemMsg({ type: 'success', text: data.message });
      await loadReminders();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setRemMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleReminder = async (item) => {
    const res = await fetch(apiUrl(`/settings/reminders/${item.id}/toggle`), {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ is_enabled: !item.is_enabled })
    });
    if (res.ok) {
      await loadReminders();
      if (onDataChanged) onDataChanged();
    }
  };

  const handleDeleteReminder = async (id) => {
    const res = await fetch(apiUrl(`/settings/reminders/${id}`), {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      await loadReminders();
      if (onDataChanged) onDataChanged();
    }
  };

  // Handlers: Feedback
  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    setFbStatus({ type: '', text: '' });
    if (!fbSubject.trim() || !fbMessage.trim()) {
      setFbStatus({ type: 'error', text: isVi ? 'Vui lòng nhập tiêu đề và nội dung phản hồi' : 'Please enter subject and message' });
      return;
    }
    try {
      const res = await fetch(apiUrl('/settings/feedback'), {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          category: fbCategory,
          rating: fbRating,
          subject: fbSubject.trim(),
          message: fbMessage.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setFbStatus({ type: 'error', text: data.message });
        return;
      }
      setFbSubject('');
      setFbMessage('');
      setFbRating(5);
      setFbStatus({ type: 'success', text: data.message });
      await loadFeedback();
    } catch (err) {
      setFbStatus({ type: 'error', text: err.message });
    }
  };

  const TABS = [
    { key: 'general', icon: User, vi: 'Tài khoản & Giao diện', en: 'Account & UI' },
    { key: 'categories', icon: Tags, vi: 'Danh mục Thu/Chi', en: 'Categories' },
    { key: 'sharing', icon: Share2, vi: 'Chia sẻ Dữ liệu', en: 'Data Sharing' },
    { key: 'reminders', icon: BellRing, vi: 'Lời nhắc nhở', en: 'Reminders' },
    { key: 'legal', icon: ShieldCheck, vi: 'Điều khoản & Phản hồi', en: 'Legal & Feedback' }
  ];

  const legalBundle = LEGAL_AND_ABOUT_CONTENT[isVi ? 'vi' : 'en'];
  const activeDoc = legalBundle[activeDocKey] || legalBundle.terms;

  const renderCategoryGroup = (typeVal, titleText, accentColor) => {
    const list = categories.filter((c) => c.type === typeVal);
    return (
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: accentColor }}>{titleText} ({list.length})</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
          {list.map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 14px',
                borderRadius: '12px',
                background: 'var(--input-bg)',
                border: '1px solid var(--input-border)',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: c.color || accentColor, flexShrink: 0 }} />
                <span style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-dark)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {c.name}
                </span>
                <span style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: '99px',
                  background: c.is_default ? 'rgba(100,116,139,0.12)' : 'rgba(59,130,246,0.14)',
                  color: c.is_default ? 'var(--text-light)' : '#3b82f6',
                  fontWeight: 600,
                  flexShrink: 0
                }}>
                  {c.is_default ? (isVi ? 'Mặc định' : 'Default') : (isVi ? 'Tự tạo' : 'Custom')}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                {c.tx_count > 0 && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>{c.tx_count} GD</span>
                )}
                {!c.is_default && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(c)}
                    title={isVi ? 'Xóa danh mục' : 'Delete category'}
                    style={{ color: '#f43f5e', padding: '5px', borderRadius: '8px', background: 'rgba(244,63,94,0.08)' }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }} className="animate-fade-in-up">
      {/* Thanh chuyển mục trong Cài đặt */}
      <div className="glass-card" style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {TABS.map((t) => {
          const IconComp = t.icon;
          const active = currentTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setCurrentTab(t.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 15px',
                borderRadius: '12px',
                fontWeight: 600,
                fontSize: '0.88rem',
                background: active ? 'var(--gradient-savings)' : 'var(--input-bg)',
                color: active ? 'white' : 'var(--text-dark)',
                border: active ? 'none' : '1px solid var(--input-border)',
                boxShadow: active ? '0 4px 12px rgba(59, 130, 246, 0.25)' : 'none'
              }}
            >
              <IconComp size={16} />
              <span>{isVi ? t.vi : t.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TÀI KHOẢN & GIAO DIỆN */}
      {currentTab === 'general' && (
        <div className="settings-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div className="glass-card">
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
                <User size={20} color="#3b82f6" />
                {getTranslation('profileTitle')}
              </h3>
              {profileSuccess && <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '14px' }}>{profileSuccess}</div>}
              {profileError && <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '14px' }}>{profileError}</div>}
              <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{getTranslation('fullName')}</label>
                  <input type="text" value={profileName} onChange={(e) => setProfileName(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{getTranslation('emailAddress')}</label>
                  <input type="email" value={profileEmail} onChange={(e) => setProfileEmail(e.target.value)} style={inputStyle} />
                </div>
                <button
                  type="submit"
                  disabled={profileLoading}
                  style={{ alignSelf: 'flex-start', padding: '10px 20px', borderRadius: '10px', background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)', color: 'white', fontWeight: 600 }}
                >
                  {profileLoading ? getTranslation('loadingSave') : getTranslation('saveChanges')}
                </button>
              </form>
            </div>

            <div className="glass-card">
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
                <Lock size={20} color="#f43f5e" />
                {getTranslation('securityTitle')}
              </h3>
              {securitySuccess && <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '14px' }}>{securitySuccess}</div>}
              {securityError && <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '14px' }}>{securityError}</div>}
              <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{getTranslation('currentPassword')}</label>
                  <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{getTranslation('newPassword')}</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{getTranslation('confirmPassword')}</label>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={inputStyle} />
                </div>
                <button
                  type="submit"
                  disabled={securityLoading}
                  style={{ alignSelf: 'flex-start', padding: '10px 20px', borderRadius: '10px', background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)', color: 'white', fontWeight: 600 }}
                >
                  {securityLoading ? getTranslation('loadingPassword') : getTranslation('updatePassword')}
                </button>
              </form>
            </div>
          </div>

          <div className="glass-card" style={{ height: 'fit-content' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
              <Palette size={20} color="#10b981" />
              {getTranslation('preferencesTitle')}
            </h3>
            {prefSuccess && <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '14px' }}>{prefSuccess}</div>}
            <form onSubmit={handleSavePreferences} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '8px' }}>{getTranslation('themeLabel')}</label>
                <select
                  value={theme}
                  onChange={(e) => { setTheme(e.target.value); localStorage.setItem('theme', e.target.value); }}
                  style={inputStyle}
                >
                  <option value="light">{getTranslation('themeLight')}</option>
                  <option value="nebula-dark">{getTranslation('themeNebulaDark')}</option>
                  <option value="deep-emerald">{getTranslation('themeDeepEmerald')}</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '8px' }}>
                    <Coins size={14} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} />
                    {getTranslation('currencyLabel')}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => { setCurrency(e.target.value); localStorage.setItem('currency', e.target.value); }}
                    style={inputStyle}
                  >
                    <option value="VND">VNĐ (đ)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '8px' }}>{getTranslation('languageLabel')}</label>
                  <select
                    value={language}
                    onChange={(e) => { setLanguage(e.target.value); localStorage.setItem('language', e.target.value); }}
                    style={inputStyle}
                  >
                    <option value="vi">Tiếng Việt</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                style={{ padding: '12px 20px', borderRadius: '10px', background: 'linear-gradient(135deg, #10b981 0%, #14b8a6 100%)', color: 'white', fontWeight: 700, width: '100%' }}
              >
                {getTranslation('savePreferences')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: CÀI ĐẶT DANH MỤC (THÊM / XÓA) */}
      {currentTab === 'categories' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Tags size={20} color="#3b82f6" />
              {isVi ? 'Thêm danh mục Thu / Chi mới' : 'Add Custom Category'}
            </h3>
            {catFeedback.text && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                marginBottom: '14px',
                fontSize: '0.88rem',
                background: catFeedback.type === 'error' ? 'rgba(244,63,94,0.1)' : 'rgba(16,185,129,0.1)',
                color: catFeedback.type === 'error' ? '#f43f5e' : '#10b981'
              }}>
                {catFeedback.text}
              </div>
            )}
            <form onSubmit={handleAddCategory} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                    {isVi ? 'Tên danh mục' : 'Category Name'}
                  </label>
                  <input
                    type="text"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder={isVi ? 'VD: Đầu tư chứng khoán, Tiền làm thêm...' : 'e.g. Side Income, Coffee...'}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                    {isVi ? 'Loại giao dịch' : 'Type'}
                  </label>
                  <select value={catType} onChange={(e) => setCatType(e.target.value)} style={inputStyle}>
                    <option value="expense">{isVi ? 'Chi tiêu (Expense)' : 'Expense'}</option>
                    <option value="income">{isVi ? 'Thu nhập (Income)' : 'Income'}</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)' }}>{isVi ? 'Màu nhãn:' : 'Color:'}</span>
                {COLOR_SWATCHES.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setCatColor(col)}
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: col,
                      border: catColor === col ? '3px solid var(--text-dark)' : '2px solid transparent'
                    }}
                    aria-label={col}
                  />
                ))}
                <input
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  style={{ width: '34px', height: '28px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <button
                  type="submit"
                  style={{
                    marginLeft: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 18px',
                    borderRadius: '10px',
                    background: 'var(--gradient-savings)',
                    color: 'white',
                    fontWeight: 600
                  }}
                >
                  <Plus size={16} />
                  {isVi ? 'Thêm danh mục' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>

          <div className="settings-grid">
            {renderCategoryGroup('expense', isVi ? 'Danh mục Chi tiêu' : 'Expense Categories', '#f43f5e')}
            {renderCategoryGroup('income', isVi ? 'Danh mục Thu nhập' : 'Income Categories', '#10b981')}
          </div>
        </div>
      )}

      {/* TAB 3: CHIA SẺ DỮ LIỆU */}
      {currentTab === 'sharing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="settings-grid">
            {/* Form chia sẻ cho người khác */}
            <div className="glass-card">
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <Share2 size={20} color="#3b82f6" />
                {isVi ? 'Chia sẻ dữ liệu cho người khác' : 'Share Financial Data'}
              </h3>
              {shareStatusMsg.text && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '10px',
                  marginBottom: '14px',
                  fontSize: '0.86rem',
                  background: shareStatusMsg.type === 'error' ? 'rgba(244,63,94,0.1)' : 'rgba(16,185,129,0.1)',
                  color: shareStatusMsg.type === 'error' ? '#f43f5e' : '#10b981'
                }}>
                  {shareStatusMsg.text}
                </div>
              )}
              <form onSubmit={handleCreateShare} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                    {isVi ? 'Email người nhận (chế độ chỉ xem)' : 'Recipient Email (Read-only)'}
                  </label>
                  <input
                    type="email"
                    required
                    value={shareEmail}
                    onChange={(e) => setShareEmail(e.target.value)}
                    placeholder="nguoinhan@example.com"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                    {isVi ? 'Phạm vi chia sẻ' : 'Sharing Scope'}
                  </label>
                  <select value={shareScope} onChange={(e) => setShareScope(e.target.value)} style={inputStyle}>
                    {Object.entries(SHARE_SCOPE_LABELS).map(([k, labels]) => (
                      <option key={k} value={k}>{isVi ? labels.vi : labels.en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                    {isVi ? 'Ghi chú (không bắt buộc)' : 'Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={shareNote}
                    onChange={(e) => setShareNote(e.target.value)}
                    placeholder={isVi ? 'VD: Chia sẻ chi tiêu gia đình tháng này' : 'e.g. Monthly household summary'}
                    style={inputStyle}
                  />
                </div>
                <button
                  type="submit"
                  style={{ padding: '11px 18px', borderRadius: '10px', background: 'var(--gradient-savings)', color: 'white', fontWeight: 600 }}
                >
                  {isVi ? 'Cấp quyền xem dữ liệu' : 'Grant View Access'}
                </button>
              </form>
            </div>

            {/* Xuất file / Sao chép báo cáo nhanh */}
            <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <Download size={20} color="#10b981" />
                  {isVi ? 'Xuất dữ liệu để gửi bên ngoài' : 'Export & Quick Share'}
                </h3>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-light)', lineHeight: 1.5 }}>
                  {isVi
                    ? 'Tải bảng giao dịch tháng hiện tại dưới dạng file CSV (mở trực tiếp bằng Excel) hoặc sao chép tóm tắt thu/chi để gửi qua Zalo, Email.'
                    : 'Download your monthly transactions as an Excel-compatible CSV file or copy a quick summary for messaging.'}
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  style={{
                    flex: '1 1 180px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '11px 16px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: 'white',
                    fontWeight: 600
                  }}
                >
                  <Download size={16} />
                  {isVi ? 'Tải file CSV tháng' : 'Download Monthly CSV'}
                </button>
                <button
                  type="button"
                  onClick={handleCopySummaryText}
                  style={{
                    flex: '1 1 180px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '11px 16px',
                    borderRadius: '10px',
                    background: 'var(--input-bg)',
                    border: '1px solid var(--input-border)',
                    color: 'var(--text-dark)',
                    fontWeight: 600
                  }}
                >
                  {copiedSummary ? <Check size={16} color="#10b981" /> : <Copy size={16} />}
                  {copiedSummary ? (isVi ? 'Đã sao chép!' : 'Copied!') : (isVi ? 'Sao chép tóm tắt' : 'Copy Summary')}
                </button>
              </div>
            </div>
          </div>

          <div className="settings-grid">
            {/* Danh sách đang chia sẻ */}
            <div className="glass-card">
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '14px' }}>
                {isVi ? 'Người bạn đang chia sẻ' : 'Shared By You'} ({sharesOutgoing.length})
              </h3>
              {sharesOutgoing.length === 0 ? (
                <div style={{ color: 'var(--text-light)', fontSize: '0.9rem', padding: '16px 0' }}>
                  {isVi ? 'Bạn chưa chia sẻ dữ liệu với ai.' : 'You have not shared data with anyone yet.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {sharesOutgoing.map((s) => (
                    <div key={s.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{s.recipient_name ? `${s.recipient_name} (${s.recipient_email})` : s.recipient_email}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '3px' }}>
                          {SHARE_SCOPE_LABELS[s.scope]?.[isVi ? 'vi' : 'en']} • {s.status === 'active' ? (isVi ? 'Đang hoạt động' : 'Active') : (isVi ? 'Đã thu hồi' : 'Revoked')}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {s.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeShare(s.id)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', background: 'rgba(245,158,11,0.12)', color: '#d97706', fontSize: '0.8rem', fontWeight: 600 }}
                          >
                            <Ban size={13} /> {isVi ? 'Thu hồi' : 'Revoke'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteShare(s.id)}
                          style={{ padding: '6px 8px', borderRadius: '8px', background: 'rgba(244,63,94,0.1)', color: '#f43f5e' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Danh sách được chia sẻ với tôi */}
            <div className="glass-card">
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: '14px' }}>
                {isVi ? 'Dữ liệu được chia sẻ với bạn' : 'Shared With You'} ({sharesIncoming.length})
              </h3>
              {sharesIncoming.length === 0 ? (
                <div style={{ color: 'var(--text-light)', fontSize: '0.9rem', padding: '16px 0' }}>
                  {isVi ? 'Chưa có ai chia sẻ dữ liệu với tài khoản này.' : 'No shared records yet.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {sharesIncoming.map((s) => (
                    <div key={s.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{s.owner_name} ({s.owner_email})</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '3px' }}>
                          {SHARE_SCOPE_LABELS[s.scope]?.[isVi ? 'vi' : 'en']} {s.note ? `• ${s.note}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleViewSharedData(s.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', background: 'rgba(59,130,246,0.14)', color: '#3b82f6', fontSize: '0.82rem', fontWeight: 600 }}
                      >
                        <Eye size={14} /> {isVi ? 'Xem dữ liệu' : 'View'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {sharedPreview && (
            <div className="glass-card" style={{ border: '1px solid rgba(59,130,246,0.35)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
                  {isVi ? `Dữ liệu của ${sharedPreview.share.owner_name}` : `${sharedPreview.share.owner_name}'s Shared Data`}
                </h3>
                <button type="button" onClick={() => setSharedPreview(null)} style={{ color: 'var(--text-light)' }}><X size={18} /></button>
              </div>
              {sharedPreview.summary && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '16px' }}>
                  <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--input-bg)' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>{isVi ? 'Tổng thu' : 'Income'}</div>
                    <div style={{ fontWeight: 700, color: '#10b981' }}>{formatCurrency(sharedPreview.summary.totalIncome, currency, language)}</div>
                  </div>
                  <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--input-bg)' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>{isVi ? 'Tổng chi' : 'Expense'}</div>
                    <div style={{ fontWeight: 700, color: '#f43f5e' }}>{formatCurrency(sharedPreview.summary.totalExpense, currency, language)}</div>
                  </div>
                  <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--input-bg)' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>{isVi ? 'Chênh lệch' : 'Net Balance'}</div>
                    <div style={{ fontWeight: 700, color: '#3b82f6' }}>{formatCurrency(sharedPreview.summary.netBalance, currency, language)}</div>
                  </div>
                </div>
              )}
              {sharedPreview.transactions?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                  {sharedPreview.transactions.map((t) => (
                    <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '10px', background: 'var(--input-bg)', fontSize: '0.88rem' }}>
                      <span>{new Date(t.date).toLocaleDateString(isVi ? 'vi-VN' : 'en-US')} • <strong>{t.category_name}</strong> {t.description ? `(${t.description})` : ''}</span>
                      <span style={{ fontWeight: 700, color: t.type === 'income' ? '#10b981' : '#f43f5e' }}>
                        {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount, currency, language)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: LỜI NHẮC NHỞ */}
      {currentTab === 'reminders' && (
        <div className="settings-grid">
          <div className="glass-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <BellRing size={20} color="#f59e0b" />
                {isVi ? 'Tạo lời nhắc nhở' : 'Create Reminder'}
              </h3>
              {notifPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={handleRequestNotifPermission}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '99px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    background: notifPerm === 'granted' ? 'rgba(16,185,129,0.14)' : 'rgba(59,130,246,0.14)',
                    color: notifPerm === 'granted' ? '#10b981' : '#3b82f6'
                  }}
                >
                  {notifPerm === 'granted'
                    ? (isVi ? '✓ Đã bật thông báo trình duyệt' : '✓ Browser Notifications On')
                    : (isVi ? 'Bật thông báo trình duyệt' : 'Enable Browser Notifications')}
                </button>
              )}
            </div>

            {remMsg.text && (
              <div style={{
                padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontSize: '0.86rem',
                background: remMsg.type === 'error' ? 'rgba(244,63,94,0.1)' : 'rgba(16,185,129,0.1)',
                color: remMsg.type === 'error' ? '#f43f5e' : '#10b981'
              }}>
                {remMsg.text}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
              {[
                isVi ? 'Ghi chép thu chi cuối ngày' : 'Log daily expenses',
                isVi ? 'Thanh toán tiền điện nước / trọ' : 'Pay monthly bills',
                isVi ? 'Kiểm tra hạn mức ngân sách' : 'Review monthly budget'
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRemTitle(preset)}
                  style={{ padding: '5px 10px', borderRadius: '99px', fontSize: '0.76rem', background: 'var(--input-bg)', border: '1px solid var(--input-border)', color: 'var(--text-dark)' }}
                >
                  + {preset}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddReminder} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>
                  {isVi ? 'Tiêu đề lời nhắc' : 'Reminder Title'}
                </label>
                <input type="text" value={remTitle} onChange={(e) => setRemTitle(e.target.value)} placeholder={isVi ? 'VD: Nhắc ghi chép chi tiêu lúc 20h' : 'e.g. Daily expense log'} style={inputStyle} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Loại nhắc' : 'Type'}</label>
                  <select value={remType} onChange={(e) => setRemType(e.target.value)} style={inputStyle}>
                    <option value="daily_log">{isVi ? 'Ghi thu/chi' : 'Log Expense'}</option>
                    <option value="bill">{isVi ? 'Hóa đơn' : 'Bill'}</option>
                    <option value="budget">{isVi ? 'Ngân sách' : 'Budget'}</option>
                    <option value="custom">{isVi ? 'Khác' : 'Custom'}</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Giờ nhắc' : 'Time'}</label>
                  <input type="time" value={remTime} onChange={(e) => setRemTime(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Lặp lại' : 'Repeat'}</label>
                  <select value={remRepeat} onChange={(e) => setRemRepeat(e.target.value)} style={inputStyle}>
                    {Object.entries(REPEAT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{isVi ? v.vi : v.en}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Ghi chú' : 'Note'}</label>
                <input type="text" value={remNote} onChange={(e) => setRemNote(e.target.value)} placeholder={isVi ? 'Chi tiết nhắc nhở...' : 'Optional details...'} style={inputStyle} />
              </div>

              <button type="submit" style={{ padding: '11px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: 'white', fontWeight: 600 }}>
                {isVi ? 'Lưu lời nhắc nhở' : 'Save Reminder'}
              </button>
            </form>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '1.12rem', fontWeight: 700, marginBottom: '16px' }}>
              {isVi ? 'Danh sách lời nhắc của bạn' : 'Your Reminders'} ({reminders.length})
            </h3>
            {reminders.length === 0 ? (
              <div style={{ color: 'var(--text-light)', fontSize: '0.9rem', padding: '20px 0' }}>
                {isVi ? 'Chưa có lời nhắc nào. Thêm lời nhắc để FinApp thông báo qua chuông & trình duyệt.' : 'No reminders yet.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {reminders.map((r) => (
                  <div key={r.id} style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', opacity: r.is_enabled ? 1 : 0.6 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--text-dark)' }}>{r.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '3px' }}>
                        {r.reminder_time} • {REPEAT_LABELS[r.repeat_rule]?.[isVi ? 'vi' : 'en']} {r.note ? `• ${r.note}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => handleToggleReminder(r)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '99px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          background: r.is_enabled ? 'rgba(16,185,129,0.15)' : 'rgba(148,163,184,0.2)',
                          color: r.is_enabled ? '#10b981' : 'var(--text-light)'
                        }}
                      >
                        {r.is_enabled ? (isVi ? 'Đang bật' : 'On') : (isVi ? 'Đang tắt' : 'Off')}
                      </button>
                      <button type="button" onClick={() => handleDeleteReminder(r.id)} style={{ padding: '6px', borderRadius: '8px', background: 'rgba(244,63,94,0.1)', color: '#f43f5e' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: ĐIỀU KHOẢN, CHÍNH SÁCH BẢO MẬT, VỀ CHÚNG TÔI & PHẢN HỒI */}
      {currentTab === 'legal' && (
        <div className="settings-grid">
          {/* Điều khoản sử dụng, Chính sách bảo mật, Về chúng tôi */}
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {[
                { key: 'terms', icon: FileText, label: isVi ? 'Điều khoản sử dụng' : 'Terms of Use' },
                { key: 'privacy', icon: ShieldCheck, label: isVi ? 'Chính sách bảo mật' : 'Privacy Policy' },
                { key: 'about', icon: Info, label: isVi ? 'Về chúng tôi' : 'About Us' }
              ].map((docBtn) => {
                const IconComp = docBtn.icon;
                const active = activeDocKey === docBtn.key;
                return (
                  <button
                    key={docBtn.key}
                    type="button"
                    onClick={() => setActiveDocKey(docBtn.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 13px',
                      borderRadius: '10px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      background: active ? 'rgba(59,130,246,0.15)' : 'var(--input-bg)',
                      color: active ? '#3b82f6' : 'var(--text-dark)',
                      border: active ? '1px solid rgba(59,130,246,0.4)' : '1px solid var(--input-border)'
                    }}
                  >
                    <IconComp size={15} />
                    {docBtn.label}
                  </button>
                );
              })}
            </div>

            <div style={{ padding: '16px', borderRadius: '16px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-dark)' }}>{activeDoc.title}</h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>{activeDoc.updated}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {activeDoc.sections.map((sec, idx) => (
                  <div key={idx}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-dark)', marginBottom: '4px' }}>{sec.heading}</div>
                    <div style={{ fontSize: '0.87rem', color: 'var(--text-light)', lineHeight: 1.55, whiteSpace: 'pre-line' }}>{sec.body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Phản hồi người dùng */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="glass-card">
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <MessageSquareHeart size={20} color="#ec4899" />
                {isVi ? 'Gửi phản hồi & Đánh giá' : 'Send Feedback'}
              </h3>
              {fbStatus.text && (
                <div style={{
                  padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', fontSize: '0.86rem',
                  background: fbStatus.type === 'error' ? 'rgba(244,63,94,0.1)' : 'rgba(16,185,129,0.1)',
                  color: fbStatus.type === 'error' ? '#f43f5e' : '#10b981'
                }}>
                  {fbStatus.text}
                </div>
              )}
              <form onSubmit={handleSubmitFeedback} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Loại góp ý' : 'Category'}</label>
                    <select value={fbCategory} onChange={(e) => setFbCategory(e.target.value)} style={inputStyle}>
                      {FEEDBACK_TYPES.map((ft) => (
                        <option key={ft.value} value={ft.value}>{isVi ? ft.vi : ft.en}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Đánh giá trải nghiệm' : 'Rating'}</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 0' }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button key={star} type="button" onClick={() => setFbRating(star)} style={{ padding: '2px' }} aria-label={`${star} stars`}>
                          <Star size={22} fill={star <= fbRating ? '#f59e0b' : 'none'} color={star <= fbRating ? '#f59e0b' : '#94a3b8'} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Tiêu đề' : 'Subject'}</label>
                  <input type="text" value={fbSubject} onChange={(e) => setFbSubject(e.target.value)} placeholder={isVi ? 'VD: Góp ý về nhập liệu giọng nói...' : 'Feedback subject...'} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '6px' }}>{isVi ? 'Nội dung chi tiết' : 'Message'}</label>
                  <textarea rows={4} value={fbMessage} onChange={(e) => setFbMessage(e.target.value)} placeholder={isVi ? 'Mô tả chi tiết trải nghiệm hoặc điều bạn muốn cải thiện...' : 'Share your thoughts...'} style={{ ...inputStyle, resize: 'vertical' }} />
                </div>
                <button type="submit" style={{ padding: '11px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #ec4899, #8b5cf6)', color: 'white', fontWeight: 600 }}>
                  {isVi ? 'Gửi phản hồi' : 'Submit Feedback'}
                </button>
              </form>
            </div>

            {fbList.length > 0 && (
              <div className="glass-card">
                <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '12px' }}>{isVi ? 'Phản hồi bạn đã gửi' : 'Your Submitted Feedback'}</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '240px', overflowY: 'auto' }}>
                  {fbList.map((f) => (
                    <div key={f.id} style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--input-bg)', border: '1px solid var(--input-border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{f.subject}</span>
                        <span style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: 700 }}>{'★'.repeat(f.rating)}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginTop: '4px' }}>{f.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsView;
