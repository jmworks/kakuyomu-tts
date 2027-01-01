import { localJapaneseVoices } from './browser-voice.js';
import { parseDictionary } from './dictionary.js';
import { getModels, getVoices, pickModel, voiceLabel } from './openai.js';
import { DEFAULTS, defaultSpeakerId, normalizeEngineUrl } from './settings.js';
import { getSpeakers } from './voicevox.js';

const $ = (id) => document.getElementById(id);
const save = (values) => chrome.storage.sync.set(values);

// 最後に始めた接続の結果だけを画面に出す（前の接続が遅れて失敗しても、新しい結果を上書きしない）
let latestConnection = 0;

const urlKey = (type) => (type === 'openai' ? 'openaiUrl' : 'engineUrl');

async function loadSpeakers(engineUrl, saved) {
  const speakers = await getSpeakers(engineUrl);
  const options = speakers.flatMap((speaker) =>
    speaker.styles.map((style) => new Option(`VOICEVOX:${speaker.name}（${style.name}）`, String(style.id))),
  );
  return { options, voice: saved ?? defaultSpeakerId(speakers) };
}

async function loadOpenaiVoices(engineUrl, saved) {
  const [models, voices] = await Promise.all([getModels(engineUrl), getVoices(engineUrl)]);
  return { models, options: voices.map((id) => new Option(voiceLabel(id), id)), voice: saved ?? voices[0] };
}

async function showModels(models, saved) {
  const input = $('openaiModel');
  input.placeholder = models[0] ?? '';
  $('openaiModels').replaceChildren(...models.map((id) => new Option(id, id)));
  // 保存していたモデルがこのエンジンに無ければ空欄（先頭のモデル）に戻す。接続中に入力し直していたら触らない
  if (saved && pickModel(models, saved) !== saved && input.value === saved) {
    input.value = '';
    await save({ openaiModel: null });
  }
}

async function loadVoices(settings) {
  const connection = ++latestConnection;
  const isOpenai = settings.engineType === 'openai';
  const select = $('speaker');
  $('openaiSection').hidden = !isOpenai;
  $('engineUrl').value = settings[urlKey(settings.engineType)];
  // 切り替え前のエンジンの声を選べないようにしておく
  select.replaceChildren();
  select.disabled = true;
  select.hidden = false;
  $('openaiVoice').hidden = true;
  $('status').textContent = '接続中…';
  try {
    const { models, options, voice } = isOpenai
      ? await loadOpenaiVoices(settings.openaiUrl, settings.openaiVoice)
      : await loadSpeakers(settings.engineUrl, settings.speaker);
    if (connection !== latestConnection) return;
    if (isOpenai) await showModels(models, settings.openaiModel);
    if (connection !== latestConnection) return;
    if (isOpenai && options.length === 0) {
      select.hidden = true;
      $('openaiVoice').hidden = false;
      $('openaiVoice').value = settings.openaiVoice ?? '';
      $('status').textContent = '接続しました。声の一覧が無いエンジンなので、声の名前を入力してください';
      return;
    }
    select.replaceChildren(...options);
    select.value = String(voice);
    // 保存していた声がこのエンジンに無ければ先頭の声にする
    if (select.value === '') select.selectedIndex = 0;
    select.disabled = false;
    await saveVoice(settings.engineType);
    $('status').textContent = `接続しました（${options.length} 種類の声）`;
  } catch (error) {
    if (connection !== latestConnection) return;
    $('status').textContent = error.message;
  }
}

function saveVoice(type) {
  const { value } = $('speaker');
  return save(type === 'openai' ? { openaiVoice: value } : { speaker: Number(value) });
}

async function loadBrowserVoices(savedVoice) {
  const select = $('browserVoice');
  const voices = localJapaneseVoices(await chrome.tts.getVoices());
  select.replaceChildren(new Option('自動（Kyoko などの標準の声）', ''));
  for (const voice of voices) select.append(new Option(voice.voiceName, voice.voiceName));
  select.value = savedVoice ?? '';
  if (voices.length === 0) {
    select.disabled = true;
    select.replaceChildren(new Option('日本語の音声がありません', ''));
  }
}

