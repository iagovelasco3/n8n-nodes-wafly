const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Wafly } = require('../dist/nodes/Wafly/Wafly.node');
const { WaflyApi } = require('../dist/credentials/WaflyApi.credentials');

const node = new Wafly();
const baseUrl = 'https://example.test/api-bridge-whats';
const productApiUrl = 'https://example.test/api-managment';
const productApiAccessToken = 'PRODUCT_JWT';
const basePath = '/instances/TEST_INSTANCE/token/TEST_TOKEN';

async function execute(parameters, respond = () => ({}), continueOnFail = false, credentialOverrides = {}) {
  const calls = [];
  const context = {
    getInputData: () => [{ json: {} }],
    getCredentials: async () => ({
      baseUrl,
      instance: 'TEST_INSTANCE',
      token: 'TEST_TOKEN',
      productApiUrl,
      productApiAccessToken,
      ...credentialOverrides,
    }),
    getNodeParameter: (name, _index, fallback) => parameters[name] ?? fallback,
    getNode: () => ({ name: 'Wafly', type: 'n8n-nodes-wafly.wafly', typeVersion: 1, position: [0, 0], parameters }),
    continueOnFail: () => continueOnFail,
    helpers: {
      async httpRequestWithAuthentication(credential, request) {
        assert.equal(credential, 'waflyApi');
        calls.push(request);
        return respond(request);
      },
      returnJsonArray(values) {
        return values.map((json) => {
          assert.equal(typeof json, 'object');
          assert.notEqual(json, null);
          return { json };
        });
      },
    },
  };
  const output = await node.execute.call(context);
  return { calls, output };
}

test('pairing GET and POST send a required phone in the query, with no JSON body', async () => {
  for (const [operation, method] of [['pairingCode', 'GET'], ['pairingCodePost', 'POST']]) {
    const field = node.description.properties.find((property) =>
      property.name === 'gq_phone' && property.displayOptions.show.operation.includes(operation));
    assert.equal(field.required, true);
    const result = await execute({ resource: 'instanceExtra', operation, gq_phone: ' 5511999999999 ' }, (request) => {
      assert.equal(request.method, method);
      assert.equal(request.url, `${baseUrl}${basePath}/pairing-code`);
      assert.deepEqual(request.qs, { phone: '5511999999999' });
      assert.equal(request.body, undefined);
      return { code: '1234-5678', message: 'Pairing code generated' };
    });
    assert.equal(result.output[0][0].json.code, '1234-5678');
  }
});

test('pairing preserves the phone saved in legacy JSON workflows', async () => {
  for (const gp_body of ['{"phone":"5511999999999"}', { phone: '5511999999999' }]) {
    const result = await execute({ resource: 'instanceExtra', operation: 'pairingCodePost', gp_body });
    assert.deepEqual(result.calls[0].qs, { phone: '5511999999999' });
    assert.equal(result.calls[0].body, undefined);
  }
});

test('missing pairing phone fails before making an HTTP request', async () => {
  let called = false;
  await assert.rejects(
    execute({ resource: 'instanceExtra', operation: 'pairingCode' }, () => { called = true; }),
    /phone field is required/,
  );
  assert.equal(called, false);
});

test('webhook Set and Delete use the public PUT/value contract and accept HTTP 204', async () => {
  for (const [operation, webhookUrl, value] of [
    ['setWebhook', ' https://example.test/webhook/production ', 'https://example.test/webhook/production'],
    ['deleteWebhook', undefined, ''],
  ]) {
    const result = await execute({ resource: 'webhook', operation, webhookUrl }, (request) => {
      assert.equal(request.method, 'PUT');
      assert.equal(request.url, `${baseUrl}${basePath}/update-webhook-received`);
      assert.deepEqual(request.body, { value });
      return undefined; // n8n HTTP helper response for 204 No Content
    });
    assert.deepEqual(result.output, [[{ json: {} }]]);
  }
});

