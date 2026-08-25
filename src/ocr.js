export async function recognizeImage(file, onProgress) {
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  const modelsString = import.meta.env.VITE_OPENROUTER_MODELS || 'google/gemini-2.5-flash:free,meta-llama/llama-3.2-11b-vision-instruct:free,google/gemma-4-26b-a4b-it:free';
  const models = modelsString.split(',').map(m => m.trim()).filter(Boolean);

  if (!apiKey) {
    throw new Error('OpenRouter API Key belum diatur di .env');
  }

  if (onProgress) onProgress(0.2); // Start

  // Convert file to base64
  const base64Data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result); // Keep the data:image/... prefix for OpenAI format
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  if (onProgress) onProgress(0.4); // Uploading to OpenRouter

  const prompt = `
    Ekstrak daftar nama tamu undangan dari gambar tulisan tangan ini.
    Kembalikan dalam format JSON array yang berisi objek dengan properti "nama" (string) dan "alamat" (string, kosongkan jika tidak ada).
    Jangan sertakan blok kode markdown (seperti \`\`\`json). Hanya JSON murni berupa array, tanpa awalan apapun.
  `;

  let textContent = null;
  let successfulModel = '';
  let errors = [];

  for (let i = 0; i < models.length; i++) {
    const currentModel = models[i];
    
    // Update progress slightly for each retry
    if (onProgress) onProgress(0.4 + (i * 0.15)); 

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
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 detik timeout per model

    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': window.location.href, // OpenRouter expects this
          'X-Title': 'Buku Tamu Undangan' // OpenRouter expects this
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        // Some OpenRouter errors include more detail in metadata
        const detail = err.error?.metadata?.raw || err.error?.message || `Error HTTP ${res.status}`;
        throw new Error(typeof detail === 'object' ? JSON.stringify(detail) : detail);
      }

      const data = await res.json();
      textContent = data.choices?.[0]?.message?.content;
      
      if (textContent) {
        successfulModel = currentModel;
        break; // Success! Exit the retry loop.
      } else {
        throw new Error('Respons kosong dari model');
      }
    } catch (err) {
      console.warn(`Model ${currentModel} gagal:`, err.message);
      errors.push(`${currentModel}: ${err.message}`);
      // Continue to next model in the loop
    }
  }

  if (!textContent) {
    throw new Error(`Semua model gagal membaca gambar:\n${errors.join('\n')}`);
  }

  if (onProgress) onProgress(0.9);

  let guests = [];
  try {
    // Some models wrap in markdown anyway, so strip it just in case
    const cleanJSON = textContent.replace(/```json\n?|```\n?/g, '').trim();
    guests = JSON.parse(cleanJSON);
    if (!Array.isArray(guests)) {
      guests = [];
    }
  } catch (e) {
    throw new Error(`Gagal mem-parsing hasil respons JSON dari model ${successfulModel}`);
  }

  if (onProgress) onProgress(1.0);

  return {
    text: `Processed by OpenRouter (${successfulModel})`,
    guests
  };
}
