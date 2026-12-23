const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const workflow = JSON.parse(fs.readFileSync(path.join(root, 'examples/templates/09-woocommerce-order-demo.json')));
const byId = id => workflow.nodes.find(node => node.id === id);
function code(id, items = []) {
  const result = vm.runInNewContext(`(function () { ${byId(id).parameters.jsCode}\n})()`, {
    $input: { all: () => structuredClone(items), first: () => structuredClone(items[0]) },
  }, { timeout: 1000 });
  return JSON.parse(JSON.stringify(result));
}
function prepared(overrides = {}, order = code('fixture')[0].json) {
  const configured = code('config', [{ json: order }]);
  Object.assign(configured[0].json.test, overrides);
  return code('prepare', configured)[0].json;
}

const { Wafly } = require('../dist/nodes/Wafly/Wafly.node');
const { WaflyApi } = require('../dist/credentials/WaflyApi.credentials');
const { Workflow } = require('n8n-workflow');

test('JSON, graph and n8n Workflow data model accept a manual inactive example', () => {
  assert.equal(workflow.active, false);
  const ids = new Set(workflow.nodes.map(n => n.id));
  const names = new Set(workflow.nodes.map(n => n.name));
  assert.equal(ids.size, workflow.nodes.length);
  assert.equal(names.size, workflow.nodes.length);
  for (const [from, outputs] of Object.entries(workflow.connections)) {
    assert(names.has(from));
    for (const edges of outputs.main) for (const edge of edges) {
      assert(names.has(edge.node));
      assert.equal(edge.type, 'main');
      assert.equal(edge.index, 0);
    }
  }
  assert.equal(workflow.nodes.filter(n => /Trigger$/.test(n.type)).length, 1);
  assert.equal(byId('manual').type, 'n8n-nodes-base.manualTrigger');
  assert.equal(byId('send').disabled, true);
  assert.equal(byId('send').retryOnFail, false);
  assert.equal(byId('send').onError, 'stopWorkflow');
  assert(workflow.nodes.every(n => !n.credentials && n.retryOnFail !== true));
  assert.deepEqual(workflow.pinData, {});
  const wafly = new Wafly();
  // Built-in descriptors here are placeholders for model loading only.
  // This does not validate the n8n built-in registry, UI import or execution engine.
  const model = new Workflow({
    id: 'SYNTHETIC_WORKFLOW_09', name: workflow.name, active: false,
    nodes: structuredClone(workflow.nodes), connections: structuredClone(workflow.connections), settings: structuredClone(workflow.settings),
    nodeTypes: { getByNameAndVersion(type) {
      return type === 'n8n-nodes-wafly.wafly' ? wafly : {
        description: { name: type, displayName: type, version: 1, properties: [], inputs: ['main'], outputs: ['main'] },
      };
    } },
  });
  assert.equal(model.getNode(byId('send').name).type, 'n8n-nodes-wafly.wafly');
  const resource = wafly.description.properties.find(p => p.name === 'resource');
  assert(resource.options.some(o => o.value === byId('send').parameters.resource));
  const operation = wafly.description.properties.find(p => p.name === 'operation' && p.displayOptions.show.resource.includes('message'));
  assert(operation.options.some(o => o.value === byId('send').parameters.operation));
});

