// ============================================
//  expenses.js  –  Expense CRUD
// ============================================

let editingExpenseId = null;

window.loadExpenses = async function () {
  await Promise.all([
    populateExpenseDropdowns(),
    fetchAndRenderExpenses()
  ]);
};

// ── Populate dropdowns from master collections ──
async function populateExpenseDropdowns() {
  const uid = window.currentUser.uid;

  const [catSnap, paidSnap, typeSnap] = await Promise.all([
    db.collection('categories').where('uid', '==', uid).get(),
    db.collection('paid_by').where('uid', '==', uid).get(),
    db.collection('types').where('uid', '==', uid).get(),
  ]);

  // Sort alphabetically in JS
  const sortByName = snap => {
    const docs = [];
    snap.forEach(doc => docs.push({ id: doc.id, ...doc.data() }));
    return docs.sort((a, b) => a.name.localeCompare(b.name));
  };

  const catSel  = document.getElementById('expCategory');
  const paidSel = document.getElementById('expPaidBy');
  const typeSel = document.getElementById('expType');

  if (catSel) {
    catSel.innerHTML = '<option value="">Select category</option>';
    sortByName(catSnap).forEach(d => {
      catSel.innerHTML += `<option value="${d.id}">${d.icon ? d.icon + ' ' : ''}${d.name}</option>`;
    });
  }

  if (paidSel) {
    paidSel.innerHTML = '<option value="">Select person</option>';
    sortByName(paidSnap).forEach(d => {
      paidSel.innerHTML += `<option value="${d.id}">${d.icon ? d.icon + ' ' : ''}${d.name}</option>`;
    });
  }

  if (typeSel) {
    typeSel.innerHTML = '<option value="">Select type</option>';
    sortByName(typeSnap).forEach(d => {
      typeSel.innerHTML += `<option value="${d.id}">${d.icon ? d.icon + ' ' : ''}${d.name}</option>`;
    });
  }
}

// ── Fetch & Render ──
async function fetchAndRenderExpenses() {
  const uid   = window.currentUser.uid;
  const tbody = document.getElementById('expenseTableBody');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="padding:48px">
    <span class="loader loader-accent"></span>
    <p class="text-muted text-sm mt-1">Loading expenses...</p>
  </td></tr>`;

  try {
    const snap = await db.collection('expenses')
      .where('uid', '==', uid)
      .get();

    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="7">
        <div class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>
          </div>
          <h3>No expenses yet</h3>
          <p>Add your first expense to get started</p>
        </div>
      </td></tr>`;
      updateExpenseTotal(0);
      return;
    }

    const [catMap, paidMap, typeMap] = await Promise.all([
      buildLookupMap('categories', uid),
      buildLookupMap('paid_by', uid),
      buildLookupMap('types', uid),
    ]);

    tbody.innerHTML = '';
    let total = 0;

    // Sort by date descending in JS — no index needed
    const rows = [];
    snap.forEach(doc => rows.push({ id: doc.id, ...doc.data() }));
    rows.sort((a, b) => {
      const da = a.date?.toDate ? a.date.toDate() : new Date(a.date);
      const db2 = b.date?.toDate ? b.date.toDate() : new Date(b.date);
      return db2 - da;
    });

    rows.forEach(d => {
      const amt  = parseFloat(d.amount) || 0;
      total += amt;
      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      const dateStr = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      tbody.innerHTML += `
        <tr>
          <td class="text-sm text-muted">${dateStr}</td>
          <td class="fw-700 mono">₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td>${d.description || '<span class="text-muted">—</span>'}</td>
          <td><span class="badge badge-indigo">${catMap[d.categoryId] || '—'}</span></td>
          <td><span class="badge badge-green">${paidMap[d.paidById] || '—'}</span></td>
          <td><span class="badge badge-purple">${typeMap[d.typeId] || '—'}</span></td>
          <td>
            <div class="flex gap-2">
              <button class="btn btn-ghost btn-icon btn-sm" onclick="editExpense('${d.id}')" title="Edit">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn btn-ghost btn-icon btn-sm" onclick="deleteExpense('${d.id}')" title="Delete" style="color:var(--danger)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
    });

    updateExpenseTotal(total);

  } catch (err) {
    console.error(err);
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:32px">Failed to load expenses. Please try again.</td></tr>`;
  }
}

