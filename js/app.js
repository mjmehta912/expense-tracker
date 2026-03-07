// ============================================
//  app.js  –  Core App: Drawer, Nav, Theme, Toast
// ============================================

// ── Auth Guard ──
auth.onAuthStateChanged(user => {
  if (!user) {
    window.location.href = 'pages/auth.html';
    return;
  }
  window.currentUser = user;
  initApp(user);
});

function initApp(user) {
  // Set user info in drawer
  const displayName = user.displayName || user.email.split('@')[0];
  document.querySelectorAll('.user-display-name').forEach(el => {
    el.textContent = displayName;
  });
  document.querySelectorAll('.user-display-email').forEach(el => {
    el.textContent = user.email;
  });
  document.querySelectorAll('.user-avatar-initial').forEach(el => {
    el.textContent = displayName.charAt(0).toUpperCase();
  });

  // Load user theme preference
  db.collection('users').doc(user.uid).get().then(doc => {
    if (doc.exists && doc.data().theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      const toggleEl = document.getElementById('themeToggle');
      if (toggleEl) toggleEl.checked = true;
    }
  });

  // Navigate to default section
  navigateTo('dashboard');
}

// ── Drawer ──
const drawerOverlay = document.getElementById('drawerOverlay');
const drawer        = document.getElementById('drawer');
const menuBtn       = document.getElementById('menuBtn');
const closeDrawer   = document.getElementById('closeDrawer');

function openDrawerFn()  {
  drawer?.classList.add('open');
  drawerOverlay?.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeDrawerFn() {
  drawer?.classList.remove('open');
  drawerOverlay?.classList.remove('open');
  document.body.style.overflow = '';
}

menuBtn?.addEventListener('click', openDrawerFn);
closeDrawer?.addEventListener('click', closeDrawerFn);
drawerOverlay?.addEventListener('click', closeDrawerFn);

// ── Navigation ──
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
  item.addEventListener('click', () => {
    const section = item.dataset.section;
    navigateTo(section);
    closeDrawerFn();
  });
});

function navigateTo(section) {
  // Update active nav
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll(`.nav-item[data-section="${section}"]`).forEach(n => {
    n.classList.add('active');
  });

  // Show correct section
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`section-${section}`);
  if (target) {
    target.classList.add('active');
    // Update header title
    const label = document.querySelector(`.nav-item[data-section="${section}"] .nav-label`);
    const headerTitle = document.getElementById('headerTitle');
    if (headerTitle && label) headerTitle.textContent = label.textContent;
  }

  // Load section data
  loadSection(section);
}

function loadSection(section) {
  switch(section) {
    case 'dashboard':   window.loadDashboard?.();   break;
    case 'expenses':    window.loadExpenses?.();     break;
    case 'categories':  window.loadCategories?.();   break;
    case 'paid-by':     window.loadPaidBy?.();       break;
    case 'types':       window.loadTypes?.();        break;
    case 'settings':    window.loadSettings?.();     break;
  }
}

// ── Theme ──
const themeToggle = document.getElementById('themeToggle');
themeToggle?.addEventListener('change', async () => {
  const isDark = themeToggle.checked;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  if (window.currentUser) {
    await db.collection('users').doc(window.currentUser.uid).update({
      theme: isDark ? 'dark' : 'light'
    });
  }
});

// ── Logout ──
document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  await auth.signOut();
  window.location.href = 'pages/auth.html';
});
document.getElementById('logoutBtnDrawer')?.addEventListener('click', async () => {
  await auth.signOut();
  window.location.href = 'pages/auth.html';
});

// ── Toast ──
window.showToast = function(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
};

// ── Generic CRUD Modal ──
window.openModal = function(modalId)  {
  document.getElementById(modalId)?.classList.add('open');
};
window.closeModal = function(modalId) {
  document.getElementById(modalId)?.classList.remove('open');
};

// Close modal on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});
