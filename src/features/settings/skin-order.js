/**
 * @file 主题选择界面卡片自定义排序（纯函数模块）。
 *
 * 负责排序列表归一化、按用户顺序排列可用主题、单步上下移动与拖拽重排，
 * 以及判断是否偏离默认顺序。所有函数无副作用，便于单测与持久化对接。
 */

export const SKIN_ORDER_KEY = 'urppp_skin_order';

/** 清洗并去重主题 ID 顺序列表 */
export function normalizeSkinOrder(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const result = [];
  for (const item of raw) {
    const id = typeof item === 'string' ? item.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

/** 按自定义顺序排列主题数组：已记录的排前，新安装的主题按原顺序追加在后 */
export function sortSkinsByOrder(skins, rawOrder) {
  if (!Array.isArray(skins) || skins.length <= 1) return Array.isArray(skins) ? skins.slice() : [];
  const order = normalizeSkinOrder(rawOrder);
  if (!order.length) return skins.slice();
  const rank = new Map();
  order.forEach((id, index) => rank.set(id, index));
  return skins
    .map((skin, index) => ({ skin, index, pos: rank.has(skin.id) ? rank.get(skin.id) : order.length + index }))
    .sort((a, b) => a.pos - b.pos)
    .map((entry) => entry.skin);
}

/** 将指定主题 ID 在列表中向上（delta < 0）或向下（delta > 0）移动一步 */
export function moveSkinInOrder(ids, id, delta) {
  const list = normalizeSkinOrder(ids);
  const from = list.indexOf(id);
  if (from === -1 || !Number.isFinite(delta) || delta === 0) return list;
  const to = Math.max(0, Math.min(list.length - 1, from + (delta > 0 ? 1 : -1)));
  if (to === from) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** 拖拽重排：把 fromId 移动到 targetId 之前（默认）或之后 */
export function reorderSkinIds(ids, fromId, targetId, insertAfter = false) {
  const list = normalizeSkinOrder(ids);
  const from = list.indexOf(fromId);
  if (from === -1 || !targetId || fromId === targetId) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  const targetIndex = next.indexOf(targetId);
  if (targetIndex === -1) return list;
  next.splice(insertAfter ? targetIndex + 1 : targetIndex, 0, moved);
  return next;
}

/** 判断应用自定义排序后的结果是否与默认顺序不同 */
export function hasCustomSkinOrder(defaultSkins, rawOrder) {
  if (!Array.isArray(defaultSkins) || defaultSkins.length <= 1) return false;
  const sorted = sortSkinsByOrder(defaultSkins, rawOrder);
  return sorted.some((skin, index) => skin.id !== defaultSkins[index].id);
}
