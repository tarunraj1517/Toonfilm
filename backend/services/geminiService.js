const { GoogleGenerativeAI } = require('@google/generative-ai');

const MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];

async function callGeminiJSON(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing in environment');
  const genAI = new GoogleGenerativeAI(apiKey);
  let lastErr;
  for (const modelName of MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: { responseMimeType: 'application/json' }
      });
      const res = await model.generateContent(prompt);
      return JSON.parse(res.response.text());
    } catch (err) {
      lastErr = err;
      if (!String(err.message || '').match(/503|429|404/)) throw err;
    }
  }
  throw lastErr;
}

async function generateTenStoryIdeas(genre = 'Horror') {
  return callGeminiJSON(`Generate 10 fresh, engaging 3D cartoon video story ideas for Indian creators in Hinglish for genre "${genre}".
Return strict JSON: { "ideas": [ { "title": "...", "genre": "${genre}", "hook": "..." } ] }`);
}

async function generateSceneJsonScript({ title, genre, duration, language, format }) {
  return callGeminiJSON(`You are ToonFilm AI Director. Convert this story into a validated 4-scene 3D animation JSON screenplay.
Story: "${title}" | Genre: ${genre} | Duration: ${duration} | Language: ${language} | Aspect Ratio: ${format}.
STRICT RULES: Output ONLY valid JSON.
Allowed locations: village_house, village_dusk, jungle_night, city_street
Allowed lighting: moonlight, lantern_glow, warm_dusk, dramatic_rim, sunset
Allowed camera.shot: wide, medium, closeup
Allowed camera.movement: static, slow_push_in, pan_right, tracking, fast_zoom_in
Allowed action: idle, walk, run, sit, gesture, talk
Allowed expression: neutral, scared, worried, angry, happy, determined, mysterious
Return format: { "scenes": [ { "scene": 1, "location": "village_house", "duration": 8, "lighting": "moonlight", "sfx": "night_wind", "camera": { "shot": "medium", "movement": "slow_push_in" }, "characters": [ { "id": "rahul", "name": "Rahul", "action": "walk", "expression": "scared", "dialogue": "...", "voice": "hi-IN-MadhurNeural" } ] } ] }`);
}

async function applySceneEditCommand(scenes, command) {
  return callGeminiJSON(`Current scenes JSON: ${JSON.stringify(scenes)}
User edit command: "${command}"
Modify ONLY the affected scene(s) and return JSON:
{ "affectedScenes": [1], "summary": "Short Hinglish summary of change", "scenes": [ ...full updated scenes array... ] }`);
}

module.exports = { generateTenStoryIdeas, generateSceneJsonScript, applySceneEditCommand };
