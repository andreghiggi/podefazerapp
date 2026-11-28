// Fluxo completo de um usuario novo, no app (web) e no prototipo: numeracao no 1, mensagem do topo,
// excluir item so com o orcamento em andamento, e os dados continuando depois de recarregar.
// Uso: node scripts/e2e/regras.mjs <pasta-das-capturas> [url-do-app] [url-do-prototipo]
import { mkdirSync } from 'node:fs';
import { abrir } from './cdp.mjs';

const OUT = process.argv[2];
const ALVOS = [
  ['app', process.argv[3] || 'http://localhost:8765/'],
  ['prototipo', process.argv[4] || 'http://localhost:8766/app/index.html'],
];
mkdirSync(OUT, { recursive: true });

let ok = 0;
const falhas = [];
let porta = 9340;

for (const [nome, url] of ALVOS) {
  console.log('== ' + nome);
  const p = await abrir(url, OUT + '/perfil-' + nome, porta++);
  const tem = (t) => p.ev(`document.body.innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(t)})`);
  const conf = (n, c) => {
    if (c) { ok++; console.log('  ok  ' + n); } else { falhas.push(nome + ': ' + n); console.log('  FALHOU  ' + n); }
  };
  const foto = (n) => p.shot(`${OUT}/${nome}-${n}.png`);
  try {
    conf('usuário novo cai no cadastro, sem orçamento', await tem('Qual é o seu serviço?'));
    await p.clicar('Começar');
    conf('cadastro vazio não passa', await tem('Qual é o seu serviço?'));
    await p.clicar('Eletricista');
    if (nome === 'app') {
      await p.digitar('Seu nome ou da empresa', 'João Teste');
      await p.digitar('Telefone', '54999990000');
    } else {
      await p.digitar('p-nome', 'João Teste');
      await p.digitar('p-tel', '54999990000');
    }
    await p.clicar('Começar'); await p.sleep(600);
    conf('entra sem nenhum orçamento', await tem('Nenhum orçamento aqui ainda'));
    conf('mensagem de dados só no celular', await tem('Seus dados ficam salvos somente neste celular.'));
    await foto('1-inicio');

    await p.clicar('Novo orçamento'); await p.sleep(500);
    conf('primeiro orçamento é o Nº 0001', await tem('Nº 0001'));
    await p.clicar('Gerar orçamento');
    conf('não gera vazio', await tem('pelo menos um serviço'));
    await p.digitar(nome === 'app' ? 'Cliente' : 'Nome do cliente', 'Maria');
    const abrirFolha = nome === 'app' ? 'Adicionar da minha lista' : 'Adicionar serviço';
    await p.clicar(abrirFolha); await p.sleep(600);
    await p.clicar('Adicionar Troca de tomada');
    await p.clicar('Adicionar Instalação de chuveiro');
    await p.clicar('Pronto · 2 serviços'); await p.sleep(500);
    await p.digitar('Nome do material', 'Fita isolante');
    await p.digitar('Preço unitário', '10');
    await p.clicar('Adicionar material');
    conf('editor tem 3 itens', (await tem('Troca de tomada')) && (await tem('Instalação de chuveiro')) && (await tem('Fita isolante')));
    await p.clicar('Excluir Fita isolante');
    conf('na edição de orçamento novo dá para excluir', !(await p.existe('Excluir Fita isolante')));
    await p.digitar('Nome do material', 'Disjuntor');
    await p.digitar('Preço unitário', '38,50');
    await p.clicar('Adicionar material');
    await p.tirarFoco();
    await p.clicar('Gerar orçamento'); await p.sleep(800);
    conf('orçamento pronto', await tem('Orçamento pronto!'));
    conf('total com os 3 itens: R$ 203,50', await tem('R$ 203,50'));
    await foto('2-pronto');

    // em andamento: exclui pela tela do orçamento
    await p.clicar('Excluir item Disjuntor');
    conf('pede confirmação', await tem('Excluir este item?'));
    await p.clicar('Voltar');
    conf('Voltar não exclui', await p.existe('Excluir item Disjuntor'));
    await p.clicar('Excluir item Disjuntor');
    await p.clicar('Excluir', 1); await p.sleep(500);
    conf('item excluído e total recalculado', !(await p.existe('Excluir item Disjuntor')) && (await tem('R$ 165,00')));
    await p.clicar('Excluir item Troca de tomada'); await p.clicar('Excluir', 1); await p.sleep(500);
    await p.clicar('Excluir item Instalação de chuveiro'); await p.sleep(300);
    conf('último serviço não sai e avisa', (await tem('único serviço')) && (await p.existe('Excluir item Instalação de chuveiro')));
    await foto('3-ultimo');
    await p.sleep(3500);

    for (const [botao, rotulo] of [['Aprovado', 'aprovado'], ['Recusado', 'recusado']]) {
      await p.clicar(botao); await p.sleep(3200);
      await p.clicar('Excluir item Instalação de chuveiro'); await p.sleep(300);
      conf(rotulo + ': não exclui e avisa', (await tem(`Orçamento ${rotulo}: não dá para excluir item`)) && (await p.existe('Excluir item Instalação de chuveiro')) && !(await tem('Excluir este item?')));
      await foto('4-' + rotulo);
      await p.sleep(3200);
      await p.clicar('Editar'); await p.sleep(500);
      conf(rotulo + ': edição mostra o motivo', await tem('os itens dele não podem ser excluídos'));
      await p.clicar('Excluir Instalação de chuveiro'); await p.sleep(300);
      conf(rotulo + ': lixeira da edição não exclui', await p.existe('Excluir Instalação de chuveiro'));
      await p.sleep(3200);
      await p.clicar(abrirFolha); await p.sleep(600);
      await p.clicar('Tirar um'); await p.sleep(300);
      conf(rotulo + ': zerar pela lista também não exclui', (await tem('1 no orçamento')) && (await tem('não dá para excluir item')));
      await foto('5-' + rotulo + '-lista');
      await p.clicar('Pronto · 1 serviço'); await p.sleep(500);
      await p.clicar('Voltar'); await p.sleep(500);
    }

    await p.clicar('Esperando'); await p.sleep(3200);
    await p.clicar('Duplicar'); await p.sleep(500);
    conf('segundo orçamento é o Nº 0002', await tem('Nº 0002'));
    await p.clicar('Voltar'); await p.sleep(500);

    await p.send('Page.reload'); await p.sleep(3500);
    conf('depois de fechar e abrir os dados continuam', (await tem('Maria')) && (await tem('R$ 120,00')));
    await foto('6-recarregado');

    await p.clicar('Perfil'); await p.sleep(400);
    await p.clicar('Apagar tudo'); await p.sleep(400);
    await p.clicar('Apagar tudo', 1); await p.sleep(800);
    conf('apagar tudo volta ao cadastro', await tem('Qual é o seu serviço?'));
    await p.clicar('Pintor');
    if (nome === 'app') {
      await p.digitar('Seu nome ou da empresa', 'Ana', true);
      await p.digitar('Telefone', '54988880000', true);
    }
    await p.clicar('Começar'); await p.sleep(600);
    await p.clicar('Novo orçamento'); await p.sleep(500);
    conf('depois de apagar tudo volta ao Nº 0001', await tem('Nº 0001'));
  } catch (e) {
    falhas.push(nome + ': parou em ' + e.message);
    console.log('  ERRO NO FLUXO:', e.message);
    await foto('erro');
  }
  conf('sem erro de JavaScript', p.erros.length === 0);
  if (p.erros.length) console.log(p.erros.slice(0, 5));
  p.fechar();
}
console.log(`\nREGRAS: ${ok} ok, ${falhas.length} falhas`);
falhas.forEach((f) => console.log(' - ' + f));
process.exit(falhas.length ? 1 : 0);
