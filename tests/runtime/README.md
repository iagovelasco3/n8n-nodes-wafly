# Homologação local do replay WooCommerce

O cenário `woo-response-lost` registra uma requisição sintética completa no
servidor HTTP local e fecha a conexão sem devolver a resposta. Ele exercita o
helper HTTP real do n8n e o caminho `stopWorkflow` do replay publicado. Não usa
loja, conta Wafly, WhatsApp ou credenciais pessoais.

Na raiz do repositório, com Docker e a imagem n8n 2.43.7 disponíveis:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm pack --ignore-scripts
python3 tests/runtime/run.py \
  --image docker.n8n.io/n8nio/n8n:2.43.7 \
  --tarball n8n-nodes-wafly-1.6.3.tgz \
  --out .runtime-woo-response-loss \
  --workflows woo-preview,woo-send,woo-error500,woo-response-lost
```

Use um diretório de saída novo. A rede Docker é interna; apenas os containers
temporários criados pelo runner são removidos ao terminar.

Critérios de aceitação:

- A prévia não faz HTTP.
- O aceite sintético faz uma requisição e mantém entrega/leitura `UNKNOWN`.
- HTTP 500 faz uma requisição.
- Resposta perdida faz exatamente uma requisição, encerra a execução com erro
  e não executa o interpretador de aceite nem o ramo de prévia. O runner trata
  somente esse erro de execução como esperado; qualquer requisição adicional
  ou aceite inferido reprova o cenário.

O n8n 2.43.7 pode sugerir repetir imediatamente após essa falha de conexão.
A nota adicionada ao node de envio orienta a conferir o recibo/status primeiro:
o resultado permanece `UNKNOWN`, pois o receptor pode ter recebido o pedido.

Este cenário cobre uma conexão interrompida após o recebimento local do corpo.
Não exercita expiração do temporizador HTTP, deduplicação durável, loja real,
WhatsApp, n8n Cloud, uso de cliente ou compra. Um corpo recebido pelo fixture
não é recibo de aceite da Wafly. A nota não altera o grafo, os bloqueios de envio
ou a interpretação de aceite do replay.
