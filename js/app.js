// ============================================
//  app.js  – Core: Auth, Sidebar, Nav, Theme, Toast, Confirm
// ============================================

auth.onAuthStateChanged(user => {
  if (!user) { window.location.href = 'pages/auth.html'; return; }
  window.currentUser = user;
  initApp(user);
});

async function initApp(user) {
  const name = user.displayName || user.email.split('@')[0];
  document.querySelectorAll('.js-name').forEach(el => el.textContent = name);
  document.querySelectorAll('.js-email').forEach(el => el.textContent = user.email);
  document.querySelectorAll('.js-initial').forEach(el => el.textContent = name.charAt(0).toUpperCase());

  try {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists && doc.data().theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      const tog = document.getElementById('themeToggle');
      if (tog) tog.checked = true;
    }
  } catch (e) {}

  navigateTo('dashboard');
}

// ── Sidebar ──
const overlay  = document.getElementById('sidebarOverlay');
const sidebar  = document.getElementById('sidebar');
const menuBtn  = document.getElementById('menuBtn');

function openSidebar() {
  sidebar?.classList.add('open');
  overlay?.classList.add('show');
  document.body.style.overflow = 'hidden';
}
function closeSidebar() {
  sidebar?.classList.remove('open');
  overlay?.classList.remove('show');
  document.body.style.overflow = '';
}

menuBtn?.addEventListener('click', openSidebar);
// Both click and touchend for overlay so it closes fast on mobile
overlay?.addEventListener('click', closeSidebar);
overlay?.addEventListener('touchend', (e) => { e.preventDefault(); closeSidebar(); });

// ── Navigation ──
document.querySelectorAll('.sb-link[data-sec]').forEach(btn => {
  btn.addEventListener('click', () => { navigateTo(btn.dataset.sec); closeSidebar(); });
});

window.navigateTo = function(sec) {
  document.querySelectorAll('.sb-link').forEach(b => b.classList.remove('active'));
  document.querySelectorAll(`.sb-link[data-sec="${sec}"]`).forEach(b => b.classList.add('active'));

  document.querySelectorAll('.page-sec').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`sec-${sec}`);
  if (target) target.classList.add('active');

  const lbl = document.querySelector(`.sb-link[data-sec="${sec}"] .sb-lbl`);
  const title = document.getElementById('pageTitle');
  if (title && lbl) title.textContent = lbl.textContent;

  switch (sec) {
    case 'dashboard':  window.loadDashboard?.();  break;
    case 'expenses':   window.loadExpenses?.();   break;
    case 'categories': window.loadCategories?.(); break;
    case 'paid-by':    window.loadPaidBy?.();     break;
    case 'types':      window.loadTypes?.();      break;
    case 'settings':   window.loadSettings?.();   break;
  }
};

// ── Theme ──
document.getElementById('themeToggle')?.addEventListener('change', async function() {
  const dark = this.checked;
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  if (window.currentUser) {
    try { await db.collection('users').doc(window.currentUser.uid).set({ theme: dark ? 'dark' : 'light' }, { merge: true }); } catch(e) {}
  }
});

// ── Logout ──
function doLogout() { auth.signOut().then(() => window.location.href = 'pages/auth.html'); }
document.getElementById('logoutBtnSidebar')?.addEventListener('click', () => {
  showConfirm({
    title: 'Sign Out',
    desc: 'Are you sure you want to sign out of your account?',
    confirmText: 'Sign Out',
    danger: true,
    onConfirm: doLogout
  });
});
document.getElementById('logoutBtnSettings')?.addEventListener('click', () => {
  showConfirm({
    title: 'Sign Out',
    desc: 'Are you sure you want to sign out of your account?',
    confirmText: 'Sign Out',
    danger: true,
    onConfirm: doLogout
  });
});

// ── Modal ──
window.openModal  = id => document.getElementById(id)?.classList.add('open');
window.closeModal = id => document.getElementById(id)?.classList.remove('open');
document.querySelectorAll('.modal-bg').forEach(bg => {
  bg.addEventListener('click', e => { if (e.target === bg) bg.classList.remove('open'); });
});

// ── Custom Confirm Dialog ──
window.showConfirm = function({ title = 'Are you sure?', desc = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false, onConfirm, onCancel } = {}) {
  // Remove existing
  document.getElementById('_confirmOverlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = '_confirmOverlay';
  overlay.className = 'confirm-overlay';
  overlay.innerHTML = `
    <div class="confirm-box">
      <div class="confirm-ico">
        ${danger
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
        }
      </div>
      <div class="confirm-title">${title}</div>
      ${desc ? `<div class="confirm-desc">${desc}</div>` : ''}
      <div class="confirm-btns">
        <button class="btn btn-outline" id="_confirmCancel">${cancelText}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="_confirmOk">${confirmText}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  requestAnimationFrame(() => overlay.classList.add('open'));

  const close = () => {
    overlay.classList.remove('open');
    setTimeout(() => overlay.remove(), 220);
  };

  overlay.addEventListener('click', e => { if (e.target === overlay) { close(); onCancel?.(); } });
  document.getElementById('_confirmCancel').addEventListener('click', () => { close(); onCancel?.(); });
  document.getElementById('_confirmOk').addEventListener('click', () => { close(); onConfirm?.(); });
};

// ── Toast ──
window.showToast = function(msg, type = 'info', dur = 3200) {
  const wrap = document.getElementById('toastWrap');
  if (!wrap) return;
  const icons = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
    error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  };
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span class="toast-ico">${icons[type]||icons.info}</span><span>${msg}</span>`;
  wrap.appendChild(t);
  setTimeout(() => { t.classList.add('removing'); setTimeout(() => t.remove(), 220); }, dur);
};