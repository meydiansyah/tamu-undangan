import { api } from '../api.js';
import {
  PRESETS, loadLabelConfig, saveLabelConfig, setOrientation, centerLabels, nudge, fitProblem, splitSheets, renderLabelSheetsHTML,
} from '../print.js';
import { downloadWord } from '../word.js';
import { downloadPdf } from '../pdf.js';
import { exportExcel } from '../excel.js';
import {
  toast, escapeHtml, apiErrorMessage, errorCard, openModal, ALL, filter, categoryOptions,
} from '../util.js';
import {
  NO_FILTER, filters, isFiltered, applyFilters, describeFilters,
} from '../filters.js';

const COUNTS = [['cols', 'Kolom'], ['rows', 'Baris']];

const SIZES = [
  ['labelWidthMm', 'Lebar label'],
  ['labelHeightMm', 'Tinggi label'],
  ['gapXMm', 'Celah antar label, samping'],
  ['gapYMm', 'Celah antar label, bawah'],
  ['marginTopMm', 'Tepi atas ke label'],
  ['marginLeftMm', 'Tepi kiri ke label'],
];

const PAPER = [['pageWidthMm', 'Lebar lembar'], ['pageHeightMm', 'Tinggi lembar']];

const FEEDS = [
  ['folio', 'Kertas F4 213 × 330, seperti di Word'],
  ['exact', 'Ukuran kertas pas'],
  ['left', 'Di sisi kiri tray A4'],
  ['center', 'Di tengah tray A4'],
  ['right', 'Di sisi kanan tray A4'],
];

// Where each arrow moves the printout.
const NUDGES = [
  ['marginLeftMm', -0.5, '←', 'Geser ke kiri'],
  ['marginTopMm', -0.5, '↑', 'Geser ke atas'],
  ['marginTopMm', 0.5, '↓', 'Geser ke bawah'],
  ['marginLeftMm', 0.5, '→', 'Geser ke kanan'],
];

const FONTS = [['nameFontPt', 'Nama'], ['addressFontPt', 'Baris lain']];

const FIELDS = [...COUNTS, ...SIZES, ...PAPER, ...FONTS];
// What the − and + buttons move by, and the range that is accepted.
const LIMITS = {
  cols: { step: 1, min: 1, max: 20 },
  rows: { step: 1, min: 1, max: 30 },
  nameFontPt: { step: 0.5, min: 6, max: 24 },
  addressFontPt: { step: 0.5, min: 6, max: 24 },
};
const PX_PER_MM = 96 / 25.4;

