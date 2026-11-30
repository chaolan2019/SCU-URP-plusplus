/**
 * 商店条目签名输入的归一化。
 *
 * 签名 = Ed25519( SHA256( JSON.stringify( normalizeSignaturePayload(entry) ) ) )
 *
 * 传输期字段必须排除：
 * - signature：签名本身
 * - _srcPub：拉取 catalog 时挂上的来源公钥
 * - _srcUrl：拉取 catalog 时挂上的来源 URL（下载计数用）
 *
 * 主插件（urppp.entry.js）与签名工具（tools/sign-catalog.mjs）共用这一份实现；
 * 任何一侧单独改动都会让官方 catalog 的签名验不过。
 */
export function normalizeSignaturePayload(value) {
  if (Array.isArray(value)) return value.map(normalizeSignaturePayload);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)
      .filter((k) => k !== 'signature' && k !== '_srcPub' && k !== '_srcUrl')
      .sort()) {
      out[key] = normalizeSignaturePayload(value[key]);
    }
    return out;
  }
  return value;
}
