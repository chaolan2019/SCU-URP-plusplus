#!/usr/bin/env node
/**
 * @file verify-catalog.mjs
 *
 * 校验商店 catalog.json 的 Ed25519 签名，与主插件使用同一套归一化实现
 * （src/core/signature.js），并模拟主插件拉取后附加的 _srcPub / _srcUrl 运行时字段。
 *
 * 用法：
 *   node tools/verify-catalog.mjs [catalog.json]
 *
 * 默认校验 ../URP++-Repository/catalog.json（相对本文件）。
 * 退出码：0 = 全部条目验签通过；1 = 缺少 pubkey 或存在验签失败条目。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { normalizeSignaturePayload } from '../src/core/signature.js';

const defaultCatalog = fileURLToPath(new URL('../../URP++-Repository/catalog.json', import.meta.url));
const catalogPath = process.argv[2] || defaultCatalog;

const doc = JSON.parse(readFileSync(catalogPath, 'utf8').replace(/^\uFEFF/, ''));
if (!doc || !Array.isArray(doc.items)) {
  console.error('[verify-catalog] catalog 非法：缺少 items 数组');
  process.exit(1);
}
if (!doc.pubkey) {
  console.error('[verify-catalog] catalog 缺少顶层 pubkey（未签名）');
  process.exit(1);
}

const raw = Buffer.from(doc.pubkey, 'base64');
const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
const key = createPublicKey({ key: spki, format: 'der', type: 'spki' });

function payloadOf(item) {
  return createHash('sha256').update(JSON.stringify(normalizeSignaturePayload(item))).digest();
}

let failed = 0;
for (const item of doc.items) {
  const signature = item.signature ? Buffer.from(item.signature, 'base64') : null;
  const plainOk = signature && verify(null, payloadOf(item), key, signature);

  // 主插件拉取 catalog 后会挂上来源公钥与来源 URL，签名必须不受它们影响
  const runtimeItem = {
    ...item,
    _srcPub: doc.pubkey,
    _srcUrl: 'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/catalog.json',
  };
  const runtimeOk = signature && verify(null, payloadOf(runtimeItem), key, signature);

  if (!plainOk || !runtimeOk) {
    failed += 1;
    console.error(`[verify-catalog] 验签失败：${item.id || '(无 id)'}（plain=${plainOk} runtime=${runtimeOk}）`);
  }
}

if (failed) {
  console.error(`[verify-catalog] ${failed}/${doc.items.length} 个条目验签失败`);
  process.exit(1);
}
console.log(`[verify-catalog] ${doc.items.length} 个条目签名有效（含运行时字段模拟）`);
