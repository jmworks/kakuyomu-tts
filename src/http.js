// 手元の音声エンジンへの通信（エンジンの種類によらず共通）
export const ENGINE_UNREACHABLE =
  '音声エンジンに接続できません。起動しているか、設定の URL を確認してください';

export class EngineError extends Error {
  constructor(message, { unreachable }) {
    super(message);
    this.unreachable = unreachable;
  }
}

export async function request(url, { timeoutMs = 30_000, ...init } = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new EngineError(ENGINE_UNREACHABLE, { unreachable: true });
  }
  if (!res.ok) {
    throw new EngineError(`音声エンジンがエラーを返しました（HTTP ${res.status}）`, { unreachable: false });
  }
  return res;
}
