// ============================================
//  expenses.js  — filters, mobile cards, excel download
// ============================================
let editingExpId = null;
let allExpensesCache = [];
let catMapCache = {}, paidMapCache = {}, typeMapCache = {};

window.loadExpenses = async function() {
  await Promise.all([populateDropdowns(), fetchExpenses()]);
};

async function populateDropdowns() {
  const uid = window.currentUser.uid;
  const [cs, ps, ts] = await Promise.all([
    db.collection('categories').where('uid','==',uid).get(),
    db.collection('paid_by').where('uid','==',uid).get(),
    db.collection('types').where('uid','==',uid).get(),
  ]);
  const sortArr = snap => { const a=[]; snap.forEach(d=>a.push({id:d.id,...d.data()})); return a.sort((a,b)=>a.name.localeCompare(b.name)); };

  const cats  = sortArr(cs);
  const paids = sortArr(ps);
  const types = sortArr(ts);

  // Cache maps
  cats.forEach(d  => { catMapCache[d.id]  = d.name; });
  paids.forEach(d => { paidMapCache[d.id] = d.name; });
  types.forEach(d => { typeMapCache[d.id] = d.name; });

  // Form dropdowns (using native select)
  const catSel  = document.getElementById('expCategory');
  const paidSel = document.getElementById('expPaidBy');
  const typeSel = document.getElementById('expType');
  if (catSel)  { catSel.innerHTML  = '<option value="">Select category</option>';  cats.forEach(d => catSel.innerHTML  += `<option value="${d.id}">${d.name}</option>`); }
  if (paidSel) { paidSel.innerHTML = '<option value="">Select person</option>';    paids.forEach(d => paidSel.innerHTML += `<option value="${d.id}">${d.name}</option>`); }
  if (typeSel) { typeSel.innerHTML = '<option value="">Select type</option>';      types.forEach(d => typeSel.innerHTML += `<option value="${d.id}">${d.name}</option>`); }

  // Filter dropdowns
  populateFilterDropdown('filterCat', cats, 'All Categories');
  populateFilterDropdown('filterPaid', paids, 'All Paid By');
  populateFilterDropdown('filterType', types, 'All Types');
}

function populateFilterDropdown(id, items, placeholder) {
  const sel = document.getElementById(id);
  if (!sel) return;
  sel.innerHTML = `<option value="">— ${placeholder} —</option>`;
  items.forEach(d => sel.innerHTML += `<option value="${d.id}">${d.name}</option>`);
}

async function fetchExpenses() {
  const uid = window.currentUser.uid;
  showTableLoading('expBody', 7);

  try {
    const snap = await db.collection('expenses').where('uid','==',uid).get();
    allExpensesCache = [];
    snap.forEach(doc => allExpensesCache.push({id:doc.id,...doc.data()}));
    allExpensesCache.sort((a,b) => {
      const da = a.date?.toDate ? a.date.toDate() : new Date(a.date);
      const db2 = b.date?.toDate ? b.date.toDate() : new Date(b.date);
      return db2 - da;
    });
    renderExpenses();
  } catch(err) {
    console.error(err);
    document.getElementById('expBody').innerHTML = `<tr><td colspan="7" class="tc muted" style="padding:32px">Failed to load. Please try again.</td></tr>`;
  }
}

