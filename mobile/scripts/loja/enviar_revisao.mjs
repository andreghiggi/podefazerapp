// Envia a versão da App Store para a revisão da Apple (publica sozinha se aprovada).
// Uso: node enviar_revisao.mjs <AuthKey.p8> <KeyID> <IssuerID>
import fs from 'node:fs';
import crypto from 'node:crypto';

const [p8, kid, iss] = process.argv.slice(2);
const APP = '6841126081';
const b64 = (b) => Buffer.from(b).toString('base64url');
const token = () => {
  const n = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' }));
  const c = b64(JSON.stringify({ iss, iat: n, exp: n + 900, aud: 'appstoreconnect-v1' }));
  return `${h}.${c}.${crypto.sign('sha256', Buffer.from(`${h}.${c}`), { key: fs.readFileSync(p8, 'utf8'), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
async function asc(caminho, metodo = 'GET', data) {
  const r = await fetch(`https://api.appstoreconnect.apple.com/v1${caminho}`, { method: metodo, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: data ? JSON.stringify({ data }) : undefined });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) {
    const extras = j.errors?.flatMap((e) => Object.entries(e.meta?.associatedErrors ?? {}).flatMap(([k, v]) => v.map((x) => `${k}: ${x.detail || x.title}`))) ?? [];
    throw new Error(`${metodo} ${caminho}: ${r.status} ${j.errors?.map((e) => e.detail || e.title).join(' | ') ?? ''}${extras.length ? '\n  - ' + extras.join('\n  - ') : ''}`);
  }
  return j;
}
const versao = (await asc(`/apps/${APP}/appStoreVersions?filter[platform]=IOS`)).data[0];
console.log('versão', versao.attributes.versionString, versao.attributes.appStoreState);
const abertas = (await asc(`/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS`)).data;
let envio = abertas.find((s) => s.attributes.state === 'READY_FOR_REVIEW');
if (abertas.some((s) => ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(s.attributes.state))) {
  console.log('já existe um envio em andamento');
  process.exit(0);
}
envio ??= (await asc('/reviewSubmissions', 'POST', { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: APP } } } })).data;
const itens = (await asc(`/reviewSubmissions/${envio.id}/items`)).data;
if (!itens.length) {
  await asc('/reviewSubmissionItems', 'POST', { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: envio.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: versao.id } } } });
}
await asc(`/reviewSubmissions/${envio.id}`, 'PATCH', { type: 'reviewSubmissions', id: envio.id, attributes: { submitted: true } });
const depois = (await asc(`/apps/${APP}/appStoreVersions?filter[platform]=IOS`)).data[0];
console.log('ENVIADO para revisão. estado:', depois.attributes.appStoreState);
