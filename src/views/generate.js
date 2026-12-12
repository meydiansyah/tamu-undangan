import { api } from '../api.js';
import {
  DEFAULT_LABEL_CONFIG, loadLabelConfig, saveLabelConfig, setOrientation, fitProblem, renderLabelSheetsHTML,
} from '../print.js';
import { downloadWord } from '../word.js';
import { toast, apiErrorMessage, errorCard } from '../util.js';

const COUNTS = [['cols', 'Kolom'], ['rows', 'Baris']];

const SIZES = [
  ['labelWidthMm', 'Lebar label'],
  ['labelHeightMm', 'Tinggi label'],
  ['gapXMm', 'Jarak ke samping'],
  ['gapYMm', 'Jarak ke bawah'],
  ['marginTopMm', 'Margin atas'],
  ['marginLeftMm', 'Margin kiri'],
];

const FIELDS = [...COUNTS, ...SIZES];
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
  const isLandscape = () => config.pageWidthMm > config.pageHeightMm;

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
          <fieldset>
            <legend>Posisi kertas A4</legend>
            <div class="segments">
              ${orientationOption('portrait', 'Tegak')}
              ${orientationOption('landscape', 'Mendatar')}
            </div>
          </fieldset>

          <fieldset>
            <legend>Label per lembar</legend>
            <div class="print-pair">
              ${COUNTS.map(([key, label]) => `
                <div class="field">
                  <label for="f-${key}">${label}</label>
                  <div class="stepper">
                    <button type="button" class="btn btn--ghost" data-step="-1" data-for="${key}" aria-label="Kurangi ${label.toLowerCase()}">−</button>
                    <input id="f-${key}" name="${key}" type="number" inputmode="numeric" min="1" step="1" />
                    <button type="button" class="btn btn--ghost" data-step="1" data-for="${key}" aria-label="Tambah ${label.toLowerCase()}">+</button>
                  </div>
                </div>`).join('')}
            </div>
            <p class="print-summary" id="summary" aria-live="polite"></p>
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
          <button type="button" class="btn btn--ghost" id="test-btn" ${unprinted.length ? '' : 'disabled'}>Uji cetak (tanpa menandai)</button>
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
      config[key] = Math.max(1, config[key] + Number(btn.dataset.step));
      form.elements[key].value = config[key];
      update();
    });
  });

  container.querySelector('#reset-btn').addEventListener('click', () => {
    const landscape = isLandscape();
    Object.assign(config, DEFAULT_LABEL_CONFIG);
    setOrientation(config, landscape);
    fillInputs();
    update();
    toast('Ukuran dikembalikan ke awal');
  });

  container.querySelector('#word-btn').addEventListener('click', () => {
    downloadWord(rows);
    toast(`Berkas Word berisi ${rows.length} label diunduh`);
  });

  container.querySelector('#test-btn').addEventListener('click', () => window.print());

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
