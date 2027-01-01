import { request } from './http.js';

export async function getSpeakers(engineUrl) {
  return (await request(`${engineUrl}/speakers`)).json();
}

export async function synthesize(engineUrl, text, speaker, speed) {
  const params = new URLSearchParams({ text, speaker: String(speaker) });
  const query = await (await request(`${engineUrl}/audio_query?${params}`, { method: 'POST' })).json();
  query.speedScale = speed;
  const res = await request(`${engineUrl}/synthesis?speaker=${speaker}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query),
  });
  return res.blob();
}
