// Telas para as lojas, tiradas do próprio app (versão web) com dados de exemplo.
// Uso: node scripts/loja/capturas.mjs <pasta-saida> [url-do-app]
import { mkdirSync } from 'node:fs';
import { abrir } from '../e2e/cdp.mjs';

const OUT = process.argv[2];
const URL_APP = process.argv[3] || 'http://localhost:8765/';
const TAMANHOS = { ios: [430, 760, 3], android: [360, 640, 3] };
let porta = 9370;

for (const [loja, [width, height, deviceScaleFactor]] of Object.entries(TAMANHOS)) {
  mkdirSync(`${OUT}/${loja}`, { recursive: true });
  const p = await abrir(URL_APP, `${OUT}/perfil-${loja}`, porta++);
  const foto = async (n) => { await p.tirarFoco(); await p.sleep(3200); await p.shot(`${OUT}/${loja}/${n}.png`); };
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: true });
  await p.send('Page.reload'); await p.sleep(3500);
  await p.sleep(800);
  await p.clicar('Eletricista');
  await p.digitar('Seu nome ou da empresa', 'Carlos Silva');
  await p.digitar('Telefone', '(54) 99999-0000');
  await p.clicar('Começar'); await p.sleep(600);

  const novo = async (cliente, servicos, material) => {
    await p.clicar('Novo orçamento'); await p.sleep(500);
    await p.digitar('Cliente', cliente);
    await p.clicar('Adicionar da minha lista'); await p.sleep(600);
    for (const s of servicos) await p.clicar('Adicionar ' + s);
    await p.clicar('Pronto · ' + servicos.length + (servicos.length === 1 ? ' serviço' : ' serviços')); await p.sleep(500);
    if (material) {
      await p.digitar('Nome do material', material[0]);
      await p.digitar('Preço unitário', material[1]);
      await p.clicar('Adicionar material');
    }
  };

  await novo('Ana Paula Ferreira', ['Instalação de chuveiro', 'Troca de tomada'], ['Disjuntor 32 A', '38,50']);
  await p.ev('window.scrollTo(0,0); document.querySelectorAll("*").forEach(e => { if (e.scrollTop) e.scrollTop = 0; })');
  await foto('2-montar');
  await p.clicar('Adicionar da minha lista'); await p.sleep(700);
  await foto('3-lista');
  await p.clicar('Pronto · 2 serviços'); await p.sleep(500);
  await p.clicar('Gerar orçamento'); await p.sleep(900);
  await foto('4-pronto');
  // o documento como o cliente recebe
  await p.ev(`(() => { const e = [...document.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === 'Orçamento como o cliente recebe'); e.scrollIntoView({ block: 'start' }); })()`);
  await foto('5-documento');
  await p.clicar('Voltar ao início').catch(async () => p.clicar('Voltar')); await p.sleep(600);
  await novo('João Batista', ['Ventilador de teto'], null);
  await p.clicar('Gerar orçamento'); await p.sleep(900);
  await p.clicar('Aprovado'); await p.sleep(400);
  await p.clicar('Voltar ao início').catch(async () => p.clicar('Voltar')); await p.sleep(600);
  await foto('1-inicio');
  if (p.erros.length) console.log(p.erros.slice(0, 3));
  console.log(loja, 'ok');
  p.fechar();
}
process.exit(0);
