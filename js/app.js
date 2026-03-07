// ============================================
//  app.js  –  Core: Auth Guard, Drawer, Nav, Theme, Toast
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

async function initApp(user) {
  // Set user info everywhere
  const displayName = user.displayName || user.email.split('@')[0];
  document.querySelectorAll('.js-user-name').forEach(el => el.textContent = displayName);
  document.querySelectorAll('.js-user-email').forEach(el => el.textContent = user.email);
  document.querySelectorAll('.js-user-initial').forEach(el => el.textContent = displayName.charAt(0).toUpperCase());

  // Load theme preference from Firestore
  try {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists && doc.data().theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      const tog = document.getElementById('themeToggle');
      if (tog) tog.checked = true;
    }
  } catch (e) { /* ignore */ }

  navigateTo('dashboard');
}

// ── Drawer ──
const drawerOverlay = document.getElementById('drawerOverlay');
const sidebar       = document.getElementById('sidebar');
const menuBtn       = document.getElementById('menuBtn');

function openSidebar()  {
  sidebar?.classList.add('open');
  drawerOverlay?.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeSidebar() {
  sidebar?.classList.remove('open');
  drawerOverlay?.classList.remove('open');
  document.body.style.overflow = '';
}

menuBtn?.addEventListener('click', openSidebar);
drawerOverlay?.addEventListener('click', closeSidebar);

// ── Navigation ──
document.querySelectorAll('.nav-link[data-section]').forEach(item => {
  item.addEventListener('click', () => {
    navigateTo(item.dataset.section);
    closeSidebar();
  });
});

window.navigateTo = function(section) {
  // Update active nav items
  document.querySelectorAll('.nav-link').forEach(n => n.classList.remove('active'));
  document.querySelectorAll(`.nav-link[data-section="${section}"]`).forEach(n => n.classList.add('active'));

  // Show correct section
  document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`section-${section}`);
  if (target) target.classList.add('active');

  // Update header title
  const label = document.querySelector(`.nav-link[data-section="${section}"] .nav-label`);
  const headerTitle = document.getElementById('headerTitle');
  if (headerTitle && label) headerTitle.textContent = label.textContent.trim();

  // Load data for section
  loadSection(section);
};

function loadSection(section) {
  switch (section) {
    case 'dashboard':  window.loadDashboard?.();  break;
    case 'expenses':   window.loadExpenses?.();   break;
    case 'categories': window.loadCategories?.(); break;
    case 'paid-by':    window.loadPaidBy?.();     break;
    case 'types':      window.loadTypes?.();      break;
    case 'settings':   window.loadSettings?.();   break;
  }
}

// ── Theme Toggle ──
const themeToggle = document.getElementById('themeToggle');
themeToggle?.addEventListener('change', async () => {
  const isDark = themeToggle.checked;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  if (window.currentUser) {
    try {
      await db.collection('users').doc(window.currentUser.uid).set(
        { theme: isDark ? 'dark' : 'light' }, { merge: true }
      );
    } catch (e) { /* ignore */ }
  }
});

// ── Logout ──
function doLogout() {
  auth.signOut().then(() => { window.location.href = 'pages/auth.html'; });
}
document.getElementById('logoutBtn')?.addEventListener('click', doLogout);
document.getElementById('logoutBtnSidebar')?.addEventListener('click', doLogout);
document.getElementById('logoutBtnSettings')?.addEventListener('click', doLogout);

// ── Toast ──
window.showToast = function(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
};

// ── Modal helpers ──
window.openModal = function(id) { document.getElementById(id)?.classList.add('open'); };
window.closeModal = function(id) { document.getElementById(id)?.classList.remove('open'); };

document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});