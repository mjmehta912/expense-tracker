// ============================================
//  dashboard.js  –  Dashboard + Settings
// ============================================

// ── Dashboard ──
window.loadDashboard = async function() {
  const uid = window.currentUser.uid;

  try {
    const snap = await db.collection('expenses')
      .where('uid', '==', uid)
      .orderBy('date', 'desc')
      .limit(500)
      .get();

    let totalAll = 0, totalMonth = 0, totalToday = 0;
    const now         = new Date();
    const thisMonth   = now.getMonth();
    const thisYear    = now.getFullYear();
    const todayStr    = now.toDateString();
    const recentList  = [];

    snap.forEach(doc => {
      const d = doc.data();
      const amt = parseFloat(d.amount) || 0;
      totalAll += amt;

      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      if (date.getMonth() === thisMonth && date.getFullYear() === thisYear) totalMonth += amt;
      if (date.toDateString() === todayStr) totalToday += amt;

      if (recentList.length < 5) recentList.push({ ...d, id: doc.id, date });
    });

    // Stats
    const fmt = v => '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2 });
    setText('dashTotalAll',   fmt(totalAll));
    setText('dashThisMonth',  fmt(totalMonth));
    setText('dashToday',      fmt(totalToday));
    setText('dashTotalCount', snap.size + ' entries');

    // Recent table
    const tbody = document.getElementById('recentExpensesBody');
    if (!tbody) return;

    if (recentList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4">
        <div class="empty-state">
          <div class="empty-icon">📊</div>
          <h3>No expenses yet</h3>
          <p>Start adding your expenses!</p>
        </div>
      </td></tr>`;
      return;
    }

    const [catMap, paidMap] = await Promise.all([
      buildMap('categories', uid),
      buildMap('paid_by', uid)
    ]);

    tbody.innerHTML = '';
    recentList.forEach(d => {
      tbody.innerHTML += `
        <tr>
          <td>${d.date.toLocaleDateString('en-IN')}</td>
          <td class="font-semibold">${fmt(d.amount)}</td>
          <td>${d.description || '—'}</td>
          <td><span class="badge badge-blue">${catMap[d.categoryId] || '—'}</span></td>
        </tr>`;
    });

  } catch (err) {
    console.error('Dashboard error:', err);
  }
};

async function buildMap(col, uid) {
  const snap = await db.collection(col).where('uid', '==', uid).get();
  const map = {};
  snap.forEach(doc => { map[doc.id] = doc.data().name; });
  return map;
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── Settings ──
window.loadSettings = async function() {
  const uid = window.currentUser.uid;
  const user = window.currentUser;

  document.getElementById('settingEmail').textContent = user.email;
  document.getElementById('settingName').textContent  = user.displayName || '—';
};

// Change Password
document.getElementById('changePasswordForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const current  = document.getElementById('currentPassword').value;
  const newPass  = document.getElementById('newPassword').value;
  const confirm  = document.getElementById('confirmNewPassword').value;
  const btn      = document.getElementById('changePassBtn');

  if (newPass !== confirm) {
    showToast('Passwords do not match', 'error');
    return;
  }
  if (newPass.length < 6) {
    showToast('Password must be at least 6 characters', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Updating...';

  try {
    const user       = auth.currentUser;
    const credential = firebase.auth.EmailAuthProvider.credential(user.email, current);
    await user.reauthenticateWithCredential(credential);
    await user.updatePassword(newPass);
    showToast('Password updated successfully!', 'success');
    document.getElementById('changePasswordForm').reset();
    closeModal('changePasswordModal');
  } catch (err) {
    if (err.code === 'auth/wrong-password') {
      showToast('Current password is incorrect', 'error');
    } else {
      showToast('Error: ' + err.message, 'error');
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Update Password';
  }
});

// Open change password modal
document.getElementById('openChangePass')?.addEventListener('click', () => {
  openModal('changePasswordModal');
});
