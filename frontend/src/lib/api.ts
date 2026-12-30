const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function fetchStoryIdeas(genre: string) {
  const res = await fetch(`${API_URL}/api/ideas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ genre })
  });
  if (!res.ok) throw new Error('Failed to generate ideas');
  return res.json();
}

export async function generateScript(payload: Record<string, string>) {
  const res = await fetch(`${API_URL}/api/script`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Failed to generate script');
  return res.json();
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
  return res.json();
}
