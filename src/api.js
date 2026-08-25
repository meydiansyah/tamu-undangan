const URL_KEY = 'tamu.appsScriptUrl';
const MOCK_KEY = 'tamu.mockData';

export function getAppsScriptUrl() {
  return localStorage.getItem(URL_KEY) || '';
}

export function setAppsScriptUrl(url) {
  localStorage.setItem(URL_KEY, url.trim());
}

export function isDemoMode() {
  return !getAppsScriptUrl();
}

// ponytail: localStorage mock stands in for the real Sheet until an Apps
// Script URL is configured in Settings. Same shape as the remote API below,
// so views never know which one they're talking to.
function readMock() {
  try {
    return JSON.parse(localStorage.getItem(MOCK_KEY)) || [];
  } catch {
    return [];
  }
}

function writeMock(rows) {
  localStorage.setItem(MOCK_KEY, JSON.stringify(rows));
}

const mockApi = {
  async list() {
    return readMock();
  },
  async add(guest) {
    const rows = readMock();
    const row = {
      ID: crypto.randomUUID(),
      Nama: guest.Nama || '',
      Kategori: guest.Kategori || '',
      Alamat: guest.Alamat || '',
      JumlahTamu: guest.JumlahTamu || 1,
      Catatan: guest.Catatan || '',
      SudahDicetak: false,
      DitambahkanPada: new Date().toISOString(),
      DicetakPada: '',
    };
    rows.push(row);
    writeMock(rows);
    return row;
  },
  async update(id, patch) {
    const rows = readMock();
    const idx = rows.findIndex((r) => r.ID === id);
    if (idx === -1) throw new Error('Tamu tidak ditemukan');
    rows[idx] = { ...rows[idx], ...patch };
    writeMock(rows);
    return rows[idx];
  },
  async remove(id) {
    writeMock(readMock().filter((r) => r.ID !== id));
  },
  async markPrinted(ids) {
    const rows = readMock();
    const now = new Date().toISOString();
    const target = ids === 'all-unprinted'
      ? rows.filter((r) => !r.SudahDicetak).map((r) => r.ID)
      : ids;
    for (const row of rows) {
      if (target.includes(row.ID)) {
        row.SudahDicetak = true;
        row.DicetakPada = now;
      }
    }
    writeMock(rows);
    return rows.filter((r) => target.includes(r.ID));
  },
};

// Apps Script quirk: POST with Content-Type: text/plain avoids a CORS
// preflight the Web App doesn't answer. JSON body still parsed server-side.
async function post(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

function remoteApi(url) {
  return {
    async list() {
      const res = await fetch(`${url}?action=list`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    },
    add: (guest) => post(url, { action: 'add', ...guest }),
    update: (id, patch) => post(url, { action: 'update', ID: id, ...patch }),
    remove: (id) => post(url, { action: 'delete', ID: id }),
    markPrinted: (ids) => post(url, { action: 'markPrinted', ids }),
  };
}

export function api() {
  const url = getAppsScriptUrl();
  return url ? remoteApi(url) : mockApi;
}
