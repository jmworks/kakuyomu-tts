// 地の文とセリフの読み分け。Irodori-TTS の演技指示を付ける

const NARRATION = 'calm, measured narration';

// 同梱の声（docs/voices）ごとの、セリフの読み方
const LINE_STYLES = new Map([
  ['male', 'natural, conversational'],
  ['female', 'calm, conversational'],
]);

// これ以下の長さ（文字と数字だけを数える）なら、指示を本文のタグではなく style_caption で渡す
const SHORT_CHARS = 8;
const VERY_SHORT_CHARS = 2;

// 短いときに足す合成の設定。男性の声は style_caption だけでは高さがまだ揺れるので、見本の声へ近づける。
// 「はい」などは長さも余分に見積もられ、後ろに余計な発音が入るので縮める（長い言葉まで縮めると早口になる）
function shortOptions(text, voice) {
  if (voice !== 'male') return {};
  return { speaker_kv_scale: 1.25, ...(countChars(text) <= VERY_SHORT_CHARS && { duration_scale: 0.9 }) };
}

// 閉じかっこが無ければ末尾までをセリフとみなす（長いセリフは途中で区切られることがある）
const QUOTE = /「[^「」]*(?:」|$)|『[^『』]*(?:』|$)/gu;
// 文の途中の「」は、セリフではなく強調や名前とみなす（例: 彼は「勇者」と呼ばれた）
const LINE_START = /(?:^|[。！？!?…‥―」』）)\s])$/u;
// 全体が 1 つのセリフ
const WHOLE_LINE = /^(?:「([^「」]*)」|『([^『』]*)』)$/u;
const SPEAKABLE = /[\p{L}\p{N}]/u;

const tag = (style) => `[${style}]`;
const countChars = (text) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

// 合成の API に渡す { input, irodori? } を返す。
// タグを読み上げてしまうエンジンもあるので、Irodori-TTS で同梱の声を使うときだけ指示を付ける
export function addDelivery(text, model, voice) {
  const lineStyle = /irodori/i.test(model) && LINE_STYLES.get(voice);
  if (!lineStyle) return { input: text };

  // Irodori-TTS は全体を囲む「」を外して読むが、先頭にタグがあると外さない。「」が残ると短いセリフの
  // 長さが余分に見積もられ、余った時間に雑音が入るので、こちらで外す
  const whole = text.match(WHOLE_LINE);
  if (whole) return single(whole[1] ?? whole[2], lineStyle, voice);

  const quotes = [...text.matchAll(QUOTE)].filter(({ index }) => LINE_START.test(text.slice(0, index)));
  if (quotes.length === 0) return single(text, NARRATION, voice);

  let out = '';
  let from = 0;
  const addNarration = (to) => {
    const part = text.slice(from, to);
    out += SPEAKABLE.test(part) ? tag(NARRATION) + part : part;
  };
  for (const { 0: line, index } of quotes) {
    addNarration(index);
    out += tag(lineStyle) + line;
    from = index + line.length;
  }
  addNarration(text.length);
  return { input: out };
}

// 全体を 1 つの調子で読む。短い本文にタグを付けると、合成のたびに声の高さが
// 大きくずれ、別人の声になることがある
function single(text, style, voice) {
  if (countChars(text) > SHORT_CHARS) return { input: tag(style) + text };
  // 末尾の「。」も長さに数えられ、余った時間に余計な発音が入るので外す
  return { input: text.replace(/。$/u, ''), irodori: { style_caption: style, ...shortOptions(text, voice) } };
}
