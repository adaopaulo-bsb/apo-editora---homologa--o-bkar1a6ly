# Conversão nativa — homologação, 17/12/2026

Teste executado no Skip Cloud independente, build 0.0.26, às 22:45:55 (Brasília), com dados sintéticos e IA simulada. Os arquivos foram gerados localmente, validados por python-docx/pdftotext e persistidos na coleção real `arquivos`, sem depender do seletor de arquivos. O texto de referência possui 16.004 palavras, inclui marcador no final, e ultrapassa 60.000 caracteres.

| Formato | Obra            | Arquivo         | Caracteres retornados | Palavras | Marcador final | Laudas brutas (1.800 caracteres) |
| ------- | --------------- | --------------- | --------------------: | -------: | -------------- | -------------------------------: |
| DOCX    | ornp5pqv6fs7fpf | 83l9xucfxivsjux |                81.028 |   16.004 | presente       |                               46 |
| PDF     | me8z9y67b2kh8uq | u7svavmsrrlwka5 |                80.049 |   16.004 | presente       |                               45 |

Evidência: logs `APO_HML_CONVERSAO`, status `conversao:ok`, marcador `true` para ambos. PR 7 e workflow 50203615972. A variação de contagem de caracteres entre formatos decorre da representação textual retornada pelo conversor; não equivale a palavras ausentes. Recomenda-se validar a política editorial para normalizar espaços/quebras antes de precificar. Nenhuma mudança de critério de precificação nesta operação.

O gatilho gerou os jobs reais: DOCX 3bdjeu37s2ccrgn e PDF 7hpj2nv7pfhrzve. Conferir métricas gravadas e conclusão dos jobs separadamente. A produção e os arquivos reais não foram tocados. A rotina de teste temporária foi removida nesta PR; os registros fictícios e o marcador ficam como evidência.

Limitação: persistência dos arquivos feita no backend em vez do seletor de arquivos do navegador. O teste não demonstra upload interativo, PDF digitalizado sem camada textual nem OCR. Foi constatado que a coleção `raio_x` não contém campo `autor`, embora o hook `arquivos_raio_x` tente consultá-lo e silencie a falha; requer correção e teste específico de quota antes da produção.
