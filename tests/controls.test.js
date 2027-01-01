// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createControls } from '../src/controls.js';

let controls;
let loading;

beforeEach(() => {
  vi.useFakeTimers();
  // 中身を確かめられるよう、closed の shadow root を取り出す
  const attachShadow = Element.prototype.attachShadow;
  let root;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (init) {
    root = attachShadow.call(this, init);
    return root;
  });
  controls = createControls({ onPlay() {}, onStop() {}, onSettings() {} });
  loading = root.querySelector('.loading');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('読み込み中の表示', () => {
  it('経過秒数を数え、読み始めたら消える', () => {
    controls.setPlaying(true);
    controls.startLoading();
    expect(loading.hidden).toBe(false);
    expect(loading.textContent).toBe('読み込み中… 0秒');
    vi.advanceTimersByTime(3000);
    expect(loading.textContent).toBe('読み込み中… 3秒');
    controls.stopLoading();
    expect(loading.hidden).toBe(true);
  });

  it('待っている途中で知らせが重なっても数え直さない', () => {
    controls.setPlaying(true);
    controls.startLoading();
    vi.advanceTimersByTime(2000);
    controls.startLoading();
    expect(loading.textContent).toBe('読み込み中… 2秒');
  });

  it('停止すると消え、遅れて届いた知らせでは出ない', () => {
    controls.setPlaying(true);
    controls.startLoading();
    controls.setPlaying(false);
    expect(loading.hidden).toBe(true);
    controls.startLoading();
    expect(loading.hidden).toBe(true);
  });
});
