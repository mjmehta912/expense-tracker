// ============================================
//  dashboard.js
// ============================================

window.loadDashboard = async function() {
  const uid = window.currentUser.uid;
  ['dashTotal','dashMonth','dashToday','dashCount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `<span class="spin spin-accent" style="width:14px;height:14px;border-width:2px"></span>`;
  });

  try {
    const snap = await db.collection('expenses').where('uid','==',uid).get();
    let totalAll=0, totalMonth=0, totalToday=0;
    const now = new Date(), tm = now.getMonth(), ty = now.getFullYear(), todayStr = now.toDateString();
    const all = [];

    snap.forEach(doc => {
      const d = doc.data(), amt = parseFloat(d.amount)||0;
      totalAll += amt;
      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      if (date.getMonth()===tm && date.getFullYear()===ty) totalMonth += amt;
      if (date.toDateString()===todayStr) totalToday += amt;
      all.push({...d, id: doc.id, date});
    });
    all.sort((a,b) => b.date - a.date);

    const fmt = v => '₹' + v.toLocaleString('en-IN',{minimumFractionDigits:2});
    document.getElementById('dashTotal').textContent  = fmt(totalAll);
    document.getElementById('dashMonth').textContent  = fmt(totalMonth);
    document.getElementById('dashToday').textContent  = fmt(totalToday);
    document.getElementById('dashCount').textContent  = snap.size;

    const tbody = document.getElementById('recentBody');
    if (!tbody) return;
    if (all.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5"><div class="empty"><div class="empty-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div><h3>No expenses yet</h3><p>Click Add Expense to get started</p></div></td></tr>`;
      return;
    }

    const [catMap, paidMap] = await Promise.all([buildMapDash('categories',uid), buildMapDash('paid_by',uid)]);
    tbody.innerHTML = '';
    all.slice(0,5).forEach(d => {
      const ds = d.date.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
      tbody.innerHTML += `<tr>
        <td class="muted small">${ds}</td>
        <td class="mono-val fw7">₹${parseFloat(d.amount).toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
        <td>${d.description||'<span class="muted">—</span>'}</td>
        <td><span class="badge b-teal">${catMap[d.categoryId]||'—'}</span></td>
        <td><span class="badge b-green">${paidMap[d.paidById]||'—'}</span></td>
      </tr>`;
    });
  } catch(err) { console.error('Dashboard:', err); showToast('Failed to load dashboard','error'); }
};

// ── Settings ──
window.loadSettings = async function() {
  const user = window.currentUser;
  if (!user) return;
  const name = user.displayName || user.email.split('@')[0];
  const nameEl  = document.getElementById('settingName');
  const emailEl = document.getElementById('settingEmail');
  const themeEl = document.getElementById('themeToggle');
  if (nameEl)  nameEl.textContent  = name;
  if (emailEl) emailEl.textContent = user.email;
  try {
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists) {
      if (nameEl && doc.data().name) nameEl.textContent = doc.data().name;
      if (themeEl) themeEl.checked = doc.data().theme === 'dark';
    }
  } catch(e) {}
};

// ── Change Password ──
document.getElementById('changePwForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const cur = document.getElementById('curPw').value;
  const nw  = document.getElementById('newPw').value;
  const con = document.getElementById('confirmPw').value;
  const btn = document.getElementById('savePwBtn');
  if (nw !== con) { showToast('Passwords do not match','error'); return; }
  if (nw.length < 6) { showToast('Min 6 characters required','error'); return; }
  const orig = btn.innerHTML; btn.disabled=true; btn.innerHTML=`<span class="spin spin-white"></span> Updating…`;
  try {
    const user = auth.currentUser;
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, cur);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(nw);
    showToast('Password updated successfully!','success');
    e.target.reset(); closeModal('changePwModal');
  } catch(err) {
    showToast(err.code==='auth/wrong-password'?'Current password is incorrect':err.message,'error');
  } finally { btn.disabled=false; btn.innerHTML=orig; }
});

document.getElementById('openChangePass')?.addEventListener('click', () => openModal('changePwModal'));

// ── Edit Profile ──
document.getElementById('openEditProfile')?.addEventListener('click', async () => {
  const user = window.currentUser;
  if (!user) return;
  try {
    const doc = await db.collection('users').doc(user.uid).get();
    const data = doc.exists ? doc.data() : {};
    document.getElementById('editProfileName').value  = data.name || user.displayName || '';
    document.getElementById('editProfileEmail').value = user.email;
    // show avatar initial
    const init = (data.name || user.displayName || user.email).charAt(0).toUpperCase();
    document.getElementById('editProfileInitial').textContent = init;
  } catch(e) {}
  openModal('editProfileModal');
});

document.getElementById('editProfileForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.getElementById('saveProfileBtn');
  const name  = document.getElementById('editProfileName').value.trim();
  const email = document.getElementById('editProfileEmail').value.trim();
  if (!name || !email) { showToast('Name and email are required','error'); return; }
  const orig = btn.innerHTML; btn.disabled=true; btn.innerHTML=`<span class="spin spin-white"></span> Saving…`;
  try {
    const user = auth.currentUser;
    const updates = [];
    if (name !== (user.displayName || '')) updates.push(user.updateProfile({ displayName: name }));
    if (email !== user.email) updates.push(user.updateEmail(email));
    await Promise.all(updates);
    await db.collection('users').doc(user.uid).set({ name, email, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    // refresh UI
    document.querySelectorAll('.js-name').forEach(el => el.textContent = name);
    document.querySelectorAll('.js-email').forEach(el => el.textContent = email);
    document.querySelectorAll('.js-initial').forEach(el => el.textContent = name.charAt(0).toUpperCase());
    const nameEl = document.getElementById('settingName');
    const emailEl = document.getElementById('settingEmail');
    if (nameEl) nameEl.textContent = name;
    if (emailEl) emailEl.textContent = email;
    showToast('Profile updated!','success');
    closeModal('editProfileModal');
  } catch(err) {
    if (err.code === 'auth/requires-recent-login') showToast('Please sign out and sign back in to change email','warning');
    else showToast('Error: ' + err.message, 'error');
  } finally { btn.disabled=false; btn.innerHTML=orig; }
});

async function buildMapDash(col, uid) {
  const snap = await db.collection(col).where('uid','==',uid).get();
  const map={}; snap.forEach(doc => { map[doc.id]=doc.data().name; }); return map;
}