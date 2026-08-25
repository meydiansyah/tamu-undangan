import { api } from '../api.js';
import { toast, escapeHtml, apiErrorMessage, errorCard } from '../util.js';
import { exportExcel, importExcel } from '../excel.js';

let activeCategory = 'Semua';
let searchTerm = '';

export async function renderDashboard(container) {
  container.innerHTML = '<div class="empty-state">Memuat data…</div>';
  let rows;
  try {
    rows = await api().list();
  } catch (err) {
    container.innerHTML = errorCard(apiErrorMessage(err));
    return;
  }
  container.innerHTML = view(rows);
  wire(container, rows);
}

function view(rows) {
  const total = rows.length;
  const printed = rows.filter((r) => r.SudahDicetak).length;
  const categories = ['Semua', ...new Set(rows.map((r) => r.Kategori).filter(Boolean))];

  return `
    <div class="mobile-summary-card">
      <h2>Daftar Tamu</h2>
      <div class="summary-tally">
        <div><b>${total}</b><span>Total</span></div>
        <div class="text-gold"><b>${printed}</b><span>Tercetak</span></div>
        <div class="text-maroon"><b>${total - printed}</b><span>Belum</span></div>
      </div>
    </div>
    
    <a href="#/generate" class="fab-btn fab-btn--print" title="Cetak Label">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-4-4H8v8h8v-8z"/></svg>
    </a>
    <a href="#/tambah" class="fab-btn" title="Tambah Tamu">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14m-7-7h14"/></svg>
    </a>

    <div class="tabs" id="tabs">
      ${categories.map((c) => `<button data-cat="${escapeHtml(c)}" class="${c === activeCategory ? 'active' : ''}">${escapeHtml(c)}</button>`).join('')}
    </div>
    <div class="filter-row">
      <input type="search" id="search" placeholder="Cari nama atau alamat…" value="${escapeHtml(searchTerm)}" />
      <button class="btn btn--sm btn--ghost" id="export-excel" title="Ekspor ke Excel">⬇️ Ekspor</button>
      <label class="btn btn--sm btn--ghost" style="margin:0; cursor:pointer;" title="Impor dari Excel">
        ⬆️ Impor
        <input type="file" id="import-excel" accept=".xlsx, .xls" hidden />
      </label>
    </div>

    <div class="guest-table" id="table">${tableView(rows, categories)}</div>
  `;
}

function tableView(rows, categories = []) {
  const filtered = rows.filter((r) => {
    const matchCat = activeCategory === 'Semua' || r.Kategori === activeCategory;
    const q = searchTerm.trim().toLowerCase();
    const matchSearch = !q || `${r.Nama} ${r.Alamat}`.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  if (!filtered.length) {
    return `<div class="empty-state"><h3>Belum ada tamu di daftar ini</h3><p>Tambahkan tamu secara manual atau lewat pemindaian dokumen.</p></div>`;
  }

  return `
    <div class="guest-table-wrapper">
      <table class="spreadsheet-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Nama</th>
            <th>Alamat</th>
            <th>Kategori</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(r => rowView(r, categories)).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function rowView(r, categories) {
  const catOptions = categories.filter(c => c !== 'Semua');
  const isTercetak = Boolean(r.SudahDicetak);
  
  return `
    <tr>
      <td class="guest-row__id" data-label="ID">${escapeHtml(String(r.ID).slice(0, 6))}</td>
      <td class="guest-row__name editable-cell" contenteditable="true" data-id="${escapeHtml(r.ID)}" data-field="Nama" data-label="Nama" spellcheck="false" title="Klik untuk mengubah">${escapeHtml(r.Nama)}</td>
      <td class="guest-row__meta editable-cell" contenteditable="true" data-id="${escapeHtml(r.ID)}" data-field="Alamat" data-label="Alamat" spellcheck="false" title="Klik untuk mengubah">${escapeHtml(r.Alamat)}</td>
      <td data-label="Kategori">
        <select class="pill-select cat-select" data-id="${escapeHtml(r.ID)}">
          <option value="" ${!r.Kategori ? 'selected' : ''}>—</option>
          ${catOptions.map(c => `<option value="${escapeHtml(c)}" ${r.Kategori === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          <option value="___new___">+ Kategori Baru...</option>
        </select>
      </td>
      <td data-label="Status">
        <select class="pill-select status-select ${isTercetak ? 'status-tercetak' : 'status-belum'}" data-id="${escapeHtml(r.ID)}">
          <option value="false" ${!isTercetak ? 'selected' : ''}>Belum</option>
          <option value="true" ${isTercetak ? 'selected' : ''}>Tercetak</option>
        </select>
      </td>
      <td class="guest-row__actions">
        <a class="btn btn--ghost btn--sm" href="#/edit/${encodeURIComponent(r.ID)}">Ubah</a>
        <button class="btn btn--ghost btn--sm btn-delete" data-id="${escapeHtml(r.ID)}">Hapus</button>
      </td>
    </tr>
  `;
}

function wire(container, rows) {
  container.querySelectorAll('#tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      const cats = ['Semua', ...new Set(rows.map((r) => r.Kategori).filter(Boolean))];
      container.querySelector('#table').innerHTML = tableView(rows, cats);
      container.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === btn));
      wireRowActions(container, rows);
      wireInlineEdits(container, rows);
    });
  });

  container.querySelector('#search').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    const cats = ['Semua', ...new Set(rows.map((r) => r.Kategori).filter(Boolean))];
    container.querySelector('#table').innerHTML = tableView(rows, cats);
    wireRowActions(container, rows);
    wireInlineEdits(container, rows);
  });

  container.querySelector('#export-excel').addEventListener('click', () => {
    exportExcel(rows);
    toast('Berkas Excel diunduh');
  });

  const importInput = container.querySelector('#import-excel');
  importInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    container.innerHTML = '<div class="empty-state">Mengimpor data, mohon tunggu…</div>';
    
    try {
      const parsedGuests = await importExcel(file);
      let successCount = 0;
      
      // We process them sequentially. For large files, you'd want a bulk API
      for (const guest of parsedGuests) {
        if (guest.ID) {
          // Update existing
          try { await api().update(guest.ID, guest); successCount++; } catch(e) {}
        } else {
          // Add new
          try { await api().add(guest); successCount++; } catch(e) {}
        }
      }
      
      toast(`Berhasil mengimpor ${successCount} tamu`);
      renderDashboard(container);
    } catch (err) {
      toast(err.message);
      renderDashboard(container);
    }
    
    importInput.value = ''; // Reset
  });

  wireRowActions(container, rows);
  wireInlineEdits(container, rows);
}