test('Set Webhook cannot silently clear the configuration with an empty URL', async () => {
  let called = false;
  await assert.rejects(
    execute({ resource: 'webhook', operation: 'setWebhook', webhookUrl: ' ' }, () => { called = true; }),
    /Enter the production webhook URL/,
  );
  assert.equal(called, false);
});

test('Get Webhook returns the stored server response instead of a local success value', async () => {
  const stored = { webhookUrl: 'https://example.test/live', value: 'https://example.test/live' };
  const result = await execute({ resource: 'webhook', operation: 'getWebhook' }, (request) => {
    assert.equal(request.method, 'GET');
    assert.equal(request.url, `${baseUrl}${basePath}/webhook`);
    return stored;
  });
  assert.deepEqual(result.output, [[{ json: stored }]]);
});

test('HTTP authentication/server failures remain failed executions', async () => {
  for (const statusCode of [401, 404, 502]) {
    await assert.rejects(
      execute({ resource: 'webhook', operation: 'setWebhook', webhookUrl: 'https://example.test/live' }, () => {
        throw { statusCode, message: 'Upstream request failed' };
      }),
      (error) => error.name === 'NodeApiError' && error.httpCode === String(statusCode),
    );
  }
});

test('continueOnFail preserves failure without leaking the credential URL', async () => {
  const result = await execute({ resource: 'instance', operation: 'getStatus' }, () => {
    throw { statusCode: 401, message: `Request failed at ${baseUrl}${basePath}/status` };
  }, true);
  assert.deepEqual(result.output, [[{ json: { error: 'Request failed. Check node credentials and configuration.' } }]]);
  assert.equal(JSON.stringify(result.output).includes('TEST_TOKEN'), false);
});

test('QR, status, connect and disconnect keep the public routes and response payloads', async () => {
  for (const [resource, operation, suffix, method, payload] of [
    ['instance', 'getQrCode', '/qr-code', 'GET', { value: 'raw-qr' }],
    ['instanceExtra', 'getQrCode', '/qr-code/image', 'GET', { value: 'base64-png' }],
    ['instance', 'getStatus', '/status', 'GET', { connected: false, smartphoneConnected: false }],
    ['instance', 'connect', '/connect', 'POST', { value: true }],
    ['instance', 'disconnect', '/disconnect', 'GET', { value: true }],
  ]) {
    const result = await execute({ resource, operation }, (request) => {
      assert.equal(request.method, method);
      assert.equal(request.url, `${baseUrl}${basePath}${suffix}`);
      return payload;
    });
    assert.deepEqual(result.output, [[{ json: payload }]]);
  }
  assert.equal(new WaflyApi().authenticate.properties.headers['Client-Token'], '={{$credentials.clientToken}}');
});

test('capability discovery returns the persisted provider and versioned feature matrix', async () => {
  const capabilities = {
    capabilitiesVersion: 3,
    provider: 'OFFICIAL',
    capabilities: ['EMBEDDED_SIGNUP', 'MESSAGE_STATUS', 'RECEIVE_MESSAGES', 'SEND_TEMPLATE', 'SEND_TEXT'],
  };
  const result = await execute({ resource: 'instance', operation: 'getCapabilities' }, (request) => {
    assert.equal(request.method, 'GET');
    assert.equal(request.url, `${baseUrl}${basePath}/capabilities`);
    assert.equal(request.body, undefined);
    return capabilities;
  });
  assert.deepEqual(result.output, [[{ json: capabilities }]]);
});

test('unified resources require their dedicated Bearer credential before any request', async () => {
  let called = false;
  await assert.rejects(
    execute(
      { resource: 'contact', operation: 'listContacts', contactPage: 1, contactLimit: 25 },
      () => { called = true; },
      false,
      { productApiAccessToken: '' },
    ),
    /Product API Access Token/,
  );
  assert.equal(called, false);
});

