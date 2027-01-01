// 音声エンジンの種類（VOICEVOX 互換 / OpenAI 互換）による違いをここで吸収する
import * as openai from './openai.js';
import { defaultSpeakerId } from './settings.js';
import * as voicevox from './voicevox.js';

// 設定で選ばれている声。未設定なら null
export function savedVoice(type, settings) {
  return type === 'openai' ? settings.openaiVoice : settings.speaker;
}

// 音声エンジンに繋がるか確かめ、未設定の項目を補って合成に必要な情報を返す
export async function connect(settings) {
  const type = settings.engineType;
  let voice = savedVoice(type, settings);
  if (type !== 'openai') {
    const engineUrl = settings.engineUrl;
    const speakers = await voicevox.getSpeakers(engineUrl);
    return { type, engineUrl, voice: voice ?? defaultSpeakerId(speakers) };
  }
  const engineUrl = settings.openaiUrl;
  const model = openai.pickModel(await openai.getModels(engineUrl), settings.openaiModel);
  voice ??= (await openai.getVoices(engineUrl))[0];
  if (!model || !voice) throw new Error('設定画面でモデルと声を指定してください');
  return { type, engineUrl, model, voice };
}

export function synthesize({ type, engineUrl, model, voice, speed }, text) {
  if (type === 'openai') return openai.synthesize(engineUrl, text, model, voice);
  return voicevox.synthesize(engineUrl, text, voice, speed);
}

// 合成した音声を再生する速さ。VOICEVOX 互換エンジンは合成時に速度を反映している
export function playbackRate({ type, speed }) {
  return type === 'openai' ? speed : 1;
}
