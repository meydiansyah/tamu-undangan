export async function recognizeImage(file, onProgress) {
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  const modelsString = import.meta.env.VITE_OPENROUTER_MODELS || 'google/gemini-2.5-flash:free,meta-llama/llama-3.2-11b-vision-instruct:free,google/gemma-4-26b-a4b-it:free';
  const models = modelsString.split(',').map(m => m.trim()).filter(Boolean);

  if (!apiKey) {
    throw new Error('OpenRouter API Key belum diatur di .env');
  }

  // Start smooth progress simulation
  let currentProgress = 0.2;
  if (onProgress) onProgress(currentProgress);

  const progressInterval = setInterval(() => {
    // Ease-out towards 95% progress asymptotically
    currentProgress += (0.95 - currentProgress) * 0.05;
    if (onProgress) onProgress(currentProgress);
  }, 250);

  try {
    // Convert file to base64
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const prompt = `
      Anda adalah ahli membaca tulisan tangan (OCR) tingkat lanjut yang mengerti konteks nama-nama orang Indonesia, KHUSUSNYA daerah Sumatera Barat (Minangkabau).
      Ekstrak daftar nama tamu undangan dan alamat (jika ada) dari foto tulisan tangan berikut.
      
      Aturan ekstraksi sangat ketat:
      1. Analisis huruf demi huruf secara logis. Hati-hati dengan tulisan bersambung. Mayoritas tamu berasal dari Sumatera Barat, jadi nama-nama khas Minang atau ejaan lama sangat umum dijumpai (contoh: "Hendro Pariaman" bukan "Henolo Parliandre").
      2. Perhatikan gelar adat Minangkabau! Tulisan "DT" (Datuk), "Sutan" (St), "Sidi" (Sd), atau "Bagindo" (Bgd) sangat sering muncul. Huruf "PT." di awal nama hampir tidak masuk akal dalam konteks tamu perorangan, itu PASTI "DT." (contoh KELIRU: "PT. AN-NO", yang BENAR: "DT. ARNO").
      3. Jika ada alamat/asal daerah, biasanya merujuk pada nama nagari, jorong, kecamatan, atau kota di Sumatera Barat (contoh: Padang, Bukittinggi, Pariaman, Payakumbuh, Solok, dsb).
      4. Abaikan nomor urut daftar (1, 2, 3, dst).
      5. Kembalikan HASIL AKHIR HANYA berupa JSON array yang berisi objek dengan properti "nama" (string) dan "alamat" (string, kosongkan jika tidak ada).
      
      PENTING: Jangan sertakan blok kode markdown (seperti \`\`\`json) atau teks pengantar apa pun. Keluarkan murni JSON array.
    `;

    let textContent = null;
    let successfulModel = '';
    let errors = [];

    for (let i = 0; i < models.length; i++) {
      const currentModel = models[i];
      
      const payload = {
        model: currentModel,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: base64Data } }
            ]
          }
        ]
      };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': window.location.href,
            'X-Title': 'Buku Tamu Undangan'
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const detail = err.error?.metadata?.raw || err.error?.message || `Error HTTP ${res.status}`;
          throw new Error(typeof detail === 'object' ? JSON.stringify(detail) : detail);
        }

        const data = await res.json();
        textContent = data.choices?.[0]?.message?.content;
        
        if (textContent) {
          successfulModel = currentModel;
          break; // Success! Exit loop.
        } else {
          throw new Error('Respons kosong dari model');
        }
      } catch (err) {
        console.warn(`Model ${currentModel} gagal:`, err.message);
        errors.push(`${currentModel}: ${err.message}`);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    if (!textContent) {
      throw new Error(`Semua model gagal membaca gambar:\n${errors.join('\n')}`);
    }

    let guests = [];
    try {
      const cleanJSON = textContent.replace(/```json\n?|```\n?/g, '').trim();
      guests = JSON.parse(cleanJSON);
      if (!Array.isArray(guests)) guests = [];
    } catch (e) {
      throw new Error(`Gagal mem-parsing hasil respons JSON dari model ${successfulModel}`);
    }

    if (onProgress) onProgress(1.0);

    return {
      text: `Processed by OpenRouter (${successfulModel})`,
      guests
    };
  } finally {
    clearInterval(progressInterval);
  }
}
