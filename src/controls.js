const STYLE = `
  :host { all: initial; }
  .box {
    position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
    display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
    font-family: system-ui, sans-serif;
  }
  button {
    width: 48px; height: 48px; border-radius: 50%; border: none; cursor: pointer;
    background: #333; color: #fff; font-size: 20px; box-shadow: 0 2px 8px rgba(0, 0, 0, .3);
  }
  button:focus-visible { outline: 3px solid #4c9ffe; outline-offset: 2px; }
  .settings { width: 32px; height: 32px; margin-right: 8px; font-size: 16px; background: #666; }
  .msg {
    max-width: 280px; padding: 8px 12px; border-radius: 8px;
    background: #333; color: #fff; font-size: 13px; line-height: 1.5;
  }
  [hidden] { display: none !important; }
`;

const MESSAGE_MS = 8000;

export function createControls({ onPlay, onStop, onSettings }) {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>${STYLE}</style>
    <div class="box">
      <div class="msg" role="status" hidden></div>
      <div class="msg loading" hidden></div>
      <button type="button" class="settings" title="読み上げの設定" aria-label="読み上げの設定">⚙</button>
      <button type="button" class="play"></button>
    </div>`;
  const button = root.querySelector('.play');
  const msg = root.querySelector('.msg');
  const loading = root.querySelector('.loading');
  let playing = false;
  let timer = null;
  let loadingTimer = null;

  // 音声ができるのを待っている間、経過秒数を出す。待ち始めの知らせが重なっても数え直さない
  function startLoading() {
    if (!playing || loadingTimer !== null) return;
    const startedAt = Date.now();
    const update = () => {
      loading.textContent = `読み込み中… ${Math.floor((Date.now() - startedAt) / 1000)}秒`;
    };
    update();
    loading.hidden = false;
    loadingTimer = setInterval(update, 1000);
  }

  function stopLoading() {
    clearInterval(loadingTimer);
    loadingTimer = null;
    loading.hidden = true;
  }

  function setPlaying(value) {
    playing = value;
    if (!value) stopLoading();
    const label = value ? '読み上げ停止' : '読み上げ開始';
    button.textContent = value ? '■' : '▶';
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  button.addEventListener('click', () => (playing ? onStop() : onPlay()));
  root.querySelector('.settings').addEventListener('click', onSettings);
  setPlaying(false);
  document.body.append(host);

  return {
    setPlaying,
    startLoading,
    stopLoading,
    showMessage(text, { sticky = false } = {}) {
      msg.textContent = text;
      msg.hidden = false;
      clearTimeout(timer);
      if (!sticky) timer = setTimeout(() => (msg.hidden = true), MESSAGE_MS);
    },
    hideButton() {
      button.hidden = true;
    },
  };
}
