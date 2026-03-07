// ============================================
//  masters.js  –  Categories / Paid By / Types CRUD
// ============================================

// ── Generic Master CRUD Factory ──
function createMasterModule(config) {
  const { collection: col, sectionId, tableBodyId, modalId, formId,
          saveBtnId, titleInputId, modalTitleId, addBtnId } = config;

  let editingId = null;

  // Load list
  async function loadList() {
    const uid   = window.currentUser.uid;
    const tbody = document.getElementById(tableBodyId);
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted" style="padding:40px">
      <span class="loader loader-dark"></span> Loading...
    </td></tr>`;

    try {
      const snap = await db.collection(col)
        .where('uid', '==', uid)
        .orderBy('name')
        .get();

      if (snap.empty) {
        tbody.innerHTML = `<tr><td colspan="3">
          <div class="empty-state">
            <div class="empty-icon">${config.emptyIcon || '📋'}</div>
            <h3>No ${config.label} yet</h3>
            <p>Click "Add ${config.label}" to get started</p>
          </div>
        </td></tr>`;
        return;
      }

      tbody.innerHTML = '';
      snap.forEach(doc => {
        const d = doc.data();
        tbody.innerHTML += `
          <tr>
            <td class="font-semibold">${d.name}</td>
            <td><span class="badge badge-blue">${d.icon || '📌'}</span></td>
            <td>
              <div class="flex gap-2">
                <button class="btn btn-ghost btn-sm" onclick="${config.editFn}('${doc.id}')">✏️</button>
                <button class="btn btn-ghost btn-sm" onclick="${config.deleteFn}('${doc.id}')">🗑️</button>
              </div>
            </td>
          </tr>`;
      });
    } catch (err) {
      console.error(err);
      tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted" style="padding:20px">Error loading</td></tr>`;
    }
  }

  // Add button
  document.getElementById(addBtnId)?.addEventListener('click', () => {
    editingId = null;
    document.getElementById(modalTitleId).textContent = `Add ${config.label}`;
    document.getElementById(formId)?.reset();
    openModal(modalId);
  });

  // Save
  document.getElementById(formId)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn  = document.getElementById(saveBtnId);
    const name = document.getElementById(titleInputId).value.trim();
    const icon = document.getElementById(config.iconInputId)?.value.trim() || '📌';
    if (!name) return;

    btn.disabled = true;
    const uid  = window.currentUser.uid;
    const data = { uid, name, icon, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };

    try {
      if (editingId) {
        await db.collection(col).doc(editingId).update(data);
        showToast(`${config.label} updated!`, 'success');
      } else {
        data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        await db.collection(col).add(data);
        showToast(`${config.label} added!`, 'success');
      }
      closeModal(modalId);
      loadList();
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Edit
  window[config.editFn] = async function(id) {
    editingId = id;
    document.getElementById(modalTitleId).textContent = `Edit ${config.label}`;
    const doc = await db.collection(col).doc(id).get();
    if (!doc.exists) return;
    const d = doc.data();
    document.getElementById(titleInputId).value       = d.name;
    if (config.iconInputId) document.getElementById(config.iconInputId).value = d.icon || '';
    openModal(modalId);
  };

  // Delete
  window[config.deleteFn] = async function(id) {
    if (!confirm(`Delete this ${config.label}?`)) return;
    await db.collection(col).doc(id).delete();
    showToast(`${config.label} deleted`, 'info');
    loadList();
  };

  return { load: loadList };
}

// ── Register Modules ──
const categoryModule = createMasterModule({
  collection:   'categories',
  sectionId:    'section-categories',
  tableBodyId:  'categoryTableBody',
  modalId:      'categoryModal',
  formId:       'categoryForm',
  saveBtnId:    'saveCategoryBtn',
  titleInputId: 'categoryName',
  iconInputId:  'categoryIcon',
  modalTitleId: 'categoryModalTitle',
  addBtnId:     'addCategoryBtn',
  label:        'Category',
  emptyIcon:    '🏷️',
  editFn:       'editCategory',
  deleteFn:     'deleteCategory',
});

const paidByModule = createMasterModule({
  collection:   'paid_by',
  sectionId:    'section-paid-by',
  tableBodyId:  'paidByTableBody',
  modalId:      'paidByModal',
  formId:       'paidByForm',
  saveBtnId:    'savePaidByBtn',
  titleInputId: 'paidByName',
  iconInputId:  'paidByIcon',
  modalTitleId: 'paidByModalTitle',
  addBtnId:     'addPaidByBtn',
  label:        'Paid By',
  emptyIcon:    '👤',
  editFn:       'editPaidBy',
  deleteFn:     'deletePaidBy',
});

const typeModule = createMasterModule({
  collection:   'types',
  sectionId:    'section-types',
  tableBodyId:  'typeTableBody',
  modalId:      'typeModal',
  formId:       'typeForm',
  saveBtnId:    'saveTypeBtn',
  titleInputId: 'typeName',
  iconInputId:  'typeIcon',
  modalTitleId: 'typeModalTitle',
  addBtnId:     'addTypeBtn',
  label:        'Type',
  emptyIcon:    '📊',
  editFn:       'editType',
  deleteFn:     'deleteType',
});

// Expose load functions
window.loadCategories = categoryModule.load;
window.loadPaidBy     = paidByModule.load;
window.loadTypes      = typeModule.load;
