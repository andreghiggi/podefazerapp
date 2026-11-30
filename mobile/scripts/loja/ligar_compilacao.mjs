// Espera a Apple processar a compilação e a liga à versão 1.0 (não envia para revisão).
// Uso: node ligar_compilacao.mjs <AuthKey.p8> <KeyID> <IssuerID>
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
async function asc(caminho, metodo = 'GET', corpo) {
  const r = await fetch(`https://api.appstoreconnect.apple.com/v1${caminho}`, { method: metodo, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${r.status} ${j.errors?.map((e) => e.detail || e.title).join(' | ') ?? ''}`);
  return j;
}
for (let i = 0; i < 19; i++) {
  const b = (await asc(`/builds?filter[app]=${APP}&limit=1`)).data[0];
  const estado = b?.attributes.processingState;
  if (estado === 'VALID') {
    const v = (await asc(`/apps/${APP}/appStoreVersions?filter[platform]=IOS`)).data[0];
    // o número da versão na loja tem de ser o mesmo do app compilado
    const numero = (await asc(`/builds/${b.id}/preReleaseVersion`)).data.attributes.version;
    if (v.attributes.versionString !== numero) {
      await asc(`/appStoreVersions/${v.id}`, 'PATCH', { data: { type: 'appStoreVersions', id: v.id, attributes: { versionString: numero } } });
      v.attributes.versionString = numero;
    }
    await asc(`/appStoreVersions/${v.id}/relationships/build`, 'PATCH', { data: { type: 'builds', id: b.id } });
    const t = (await asc(`/betaGroups?filter[app]=${APP}`)).data[0];
    const quem = t ? (await asc(`/betaGroups/${t.id}/betaTesters`)).data.map((x) => x.attributes.state).join(',') : '';
    console.log(`compilação ${b.attributes.version} válida e ligada à versão ${v.attributes.versionString}; testador: ${quem}`);
    process.exit(0);
  }
  if (estado === 'INVALID' || estado === 'FAILED') { console.log('compilação', estado); process.exit(1); }
  await new Promise((r) => setTimeout(r, 30000));
}
console.log('a Apple ainda não terminou de processar');
