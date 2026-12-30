'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  fetchStoryIdeas,
  generateScript,
  triggerRender,
  pollOmniStatus,
  triggerOmniEdit,
  resolveMediaUrl,
  editSceneByChat,
  listProjects,
  deleteProject,
  ProjectRecord,
  SceneItem
} from '../lib/api';
import { renderScenesToVideo } from '../lib/videoRecorder';

const ThreeStage = dynamic(() => import('../components/ThreeStage'), { ssr: false });

type Route = 'home' | 'studio' | 'projects' | 'assets' | 'pricing' | 'settings' | 'support' | 'legal';

const GENRE_POSTERS: Record<string, string> = {
  Horror: '/images/horror.jpg',
  Suspense: '/images/horror.jpg',
  Cartoon: '/images/village.jpg',
  Comedy: '/images/village.jpg',
  Mystery: '/images/horror.jpg',
  Fantasy: '/images/village.jpg',
  'Kids Stories': '/images/village.jpg',
  Action: '/images/action.jpg',
  'Sci-Fi': '/images/action.jpg',
  Emotional: '/images/emotional.jpg'
};

const DEFAULT_SCENES: SceneItem[] = [
  {
    scene: 1,
    location: 'village_house',
    duration: 8,
    lighting: 'moonlight',
    sfx: 'night_wind',
    camera: { shot: 'medium', movement: 'slow_push_in' },
    characters: [{ id: 'rahul', name: 'Rahul', action: 'walk', expression: 'scared', dialogue: 'Yahan koi hai? Itni raat ko kaun awaaz de raha hai?', voice: 'hi-IN-MadhurNeural' }]
  },
  {
    scene: 2,
    location: 'village_house',
    duration: 9,
    lighting: 'lantern_glow',
    sfx: 'wooden_door_creak',
    camera: { shot: 'wide', movement: 'pan_right' },
    characters: [{ id: 'riya', name: 'Riya', action: 'idle', expression: 'worried', dialogue: 'Rahul, bargad ke ped ki taraf mat jao.', voice: 'hi-IN-SwaraNeural' }]
  }
];

const PLANS = [
  { id: 'free', name: 'Free', price: '₹0', duration: 'No final MP4 render', jobs: '0 render jobs/day', jobsNum: 0, note: 'Story ideas, script editing aur voice previews test karne ke liye.' },
  { id: 'starter', name: 'Starter', price: '₹199', duration: 'Up to 1m 45s video', jobs: '2 render jobs/day', jobsNum: 2, note: 'Daily Reels aur Shorts creators ke liye best entry plan.' },
  { id: 'creator', name: 'Creator', price: '₹499', duration: 'Up to 9 min video', jobs: '3 render jobs/day', jobsNum: 3, note: 'Long-form Hindi YouTube cartoon stories aur regular episodes.', highlight: true },
  { id: 'studio', name: 'Studio', price: '₹999', duration: 'Extended max length', jobs: '5 render jobs/day', jobsNum: 5, note: 'Multi-channel teams aur high-volume daily uploads ke liye.' }
];

const VOICES = [
  { id: 'hi-IN-MadhurNeural', name: 'Madhur (Hindi Male)', engine: 'Edge-TTS', tone: 'Youthful, Clear', sample: 'Yahan koi hai? Itni raat ko kaun awaaz de raha hai?' },
  { id: 'hi-IN-SwaraNeural', name: 'Swara (Hindi Female)', engine: 'Edge-TTS', tone: 'Warm, Expressive', sample: 'Rahul, bargad ke ped ki taraf mat jao.' },
  { id: 'hi-IN-DeepNarrator', name: 'Kabir (Deep Storyteller)', engine: 'Edge-TTS / ElevenLabs', tone: 'Cinematic Suspense', sample: 'Raat ke do baje gaon ke jungle mein sannata chhaya tha.' }
];

