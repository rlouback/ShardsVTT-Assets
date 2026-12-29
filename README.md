# ShardsVTT Assets

Tokens, tiles e mapas para mestres do ShardsVTT. As artes deste repositório são geradas com IA.

## Estrutura

```
assets/
  tokens/<sistema>/<categoria>/<nome>.webp
  tiles/<categoria>/<nome>.webp
  maps/<categoria>/<nome>_<largura>x<altura>.webp
thumbs/         miniaturas, geradas pelo script
catalog.json    índice lido pelo ShardsVTT, gerado pelo script
```

## Adicionar um asset

1. Coloque a imagem na pasta do tipo, por exemplo `assets/tokens/dnd/Anões/Anão_F01_Guerreira.webp`.
   - Os sistemas de tokens são `cthulhu`, `cyberpunk` e `dnd`. Um sistema novo precisa entrar em `SYSTEMS`, em `scripts/build-catalog.js`.
   - O nome do arquivo e o da pasta aparecem no ShardsVTT, com `_` no lugar de espaço. Use letras (com ou sem acento), números, espaços, hífens e `_`.
   - Mapas terminam com o tamanho em células, que alinha o grid da cena: `assets/maps/Tavernas_e_Estalagens/Taverna_Cidade_Dia_32x18.webp`.
   - Só WebP é aceito. O GitHub recusa arquivos acima de 100 MB.
2. Rode `npm install` (só na primeira vez) e `npm run build`.
3. Faça commit da imagem junto com `thumbs/` e `catalog.json`.

Não renomeie, mova nem apague arquivos já publicados: o caminho é o `id` do asset, e instalações existentes dependem dele.

## Catálogo

Endereço: `https://raw.githubusercontent.com/rlouback/ShardsVTT-Assets/main/catalog.json`

`file` e `thumb` são relativos à raiz do repositório. `version` só muda se o formato do catálogo mudar.

## Licença

[CC0 1.0](LICENSE): use, modifique e redistribua livremente, inclusive em projetos comerciais, sem precisar dar crédito.
