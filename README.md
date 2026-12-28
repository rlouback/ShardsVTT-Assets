# ShardsVTT Assets

Tokens, tiles e fundos para mestres do ShardsVTT. As artes deste repositório são geradas com IA.

## Estrutura

```
assets/
  tokens/<categoria>/<nome>.webp
  tiles/<categoria>/<nome>.webp
  backgrounds/<categoria>/<nome>.webp
thumbs/         miniaturas, geradas pelo script
catalog.json    índice lido pelo ShardsVTT, gerado pelo script
```

## Adicionar um asset

1. Coloque a imagem em `assets/<tipo>/<categoria>/`, por exemplo `assets/tokens/mortos-vivos/esqueleto-arqueiro.webp`.
   - Use minúsculas, números e hífens, sem acentos. O nome exibido vem do nome do arquivo.
   - Prefira WebP. PNG e JPG também são aceitos. O GitHub recusa arquivos acima de 100 MB.
2. Rode `npm install` (só na primeira vez) e `npm run build`.
3. Faça commit da imagem junto com `thumbs/` e `catalog.json`.

Não renomeie, mova nem apague arquivos já publicados: o caminho é o `id` do asset, e instalações existentes dependem dele.

## Catálogo

Endereço: `https://raw.githubusercontent.com/rlouback/ShardsVTT-Assets/main/catalog.json`

`file` e `thumb` são relativos à raiz do repositório. `version` só muda se o formato do catálogo mudar.

## Licença

[CC0 1.0](LICENSE): use, modifique e redistribua livremente, inclusive em projetos comerciais, sem precisar dar crédito.
