// Direitos autorais, classificação etária, contato da revisão, preço grátis e contato na Google Play.
// Não envia para revisão. Uso: node preparar_revisao.mjs <AuthKey.p8> <KeyID> <IssuerID> <chave-google.json>
import fs from 'node:fs';
import crypto from 'node:crypto';

const [p8, kid, iss, chaveGoogle] = process.argv.slice(2);
const APP = '6841126081';
const CONTATO = { nome: 'André', sobrenome: 'Ghiggi', email: 'i9informaticaesistemas@gmail.com', telefone: '+55 54 99906-1836' };
const b64 = (b) => Buffer.from(b).toString('base64url');
const token = () => {
  const n = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' }));
  const c = b64(JSON.stringify({ iss, iat: n, exp: n + 900, aud: 'appstoreconnect-v1' }));
  return `${h}.${c}.${crypto.sign('sha256', Buffer.from(`${h}.${c}`), { key: fs.readFileSync(p8, 'utf8'), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
async function asc(caminho, metodo = 'GET', corpo) {
  const url = caminho.startsWith('http') ? caminho : `https://api.appstoreconnect.apple.com/v1${caminho}`;
  const r = await fetch(url, { method: metodo, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${r.status} ${j.errors?.map((e) => `${e.detail || e.title} ${e.source?.pointer ?? ''}`).join(' | ') ?? ''}`);
  return j;
}
const tenta = async (nome, f) => { try { await f(); console.log('  ok  ', nome); } catch (e) { console.log('  FALHOU', nome, '->', e.message.slice(0, 600)); } };

const versao = (await asc(`/apps/${APP}/appStoreVersions?filter[platform]=IOS`)).data[0];
await tenta('direitos autorais', () => asc(`/appStoreVersions/${versao.id}`, 'PATCH', { data: { type: 'appStoreVersions', id: versao.id, attributes: { copyright: '2026 André Ghiggi', releaseType: 'AFTER_APPROVAL' } } }));

await tenta('classificação etária (nenhum conteúdo sensível)', async () => {
  const info = (await asc(`/apps/${APP}/appInfos`)).data[0];
  const d = (await asc(`/appInfos/${info.id}/ageRatingDeclaration`)).data;
  // cada pergunta existente: texto -> "NONE"; sim/não -> false
  const NIVEL = ['alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'horrorOrFearThemes', 'matureOrSuggestiveThemes', 'medicalOrTreatmentInformation', 'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity', 'sexualContentOrNudity', 'violenceCartoonOrFantasy', 'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic', 'gunsOrOtherWeapons'];
  const SIMNAO = ['gambling', 'unrestrictedWebAccess', 'advertising', 'lootBox', 'messagingAndChat', 'parentalControls', 'ageAssurance', 'userGeneratedContent', 'healthOrWellnessTopics', 'socialMedia'];
  const attrs = {};
  for (const k of NIVEL) if (k in d.attributes) attrs[k] = 'NONE';
  for (const k of SIMNAO) if (k in d.attributes || k === 'socialMedia') attrs[k] = false;
  await asc(`/ageRatingDeclarations/${d.id}`, 'PATCH', { data: { type: 'ageRatingDeclarations', id: d.id, attributes: attrs } });
});

await tenta('contato e notas para a revisão', async () => {
  const attributes = {
    contactFirstName: CONTATO.nome, contactLastName: CONTATO.sobrenome, contactPhone: CONTATO.telefone, contactEmail: CONTATO.email, demoAccountRequired: false,
    notes: 'No account or login is needed. On first launch, pick a profession (e.g. "Eletricista"), type a name and phone and tap "Começar". Then tap "Novo orçamento" to build a quote and share it by WhatsApp or PDF. All data is stored only on the device.',
  };
  const atual = (await asc(`/appStoreVersions/${versao.id}/appStoreReviewDetail`).catch(() => ({}))).data;
  if (atual) await asc(`/appStoreReviewDetails/${atual.id}`, 'PATCH', { data: { type: 'appStoreReviewDetails', id: atual.id, attributes } });
  else await asc('/appStoreReviewDetails', 'POST', { data: { type: 'appStoreReviewDetails', attributes, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: versao.id } } } } });
});

await tenta('preço grátis', async () => {
  const pontos = (await asc(`/apps/${APP}/appPricePoints?filter[territory]=BRA&limit=5`)).data;
  const gratis = pontos.find((p) => Number(p.attributes.customerPrice) === 0);
  if (!gratis) throw new Error('não achei o preço zero');
  await asc('/appPriceSchedules', 'POST', {
    data: { type: 'appPriceSchedules', relationships: { app: { data: { type: 'apps', id: APP } }, baseTerritory: { data: { type: 'territories', id: 'BRA' } }, manualPrices: { data: [{ type: 'appPrices', id: '${p}' }] } } },
    included: [{ type: 'appPrices', id: '${p}', attributes: { startDate: null }, relationships: { appPricePoint: { data: { type: 'appPricePoints', id: gratis.id } } } }],
  });
});

await tenta('disponível no Brasil', async () => {
  const ja = await asc(`/apps/${APP}/appAvailabilityV2`).catch(() => null);
  if (ja?.data) return;
  const territorios = (await asc('/territories?limit=200')).data;
  await asc('https://api.appstoreconnect.apple.com/v2/appAvailabilities', 'POST', {
    data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { app: { data: { type: 'apps', id: APP } }, territoryAvailabilities: { data: territorios.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t.id}}` })) } } },
    included: territorios.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t.id}}`, attributes: { available: t.id === 'BRA' }, relationships: { territory: { data: { type: 'territories', id: t.id } } } })),
  });
});

await tenta('Google Play: e-mail e site de contato', async () => {
  const k = JSON.parse(fs.readFileSync(chaveGoogle, 'utf8'));
  const n = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const c = b64(JSON.stringify({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: n, exp: n + 3000 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${h}.${c}`).sign(k.private_key, 'base64url');
  const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${h}.${c}.${sig}` }) }).then((r) => r.json()));
  const A = { Authorization: `Bearer ${t.access_token}`, 'Content-Type': 'application/json' };
  const api = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/br.com.podefazer.app';
  const e = await (await fetch(`${api}/edits`, { method: 'POST', headers: A, body: '{}' })).json();
  let r = await fetch(`${api}/edits/${e.id}/details`, { method: 'PATCH', headers: A, body: JSON.stringify({ contactEmail: CONTATO.email, contactWebsite: 'https://podefazer.com.br', defaultLanguage: 'pt-BR' }) });
  if (!r.ok) throw new Error((await r.json()).error?.message);
  r = await fetch(`${api}/edits/${e.id}:commit`, { method: 'POST', headers: A });
  if (!r.ok) throw new Error((await r.json()).error?.message);
});
