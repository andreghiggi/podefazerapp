// Envia textos, ícone, destaque e capturas para a Google Play e deixa a versão em PRODUÇÃO como RASCUNHO (não publica).
// Uso: node enviar_play.mjs <chave-da-conta-de-servico.json> [versionCode]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const LOJA = path.join(aqui, '..', '..', '..', 'loja');
const T = JSON.parse(fs.readFileSync(path.join(LOJA, 'textos.json'), 'utf8'));
const key = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const versao = process.argv[3];
const pkg = 'br.com.podefazer.app';
const b64 = (b) => Buffer.from(b).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const claim = b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 }));
const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key, 'base64url');
const tok = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) }).then((r) => r.json()));
const A = { Authorization: `Bearer ${tok.access_token}` };
const J = { ...A, 'Content-Type': 'application/json' };
const api = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}`;
const up = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${pkg}`;

async function edicao(nome, trabalho) {
  const e = await (await fetch(`${api}/edits`, { method: 'POST', headers: J, body: '{}' })).json();
  const chama = async (etapa, url, opc) => {
    const r = await fetch(url, opc);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${etapa}: ${r.status} ${j?.error?.message ?? ''}`);
    return j;
  };
  try {
    await trabalho(`${api}/edits/${e.id}`, `${up}/edits/${e.id}`, chama);
    let r = await fetch(`${api}/edits/${e.id}:commit`, { method: 'POST', headers: A });
    let j = await r.json();
    if (!r.ok && /changesNotSentForReview/i.test(JSON.stringify(j))) {
      r = await fetch(`${api}/edits/${e.id}:commit?changesNotSentForReview=true`, { method: 'POST', headers: A });
      j = await r.json();
    }
    if (!r.ok) throw new Error(`confirmação: ${r.status} ${j?.error?.message}`);
    console.log('ok  ', nome);
  } catch (err) {
    await fetch(`${api}/edits/${e.id}`, { method: 'DELETE', headers: A });
    console.log('FALHOU', nome, '->', err.message);
  }
}

await edicao('ficha da loja', async (E, U, chama) => {
  const L = `${E}/listings/pt-BR`;
  await chama('textos', L, { method: 'PUT', headers: J, body: JSON.stringify({ language: 'pt-BR', title: T.titulo, shortDescription: T.curta_google, fullDescription: T.completa }) });
  const grupos = {
    icon: [path.join(LOJA, 'icone-512.png')],
    featureGraphic: [path.join(LOJA, 'destaque-1024x500.png')],
    phoneScreenshots: fs.readdirSync(path.join(LOJA, 'android')).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(LOJA, 'android', f)),
  };
  for (const [tipo, arquivos] of Object.entries(grupos)) {
    await chama(`limpar ${tipo}`, `${L}/${tipo}`, { method: 'DELETE', headers: A });
    for (const f of arquivos) await chama(path.basename(f), `${U}/listings/pt-BR/${tipo}?uploadType=media`, { method: 'POST', headers: { ...A, 'Content-Type': 'image/png' }, body: fs.readFileSync(f) });
    console.log('     ', tipo, arquivos.length);
  }
});

if (versao) {
  await edicao(`versão ${versao} em produção (rascunho)`, async (E, U, chama) => {
    await chama('faixa de produção', `${E}/tracks/production`, { method: 'PUT', headers: J, body: JSON.stringify({ track: 'production', releases: [{ name: `v${versao}`, versionCodes: [versao], status: 'draft', releaseNotes: [{ language: 'pt-BR', text: 'Primeira versão do Pode Fazer.' }] }] }) });
  });
}
