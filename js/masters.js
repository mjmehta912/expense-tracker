// ============================================
//  masters.js  — categories, paid-by, types
// ============================================

function masterModule(cfg) {
  const { col, bodyId, modalId, formId, saveBtnId, nameInputId, titleId, addBtnId, label, editFn, delFn } = cfg;
  let editId = null;

  async function load() {
    const uid = window.currentUser.uid;
    const tbody = document.getElementById(bodyId);
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="2" class="tc" style="padding:44px"><span class="spin spin-accent spin-lg"></span></td></tr>`;
    try {
      const snap = await db.collection(col).where('uid','==',uid).get();
      if (snap.empty) {
        tbody.innerHTML = `<tr><td colspan="2"><div class="empty"><div class="empty-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div><h3>No ${label}s yet</h3><p>Click "Add ${label}" to get started</p></div></td></tr>`;
        return;
      }
      const rows = []; snap.forEach(d => rows.push({id:d.id,...d.data()}));
      rows.sort((a,b) => a.name.localeCompare(b.name));
      tbody.innerHTML = '';
      rows.forEach(d => {
        tbody.innerHTML += `<tr>
          <td class="fw7">${d.name}</td>
          <td>
            <div class="flex gap-1">
              <button class="btn btn-ghost btn-icon btn-sm" onclick="${editFn}('${d.id}')" title="Edit" style="color:var(--c-accent)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn btn-ghost btn-icon btn-sm" onclick="${delFn}('${d.id}')" title="Delete" style="color:var(--c-red)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
      });
    } catch(err) {
      console.error(err);
      tbody.innerHTML=`<tr><td colspan="2" class="tc muted" style="padding:24px">Failed to load.</td></tr>`;
    }
  }

  document.getElementById(addBtnId)?.addEventListener('click', () => {
    editId = null;
    document.getElementById(titleId).textContent = `Add ${label}`;
    document.getElementById(formId)?.reset();
    openModal(modalId);
    setTimeout(() => document.getElementById(nameInputId)?.focus(), 200);
  });

  document.getElementById(formId)?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById(saveBtnId);
    const name = document.getElementById(nameInputId)?.value.trim();
    if (!name) { showToast('Name is required','error'); return; }
    const orig = btn.innerHTML; btn.disabled=true; btn.innerHTML=`<span class="spin spin-white"></span> Saving…`;
    const uid = window.currentUser.uid;
    const data = { uid, name, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
      if (editId) {
        await db.collection(col).doc(editId).update(data);
        showToast(`${label} updated!`,'success');
      } else {
        data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        await db.collection(col).add(data);
        showToast(`${label} added!`,'success');
      }
      closeModal(modalId); load();
    } catch(err) { showToast('Error: '+err.message,'error'); }
    finally { btn.disabled=false; btn.innerHTML=orig; }
  });

  window[editFn] = async function(id) {
    editId = id;
    document.getElementById(titleId).textContent = `Edit ${label}`;
    const doc = await db.collection(col).doc(id).get();
    if (!doc.exists) return;
    document.getElementById(nameInputId).value = doc.data().name || '';
    openModal(modalId);
    setTimeout(() => document.getElementById(nameInputId)?.focus(), 200);
  };

  window[delFn] = function(id) {
    showConfirm({
      title: `Delete ${label}`,
      desc: `Are you sure you want to delete this ${label.toLowerCase()}? This action cannot be undone.`,
      confirmText: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await db.collection(col).doc(id).delete();
          showToast(`${label} deleted`,'info');
          load();
        } catch(err) { showToast('Error: '+err.message,'error'); }
      }
    });
  };

  return { load };
}

const catMod  = masterModule({ col:'categories', bodyId:'catBody',    modalId:'categoryModal', formId:'categoryForm', saveBtnId:'saveCatBtn',    nameInputId:'catName',    titleId:'catModalTitle',    addBtnId:'addCategoryBtn', label:'Category', editFn:'editCat',    delFn:'delCat' });
const paidMod = masterModule({ col:'paid_by',    bodyId:'paidByBody', modalId:'paidByModal',   formId:'paidByForm',   saveBtnId:'savePaidByBtn', nameInputId:'paidByName', titleId:'paidByModalTitle', addBtnId:'addPaidByBtn',   label:'Person',   editFn:'editPaidBy', delFn:'delPaidBy' });
const typeMod = masterModule({ col:'types',      bodyId:'typeBody',   modalId:'typeModal',     formId:'typeForm',     saveBtnId:'saveTypeBtn',   nameInputId:'typeName',   titleId:'typeModalTitle',   addBtnId:'addTypeBtn',     label:'Type',     editFn:'editType',   delFn:'delType' });

window.loadCategories = catMod.load;
window.loadPaidBy     = paidMod.load;
window.loadTypes      = typeMod.load;