export async function renderGenerate(container) {
  container.innerHTML = '<div class="empty-state">Memuat data…</div>';
  let rows;
  try {
    rows = await api().list();
  } catch (err) {
    container.innerHTML = errorCard(apiErrorMessage(err));
    return;
  }
  const categories = categoryOptions(rows);
  if (!categories.includes(filter.category)) filter.category = ALL;
  let guests; // chosen category, narrowed by the list's filters; set by applyCategory
  let toPrint; // the labels on the preview: not yet printed, or all of them for a reprint
  let reprint;
  const config = loadLabelConfig();
  const isA4 = () => config.preset === 'a4';
  const isLandscape = () => config.pageWidthMm > config.pageHeightMm;

  const stepper = ([key, label]) => `
    <div class="field">
      <label for="f-${key}">${label}</label>
      <div class="stepper">
        <button type="button" class="btn btn--ghost" data-step="-1" data-for="${key}" aria-label="Kurangi ${label.toLowerCase()}">−</button>
        <input id="f-${key}" name="${key}" type="number" inputmode="decimal" min="${LIMITS[key].min}" max="${LIMITS[key].max}" step="${LIMITS[key].step}" />
        <button type="button" class="btn btn--ghost" data-step="1" data-for="${key}" aria-label="Tambah ${label.toLowerCase()}">+</button>
      </div>
    </div>`;

  const orientationOption = (value, label) => `
    <label class="segment">
      <input type="radio" name="orientation" value="${value}" ${(value === 'landscape') === isLandscape() ? 'checked' : ''} />
      <span><i class="page-icon page-icon--${value}" aria-hidden="true"></i>${label}</span>
    </label>`;

  container.innerHTML = `
    <a class="btn btn--ghost btn--sm no-print back-link" href="#/">Kembali ke daftar</a>
    <h2 class="no-print">Cetak Label Undangan</h2>
    <p class="print-intro no-print" id="intro" aria-live="polite"></p>

    <div class="print-layout">
      <div class="print-panel no-print">
        <div class="field">
          <label for="f-category">Kategori tamu</label>
          <select id="f-category">
            ${categories.map((c) => `<option value="${escapeHtml(c)}" ${c === filter.category ? 'selected' : ''}>${escapeHtml(c)} (${applyFilters(rows, c, filters).length})</option>`).join('')}
          </select>
        </div>
        ${isFiltered() ? `
        <div class="filter-note">
          <p>Hanya tamu sesuai filter di daftar: ${escapeHtml(describeFilters(rows))}.</p>
          <button type="button" class="btn btn--ghost btn--sm" id="clear-filter">Hapus filter</button>
        </div>` : ''}
        <form id="config-form">
          <div class="field">
            <label for="f-preset">Jenis kertas</label>
            <select id="f-preset" name="preset">
              ${Object.entries(PRESETS).map(([key, p]) => `<option value="${key}">${p.name}</option>`).join('')}
            </select>
          </div>

          <fieldset data-only="a4">
            <legend>Posisi kertas A4</legend>
            <div class="segments">
              ${orientationOption('portrait', 'Tegak')}
              ${orientationOption('landscape', 'Mendatar')}
            </div>
          </fieldset>

          <fieldset>
            <legend>Label per lembar</legend>
            <div class="print-pair">
              ${COUNTS.map(stepper).join('')}
            </div>
            <p class="print-summary" id="summary" aria-live="polite"></p>
          </fieldset>

          <fieldset>
            <legend>Ukuran huruf (pt)</legend>
            <div class="print-pair">
              ${FONTS.map(stepper).join('')}
            </div>
          </fieldset>

          <fieldset data-only="label">
            <legend>Ukur lembar labelnya (mm)</legend>
            <div class="print-pair">
              ${PAPER.map(([key, label]) => `
                <div class="field">
                  <label for="f-${key}">${label}</label>
                  <input id="f-${key}" name="${key}" type="number" inputmode="decimal" min="0" step="0.1" />
                </div>`).join('')}
            </div>
            <button type="button" class="btn btn--ghost btn--sm print-wide" id="center-btn">Tengahkan label di lembar</button>
            <div class="field print-feed">
              <label for="f-feed">Posisi kertas di printer</label>
              <select id="f-feed" name="feed">
                ${FEEDS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
              </select>
            </div>
          </fieldset>

          <fieldset>
            <legend>Geser hasil cetak (0,5 mm)</legend>
            <div class="nudges">
              ${NUDGES.map(([key, delta, arrow, label]) => `<button type="button" class="btn btn--ghost" data-nudge="${key}" data-delta="${delta}" aria-label="${label}" title="${label}">${arrow}</button>`).join('')}
            </div>
          </fieldset>

          <p class="print-warning" id="fit-warning" role="alert" hidden></p>

          <details class="print-advanced">
            <summary>Ukuran dan jarak (mm)</summary>
            <div class="print-pair">
              ${SIZES.map(([key, label]) => `
                <div class="field">
                  <label for="f-${key}">${label}</label>
                  <input id="f-${key}" name="${key}" type="number" inputmode="decimal" min="0" step="0.1" />
                </div>`).join('')}
            </div>
            <button type="button" class="btn btn--ghost btn--sm" id="reset-btn">Kembalikan ukuran awal</button>
          </details>
        </form>

        <div class="print-actions">
          <button type="button" class="btn btn--gold" id="print-btn"></button>
          <p class="print-summary">Di dialog cetak pilih Skala 100% dan Margin: Tidak ada. Uji dulu di HVS, lalu tempelkan ke lembar label sambil diterawang.</p>
          <button type="button" class="btn btn--ghost" id="pdf-btn"></button>
          <button type="button" class="btn btn--ghost" id="word-btn"></button>
          <p class="print-summary">Word memakai format file label Anda (12 label per lembar). Pengaturan ukuran di atas tidak berlaku untuk Word.</p>
          <button type="button" class="btn btn--ghost" id="excel-btn"></button>
          <p class="print-summary" id="why-disabled"></p>
        </div>
      </div>

      <div class="label-preview-wrap" id="preview"></div>
    </div>
  `;

  const preview = container.querySelector('#preview');
  const form = container.querySelector('#config-form');

  // Shrinks the sheet on screen so the whole page width is visible (print is unaffected).
  function fitPreview() {
    const room = preview.clientWidth - 24;
    preview.style.setProperty('--fit', Math.min(1, room / (config.pageWidthMm * PX_PER_MM)));
  }

  function fillInputs() {
    for (const [key] of FIELDS) form.elements[key].value = config[key];
    form.elements.preset.value = config.preset;
    form.elements.feed.value = config.feed;
    form.querySelectorAll('[data-only]').forEach((el) => { el.hidden = (el.dataset.only === 'a4') !== isA4(); });
  }

  function repaint() {
    preview.innerHTML = renderLabelSheetsHTML(toPrint, config);
    fitPreview();

    const perSheet = config.cols * config.rows;
    container.querySelector('#summary').textContent = `${config.cols} × ${config.rows} = ${perSheet} label per lembar`
      + (toPrint.length ? `, perlu ${splitSheets(toPrint, config).length} lembar.` : '.');

    const warning = container.querySelector('#fit-warning');
    warning.textContent = fitProblem(config);
    warning.hidden = !warning.textContent;
  }

  function update() {
    saveLabelConfig(config);
    repaint();
  }

  function applyCategory() {
    guests = applyFilters(rows, filter.category, filters);
    // Asking the list for "Sudah dicetak" means printing those again.
    reprint = filters.status === 'sudah';
    toPrint = reprint ? guests : guests.filter((r) => !r.SudahDicetak);
    const $ = (id) => container.querySelector(id);
    $('#intro').textContent = reprint
      ? `${toPrint.length} tamu sudah dicetak, siap dicetak ulang.`
      : `${toPrint.length} dari ${guests.length} tamu belum dicetak.`;
    $('#print-btn').textContent = `${reprint ? 'Cetak ulang' : 'Cetak'} ${toPrint.length} label`;
    $('#pdf-btn').textContent = `Unduh PDF (${guests.length} tamu)`;
    $('#word-btn').textContent = `Unduh Word (${guests.length} tamu)`;
    $('#excel-btn').textContent = `Unduh Excel (${guests.length} tamu)`;
    $('#print-btn').disabled = !toPrint.length;
    $('#pdf-btn').disabled = $('#word-btn').disabled = $('#excel-btn').disabled = !guests.length;
    $('#why-disabled').textContent = !rows.length
      ? 'Belum ada tamu. Tambahkan tamu di daftar dulu.'
      : !guests.length ? 'Tidak ada tamu yang cocok dengan filter di kategori ini.'
      : !toPrint.length ? 'Semua tamu di pilihan ini sudah dicetak. Untuk mencetak ulang, pilih filter "Sudah dicetak" di daftar.' : '';
    repaint();
  }

  fillInputs();
  applyCategory();
  new ResizeObserver(fitPreview).observe(preview);

  container.querySelector('#f-category').addEventListener('change', (e) => {
    filter.category = e.target.value;
    applyCategory();
  });

  form.addEventListener('submit', (e) => e.preventDefault());

  container.querySelector('#clear-filter')?.addEventListener('click', () => {
    Object.assign(filters, NO_FILTER);
    renderGenerate(container);
  });

  form.addEventListener('input', (e) => {
    const { name: key, value } = e.target;
    if (key === 'preset') {
      Object.assign(config, loadLabelConfig(value));
      fillInputs();
      update();
      return;
    }
    if (key === 'feed') {
      config.feed = value;
      update();
      return;
    }
    if (key === 'orientation') {
      setOrientation(config, value === 'landscape');
      form.elements.cols.value = config.cols;
      update();
      return;
    }
    const n = Number(value);
    // Zero is fine for gaps and margins; zero columns or sizes would break the sheet.
    const isSpacing = key.startsWith('gap') || key.startsWith('margin');
    if (value === '' || n < 0 || (!n && !isSpacing)) return;
    // A number still being typed ("1" on the way to "12") waits until it is in range.
    if (LIMITS[key] && (n < LIMITS[key].min || n > LIMITS[key].max)) return;
    config[key] = key === 'cols' || key === 'rows' ? Math.ceil(n) : n;
    update();
  });

  // Leaving a field empty or invalid puts the value in use back.
  form.addEventListener('change', (e) => {
    if (e.target.type === 'number') e.target.value = config[e.target.name];
  });

  form.querySelectorAll('[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.for;
      const { step, min, max } = LIMITS[key];
      config[key] = Math.min(max, Math.max(min, config[key] + step * Number(btn.dataset.step)));
      form.elements[key].value = config[key];
      update();
    });
  });

  form.querySelectorAll('[data-nudge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.nudge;
      nudge(config, key, Number(btn.dataset.delta));
      form.elements[key].value = config[key];
      update();
    });
  });

  container.querySelector('#center-btn').addEventListener('click', () => {
    centerLabels(config);
    fillInputs();
    update();
  });

  container.querySelector('#reset-btn').addEventListener('click', () => {
    const landscape = isLandscape();
    Object.assign(config, PRESETS[config.preset].config);
    if (isA4()) setOrientation(config, landscape);
    fillInputs();
    update();
    toast('Ukuran dikembalikan ke awal');
  });

  container.querySelector('#pdf-btn').addEventListener('click', () => {
    downloadPdf(guests, filter.category);
    toast(`Berkas PDF berisi ${guests.length} label diunduh`);
  });

  container.querySelector('#word-btn').addEventListener('click', () => {
    downloadWord(guests, filter.category);
    toast(`Berkas Word berisi ${guests.length} label diunduh`);
  });

  container.querySelector('#excel-btn').addEventListener('click', () => {
    exportExcel(guests, filter.category);
    toast(`Berkas Excel berisi ${guests.length} tamu diunduh`);
  });

  // Outlines are for a trial print on plain paper, held up against the label sheet.
  function printSheets(outlines) {
    if (outlines) {
      preview.classList.add('print-guides');
      window.addEventListener('afterprint', () => preview.classList.remove('print-guides'), { once: true });
    }
    window.print();
  }

  container.querySelector('#print-btn').addEventListener('click', () => {
    const modal = openModal({
      title: 'Pakai garis tepi?',
      body: `
        <p class="modal__lead">${toPrint.length} label (kategori: ${escapeHtml(filter.category)}).</p>
        <p><strong>Dengan garis tepi:</strong> untuk uji di HVS, lalu diterawang di atas lembar label. Status tamu tidak berubah.</p>
        <p><strong>Tanpa garis:</strong> untuk kertas label.${reprint ? ' Status tamu tidak berubah.' : ' Tamu ditandai sudah dicetak.'}</p>
        <div class="form-actions form-actions--wrap">
          <button type="button" class="btn btn--gold" data-outlines="true" autofocus>Dengan garis tepi</button>
          <button type="button" class="btn" data-outlines="false">Tanpa garis</button>
          <button type="button" class="btn btn--ghost" data-close>Batal</button>
        </div>
      `,
    });

    modal.el.querySelectorAll('[data-outlines]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const outlines = btn.dataset.outlines === 'true';
        modal.close(); // an open dialog would be printed too
        printSheets(outlines);
        if (outlines || reprint) return; // a trial print, or already marked
        try {
          await api().markPrinted(toPrint.map((r) => r.ID));
          toast('Label dicetak, status diperbarui');
          renderGenerate(container);
        } catch (err) {
          toast(apiErrorMessage(err));
        }
      });
    });
  });
}
