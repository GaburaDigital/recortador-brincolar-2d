# Recortador Brincolar 2D

**Abrir:** https://SEU-USUARIO.github.io/recortador-brincolar-2d/

Ferramenta no navegador para preparar personagens para **animação cutout 2D** (jogos web e desktop com Three.js).
Funciona offline depois da primeira visita (pode instalar como app pelo ícone de instalação do Chrome).

## O que já faz (Fases 1 e 2)

- **Importar as 3 poses** (frente, lado, costas) de uma vez. A pose é adivinhada pelo nome do arquivo (`_FRENTE`, `_LADO`, `_COSTA`).
- **Remoção do fundo branco com comparação**: original × automático lado a lado, com tolerância, suavização da borda,
  limpeza de sujeira, zoom e fundo de prévia (xadrez, preto, magenta…) para caçar franjas brancas.
  Só apaga o branco ligado à borda, então brancos internos (jaleco, brilho do olho) ficam.
- **Padronizar tamanho**: todas as poses com a mesma altura e o mesmo "chão".
- **Caneta Bézier estilo Inkscape**: nó reto (clique), curvo (clique e arraste), fechar no 1º nó, editar nós e alças,
  arrastar a linha para entortar, inserir/apagar nós, nó canto/suave/simétrico, arredondar, deixar reto, segmento reto/curvo,
  caminho → seleção (substituir, somar, tirar, cruzar).
- **✂ Nova peça (botão laranja, Ctrl+R)**: assistente em 2 passos numa faixa acima da tela — contornar, depois nome/pai/corte.
  Os pixels vêm do **original da pose**, que fica guardado para sempre.
- **Corte não destrutivo**: o corpo não é apagado, só "furado" pela região. No painel **Peça** dá para desmarcar
  "cortar de base" e o pedaço volta. Mexer no contorno muda o corte na hora; "Recortar de novo do original" refaz a peça.
  O buraco pode ficar vazio (padrão), ganhar uma camada de remendo para pintar ou um remendo automático (rascunho).
- **Pincel Restaurar (Y)**: pinta com os pixels do original em qualquer camada (devolve pedaços apagados ou completa uma peça).
  Também: Camada → "Trazer o original para a seleção" e "Nova camada com o original da pose".
- **Desenho estilo GIMP**: pincel com pressão da mesa (curva, mínimo, estabilizador, teste de pressão, predefinições),
  lápis, borracha, balde, conta-gotas, mover, transformar (escala/giro/espelho), seleções retângulo/elipse/laço/varinha/por cor,
  travar transparência, opacidade, copiar/colar como camada (inclusive entre poses).
- **Mesclar**: "Mesclar para baixo" cola a camada na de baixo da lista; "No pai" cola na peça-pai (ex.: um pedaço da
  bochecha na cabeça), esteja onde estiver na lista. Olhos e boca (5 versões) nunca recebem nem viram mescla:
  se a camada de baixo for um olho ou a boca, a ferramenta oferece colar no pai. A colagem sobrevive aos cortes da peça.
- **Reaproveitar peças**: "Duplicar para trás" (perna/braço escondido) já escurecido e deslocado; espelhar camada; espelhar a pose inteira.
- **Hierarquia pai/filho independente da ordem de desenho**, pivôs e **prévia do rig** (girar peças, balançar tudo).
- **Comentários** no personagem, na pose e em cada peça.
- **Salvar `.brincolar`** (leva o projeto para outro computador), **exportar ZIP** com camadas, peças recortadas e `pecas.json`,
  desfazer de 20 passos e **salvamento automático a cada 2 minutos** no navegador.

Atalhos: **F1** dentro da ferramenta.

- **Duplicar membro (Membro trás…)**: marque a peça e os filhos vêm junto (braço → antebraço → mão); as cópias mantêm a hierarquia,
  ficam atrás do corpo e a ferramenta Mover leva o membro inteiro.
- **Rosto (aba Rosto)**: olho esquerdo, olho direito e boca, cada um com 5 versões (olhos: normal, feliz, confuso, derrotado, afetado;
  boca: normal, fechada, falando 1, falando 2, grito). Desenhe em cada versão ou importe um PNG. Teste de piscada (achatar ou pálpebra,
  automática) e teste de fala (simulada, arquivo de áudio ou `.curva.json` do Estúdio de Dublagem), com sensibilidade, troca e achatamento.
- **Alfinetes (K)** numerados com comentário num ponto do desenho.
- **🎬 Animações**: lista por personagem (idle, comemorar, errar, andar + as suas), duração, poses, descrição detalhada e rabiscos por cima da pose.
- **🎬 Exportar para animação (Shift+Ctrl+E)**: ZIP com atlas por pose (WebP para web, PNG para desktop), `personagem.json`,
  `descricao.md`, prévias, rabiscos e o `.brincolar`. É este arquivo que vai para gerar a página de prévia das animações.

- **👁 Ver limpo (V)**: só o desenho, sem regiões, pivôs, alfinetes e seleção; o zoom continua funcionando e **B** troca o fundo
  (xadrez, branco, cinza, preto, magenta) para achar manchas e franjas.

Tamanho de letras, ícones e pontos da caneta: **Ver → Tamanho da interface** (100% a 150%).

## Rodar no computador

```bash
npm install
npm run dev        # abre em http://localhost:5173/recortador-brincolar-2d/
npm run build      # gera a pasta dist/
```

## Testes automáticos (Chrome sem tela)

Os testes ligam e desligam o próprio servidor. As imagens dos personagens **não ficam no repositório**: passe a pasta.

```bash
npm run build
pip install playwright && python3 -m playwright install chromium
python3 testes/rodar_todos.py ~/caminho/PERSONAGENS CAPIRELLA
```

## Publicar

Settings → Pages → Source: **GitHub Actions**. Cada push na `main` publica sozinho (aba Actions).

## Formato dos arquivos

Veja [docs/FORMATO.md](docs/FORMATO.md).

## Licença

A definir. Personagens e artes da Brincolar Games **não** fazem parte deste repositório.
