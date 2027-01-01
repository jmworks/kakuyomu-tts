import { afterEach, describe, expect, it, vi } from 'vitest';
import { escapeTags, getModels, getVoices, synthesize, voiceLabel } from '../src/openai.js';

const ENGINE = 'http://127.0.0.1:8088';

afterEach(() => vi.unstubAllGlobals());

function stubFetch(handler) {
  const fetch = vi.fn(handler);
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const json = (value) => async () => new Response(JSON.stringify(value));

describe('getModels / getVoices', () => {
  it('モデルの ID を返す', async () => {
    const fetch = stubFetch(json({ data: [{ id: 'tts-1' }, { id: 'tts-2' }] }));
    await expect(getModels(ENGINE)).resolves.toEqual(['tts-1', 'tts-2']);
    expect(fetch.mock.calls[0][0]).toBe(`${ENGINE}/v1/models`);
  });

  it.each([
    ['{data: [{id}]}', { data: [{ id: 'a' }, { id: 'b' }] }],
    ['{voices: [文字列]}', { voices: ['a', 'b'] }],
    ['{voices: [{id}]}', { voices: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }],
    ['{voices: [{name}]}', { voices: [{ name: 'a' }, { name: 'b' }] }],
  ])('声の一覧 %s を読める', async (_, body) => {
    stubFetch(json(body));
    await expect(getVoices(ENGINE)).resolves.toEqual(['a', 'b']);
  });

  it('一覧の API が無い・想定外の形なら空', async () => {
    stubFetch(async () => new Response('not found', { status: 404 }));
    await expect(getVoices(ENGINE)).resolves.toEqual([]);
    stubFetch(async () => new Response('<html>'));
    await expect(getVoices(ENGINE)).resolves.toEqual([]);
    stubFetch(json({ voices: { a: 1 } }));
    await expect(getVoices(ENGINE)).resolves.toEqual([]);
  });

  it('接続できなければ unreachable のエラー', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(getModels(ENGINE)).rejects.toMatchObject({ unreachable: true });
  });
});

describe('voiceLabel', () => {
  it('同梱の声は日本語の名前、ほかの声は ID のまま', () => {
    expect(['female', 'male', 'alice'].map(voiceLabel)).toEqual(['女性', '男性', 'alice']);
  });
});

describe('escapeTags', () => {
  it('タグと解釈される括弧だけを置き換える', () => {
    expect(escapeTags('［ステータス］を[開く]')).toBe('（ステータス）を（開く）');
    expect(escapeTags('<剣>＜盾＞')).toBe(' 剣  盾 ');
    expect(escapeTags('「本文」です（注）。')).toBe('「本文」です（注）。');
  });
});

describe('synthesize', () => {
  it('/v1/audio/speech にモデル・声・本文を渡し、WAV を返す', async () => {
    const fetch = stubFetch(async () => new Response(new Blob(['RIFF'], { type: 'audio/wav' })));
    const blob = await synthesize(ENGINE, '本文です。', 'tts-1', 'a');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${ENGINE}/v1/audio/speech`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      model: 'tts-1',
      voice: 'a',
      input: '本文です。',
      response_format: 'wav',
    });
    expect(await blob.text()).toBe('RIFF');
  });

  it('同梱の声では、本文の括弧を置き換えてから読み分けの指示を付ける', async () => {
    const fetch = stubFetch(async () => new Response('RIFF'));
    await synthesize(ENGINE, '「［開け］」', 'irodori-tts', 'female');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      input: '（開け）',
      irodori: { style_caption: 'calm, conversational' },
    });
  });
});
