import { api } from '../api.js';
import {
  toast, escapeHtml, apiErrorMessage, errorCard, openModal, ALL, filter, categoryOptions, inCategory,
} from '../util.js';
import { exportExcel, importExcel } from '../excel.js';
import { downloadWord } from '../word.js';
import { downloadPdf } from '../pdf.js';
import { openGuestForm } from './guestForm.js';
import {
  NO_FILTER, filters, isFiltered, applyFilters, placeOptions,
} from '../filters.js';

const selected = new Set();

const categoriesOf = (rows) => [...new Set(rows.map((r) => r.Kategori).filter(Boolean))];

export async function renderDashboard(container) {
  // Refreshing after a save keeps the current table on screen instead of flashing a loader.
  if (!container.querySelector('#table')) {
    container.innerHTML = '<div class="empty-state">Memuat data…</div>';
  }
  let rows;
  try {
    rows = await api().list();
  } catch (err) {
    container.innerHTML = errorCard(apiErrorMessage(err));
    return;
  }

  if (!categoryOptions(rows).includes(filter.category)) filter.category = ALL;
  const ids = new Set(rows.map((r) => r.ID));
  selected.forEach((id) => { if (!ids.has(id)) selected.delete(id); });

  const scroll = container.querySelector('.guest-table-wrapper');
  const [left, top] = scroll ? [scroll.scrollLeft, scroll.scrollTop] : [0, 0];
  container.innerHTML = view(rows);
  wire(container, rows);
  container.querySelector('.guest-table-wrapper')?.scrollTo(left, top);
}

function view(rows) {
  const total = rows.length;
  const printed = rows.filter((r) => r.SudahDicetak).length;

  return `
    <div class="mobile-summary-card">
      <h2>Daftar Tamu</h2>
      <div class="summary-tally">
        <div><b>${total}</b><span>Total</span></div>
        <div class="text-gold"><b>${printed}</b><span>Tercetak</span></div>
        <div class="text-maroon"><b>${total - printed}</b><span>Belum</span></div>
      </div>
    </div>

    <a href="#/generate" class="fab-btn fab-btn--print" title="Cetak Label" aria-label="Cetak Label">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-4-4H8v8h8v-8z"/></svg>
    </a>
    <button type="button" class="fab-btn" id="add-guest" title="Tambah Tamu" aria-label="Tambah Tamu">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14m-7-7h14"/></svg>
    </button>

    <div class="tabs" id="tabs">
      ${categoryOptions(rows).map((c) => `<button type="button" data-cat="${escapeHtml(c)}" class="${c === filter.category ? 'active' : ''}">${escapeHtml(c)}</button>`).join('')}
    </div>
    <div class="filter-row">
      <input type="search" id="search" placeholder="Cari nama, alamat, atau catatan…" aria-label="Cari nama, alamat, atau catatan" value="${escapeHtml(filters.q)}" />
      <button type="button" class="btn btn--sm btn--ghost" id="download-pdf">Unduh PDF</button>
      <button type="button" class="btn btn--sm btn--ghost" id="download-word">Unduh Word</button>
      <button type="button" class="btn btn--sm btn--ghost" id="export-excel">Unduh Excel</button>
      <button type="button" class="btn btn--sm btn--ghost" id="import-btn">Impor Excel</button>
      <input type="file" id="import-excel" accept=".xlsx, .xls" hidden />
      <div class="filter-more">
        <select data-filter="status" aria-label="Status cetak">
          ${options([['', 'Semua status'], ['belum', 'Belum dicetak'], ['sudah', 'Sudah dicetak']], filters.status)}
        </select>
        <select data-filter="place" id="filter-place" aria-label="Alamat"></select>
        <select data-filter="sort" aria-label="Urutkan">
          ${options([['', 'Urutan daftar'], ['az', 'Nama A–Z'], ['za', 'Nama Z–A'], ['baru', 'Terbaru ditambahkan']], filters.sort)}
        </select>
        <label class="filter-check"><input type="checkbox" data-filter="dupes" ${filters.dupes ? 'checked' : ''} /> Nama ganda</label>
        <span class="filter-info" id="filter-info" role="status"></span>
        <button type="button" class="btn btn--sm btn--ghost" id="filter-reset">Hapus filter</button>
      </div>
    </div>

    <div class="bulk-bar" id="bulk-bar" hidden>
      <b id="bulk-count" aria-live="polite"></b>
      <button type="button" class="btn btn--sm btn--ghost" data-bulk="status">Ubah status</button>
      <button type="button" class="btn btn--sm btn--ghost" data-bulk="alamat">Ubah alamat</button>
      <button type="button" class="btn btn--sm btn--ghost" data-bulk="kategori">Ubah kategori</button>
      <button type="button" class="btn btn--sm btn--maroon" data-bulk="hapus">Hapus</button>
      <button type="button" class="btn btn--sm btn--ghost" data-bulk="batal">Batal pilih</button>
    </div>

    <div id="table"></div>
  `;
}

