// ============================================
//  dashboard.js  –  Dashboard & Settings
// ============================================

// ── Dashboard ──
window.loadDashboard = async function () {
  const uid = window.currentUser.uid;

  // Show loading state
  ['dashTotalAll', 'dashThisMonth', 'dashToday', 'dashTotalCount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `<span class="loader loader-accent" style="width:14px;height:14px;"></span>`;
  });

  try {
    const snap = await db.collection('expenses')
      .where('uid', '==', uid)
      .get();

    let totalAll = 0, totalMonth = 0, totalToday = 0;
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear  = now.getFullYear();
    const todayStr  = now.toDateString();
    const allDocs = [];

    snap.forEach(doc => {
      const d   = doc.data();
      const amt = parseFloat(d.amount) || 0;
      totalAll += amt;

      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      if (date.getMonth() === thisMonth && date.getFullYear() === thisYear) totalMonth += amt;
      if (date.toDateString() === todayStr) totalToday += amt;
      allDocs.push({ ...d, id: doc.id, date });
    });

    // Sort by date descending in JS — no composite index needed
    allDocs.sort((a, b) => b.date - a.date);
    const recentList = allDocs.slice(0, 5);

    const fmt = v => '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2 });

    document.getElementById('dashTotalAll').textContent   = fmt(totalAll);
    document.getElementById('dashThisMonth').textContent  = fmt(totalMonth);
    document.getElementById('dashToday').textContent      = fmt(totalToday);
    document.getElementById('dashTotalCount').textContent = snap.size;

    // Recent expenses table
    const tbody = document.getElementById('recentExpensesBody');
    if (!tbody) return;

    if (recentList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5">
        <div class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
          </div>
          <h3>No expenses yet</h3>
          <p>Click "Add Expense" to get started</p>
        </div>
      </td></tr>`;
      return;
    }

    const [catMap, paidMap] = await Promise.all([
      buildLookupMap('categories', uid),
      buildLookupMap('paid_by', uid),
    ]);

    tbody.innerHTML = '';
    recentList.forEach(d => {
      const dateStr = d.date.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
      tbody.innerHTML += `
        <tr>
          <td class="text-muted text-sm">${dateStr}</td>
          <td class="fw-700 mono">₹${parseFloat(d.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td>${d.description || '<span class="text-muted">—</span>'}</td>
          <td><span class="badge badge-indigo">${catMap[d.categoryId] || '—'}</span></td>
          <td><span class="badge badge-green">${paidMap[d.paidById] || '—'}</span></td>
        </tr>`;
    });

  } catch (err) {
    console.error('Dashboard error:', err);
    showToast('Failed to load dashboard', 'error');
  }
};

// ── Settings ──
window.loadSettings = async function () {
  const user = window.currentUser;
  if (!user) return;

  // Get fresh user data from Firestore for the display name
  const displayName = user.displayName || user.email.split('@')[0];
  const email = user.email;

  const nameEl  = document.getElementById('settingName');
  const emailEl = document.getElementById('settingEmail');
  if (nameEl)  nameEl.textContent  = displayName;
  if (emailEl) emailEl.textContent = email;

  // Also try to get from Firestore in case name was stored there
  try {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists) {
      const data = doc.data();
      const fsName = data.name || displayName;
      if (nameEl) nameEl.textContent = fsName;
    }
  } catch (e) { /* ignore */ }
};

// ── Change Password ──
document.getElementById('changePasswordForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const current  = document.getElementById('currentPassword').value;
  const newPass  = document.getElementById('newPassword').value;
  const confirm  = document.getElementById('confirmNewPassword').value;
  const btn      = document.getElementById('changePassBtn');

  if (newPass !== confirm) { showToast('Passwords do not match', 'error'); return; }
  if (newPass.length < 6)  { showToast('Password must be at least 6 characters', 'error'); return; }

  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="loader"></span> Updating...`;

  try {
    const user       = auth.currentUser;
    const credential = firebase.auth.EmailAuthProvider.credential(user.email, current);
    await user.reauthenticateWithCredential(credential);
    await user.updatePassword(newPass);
    showToast('Password updated successfully!', 'success');
    e.target.reset();
    closeModal('changePasswordModal');
  } catch (err) {
    const msg = err.code === 'auth/wrong-password' ? 'Current password is incorrect' : err.message;
    showToast(msg, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
});

document.getElementById('openChangePass')?.addEventListener('click', () => openModal('changePasswordModal'));

// ── Helpers ──
async function buildLookupMap(collection, uid) {
  const snap = await db.collection(collection).where('uid', '==', uid).get();
  const map  = {};
  snap.forEach(doc => { map[doc.id] = doc.data().name; });
  return map;
}