function renderExpenses() {
  const catF  = document.getElementById('filterCat')?.value  || '';
  const paidF = document.getElementById('filterPaid')?.value || '';
  const typeF = document.getElementById('filterType')?.value || '';

  const rows = allExpensesCache.filter(d => {
    if (catF  && d.categoryId !== catF)  return false;
    if (paidF && d.paidById   !== paidF) return false;
    if (typeF && d.typeId     !== typeF) return false;
    return true;
  });

  const tbody = document.getElementById('expBody');
  const expCards = document.getElementById('expCards');
  let total = 0;

  if (rows.length === 0) {
    const emptyHtml = `<div class="empty"><div class="empty-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg></div><h3>No expenses found</h3><p>${allExpensesCache.length ? 'Try changing filters' : 'Add your first expense to get started'}</p></div>`;
    if (tbody) tbody.innerHTML = `<tr><td colspan="7">${emptyHtml}</td></tr>`;
    if (expCards) expCards.innerHTML = emptyHtml;
    document.getElementById('expTotal').textContent = '₹0.00';
    document.getElementById('expCount').textContent = '0 records';
    return;
  }

  rows.forEach(d => { total += parseFloat(d.amount)||0; });

  // Desktop table
  if (tbody) {
    tbody.innerHTML = '';
    rows.forEach(d => {
      const amt = parseFloat(d.amount)||0;
      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      const ds = date.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
      tbody.innerHTML += `<tr>
        <td class="muted small">${ds}</td>
        <td class="mono-val fw7">₹${amt.toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
        <td>${d.description||'<span class="muted">—</span>'}</td>
        <td><span class="badge b-teal">${catMapCache[d.categoryId]||'—'}</span></td>
        <td><span class="badge b-green">${paidMapCache[d.paidById]||'—'}</span></td>
        <td><span class="badge b-purple">${typeMapCache[d.typeId]||'—'}</span></td>
        <td>
          <div class="flex gap-1">
            <button class="btn btn-ghost btn-icon btn-sm" onclick="editExp('${d.id}')" title="Edit" style="color:var(--c-accent)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn btn-ghost btn-icon btn-sm" onclick="confirmDelExp('${d.id}')" title="Delete" style="color:var(--c-red)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            </button>
          </div>
        </td>
      </tr>`;
    });
  }

  // Mobile cards
  if (expCards) {
    expCards.innerHTML = '';
    rows.forEach(d => {
      const amt = parseFloat(d.amount)||0;
      const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
      const ds = date.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
      const card = document.createElement('div');
      card.className = 'expense-card';
      card.innerHTML = `
        <div class="expense-card-top">
          <div>
            <div class="expense-card-amount">₹${amt.toLocaleString('en-IN',{minimumFractionDigits:2})}</div>
            <div class="expense-card-date">${ds}</div>
          </div>
          <div class="expense-card-actions">
            <button class="btn btn-ghost btn-icon btn-sm" onclick="editExp('${d.id}')" style="color:var(--c-accent)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn btn-ghost btn-icon btn-sm" onclick="confirmDelExp('${d.id}')" style="color:var(--c-red)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            </button>
          </div>
        </div>
        ${d.description ? `<div class="expense-card-desc">${d.description}</div>` : ''}
        <div class="expense-card-badges">
          <span class="badge b-teal">${catMapCache[d.categoryId]||'—'}</span>
          <span class="badge b-green">${paidMapCache[d.paidById]||'—'}</span>
          <span class="badge b-purple">${typeMapCache[d.typeId]||'—'}</span>
        </div>
      `;
      expCards.appendChild(card);
    });
  }

  document.getElementById('expTotal').textContent = '₹' + total.toLocaleString('en-IN',{minimumFractionDigits:2});
  document.getElementById('expCount').textContent = `${rows.length} record${rows.length !== 1 ? 's' : ''}`;
}

function showTableLoading(tbodyId, cols) {
  const el = document.getElementById(tbodyId);
  if (el) el.innerHTML = `<tr><td colspan="${cols}" class="tc" style="padding:44px"><span class="spin spin-accent spin-lg"></span></td></tr>`;
}

