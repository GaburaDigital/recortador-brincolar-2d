// Ponto de entrada: monta a interface, liga a tela às ferramentas e inicia o salvamento automático.

import './estilo.css';
import { estado, ouvir, poseAtiva, camadaAtiva } from './estado';
import { Visao } from './visao';
import { criarFerramentas } from './ferramentas/registro';
import { ctx, escolherFerramenta } from './contexto';
import { montarMenus, ligarAtalhos } from './interface/menus';
import { montarCaixaFerramentas, montarCores, montarAbasPoses, montarCamadas, montarAbasBaixo } from './interface/paineis';
import { montarOpcoes } from './interface/opcoes';
import { prepararAvisos, mostrarAviso } from './interface/avisos';
import { autoSalvar } from './arquivo';
import * as cmd from './interface/comandos';
import { el } from './interface/dialogos';
import { montarAssistente } from './interface/assistentePeca';
import { aplicarEscala } from './interface/menus';

// tamanho da interface guardado no navegador (padrão 115%)
aplicarEscala(Number(localStorage.getItem('rb2d_escala')) || estado.escalaUI);

const $ = (id: string) => document.getElementById(id)!;

prepararAvisos($('status-msg'));

const visao = new Visao($('area-tela'));
ctx.visao = visao;
ctx.ferramentas = criarFerramentas(() => visao);

montarMenus($('menu'));
montarCaixaFerramentas($('caixa-ferramentas'));
montarCores($('cores'));
montarAbasPoses($('abas-poses'));
montarCamadas($('painel-camadas'));
montarAbasBaixo($('abas-baixo'), $('corpo-baixo'));
escolherFerramenta('pincel');
montarOpcoes($('opcoes-ferramenta'));
ligarAtalhos();

// redesenhar a tela quando algo muda
for (const ev of ['documento', 'estrutura', 'pose', 'selecao', 'caminhos', 'rig', 'projeto'] as const) ouvir(ev, () => visao.pedirDesenho());

// barra de status
const stZoom = $('status-zoom'), stPos = $('status-pos'), stCam = $('status-camada');
visao.aoMudarZoom = () => (stZoom.textContent = `${Math.round(visao.zoom * 100)}%`);
visao.aoMoverMouse = (x, y) => (stPos.textContent = `${Math.floor(x)}, ${Math.floor(y)} px`);
const atualizarCamadaStatus = () => {
  const c = camadaAtiva();
  stCam.textContent = `${poseAtiva().nome} · ${c ? c.nome : 'sem camada'}`;
};
ouvir('estrutura', atualizarCamadaStatus); ouvir('pose', atualizarCamadaStatus);
atualizarCamadaStatus();

// mensagem de boas-vindas quando a pose está vazia
const dicaVazia = el('div', { class: 'dica-vazia' }, el('div', {},
  el('h3', { style: 'margin-top:0' }, 'Recortador Brincolar 2D'),
  el('p', {}, 'Comece importando as 3 poses do personagem (frente, lado e costas). Você pode escolher as três imagens de uma vez.'),
  el('p', {}, el('button', { class: 'principal', onclick: () => void cmd.importarPoses() }, 'Importar poses…'), ' ',
    el('button', { onclick: () => void cmd.abrirProjeto() }, 'Abrir .brincolar…')),
  el('p', { class: 'dica' }, 'F1 mostra os atalhos.')));
$('area-tela').append(dicaVazia);
montarAssistente($('faixa-assistente'));
const mostrarDica = () => (dicaVazia.style.display = poseAtiva().camadas.length ? 'none' : '');
ouvir('estrutura', mostrarDica); ouvir('pose', mostrarDica); ouvir('projeto', mostrarDica);
mostrarDica();

requestAnimationFrame(() => visao.ajustarNaTela());

// salvamento automático a cada 2 minutos (só se algo mudou)
let edicaoSalva = -1;
let contadorEdicoes = 0;
for (const ev of ['documento', 'estrutura', 'caminhos', 'projeto', 'pose'] as const) ouvir(ev, () => contadorEdicoes++);
setInterval(async () => {
  if (contadorEdicoes === edicaoSalva || !estado.projeto.poses.some(p => p.camadas.length)) return;
  try {
    await autoSalvar();
    edicaoSalva = contadorEdicoes;
    mostrarAviso(`Salvo automaticamente às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`);
  } catch (e) {
    console.warn('autosalvar falhou', e);
  }
}, 2 * 60 * 1000);

window.addEventListener('beforeunload', e => {
  if (estado.sujo) { e.preventDefault(); e.returnValue = ''; }
});

// oferece recuperar o último trabalho
setTimeout(() => void cmd.recuperarAutoSalvo(false), 400);

// funciona sem internet depois da primeira visita (só na versão publicada)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => undefined);
}

// acesso para testes automáticos (Playwright)
(window as unknown as Record<string, unknown>).__rb = { estado, ctx, cmd };
