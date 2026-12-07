# Formato dos arquivos (versao_formato: 3)

A versão 3 acrescentou `expressao` nas camadas (olho/boca com versões em `expressoes/`), `alfinetes` nas poses e `animacoes`, `config_fala`, `config_piscada` no projeto.

A versão 2 acrescentou `fonte` (original da pose), `cortes` e `regiao`. Arquivos da versão 1 abrem normalmente.

## `.brincolar`
É um ZIP. Contém:

```
projeto.json
fontes/<pose>.png                          (original da pose sem fundo; nunca muda)
camadas/<pose>/<ordem>_<id_arquivo>.png   (cada camada no tamanho cheio, SEM os cortes aplicados)
```

## ZIP exportado (`<personagem>_recortes.zip`)
Tudo do `.brincolar` e mais:

```
pecas/<pose>/<id_arquivo>.png   (só o retângulo do desenho)
pecas.json
LEIA-ME.txt
```

Renomeando o ZIP exportado para `.brincolar`, ele abre de novo na ferramenta.

## `projeto.json`

```json
{
  "versao_formato": 1,
  "ferramenta": "recortador-brincolar-2d",
  "id": "capirella",
  "nome": "Capirella",
  "comentario": "texto livre do personagem",
  "poses": [
    {
      "id": "frente", "nome": "Frente", "largura": 1024, "altura": 1024, "comentario": "",
      "camadas": [
        {
          "id": "cam_...", "nome": "braço dir", "id_arquivo": "braco_dir",
          "arquivo": "camadas/frente/02_braco_dir.png",
          "visivel": true, "opacidade": 1, "travar_alfa": false,
          "tipo": "base | peca | desenho | importada | remendo",
          "pai_id": "cam_... ou null",
          "pivo": { "x": 668, "y": 505 },
          "comentario": "",
          "cortes": ["id_do_caminho"],
          "regiao": { "caminho_id": "id_do_caminho", "margem": 4 }
        }
      ],
      "fonte": "fontes/frente.png",
      "caminhos": [ { "id": "...", "nome": "braço dir", "fechado": true,
                      "nos": [ { "x": 0, "y": 0, "ex": 0, "ey": 0, "sx": 0, "sy": 0, "tipo": "canto|suave|simetrico" } ] } ]
    }
  ]
}
```

- `camadas`: índice 0 = fundo, último = frente (ordem de desenho).
- `cortes`: regiões que furam a camada ao desenhar/exportar (corte não destrutivo).
- `regiao`: de qual contorno a peça nasceu.
- `pai_id`: hierarquia (quem carrega quem), **independente** da ordem de desenho.
- Coordenadas em pixels, origem no canto superior esquerdo. Esquerdo/direito = **de quem olha**.
- Nós Bézier: `ex/ey` = alça de entrada, `sx/sy` = alça de saída, em coordenadas absolutas.

## `pecas.json`

```json
{
  "versao_formato": 1,
  "personagem": "capirella",
  "poses": {
    "frente": [
      { "id": "braco_dir", "nome": "braço dir", "arquivo": "pecas/frente/braco_dir.png", "ordem": 2,
        "x": 621, "y": 457, "largura": 142, "altura": 323,
        "pai": "base", "pivo": { "x": 668, "y": 505 }, "pivo_local": { "x": 47, "y": 48 }, "comentario": "" }
    ]
  }
}
```

As imagens em `pecas/` já saem com os cortes aplicados. `pivo_local` é o pivô relativo ao canto da imagem da peça (útil para montar no Three.js).

## Pacote para animação (`<personagem>_animacao.zip`)

```
personagem.json        dados para o tocador (Three.js)
descricao.md           resumo legível: hierarquia, alfinetes, animações pedidas
web/atlas_<pose>.webp  atlas leve (navegador)
desktop/atlas_<pose>.png  atlas sem perda (desktop)
previas/<pose>.png     pose montada, para referência
rabiscos/*.png         rabiscos por cima da pose
<personagem>.brincolar projeto completo (opcional)
```

`personagem.json` (versao_formato 1):

```json
{
  "tipo": "brincolar-cutout-2d", "id": "capirella", "escala": 1,
  "poses": {
    "frente": {
      "largura": 1024, "altura": 1024,
      "atlas": { "web": "web/atlas_frente.webp", "desktop": "desktop/atlas_frente.png", "largura": 1024, "altura": 2048 },
      "pecas": [
        { "id": "braco_dir", "nome": "braço dir", "ordem": 3, "pai": "base", "pivo": { "x": 668, "y": 505 },
          "atlas": { "x": 2, "y": 2, "l": 142, "a": 323 }, "x": 621, "y": 457, "l": 142, "a": 323, "comentario": "" },
        { "id": "olho_esq", "pai": "base", "pivo": { "x": 395, "y": 348 },
          "expressao": { "slot": "olho_esq", "padrao": "normal",
            "versoes": { "normal": { "atlas": { "x": 0, "y": 0, "l": 40, "a": 60 }, "x": 375, "y": 318, "l": 40, "a": 60 }, "feliz": { } } } }
      ],
      "alfinetes": [ { "n": 1, "x": 500, "y": 150, "texto": "A franja balança quando ela pula." } ]
    }
  },
  "fala": { "sensibilidade": 1.6, "trocaMs": 110, "achatamento": 0.25, "silencio": 0.08, "usarGrito": true, "limiarGrito": 0.85 },
  "piscada": { "modo": "achatar", "duracaoMs": 220, "intervaloMin": 2, "intervaloMax": 5 },
  "animacoes": [ { "id": "idle", "nome": "idle", "duracao": 2, "poses": ["frente", "lado", "costa"], "comentario": "…", "rabiscos": [] } ]
}
```

- `ordem`: ordem de desenho (maior = mais à frente). `pai`: hierarquia. `x, y`: canto do desenho na pose; `atlas`: onde está no atlas.
- Olho/boca: cada versão tem seu próprio quadro; o jogo troca qual quadro mostra.
