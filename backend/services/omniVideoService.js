const OMNI_MODEL = process.env.GEMINI_OMNI_MODEL || 'gemini-omni-1.2-flash';
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

// Lightweight in-memory MP4 cache for Render Free (512MB RAM safe)
const MAX_CACHED_VIDEOS = 6;
const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const videoCache = new Map(); // interactionId -> { buffer, mimeType, createdAt }

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) {
    throw new Error('GEMINI_API_KEY Render environment mein set nahi hai.');
  }
  return key;
}

function pruneCache() {
  const now = Date.now();
  for (const [id, entry] of videoCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      videoCache.delete(id);
    }
  }
  while (videoCache.size > MAX_CACHED_VIDEOS) {
    const oldestKey = videoCache.keys().next().value;
    if (oldestKey) videoCache.delete(oldestKey);
    else break;
  }
}

function cacheVideo(interactionId, buffer, mimeType = 'video/mp4') {
  pruneCache();
  videoCache.set(interactionId, { buffer, mimeType, createdAt: Date.now() });
}

function normalizeAspectRatio(format) {
  if (format === '9:16') return '9:16';
  if (format === '16:9') return '16:9';
  return '9:16'; // Omni supports 9:16 and 16:9; map 1:1 to vertical reel
}

function normalizeDuration(durationSec) {
  const n = Math.round(Number(durationSec) || 10);
  const clamped = Math.max(3, Math.min(15, n));
  return `${clamped}s`;
}

function normalizeResolution(resolution) {
  const allowed = ['360p', '720p', '1080p'];
  return allowed.includes(resolution) ? resolution : '720p';
}

function buildCinemaPrompt(project) {
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  const styleLabel = project.style || '3D Cartoon';
  const genreLabel = project.genre || 'Horror';
  const language = project.language || 'Hindi';

  const visualStyle =
    styleLabel === '2D Cartoon'
      ? 'High-end theatrical 2D animated film with hand-painted Indian backgrounds, rich expressive character acting, and fluid cel animation'
      : 'Pixar and Illumination quality 3D animated theatrical short film, stylized Indian characters with expressive eyes, smooth natural lip-sync, subsurface skin shading, cinematic volumetric lighting, shallow depth of field, 24fps film look';

  const sceneBeats = scenes.slice(0, 4).map((sc, idx) => {
    const ch = (sc.characters && sc.characters[0]) || {};
    const speaker = ch.name || 'Rahul';
    const action = ch.action || 'standing and reacting';
    const expression = ch.expression || 'expressive';
    const dialogue = (ch.dialogue || '').trim();
    const loc = (sc.location || 'indian village night').replace(/_/g, ' ');
    const lighting = (sc.lighting || 'cinematic warm lantern and moonlight').replace(/_/g, ' ');
    const camShot = (sc.camera && sc.camera.shot) || 'medium';
    const camMove = (sc.camera && sc.camera.movement) || 'slow push in';

    const dialoguePart = dialogue
      ? `${speaker} speaks naturally in ${language} with accurate lip-sync: "${dialogue}"`
      : `${speaker} reacts silently with vivid facial expressions.`;

    return `Shot ${idx + 1} (${camShot} shot, ${camMove}): Set in ${loc} with ${lighting} lighting. ${speaker} (${expression} expression) is ${action}. ${dialoguePart}`;
  });

  const characterBible =
    'Consistent character designs throughout all shots: Rahul (young Indian man, messy dark hair, teal cotton kurta, brown trousers), Riya (young Indian woman, braided hair, mustard kurti with maroon dupatta), Elder/Mysterious figure if present (traditional shawl, holding a warm glowing brass lantern).';

  const beatsText =
    sceneBeats.length > 0
      ? sceneBeats.join(' ')
      : `A dramatic opening shot for "${project.title}" in an atmospheric Indian setting with expressive character acting and natural ${language} dialogue.`;

  return [
    `${visualStyle}.`,
    `Genre & Mood: ${genreLabel} story titled "${project.title}".`,
    characterBible,
    `Sequence: ${beatsText}`,
    `Audio: Clear, natural ${language} voice acting with synchronized lip movement, rich atmospheric foley and subtle cinematic background score matching the ${genreLabel.toLowerCase()} mood. No subtitles, no text overlays, no watermarks.`
  ].join(' ');
}

function parseApiError(status, rawText) {
  let message = rawText || `Gemini Omni API error (${status})`;
  try {
    const parsed = JSON.parse(rawText);
    message = parsed.error?.message || parsed.message || message;
  } catch {
    // keep rawText
  }

  const lower = String(message).toLowerCase();
  if (
    status === 403 ||
    status === 429 ||
    lower.includes('billing') ||
    lower.includes('quota') ||
    lower.includes('free tier') ||
    lower.includes('permission') ||
    lower.includes('paid')
  ) {
    return {
      code: 'BILLING_OR_QUOTA',
      message:
        'Cinema AI (gemini-omni-1.2-flash) ke liye Google AI Studio par Paid Billing enabled GEMINI_API_KEY chahiye (Omni mein Free Tier nahi hota). Abhi test karne ke liye Instant 3D Mode (₹0) use kar sakte ho.',
      detail: message
    };
  }

  return {
    code: 'OMNI_API_ERROR',
    message: `Cinema AI error (${status}): ${message}`,
    detail: message
  };
}