// ── Filters ──
['filterCat','filterPaid','filterType'].forEach(id => {
  document.getElementById(id)?.addEventListener('change', renderExpenses);
});
document.getElementById('clearFilters')?.addEventListener('click', () => {
  ['filterCat','filterPaid','filterType'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  renderExpenses();
});

// ── Add Expense Button ──
document.getElementById('addExpenseBtn')?.addEventListener('click', async () => {
  editingExpId = null;
  document.getElementById('expModalTitle').textContent = 'Add Expense';
  document.getElementById('expenseForm').reset();
  const today = new Date().toISOString().split('T')[0];
  setDatePickerValue('expDatePicker', today);
  await populateDropdowns();
  openModal('expenseModal');
});

// ── Expense Form Submit ──
document.getElementById('expenseForm')?.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.getElementById('saveExpBtn');
  const orig = btn.innerHTML; btn.disabled=true; btn.innerHTML=`<span class="spin spin-white"></span> Saving…`;
  const uid      = window.currentUser.uid;
  const dateVal  = document.getElementById('expDateHidden').value;
  const amount   = parseFloat(document.getElementById('expAmount').value);
  const desc     = document.getElementById('expDesc').value.trim();
  const catId    = document.getElementById('expCategory').value;
  const paidId   = document.getElementById('expPaidBy').value;
  const typeId   = document.getElementById('expType').value;

  if (!dateVal||isNaN(amount)||!catId||!paidId||!typeId) {
    showToast('Please fill all required fields','error');
    btn.disabled=false; btn.innerHTML=orig; return;
  }
  const data = {
    uid, date: firebase.firestore.Timestamp.fromDate(new Date(dateVal)),
    amount, description:desc, categoryId:catId, paidById:paidId, typeId,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  };
  try {
    if (editingExpId) {
      await db.collection('expenses').doc(editingExpId).update(data);
      showToast('Expense updated!','success');
    } else {
      data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('expenses').add(data);
      showToast('Expense added!','success');
    }
    closeModal('expenseModal');
    await fetchExpenses();
    window.loadDashboard?.();
  } catch(err) { showToast('Error: '+err.message,'error'); }
  finally { btn.disabled=false; btn.innerHTML=orig; }
});

// ── Edit ──
window.editExp = async function(id) {
  editingExpId = id;
  document.getElementById('expModalTitle').textContent = 'Edit Expense';
  await populateDropdowns();
  const doc = await db.collection('expenses').doc(id).get();
  if (!doc.exists) return;
  const d = doc.data();
  const dv = d.date?.toDate ? d.date.toDate().toISOString().split('T')[0] : d.date;
  setDatePickerValue('expDatePicker', dv);
  document.getElementById('expAmount').value    = d.amount;
  document.getElementById('expDesc').value      = d.description||'';
  document.getElementById('expCategory').value  = d.categoryId||'';
  document.getElementById('expPaidBy').value    = d.paidById||'';
  document.getElementById('expType').value      = d.typeId||'';
  openModal('expenseModal');
};

// ── Delete ──
window.confirmDelExp = function(id) {
  showConfirm({
    title: 'Delete Expense',
    desc: 'This action cannot be undone. The expense record will be permanently deleted.',
    confirmText: 'Delete',
    danger: true,
    onConfirm: () => delExp(id)
  });
};

window.delExp = async function(id) {
  try {
    await db.collection('expenses').doc(id).delete();
    showToast('Expense deleted','info');
    await fetchExpenses();
    window.loadDashboard?.();
  } catch(err) { showToast('Error: '+err.message,'error'); }
};