test('default replay produces a preview, discards customer fields and makes no request', () => {
  const preview = prepared();
  assert.equal(preview.result, 'PREVIEW_ONLY');
  assert.equal(preview.syntheticReplay, true);
  assert.equal(preview.sendAllowed, false);
  assert.equal(preview.phone, null);
  assert.equal(preview.orderId, 900009);
  assert.match(preview.message, /pedido #900009/);
  assert.match(preview.message, /Sem confirmação de pagamento ou entrega/);
  assert.equal(preview.acceptedByApi, 'UNKNOWN');
  assert.equal(preview.delivered, 'UNKNOWN');
  assert(!JSON.stringify(preview).includes('5511000000000'));
  assert(!('order' in preview));
  assert(!('billing' in preview));
  assert.equal(byId('gate').parameters.conditions.options.typeValidation, 'strict');
  assert.equal(byId('gate').parameters.conditions.conditions[0].leftValue, '={{ $json.sendAllowed }}');
  const outputs = workflow.connections[byId('gate').name].main;
  assert.equal(outputs[0][0].node, byId('send').name);
  assert.equal(outputs[1][0].node, byId('preview').name);
});

test('buyer phone and payload opt-in cannot turn on sending; one item only', () => {
  const order = code('fixture')[0].json;
  Object.assign(order, { opt_in: true, test: { allowSend: true, recipientIsOwnOrAuthorized: true, testPhone: '5511999999999' } });
  assert.equal(prepared({}, order).sendAllowed, false);
  assert.throws(() => code('config', [{ json: order }, { json: order }]), /um pedido sintético/);
  assert.throws(() => code('prepare', []), /um pedido sintético/);
  assert.throws(() => prepared({ allowSend: 'true' }), /Configuração local inválida/);
});

test('authorized test uses only the separately configured recipient and validates order', () => {
  for (const override of [
    { allowSend: true },
    { allowSend: true, recipientIsOwnOrAuthorized: true, testPhone: '' },
    { allowSend: true, recipientIsOwnOrAuthorized: 'true', testPhone: '5511999999999' },
    { allowSend: true, recipientIsOwnOrAuthorized: true, testPhone: '+55 11 99999-9999' },
  ]) assert.throws(() => prepared(override), /próprio\/autorizado|Configuração local inválida/);
  for (const change of [{ id: '900009' }, { id: -1 }, { id: 1.5 }, { status: 'cancelled' }]) {
    assert.throws(() => prepared({}, { ...code('fixture')[0].json, ...change }), /Pedido sintético|Status/);
  }
  const value = prepared({ allowSend: true, recipientIsOwnOrAuthorized: true, testPhone: '5511999999999' });
  assert.equal(value.phone, '5511999999999');
  assert.equal(value.result, 'READY_FOR_AUTHORIZED_TEST');
});

test('only documented messageId confirms API acceptance; no response proves delivery here', () => {
  for (const response of [{}, { mensagemId: 'WRONG_FIELD' }, { messageId: '' }, { messageId: 'DUPLICATE_SYNTHETIC' },
    { messageId: 'SYNTHETIC_09', error: 'rejected' }, { messageId: 'SYNTHETIC_09', success: false }]) {
    assert.throws(() => code('receipt', [{ json: response }]), /Aceite UNKNOWN/);
  }
  const receipt = code('receipt', [{ json: { messageId: 'SYNTHETIC_09', delivered: true, read: true } }])[0].json;
  assert.equal(receipt.acceptedByApi, true);
  assert.equal(receipt.messageId, 'SYNTHETIC_09');
  assert.equal(receipt.delivered, 'UNKNOWN');
  assert.equal(receipt.read, 'UNKNOWN');
});

async function withFixture(run) {
  const calls = [];
  let behavior = { status: 200, response: { messageId: 'SYNTHETIC_HTTP_09' } };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    calls.push({ method: req.method, path: req.url, clientToken: req.headers['client-token'], body: JSON.parse(Buffer.concat(chunks)) });
    const current = behavior;
    const respond = () => { if (!res.destroyed) { res.writeHead(current.status, { 'content-type': 'application/json' }); res.end(JSON.stringify(current.response)); } };
    if (current.delay) setTimeout(respond, current.delay); else respond();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/api-bridge-whats`;
    const credentials = { baseUrl, instance: 'SYNTHETIC_INSTANCE', token: 'SYNTHETIC_TOKEN', clientToken: 'SYNTHETIC_CLIENT' };
    const preparedItem = prepared({ allowSend: true, recipientIsOwnOrAuthorized: true, testPhone: '5511999999999' });
    async function execute() {
      const params = byId('send').parameters;
      const node = new Wafly();
      return node.execute.call({
        getInputData: () => [{ json: preparedItem }],
        getCredentials: async type => { assert.equal(type, 'waflyApi'); return credentials; },
        getNodeParameter: (key, _i, fallback) => {
          const expression = params[key];
          const match = typeof expression === 'string' && expression.match(/^=\{\{ \$json\.(\w+) \}\}$/);
          return match ? preparedItem[match[1]] : expression ?? fallback;
        },
        getNode: () => byId('send'), continueOnFail: () => false,
        helpers: { async httpRequestWithAuthentication(type, request) {
          assert.equal(type, 'waflyApi');
          assert.equal(new URL(request.url).hostname, '127.0.0.1');
          assert.equal(request.headers['Client-Token'], undefined);
          // Minimal adapter for n8n generic credential injection, not the native engine.
          const auth = new WaflyApi().authenticate.properties.headers['Client-Token'];
          assert.equal(auth, '={{$credentials.clientToken}}');
          try {
            const response = await fetch(request.url, {
              method: request.method, redirect: 'error', signal: AbortSignal.timeout(100),
              headers: { ...request.headers, 'Client-Token': credentials.clientToken, 'content-type': 'application/json' },
              body: JSON.stringify(request.body),
            });
            if (!response.ok) throw { statusCode: response.status, message: 'Synthetic fixture HTTP failure' };
            return await response.json();
          } catch (error) {
            if (error.name === 'TimeoutError') throw { statusCode: 504, message: 'Synthetic timeout; acceptance unknown' };
            throw error;
          }
        } },
      });
    }
    await run({ calls, execute, preparedItem, setBehavior: next => { behavior = next; } });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

test('real Wafly node sends generated text over loopback HTTP with synthetic IDs and credential contract', async () => {
  await withFixture(async ({ calls, execute, preparedItem }) => {
    const output = await execute();
    assert.deepEqual(calls, [{
      method: 'POST', path: '/api-bridge-whats/instances/SYNTHETIC_INSTANCE/token/SYNTHETIC_TOKEN/send-text',
      clientToken: 'SYNTHETIC_CLIENT', body: { phone: '5511999999999', message: preparedItem.message },
    }]);
    assert.equal(output[0][0].json.messageId, 'SYNTHETIC_HTTP_09');
    const receipt = code('receipt', output[0])[0].json;
    assert.equal(receipt.acceptedByApi, true);
    assert.equal(receipt.delivered, 'UNKNOWN');
    assert.equal(receipt.read, 'UNKNOWN');
  });
});

test('unit HTTP adapter models one attempt on errors and timeout; native retry is checked separately', async () => {
  for (const behavior of [
    { status: 401, response: { error: 'unauthorized' } },
    { status: 500, response: { error: 'upstream' } },
    { status: 200, response: { messageId: 'SYNTHETIC_LATE' }, delay: 300 },
  ]) {
    await withFixture(async ({ calls, execute, setBehavior }) => {
      setBehavior(behavior);
      await assert.rejects(execute(), error => error.name === 'NodeApiError');
      assert.equal(calls.length, 1);
    });
  }
});

test('HTTP 200 with missing or duplicate messageId never yields a confirmed receipt', async () => {
  for (const response of [{}, { messageId: 'DUPLICATE_SYNTHETIC_09' }]) {
    await withFixture(async ({ calls, execute, setBehavior }) => {
      setBehavior({ status: 200, response });
      const output = await execute();
      assert.throws(() => code('receipt', output[0]), /Aceite UNKNOWN/);
      assert.equal(calls.length, 1);
    });
  }
});