test('node and credential metadata expose the three unified resources without changing Bridge fields', () => {
  const resources = node.description.properties.find((property) => property.name === 'resource');
  assert.deepEqual(
    resources.options.filter((option) => ['contact', 'conversation', 'results'].includes(option.value)).map((option) => option.value),
    ['contact', 'conversation', 'results'],
  );
  const credentialNames = new WaflyApi().properties.map((property) => property.name);
  assert.equal(credentialNames.includes('baseUrl'), true);
  assert.equal(credentialNames.includes('instance'), true);
  assert.equal(credentialNames.includes('token'), true);
  assert.equal(credentialNames.includes('productApiUrl'), true);
  assert.equal(credentialNames.includes('productApiAccessToken'), true);
});

test('Contacts list uses canonical filters and Product API authentication', async () => {
  const page = { data: [], pagination: { page: 2, limit: 50, total: 0, pages: 0 } };
  const result = await execute({
    resource: 'contact', operation: 'listContacts', contactPage: 2, contactLimit: 50,
    contactSearch: ' Maria ', contactListId: 'list_1', contactTag: 'vip',
    contactListConnectionId: 'connection_1',
  }, (request) => {
    assert.equal(request.method, 'GET');
    assert.equal(request.url, `${productApiUrl}/v1/contacts`);
    assert.deepEqual(request.headers, { Authorization: `Bearer ${productApiAccessToken}` });
    assert.deepEqual(request.qs, {
      page: 2, limit: 50, search: 'Maria', listId: 'list_1', tag: 'vip', connectionId: 'connection_1',
    });
    assert.equal(request.body, undefined);
    return page;
  });
  assert.deepEqual(result.output, [[{ json: page }]]);
});

test('Contact get encodes the canonical contact ID', async () => {
  const result = await execute({ resource: 'contact', operation: 'getContact', unifiedContactId: 'contact/1' });
  assert.equal(result.calls[0].method, 'GET');
  assert.equal(result.calls[0].url, `${productApiUrl}/v1/contacts/contact%2F1`);
});

test('Contacts upsert sends profile, lists, custom fields and explicit consent evidence', async () => {
  const result = await execute({
    resource: 'contact', operation: 'upsertContact', contactConnectionId: 'connection_1',
    contactPhone: '5511999999999', contactName: 'Maria', contactEmail: 'maria@example.test',
    contactTags: 'vip, lead, vip', contactListIds: 'list_1,list_2',
    contactCustomFields: '{"plan":"pro"}', contactConsentStatus: 'VERIFIED_ACTIVE',
    contactConsentPurpose: 'WHATSAPP_MESSAGES', contactConsentSource: 'N8N_AUTOMATION',
    contactConsentEvidence: 'form:123',
  }, (request) => {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, `${productApiUrl}/v1/contacts/upsert`);
    assert.deepEqual(request.body, {
      connectionId: 'connection_1', phone: '5511999999999', name: 'Maria',
      email: 'maria@example.test', tags: ['vip', 'lead'], listIds: ['list_1', 'list_2'],
      customFields: { plan: 'pro' },
      consent: {
        status: 'VERIFIED_ACTIVE', purpose: 'WHATSAPP_MESSAGES',
        source: 'N8N_AUTOMATION', evidenceRef: 'form:123',
      },
    });
    return { id: 'contact_1', name: 'Maria' };
  });
  assert.equal(result.output[0][0].json.id, 'contact_1');
});

test('Conversation list and messages use the unified canonical timeline', async () => {
  const list = await execute({
    resource: 'conversation', operation: 'listConversations', conversationPage: 1,
    conversationLimit: 25, conversationInstanceId: 'connection_1',
  });
  assert.equal(list.calls[0].url, `${productApiUrl}/v1/conversations`);
  assert.deepEqual(list.calls[0].qs, { page: 1, limit: 25, instanceId: 'connection_1' });

  const messages = await execute({
    resource: 'conversation', operation: 'getConversationMessages', conversationId: 'conversation/1',
    conversationPage: 3, conversationLimit: 50,
  });
  assert.equal(messages.calls[0].url, `${productApiUrl}/v1/conversations/conversation%2F1/messages`);
  assert.deepEqual(messages.calls[0].qs, { page: 3, limit: 50 });
});

