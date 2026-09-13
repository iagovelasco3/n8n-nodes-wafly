import { INodeProperties } from 'n8n-workflow';

const show = (resource: string, operations: string[]) => ({
  show: { resource: [resource], operation: operations },
});

export const UNIFIED_NODE_PROPERTIES: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: { show: { resource: ['contact'] } },
    options: [
      { name: 'Get', value: 'getContact', action: 'Get a contact' },
      { name: 'List', value: 'listContacts', action: 'List contacts' },
      { name: 'Upsert', value: 'upsertContact', action: 'Create or update a contact' },
    ],
    default: 'listContacts',
  },
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: { show: { resource: ['conversation'] } },
    options: [
      { name: 'Check Send Eligibility', value: 'conversationEligibility', action: 'Check send eligibility' },
      { name: 'Get', value: 'getConversation', action: 'Get a conversation' },
      { name: 'Get Messages', value: 'getConversationMessages', action: 'Get conversation messages' },
      { name: 'List', value: 'listConversations', action: 'List conversations' },
      { name: 'Send Template', value: 'sendConversationTemplate', action: 'Send an approved template' },
      { name: 'Send Text', value: 'sendConversationText', action: 'Send a conversation text' },
    ],
    default: 'listConversations',
  },
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: { show: { resource: ['results'] } },
    options: [
      { name: 'Get Campaign Overview', value: 'campaignOverview', action: 'Get campaign overview' },
      { name: 'Get Messaging Results', value: 'messagingResults', action: 'Get messaging results' },
      { name: 'List Campaign Deliveries', value: 'campaignDeliveries', action: 'List campaign delivery events' },
    ],
    default: 'messagingResults',
  },

  // Contacts
  {
    displayName: 'Contact ID', name: 'unifiedContactId', type: 'string', default: '', required: true,
    displayOptions: show('contact', ['getContact']),
    description: 'Canonical Wafly contact ID',
  },
  {
    displayName: 'Page', name: 'contactPage', type: 'number', default: 1,
    typeOptions: { minValue: 1 }, displayOptions: show('contact', ['listContacts']),
  },
  {
    displayName: 'Limit', name: 'contactLimit', type: 'number', default: 25,
    typeOptions: { minValue: 1, maxValue: 100 }, displayOptions: show('contact', ['listContacts']),
  },
  {
    displayName: 'Search', name: 'contactSearch', type: 'string', default: '',
    displayOptions: show('contact', ['listContacts']), description: 'Search by name, email, or phone',
  },
  {
    displayName: 'List ID', name: 'contactListId', type: 'string', default: '',
    displayOptions: show('contact', ['listContacts']), description: 'Only return contacts in this saved list or segment',
  },
  {
    displayName: 'Tag', name: 'contactTag', type: 'string', default: '',
    displayOptions: show('contact', ['listContacts']),
  },
  {
    displayName: 'Connection ID', name: 'contactConnectionId', type: 'string', default: '', required: true,
    displayOptions: show('contact', ['upsertContact']),
    description: 'Canonical connection ID. It determines whether the contact identity is Official or Flex.',
  },
  {
    displayName: 'Connection ID', name: 'contactListConnectionId', type: 'string', default: '',
    displayOptions: show('contact', ['listContacts']), description: 'Only return contacts linked to this connection',
  },
  {
    displayName: 'Phone', name: 'contactPhone', type: 'string', default: '', required: true,
    displayOptions: show('contact', ['upsertContact']), description: 'Country code + area code + number, digits only',
  },
  {
    displayName: 'Name', name: 'contactName', type: 'string', default: '',
    displayOptions: show('contact', ['upsertContact']),
  },
  {
    displayName: 'Email', name: 'contactEmail', type: 'string', default: '',
    displayOptions: show('contact', ['upsertContact']),
  },
  {
    displayName: 'Tags', name: 'contactTags', type: 'string', default: '',
    displayOptions: show('contact', ['upsertContact']), description: 'Comma-separated tags',
  },
  {
    displayName: 'Custom Fields (JSON)', name: 'contactCustomFields', type: 'json', default: '{}',
    displayOptions: show('contact', ['upsertContact']), description: 'Object with reusable contact fields, for example {"plan":"pro"}',
  },
  {
    displayName: 'List IDs', name: 'contactListIds', type: 'string', default: '',
    displayOptions: show('contact', ['upsertContact']), description: 'Comma-separated saved-list IDs',
  },
  {
    displayName: 'Consent', name: 'contactConsentStatus', type: 'options', default: 'NONE',
    options: [
      { name: 'Do Not Record', value: 'NONE' },
      { name: 'Expired', value: 'EXPIRED' },
      { name: 'Revoked / Opted Out', value: 'REVOKED' },
      { name: 'Unverified', value: 'UNVERIFIED' },
      { name: 'Verified Active', value: 'VERIFIED_ACTIVE' },
    ],
    displayOptions: show('contact', ['upsertContact']),
    description: 'Only mark Verified Active when you can prove this person authorized WhatsApp messages',
  },
  {
    displayName: 'Consent Purpose', name: 'contactConsentPurpose', type: 'string', default: 'WHATSAPP_MESSAGES', required: true,
    displayOptions: {
      show: { resource: ['contact'], operation: ['upsertContact'], contactConsentStatus: ['VERIFIED_ACTIVE', 'UNVERIFIED', 'REVOKED', 'EXPIRED'] },
    },
  },
  {
    displayName: 'Consent Source', name: 'contactConsentSource', type: 'string', default: 'N8N_AUTOMATION', required: true,
    displayOptions: {
      show: { resource: ['contact'], operation: ['upsertContact'], contactConsentStatus: ['VERIFIED_ACTIVE', 'UNVERIFIED', 'REVOKED', 'EXPIRED'] },
    },
  },
  {
    displayName: 'Consent Evidence Reference', name: 'contactConsentEvidence', type: 'string', default: '',
    displayOptions: {
      show: { resource: ['contact'], operation: ['upsertContact'], contactConsentStatus: ['VERIFIED_ACTIVE', 'UNVERIFIED', 'REVOKED', 'EXPIRED'] },
    },
    description: 'Internal reference to the form, contract, or event that proves the decision',
  },

  // Conversations
  {
    displayName: 'Conversation ID', name: 'conversationId', type: 'string', default: '', required: true,
    displayOptions: show('conversation', ['getConversation', 'getConversationMessages', 'conversationEligibility', 'sendConversationText', 'sendConversationTemplate']),
  },
  {
    displayName: 'Connection ID', name: 'conversationInstanceId', type: 'string', default: '',
    displayOptions: show('conversation', ['listConversations']), description: 'Optional canonical connection ID filter',
  },
  {
    displayName: 'Page', name: 'conversationPage', type: 'number', default: 1,
    typeOptions: { minValue: 1 }, displayOptions: show('conversation', ['listConversations', 'getConversationMessages']),
  },
  {
    displayName: 'Limit', name: 'conversationLimit', type: 'number', default: 25,
    typeOptions: { minValue: 1, maxValue: 100 }, displayOptions: show('conversation', ['listConversations', 'getConversationMessages']),
  },
  {
    displayName: 'Message Type', name: 'conversationMessageType', type: 'options', default: 'TEXT',
    options: [{ name: 'Template', value: 'TEMPLATE' }, { name: 'Text', value: 'TEXT' }],
    displayOptions: show('conversation', ['conversationEligibility']),
  },
  {
    displayName: 'Expected Provider', name: 'conversationProvider', type: 'options', default: '',
    options: [
      { name: 'Use Conversation Provider (No Fallback)', value: '' },
      { name: 'Flex', value: 'FLEX' },
      { name: 'Official', value: 'OFFICIAL' },
    ],
    displayOptions: show('conversation', ['conversationEligibility', 'sendConversationText']),
    description: 'An explicit provider fails if the conversation belongs to another provider. Wafly never reroutes silently.',
  },
  {
    displayName: 'Text', name: 'conversationText', type: 'string', typeOptions: { rows: 4 },
    default: '', required: true, displayOptions: show('conversation', ['sendConversationText']),
  },
  {
    displayName: 'Template ID', name: 'conversationTemplateId', type: 'string', default: '', required: true,
    displayOptions: show('conversation', ['sendConversationTemplate']), description: 'Approved Wafly template ID',
  },
  {
    displayName: 'Template Revision', name: 'conversationTemplateRevision', type: 'number', default: 1, required: true,
    typeOptions: { minValue: 1 }, displayOptions: show('conversation', ['sendConversationTemplate']),
  },
  {
    displayName: 'Template Parameters (JSON)', name: 'conversationTemplateParameters', type: 'json', default: '[]',
    displayOptions: show('conversation', ['sendConversationTemplate']), description: 'Ordered string array for {{1}}, {{2}}, and so on',
  },
  {
    displayName: 'Idempotency Key', name: 'conversationIdempotencyKey', type: 'string',
    default: '={{$execution.id + ":" + $itemIndex}}', required: true,
    displayOptions: show('conversation', ['sendConversationText', 'sendConversationTemplate']),
    description: 'Keep the same value only when retrying the same logical send. Use a new value for a new message.',
  },

  // Results
  {
    displayName: 'From', name: 'resultsFrom', type: 'dateTime', default: '', required: true,
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'To', name: 'resultsTo', type: 'dateTime', default: '', required: true,
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'Connection ID', name: 'resultsInstanceId', type: 'string', default: '',
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'Provider', name: 'resultsProvider', type: 'options', default: '',
    options: [{ name: 'All', value: '' }, { name: 'Flex', value: 'FLEX' }, { name: 'Official', value: 'OFFICIAL' }],
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'Campaign ID', name: 'resultsCampaignId', type: 'string', default: '', required: true,
    displayOptions: show('results', ['campaignOverview', 'campaignDeliveries']),
  },
  {
    displayName: 'Campaign ID', name: 'resultsCampaignFilter', type: 'string', default: '',
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'Conversation ID', name: 'resultsConversationId', type: 'string', default: '',
    displayOptions: show('results', ['messagingResults']),
  },
  {
    displayName: 'Delivery Status', name: 'resultsDeliveryStatus', type: 'options', default: 'DELIVERED',
    options: [
      { name: 'Accepted', value: 'ACCEPTED' }, { name: 'Delivered', value: 'DELIVERED' },
      { name: 'Failed', value: 'FAILED' }, { name: 'Read', value: 'READ' },
      { name: 'Sent', value: 'SENT' }, { name: 'Suppressed', value: 'SUPPRESSED' },
    ],
    displayOptions: show('results', ['campaignDeliveries']),
  },
  {
    displayName: 'Limit', name: 'resultsLimit', type: 'number', default: 25,
    typeOptions: { minValue: 1, maxValue: 100 }, displayOptions: show('results', ['campaignDeliveries']),
  },
  {
    displayName: 'Cursor', name: 'resultsCursor', type: 'string', default: '',
    displayOptions: show('results', ['campaignDeliveries']), description: 'nextCursor from the previous response',
  },
];
