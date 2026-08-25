import { api } from '../api.js';
import { toast, escapeHtml, apiErrorMessage, errorCard } from '../util.js';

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
    
    <a href="#/tambah" class="fab-btn" title="Tambah Tamu">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14m-7-7h14"/></svg>
    </a>

    <div class="tabs" id="tabs">
      ${categories.map((c) => `<button data-cat="${escapeHtml(c)}" class="${c === activeCategory ? 'active' : ''}">${escapeHtml(c)}</button>`).join('')}
    </div>
    <div class="filter-row">
      <input type="search" id="search" placeholder="Cari nama atau alamat…" value="${escapeHtml(searchTerm)}" />
    </div>

    <div class="guest-table" id="table">${tableView(rows)}</div>
  `;
}

function tableView(rows) {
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
    <div class="guest-row guest-row--head">
      <span>ID</span><span>Nama</span><span>Alamat</span><span>Kategori</span><span>Status</span><span></span>
    </div>
    ${filtered.map(rowView).join('')}
  `;
}

function rowView(r) {
  const stamp = r.SudahDicetak
    ? '<span class="stamp stamp--tercetak">Tercetak</span>'
    : '<span class="stamp stamp--belum">Belum</span>';
  return `
    <div class="guest-row" data-id="${escapeHtml(r.ID)}">
      <span class="guest-row__id">${escapeHtml(String(r.ID).slice(0, 6))}</span>
      <span class="guest-row__name">${escapeHtml(r.Nama)}</span>
      <span class="guest-row__meta">${escapeHtml(r.Alamat)}</span>
      <span class="guest-row__category">${escapeHtml(r.Kategori || '—')}</span>
      <span>${stamp}</span>
      <span class="guest-row__actions">
        <a class="btn btn--ghost btn--sm" href="#/edit/${encodeURIComponent(r.ID)}">Ubah</a>
        <button class="btn btn--ghost btn--sm btn-delete" data-id="${escapeHtml(r.ID)}">Hapus</button>
      </span>
    </div>
  `;
}

function wire(container, rows) {
  container.querySelectorAll('#tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      container.querySelector('#table').innerHTML = tableView(rows);
      container.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === btn));
      wireRowActions(container, rows);
    });
  });

  container.querySelector('#search').addEventListener('input', (e) => {
    searchTerm = e.target.value;
    container.querySelector('#table').innerHTML = tableView(rows);
    wireRowActions(container, rows);
  });

  wireRowActions(container, rows);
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
