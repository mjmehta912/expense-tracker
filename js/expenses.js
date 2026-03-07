// ============================================
//  expenses.js  –  Expense Entry CRUD
// ============================================

let editingExpenseId = null;

window.loadExpenses = async function() {
  await Promise.all([
    populateExpenseDropdowns(),
    fetchAndRenderExpenses()
  ]);
};

// ── Populate dropdowns ──
async function populateExpenseDropdowns() {
  const uid = window.currentUser.uid;

  // Categories
  const catSnap = await db.collection('categories').where('uid', '==', uid).orderBy('name').get();
  const catSel = document.getElementById('expCategory');
  if (catSel) {
    catSel.innerHTML = '<option value="">Select Category</option>';
    catSnap.forEach(doc => {
      catSel.innerHTML += `<option value="${doc.id}">${doc.data().name}</option>`;
    });
  }

  // Paid By
  const paidSnap = await db.collection('paid_by').where('uid', '==', uid).orderBy('name').get();
  const paidSel = document.getElementById('expPaidBy');
  if (paidSel) {
    paidSel.innerHTML = '<option value="">Select Paid By</option>';
    paidSnap.forEach(doc => {
      paidSel.innerHTML += `<option value="${doc.id}">${doc.data().name}</option>`;
    });
  }

  // Types
  const typeSnap = await db.collection('types').where('uid', '==', uid).orderBy('name').get();
  const typeSel = document.getElementById('expType');
  if (typeSel) {
    typeSel.innerHTML = '<option value="">Select Type</option>';
    typeSnap.forEach(doc => {
      typeSel.innerHTML += `<option value="${doc.id}">${doc.data().name}</option>`;
    });
  }
}

// ── Fetch & Render Expenses ──
async function fetchAndRenderExpenses() {
  const uid = window.currentUser.uid;
  const tbody = document.getElementById('expenseTableBody');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:40px">
    <span class="loader loader-dark"></span> Loading...
  </td></tr>`;

  try {
    const snap = await db.collection('expenses')
      .where('uid', '==', uid)
      .orderBy('date', 'desc')
      .limit(100)
      .get();

    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="7">
        <div class="empty-state">
          <div class="empty-icon">💸</div>
          <h3>No expenses yet</h3>
          <p>Click "Add Expense" to get started</p>
        </div>
      </td></tr>`;
      return;
    }

    // Build lookup maps for labels
    const [catMap, paidMap, typeMap] = await Promise.all([
      buildLookupMap('categories', uid),
      buildLookupMap('paid_by', uid),
      buildLookupMap('types', uid)
    ]);

    tbody.innerHTML = '';
    let total = 0;

    snap.forEach(doc => {
      const d = doc.data();
      total += parseFloat(d.amount) || 0;
      const dateStr = d.date?.toDate ? d.date.toDate().toLocaleDateString('en-IN') : d.date;
      tbody.innerHTML += `
        <tr>
          <td>${dateStr}</td>
          <td class="font-semibold">₹${parseFloat(d.amount).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
          <td>${d.description || '—'}</td>
          <td><span class="badge badge-blue">${catMap[d.categoryId] || d.categoryId || '—'}</span></td>
          <td><span class="badge badge-green">${paidMap[d.paidById] || d.paidById || '—'}</span></td>
          <td><span class="badge badge-purple">${typeMap[d.typeId] || d.typeId || '—'}</span></td>
          <td>
            <div class="flex gap-2">
              <button class="btn btn-ghost btn-sm" onclick="editExpense('${doc.id}')">✏️</button>
              <button class="btn btn-ghost btn-sm" onclick="deleteExpense('${doc.id}')">🗑️</button>
            </div>
          </td>
        </tr>`;
    });

    // Update total
    const totalEl = document.getElementById('expenseTotal');
    if (totalEl) totalEl.textContent = '₹' + total.toLocaleString('en-IN', {minimumFractionDigits: 2});

  } catch (err) {
    console.error(err);
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:20px">Error loading expenses</td></tr>`;
  }
}

async function buildLookupMap(collection, uid) {
  const snap = await db.collection(collection).where('uid', '==', uid).get();
  const map = {};
  snap.forEach(doc => { map[doc.id] = doc.data().name; });
  return map;
}

// ── Open Add Modal ──
document.getElementById('addExpenseBtn')?.addEventListener('click', () => {
  editingExpenseId = null;
  document.getElementById('expenseModalTitle').textContent = 'Add Expense';
  document.getElementById('expenseForm').reset();

  // Default today's date
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('expDate').value = today;
  if (window._expDatePicker) window._expDatePicker.setDate(today);

  openModal('expenseModal');
});

// ── Save Expense ──
document.getElementById('expenseForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('saveExpenseBtn');
  setExpBtnLoading(btn, true);

  const uid = window.currentUser.uid;
  const dateVal = document.getElementById('expDate').value;
  const amount  = parseFloat(document.getElementById('expAmount').value);
  const desc    = document.getElementById('expDescription').value.trim();
  const catId   = document.getElementById('expCategory').value;
  const paidId  = document.getElementById('expPaidBy').value;
  const typeId  = document.getElementById('expType').value;

  const data = {
    uid,
    date:       firebase.firestore.Timestamp.fromDate(new Date(dateVal)),
    amount,
    description: desc,
    categoryId:  catId,
    paidById:    paidId,
    typeId:      typeId,
    updatedAt:   firebase.firestore.FieldValue.serverTimestamp()
  };

  try {
    if (editingExpenseId) {
      await db.collection('expenses').doc(editingExpenseId).update(data);
      showToast('Expense updated!', 'success');
    } else {
      data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('expenses').add(data);
      showToast('Expense added!', 'success');
    }
    closeModal('expenseModal');
    fetchAndRenderExpenses();
    window.loadDashboard?.();
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  } finally {
    setExpBtnLoading(btn, false);
  }
});

// ── Edit Expense ──
window.editExpense = async function(id) {
  editingExpenseId = id;
  document.getElementById('expenseModalTitle').textContent = 'Edit Expense';

  const doc = await db.collection('expenses').doc(id).get();
  if (!doc.exists) return;
  const d = doc.data();

  await populateExpenseDropdowns();

  const dateVal = d.date?.toDate ? d.date.toDate().toISOString().split('T')[0] : d.date;
  document.getElementById('expDate').value        = dateVal;
  document.getElementById('expAmount').value      = d.amount;
  document.getElementById('expDescription').value = d.description || '';
  document.getElementById('expCategory').value    = d.categoryId || '';
  document.getElementById('expPaidBy').value      = d.paidById   || '';
  document.getElementById('expType').value        = d.typeId     || '';

  openModal('expenseModal');
};

// ── Delete Expense ──
window.deleteExpense = async function(id) {
  if (!confirm('Delete this expense?')) return;
  try {
    await db.collection('expenses').doc(id).delete();
    showToast('Expense deleted', 'info');
    fetchAndRenderExpenses();
    window.loadDashboard?.();
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  }
};

function setExpBtnLoading(btn, loading) {
  if (loading) {
    btn.disabled = true;
    btn.dataset.orig = btn.innerHTML;
    btn.innerHTML = '<span class="loader"></span> Saving...';
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.orig;
  }
}

// ── Flatpickr date init ──
document.addEventListener('DOMContentLoaded', () => {
  if (typeof flatpickr !== 'undefined') {
    window._expDatePicker = flatpickr('#expDate', {
      dateFormat: 'Y-m-d',
      defaultDate: 'today',
      allowInput: true
    });
  }
});
