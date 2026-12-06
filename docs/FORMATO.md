# Formato dos arquivos (versao_formato: 2)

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
