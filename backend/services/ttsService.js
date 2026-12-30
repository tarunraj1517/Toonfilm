function pcm16ToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function resolveCharacterVoiceProfile(charId = '', charName = '', requestedVoice = '') {
  const key = `${charId} ${charName} ${requestedVoice}`.toLowerCase();
  if (/riya|swara|female|girl|maa|dadi|woman|lady|sister|beti|bahu|chudail/.test(key)) {
    return { geminiVoice: 'Kore', fallbackRate: 1.06, fallbackDetune: 120, role: 'female' };
  }
  if (/budha|baba|old|villain|shadow|bhoot|ghost|chacha|uncle|waiter|dhaba|monster|narrator/.test(key)) {
    return { geminiVoice: 'Charon', fallbackRate: 0.88, fallbackDetune: -420, role: 'old_male' };
  }
  return { geminiVoice: 'Puck', fallbackRate: 0.96, fallbackDetune: -180, role: 'young_male' };
}

async function synthesizeWithGeminiTTS(text, geminiVoice) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('No GEMINI_API_KEY');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [{ parts: [{ text: `Speak naturally in Hindi/Hinglish with clear dramatic emotion: ${text}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: geminiVoice }
        }
      }
    }
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('Gemini TTS HTTP ' + res.status);
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!part?.data) throw new Error('Gemini TTS returned no audio');
  const pcmBuf = Buffer.from(part.data, 'base64');
  const wavBuf = pcm16ToWavBuffer(pcmBuf, 24000, 1, 16);
  return { audioBase64: wavBuf.toString('base64'), mimeType: 'audio/wav', engine: 'gemini-tts', playbackRate: 1.0, detune: 0 };
}

async function synthesizeWithGoogleFallback(text, profile) {
  const clean = (text || 'Namaste').slice(0, 190);
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=hi&client=tw-ob&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
  });
  if (!res.ok) throw new Error('Fallback TTS HTTP ' + res.status);
  const arr = await res.arrayBuffer();
  return {
    audioBase64: Buffer.from(arr).toString('base64'),
    mimeType: 'audio/mpeg',
    engine: 'google-tts-pitched',
    playbackRate: profile.fallbackRate,
    detune: profile.fallbackDetune
  };
}

async function synthesizeSpeechBase64(text, voice = '', charId = '', charName = '') {
  const safeText = (text || 'Scene ready').trim();
  const profile = resolveCharacterVoiceProfile(charId, charName, voice);
  try {
    return await synthesizeWithGeminiTTS(safeText, profile.geminiVoice);
  } catch (err) {
    console.warn('[TTS] Gemini TTS unavailable, using pitched fallback:', err.message);
  }
  try {
    return await synthesizeWithGoogleFallback(safeText, profile);
  } catch (err) {
    console.warn('[TTS] Fallback failed:', err.message);
    return { audioBase64: null, mimeType: 'audio/mpeg', engine: 'silent', playbackRate: 1.0, detune: 0 };
  }
}

module.exports = { synthesizeSpeechBase64 };
