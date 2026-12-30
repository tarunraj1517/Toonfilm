const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

async function synthesizeWithEdge(text, voice = 'hi-IN-MadhurNeural') {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(text);
  const chunks = [];
  await new Promise((resolve, reject) => {
    audioStream.on('data', (c) => chunks.push(c));
    audioStream.on('end', resolve);
    audioStream.on('error', reject);
  });
  return Buffer.concat(chunks);
}

async function synthesizeWithGoogleFallback(text, lang = 'hi') {
  const clean = (text || 'Namaste').slice(0, 190);
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
  });
  if (!res.ok) throw new Error('Fallback TTS failed: ' + res.status);
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function synthesizeSpeechBase64(text, voice = 'hi-IN-MadhurNeural') {
  const safeText = (text || 'Scene ready').trim();
  try {
    const buf = await synthesizeWithEdge(safeText, voice);
    if (buf && buf.length > 500) {
      return { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', engine: 'edge-tts' };
    }
  } catch (err) {
    console.warn('[TTS] Edge-TTS failed, switching to fallback:', err.message);
  }
  try {
    const buf = await synthesizeWithGoogleFallback(safeText, 'hi');
    return { audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', engine: 'google-tts' };
  } catch (err) {
    console.warn('[TTS] Fallback failed:', err.message);
    return { audioBase64: null, mimeType: 'audio/mpeg', engine: 'silent' };
  }
}

module.exports = { synthesizeSpeechBase64 };