// ── Download Excel ──
window.downloadExcel = function() {
  const catF  = document.getElementById('filterCat')?.value  || '';
  const paidF = document.getElementById('filterPaid')?.value || '';
  const typeF = document.getElementById('filterType')?.value || '';

  const rows = allExpensesCache.filter(d => {
    if (catF  && d.categoryId !== catF)  return false;
    if (paidF && d.paidById   !== paidF) return false;
    if (typeF && d.typeId     !== typeF) return false;
    return true;
  });

  if (rows.length === 0) { showToast('No data to export','warning'); return; }

  // Build CSV (Excel-compatible)
  const headers = ['Date','Amount (INR)','Description','Category','Paid By','Type'];
  const csvRows = [headers];
  let grandTotal = 0;

  rows.forEach(d => {
    const date = d.date?.toDate ? d.date.toDate() : new Date(d.date);
    const ds = date.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
    const amt = parseFloat(d.amount)||0;
    grandTotal += amt;
    csvRows.push([
      ds,
      amt.toFixed(2),
      d.description || '',
      catMapCache[d.categoryId] || '',
      paidMapCache[d.paidById] || '',
      typeMapCache[d.typeId] || ''
    ]);
  });

  // Summary rows
  csvRows.push([]);
  csvRows.push(['','','','','Total', grandTotal.toFixed(2)]);
  csvRows.push(['','','','','Records', rows.length]);

  const csv = csvRows.map(r => r.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(',')).join('\n');
  const BOM = '\uFEFF'; // UTF-8 BOM for Excel
  const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const fname = `expenses_${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}.csv`;
  a.download = fname;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${rows.length} records to Excel!`, 'success');
};

// ── Custom Date Picker ──
window.initDatePicker = function(wrapperId, hiddenId, initialValue) {
  const wrap = document.getElementById(wrapperId);
  if (!wrap) return;
  const btn = wrap.querySelector('.date-input-btn');
  const popup = wrap.querySelector('.date-cal-popup');
  const hiddenInput = document.getElementById(hiddenId);
  if (!btn || !popup || !hiddenInput) return;

  let currentDate = initialValue ? new Date(initialValue + 'T00:00:00') : new Date();
  let selectedDate = initialValue ? new Date(initialValue + 'T00:00:00') : new Date();

  function formatDisplay(d) {
    return d.toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric'});
  }

  function renderCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    popup.querySelector('.cal-header-title').textContent = `${months[month]} ${year}`;

    const daysContainer = popup.querySelector('.cal-days');
    daysContainer.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month+1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const today = new Date();

    // Prev month days
    for (let i = firstDay - 1; i >= 0; i--) {
      const dayBtn = document.createElement('button');
      dayBtn.type = 'button';
      dayBtn.className = 'cal-day other-month';
      dayBtn.textContent = daysInPrev - i;
      dayBtn.disabled = true;
      daysContainer.appendChild(dayBtn);
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dayBtn = document.createElement('button');
      dayBtn.type = 'button';
      dayBtn.className = 'cal-day';
      dayBtn.textContent = d;
      const thisDate = new Date(year, month, d);
      if (today.getDate()===d && today.getMonth()===month && today.getFullYear()===year) dayBtn.classList.add('today');
      if (selectedDate && selectedDate.getDate()===d && selectedDate.getMonth()===month && selectedDate.getFullYear()===year) dayBtn.classList.add('selected');
      dayBtn.addEventListener('click', () => {
        selectedDate = new Date(year, month, d);
        const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        hiddenInput.value = iso;
        btn.querySelector('span').textContent = formatDisplay(selectedDate);
        btn.classList.remove('open');
        popup.classList.remove('open');
        renderCalendar();
      });
      daysContainer.appendChild(dayBtn);
    }
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = popup.classList.contains('open');
    // Close all other pickers
    document.querySelectorAll('.date-cal-popup.open').forEach(p => p.classList.remove('open'));
    document.querySelectorAll('.date-input-btn.open').forEach(b => b.classList.remove('open'));
    if (!isOpen) { popup.classList.add('open'); btn.classList.add('open'); renderCalendar(); }
  });

  popup.querySelector('.cal-prev')?.addEventListener('click', () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth()-1, 1);
    renderCalendar();
  });
  popup.querySelector('.cal-next')?.addEventListener('click', () => {
    currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth()+1, 1);
    renderCalendar();
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) {
      popup.classList.remove('open');
      btn.classList.remove('open');
    }
  });

  // Set initial display
  if (initialValue) {
    btn.querySelector('span').textContent = formatDisplay(selectedDate);
    hiddenInput.value = initialValue;
  }
};

window.setDatePickerValue = function(wrapperId, dateStr) {
  const wrap = document.getElementById(wrapperId);
  if (!wrap) return;
  const btn = wrap.querySelector('.date-input-btn span');
  const hidden = document.getElementById('expDateHidden');
  if (!btn || !hidden) return;
  if (dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    btn.textContent = d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
    hidden.value = dateStr;
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const today = new Date().toISOString().split('T')[0];
  initDatePicker('expDatePicker', 'expDateHidden', today);
});