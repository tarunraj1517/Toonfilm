const { GoogleGenerativeAI } = require('@google/generative-ai');

const MODEL_FALLBACKS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];

async function generateJsonWithFallback(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing in environment');
  const genAI = new GoogleGenerativeAI(apiKey);

  let lastErr = null;
  for (const modelName of MODEL_FALLBACKS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: { responseMimeType: 'application/json' },
      });
      const res = await model.generateContent(prompt);
      return JSON.parse(res.response.text());
    } catch (err) {
      lastErr = err;
      const msg = String(err && err.message ? err.message : err);
      if (msg.includes('503') || msg.includes('429') || msg.includes('404') || msg.includes('overloaded')) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('All Gemini models failed');
}

async function generateTenStoryIdeas(genre = 'Horror') {
  const prompt = `Generate 10 fresh, engaging 3D cartoon video story ideas for Indian creators in Hinglish for genre "${genre}".
Return strict JSON: { "ideas": [ { "title": "...", "genre": "${genre}", "hook": "..." } ] }`;
  return generateJsonWithFallback(prompt);
}

async function generateSceneJsonScript({ title, genre, duration, language, format }) {
  const prompt = `You are ToonFilm AI Director. Convert this story into a validated 4-scene cinematic 3D animation JSON screenplay.
Story: "${title}" | Genre: ${genre} | Duration: ${duration} | Language: ${language} | Aspect Ratio: ${format}.
STRICT RULES:
- Never output JavaScript code. Output ONLY valid JSON.
- Use 2 to 3 DISTINCT Indian characters across the 4 scenes (pick from ids: "rahul" young man, "riya" young woman, "budha" old man/watchman/barber, "bhoot" ghost/chudail) so different scenes have different speakers and voices!
- Allowed locations: chaukhat, kamra, saloon, gali, peepal, haveli, rasoi
- Allowed lighting: diya, raat, chaand, bhoot, laal, subah
- Allowed camera.shot: wide, medium, closeup
- Allowed camera.movement: static, slow_push_in, pan_right, fast_zoom_in
- Allowed action: idle, walk, run, gesture, talk
- Allowed expression: neutral, scared, shocked, worried, angry, happy, evil, mysterious
- Keep each scene's dialogue punchy, dramatic, natural Hindi/Hinglish (10-20 words per scene) so lip-sync and captions look crisp.
Return format: { "scenes": [ { "scene": 1, "location": "chaukhat", "duration": 6, "lighting": "diya", "sfx": "night_wind", "camera": { "shot": "closeup", "movement": "slow_push_in" }, "characters": [ { "id": "rahul", "name": "Rahul", "action": "talk", "expression": "scared", "dialogue": "...", "voice": "hi-IN-MadhurNeural" } ] } ] }`;
  return generateJsonWithFallback(prompt);
}

async function applySceneEditCommand(scenes, command) {
  const prompt = `Current scenes JSON: ${JSON.stringify(scenes)}
User edit command: "${command}"
Modify ONLY the affected scene(s) and return JSON:
{ "affectedScenes": [1], "summary": "Short Hinglish summary of change", "scenes": [ ...full updated scenes array... ] }`;
  return generateJsonWithFallback(prompt);
}

module.exports = { generateTenStoryIdeas, generateSceneJsonScript, applySceneEditCommand };