function showSpeed(speed) {
  $('speedValue').textContent = `×${speed.toFixed(1)}`;
}

function showParagraphPause(seconds) {
  $('paragraphPauseValue').textContent = `${seconds.toFixed(1)} 秒`;
}

// どの作品の辞書を編集するか。⚙ から開いたときは URL に、ツールバーから開いたときは開いているタブに聞く
async function currentWork() {
  const params = new URLSearchParams(location.search);
  if (params.get('work')) return { workId: params.get('work'), title: params.get('title') || null };
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  return chrome.tabs.sendMessage(tab.id, { type: 'getWork' }).catch(() => null);
}

function showCount(id, text) {
  $(id).textContent = `${parseDictionary(text).length} 語を登録しています`;
}

// 入力が止まってから保存する
function debounce(fn, ms) {
  let timer = null;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

async function setupDictionaries() {
  const { dictGlobal = '', dictWorks = {} } = await chrome.storage.local.get(['dictGlobal', 'dictWorks']);
  $('dictGlobal').value = dictGlobal;
  showCount('dictGlobalCount', dictGlobal);
  $('dictGlobal').addEventListener('input', () => showCount('dictGlobalCount', $('dictGlobal').value));
  $('dictGlobal').addEventListener(
    'input',
    debounce(() => chrome.storage.local.set({ dictGlobal: $('dictGlobal').value }), 400),
  );

  const work = await currentWork();
  if (!work) {
    $('noWorkNote').hidden = false;
    return;
  }
  const saved = dictWorks[work.workId];
  const title = work.title ?? saved?.title ?? `作品 ID ${work.workId}`;
  $('workSection').hidden = false;
  $('workTitle').textContent = title;
  $('dictWork').value = saved?.text ?? '';
  showCount('dictWorkCount', $('dictWork').value);
  $('dictWork').addEventListener('input', () => showCount('dictWorkCount', $('dictWork').value));
  $('dictWork').addEventListener(
    'input',
    debounce(async () => {
      const { dictWorks: latest = {} } = await chrome.storage.local.get('dictWorks');
      const text = $('dictWork').value;
      if (text.trim() === '') delete latest[work.workId];
      else latest[work.workId] = { title, text };
      await chrome.storage.local.set({ dictWorks: latest });
    }, 400),
  );
}

async function main() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  $('engineType').value = settings.engineType;
  $('openaiModel').value = settings.openaiModel ?? '';
  $('speed').value = String(settings.speed);
  showSpeed(settings.speed);
  $('paragraphPause').value = String(settings.paragraphPause);
  showParagraphPause(settings.paragraphPause);

  const reload = async () => loadVoices(await chrome.storage.sync.get(DEFAULTS));
  $('engineType').addEventListener('change', async () => {
    await save({ engineType: $('engineType').value });
    await reload();
  });
  $('connect').addEventListener('click', async () => {
    const url = normalizeEngineUrl($('engineUrl').value);
    if (!url) {
      $('status').textContent =
        'URL は http://127.0.0.1:ポート番号 または http://localhost:ポート番号 の形で入力してください';
      return;
    }
    await save({ [urlKey($('engineType').value)]: url });
    await reload();
  });
  $('speaker').addEventListener('change', () => saveVoice($('engineType').value));
  for (const id of ['openaiModel', 'openaiVoice']) {
    $(id).addEventListener('change', () => save({ [id]: $(id).value.trim() || null }));
  }
  $('browserVoice').addEventListener('change', () =>
    save({ browserVoice: $('browserVoice').value || null }),
  );
  $('speed').addEventListener('input', () => showSpeed(Number($('speed').value)));
  $('speed').addEventListener('change', () => save({ speed: Number($('speed').value) }));
  $('paragraphPause').addEventListener('input', () => showParagraphPause(Number($('paragraphPause').value)));
  $('paragraphPause').addEventListener('change', () =>
    save({ paragraphPause: Number($('paragraphPause').value) }),
  );

  await Promise.all([
    loadVoices(settings),
    loadBrowserVoices(settings.browserVoice),
    setupDictionaries(),
  ]);
}

main();
