// OpenAI 互換の音声合成 API（POST /v1/audio/speech）のクライアント
import { addDelivery } from './delivery.js';
import { request } from './http.js';

// 最初の合成でモデルを読み込むエンジンがあるので長めに待つ
const SYNTHESIS_TIMEOUT_MS = 300_000;

// 一覧の API が無いエンジンもある。繋がらないときだけエラーにし、それ以外は「一覧なし」とする
async function getList(url) {
  try {
    return await (await request(url)).json();
  } catch (error) {
    if (error.unreachable) throw error;
    return null;
  }
}

const toIds = (items) =>
  Array.isArray(items) ? items.map((v) => (typeof v === 'string' ? v : (v?.id ?? v?.name))).filter(Boolean) : [];

export async function getModels(engineUrl) {
  return toIds((await getList(`${engineUrl}/v1/models`))?.data);
}

// 使うモデル。保存していたモデルがエンジンの一覧に無ければ先頭にする（一覧の無いエンジンでは確かめられないのでそのまま使う）
export function pickModel(models, saved) {
  return saved && (models.length === 0 || models.includes(saved)) ? saved : models[0];
}

// 声の一覧は OpenAI の仕様に無く、エンジンごとに形が違う（{data: [...]} / {voices: [...]}）
export async function getVoices(engineUrl) {
  const body = await getList(`${engineUrl}/v1/audio/voices`);
  return toIds(body?.data ?? body?.voices);
}

// 同梱の声（docs/voices）は、設定画面に日本語の名前で出す
const VOICE_LABELS = new Map([
  ['female', '女性'],
  ['male', '男性'],
]);

export const voiceLabel = (id) => VOICE_LABELS.get(id) ?? id;

// [...] や <...> を演技指示のタグとして解釈し、読まないエンジンがある（Irodori-TTS など）。
// 本文の「［ステータス］」などが読み飛ばされないよう置き換える
export function escapeTags(text) {
  return text.replace(/[[［]/g, '（').replace(/[\]］]/g, '）').replace(/[<＜>＞]/g, ' ');
}

// 速度は渡さない。エンジンによって効き方が違うので、等速で合成して再生するときに速くする
export async function synthesize(engineUrl, text, model, voice) {
  const res = await request(`${engineUrl}/v1/audio/speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, voice, ...addDelivery(escapeTags(text), model, voice), response_format: 'wav' }),
    timeoutMs: SYNTHESIS_TIMEOUT_MS,
  });
  return res.blob();
}
