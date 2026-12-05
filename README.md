# Recortador Brincolar 2D

**Abrir:** https://GaburaDigital.github.io/recortador-brincolar-2d/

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
- **Região → peça**: recorta ou copia, com sobreposição nas juntas e duas opções para o buraco no corpo
  (rascunho automático ou deixar selecionado para pintar à mão).
- **Desenho estilo GIMP**: pincel com pressão da mesa (curva, mínimo, estabilizador, teste de pressão, predefinições),
  lápis, borracha, balde, conta-gotas, mover, transformar (escala/giro/espelho), seleções retângulo/elipse/laço/varinha/por cor,
  travar transparência, opacidade, copiar/colar como camada (inclusive entre poses).
- **Reaproveitar peças**: "Duplicar para trás" (perna/braço escondido) já escurecido e deslocado; espelhar camada; espelhar a pose inteira.
- **Hierarquia pai/filho independente da ordem de desenho**, pivôs e **prévia do rig** (girar peças, balançar tudo).
- **Comentários** no personagem, na pose e em cada peça.
- **Salvar `.brincolar`** (leva o projeto para outro computador), **exportar ZIP** com camadas, peças recortadas e `pecas.json`,
  desfazer de 20 passos e **salvamento automático a cada 2 minutos** no navegador.

Atalhos: **F1** dentro da ferramenta.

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


## Formato dos arquivos

Veja [docs/FORMATO.md](docs/FORMATO.md).

## Licença

A definir. Personagens e artes da Brincolar Games **não** fazem parte deste repositório.
