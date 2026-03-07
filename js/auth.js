// ============================================
//  auth.js  — supports email OR username login
// ============================================
document.addEventListener('DOMContentLoaded', () => {

  // Tabs
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
  window.switchTab = function(id) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === id));
    document.querySelectorAll('.auth-form').forEach(f => f.classList.toggle('active', f.id === id));
    clearAlerts();
  };

  // Password toggle
  document.querySelectorAll('.tog-pw').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById(btn.dataset.target);
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.innerHTML = show
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    });
  });

  // ── Login (supports email or username) ──
  document.getElementById('loginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const pw    = document.getElementById('loginPw').value;
    const btn   = document.getElementById('loginBtn');
    clearAlerts(); setLoading(btn, true);

    try {
      let email = identifier;

      // If looks like a username (no @), look up email from Firestore
      if (!identifier.includes('@')) {
        const snap = await db.collection('users')
          .where('username', '==', identifier.toLowerCase())
          .limit(1).get();

        if (snap.empty) {
          // Try by display name
          const snap2 = await db.collection('users')
            .where('name', '==', identifier)
            .limit(1).get();
          if (snap2.empty) {
            showAlert('loginAlert', 'error', 'No account found with this username.');
            setLoading(btn, false); return;
          }
          email = snap2.docs[0].data().email;
        } else {
          email = snap.docs[0].data().email;
        }
      }

      await auth.signInWithEmailAndPassword(email, pw);
      showAlert('loginAlert', 'success', 'Login successful! Redirecting…');
      setTimeout(() => window.location.href = '../index.html', 800);
    } catch(err) {
      showAlert('loginAlert', 'error', getFriendlyError(err.code));
      setLoading(btn, false);
    }
  });

  // ── Register ──
  document.getElementById('registerForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const name    = document.getElementById('regName').value.trim();
    const email   = document.getElementById('regEmail').value.trim();
    const pw      = document.getElementById('regPw').value;
    const confirm = document.getElementById('regConfirm').value;
    const btn     = document.getElementById('registerBtn');
    clearAlerts();
    if (pw !== confirm) { showAlert('registerAlert','error','Passwords do not match'); return; }
    if (pw.length < 6)  { showAlert('registerAlert','error','Password must be at least 6 characters'); return; }
    setLoading(btn, true);
    try {
      const cred = await auth.createUserWithEmailAndPassword(email, pw);
      await cred.user.updateProfile({ displayName: name });
      // Generate a simple username from name
      const username = name.toLowerCase().replace(/\s+/g,'').replace(/[^a-z0-9]/g,'') + Math.floor(Math.random()*100);
      await db.collection('users').doc(cred.user.uid).set({
        name, email,
        username,
        theme: 'light',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      showAlert('registerAlert','success','Account created! Redirecting…');
      setTimeout(() => window.location.href = '../index.html', 800);
    } catch(err) {
      showAlert('registerAlert','error', getFriendlyError(err.code));
      setLoading(btn, false);
    }
  });

  auth.onAuthStateChanged(user => {
    if (user && window.location.pathname.includes('auth.html')) window.location.href = '../index.html';
  });
});

function setLoading(btn, on) {
  if (on) { btn.disabled = true; btn._orig = btn.innerHTML; btn.innerHTML = `<span class="spin spin-white"></span> Loading…`; }
  else    { btn.disabled = false; btn.innerHTML = btn._orig; }
}
function showAlert(id, type, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = `alert alert-${type}`; el.textContent = msg; el.style.display = 'flex';
}
function clearAlerts() {
  document.querySelectorAll('.alert').forEach(a => { a.style.display='none'; a.textContent=''; });
}
function getFriendlyError(code) {
  return ({
    'auth/user-not-found':       'No account found with this email.',
    'auth/wrong-password':       'Incorrect password.',
    'auth/invalid-credential':   'Invalid email or password.',
    'auth/email-already-in-use': 'Email already registered.',
    'auth/invalid-email':        'Invalid email address.',
    'auth/weak-password':        'Password too weak.',
    'auth/too-many-requests':    'Too many attempts. Try later.',
    'auth/network-request-failed': 'Network error. Check your connection.'
  })[code] || 'Something went wrong. Please try again.';
}