const options = (list, current) => list
  .map(([value, label]) => `<option value="${escapeHtml(value)}" ${value === current ? 'selected' : ''}>${escapeHtml(label)}</option>`)
  .join('');

const filterRows = (rows) => applyFilters(rows, filter.category, filters);

function tableView(rows) {
  const filtered = filterRows(rows);

  if (!filtered.length) {
    return rows.length
      ? '<div class="empty-state"><h3>Tidak ada tamu yang cocok</h3><p>Ubah pencarian atau filter, atau pilih kategori lain.</p></div>'
      : '<div class="empty-state"><h3>Belum ada tamu</h3><p>Tekan tombol + untuk menambah tamu, atau impor berkas Excel.</p></div>';
  }

  const categories = categoriesOf(rows);
  return `
    <div class="guest-table-wrapper">
      <table class="spreadsheet-table">
        <thead>
          <tr>
            <th class="col-check"><label class="check"><input type="checkbox" id="select-all" aria-label="Pilih semua tamu yang tampil" /></label></th>
            <th class="col-name">Nama</th>
            <th>Alamat</th>
            <th>Kategori</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((r) => rowView(r, categories)).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function rowView(r, categories) {
  const isTercetak = Boolean(r.SudahDicetak);
  const isSelected = selected.has(r.ID);
  const id = escapeHtml(r.ID);

  return `
    <tr class="${isSelected ? 'is-selected' : ''}">
      <td class="col-check"><label class="check"><input type="checkbox" class="row-check" data-id="${id}" ${isSelected ? 'checked' : ''} aria-label="Pilih ${escapeHtml(r.Nama)}" /></label></td>
      <td class="col-name guest-row__name editable-cell" contenteditable="true" data-id="${id}" data-field="Nama" aria-label="Nama" spellcheck="false">${escapeHtml(r.Nama)}</td>
      <td class="guest-row__meta editable-cell" contenteditable="true" data-id="${id}" data-field="Alamat" aria-label="Alamat" spellcheck="false">${escapeHtml(r.Alamat)}</td>
      <td>
        <select class="pill-select cat-select" data-id="${id}" aria-label="Kategori">
          <option value="" ${!r.Kategori ? 'selected' : ''}>Tanpa kategori</option>
          ${categories.map((c) => `<option value="${escapeHtml(c)}" ${r.Kategori === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          <option value="___new___">+ Kategori Baru...</option>
        </select>
      </td>
      <td>
        <select class="pill-select status-select ${isTercetak ? 'status-tercetak' : 'status-belum'}" data-id="${id}" aria-label="Status">
          <option value="false" ${!isTercetak ? 'selected' : ''}>Belum</option>
          <option value="true" ${isTercetak ? 'selected' : ''}>Tercetak</option>
        </select>
      </td>
      <td>
        <div class="guest-row__actions">
          <button type="button" class="btn btn--ghost btn--sm btn-edit" data-id="${id}">Ubah</button>
          <button type="button" class="btn btn--danger btn--sm btn-delete" data-id="${id}">Hapus</button>
        </div>
      </td>
    </tr>
  `;
}

function syncSelection(container, rows) {
  const visible = filterRows(rows);
  const count = selected.size;
  container.querySelector('#bulk-bar').hidden = !count;
  container.querySelector('#bulk-count').textContent = `${count} dipilih`;
  const all = container.querySelector('#select-all');
  if (all) {
    all.checked = count > 0 && count === visible.length;
    all.indeterminate = count > 0 && count < visible.length;
  }
  container.querySelectorAll('.row-check').forEach((box) => {
    box.checked = selected.has(box.dataset.id);
    box.closest('tr').classList.toggle('is-selected', box.checked);
  });
}

function paintTable(container, rows) {
  // Addresses on offer follow the category, and pick up inline edits.
  const places = placeOptions(inCategory(rows, filter.category));
  if (!places.some((p) => p.value === filters.place)) filters.place = '';
  container.querySelector('#filter-place').innerHTML = options(
    [['', 'Semua alamat'], ...places.map((p) => [p.value, `${p.label} (${p.count})`])],
    filters.place,
  );

  // Bulk actions only ever touch rows that are on screen, so filtering drops hidden picks.
  const visible = new Set(filterRows(rows).map((r) => r.ID));
  selected.forEach((id) => { if (!visible.has(id)) selected.delete(id); });

  container.querySelector('#table').innerHTML = tableView(rows);
  // Downloads take exactly what the table shows.
  const count = visible.size;
  container.querySelector('#download-pdf').textContent = `Unduh PDF (${count})`;
  container.querySelector('#download-word').textContent = `Unduh Word (${count})`;
  container.querySelector('#export-excel').textContent = `Unduh Excel (${count})`;
  container.querySelector('#filter-reset').hidden = !isFiltered();
  const total = inCategory(rows, filter.category).length;
  container.querySelector('#filter-info').textContent = count < total ? `Menampilkan ${count} dari ${total} tamu` : '';
  wireRowActions(container, rows);
  wireInlineEdits(container, rows);

  container.querySelector('#select-all')?.addEventListener('change', (e) => {
    visible.forEach((id) => (e.target.checked ? selected.add(id) : selected.delete(id)));
    syncSelection(container, rows);
  });
  container.querySelectorAll('.row-check').forEach((box) => {
    box.addEventListener('change', () => {
      if (box.checked) selected.add(box.dataset.id);
      else selected.delete(box.dataset.id);
      syncSelection(container, rows);
    });
  });
  syncSelection(container, rows);
}

function wire(container, rows) {
  const refresh = () => renderDashboard(container);

  container.querySelectorAll('#tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter.category = btn.dataset.cat;
      container.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === btn));
      paintTable(container, rows);
    });
  });

  container.querySelector('#search').addEventListener('input', (e) => {
    filters.q = e.target.value;
    paintTable(container, rows);
  });

  container.querySelectorAll('[data-filter]').forEach((input) => {
    input.addEventListener('change', () => {
      filters[input.dataset.filter] = input.type === 'checkbox' ? input.checked : input.value;
      paintTable(container, rows);
    });
  });

  container.querySelector('#filter-reset').addEventListener('click', () => {
    Object.assign(filters, NO_FILTER);
    container.querySelector('#search').value = '';
    container.querySelectorAll('[data-filter]').forEach((input) => {
      if (input.type === 'checkbox') input.checked = false;
      else input.value = '';
    });
    paintTable(container, rows);
  });

  container.querySelector('#add-guest').addEventListener('click', () => {
    openGuestForm({ rows, onSaved: refresh });
  });

  container.querySelector('#download-pdf').addEventListener('click', () => {
    const guests = filterRows(rows);
    if (!guests.length) return toast('Tidak ada tamu untuk diunduh');
    downloadPdf(guests, filter.category);
    toast(`Berkas PDF berisi ${guests.length} label diunduh`);
  });

  container.querySelector('#download-word').addEventListener('click', () => {
    const guests = filterRows(rows);
    if (!guests.length) return toast('Tidak ada tamu untuk diunduh');
    downloadWord(guests, filter.category);
    toast(`Berkas Word berisi ${guests.length} label diunduh`);
  });

  container.querySelector('#export-excel').addEventListener('click', () => {
    const guests = filterRows(rows);
    if (!guests.length) return toast('Tidak ada tamu untuk diunduh');
    exportExcel(guests, filter.category);
    toast(`Berkas Excel berisi ${guests.length} tamu diunduh`);
  });

  const importInput = container.querySelector('#import-excel');
  container.querySelector('#import-btn').addEventListener('click', () => importInput.click());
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
          try { await api().update(guest.ID, guest); successCount++; } catch (e) {}
        } else {
          // Add new
          try { await api().add(guest); successCount++; } catch (e) {}
        }
      }

      toast(`Berhasil mengimpor ${successCount} tamu`);
    } catch (err) {
      toast(err.message);
    }
    refresh();
  });

  container.querySelectorAll('[data-bulk]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.bulk === 'batal') {
        selected.clear();
        syncSelection(container, rows);
        return;
      }
      openBulkModal(btn.dataset.bulk, rows, refresh);
    });
  });

  paintTable(container, rows);
}

