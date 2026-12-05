import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { 
  LayoutDashboard, 
  Wallet,
  Users,
  Briefcase,
  PieChart as PieChartIcon, 
  Settings, 
  LogOut,
  Bell,
  Component,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import './App.css';
import CalendarWidget from './CalendarWidget';
import SummaryStats from './SummaryStats';
import Login from './Login';
import Transactions from './Transactions';
import { getTranslation, formatCurrency } from './utils';
import { apiUrl } from './apiConfig';

const FinBot = lazy(() => import('./FinBot'));
const WalletsAndBudgets = lazy(() => import('./WalletsAndBudgets'));
const GroupFinance = lazy(() => import('./GroupFinance'));
const ProjectFinance = lazy(() => import('./ProjectFinance'));
const Reports = lazy(() => import('./Reports'));
const SettingsView = lazy(() => import('./SettingsView'));

function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [settingsSection, setSettingsSection] = useState('general');
  const [showBellMenu, setShowBellMenu] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem('token'));
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{"name": "User"}'));

  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const [currency, setCurrency] = useState(() => localStorage.getItem('currency') || 'VND');
  const [language, setLanguage] = useState(() => localStorage.getItem('language') || 'vi');
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState(() => {
    const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
    return savedUser.monthlyBudgetLimit !== undefined ? Number(savedUser.monthlyBudgetLimit) : 10000000;
  });
  const [savingsTargetRate, setSavingsTargetRate] = useState(() => {
    const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
    return savedUser.savingsTargetRate !== undefined ? Number(savedUser.savingsTargetRate) : 20;
  });

  useEffect(() => {
    document.body.className = '';
    if (theme === 'nebula-dark') {
      document.body.classList.add('theme-nebula-dark');
    } else if (theme === 'deep-emerald') {
      document.body.classList.add('theme-deep-emerald');
    }
  }, [theme]);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [dashboardData, setDashboardData] = useState({
    totalIncome: 0,
    totalExpense: 0,
    currentBalance: 0,
    activeReminders: [],
    budgetAlerts: [],
    expenseByCat: [],
    incomeByCat: []
  });

  const checkAuthAndFetchData = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      setIsAuthenticated(prev => {
        if (prev) return false;
        return prev;
      });
      return;
    }
    
    try {
      const [year, month] = selectedMonth.split('-');
      const res = await fetch(apiUrl(`/dashboard/summary?month=${month}&year=${year}`), {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDashboardData(data);
        if (data.monthlyBudgetLimit !== undefined) {
          setMonthlyBudgetLimit(Number(data.monthlyBudgetLimit));
        }
        if (data.savingsTargetRate !== undefined) {
          setSavingsTargetRate(Number(data.savingsTargetRate));
        }
      } else {
        // Token hết hạn hoặc không hợp lệ
        localStorage.removeItem('token');
        setIsAuthenticated(false);
      }
    } catch (err) {
      console.error('Không thể kết nối đến backend', err);
    }
  }, [selectedMonth]);

  const handleTransactionAdded = (dateString) => {
    if (dateString) {
      const newMonth = dateString.substring(0, 7); // Vd: "2026-04"
      if (newMonth !== selectedMonth) {
        setSelectedMonth(newMonth); // Cập nhật state (tự động trigger useEffect phía dưới)
      } else {
        checkAuthAndFetchData();
      }
    } else {
      checkAuthAndFetchData();
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkAuthAndFetchData();
  }, [checkAuthAndFetchData]);

  // Kiểm tra lời nhắc nhở theo giờ (khi trình duyệt đã cấp quyền Notification)
  useEffect(() => {
    if (!isAuthenticated || typeof Notification === 'undefined') return;
    const checkDueReminders = () => {
      if (Notification.permission !== 'granted') return;
      const list = dashboardData.activeReminders || [];
      if (!list.length) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      list.forEach((r) => {
        if (r.reminder_time === hhmm) {
          const sentKey = `finapp_rem_${r.id}_${todayYmd}`;
          if (!localStorage.getItem(sentKey)) {
            localStorage.setItem(sentKey, '1');
            new Notification('FinApp - Lời nhắc', { body: r.note ? `${r.title} • ${r.note}` : r.title });
          }
        }
      });
    };
    const timer = setInterval(checkDueReminders, 30000);
    return () => clearInterval(timer);
  }, [isAuthenticated, dashboardData.activeReminders]);

  const handleLogout = (e) => {
    e.preventDefault();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setIsAuthenticated(false);
    setUser({ name: 'User' });
    setMonthlyBudgetLimit(10000000);
    setSavingsTargetRate(20);
  };

  const handleLoginSuccess = () => {
    const nextUser = JSON.parse(localStorage.getItem('user') || '{"name": "User"}');
    setIsAuthenticated(true);
    setUser(nextUser);
    setMonthlyBudgetLimit(nextUser.monthlyBudgetLimit !== undefined ? Number(nextUser.monthlyBudgetLimit) : 10000000);
    setSavingsTargetRate(nextUser.savingsTargetRate !== undefined ? Number(nextUser.savingsTargetRate) : 20);
    checkAuthAndFetchData();
  };

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="app-container">
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Thanh điều hướng bên trái */}
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileNavOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-top">
          <div className="sidebar-logo">
            <Component size={30} color="#60a5fa" style={{ flexShrink: 0 }} />
            <span className="sidebar-logo-text">FinApp</span>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? (language === 'vi' ? 'Mở rộng menu' : 'Expand sidebar') : (language === 'vi' ? 'Thu gọn menu' : 'Collapse sidebar')}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>
        
        <nav className="sidebar-menu">
          <a href="#" title={getTranslation('overview')} className={`menu-item ${activeTab === 'overview' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); handleSelectTab('overview'); }}>
            <LayoutDashboard size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('overview')}</span>
          </a>
          <a href="#" title={getTranslation('walletsBudgets')} className={`menu-item ${activeTab === 'wallets' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); handleSelectTab('wallets'); }}>
            <Wallet size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('walletsBudgets')}</span>
          </a>
          <a href="#" title={getTranslation('groups')} className={`menu-item ${activeTab === 'groups' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); handleSelectTab('groups'); }}>
            <Users size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('groups')}</span>
          </a>
          <a href="#" title={getTranslation('projects')} className={`menu-item ${activeTab === 'projects' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); handleSelectTab('projects'); }}>
            <Briefcase size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('projects')}</span>
          </a>
          <a href="#" title={getTranslation('reports')} className={`menu-item ${activeTab === 'reports' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); handleSelectTab('reports'); }}>
            <PieChartIcon size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('reports')}</span>
          </a>
          <a href="#" title={getTranslation('settings')} className={`menu-item ${activeTab === 'settings' ? 'active' : ''}`} style={{ marginTop: 'auto' }} onClick={(e) => { e.preventDefault(); handleSelectTab('settings'); }}>
            <Settings size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('settings')}</span>
          </a>
          <a href="#" title={getTranslation('logout')} className="menu-item" onClick={(e) => { setMobileNavOpen(false); handleLogout(e); }}>
            <LogOut size={20} style={{ flexShrink: 0 }} />
            <span className="menu-label">{getTranslation('logout')}</span>
          </a>
        </nav>
      </aside>

      {/* Khu vực hiển thị chính */}
      <main className="main-area scrollbar-hide">
        {/* Tiêu đề trên cùng */}
        <header className="top-header animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <div className="page-title">
              {activeTab === 'overview'
                ? getTranslation('overviewReport')
                : activeTab === 'wallets'
                ? getTranslation('walletsBudgetsTitle')
                : activeTab === 'groups'
                ? getTranslation('groupFinanceTitle')
                : activeTab === 'projects'
                ? getTranslation('projectFinanceTitle')
                : activeTab === 'reports'
                ? getTranslation('detailedReports')
                : activeTab === 'settings'
                ? getTranslation('settingsTitle')
                : getTranslation('finapp')}
            </div>
          </div>
          
          <div className="header-right">
            <div className="balance-indicator">
              <span className="balance-label">{getTranslation('currentBalance')}</span>
              <span className="balance-amount">{formatCurrency(dashboardData.currentBalance, currency, language)}</span>
            </div>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="bell-trigger-btn"
                onClick={() => setShowBellMenu((prev) => !prev)}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {((dashboardData.activeReminders?.length || 0) + (dashboardData.budgetAlerts?.length || 0)) > 0 && (
                  <span className="bell-badge">
                    {(dashboardData.activeReminders?.length || 0) + (dashboardData.budgetAlerts?.length || 0)}
                  </span>
                )}
              </button>

              {showBellMenu && (
                <div className="glass-card bell-popover">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                      {language === 'vi' ? 'Lời nhắc & Cảnh báo' : 'Reminders & Alerts'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowBellMenu(false);
                        setSettingsSection('reminders');
                        handleSelectTab('settings');
                      }}
                      style={{ fontSize: '0.78rem', fontWeight: 600, color: '#3b82f6' }}
                    >
                      {language === 'vi' ? 'Cài đặt' : 'Manage'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                    {(dashboardData.budgetAlerts || []).map((b) => (
                      <div key={`b-${b.id}`} style={{ padding: '8px 10px', borderRadius: '10px', background: 'rgba(244,63,94,0.09)', fontSize: '0.8rem', color: '#f43f5e' }}>
                        <strong>{b.category_name}:</strong> {b.percent}% {language === 'vi' ? 'hạn mức' : 'of limit'}
                      </div>
                    ))}
                    {(dashboardData.activeReminders || []).map((r) => (
                      <div key={`r-${r.id}`} style={{ padding: '8px 10px', borderRadius: '10px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', fontSize: '0.8rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-dark)' }}>{r.title}</div>
                        <div style={{ color: 'var(--text-light)', marginTop: '2px' }}>{r.reminder_time} {r.note ? `• ${r.note}` : ''}</div>
                      </div>
                    ))}
                    {!(dashboardData.budgetAlerts?.length || dashboardData.activeReminders?.length) && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', padding: '12px 0', textAlign: 'center' }}>
                        {language === 'vi' ? 'Không có lời nhắc hay cảnh báo nào.' : 'No active reminders or alerts.'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="user-profile" onClick={() => { setShowBellMenu(false); handleSelectTab('settings'); }}>
              <div className="user-avatar">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="user-name">{user.name}</div>
            </div>
          </div>
        </header>

        {activeTab === 'overview' ? (
          <div className="dashboard-grid">
            {/* Cột trái - Lịch */}
            <div className="dashboard-left animate-fade-in-up" style={{ animationDelay: '0.2s' }}>
              <CalendarWidget 
                key={`${selectedMonth}-${language}-${currency}`} 
                selectedMonth={selectedMonth} 
                setSelectedMonth={setSelectedMonth} 
                transactionDays={dashboardData.transactionDays} 
                prevMonthTransactionDays={dashboardData.prevMonthTransactionDays}
                nextMonthTransactionDays={dashboardData.nextMonthTransactionDays}
                monthlyTransactions={dashboardData.recentTransactions} 
                language={language}
                currency={currency}
              />
            </div>

            {/* Cột phải - Thống kê & Biểu đồ */}
            <div className="dashboard-right">
              <div className="animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
                <SummaryStats 
                   totalIncome={dashboardData.totalIncome} 
                   totalExpense={dashboardData.totalExpense} 
                   currentBalance={dashboardData.currentBalance} 
                   monthlyBudgetLimit={monthlyBudgetLimit}
                   savingsTargetRate={savingsTargetRate}
                   language={language}
                   currency={currency}
                />
              </div>
              
              <div className="animate-fade-in-up" style={{ animationDelay: '0.4s' }}>
                <Transactions 
                   wallets={dashboardData.wallets || []}
                   onTransactionAdded={handleTransactionAdded} 
                   language={language} 
                   currency={currency} 
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="tab-page-container">
            <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-light)' }}>{language === 'vi' ? 'Đang tải...' : 'Loading...'}</div>}>
              {activeTab === 'wallets' ? (
                <WalletsAndBudgets
                  selectedMonth={selectedMonth}
                  onDataChanged={checkAuthAndFetchData}
                  monthlyBudgetLimit={monthlyBudgetLimit}
                  setMonthlyBudgetLimit={setMonthlyBudgetLimit}
                  savingsTargetRate={savingsTargetRate}
                  setSavingsTargetRate={setSavingsTargetRate}
                  language={language}
                  currency={currency}
                />
              ) : activeTab === 'groups' ? (
                <GroupFinance
                  language={language}
                  currency={currency}
                />
              ) : activeTab === 'projects' ? (
                <ProjectFinance
                  language={language}
                  currency={currency}
                />
              ) : activeTab === 'reports' ? (
                <Reports 
                  selectedMonth={selectedMonth}
                  language={language} 
                  currency={currency} 
                />
              ) : activeTab === 'settings' ? (
                <SettingsView 
                  user={user} 
                  setUser={setUser} 
                  theme={theme}
                  setTheme={setTheme}
                  currency={currency}
                  setCurrency={setCurrency}
                  language={language}
                  setLanguage={setLanguage}
                  selectedMonth={selectedMonth}
                  activeSection={settingsSection}
                  setActiveSection={setSettingsSection}
                  onDataChanged={checkAuthAndFetchData}
                />
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <Component size={48} style={{ opacity: 0.2, marginBottom: '20px' }} />
                  <p>{getTranslation('developing')}</p>
                </div>
              )}
            </Suspense>
          </div>
        )}
      </main>

      {/* Trợ lý FinBot */}
      <Suspense fallback={null}>
        <FinBot dashboardData={dashboardData} selectedMonth={selectedMonth} />
      </Suspense>
    </div>
  );
}

export default App;
