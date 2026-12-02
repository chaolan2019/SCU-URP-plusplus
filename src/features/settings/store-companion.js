/**
 * @file 商店主题配套插件解析与询问文案生成。
 *
 * 支持在 catalog.json 的主题条目中通过 companionPlugins（或 recommendedPlugins /
 * companionPlugin）声明配套插件 ID，并对液态玻璃主题内置默认映射，安装主题后可提示
 * 用户一键安装尚未安装的配套插件。
 */

const BUILTIN_COMPANION_PLUGINS = {
  'liquid-glass': ['liquid-glass-refract'],
};

function normalizeIdList(raw) {
  if (typeof raw === 'string') {
    const id = raw.trim();
    return id ? [id] : [];
  }
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const id = typeof item === 'string' ? item.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** 提取主题声明的配套插件 ID 列表（去重） */
export function extractCompanionPluginIds(themeItem) {
  if (!themeItem || typeof themeItem !== 'object') return [];
  const explicit = normalizeIdList(
    themeItem.companionPlugins ?? themeItem.recommendedPlugins ?? themeItem.companionPlugin,
  );
  if (explicit.length) return explicit;
  const fallback = BUILTIN_COMPANION_PLUGINS[String(themeItem.id || '').trim()];
  return fallback ? fallback.slice() : [];
}

/** 从 catalog 中筛选该主题尚未安装的有效配套插件条目 */
export function findMissingCompanionPlugins(themeItem, catalog, isPluginInstalled) {
  const ids = extractCompanionPluginIds(themeItem);
  if (!ids.length || !Array.isArray(catalog) || !catalog.length) return [];
  const checkInstalled = typeof isPluginInstalled === 'function' ? isPluginInstalled : () => false;
  const result = [];
  for (const id of ids) {
    if (checkInstalled(id)) continue;
    const entry = catalog.find(
      (it) => it && it.type === 'plugin' && it.id === id && Array.isArray(it.entry) && it.entry.length > 0,
    );
    if (entry) result.push(entry);
  }
  return result;
}

/** 生成安装配套插件的底部确认提示文案 */
export function formatCompanionPrompt(themeItem, plugins) {
  const list = Array.isArray(plugins) ? plugins.filter(Boolean) : [];
  if (!list.length) return '';
  const themeName = (themeItem && (themeItem.name || themeItem.id)) || '该主题';
  const pluginNames = list.map((p) => '「' + (p.name || p.id) + '」').join('、');
  return `已安装「${themeName}」主题。是否同时安装配套插件${pluginNames}，以实现更好的视觉效果？`;
}