const BULK = {
  status: {
    title: 'Ubah status',
    submit: 'Terapkan status',
    done: 'Status diperbarui',
    field: () => `
      <label for="bulk-value">Status baru</label>
      <select id="bulk-value" name="value">
        <option value="true">Tercetak</option>
        <option value="false">Belum</option>
      </select>`,
  },
  alamat: {
    title: 'Ubah alamat',
    submit: 'Terapkan alamat',
    done: 'Alamat diperbarui',
    field: () => `
      <label for="bulk-value">Alamat baru</label>
      <textarea id="bulk-value" name="value" required></textarea>`,
  },
  kategori: {
    title: 'Ubah kategori',
    submit: 'Terapkan kategori',
    done: 'Kategori diperbarui',
    field: (rows) => `
      <label for="bulk-value">Kategori baru</label>
      <input id="bulk-value" name="value" list="bulk-kategori" placeholder="Kosongkan untuk menghapus kategori" />
      <datalist id="bulk-kategori">${categoriesOf(rows).map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>`,
  },
  hapus: {
    title: 'Hapus tamu',
    submit: 'Hapus',
    done: 'Tamu dihapus',
    field: () => '',
  },
};

function openBulkModal(kind, rows, refresh) {
  const spec = BULK[kind];
  const targets = rows.filter((r) => selected.has(r.ID));
  const names = targets.slice(0, 5).map((r) => r.Nama).join(', ');
  const rest = targets.length > 5 ? `, dan ${targets.length - 5} lainnya` : '';
  const isDelete = kind === 'hapus';

  const modal = openModal({
    title: spec.title,
    body: `
      <p class="modal__lead">${targets.length} tamu: ${escapeHtml(names + rest)}.${isDelete ? ' <strong>Data yang dihapus tidak bisa dikembalikan.</strong>' : ''}</p>
      <form>
        ${isDelete ? '' : `<div class="field">${spec.field(rows)}</div>`}
        <p class="modal__progress" role="status"></p>
        <div class="form-actions">
          <button type="submit" class="btn ${isDelete ? 'btn--maroon' : ''}">${isDelete ? `Hapus ${targets.length} tamu` : spec.submit}</button>
          <button type="button" class="btn btn--ghost" data-close ${isDelete ? 'autofocus' : ''}>Batal</button>
        </div>
      </form>
    `,
  });

  modal.el.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = String(new FormData(e.target).get('value') ?? '').trim();
    const progress = modal.el.querySelector('.modal__progress');
    modal.setBusy(true);
    progress.textContent = 'Menyimpan…';

    const failed = await applyBulk(kind, targets.map((r) => r.ID), value, (n) => {
      progress.textContent = `Skrip spreadsheet versi lama, menyimpan satu per satu ${n}/${targets.length}…`;
    });

    modal.close();
    // Rows that failed stay selected so the action can be retried.
    selected.clear();
    failed.forEach((id) => selected.add(id));
    toast(failed.length
      ? `${targets.length - failed.length} berhasil, ${failed.length} gagal. Baris yang gagal masih terpilih.`
      : `${spec.done} (${targets.length} tamu)`);
    refresh();
  });
}

