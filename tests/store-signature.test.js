import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  generateKeyPairSync,
  sign as edSign,
  verify as edVerify,
  createHash,
} from 'node:crypto';
import { normalizeSignaturePayload } from '../src/core/signature.js';

function sha256(data) {
  return createHash('sha256').update(data).digest();
}

// 旧实现：只排除 signature 与 _srcPub，_srcUrl 会混进签名输入。
// 保留一份用于反向验证，证明这个字段确实会破坏签名。
function normalizeLegacy(value) {
  if (Array.isArray(value)) return value.map(normalizeLegacy);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)
      .filter((k) => k !== 'signature' && k !== '_srcPub')
      .sort()) {
      out[key] = normalizeLegacy(value[key]);
    }
    return out;
  }
  return value;
}

const ENTRY = {
  id: 'flat',
  type: 'theme',
  name: '极简扁平',
  description: '无阴影、硬边与纯色层次，冷硬清晰。',
  version: '1.0.1',
  author: 'Chao_Lan',
  minAPP: '1.9.4',
  entry: [
    'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/themes/flat.css',
    'https://cdn.jsdelivr.net/gh/chaolan2019/URP-plusplus-Repository@main/themes/flat.css',
  ],
  preview: ['#FFFFFF', '#000000', '#4A4A4A'],
  dark: true,
  dynamic: true,
  palettes: false,
};

test('签名归一化排除 signature / _srcPub / _srcUrl', () => {
  const signed = {
    ...ENTRY,
    signature: 'c2lnbmF0dXJl',
    _srcPub: 'cHVibGljLWtleQ==',
    _srcUrl: 'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/catalog.json',
  };
  assert.deepEqual(normalizeSignaturePayload(signed), normalizeSignaturePayload(ENTRY));
});

test('带运行时来源字段的条目仍能通过官方签名校验', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const signature = edSign(null, sha256(JSON.stringify(normalizeSignaturePayload(ENTRY))), privateKey);
  const publicRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);

  // 模拟主插件拉取 catalog 后的条目：签名、来源公钥、来源 URL 都在
  const runtimeEntry = {
    ...ENTRY,
    signature: signature.toString('base64'),
    _srcPub: publicRaw.toString('base64'),
    _srcUrl: 'https://gitee.com/chaolan2026/URP-plusplus-Repository/raw/main/catalog.json',
  };
  const payload = sha256(JSON.stringify(normalizeSignaturePayload(runtimeEntry)));
  assert.equal(edVerify(null, payload, publicKey, signature), true);
});

test('旧归一化未排除 _srcUrl 时签名不成立（回归保护）', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const signature = edSign(null, sha256(JSON.stringify(normalizeSignaturePayload(ENTRY))), privateKey);
  const runtimeEntry = {
    ...ENTRY,
    signature: signature.toString('base64'),
    _srcUrl: 'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/catalog.json',
  };
  const legacyPayload = sha256(JSON.stringify(normalizeLegacy(runtimeEntry)));
  assert.equal(edVerify(null, legacyPayload, publicKey, signature), false);
});

test('签名工具与主插件共用同一份归一化实现', async () => {
  const tool = await readFile(new URL('../tools/sign-catalog.mjs', import.meta.url), 'utf8');
  const entry = await readFile(new URL('../src/userscripts/urppp.entry.js', import.meta.url), 'utf8');
  assert.match(tool, /normalizeSignaturePayload/);
  assert.doesNotMatch(tool, /function normalize\(/);
  assert.match(entry, /normalizeSignaturePayload as normalizeEntry/);
  assert.doesNotMatch(entry, /function normalizeEntry\(/);
});
