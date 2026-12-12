import { api } from '../api.js';
import {
  PRESETS, loadLabelConfig, saveLabelConfig, setOrientation, centerLabels, fitProblem, renderLabelSheetsHTML,
} from '../print.js';
import { downloadWord } from '../word.js';
import { toast, apiErrorMessage, errorCard } from '../util.js';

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

const FONTS = [['nameFontPt', 'Nama'], ['addressFontPt', 'Alamat']];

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
  const unprinted = rows.filter((r) => !r.SudahDicetak);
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

  const whyDisabled = !rows.length
    ? 'Belum ada tamu. Tambahkan tamu di daftar dulu.'
    : !unprinted.length ? 'Semua tamu sudah dicetak. Ubah status ke "Belum" di daftar untuk mencetak lagi.' : '';

  container.innerHTML = `
    <a class="btn btn--ghost btn--sm no-print back-link" href="#/">Kembali ke daftar</a>
    <h2 class="no-print">Cetak Label Undangan</h2>
    <p class="print-intro no-print">${unprinted.length} dari ${rows.length} tamu belum dicetak.</p>

    <div class="print-layout">
      <div class="print-panel no-print">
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
                  <input id="f-${key}" name="${key}" type="number" inputmode="decimal" min="0" step="0.5" />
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
                  <input id="f-${key}" name="${key}" type="number" inputmode="decimal" min="0" step="0.5" />
                </div>`).join('')}
            </div>
            <button type="button" class="btn btn--ghost btn--sm" id="reset-btn">Kembalikan ukuran awal</button>
          </details>
        </form>

        <div class="print-actions">
          <button type="button" class="btn btn--gold" id="print-btn" ${unprinted.length ? '' : 'disabled'}>Cetak ${unprinted.length} label & tandai selesai</button>
          <button type="button" class="btn btn--ghost" id="test-btn" ${unprinted.length ? '' : 'disabled'}>Uji cetak dengan garis (tanpa menandai)</button>
          <p class="print-summary">Di dialog cetak pilih Skala 100% dan Margin: Tidak ada. Uji dulu di HVS, lalu tempelkan ke lembar label sambil diterawang.</p>
          <button type="button" class="btn btn--ghost" id="word-btn" ${rows.length ? '' : 'disabled'}>Unduh Word (semua ${rows.length} tamu)</button>
          ${whyDisabled ? `<p class="print-summary">${whyDisabled}</p>` : ''}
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
    preview.innerHTML = renderLabelSheetsHTML(unprinted, config);
    fitPreview();

    const perSheet = config.cols * config.rows;
    container.querySelector('#summary').textContent = `${config.cols} × ${config.rows} = ${perSheet} label per lembar`
      + (unprinted.length ? `, perlu ${Math.ceil(unprinted.length / perSheet)} lembar.` : '.');

    const warning = container.querySelector('#fit-warning');
    warning.textContent = fitProblem(config);
    warning.hidden = !warning.textContent;
  }

  function update() {
    saveLabelConfig(config);
    repaint();
  }

  fillInputs();
  repaint();
  new ResizeObserver(fitPreview).observe(preview);

  form.addEventListener('submit', (e) => e.preventDefault());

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
      config[key] = Math.max(0, config[key] + Number(btn.dataset.delta));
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

  container.querySelector('#word-btn').addEventListener('click', () => {
    downloadWord(rows);
    toast(`Berkas Word berisi ${rows.length} label diunduh`);
  });

  // The test print draws each label's outline so it can be laid over the real sheet.
  container.querySelector('#test-btn').addEventListener('click', () => {
    preview.classList.add('print-guides');
    window.addEventListener('afterprint', () => preview.classList.remove('print-guides'), { once: true });
    window.print();
  });

  container.querySelector('#print-btn').addEventListener('click', async () => {
    if (!confirm(`Cetak ${unprinted.length} label dan tandai sebagai sudah dicetak?`)) return;
    window.print();
    try {
      await api().markPrinted(unprinted.map((r) => r.ID));
      toast('Label dicetak, status diperbarui');
      renderGenerate(container);
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  });
}
