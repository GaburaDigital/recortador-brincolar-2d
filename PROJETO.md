# PROJETO

- linha: brincolar
- nome: Recortador Brincolar 2D
- repositorio: recortador-brincolar-2d
- publico: equipe de arte/animação da Brincolar Games (uso interno)
- plataforma: web (navegador no PC Linux, com mesa digitalizadora)
- duracao: ferramenta de produção (sem duração)
- licenca_codigo: a definir (repositório público; nenhum personagem da Brincolar entra aqui)
- licenca_arte_marca: personagens e arte pertencem à Brincolar Games e ficam fora do repositório
- engine: ferramenta em TypeScript + Vite; destino das animações: Three.js
- perfil: brincolar

## Resumo
Ferramenta para preparar personagens para animação cutout 2D: importa as 3 poses (frente, lado, costas),
remove o fundo branco, recorta peças com caneta Bézier, monta a hierarquia pai/filho com pivôs,
permite desenhar e corrigir livremente (ferramentas no estilo GIMP) e exporta um ZIP para gerar as animações.

## Fases
1. ✅ Importação, remoção de fundo comparativa, caneta Bézier, camadas, ferramentas de desenho, salvar/abrir, autosalvamento.
2. ✅ Peças: região → camada com sobreposição, buraco (rascunho ou manual), duplicar para trás, espelhar pose, importar desenho, pai/filho, pivôs, prévia do rig.
3. ✅ Olhos (esq/dir, 5 versões) e boca (5 versões) nas poses de frente e lado; teste de piscada e de fala (simulada, áudio, curva do Estúdio de Dublagem).
4. ✅ Alfinetes de comentário, animações com descrição e rabiscos, exportação para animação (atlas WebP/PNG + personagem.json + descricao.md). Duplicar membro inteiro.
5. ⏳ Skill de animação: página de prévia em Three.js, sliders, aprovação e JSON de animação.