function updateExpenseTotal(total) {
  const el = document.getElementById('expenseTotal');
  if (el) el.textContent = '₹' + total.toLocaleString('en-IN', { minimumFractionDigits: 2 });
}

async function buildLookupMap(collection, uid) {
  const snap = await db.collection(collection).where('uid', '==', uid).get();
  const map  = {};
  snap.forEach(doc => { map[doc.id] = doc.data().name; });
  return map;
}

// ── Add Expense Button ──
document.getElementById('addExpenseBtn')?.addEventListener('click', async () => {
  editingExpenseId = null;
  document.getElementById('expenseModalTitle').textContent = 'Add Expense';
  document.getElementById('expenseForm').reset();

  const today = new Date().toISOString().split('T')[0];
  document.getElementById('expDate').value = today;
  if (window._expDatePicker) window._expDatePicker.setDate(today);

  await populateExpenseDropdowns();
  openModal('expenseModal');
});

// ── Save Expense ──
document.getElementById('expenseForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.getElementById('saveExpenseBtn');
  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="loader"></span> Saving...`;

  const uid     = window.currentUser.uid;
  const dateVal = document.getElementById('expDate').value;
  const amount  = parseFloat(document.getElementById('expAmount').value);
  const desc    = document.getElementById('expDescription').value.trim();
  const catId   = document.getElementById('expCategory').value;
  const paidId  = document.getElementById('expPaidBy').value;
  const typeId  = document.getElementById('expType').value;

  if (!dateVal || isNaN(amount) || !catId || !paidId || !typeId) {
    showToast('Please fill all required fields', 'error');
    btn.disabled = false;
    btn.innerHTML = origText;
    return;
  }

  const data = {
    uid,
    date:        firebase.firestore.Timestamp.fromDate(new Date(dateVal)),
    amount,
    description: desc,
    categoryId:  catId,
    paidById:    paidId,
    typeId:      typeId,
    updatedAt:   firebase.firestore.FieldValue.serverTimestamp(),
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
    btn.disabled = false;
    btn.innerHTML = origText;
  }
});

// ── Edit ──
window.editExpense = async function (id) {
  editingExpenseId = id;
  document.getElementById('expenseModalTitle').textContent = 'Edit Expense';

  await populateExpenseDropdowns();

  const doc = await db.collection('expenses').doc(id).get();
  if (!doc.exists) return;
  const d = doc.data();

  const dateVal = d.date?.toDate ? d.date.toDate().toISOString().split('T')[0] : d.date;
  document.getElementById('expDate').value        = dateVal;
  document.getElementById('expAmount').value      = d.amount;
  document.getElementById('expDescription').value = d.description || '';
  document.getElementById('expCategory').value    = d.categoryId || '';
  document.getElementById('expPaidBy').value      = d.paidById   || '';
  document.getElementById('expType').value        = d.typeId     || '';

  if (window._expDatePicker) window._expDatePicker.setDate(dateVal);

  openModal('expenseModal');
};

// ── Delete ──
window.deleteExpense = async function (id) {
  if (!confirm('Delete this expense? This action cannot be undone.')) return;
  try {
    await db.collection('expenses').doc(id).delete();
    showToast('Expense deleted', 'info');
    fetchAndRenderExpenses();
    window.loadDashboard?.();
  } catch (err) {
    showToast('Error: ' + err.message, 'error');
  }
};

// ── Init Flatpickr ──
document.addEventListener('DOMContentLoaded', () => {
  if (typeof flatpickr !== 'undefined') {
    window._expDatePicker = flatpickr('#expDate', {
      dateFormat: 'Y-m-d',
      defaultDate: 'today',
      allowInput: true,
    });
  }
});