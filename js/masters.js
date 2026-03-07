// ============================================
//  masters.js  –  Categories / Paid By / Types
// ============================================

function createMasterModule(cfg) {
  const {
    collection: col, tableBodyId, modalId, formId,
    saveBtnId, nameInputId, iconInputId, modalTitleId, addBtnId,
    label, emptyIcon, editFn, deleteFn
  } = cfg;

  let editingId = null;

  // ── Load list ──
  async function loadList() {
    const uid   = window.currentUser.uid;
    const tbody = document.getElementById(tableBodyId);
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="3" class="text-center" style="padding:40px">
      <span class="loader loader-accent"></span>
      <p class="text-muted text-sm mt-1">Loading...</p>
    </td></tr>`;

    try {
      const snap = await db.collection(col)
        .where('uid', '==', uid)
        .get();

      if (snap.empty) {
        tbody.innerHTML = `<tr><td colspan="3">
          <div class="empty-state">
            <div class="empty-icon">${emptyIcon}</div>
            <h3>No ${label}s yet</h3>
            <p>Click "Add ${label}" to get started</p>
          </div>
        </td></tr>`;
        return;
      }

      tbody.innerHTML = '';

      // Sort alphabetically in JS — no composite index needed
      const docs = [];
      snap.forEach(doc => docs.push({ id: doc.id, ...doc.data() }));
      docs.sort((a, b) => a.name.localeCompare(b.name));

      docs.forEach(d => {
        tbody.innerHTML += `
          <tr>
            <td class="fw-600">${d.name}</td>
            <td>${d.icon ? `<span style="font-size:1.2rem">${d.icon}</span>` : '<span class="text-muted">—</span>'}</td>
            <td>
              <div class="flex gap-2">
                <button class="btn btn-ghost btn-icon btn-sm" onclick="${editFn}('${d.id}')" title="Edit">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="btn btn-ghost btn-icon btn-sm" onclick="${deleteFn}('${d.id}')" title="Delete" style="color:var(--danger)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                </button>
              </div>
            </td>
          </tr>`;
      });

    } catch (err) {
      console.error(err);
      tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted" style="padding:24px">Failed to load. Please try again.</td></tr>`;
    }
  }

  // ── Add button ──
  document.getElementById(addBtnId)?.addEventListener('click', () => {
    editingId = null;
    document.getElementById(modalTitleId).textContent = `Add ${label}`;
    document.getElementById(formId)?.reset();
    openModal(modalId);
  });

  // ── Save ──
  document.getElementById(formId)?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn  = document.getElementById(saveBtnId);
    const name = document.getElementById(nameInputId)?.value.trim();
    const icon = document.getElementById(iconInputId)?.value.trim() || '';

    if (!name) { showToast('Name is required', 'error'); return; }

    const origText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="loader"></span> Saving...`;

    const uid  = window.currentUser.uid;
    const data = { uid, name, icon, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };

    try {
      if (editingId) {
        await db.collection(col).doc(editingId).update(data);
        showToast(`${label} updated!`, 'success');
      } else {
        data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        await db.collection(col).add(data);
        showToast(`${label} added!`, 'success');
      }
      closeModal(modalId);
      loadList();
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      btn.disabled  = false;
      btn.innerHTML = origText;
    }
  });

  // ── Edit ──
  window[editFn] = async function (id) {
    editingId = id;
    document.getElementById(modalTitleId).textContent = `Edit ${label}`;
    const doc = await db.collection(col).doc(id).get();
    if (!doc.exists) return;
    const d = doc.data();
    document.getElementById(nameInputId).value = d.name || '';
    if (iconInputId) document.getElementById(iconInputId).value = d.icon || '';
    openModal(modalId);
  };

  // ── Delete ──
  window[deleteFn] = async function (id) {
    if (!confirm(`Delete this ${label}? This cannot be undone.`)) return;
    try {
      await db.collection(col).doc(id).delete();
      showToast(`${label} deleted`, 'info');
      loadList();
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    }
  };

  return { load: loadList };
}

// ── SVG Icons for empty states ──
const ICONS = {
  tag:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,
  user:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="24" height="24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
};

// ── Register modules ──
const categoryModule = createMasterModule({
  collection:  'categories',
  tableBodyId: 'categoryTableBody',
  modalId:     'categoryModal',
  formId:      'categoryForm',
  saveBtnId:   'saveCategoryBtn',
  nameInputId: 'categoryName',
  iconInputId: 'categoryIcon',
  modalTitleId:'categoryModalTitle',
  addBtnId:    'addCategoryBtn',
  label:       'Category',
  emptyIcon:   ICONS.tag,
  editFn:      'editCategory',
  deleteFn:    'deleteCategory',
});

const paidByModule = createMasterModule({
  collection:  'paid_by',
  tableBodyId: 'paidByTableBody',
  modalId:     'paidByModal',
  formId:      'paidByForm',
  saveBtnId:   'savePaidByBtn',
  nameInputId: 'paidByName',
  iconInputId: 'paidByIcon',
  modalTitleId:'paidByModalTitle',
  addBtnId:    'addPaidByBtn',
  label:       'Person',
  emptyIcon:   ICONS.user,
  editFn:      'editPaidBy',
  deleteFn:    'deletePaidBy',
});

const typeModule = createMasterModule({
  collection:  'types',
  tableBodyId: 'typeTableBody',
  modalId:     'typeModal',
  formId:      'typeForm',
  saveBtnId:   'saveTypeBtn',
  nameInputId: 'typeName',
  iconInputId: 'typeIcon',
  modalTitleId:'typeModalTitle',
  addBtnId:    'addTypeBtn',
  label:       'Type',
  emptyIcon:   ICONS.folder,
  editFn:      'editType',
  deleteFn:    'deleteType',
});

window.loadCategories = categoryModule.load;
window.loadPaidBy     = paidByModule.load;
window.loadTypes      = typeModule.load;