function wireInlineEdits(container, rows) {
  const cells = container.querySelectorAll('.editable-cell');
  
  cells.forEach(cell => {
    // Prevent line breaks, treat Enter as Save
    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        cell.blur(); // Triggers the blur event to save
      }
    });

    cell.addEventListener('blur', async (e) => {
      const id = cell.dataset.id;
      const field = cell.dataset.field;
      const newValue = cell.innerText.trim();
      
      const guest = rows.find(r => r.ID === id);
      if (!guest) return;
      
      const oldValue = guest[field] || '';
      
      if (newValue !== oldValue) {
        try {
          const patch = { [field]: newValue };
          // Optimistic UI update
          guest[field] = newValue; 
          
          await api().update(id, patch);
          
          // Visual feedback
          cell.style.transition = 'none';
          cell.style.backgroundColor = '#d4edda'; // light green
          setTimeout(() => {
            cell.style.transition = 'background 0.5s';
            cell.style.backgroundColor = '';
          }, 300);
          
        } catch (err) {
          toast(apiErrorMessage(err));
          // Revert on error
          cell.innerText = oldValue;
          guest[field] = oldValue;
        }
      }
    });
  });

  // Wire Category Dropdowns
  container.querySelectorAll('.cat-select').forEach(select => {
    select.addEventListener('change', async (e) => {
      const id = select.dataset.id;
      let newValue = select.value;
      const guest = rows.find(r => r.ID === id);
      if (!guest) return;

      if (newValue === '___new___') {
        const newCat = prompt('Masukkan nama kategori baru:');
        if (newCat !== null && newCat.trim() !== '') {
          newValue = newCat.trim();
        } else {
          // Revert to old value if cancelled
          select.value = guest.Kategori || '';
          return;
        }
      }

      try {
        guest.Kategori = newValue;
        await api().update(id, { Kategori: newValue });
        toast('Kategori diperbarui');
        renderDashboard(container); // Re-render to update tabs and lists
      } catch (err) {
        toast(apiErrorMessage(err));
      }
    });
  });

  // Wire Status Dropdowns
  container.querySelectorAll('.status-select').forEach(select => {
    select.addEventListener('change', async (e) => {
      const id = select.dataset.id;
      const isPrinted = select.value === 'true';
      const guest = rows.find(r => r.ID === id);
      if (!guest) return;

      try {
        if (isPrinted) {
          guest.SudahDicetak = true;
          guest.DicetakPada = new Date().toISOString();
          await api().update(id, { SudahDicetak: true, DicetakPada: guest.DicetakPada });
        } else {
          guest.SudahDicetak = false;
          guest.DicetakPada = '';
          await api().update(id, { SudahDicetak: false, DicetakPada: '' });
        }
        
        // Update class styling immediately
        select.className = `pill-select status-select ${isPrinted ? 'status-tercetak' : 'status-belum'}`;
        toast('Status diperbarui');
        
        // Slightly delay re-render so it doesn't jarringly lose focus
        setTimeout(() => renderDashboard(container), 300);
      } catch (err) {
        toast(apiErrorMessage(err));
        select.value = guest.SudahDicetak ? 'true' : 'false';
      }
    });
  });
}

function wireRowActions(container, rows) {
  container.querySelectorAll('.btn-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const guest = rows.find((r) => r.ID === id);
      if (!confirm(`Hapus ${guest?.Nama || 'tamu ini'} dari daftar?`)) return;
      try {
        await api().remove(id);
        toast('Tamu dihapus');
        renderDashboard(container);
      } catch (err) {
        toast(apiErrorMessage(err));
      }
    });
  });
}
