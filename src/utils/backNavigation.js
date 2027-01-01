// 统一返回栈管理：支持优先级 + LIFO 顺序，同时适配 Android 原生返回键与 Web/PWA 浏览器返回手势
// Web/PWA 侧严格按“用户交互时按实际层级同步 pushState、popstate 内绝不补推”的策略，
// 避免触发 Chromium History Manipulation Intervention 导致连续多次返回失效。

export const BACK_PRIORITY = {
  TAB: 10,
  SUBVIEW: 50,
  DRAWER: 100,
  MODAL: 150,
};

const DEPTH_STATE_KEY = '__eveningLogBackDepth';
const TOKEN_STATE_KEY = '__eveningLogBackToken';

let nextSeq = 1;
const entries = new Map(); // id -> { id, seq, priority, depth, handler }

let webBridgeActive = false;
let bridgeToken = '';
let pendingBackTarget = null;
let pendingResetTimer = null;
let shrinkTimer = null;

function getHistoryDepth() {
  if (typeof window === 'undefined' || !window.history) return 0;
  const st = window.history.state;
  if (!st || typeof st !== 'object' || st[TOKEN_STATE_KEY] !== bridgeToken) {
    return 0;
  }
  return Math.max(0, Number(st[DEPTH_STATE_KEY]) || 0);
}

function pushDepthState(depth) {
  if (typeof window === 'undefined' || !window.history) return;
  try {
    const base =
      window.history.state && typeof window.history.state === 'object'
        ? window.history.state
        : {};
    window.history.pushState(
      {
        ...base,
        [TOKEN_STATE_KEY]: bridgeToken,
        [DEPTH_STATE_KEY]: depth,
      },
      '',
      window.location.href
    );
  } catch {
    // ignore in restricted history environments
  }
}

function clearStaleStateOnInit() {
  if (typeof window === 'undefined' || !window.history) return;
  const st = window.history.state;
  if (!st || typeof st !== 'object') return;
  if (!(DEPTH_STATE_KEY in st) && !(TOKEN_STATE_KEY in st)) return;
  try {
    const cleaned = { ...st };
    delete cleaned[DEPTH_STATE_KEY];
    delete cleaned[TOKEN_STATE_KEY];
    window.history.replaceState(cleaned, '', window.location.href);
  } catch {
    // ignore
  }
}

export function getTotalBackDepth() {
  let total = 0;
  for (const item of entries.values()) {
    if (item.depth > 0) total += item.depth;
  }
  return total;
}

function findTopEntry() {
  let best = null;
  for (const item of entries.values()) {
    if (item.depth <= 0) continue;
    if (
      !best ||
      item.priority > best.priority ||
      (item.priority === best.priority && item.seq > best.seq)
    ) {
      best = item;
    }
  }
  return best;
}

export function isTopBackHandler(id) {
  const top = findTopEntry();
  return Boolean(top && top.id === id);
}

function syncWebHistoryStack() {
  if (!webBridgeActive || typeof window === 'undefined') return;

  if (shrinkTimer) {
    clearTimeout(shrinkTimer);
    shrinkTimer = null;
  }

  const targetDepth = getTotalBackDepth();
  const curDepth = getHistoryDepth();

  // 层级增加：在用户点击手势的激活窗口内同步 pushState，满足 Chromium 历史策略
  if (targetDepth > curDepth) {
    for (let d = curDepth + 1; d <= targetDepth; d += 1) {
      pushDepthState(d);
    }
    return;
  }

  // 层级减少（用户通过 UI 关闭按钮/点击首页 Tab 退出，而非浏览器返回）：延迟到下个宏任务再平滑回退多余历史项
  if (targetDepth < curDepth) {
    shrinkTimer = setTimeout(() => {
      shrinkTimer = null;
      if (!webBridgeActive) return;
      const latestTarget = getTotalBackDepth();
      const latestCur = getHistoryDepth();
      if (latestTarget < latestCur) {
        const delta = latestTarget - latestCur;
        pendingBackTarget = latestTarget;
        if (pendingResetTimer) clearTimeout(pendingResetTimer);
        pendingResetTimer = setTimeout(() => {
          pendingBackTarget = null;
          pendingResetTimer = null;
        }, 400);
        try {
          window.history.go(delta);
        } catch {
          pendingBackTarget = null;
        }
      }
    }, 0);
  }
}

export function registerBackHandler({ priority = BACK_PRIORITY.DRAWER, depth = 1, handler }) {
  const id = `bh_${nextSeq}`;
  const seq = nextSeq;
  nextSeq += 1;
  entries.set(id, {
    id,
    seq,
    priority,
    depth: Math.max(0, Number(depth) || 0),
    handler,
  });
  syncWebHistoryStack();
  return id;
}

export function updateBackHandler(id, patch) {
  const existing = entries.get(id);
  if (!existing) return;
  if (typeof patch.priority === 'number') existing.priority = patch.priority;
  if (typeof patch.depth === 'number') existing.depth = Math.max(0, patch.depth);
  if (typeof patch.handler === 'function') existing.handler = patch.handler;
  syncWebHistoryStack();
}

export function unregisterBackHandler(id) {
  if (!entries.delete(id)) return;
  syncWebHistoryStack();
}

export function dispatchBackNavigation() {
  const top = findTopEntry();
  if (!top) {
    return { handled: false, remainingDepth: 0 };
  }
  const remainingDepth = Math.max(0, getTotalBackDepth() - 1);
  try {
    top.handler?.();
  } catch (err) {
    console.warn('Back handler error:', err);
  }
  return { handled: true, remainingDepth };
}

// 仅在 Web / PWA 环境下启用（Android APK 由原生 OnBackPressedCallback 直接派发，避免双重触发）
export function attachWebBackBridge() {
  if (typeof window === 'undefined' || !window.history) return () => {};
  webBridgeActive = true;
  bridgeToken = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  pendingBackTarget = null;
  clearStaleStateOnInit();
  syncWebHistoryStack();

  const onPopState = () => {
    if (pendingBackTarget !== null) {
      pendingBackTarget = null;
      if (pendingResetTimer) {
        clearTimeout(pendingResetTimer);
        pendingResetTimer = null;
      }
      // 若期间 UI 层级又有变化，重新对齐一次
      syncWebHistoryStack();
      return;
    }

    const newDepth = getHistoryDepth();
    const curUiDepth = getTotalBackDepth();
    if (newDepth < curUiDepth) {
      dispatchBackNavigation();
    } else if (newDepth > curUiDepth) {
      // 用户点击了浏览器“前进”按钮，回正到当前 UI 深度
      syncWebHistoryStack();
    }
  };

  window.addEventListener('popstate', onPopState);
  return () => {
    webBridgeActive = false;
    window.removeEventListener('popstate', onPopState);
    if (shrinkTimer) {
      clearTimeout(shrinkTimer);
      shrinkTimer = null;
    }
    if (pendingResetTimer) {
      clearTimeout(pendingResetTimer);
      pendingResetTimer = null;
    }
    pendingBackTarget = null;
  };
}