export default function ToonFilmApp() {
  const [route, setRoute] = useState<Route>('home');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [authModal, setAuthModal] = useState<null | 'login' | 'signup'>(null);
  const [userName, setUserName] = useState('Tarun Raj');
  const [userEmail, setUserEmail] = useState('tarun@toonfilm.in');
  const [activePlanId, setActivePlanId] = useState('creator');
  const [jobsUsed, setJobsUsed] = useState(0);
  const [toast, setToast] = useState('');

  const [homePrompt, setHomePrompt] = useState('');
  const [homeDuration, setHomeDuration] = useState('1 min');
  const [homeFormat, setHomeFormat] = useState('16:9');

  const [step, setStep] = useState(1);
  const [busyMsg, setBusyMsg] = useState('');
  const [ideas, setIdeas] = useState<Array<{ title: string; genre?: string; hook: string }>>([]);
  const [project, setProject] = useState<ProjectRecord>({
    title: 'Raat 2 Baje Jungle Mein Anjaan Awaaz',
    genre: 'Horror',
    duration: '1 min',
    language: 'Hindi',
    format: '16:9',
    style: '3D Cartoon',
    status: 'draft',
    scenes: DEFAULT_SCENES
  });
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [stagePlaying, setStagePlaying] = useState(true);
  const [stageEnv, setStageEnv] = useState('village_house');
  const [stageShot, setStageShot] = useState('medium');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [chatCmd, setChatCmd] = useState('');
  const [chatLog, setChatLog] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    { role: 'ai', text: 'Video ya Scene JSON ready hone par koi bhi edit command likho (e.g. "Scene 2 mein camera zoom karo" ya "Rahul ka face angry karo").' }
  ]);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [expiryBadge, setExpiryBadge] = useState('Auto-delete: 48h after render');
  const [videoExt, setVideoExt] = useState('mp4');
  const [renderMode, setRenderMode] = useState<'cinema_ai' | 'fast_3d'>('cinema_ai');
  const [omniDuration, setOmniDuration] = useState<5 | 10 | 15>(10);
  const [omniResolution, setOmniResolution] = useState<'360p' | '720p' | '1080p'>('720p');
  const [lastOmniId, setLastOmniId] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<{ message: string; isBilling?: boolean } | null>(null);
  const [chatEditMode, setChatEditMode] = useState<'video' | 'script'>('script');

  const [savedProjects, setSavedProjects] = useState<ProjectRecord[]>([]);
  const [projFilter, setProjFilter] = useState<'all' | 'rendered' | 'draft'>('all');
  const [projQuery, setProjQuery] = useState('');

  const [assetTab, setAssetTab] = useState<'characters' | 'voices'>('characters');
  const [characters, setCharacters] = useState([
    { id: 'rahul', name: 'Rahul', role: 'Main Lead', outfit: 'Teal kurta, brown trousers', color: '#3A8D8C', voiceId: 'hi-IN-MadhurNeural', locked: true },
    { id: 'riya', name: 'Riya', role: 'Co-Lead', outfit: 'Mustard kurti, maroon dupatta', color: '#D89B3C', voiceId: 'hi-IN-SwaraNeural', locked: true },
    { id: 'villain', name: 'Shadow', role: 'Antagonist', outfit: 'Dark hooded shawl, lantern', color: '#7E3F3F', voiceId: 'hi-IN-DeepNarrator', locked: true }
  ]);

  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | 'refund'>('privacy');

  const activePlan = PLANS.find((p) => p.id === activePlanId) || PLANS[2];
  const jobsRemaining = Math.max(0, activePlan.jobsNum - jobsUsed);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }

  async function refreshProjects() {
    try {
      const data = await listProjects();
      if (Array.isArray(data.projects)) setSavedProjects(data.projects);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshProjects();
  }, []);

  async function loadIdeas(genreOverride?: string) {
    const g = genreOverride || project.genre;
    setBusyMsg('Gemini AI 10 fresh story ideas bana raha hai...');
    try {
      const data = await fetchStoryIdeas(g);
      setIdeas(data.ideas || []);
      notify('10 fresh Hindi story ideas ready');
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : 'Ideas generate nahi ho paye');
    } finally {
      setBusyMsg('');
    }
  }

  async function buildRealScript(customTitle?: string) {
    const titleToUse = customTitle || project.title;
    setBusyMsg('Validated Scene JSON screenplay ban raha hai (MongoDB mein save hoga)...');
    try {
      const data = await generateScript({
        title: titleToUse,
        genre: project.genre,
        duration: project.duration,
        language: project.language,
        format: project.format,
        style: project.style
      });
      if (data.project) {
        setProject(data.project);
        setActiveSceneIdx(0);
        setStep(3);
        refreshProjects();
        notify('Screenplay ready aur MongoDB mein save ho gaya');
      }
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : 'Script error');
    } finally {
      setBusyMsg('');
    }
  }

  async function waitForOmniVideo(interactionId: string, labelPrefix: string): Promise<{ videoUrl: string; interactionId: string }> {
    const startTs = Date.now();
    const maxWaitMs = 240000;
    while (Date.now() - startTs < maxWaitMs) {
      const elapsed = Math.round((Date.now() - startTs) / 1000);
      setBusyMsg(`${labelPrefix} (${elapsed}s)...`);
      await new Promise((r) => setTimeout(r, 4000));
      const statusData = await pollOmniStatus(interactionId);
      if (statusData.status === 'completed' && statusData.videoUrl) {
        return { videoUrl: resolveMediaUrl(statusData.videoUrl), interactionId };
      }
      if (statusData.status === 'failed') {
        const err = new Error(statusData.error || 'Cinema AI video generation fail ho gayi.') as Error & { isBilling?: boolean };
        err.isBilling = statusData.code === 'BILLING_OR_QUOTA';
        throw err;
      }
    }
    throw new Error('Cinema AI render timeout ho gaya (4 min). Dobara try karo ya 5s/360p select karo.');
  }

  async function handleLiveRender(modeOverride?: 'cinema_ai' | 'fast_3d') {
    const modeToUse = modeOverride || renderMode;
    setRenderError(null);
    let activeProj = project;
    if (!activeProj._id || !activeProj.scenes || activeProj.scenes.length === 0) {
      setBusyMsg('Nayi story ka Scene JSON screenplay ban raha hai...');
      try {
        const created = await generateScript({
          title: activeProj.title,
          genre: activeProj.genre,
          duration: activeProj.duration,
          language: activeProj.language,
          format: activeProj.format,
          style: activeProj.style
        });
        if (created.project) {
          activeProj = created.project;
          setProject(created.project);
          refreshProjects();
        } else {
          notify('Script generate nahi ho paya');
          setBusyMsg('');
          return;
        }
      } catch (e: unknown) {
        notify(e instanceof Error ? e.message : 'Script error');
        setBusyMsg('');
        return;
      }
    }
    setProject((p) => ({ ...p, mp4Url: null }));
    setBusyMsg(
      modeToUse === 'cinema_ai'
        ? `Cinema AI (Gemini Omni 1.2 Flash) ${omniDuration}s ${omniResolution} video start kar raha hai...`
        : 'Hindi character voices generate ho rahi hain (Render Backend)...'
    );
    try {
      const data = await triggerRender(activeProj._id!, {
        renderMode: modeToUse,
        durationSec: omniDuration,
        resolution: omniResolution
      });
      if (data.error) {
        setRenderError({ message: data.error, isBilling: data.code === 'BILLING_OR_QUOTA' });
        notify(data.error);
        return;
      }

      if (data.mode === 'cinema_ai') {
        let finalUrl = data.videoUrl ? resolveMediaUrl(data.videoUrl) : '';
        if (!finalUrl && data.interactionId) {
          const done = await waitForOmniVideo(data.interactionId, `Cinema AI Pixar 3D video render ho raha hai (${omniDuration}s ${omniResolution})`);
          finalUrl = done.videoUrl;
        }
        if (!finalUrl) {
          throw new Error('Cinema AI video URL return nahi hua.');
        }
        setLastOmniId(data.interactionId || null);
        setChatEditMode('video');
        setVideoExt('mp4');
        setJobsUsed((j) => j + 1);
        setProject((p) => ({ ...p, status: 'rendered', mp4Url: finalUrl }));
        setStep(7);
        notify('Cinema AI MP4 video ready! Play ya Download karo.');
      } else if (data.mode === 'browser_render') {
        const result = await renderScenesToVideo(
          activeProj.scenes,
          data.sceneAudios || [],
          activeProj.format,
          (label, pct) => setBusyMsg(`${label} (${pct}%)`)
        );
        setLastOmniId(null);
        setChatEditMode('script');
        setVideoExt(result.ext);
        setJobsUsed((j) => j + 1);
        setProject((p) => ({ ...p, status: 'rendered', mp4Url: result.blobUrl }));
        setStep(7);
        notify('Instant 3D Video ready! Play ya Download karo.');
      } else {
        setJobsUsed((j) => j + 1);
        setProject((p) => ({ ...p, status: 'rendered', mp4Url: resolveMediaUrl(data.mp4Url) }));
        setStep(7);
        notify('Final MP4 ready!');
      }
    } catch (e: unknown) {
      const errObj = e as Error & { isBilling?: boolean };
      const msg = errObj instanceof Error ? errObj.message : 'Render failed';
      setRenderError({ message: msg, isBilling: Boolean(errObj?.isBilling) });
      notify(msg);
    } finally {
      setBusyMsg('');
    }
  }

  async function handleSceneChatEdit(cmdText: string) {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setChatCmd('');
    setChatLog((prev) => [...prev, { role: 'user', text: trimmed }]);

    if (chatEditMode === 'video' && lastOmniId) {
      setBusyMsg('Cinema AI (Gemini Omni) video edit kar raha hai...');
      try {
        const started = await triggerOmniEdit({
          previousInteractionId: lastOmniId,
          command: trimmed,
          format: project.format,
          resolution: omniResolution,
          durationSec: omniDuration
        });
        if (started.error) {
          setChatLog((prev) => [...prev, { role: 'ai', text: 'Video edit error: ' + started.error }]);
          return;
        }
        let finalUrl = started.videoUrl ? resolveMediaUrl(started.videoUrl) : '';
        if (!finalUrl && started.interactionId) {
          const done = await waitForOmniVideo(started.interactionId, 'Cinema AI edited video render ho raha hai');
          finalUrl = done.videoUrl;
        }
        if (finalUrl) {
          setLastOmniId(started.interactionId || lastOmniId);
          setProject((p) => ({ ...p, mp4Url: finalUrl }));
          setChatLog((prev) => [...prev, { role: 'ai', text: 'Cinema AI video update ho gaya! Naya clip player mein load ho chuka hai.' }]);
          notify('Edited Cinema AI video ready!');
        }
      } catch (e: unknown) {
        setChatLog((prev) => [...prev, { role: 'ai', text: 'Video edit error: ' + (e instanceof Error ? e.message : 'unknown') }]);
      } finally {
        setBusyMsg('');
      }
      return;
    }

    if (!project._id) {
      setChatLog((prev) => [...prev, { role: 'ai', text: 'Pehle Step 2 se script generate karo taaki live backend JSON edit ho sake.' }]);
      return;
    }
    setBusyMsg('Gemini sirf affected scene update kar raha hai...');
    try {
      const data = await editSceneByChat(project._id, trimmed);
      setProject((p) => ({ ...p, scenes: data.scenes || p.scenes }));
      setChatLog((prev) => [...prev, { role: 'ai', text: data.summary || 'Affected scene update ho gaya. Baaki scenes cached hain.' }]);
    } catch (e: unknown) {
      setChatLog((prev) => [...prev, { role: 'ai', text: 'Edit error: ' + (e instanceof Error ? e.message : 'unknown') }]);
    } finally {
      setBusyMsg('');
    }
  }

  function playVoiceSample(text: string) {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'hi-IN';
        window.speechSynthesis.speak(u);
        notify('Playing Hindi voice preview...');
      }
    } catch {
      notify('Voice preview unavailable in this browser');
    }
  }

  const activeScene = project.scenes[activeSceneIdx] || project.scenes[0] || DEFAULT_SCENES[0];
  const posterUrl = GENRE_POSTERS[project.genre] || '/images/horror.jpg';

  return (
    <div className="min-h-screen flex flex-col bg-film-bg text-film-ink">
      <header className="sticky top-0 z-40 border-b border-film-border bg-film-bg/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button type="button" onClick={() => setRoute('home')} className="flex items-center gap-2.5 text-left">
            <span className="w-8 h-8 rounded-md bg-film-accent flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F2EDE4" strokeWidth="2.2"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M7 4v16M17 4v16M2 12h20" /></svg>
            </span>
            <span className="font-display font-bold text-lg tracking-tight">ToonFilm <span className="text-film-accent">AI</span></span>
          </button>

          <nav className="hidden md:flex items-center gap-6 h-full">
            {([['home', 'Home'], ['studio', 'Studio'], ['projects', 'Projects'], ['assets', 'Characters & Voices'], ['pricing', 'Pricing']] as [Route, string][]).map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => { setRoute(r); if (r === 'projects') refreshProjects(); }}
                className={`h-full px-1 text-sm font-medium border-b-2 transition-colors ${route === r ? 'text-film-ink border-film-accent' : 'text-film-muted border-transparent hover:text-film-ink'}`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {!isLoggedIn ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAuthModal('login')} className="px-3 py-1.5 text-sm text-film-muted hover:text-film-ink">Log in</button>
                <button type="button" onClick={() => setAuthModal('signup')} className="px-3.5 py-1.5 rounded-md bg-film-accent hover:bg-film-accentHover text-sm font-semibold">Start Free</button>
              </div>
            ) : (
              <div className="relative flex items-center gap-2.5">
                <button type="button" onClick={() => setRoute('pricing')} className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded border border-film-border bg-film-surface text-xs font-mono text-film-muted">
                  <span className="w-2 h-2 rounded-full bg-film-sage" />
                  <span>{jobsRemaining}/{activePlan.jobsNum} jobs today</span>
                </button>
                <button type="button" onClick={() => setProfileOpen((v) => !v)} className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-md border border-film-border bg-film-surface hover:bg-film-elevated">
                  <span className="w-7 h-7 rounded bg-film-amber/20 border border-film-amber/40 text-film-amber font-display font-bold text-xs flex items-center justify-center">{userName.slice(0, 2).toUpperCase()}</span>
                  <span className="hidden sm:inline text-sm font-medium">{userName.split(' ')[0]}</span>
                </button>
                {profileOpen && (
                  <div className="absolute right-0 top-12 w-56 rounded-lg border border-film-border bg-film-surface py-1.5 z-50">
                    <div className="px-3.5 py-2 border-b border-film-border">
                      <div className="text-sm font-semibold">{userName}</div>
                      <div className="text-xs font-mono text-film-muted">{activePlan.name} · {activePlan.price}/mo</div>
                    </div>
                    <button type="button" onClick={() => { setRoute('projects'); setProfileOpen(false); refreshProjects(); }} className="w-full text-left px-3.5 py-2 text-sm text-film-muted hover:bg-film-elevated hover:text-film-ink">My Projects</button>
                    <button type="button" onClick={() => { setRoute('settings'); setProfileOpen(false); }} className="w-full text-left px-3.5 py-2 text-sm text-film-muted hover:bg-film-elevated hover:text-film-ink">Account Settings</button>
                    <button type="button" onClick={() => { setRoute('support'); setProfileOpen(false); }} className="w-full text-left px-3.5 py-2 text-sm text-film-muted hover:bg-film-elevated hover:text-film-ink">Help & Support</button>
                    <div className="border-t border-film-border my-1" />
                    <button type="button" onClick={() => { setIsLoggedIn(false); setProfileOpen(false); }} className="w-full text-left px-3.5 py-2 text-sm text-film-danger hover:bg-film-elevated">Sign out</button>
                  </div>
                )}
              </div>
            )}

            <button type="button" onClick={() => setMobileMenu((v) => !v)} className="md:hidden p-2 rounded border border-film-border bg-film-surface" aria-label="Menu">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-film-border bg-film-surface px-4 py-3 space-y-1">
            {([['home', 'Home'], ['studio', 'Studio'], ['projects', 'Projects'], ['assets', 'Characters & Voices'], ['pricing', 'Pricing'], ['settings', 'Account Settings'], ['support', 'Help & Support']] as [Route, string][]).map(([r, label]) => (
              <button key={r} type="button" onClick={() => { setRoute(r); setMobileMenu(false); }} className="block w-full text-left px-3 py-2 rounded text-sm text-film-muted hover:bg-film-elevated hover:text-film-ink">{label}</button>
            ))}
          </div>
        )}
      </header>

      {busyMsg && (
        <div className="bg-film-elevated border-b border-film-amber/40 px-4 py-2 text-center text-xs font-mono text-film-amber">
          {busyMsg}
        </div>
      )}

      <main className="flex-1 w-full">
        {route === 'home' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-14">
            <div className="max-w-3xl mx-auto text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-film-border bg-film-surface text-xs font-mono text-film-amber">
                <span>3D CARTOON PRODUCTION SYSTEM</span>
                <span className="text-film-dim">/</span>
                <span>LIVE GEMINI AI</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight leading-tight">
                Story idea likho. Poori 3D cartoon film ready karo.
              </h1>
              <p className="text-sm sm:text-base text-film-muted max-w-2xl mx-auto leading-relaxed">
                Script, consistent 3D characters, Hindi voices, lip-sync, camera movement aur MP4 export ek hi studio mein.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = homePrompt.trim();
                  setProject((p) => ({ ...p, duration: homeDuration, format: homeFormat, title: val && val.toUpperCase() !== 'START' ? val : p.title }));
                  setRoute('studio');
                  if (!val || val.toUpperCase() === 'START') {
                    setStep(1);
                    loadIdeas();
                  } else {
                    setStep(2);
                  }
                }}
                className="mt-6 text-left rounded-xl border border-film-border bg-film-surface p-3 sm:p-4"
              >
                <textarea
                  rows={2}
                  value={homePrompt}
                  onChange={(e) => setHomePrompt(e.target.value)}
                  placeholder="Type START for 10 fresh story ideas, ya apna story idea likho..."
                  className="w-full bg-transparent text-sm sm:text-base text-film-ink placeholder-film-dim resize-none focus:outline-none"
                />
                <div className="mt-3 pt-3 border-t border-film-border flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setRoute('studio'); setStep(1); loadIdeas(); }}
                      className="px-2.5 py-1.5 rounded border border-film-border bg-film-elevated hover:border-film-amber text-xs font-mono text-film-amber"
                    >
                      Type START (10 Ideas)
                    </button>
                    <select value={homeDuration} onChange={(e) => setHomeDuration(e.target.value)} className="px-2.5 py-1.5 rounded border border-film-border bg-film-elevated text-xs">
                      {['50 sec', '1 min', '2 min', '5 min', '9 min'].map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <select value={homeFormat} onChange={(e) => setHomeFormat(e.target.value)} className="px-2.5 py-1.5 rounded border border-film-border bg-film-elevated text-xs">
                      <option value="9:16">9:16 Reel</option>
                      <option value="16:9">16:9 YouTube</option>
                      <option value="1:1">1:1 Square</option>
                    </select>
                  </div>
                  <button type="submit" className="px-5 py-2 rounded-md bg-film-accent hover:bg-film-accentHover text-sm font-semibold">
                    Open in Studio
                  </button>
                </div>
              </form>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-display font-bold">Genre select karke shuru karo</h2>
                  <p className="text-sm text-film-muted mt-1">Click karte hi Gemini AI us genre ke 10 fresh Hindi ideas generate karega.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Comedy', 'Mystery', 'Suspense', 'Fantasy', 'Sci-Fi', 'Kids Stories'].map((g) => (
                    <button key={g} type="button" onClick={() => { setProject((p) => ({ ...p, genre: g })); setRoute('studio'); setStep(1); loadIdeas(g); }} className="px-3 py-1 rounded border border-film-border bg-film-surface hover:border-film-ink text-xs text-film-muted hover:text-film-ink">
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { genre: 'Horror', tag: 'Moonlight Rig', img: '/images/horror.jpg', desc: 'Raat ke jungle, purani haveli aur folk-horror stories.' },
                  { genre: 'Cartoon', tag: 'Village Pack', img: '/images/village.jpg', desc: 'Desi gaon, family comedy aur moral cartoon kahaniyan.' },
                  { genre: 'Emotional', tag: 'Warm Rain', img: '/images/emotional.jpg', desc: 'Heart-touching drama, dosti aur struggle stories.' },
                  { genre: 'Action', tag: 'Dynamic Cam', img: '/images/action.jpg', desc: 'Fast chase sequences, robots aur adventure episodes.' }
                ].map((card) => (
                  <button
                    key={card.genre}
                    type="button"
                    onClick={() => { setProject((p) => ({ ...p, genre: card.genre })); setRoute('studio'); setStep(1); loadIdeas(card.genre); }}
                    className="group text-left rounded-lg overflow-hidden border border-film-border bg-film-surface hover:border-film-accent transition-colors"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-film-elevated">
                      <img src={card.img} alt={card.genre} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    </div>
                    <div className="p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-semibold text-base">{card.genre}</span>
                        <span className="text-xs font-mono text-film-amber">{card.tag}</span>
                      </div>
                      <p className="text-xs text-film-muted mt-1">{card.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {savedProjects.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-display font-bold">Recent MongoDB Projects</h2>
                  <button type="button" onClick={() => setRoute('projects')} className="text-sm text-film-muted hover:text-film-ink">View all</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {savedProjects.slice(0, 3).map((p, idx) => (
                    <div key={p._id || idx} className="rounded-lg border border-film-border bg-film-surface p-4 flex flex-col justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-mono text-film-amber">{p.genre} · {p.duration} · {p.format}</span>
                        <h3 className="text-sm font-display font-bold mt-1">{p.title}</h3>
                      </div>
                      <button type="button" onClick={() => { setProject(p); setStep(3); setRoute('studio'); }} className="w-full py-1.5 rounded border border-film-border bg-film-elevated hover:border-film-amber text-xs font-medium">
                        Open in Studio
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {route === 'studio' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-film-border">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono uppercase text-film-amber">Active Project</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-film-elevated border border-film-border text-film-muted">
                    {project.format} · {project.duration} · {project.language} · {project.genre}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-display font-bold mt-0.5">{project.title}</h1>
              </div>
              <button type="button" onClick={() => setShowJsonModal(true)} className="px-3 py-1.5 rounded border border-film-border bg-film-surface hover:bg-film-elevated text-xs font-mono">
                Inspect Scene JSON
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {['1. Ideas', '2. Settings', '3. Script', '4. Characters', '5. Voices', '6. 3D Stage & Render', '7. Export & Chat Edit'].map((label, i) => {
                const sNum = i + 1;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(sNum)}
                    className={`shrink-0 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${step === sNum ? 'bg-film-accent border-film-accent text-film-ink' : sNum < step ? 'bg-film-elevated border-film-sage text-film-ink' : 'bg-film-surface border-film-border text-film-muted'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {step === 1 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-film-border bg-film-surface p-4">
                  <div>
                    <h2 className="text-base font-display font-bold">Step 1: Live AI Story Ideas ({project.genre})</h2>
                    <p className="text-xs text-film-muted mt-0.5">Koi ek idea select karo ya 10 naye ideas generate karo.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select value={project.genre} onChange={(e) => setProject((p) => ({ ...p, genre: e.target.value }))} className="px-2.5 py-2 rounded border border-film-border bg-film-bg text-xs">
                      {Object.keys(GENRE_POSTERS).map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    <button type="button" onClick={() => loadIdeas()} className="px-3.5 py-2 rounded-md bg-film-accent hover:bg-film-accentHover text-xs font-semibold">
                      Generate 10 Ideas
                    </button>
                  </div>
                </div>
                {ideas.length === 0 ? (
                  <div className="p-8 text-center rounded-lg border border-film-border bg-film-surface text-sm text-film-muted">
                    Upar <strong>Generate 10 Ideas</strong> dabao — live Gemini AI 10 Hindi story ideas banayega.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ideas.map((idea, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => { setProject((p) => ({ ...p, _id: undefined, title: idea.title, genre: idea.genre || p.genre, scenes: [], mp4Url: null, status: 'draft' })); setLastOmniId(null); setRenderError(null); setActiveSceneIdx(0); setStep(2); }}
                        className="text-left p-4 rounded-lg border border-film-border bg-film-surface hover:border-film-accent transition-colors"
                      >
                        <div className="text-xs font-mono text-film-amber">IDEA {String(idx + 1).padStart(2, '0')}</div>
                        <div className="text-sm font-display font-semibold mt-1">{idea.title}</div>
                        <p className="text-xs text-film-muted mt-1">{idea.hook}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="rounded-lg border border-film-border bg-film-surface p-5 space-y-5">
                <h2 className="text-base font-display font-bold">Step 2: Production Settings</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <div className="text-xs font-mono text-film-muted mb-2">DURATION</div>
                    <div className="flex flex-wrap gap-2">
                      {['50 sec', '1 min', '2 min', '5 min', '9 min'].map((d) => (
                        <button key={d} type="button" onClick={() => setProject((p) => ({ ...p, duration: d }))} className={`px-3 py-1.5 rounded border text-xs ${project.duration === d ? 'bg-film-accent border-film-accent' : 'bg-film-elevated border-film-border text-film-muted'}`}>{d}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-film-muted mb-2">FORMAT</div>
                    <div className="flex flex-wrap gap-2">
                      {['9:16', '16:9', '1:1'].map((f) => (
                        <button key={f} type="button" onClick={() => setProject((p) => ({ ...p, format: f }))} className={`px-3 py-1.5 rounded border text-xs ${project.format === f ? 'bg-film-accent border-film-accent' : 'bg-film-elevated border-film-border text-film-muted'}`}>{f}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-film-muted mb-2">LANGUAGE</div>
                    <div className="flex flex-wrap gap-2">
                      {['Hindi', 'Hinglish', 'English'].map((l) => (
                        <button key={l} type="button" onClick={() => setProject((p) => ({ ...p, language: l }))} className={`px-3 py-1.5 rounded border text-xs ${project.language === l ? 'bg-film-accent border-film-accent' : 'bg-film-elevated border-film-border text-film-muted'}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-film-muted mb-2">VISUAL STYLE</div>
                    <div className="flex flex-wrap gap-2">
                      {['3D Cartoon', '2D Cartoon', 'Cinematic Animation'].map((s) => (
                        <button key={s} type="button" onClick={() => setProject((p) => ({ ...p, style: s }))} className={`px-3 py-1.5 rounded border text-xs ${project.style === s ? 'bg-film-accent border-film-accent' : 'bg-film-elevated border-film-border text-film-muted'}`}>{s}</button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="pt-4 border-t border-film-border flex justify-between">
                  <button type="button" onClick={() => setStep(1)} className="px-4 py-2 rounded border border-film-border bg-film-elevated text-xs">Back</button>
                  <button type="button" onClick={() => buildRealScript()} className="px-5 py-2 rounded bg-film-accent hover:bg-film-accentHover text-xs font-semibold">Generate Live Screenplay</button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-film-border bg-film-surface p-4">
                  <div>
                    <h2 className="text-base font-display font-bold">Step 3: Scene-by-Scene Screenplay</h2>
                    <p className="text-xs text-film-muted">Dialogue directly edit karo — Scene JSON live update hoga.</p>
                  </div>
                  <button type="button" onClick={() => setStep(4)} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Approve Script & Lock Cast</button>
                </div>
                {project.scenes.map((sc, idx) => {
                  const ch = sc.characters[0] || { id: 'rahul', name: 'Rahul', action: 'idle', expression: 'neutral', dialogue: '' };
                  return (
                    <div key={idx} className="rounded-lg border border-film-border bg-film-surface p-4 space-y-2.5">
                      <div className="flex flex-wrap justify-between text-xs font-mono">
                        <span className="text-film-amber">SCENE 0{sc.scene} · {sc.location} · {sc.duration}s</span>
                        <span className="text-film-dim">CAM: {sc.camera.shot} / {sc.camera.movement}</span>
                      </div>
                      <input
                        type="text"
                        value={ch.dialogue}
                        onChange={(e) => {
                          const next = [...project.scenes];
                          next[idx] = { ...sc, characters: [{ ...ch, dialogue: e.target.value }] };
                          setProject((p) => ({ ...p, scenes: next }));
                        }}
                        className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-xs text-film-ink"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border border-film-border bg-film-surface p-4">
                  <h2 className="text-base font-display font-bold">Step 4: Character Consistency Lock</h2>
                  <button type="button" onClick={() => setStep(5)} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Assign Voices</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {characters.map((c, idx) => (
                    <div key={c.id} className="rounded-lg border border-film-border bg-film-surface p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded flex items-center justify-center font-display font-bold text-sm" style={{ backgroundColor: c.color }}>{c.name[0]}</span>
                          <div>
                            <div className="text-sm font-bold">{c.name}</div>
                            <div className="text-xs text-film-muted">{c.role}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCharacters((prev) => prev.map((x, i) => i === idx ? { ...x, locked: !x.locked } : x))}
                          className={`px-2 py-1 rounded text-[11px] font-mono border ${c.locked ? 'border-film-sage text-film-sage' : 'border-film-border text-film-muted'}`}
                        >
                          {c.locked ? 'LOCKED' : 'UNLOCKED'}
                        </button>
                      </div>
                      <div className="text-xs text-film-muted">{c.outfit}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-film-border bg-film-surface p-4">
                  <h2 className="text-base font-display font-bold">Step 5: Character Voices & Lip-Sync</h2>
                  <button type="button" onClick={() => setStep(6)} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Open 3D Stage</button>
                </div>
                {characters.map((c) => (
                  <div key={c.id} className="rounded-lg border border-film-border bg-film-surface p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{c.name} <span className="text-xs text-film-muted">({c.role})</span></div>
                      <div className="text-xs font-mono text-film-dim">Voice: {c.voiceId}</div>
                    </div>
                    <button type="button" onClick={() => playVoiceSample(VOICES[0].sample)} className="px-3 py-1.5 rounded border border-film-border bg-film-elevated hover:border-film-amber text-xs">
                      Preview Voice
                    </button>
                  </div>
                ))}
              </div>
            )}

            {step === 6 && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 rounded-lg border border-film-border bg-film-surface overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-film-border flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono text-film-amber">SCENE 0{activeScene.scene} · {stageEnv.toUpperCase()}</span>
                    <div className="flex gap-1.5">
                      {project.scenes.map((s, i) => (
                        <button key={i} type="button" onClick={() => setActiveSceneIdx(i)} className={`px-2 py-0.5 rounded text-[11px] font-mono border ${i === activeSceneIdx ? 'bg-film-accent border-film-accent' : 'bg-film-elevated border-film-border text-film-muted'}`}>S{s.scene}</button>
                      ))}
                    </div>
                  </div>
                  <div className="relative">
                    <ThreeStage env={stageEnv} shot={stageShot} playing={stagePlaying} />
                    <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-film-bg/85 border border-film-border text-[11px] font-mono">
                      {activeScene.characters[0]?.name}: &quot;{activeScene.characters[0]?.dialogue}&quot;
                    </div>
                  </div>
                  <div className="p-3 border-t border-film-border bg-film-elevated flex flex-wrap gap-2">
                    <button type="button" onClick={() => setStagePlaying((v) => !v)} className="px-3 py-1.5 rounded bg-film-surface border border-film-border text-xs">{stagePlaying ? 'Pause' : 'Resume'}</button>
                    <select value={stageEnv} onChange={(e) => setStageEnv(e.target.value)} className="px-2.5 py-1.5 rounded bg-film-surface border border-film-border text-xs">
                      <option value="village_house">Village Night</option>
                      <option value="village_dusk">Village Dusk</option>
                      <option value="city_street">City Rooftop</option>
                    </select>
                    <select value={stageShot} onChange={(e) => setStageShot(e.target.value)} className="px-2.5 py-1.5 rounded bg-film-surface border border-film-border text-xs">
                      <option value="wide">Wide Shot</option>
                      <option value="medium">Medium Shot</option>
                      <option value="closeup">Close-Up</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-lg border border-film-border bg-film-surface p-4 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-base font-display font-bold">Video Render Engine</h2>
                      <p className="text-xs text-film-muted mt-0.5">Pro Pixar-quality AI video ya ₹0 instant 3D draft choose karo.</p>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => { setRenderMode('cinema_ai'); setRenderError(null); }}
                        className={`w-full text-left p-3 rounded-md border transition-colors ${renderMode === 'cinema_ai' ? 'border-film-accent bg-film-accent/10' : 'border-film-border bg-film-elevated hover:border-film-amber/60'}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-display font-bold text-film-ink">Cinema AI · Gemini Omni 1.2</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-film-accent/20 text-film-amber">PRO FILM</span>
                        </div>
                        <p className="text-[11px] text-film-muted mt-1">Real Pixar-style 3D AI video + native Hindi audio &amp; lip-sync (Paid API Key).</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setRenderMode('fast_3d'); setRenderError(null); }}
                        className={`w-full text-left p-3 rounded-md border transition-colors ${renderMode === 'fast_3d' ? 'border-film-accent bg-film-accent/10' : 'border-film-border bg-film-elevated hover:border-film-amber/60'}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-display font-bold text-film-ink">Instant 3D · Browser Engine</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-film-sage/20 text-film-sage">₹0 FREE</span>
                        </div>
                        <p className="text-[11px] text-film-muted mt-1">Fast Three.js 3D draft + Gemini Hindi voices bina video API bill ke.</p>
                      </button>
                    </div>

                    {renderMode === 'cinema_ai' && (
                      <div className="rounded bg-film-elevated border border-film-border p-3 space-y-2.5">
                        <div>
                          <div className="text-[10px] font-mono text-film-muted mb-1">CLIP LENGTH (OMNI MAX 15S)</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {([5, 10, 15] as const).map((sec) => (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => setOmniDuration(sec)}
                                className={`py-1 rounded border text-[11px] font-mono ${omniDuration === sec ? 'bg-film-accent border-film-accent text-film-ink' : 'bg-film-surface border-film-border text-film-muted'}`}
                              >
                                {sec}s
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono text-film-muted mb-1">QUALITY</div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['360p', '720p', '1080p'] as const).map((res) => (
                              <button
                                key={res}
                                type="button"
                                onClick={() => setOmniResolution(res)}
                                className={`py-1 rounded border text-[11px] font-mono ${omniResolution === res ? 'bg-film-accent border-film-accent text-film-ink' : 'bg-film-surface border-film-border text-film-muted'}`}
                              >
                                {res}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="rounded bg-film-elevated border border-film-border p-3 text-xs font-mono space-y-1.5">
                      <div className="flex justify-between"><span className="text-film-muted">Scenes</span><span>{project.scenes.length}</span></div>
                      <div className="flex justify-between"><span className="text-film-muted">Format</span><span>{project.format}</span></div>
                      <div className="flex justify-between">
                        <span className="text-film-muted">Engine</span>
                        <span className="text-film-amber">{renderMode === 'cinema_ai' ? 'gemini-omni-1.2-flash' : 'Three.js v4.1 (₹0)'}</span>
                      </div>
                    </div>

                    {renderError && (
                      <div className="rounded border border-film-danger/50 bg-film-danger/10 p-3 space-y-2">
                        <p className="text-[11px] text-film-ink leading-relaxed">{renderError.message}</p>
                        {renderError.isBilling && (
                          <button
                            type="button"
                            onClick={() => { setRenderMode('fast_3d'); handleLiveRender('fast_3d'); }}
                            className="w-full py-1.5 rounded bg-film-surface border border-film-amber text-[11px] font-mono text-film-amber hover:bg-film-elevated"
                          >
                            Switch to Instant 3D (₹0) &amp; Render Now
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <button type="button" onClick={() => handleLiveRender()} className="w-full py-2.5 rounded-md bg-film-accent hover:bg-film-accentHover text-sm font-semibold">
                      {renderMode === 'cinema_ai' ? `Generate Cinema AI Video (${omniDuration}s ${omniResolution})` : 'Render Instant 3D Video (₹0)'}
                    </button>
                    <button type="button" onClick={() => setStep(7)} className="w-full py-2 rounded-md border border-film-border bg-film-elevated text-xs text-film-muted">
                      Open Chat Editor
                    </button>
                  </div>
                </div>
              </div>
            )}

            {step === 7 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-lg border border-film-border bg-film-surface overflow-hidden">
                  <div className="px-4 py-3 border-b border-film-border flex justify-between text-xs font-mono">
                    <span className="text-film-sage">{project.mp4Url ? (lastOmniId ? 'CINEMA AI MP4 READY' : '3D VIDEO READY') : 'PREVIEW MODE'}</span>
                    <span className="text-film-amber">{expiryBadge}</span>
                  </div>
                  <div className="relative aspect-video bg-film-bg">
                    {project.mp4Url ? (
                      <video src={project.mp4Url} controls playsInline className="w-full h-full object-contain" />
                    ) : (
                      <img src={posterUrl} alt={project.title} className="w-full h-full object-cover" />
                    )}
                    {captionsOn && !project.mp4Url && (
                      <div className="absolute inset-x-4 bottom-4 text-center">
                        <span className="inline-block px-3 py-1 rounded bg-black/75 text-xs sm:text-sm">
                          {activeScene.characters[0]?.name}: &quot;{activeScene.characters[0]?.dialogue}&quot;
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 bg-film-elevated border-t border-film-border flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-film-muted">
                      <input type="checkbox" checked={captionsOn} onChange={(e) => setCaptionsOn(e.target.checked)} className="accent-[#E4572E]" />
                      <span>Captions</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (project.mp4Url) {
                          const a = document.createElement('a');
                          a.href = project.mp4Url;
                          a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.${videoExt}`;
                          a.click();
                          setExpiryBadge('24h Delete Timer Active');
                          notify('Video download started!');
                        } else {
                          notify('Pehle Step 6 mein Render Final MP4 dabao');
                        }
                      }}
                      className="px-4 py-2 rounded bg-film-accent text-xs font-semibold"
                    >
                      Download MP4
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-lg border border-film-border bg-film-surface flex flex-col h-[430px]">
                  <div className="px-4 py-3 border-b border-film-border space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-display font-bold">Live Chat Editor</h3>
                      {lastOmniId && (
                        <div className="flex gap-1">
                          <button type="button" onClick={() => setChatEditMode('video')} className={`px-2 py-0.5 rounded text-[10px] font-mono border ${chatEditMode === 'video' ? 'bg-film-accent border-film-accent text-film-ink' : 'bg-film-elevated border-film-border text-film-muted'}`}>AI Video</button>
                          <button type="button" onClick={() => setChatEditMode('script')} className={`px-2 py-0.5 rounded text-[10px] font-mono border ${chatEditMode === 'script' ? 'bg-film-accent border-film-accent text-film-ink' : 'bg-film-elevated border-film-border text-film-muted'}`}>Script JSON</button>
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-film-muted">
                      {chatEditMode === 'video' && lastOmniId
                        ? 'Gemini Omni direct generated video ko edit ya extend karega.'
                        : 'Gemini API sirf affected scene ka JSON update karega.'}
                    </p>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                    {chatLog.map((m, i) => (
                      <div key={i} className={`p-2.5 rounded-md border ${m.role === 'user' ? 'bg-film-accent/15 border-film-accent/40 ml-6' : 'bg-film-elevated border-film-border text-film-muted mr-4'}`}>
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <div className="px-3 pt-2 flex flex-wrap gap-1.5 border-t border-film-border">
                    {['Rahul ka face angry karo', 'Scene 2 mein camera zoom karo', 'Background village se city karo'].map((chip) => (
                      <button key={chip} type="button" onClick={() => handleSceneChatEdit(chip)} className="px-2 py-1 rounded bg-film-elevated border border-film-border text-[11px] text-film-muted hover:text-film-ink">{chip}</button>
                    ))}
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); handleSceneChatEdit(chatCmd); }} className="p-3 flex gap-2">
                    <input value={chatCmd} onChange={(e) => setChatCmd(e.target.value)} placeholder="Edit command likho..." className="flex-1 px-3 py-2 rounded border border-film-border bg-film-bg text-xs" />
                    <button type="submit" className="px-3.5 py-2 rounded bg-film-accent text-xs font-semibold">Apply</button>
                  </form>
                </div>
              </div>
            )}
          </section>
        )}

        {route === 'projects' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-display font-bold">My Projects (MongoDB Live)</h1>
              <button type="button" onClick={() => { setRoute('studio'); setStep(1); }} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Create New Video</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {(['all', 'rendered', 'draft'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setProjFilter(f)} className={`px-3 py-1.5 rounded border text-xs ${projFilter === f ? 'bg-film-elevated border-film-amber text-film-ink' : 'bg-film-surface border-film-border text-film-muted'}`}>{f.toUpperCase()}</button>
                ))}
              </div>
              <input value={projQuery} onChange={(e) => setProjQuery(e.target.value)} placeholder="Search projects..." className="px-3 py-1.5 rounded border border-film-border bg-film-surface text-xs" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {savedProjects
                .filter((p) => (projFilter === 'all' || p.status === projFilter) && p.title.toLowerCase().includes(projQuery.toLowerCase()))
                .map((p, idx) => (
                  <div key={p._id || idx} className="rounded-lg border border-film-border bg-film-surface overflow-hidden flex flex-col">
                    <div className="aspect-video bg-film-elevated">
                      <img src={GENRE_POSTERS[p.genre] || '/images/horror.jpg'} alt={p.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono text-film-amber">{p.genre} · {p.duration} · {p.format}</div>
                        <div className="text-sm font-display font-bold mt-1">{p.title}</div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setProject(p); setStep(3); setRoute('studio'); }} className="flex-1 py-1.5 rounded bg-film-elevated border border-film-border text-xs">Open Studio</button>
                        {p._id && (
                          <button type="button" onClick={async () => { await deleteProject(p._id!); refreshProjects(); notify('Project deleted'); }} className="px-2.5 py-1.5 rounded border border-film-border text-xs text-film-danger">Delete</button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {route === 'assets' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-display font-bold">Characters & Voice Library</h1>
              <div className="flex gap-2">
                <button type="button" onClick={() => setAssetTab('characters')} className={`px-3 py-1.5 rounded text-xs ${assetTab === 'characters' ? 'bg-film-accent font-semibold' : 'bg-film-surface border border-film-border text-film-muted'}`}>Characters</button>
                <button type="button" onClick={() => setAssetTab('voices')} className={`px-3 py-1.5 rounded text-xs ${assetTab === 'voices' ? 'bg-film-accent font-semibold' : 'bg-film-surface border border-film-border text-film-muted'}`}>Voices</button>
              </div>
            </div>
            {assetTab === 'characters' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {characters.map((c) => (
                  <div key={c.id} className="rounded-lg border border-film-border bg-film-surface p-4 space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded flex items-center justify-center font-display font-bold" style={{ backgroundColor: c.color }}>{c.name[0]}</span>
                      <div><div className="text-sm font-bold">{c.name}</div><div className="text-xs text-film-muted">{c.role}</div></div>
                    </div>
                    <p className="text-xs text-film-muted">{c.outfit}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {VOICES.map((v) => (
                  <div key={v.id} className="rounded-lg border border-film-border bg-film-surface p-4 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">{v.name}</div>
                      <div className="text-xs text-film-muted">{v.tone} · {v.engine}</div>
                    </div>
                    <button type="button" onClick={() => playVoiceSample(v.sample)} className="px-3 py-1.5 rounded bg-film-elevated border border-film-border text-xs">Preview</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {route === 'pricing' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
            <div>
              <div className="text-xs font-mono text-film-amber uppercase">Daily Job Based Plans</div>
              <h1 className="text-2xl sm:text-4xl font-display font-bold mt-1">Simple plans. Midnight IST reset.</h1>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PLANS.map((plan) => (
                <div key={plan.id} className={`rounded-lg border p-5 flex flex-col justify-between space-y-5 ${plan.highlight ? 'border-film-accent bg-film-elevated' : 'border-film-border bg-film-surface'}`}>
                  <div className="space-y-2.5">
                    <div className="text-base font-display font-bold">{plan.name}</div>
                    <div className="text-3xl font-display font-bold">{plan.price}<span className="text-xs font-normal text-film-muted">/mo</span></div>
                    <p className="text-xs text-film-muted">{plan.note}</p>
                    <div className="pt-2 border-t border-film-border text-xs font-mono space-y-1">
                      <div>{plan.jobs}</div>
                      <div className="text-film-amber">{plan.duration}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setActivePlanId(plan.id); setJobsUsed(0); notify(plan.name + ' plan selected'); }}
                    className={`w-full py-2 rounded text-xs font-semibold ${activePlanId === plan.id ? 'border border-film-sage text-film-sage' : 'bg-film-accent'}`}
                  >
                    {activePlanId === plan.id ? 'Active Plan' : 'Choose ' + plan.name}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {route === 'settings' && (
          <section className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-4">
            <h1 className="text-2xl font-display font-bold">Account Settings</h1>
            <div className="rounded-lg border border-film-border bg-film-surface p-5 space-y-3">
              <div>
                <label className="block text-xs font-mono text-film-muted mb-1">Name</label>
                <input value={userName} onChange={(e) => setUserName(e.target.value)} className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-mono text-film-muted mb-1">Email</label>
                <input value={userEmail} onChange={(e) => setUserEmail(e.target.value)} className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-sm" />
              </div>
              <button type="button" onClick={() => notify('Preferences saved')} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Save Changes</button>
            </div>
          </section>
        )}

        {route === 'support' && (
          <section className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-4">
            <h1 className="text-2xl font-display font-bold">Help & Support</h1>
            <form onSubmit={(e) => { e.preventDefault(); notify('Support ticket submitted'); }} className="rounded-lg border border-film-border bg-film-surface p-5 space-y-3">
              <input required placeholder="Topic (e.g. Render issue)" className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-xs" />
              <textarea required rows={3} placeholder="Details likho..." className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-xs" />
              <button type="submit" className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">Send Message</button>
            </form>
          </section>
        )}

        {route === 'legal' && (
          <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-4">
            <div className="flex items-center justify-between border-b border-film-border pb-3">
              <h1 className="text-2xl font-display font-bold capitalize">{legalDoc} Policy</h1>
              <button type="button" onClick={() => setRoute('home')} className="text-xs font-mono text-film-muted">Back</button>
            </div>
            <div className="rounded-lg border border-film-border bg-film-surface p-5 text-sm text-film-muted leading-relaxed">
              {legalDoc === 'privacy' && 'ToonFilm AI stores only your account email, scripts, character configurations, and Scene JSON. Rendered MP4 files auto-delete 24h after first download or 48h after generation.'}
              {legalDoc === 'terms' && 'You own all stories, scripts, and rendered videos created on ToonFilm AI. Daily render jobs reset at 12:00 AM IST.'}
              {legalDoc === 'refund' && 'Failed renders automatically refund your daily job immediately. Duplicate Razorpay charges are refunded within 7 days.'}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-film-border bg-film-surface mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-film-muted">
          <span className="font-display font-bold text-film-ink">ToonFilm AI</span>
          <div className="flex flex-wrap gap-4">
            <button type="button" onClick={() => { setLegalDoc('privacy'); setRoute('legal'); }} className="hover:text-film-ink">Privacy Policy</button>
            <button type="button" onClick={() => { setLegalDoc('terms'); setRoute('legal'); }} className="hover:text-film-ink">Terms of Service</button>
            <button type="button" onClick={() => { setLegalDoc('refund'); setRoute('legal'); }} className="hover:text-film-ink">Refund Policy</button>
            <button type="button" onClick={() => setRoute('support')} className="hover:text-film-ink">Contact</button>
          </div>
        </div>
      </footer>

      {showJsonModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-film-border bg-film-surface overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-4 py-3 border-b border-film-border flex justify-between items-center">
              <span className="text-sm font-display font-bold">Validated Scene JSON</span>
              <button type="button" onClick={() => setShowJsonModal(false)} className="text-xs font-mono text-film-muted">Close</button>
            </div>
            <pre className="p-4 overflow-auto text-xs text-film-amber bg-film-bg flex-1">{JSON.stringify(project.scenes, null, 2)}</pre>
          </div>
        </div>
      )}

      {authModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-film-border bg-film-surface p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-display font-bold">{authModal === 'signup' ? 'Create Account' : 'Log in'}</h2>
              <button type="button" onClick={() => setAuthModal(null)} className="text-xs font-mono text-film-muted">ESC</button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setIsLoggedIn(true); setAuthModal(null); notify('Logged in'); }} className="space-y-3">
              <input required type="email" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-sm" />
              <input required type="password" defaultValue="••••••••" className="w-full px-3 py-2 rounded border border-film-border bg-film-bg text-sm" />
              <button type="submit" className="w-full py-2 rounded bg-film-accent text-sm font-semibold">Continue</button>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md border border-film-border bg-film-elevated text-xs font-medium text-film-ink">
          {toast}
        </div>
      )}
    </div>
  );
}
