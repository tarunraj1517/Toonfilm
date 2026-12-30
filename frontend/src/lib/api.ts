const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://toonfilm.onrender.com').replace(/\/$/, '');

export interface SceneCharacter {
  id: string;
  name: string;
  action: string;
  expression: string;
  dialogue: string;
  voice?: string;
}

export interface SceneItem {
  scene: number;
  location: string;
  duration: number;
  lighting: string;
  sfx?: string;
  camera: { shot: string; movement: string };
  characters: SceneCharacter[];
}

export interface ProjectRecord {
  _id?: string;
  title: string;
  genre: string;
  duration: string;
  language: string;
  format: string;
  style: string;
  status: string;
  mp4Url?: string | null;
  expiresAt?: string | null;
  scenes: SceneItem[];
}

export async function fetchStoryIdeas(genre: string) {
  const res = await fetch(`${API_URL}/api/ideas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ genre })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to generate ideas');
  return data;
}

export async function generateScript(payload: Record<string, string>) {
  const res = await fetch(`${API_URL}/api/script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to generate script');
  return data;
}

export async function triggerRender(projectId: string) {
  const res = await fetch(`${API_URL}/api/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId })
  });
  return res.json();
}

export async function editSceneByChat(projectId: string, command: string) {
  const res = await fetch(`${API_URL}/api/edit-scene`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, command })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to edit scene');
  return data;
}

export async function listProjects() {
  const res = await fetch(`${API_URL}/api/projects`);
  if (!res.ok) return { projects: [] };
  return res.json();
}

export async function deleteProject(id: string) {
  const res = await fetch(`${API_URL}/api/projects/${id}`, { method: 'DELETE' });
  return res.json();
}
