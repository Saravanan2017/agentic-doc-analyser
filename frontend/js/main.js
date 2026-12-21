/**
 * Shared UI Shell, Navigation, Toasts, Modals, and Settings Logic
 */
(function (window, document) {
  'use strict';

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'layout-dashboard' },
    { id: 'upload', label: 'Upload Documents', href: 'upload.html', icon: 'upload-cloud' },
    { id: 'analyzer', label: 'Document Analyzer', href: 'analyzer.html', icon: 'file-search' },
    { id: 'chat', label: 'AI Chat Assistant', href: 'chat.html', icon: 'message-square-text' },
    { id: 'compare', label: 'Document Comparison', href: 'compare.html', icon: 'git-compare' },
    { id: 'reports', label: 'Reports', href: 'reports.html', icon: 'file-bar-chart' },
    { id: 'history', label: 'Document History', href: 'history.html', icon: 'history' },
    { id: 'settings', label: 'Settings', href: 'settings.html', icon: 'settings' }
  ];

  function getPageTitle(pageId) {
    const found = NAV_ITEMS.find((n) => n.id === pageId);
    return found ? found.label : 'Agentic Analyzer';
  }

  function getCurrentUser() {
    const session = window.ADIA_API?.getSession();
    if (session && session.user) return session.user;
    const db = window.ADIA_API?.getMockDB();
    return db ? db.user : { name: 'Vijayan', email: 'vijayan@docintel.ai', role: 'Lead AI Researcher' };
  }

  function getInitials(name) {
    return (name || 'V')
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  function renderAppShell() {
    const pageId = document.body.dataset.page;
    if (!pageId) return;

    const sidebarMount = document.getElementById('sidebar-mount');
    const topbarMount = document.getElementById('topbar-mount');
    const user = getCurrentUser();

    if (sidebarMount) {
      const navHtml = NAV_ITEMS.map(
        (item) => `
        <a href="${item.href}" class="nav-item-link ${item.id === pageId ? 'active' : ''}" aria-current="${item.id === pageId ? 'page' : 'false'}">
          <i data-lucide="${item.icon}"></i>
          <span>${item.label}</span>
        </a>`
      ).join('');

      sidebarMount.innerHTML = `
        <div class="sidebar-backdrop" id="sidebarBackdrop"></div>
        <aside class="app-sidebar" id="appSidebar" aria-label="Primary Navigation">
          <div class="sidebar-brand">
            <img src="assets/icons/logo.svg" alt="Agentic Analyzer Logo" width="34" height="34">
            <div>
              <div class="sidebar-brand-text">Vijayan AI</div>
              <div class="sidebar-brand-sub">Doc Intelligence</div>
            </div>
          </div>
          <nav class="sidebar-nav">
            <div class="sidebar-section-label">Workspace</div>
            ${navHtml}
          </nav>
          <div class="sidebar-footer">
            <button type="button" id="logoutBtn" class="nav-item-link nav-item-logout w-100 border-0 bg-transparent text-start">
              <i data-lucide="log-out"></i>
              <span>Logout</span>
            </button>
          </div>
        </aside>`;
    }

    if (topbarMount) {
      topbarMount.innerHTML = `
        <header class="app-topbar">
          <div class="d-flex align-items-center gap-3">
            <button type="button" id="sidebarToggleBtn" class="btn btn-outline-subtle d-lg-none p-2" aria-label="Toggle navigation menu">
              <i data-lucide="menu" style="width:20px;height:20px;"></i>
            </button>
            <h1 class="topbar-title">${getPageTitle(pageId)}</h1>
          </div>
          <div class="d-flex align-items-center gap-3">
            <span class="badge-soft badge-soft-primary d-none d-sm-inline-flex">
              <i data-lucide="sparkles" style="width:14px;height:14px;"></i>
              AI Engine Ready
            </span>
            <div class="dropdown">
              <button class="user-avatar-pill dropdown-toggle border-0" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                <span class="user-avatar-circle">${getInitials(user.name)}</span>
                <span class="d-none d-md-inline fw-600 text-navy" style="font-size:0.86rem;">${escapeHtml(user.name)}</span>
              </button>
              <ul class="dropdown-menu dropdown-menu-end shadow-sm border">
                <li class="px-3 py-2 border-bottom">
                  <div class="fw-600" style="font-size:0.88rem;">${escapeHtml(user.name)}</div>
                  <div class="text-muted-custom" style="font-size:0.78rem;">${escapeHtml(user.email)}</div>
                </li>
                <li><a class="dropdown-item py-2" href="settings.html">Account Settings</a></li>
                <li><hr class="dropdown-divider"></li>
                <li><button class="dropdown-item py-2 text-danger" type="button" id="topbarLogoutBtn">Logout</button></li>
              </ul>
            </div>
          </div>
        </header>`;
    }

    bindShellEvents();
    refreshIcons();
  }

  function bindShellEvents() {
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const toggleBtn = document.getElementById('sidebarToggleBtn');

    function closeSidebar() {
      sidebar?.classList.remove('open');
      backdrop?.classList.remove('show');
    }

    toggleBtn?.addEventListener('click', () => {
      sidebar?.classList.toggle('open');
      backdrop?.classList.toggle('show');
    });

    backdrop?.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSidebar();
    });

    const handleLogout = () => {
      window.ADIA_API?.clearSession();
      showToast('Signed out successfully.', 'info');
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 450);
    };

    document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
    document.getElementById('topbarLogoutBtn')?.addEventListener('click', handleLogout);
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container-custom';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const iconMap = {
      success: 'check-circle-2',
      error: 'alert-circle',
      warning: 'alert-triangle',
      info: 'info'
    };

    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    toast.innerHTML = `
      <i data-lucide="${iconMap[type] || 'info'}" style="width:20px;height:20px;flex-shrink:0;margin-top:2px;"></i>
      <div class="flex-grow-1" style="font-size:0.88rem;font-weight:500;">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-sm" aria-label="Close"></button>
    `;

    toast.querySelector('.btn-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);
    refreshIcons();

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3600);
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* Settings Page Controller */
  function initSettingsPage() {
    if (document.body.dataset.page !== 'settings') return;
    const db = window.ADIA_API.getMockDB();
    const profileForm = document.getElementById('profileForm');
    const passwordForm = document.getElementById('passwordForm');
    const prefsForm = document.getElementById('preferencesForm');

    if (profileForm) {
      document.getElementById('settingsName').value = db.user.name;
      document.getElementById('settingsEmail').value = db.user.email;
      document.getElementById('settingsRole').value = db.user.role || 'Researcher';

      profileForm.addEventListener('submit', (e) => {
        e.preventDefault();
        db.user.name = document.getElementById('settingsName').value.trim();
        db.user.email = document.getElementById('settingsEmail').value.trim();
        db.user.role = document.getElementById('settingsRole').value.trim();
        window.ADIA_API.saveMockDB(db);
        const session = window.ADIA_API.getSession();
        if (session) {
          session.user = { ...session.user, name: db.user.name, email: db.user.email, role: db.user.role };
          window.ADIA_API.setSession(session);
        }
        showToast('Profile updated successfully.', 'success');
        renderAppShell();
      });
    }

    if (passwordForm) {
      passwordForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const next = document.getElementById('newPassword').value;
        const confirm = document.getElementById('confirmNewPassword').value;
        if (next.length < 6) {
          showToast('New password must be at least 6 characters.', 'error');
          return;
        }
        if (next !== confirm) {
          showToast('Passwords do not match.', 'error');
          return;
        }
        passwordForm.reset();
        showToast('Password updated successfully.', 'success');
      });
    }

    if (prefsForm) {
      document.getElementById('notifEmailSummary').checked = !!db.user.notifications?.emailSummary;
      document.getElementById('notifAnalysisAlerts').checked = !!db.user.notifications?.analysisAlerts;
      document.getElementById('prefAutoAnalyze').checked = !!db.user.preferences?.autoAnalyze;

      prefsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        db.user.notifications = {
          emailSummary: document.getElementById('notifEmailSummary').checked,
          analysisAlerts: document.getElementById('notifAnalysisAlerts').checked
        };
        db.user.preferences = {
          autoAnalyze: document.getElementById('prefAutoAnalyze').checked
        };
        window.ADIA_API.saveMockDB(db);
        showToast('Preferences saved.', 'success');
      });
    }

    document.getElementById('resetDemoDataBtn')?.addEventListener('click', () => {
      localStorage.removeItem('adia_mock_db_v1');
      showToast('Demo workspace data restored to defaults.', 'info');
      setTimeout(() => window.location.reload(), 600);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderAppShell();
    initSettingsPage();
    refreshIcons();
  });

  window.ADIA_UI = {
    showToast,
    refreshIcons,
    escapeHtml,
    renderAppShell
  };
})(window, document);