function extractVideoItem(interactionData) {
  // Official REST schema: steps[] -> { type: 'model_output', content: [{ type: 'video', data|uri, mime_type }] }
  if (Array.isArray(interactionData?.steps)) {
    for (let i = interactionData.steps.length - 1; i >= 0; i--) {
      const step = interactionData.steps[i];
      if (Array.isArray(step?.content)) {
        for (const item of step.content) {
          if (item && item.type === 'video' && (item.data || item.uri)) {
            return item;
          }
        }
      }
    }
  }
  // Defensive fallback: outputs[]
  if (Array.isArray(interactionData?.outputs)) {
    for (let i = interactionData.outputs.length - 1; i >= 0; i--) {
      const out = interactionData.outputs[i];
      if (out && out.type === 'video' && (out.data || out.uri)) {
        return out;
      }
    }
  }
  return null;
}

async function resolveVideoBuffer(videoItem) {
  if (videoItem.data) {
    return {
      buffer: Buffer.from(videoItem.data, 'base64'),
      mimeType: videoItem.mime_type || 'video/mp4'
    };
  }
  if (videoItem.uri) {
    const apiKey = getApiKey();
    const res = await fetch(videoItem.uri, {
      headers: { 'x-goog-api-key': apiKey }
    });
    if (!res.ok) {
      throw new Error(`Failed to download generated video from URI (${res.status})`);
    }
    const arrBuf = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrBuf),
      mimeType: videoItem.mime_type || res.headers.get('content-type') || 'video/mp4'
    };
  }
  return null;
}

async function startOmniVideoGeneration({
  project,
  durationSec = 10,
  resolution = '720p',
  aspectRatio,
  previousInteractionId = null,
  editInstruction = null
}) {
  const apiKey = getApiKey();
  const prompt = editInstruction
    ? `${editInstruction}. Preserve the 3D Pixar-style Indian animated look, character continuity, and natural Hindi audio quality. No watermarks or on-screen text.`
    : buildCinemaPrompt(project);

  const payload = {
    model: OMNI_MODEL,
    background: true,
    store: true,
    input: prompt,
    response_format: {
      type: 'video',
      aspect_ratio: normalizeAspectRatio(aspectRatio || project?.format),
      duration: normalizeDuration(durationSec),
      resolution: normalizeResolution(resolution)
    }
  };

  if (previousInteractionId) {
    payload.previous_interaction_id = previousInteractionId;
  }

  const res = await fetch(INTERACTIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload)
  });

  const rawText = await res.text();
  if (!res.ok) {
    const errInfo = parseApiError(res.status, rawText);
    const err = new Error(errInfo.message);
    err.code = errInfo.code;
    err.detail = errInfo.detail;
    err.httpStatus = res.status;
    throw err;
  }

  const data = JSON.parse(rawText);
  const interactionId = data.id;
  const status = data.status || 'in_progress';

  let videoUrl = null;
  let bytes = 0;
  if (status === 'completed') {
    const videoItem = extractVideoItem(data);
    if (videoItem) {
      const resolved = await resolveVideoBuffer(videoItem);
      if (resolved) {
        cacheVideo(interactionId, resolved.buffer, resolved.mimeType);
        videoUrl = `/api/omni-video/${encodeURIComponent(interactionId)}`;
        bytes = resolved.buffer.length;
      }
    }
  }

  return {
    interactionId,
    status,
    model: OMNI_MODEL,
    videoUrl,
    bytes,
    promptPreview: prompt.slice(0, 260)
  };
}

async function pollOmniInteraction(interactionId) {
  if (!interactionId) {
    throw new Error('interactionId is required');
  }

  // Already cached locally?
  const cached = videoCache.get(interactionId);
  if (cached) {
    return {
      interactionId,
      status: 'completed',
      videoUrl: `/api/omni-video/${encodeURIComponent(interactionId)}`,
      bytes: cached.buffer.length
    };
  }

  const apiKey = getApiKey();
  const res = await fetch(`${INTERACTIONS_URL}/${encodeURIComponent(interactionId)}`, {
    method: 'GET',
    headers: { 'x-goog-api-key': apiKey }
  });

  const rawText = await res.text();
  if (!res.ok) {
    const errInfo = parseApiError(res.status, rawText);
    return {
      interactionId,
      status: 'failed',
      code: errInfo.code,
      error: errInfo.message,
      detail: errInfo.detail
    };
  }

  const data = JSON.parse(rawText);
  const status = data.status || 'in_progress';

  if (status === 'completed') {
    const videoItem = extractVideoItem(data);
    if (!videoItem) {
      return {
        interactionId,
        status: 'failed',
        error: 'Video interaction completed, lekin response mein video data nahi mila.'
      };
    }
    const resolved = await resolveVideoBuffer(videoItem);
    if (!resolved) {
      return {
        interactionId,
        status: 'failed',
        error: 'Generated video download nahi ho paya.'
      };
    }
    cacheVideo(interactionId, resolved.buffer, resolved.mimeType);
    return {
      interactionId,
      status: 'completed',
      videoUrl: `/api/omni-video/${encodeURIComponent(interactionId)}`,
      bytes: resolved.buffer.length
    };
  }

  if (status === 'failed' || status === 'cancelled') {
    const reason =
      data.error?.message ||
      data.failure_reason ||
      'Cinema AI video generation fail ho gayi (safety ya server limit).';
    return {
      interactionId,
      status: 'failed',
      error: reason
    };
  }

  return {
    interactionId,
    status: 'in_progress'
  };
}

async function getCachedOrFetchVideo(interactionId) {
  const cached = videoCache.get(interactionId);
  if (cached) return cached;

  // Attempt on-demand hydration if server restarted
  const polled = await pollOmniInteraction(interactionId);
  if (polled.status === 'completed') {
    return videoCache.get(interactionId) || null;
  }
  return null;
}

module.exports = {
  OMNI_MODEL,
  buildCinemaPrompt,
  startOmniVideoGeneration,
  pollOmniInteraction,
  getCachedOrFetchVideo
};
