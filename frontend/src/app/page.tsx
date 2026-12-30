'use client';
import { useState } from 'react';
import { fetchStoryIdeas, generateScript, triggerRender, editSceneByChat } from '../lib/api';

export default function HomePage() {
  const [genre, setGenre] = useState('Horror');
  const [ideas, setIdeas] = useState<Array<{ title: string; hook: string }>>([]);
  const [project, setProject] = useState<any>(null);
  const [status, setStatus] = useState('Ready');
  const [editCmd, setEditCmd] = useState('');

  async function handleStart() {
    setStatus('Generating 10 story ideas via Gemini API...');
    try {
      const data = await fetchStoryIdeas(genre);
      setIdeas(data.ideas || []);
      setStatus('10 ideas ready. Koi ek select karo.');
    } catch (e: any) {
      setStatus('Backend not connected yet: ' + e.message);
    }
  }

  async function handleSelectIdea(title: string) {
    setStatus('Building Validated Scene JSON screenplay...');
    const data = await generateScript({ title, genre, duration: '1 min', language: 'Hindi', format: '16:9', style: '3D Cartoon' });
    setProject(data.project);
    setStatus('Screenplay ready. Render dabakar MP4 banao.');
  }

  async function handleRender() {
    if (!project?._id) return;
    setStatus('Rendering scenes on cloud worker (Three.js + Edge-TTS + FFmpeg)...');
    const data = await triggerRender(project._id);
    if (data.error) setStatus('Error: ' + data.error);
    else setStatus('MP4 Ready: ' + data.mp4Url);
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!project?._id || !editCmd.trim()) return;
    setStatus('Updating affected scene only...');
    const data = await editSceneByChat(project._id, editCmd);
    setProject({ ...project, scenes: data.scenes });
    setEditCmd('');
    setStatus(data.summary || 'Scene updated.');
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      <header className="flex items-center justify-between border-b border-film-border pb-4">
        <h1 className="text-xl font-bold">ToonFilm <span className="text-film-accent">AI</span></h1>
        <span className="text-xs font-mono text-film-amber">{status}</span>
      </header>

      <section className="rounded-lg border border-film-border bg-film-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <select value={genre} onChange={(e) => setGenre(e.target.value)} className="px-3 py-2 rounded bg-film-bg border border-film-border text-sm">
            {['Horror', 'Cartoon', 'Emotional', 'Action', 'Comedy', 'Sci-Fi'].map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <button onClick={handleStart} className="px-4 py-2 rounded bg-film-accent text-sm font-semibold">
            Type START (10 Ideas)
          </button>
        </div>

        {ideas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {ideas.map((idea, idx) => (
              <button key={idx} onClick={() => handleSelectIdea(idea.title)} className="text-left p-3 rounded border border-film-border bg-film-elevated hover:border-film-accent">
                <div className="text-sm font-semibold">{idea.title}</div>
                <div className="text-xs text-film-muted mt-1">{idea.hook}</div>
              </button>
            ))}
          </div>
        )}
      </section>

      {project && (
        <section className="rounded-lg border border-film-border bg-film-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{project.title}</h2>
            <button onClick={handleRender} className="px-4 py-2 rounded bg-film-accent text-xs font-semibold">
              Render Final MP4 (1 Job)
            </button>
          </div>
          <pre className="p-3 rounded bg-film-bg text-xs text-film-amber overflow-auto max-h-64">
            {JSON.stringify(project.scenes, null, 2)}
          </pre>
          <form onSubmit={handleEdit} className="flex gap-2">
            <input value={editCmd} onChange={(e) => setEditCmd(e.target.value)} placeholder="e.g. Scene 3 mein camera zoom karo" className="flex-1 px-3 py-2 rounded bg-film-bg border border-film-border text-xs" />
            <button type="submit" className="px-4 py-2 rounded bg-film-elevated border border-film-border text-xs">Apply Edit</button>
          </form>
        </section>
      )}
    </main>
  );
}
