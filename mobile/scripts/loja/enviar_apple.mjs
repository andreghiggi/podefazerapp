// Preenche a ficha na App Store (textos, categorias, classificação, capturas) e libera o TestFlight interno.
// Não envia para revisão. Uso: node enviar_apple.mjs <AuthKey.p8> <KeyID> <IssuerID>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [p8, kid, iss] = process.argv.slice(2);
const aqui = path.dirname(fileURLToPath(import.meta.url));
const LOJA = path.join(aqui, '..', '..', '..', 'loja');
const T = JSON.parse(fs.readFileSync(path.join(LOJA, 'textos.json'), 'utf8'));
const APP = '6841126081';
const SITE = 'https://podefazer.com.br/';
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
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${r.status} ${j.errors?.map((e) => `${e.detail || e.title} ${e.source?.pointer ?? ''}`).join(' | ') ?? ''}`);
  return j;
}
const tenta = async (nome, f) => { try { await f(); console.log('  ok  ', nome); } catch (e) { console.log('  FALHOU', nome, '->', e.message.slice(0, 400)); } };

const infos = (await asc(`/apps/${APP}/appInfos`)).data;
const info = infos[0];
await tenta('categorias (Negócios e Produtividade)', () => asc(`/appInfos/${info.id}`, 'PATCH', { type: 'appInfos', id: info.id, relationships: { primaryCategory: { data: { type: 'appCategories', id: 'BUSINESS' } }, secondaryCategory: { data: { type: 'appCategories', id: 'PRODUCTIVITY' } } } }));
for (const l of (await asc(`/appInfos/${info.id}/appInfoLocalizations`)).data.filter((x) => x.attributes.locale === 'pt-BR')) {
  await tenta('subtítulo e endereço de privacidade', () => asc(`/appInfoLocalizations/${l.id}`, 'PATCH', { type: 'appInfoLocalizations', id: l.id, attributes: { subtitle: T.subtitulo_apple, privacyPolicyUrl: `${SITE}privacidade/` } }));
}
await tenta('conteúdo de terceiros: não', () => asc(`/apps/${APP}`, 'PATCH', { type: 'apps', id: APP, attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' } }));

const versao = (await asc(`/apps/${APP}/appStoreVersions?filter[platform]=IOS`)).data[0];
for (const l of (await asc(`/appStoreVersions/${versao.id}/appStoreVersionLocalizations`)).data.filter((x) => x.attributes.locale === 'pt-BR')) {
  await tenta(`descrição, palavras-chave e promoção (versão ${versao.attributes.versionString})`, () => asc(`/appStoreVersionLocalizations/${l.id}`, 'PATCH', { type: 'appStoreVersionLocalizations', id: l.id, attributes: { description: T.completa, keywords: T.palavras_chave_apple, promotionalText: T.promocional_apple, supportUrl: SITE, marketingUrl: SITE } }));
  await tenta('capturas do iPhone', async () => {
    const conjuntos = (await asc(`/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
    let set = conjuntos.find((s) => s.attributes.screenshotDisplayType === 'APP_IPHONE_67');
    set ??= (await asc('/appScreenshotSets', 'POST', { type: 'appScreenshotSets', attributes: { screenshotDisplayType: 'APP_IPHONE_67' }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: l.id } } } })).data;
    for (const velha of (await asc(`/appScreenshotSets/${set.id}/appScreenshots`)).data) await asc(`/appScreenshots/${velha.id}`, 'DELETE');
    for (const nome of fs.readdirSync(path.join(LOJA, 'ios')).filter((f) => f.endsWith('.png')).sort()) {
      const buf = fs.readFileSync(path.join(LOJA, 'ios', nome));
      const shot = (await asc('/appScreenshots', 'POST', { type: 'appScreenshots', attributes: { fileName: nome, fileSize: buf.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } })).data;
      for (const op of shot.attributes.uploadOperations) {
        const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
        if (!r.ok) throw new Error(`envio de ${nome}: ${r.status}`);
      }
      await asc(`/appScreenshots/${shot.id}`, 'PATCH', { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } });
      console.log('        enviada', nome);
    }
  });
}

await tenta('texto "o que testar" do TestFlight', async () => {
  const descricao = 'Crie o seu perfil, monte um orçamento com serviços e materiais, envie pelo WhatsApp e em PDF, mude a situação e feche e abra o app para conferir que tudo continua salvo.';
  const beta = (await asc(`/apps/${APP}/betaAppLocalizations`)).data.find((x) => x.attributes.locale === 'pt-BR');
  await (beta
    ? asc(`/betaAppLocalizations/${beta.id}`, 'PATCH', { type: 'betaAppLocalizations', id: beta.id, attributes: { description: descricao } })
    : asc('/betaAppLocalizations', 'POST', { type: 'betaAppLocalizations', attributes: { locale: 'pt-BR', description: descricao }, relationships: { app: { data: { type: 'apps', id: APP } } } }));
});
await tenta('grupo interno do TestFlight com o titular', async () => {
  const titular = (await asc('/users?limit=50')).data.find((u) => u.attributes.roles.includes('ACCOUNT_HOLDER'));
  let g = (await asc(`/betaGroups?filter[app]=${APP}`)).data.find((x) => x.attributes.isInternalGroup);
  g ??= (await asc('/betaGroups', 'POST', { type: 'betaGroups', attributes: { name: 'Equipe Pode Fazer', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: { data: { type: 'apps', id: APP } } } })).data;
  if (!(await asc(`/betaGroups/${g.id}/betaTesters`)).data.length) {
    await asc('/betaTesters', 'POST', { type: 'betaTesters', attributes: { email: titular.attributes.username, firstName: titular.attributes.firstName, lastName: titular.attributes.lastName }, relationships: { betaGroups: { data: [{ type: 'betaGroups', id: g.id }] } } });
  }
});
