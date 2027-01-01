import { describe, expect, it } from 'vitest';
import { addDelivery } from '../src/delivery.js';

const N = '[calm, measured narration]';
const C = '[calm, conversational]';
const MODEL = 'irodori-tts';
const LONG = 'そんなことを急に言われても、どうすればいいのか分からない。';

const female = (text) => addDelivery(text, MODEL, 'female');
const short = (input, style) => ({ input, irodori: { style_caption: style } });

describe('addDelivery', () => {
  it('同梱の声でなければ何も付けない', () => {
    expect(addDelivery('「やあ」と彼は言った。', MODEL, 'none')).toEqual({ input: '「やあ」と彼は言った。' });
  });

  it('Irodori-TTS でなければ、声の名前が同じでも何も付けない', () => {
    expect(addDelivery('「やあ」', 'tts-1', 'female')).toEqual({ input: '「やあ」' });
  });

  it('地の文とセリフに別の指示を付ける', () => {
    expect(female(LONG)).toEqual({ input: N + LONG });
    expect(female('「やあ」と彼は言った。「元気？」')).toEqual({
      input: `${C}「やあ」${N}と彼は言った。${C}「元気？」`,
    });
  });

  it('全体が 1 つのセリフなら、外側のかぎかっこを外す', () => {
    expect(female(`「${LONG}」`)).toEqual({ input: C + LONG });
    expect(female(`『${LONG}』`)).toEqual({ input: C + LONG });
    expect(female('「やめて」「いや」')).toEqual({ input: `${C}「やめて」${C}「いや」` });
  });

  it('短いときは、声が変わらないよう指示をタグではなく style_caption で渡す', () => {
    expect(female('「え？」')).toEqual(short('え？', 'calm, conversational'));
    expect(female('「はい。」')).toEqual(short('はい', 'calm, conversational'));
    expect(female('夜になった。')).toEqual(short('夜になった', 'calm, measured narration'));
    expect(female(`「${'あ'.repeat(8)}……！」`).irodori).toBeDefined();
    expect(female(`「${'あ'.repeat(9)}。」`)).toEqual({ input: `${C}${'あ'.repeat(9)}。` });
  });

  it('文の途中の「」は地の文のまま', () => {
    expect(female(`彼は「勇者」と呼ばれた。${LONG}`)).toEqual({ input: `${N}彼は「勇者」と呼ばれた。${LONG}` });
  });

  it('入れ子の『』や、閉じていないセリフも一続きで扱う', () => {
    expect(female('「あの『剣』を取れ」')).toEqual(short('あの『剣』を取れ', 'calm, conversational'));
    expect(female('「長い話だ。')).toEqual({ input: `${C}「長い話だ。` });
  });

  it('文字を含まない残りには指示を付けない', () => {
    expect(female('「やあ」。')).toEqual({ input: `${C}「やあ」。` });
  });

  it('男性の声のセリフは、記号に関係なく同じ調子にする', () => {
    for (const line of ['ありがとう', '行くぞ！', '……怒ってる？']) {
      expect(addDelivery(`「${line}」`, MODEL, 'male')).toEqual({
        input: line,
        irodori: { style_caption: 'natural, conversational', speaker_kv_scale: 1.25 },
      });
    }
  });

  it('男性の声では、ごく短いセリフの長さを縮める', () => {
    expect(addDelivery('「はい。」', MODEL, 'male')).toEqual({
      input: 'はい',
      irodori: { style_caption: 'natural, conversational', speaker_kv_scale: 1.25, duration_scale: 0.9 },
    });
  });
});