async function applyBulk(kind, ids, value, onProgress) {
  const printed = value === 'true';
  const patch = {
    status: { SudahDicetak: printed, DicetakPada: printed ? new Date().toISOString() : '' },
    alamat: { Alamat: value },
    kategori: { Kategori: value },
  }[kind]; // undefined for 'hapus'

  try {
    if (kind === 'hapus') await api().removeMany(ids);
    else await api().updateMany(ids, patch);
    return [];
  } catch (err) {
    // Only an Apps Script deployment from before the batch actions gets the slow path.
    if (!String(err?.message).includes('Aksi tidak dikenal')) return ids;
  }

  if (patch?.SudahDicetak) {
    try {
      await api().markPrinted(ids);
      return [];
    } catch {
      return ids;
    }
  }

  // One request per row, in order: Apps Script drops concurrent writes.
  const failed = [];
  for (const [i, id] of ids.entries()) {
    onProgress(i + 1);
    try {
      if (kind === 'hapus') await api().remove(id);
      else await api().update(id, patch);
    } catch {
      failed.push(id);
    }
  }
  return failed;
}

function wireInlineEdits(container, rows) {
  const cells = container.querySelectorAll('.editable-cell');

  cells.forEach((cell) => {
    // Prevent line breaks, treat Enter as Save
    cell.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        cell.blur(); // Triggers the blur event to save
      }
    });

    cell.addEventListener('blur', async () => {
      const id = cell.dataset.id;
      const field = cell.dataset.field;
      const newValue = cell.innerText.trim();

      const guest = rows.find((r) => r.ID === id);
      if (!guest) return;

      const oldValue = String(guest[field] ?? '');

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
  container.querySelectorAll('.cat-select').forEach((select) => {
    select.addEventListener('change', async () => {
      const id = select.dataset.id;
      let newValue = select.value;
      const guest = rows.find((r) => r.ID === id);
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
        await api().update(id, { Kategori: newValue });
        toast('Kategori diperbarui');
        renderDashboard(container); // Re-render to update tabs and lists
      } catch (err) {
        select.value = guest.Kategori || '';
        toast(apiErrorMessage(err));
      }
    });
  });

  // Wire Status Dropdowns
  container.querySelectorAll('.status-select').forEach((select) => {
    select.addEventListener('change', async () => {
      const id = select.dataset.id;
      const isPrinted = select.value === 'true';
      const guest = rows.find((r) => r.ID === id);
      if (!guest) return;

      try {
        await api().update(id, {
          SudahDicetak: isPrinted,
          DicetakPada: isPrinted ? new Date().toISOString() : '',
        });
        toast('Status diperbarui');
        renderDashboard(container);
      } catch (err) {
        toast(apiErrorMessage(err));
        select.value = guest.SudahDicetak ? 'true' : 'false';
      }
    });
  });
}

function wireRowActions(container, rows) {
  container.querySelectorAll('.btn-edit').forEach((btn) => {
    btn.addEventListener('click', () => {
      const guest = rows.find((r) => r.ID === btn.dataset.id);
      openGuestForm({ rows, guest, onSaved: () => renderDashboard(container) });
    });
  });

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