test('Conversation get and eligibility expose canonical provider/window state', async () => {
  const conversation = await execute({
    resource: 'conversation', operation: 'getConversation', conversationId: 'conv_1',
  });
  assert.equal(conversation.calls[0].url, `${productApiUrl}/v1/conversations/conv_1`);

  const eligibility = await execute({
    resource: 'conversation', operation: 'conversationEligibility', conversationId: 'conv_1',
    conversationMessageType: 'TEMPLATE', conversationProvider: 'OFFICIAL',
  });
  assert.equal(eligibility.calls[0].url, `${productApiUrl}/v1/conversations/conv_1/eligibility`);
  assert.deepEqual(eligibility.calls[0].qs, { messageType: 'TEMPLATE', provider: 'OFFICIAL' });
});

test('Conversation send text checks provider and service window before dispatch', async () => {
  const receipt = { messageId: 'intent_123', provider: 'OFFICIAL', providerMessageId: 'wamid.1', status: 'ACCEPTED' };
  const result = await execute({
    resource: 'conversation', operation: 'sendConversationText', conversationId: 'conv_1',
    conversationProvider: 'OFFICIAL', conversationText: 'Hello', conversationIdempotencyKey: 'intent_123',
  }, (request) => {
    if (request.url.endsWith('/eligibility')) {
      assert.equal(request.method, 'GET');
      assert.deepEqual(request.qs, { messageType: 'TEXT', provider: 'OFFICIAL' });
      return {
        provider: 'OFFICIAL', providerFallback: false, eligibleByPolicy: true,
        dispatchReady: true, windowStatus: 'OPEN', reasonCode: null,
      };
    }
    assert.equal(request.method, 'POST');
    assert.equal(request.url, `${productApiUrl}/v1/conversations/conv_1/messages`);
    assert.deepEqual(request.body, { text: 'Hello', idempotencyKey: 'intent_123' });
    return receipt;
  });
  assert.equal(result.calls.length, 2);
  assert.deepEqual(result.output, [[{ json: receipt }]]);
});

test('Conversation text fails closed when Official window requires a template', async () => {
  const result = execute({
    resource: 'conversation', operation: 'sendConversationText', conversationId: 'conv_1',
    conversationProvider: '', conversationText: 'Hello', conversationIdempotencyKey: 'intent_456',
  }, () => ({
    provider: 'OFFICIAL', providerFallback: false, eligibleByPolicy: false,
    dispatchReady: false, windowStatus: 'CLOSED', reasonCode: 'OFFICIAL_TEMPLATE_REQUIRED',
  }));
  await assert.rejects(result, /24-hour service window is closed/);
});

test('Conversation sending rejects missing or fallback eligibility data', async () => {
  await assert.rejects(
    execute({
      resource: 'conversation', operation: 'sendConversationText', conversationId: 'conv_1',
      conversationText: 'Hello', conversationIdempotencyKey: 'intent_789',
    }, () => ({ provider: 'FLEX', eligibleByPolicy: true, dispatchReady: true })),
    /Unified conversation sending is not enabled/,
  );
});

test('Conversation sending rejects an invalid idempotency key without dispatching', async () => {
  const result = execute({
    resource: 'conversation', operation: 'sendConversationText', conversationId: 'conv_1',
    conversationText: 'Hello', conversationIdempotencyKey: 'short',
  }, () => ({ provider: 'FLEX', providerFallback: false, eligibleByPolicy: true, dispatchReady: true }));
  await assert.rejects(result, /Idempotency Key must contain 8-200/);
});

