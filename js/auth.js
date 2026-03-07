// ============================================
//  auth.js  –  Login / Register
// ============================================

document.addEventListener('DOMContentLoaded', () => {

  // ── Tab switching ──
  const tabs  = document.querySelectorAll('.auth-tab');
  const forms = document.querySelectorAll('.auth-form');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  window.switchTab = function (tabId) {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tabId));
    forms.forEach(f => f.classList.toggle('active', f.id === tabId));
    clearAlerts();
  };

  // ── Password toggles ──
  document.querySelectorAll('.toggle-password').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      btn.innerHTML = isPass
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    });
  });

  // ── Login ──
  document.getElementById('login-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const email    = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const btn      = document.getElementById('loginBtn');

    clearAlerts();
    setLoading(btn, true);

    try {
      await auth.signInWithEmailAndPassword(email, password);
      showAlert('login-alert', 'success', 'Login successful! Redirecting...');
      setTimeout(() => { window.location.href = '../index.html'; }, 800);
    } catch (err) {
      showAlert('login-alert', 'error', getFriendlyError(err.code));
      setLoading(btn, false);
    }
  });

  // ── Register ──
  document.getElementById('register-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const name     = document.getElementById('regName').value.trim();
    const email    = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const confirm  = document.getElementById('regConfirm').value;
    const btn      = document.getElementById('registerBtn');

    clearAlerts();

    if (password !== confirm) { showAlert('register-alert', 'error', 'Passwords do not match'); return; }
    if (password.length < 6)  { showAlert('register-alert', 'error', 'Password must be at least 6 characters'); return; }

    setLoading(btn, true);

    try {
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      await cred.user.updateProfile({ displayName: name });

      await db.collection('users').doc(cred.user.uid).set({
        name,
        email,
        theme: 'light',
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });

      showAlert('register-alert', 'success', 'Account created! Redirecting...');
      setTimeout(() => { window.location.href = '../index.html'; }, 800);
    } catch (err) {
      showAlert('register-alert', 'error', getFriendlyError(err.code));
      setLoading(btn, false);
    }
  });

  // ── Auth check: redirect if already logged in ──
  auth.onAuthStateChanged(user => {
    if (user && window.location.pathname.includes('auth.html')) {
      window.location.href = '../index.html';
    }
  });
});

// ── Helpers ──
function setLoading(btn, loading) {
  if (loading) {
    btn.disabled = true;
    btn.dataset.orig = btn.innerHTML;
    btn.innerHTML = `<span class="loader"></span> Loading...`;
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.orig || btn.innerHTML;
  }
}

function showAlert(id, type, message) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = `alert alert-${type}`;
  el.textContent = message;
  el.style.display = 'flex';
}

function clearAlerts() {
  document.querySelectorAll('.alert').forEach(a => {
    a.style.display = 'none';
    a.textContent = '';
  });
}

function getFriendlyError(code) {
  const map = {
    'auth/user-not-found':        'No account found with this email.',
    'auth/wrong-password':        'Incorrect password. Please try again.',
    'auth/email-already-in-use':  'This email is already registered.',
    'auth/invalid-email':         'Please enter a valid email address.',
    'auth/weak-password':         'Password is too weak. Use at least 6 characters.',
    'auth/too-many-requests':     'Too many attempts. Please try again later.',
    'auth/network-request-failed':'Network error. Check your connection.',
    'auth/invalid-credential':    'Invalid email or password.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}