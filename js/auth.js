// ============================================
//  auth.js  –  Login / Register / Logout
// ============================================

document.addEventListener('DOMContentLoaded', () => {

  // ── Tab switching ──
  const tabs = document.querySelectorAll('.auth-tab');
  const forms = document.querySelectorAll('.auth-form');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      forms.forEach(f => f.classList.remove('active'));
      tab.classList.add('active');
      // Now matches: data-tab="login-form" → id="login-form"
      //              data-tab="register-form" → id="register-form"
      document.getElementById(tab.dataset.tab).classList.add('active');
      clearAlerts();
    });
  });

  // ── Password toggle ──
  document.querySelectorAll('.toggle-password').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = btn.previousElementSibling;
      if (input.type === 'password') {
        input.type = 'text';
        btn.textContent = '🙈';
      } else {
        input.type = 'password';
        btn.textContent = '👁️';
      }
    });
  });

  // ── LOGIN ──
  // Updated to use new form ID: 'login-form'
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const btn = document.getElementById('loginBtn');

      setLoading(btn, true);
      clearAlerts();

      try {
        await auth.signInWithEmailAndPassword(email, password);
        showAlert('login-alert', 'success', '✅ Login successful! Redirecting...');
        setTimeout(() => { window.location.href = '../index.html'; }, 1000);
      } catch (err) {
        showAlert('login-alert', 'error', '❌ ' + getFriendlyError(err.code));
        setLoading(btn, false);
      }
    });
  }

  // ── REGISTER ──
  // Updated to use new form ID: 'register-form'
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('regName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;
      const confirm = document.getElementById('regConfirm').value;
      const btn = document.getElementById('registerBtn');

      clearAlerts();

      if (password !== confirm) {
        showAlert('register-alert', 'error', '❌ Passwords do not match');
        return;
      }
      if (password.length < 6) {
        showAlert('register-alert', 'error', '❌ Password must be at least 6 characters');
        return;
      }

      setLoading(btn, true);

      try {
        const userCred = await auth.createUserWithEmailAndPassword(email, password);
        await userCred.user.updateProfile({ displayName: name });

        // Save user profile in Firestore
        await db.collection('users').doc(userCred.user.uid).set({
          name,
          email,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          theme: 'light'
        });

        showAlert('register-alert', 'success', '✅ Account created! Redirecting...');
        setTimeout(() => { window.location.href = '../index.html'; }, 1000);
      } catch (err) {
        showAlert('register-alert', 'error', '❌ ' + getFriendlyError(err.code));
        setLoading(btn, false);
      }
    });
  }

  // ── Auth state check on auth page ──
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
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = '<span class="loader"></span> Loading...';
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalText;
  }
}

function showAlert(id, type, message) {
  const el = document.getElementById(id);
  if (el) {
    el.className = `alert alert-${type}`;
    el.textContent = message;
    el.style.display = 'flex';
  }
}

function clearAlerts() {
  document.querySelectorAll('.alert').forEach(a => {
    a.style.display = 'none';
    a.textContent = '';
  });
}

function getFriendlyError(code) {
  const errors = {
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/email-already-in-use': 'This email is already registered.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password is too weak.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
  };
  return errors[code] || 'Something went wrong. Please try again.';
}