test('Official template send checks eligibility and keeps parameter order', async () => {
  const result = await execute({
    resource: 'conversation', operation: 'sendConversationTemplate', conversationId: 'conv_2',
    conversationTemplateId: 'template_1', conversationTemplateRevision: 3,
    conversationTemplateParameters: '["Maria","123"]', conversationIdempotencyKey: 'intent_template_1',
  }, (request) => {
    if (request.url.endsWith('/eligibility')) {
      assert.deepEqual(request.qs, { messageType: 'TEMPLATE', provider: 'OFFICIAL' });
      return { provider: 'OFFICIAL', providerFallback: false, eligibleByPolicy: true, dispatchReady: true };
    }
    assert.equal(request.url, `${productApiUrl}/v1/conversations/conv_2/template-messages`);
    assert.deepEqual(request.body, {
      templateId: 'template_1', revision: 3, parameters: ['Maria', '123'],
      idempotencyKey: 'intent_template_1',
    });
    return { messageId: 'intent_template_1', provider: 'OFFICIAL', status: 'ACCEPTED' };
  });
  assert.equal(result.calls.length, 2);
});

test('Results expose unified analytics and durable campaign delivery events', async () => {
  const analytics = await execute({
    resource: 'results', operation: 'messagingResults',
    resultsFrom: '2026-09-01T00:00:00.000Z', resultsTo: '2026-09-13T23:59:59.000Z',
    resultsProvider: 'OFFICIAL', resultsInstanceId: 'connection_1',
    resultsCampaignFilter: 'campaign_1', resultsConversationId: '',
  });
  assert.equal(analytics.calls[0].url, `${productApiUrl}/v1/analytics/messaging`);
  assert.deepEqual(analytics.calls[0].qs, {
    from: '2026-09-01', to: '2026-09-13', instanceId: 'connection_1',
    provider: 'OFFICIAL', campaignId: 'campaign_1',
  });

  const deliveries = await execute({
    resource: 'results', operation: 'campaignDeliveries', resultsCampaignId: 'campaign/1',
    resultsDeliveryStatus: 'READ', resultsLimit: 50, resultsCursor: 'next_1',
  });
  assert.equal(deliveries.calls[0].url, `${productApiUrl}/campaigns/campaign%2F1/deliveries`);
  assert.deepEqual(deliveries.calls[0].qs, { status: 'READ', limit: 50, cursor: 'next_1' });

  const overview = await execute({
    resource: 'results', operation: 'campaignOverview', resultsCampaignId: 'campaign_1',
  });
  assert.equal(overview.calls[0].url, `${productApiUrl}/campaigns/campaign_1/overview`);
  assert.equal(overview.calls[0].body, undefined);
});

test('Results reject mutually exclusive campaign and conversation filters before calling the API', async () => {
  let called = false;
  await assert.rejects(
    execute({
      resource: 'results', operation: 'messagingResults',
      resultsFrom: '2026-09-01', resultsTo: '2026-09-13',
      resultsCampaignFilter: 'campaign_1', resultsConversationId: 'conv_1',
    }, () => { called = true; }),
    /Campaign ID or Conversation ID, not both/,
  );
  assert.equal(called, false);
});

test('Results reject invalid or oversized periods before calling the API', async () => {
  for (const [from, to, message] of [
    ['2026-02-30', '2026-03-01', 'valid dates'],
    ['2026-09-14', '2026-09-13', 'between 1 and 366 days'],
    ['2025-01-01', '2026-09-13', 'between 1 and 366 days'],
  ]) {
    let called = false;
    await assert.rejects(
      execute({ resource: 'results', operation: 'messagingResults', resultsFrom: from, resultsTo: to }, () => { called = true; }),
      new RegExp(message),
    );
    assert.equal(called, false);
  }
});

test('schema generation keeps fields on their own endpoint and supports paginated queries', async () => {
  const bodyProperty = node.description.properties.find((property) => property.name === 'gp_body' &&
    property.displayOptions.show.resource.includes('instanceExtra'));
  assert.equal(bodyProperty.displayOptions.show.operation.includes('pairingCodePost'), false);
  assert.equal(bodyProperty.description.includes('passkeyResponse → phones'), false);
  const result = await execute({ resource: 'chat', operation: 'listChats', gq_page: '1', gq_pageSize: '20' });
  assert.deepEqual(result.calls[0].qs, { page: '1', pageSize: '20' });
});
