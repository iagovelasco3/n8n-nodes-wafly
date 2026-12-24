# WooCommerce → n8n → Wafly: demonstração sintética

Para quem já usa WooCommerce e n8n/backend: veja como transformar um pedido em uma mensagem de teste, confira o JSON gerado e interprete o aceite sem confundi-lo com entrega. Exemplo preparado pela Wafly, com afiliação explícita.

[Baixar o JSON bruto do workflow 09](https://raw.githubusercontent.com/iagovelasco3/n8n-nodes-wafly/main/examples/templates/09-woocommerce-order-demo.json) · [Visualizar no GitHub](../09-woocommerce-order-demo.json). É um **replay sintético**, sem conexão com loja, não uma integração produtiva pronta. Requer n8n self-hosted com o community node `n8n-nodes-wafly` instalado. Compatibilidade com n8n Cloud não foi validada.

## Primeiro uso: prévia sem credenciais

1. Salve o **JSON bruto** do link acima como `09-woocommerce-order-demo.json`. No menu do workflow no n8n, use a importação de arquivo JSON (**Import from File** ou **Import JSON**, conforme a interface) e selecione esse arquivo; a página de visualização do GitHub é HTML. Use uma instância isolada e mantenha o workflow inativo. O único gatilho é manual; o node de envio começa desabilitado e não inclui referência a credencial.
2. Execute **Iniciar replay manual**. **Pedido sintético WooCommerce** reproduz somente campos de exemplo; nenhum pedido ou cliente foi consultado.
3. Confira **Prévia sem envio**: `result=PREVIEW_ONLY`, `syntheticReplay=true`, `phone=null`, `orderId=900009` e o texto gerado. O caminho não chama a Wafly. `billing.phone` é descartado.

## Como o envio seria configurado em staging

Para testar com um número próprio ou autorizado, configure uma credencial **Wafly API** no cofre do n8n: Base URL `https://wafly.com.br/api-bridge-whats`, Client Token da conta, Instance e Token da instância. Não inclua valores no JSON exportado.

Em **Configuração local de teste**, o destinatário deve ser um número próprio ou expressamente autorizado, em `testPhone` com DDI/DDD e apenas dígitos. `recipientIsOwnOrAuthorized=true` é uma declaração local do operador para esse teste, **não** um campo nativo do WooCommerce ou prova de consentimento do comprador. Para enviar o teste, também é necessário `allowSend=true`, selecionar a credencial e habilitar **Wafly — envio de teste**. Mantenha o início manual. A mensagem continua identificada como DEMO sintética.

O node usa `resource=message`, `operation=sendText`, `phone` e `message`. A requisição é `POST /instances/{instance}/token/{token}/send-text`, corpo `{phone,message}`; o mecanismo de credenciais injeta `Client-Token`.

`messageId` é o campo documentado de retorno (não `mensagemId`). Um ID válido, sem recusa explícita e sem prefixo `DUPLICATE_`, permite registrar aceite da API. Entrega e leitura ficam `UNKNOWN`: exigem evidência separada de status. HTTP 200 isolado, resposta sem ID, erro ou timeout não autorizam repetir. O workflow interrompe; confira o resultado/recibo antes de decidir uma ação manual. O workflow não configura retentativas. O helper de autenticação do n8n pode repetir uma requisição recusada com HTTP 401 uma vez; isso não equivale a entrega. Não há deduplicação durável neste exemplo.

## Entrada real necessária, ainda não validada

O [WooCommerce Trigger do n8n](https://docs.n8n.io/integrations/builtin/trigger-nodes/n8n-nodes-base.woocommercetrigger/) oferece `order.created`. Em staging futuro, ele substituiria o gatilho manual e o node de pedido sintético, ligando sua saída diretamente a **Configuração local de teste**. O corpo do pedido entra como `$json`, não como `$json.body` nessa saída do trigger. A configuração de teste permanece local; não aceite `test`/opt-in enviado dentro do pedido.

São necessários uma loja de staging e [credencial WooCommerce no n8n](https://docs.n8n.io/integrations/builtin/credentials/woocommerce/) com URL da loja, Consumer Key/Secret com Read/Write e permalinks diferentes de Plain. O trigger registra webhook; o n8n precisa ter URL HTTPS alcançável pela loja. Os [webhooks do WooCommerce](https://woocommerce.com/document/webhooks/) têm tópico, destino e estado configuráveis. Valide esse caminho em uma loja de staging antes de habilitar uma automação real. Consentimento de clientes, idempotência persistente e validação de webhook/produção não são fornecidos pelo replay. Um status operacional do pedido não comprova recebimento financeiro.

## Verificação reproduzível

Na raiz desta cópia do repositório:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

Os testes usam o build existente do node Wafly e de sua credencial, executam os Code nodes do JSON e fazem requisições HTTP reais em loopback, com dados/credenciais sintéticos. A injeção genérica da credencial é reproduzida por um adaptador de teste. A carga no modelo `Workflow` usa descritores mínimos para os nodes nativos: não comprova importação na UI, registro desses nodes ou execução no motor n8n. A execução nativa é verificada separadamente com `tests/runtime/run.py` em n8n 2.43.7: importação, prévia sem requisição, envio a um servidor HTTP local e erros HTTP 401/500. No 401, o helper fez duas requisições recusadas; no 500, uma. Timeout foi verificado somente no adaptador de teste, sem execução nativa. Isso não comprova uma loja real, WhatsApp ou n8n Cloud.

[Condições vigentes e elegibilidade da Wafly](https://wafly.com.br/?utm_source=github&utm_medium=template_index&utm_campaign=woocommerce_demo&utm_content=template_09_offer&template_id=n8n-09-woocommerce-demo). [Criar conta](https://wafly.com.br/signup?utm_source=github&utm_medium=template_index&utm_campaign=woocommerce_demo&utm_content=template_09_signup&template_id=n8n-09-woocommerce-demo). Identificador de atribuição: `n8n-09-woocommerce-demo`.
