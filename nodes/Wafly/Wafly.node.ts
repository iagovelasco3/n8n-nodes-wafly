import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  IDataObject,
  JsonObject,
  NodeApiError,
  NodeOperationError,
  NodeConnectionType,
  NodeConnectionTypes,
} from 'n8n-workflow';

// n8n-workflow < 1.83 does not export NodeConnectionTypes; without this
// fallback the node fails to load on older n8n instances ("Class could not be found")
const mainConnection: NodeConnectionType =
  NodeConnectionTypes?.Main ?? ('main' as NodeConnectionType);

const unifiedResources = new Set(['contact', 'conversation', 'results']);

const compactList = (value: string) => Array.from(new Set(
  value.split(',').map((item) => item.trim()).filter(Boolean),
));

const parseApiDate = (value: string) => {
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date
    ? { date, timestamp }
    : null;
};

const eligibilityReason: Record<string, string> = {
  CONNECTION_NOT_READY: 'The conversation connection is not ready. No message was sent.',
  CONVERSATION_CONTACT_UNRESOLVED: 'Link the conversation to a contact with a valid phone before sending.',
  OFFICIAL_TEMPLATE_REQUIRED: 'The Official 24-hour service window is closed. Send an approved template instead.',
  PROVIDER_MISMATCH: 'The selected provider does not match the conversation. No fallback was attempted.',
  PROVIDER_RUNTIME_DISABLED: 'The selected provider runtime is disabled. No message was sent.',
  TEMPLATE_NOT_SUPPORTED_BY_PROVIDER: 'Meta templates require an Official conversation.',
  UNIFIED_MESSAGE_DISPATCH_UNAVAILABLE: 'Unified conversation sending is not enabled for this account.',
};

// Operations generated from the central API schema (scripts/gen-operations.mjs).
// The hand-written ones in this file take precedence; these cover the rest of
// the surface so that no endpoint is unreachable from the node.
import { GENERATED_OPERATIONS } from './GeneratedOperations';
import { UNIFIED_NODE_PROPERTIES } from './UnifiedOperations';

export class Wafly implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Wafly WhatsApp',
    name: 'wafly',
    icon: 'file:wafly.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description: 'Interact with the Wafly WhatsApp Bridge API',
    defaults: {
      name: 'Wafly',
    },
    inputs: [mainConnection],
    outputs: [mainConnection],
    credentials: [
      {
        name: 'waflyApi',
        required: true,
      },
    ],
    properties: [
      // Resource
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          // GENERATED_RESOURCE_OPTIONS:START
          // Hand-written and generated resources, kept alphabetized for n8n verification.
          { name: 'Call (Beta)', value: 'call' },
          { name: 'Chat', value: 'chat' },
          { name: 'Community', value: 'community' },
          { name: 'Contact', value: 'contact' },
          { name: 'Conversation', value: 'conversation' },
          { name: 'Group', value: 'group' },
          { name: 'Group (More)', value: 'groupExtra' },
          { name: 'Instance', value: 'instance' },
          { name: 'Instance (More)', value: 'instanceExtra' },
          { name: 'Message', value: 'message' },
          { name: 'Message (More)', value: 'messageExtra' },
          { name: 'Newsletter / Channel', value: 'newsletter' },
          { name: 'Partner', value: 'partner' },
          { name: 'Results', value: 'results' },
          { name: 'Webhook', value: 'webhook' },
          // GENERATED_RESOURCE_OPTIONS:END
        ],
        default: 'message',
      },

      // =====================================
      // INSTANCE OPERATIONS
      // =====================================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: {
          show: {
            resource: ['instance'],
          },
        },
        options: [
          {
            name: 'Check Phone Numbers',
            value: 'checkPhones',
            description: 'Check whether phone numbers exist on WhatsApp',
            action: 'Check phone numbers',
          },
          {
            name: 'Connect',
            value: 'connect',
            description: 'Connect the instance',
            action: 'Connect instance',
          },
          {
            name: 'Disable Audio Transcription',
            value: 'deleteAiConfig',
            description: 'Remove the stored key and stop transcribing',
            action: 'Disable audio transcription',
          },
          {
            name: 'Disable Message Buffer',
            value: 'deleteInboundConfig',
            description: 'Back to one webhook call per message',
            action: 'Disable message buffer',
          },
          {
            name: 'Disconnect',
            value: 'disconnect',
            description: 'Disconnect the instance',
            action: 'Disconnect instance',
          },
          {
            name: 'Get Audio Transcription',
            value: 'getAiConfig',
            description: 'Read the transcription settings and this month usage',
            action: 'Get audio transcription',
          },
          {
            name: 'Get Capabilities',
            value: 'getCapabilities',
            description:
              'Discover whether this connection is Official or Flex and which operations it supports',
            action: 'Get connection capabilities',
          },
          {
            name: 'Get Device Info',
            value: 'getDevice',
            description: 'Get device information',
            action: 'Get device info',
          },
          {
            name: 'Get Message Buffer',
            value: 'getInboundConfig',
            description: 'Read the current inbound delivery configuration',
            action: 'Get message buffer',
          },
          {
            name: 'Get QR Code',
            value: 'getQrCode',
            description: 'Get the QR Code to connect the instance',
            action: 'Get QR code',
          },
          {
            name: 'Get Status',
            value: 'getStatus',
            description: 'Check the connection status',
            action: 'Get status',
          },
          {
            name: 'Restart',
            value: 'restart',
            description: 'Restart the instance',
            action: 'Restart instance',
          },
          {
            name: 'Set Audio Transcription',
            value: 'setTranscription',
            description:
              'Transcribe received audio with your own OpenAI key, so your AI agent can read voice notes',
            action: 'Set audio transcription',
          },
          {
            name: 'Set Message Buffer',
            value: 'setMessageBuffer',
            description:
              'Group split messages before the webhook fires, so an AI agent answers once instead of once per message',
            action: 'Set message buffer',
          },
        ],
        default: 'getStatus',
      },

      // =====================================
      // MESSAGE OPERATIONS
      // =====================================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: {
          show: {
            resource: ['message'],
          },
        },
        options: [
          {
            name: 'Delete Message',
            value: 'deleteMessage',
            description: 'Delete a message',
            action: 'Delete message',
          },
          {
            name: 'Send Audio',
            value: 'sendAudio',
            description: 'Send an audio file',
            action: 'Send audio',
          },
          {
            name: 'Send Button Actions',
            value: 'sendButtonActions',
            description: 'Send advanced buttons (URL, call, reply, copy)',
            action: 'Send button actions',
          },
          {
            name: 'Send Button List',
            value: 'sendButtonList',
            description: 'Send a message with up to 3 quick-reply buttons',
            action: 'Send button list',
          },
          {
            name: 'Send Carousel',
            value: 'sendCarousel',
            description: 'Send a carousel of cards with images and buttons',
            action: 'Send carousel',
          },
          {
            name: 'Send Contact',
            value: 'sendContact',
            description: 'Send a contact card',
            action: 'Send contact',
          },
          {
            name: 'Send Document',
            value: 'sendDocument',
            description: 'Send a document',
            action: 'Send document',
          },
          {
            name: 'Send Image',
            value: 'sendImage',
            description: 'Send an image',
            action: 'Send image',
          },
          {
            name: 'Send Link',
            value: 'sendLink',
            description: 'Send a link with preview',
            action: 'Send link',
          },
          {
            name: 'Send Location',
            value: 'sendLocation',
            description: 'Send a location',
            action: 'Send location',
          },
          {
            name: 'Send OTP Button',
            value: 'sendButtonOtp',
            description: 'Send a message with a copy-code button',
            action: 'Send otp button',
          },
          {
            name: 'Send Pix Button',
            value: 'sendButtonPix',
            description: 'Send a Pix payment card with copy button',
            action: 'Send pix button',
          },
          {
            name: 'Send Poll',
            value: 'sendPoll',
            description: 'Send a poll',
            action: 'Send poll',
          },
          {
            name: 'Send Text',
            value: 'sendText',
            description: 'Send a text message',
            action: 'Send text message',
          },
          {
            name: 'Send Video',
            value: 'sendVideo',
            description: 'Send a video',
            action: 'Send video',
          },
        ],
        default: 'sendText',
      },

      // Phone Number Field (shared by several operations)
      {
        displayName: 'Phone Number',
        name: 'phone',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: [
              'sendText',
              'sendImage',
              'sendVideo',
              'sendAudio',
              'sendDocument',
              'sendLocation',
              'sendContact',
              'sendPoll',
              'sendLink',
              'sendButtonPix',
              'sendButtonList',
              'sendButtonOtp',
              'sendButtonActions',
              'sendCarousel',
              'deleteMessage',
            ],
          },
        },
        description: 'Phone number including country code (e.g. 5511999999999)',
      },

      // Send Text Fields
      {
        displayName: 'Message',
        name: 'message',
        type: 'string',
        typeOptions: {
          rows: 4,
        },
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendText'],
          },
        },
        description: 'Text of the message',
      },

      // Send Image Fields
      {
        displayName: 'Image URL',
        name: 'image',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendImage'],
          },
        },
        description: 'URL of the image',
      },
      {
        displayName: 'Caption',
        name: 'caption',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendImage', 'sendVideo', 'sendDocument'],
          },
        },
        description: 'Caption for the media',
      },

      // Send Video Fields
      {
        displayName: 'Video URL',
        name: 'video',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendVideo'],
          },
        },
        description: 'URL of the video',
      },

      // Send Audio Fields
      {
        displayName: 'Audio URL',
        name: 'audio',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendAudio'],
          },
        },
        description: 'URL of the audio file',
      },

      // Send Document Fields
      {
        displayName: 'Document URL',
        name: 'document',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendDocument'],
          },
        },
        description: 'URL of the document',
      },
      {
        displayName: 'File Name',
        name: 'fileName',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendDocument'],
          },
        },
        description: 'Name of the file',
      },

      // Send Location Fields
      {
        displayName: 'Latitude',
        name: 'latitude',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLocation'],
          },
        },
        description: 'Latitude of the location',
      },
      {
        displayName: 'Longitude',
        name: 'longitude',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLocation'],
          },
        },
        description: 'Longitude of the location',
      },
      {
        displayName: 'Address',
        name: 'address',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLocation'],
          },
        },
        description: 'Address of the location',
      },

      // Send Contact Fields
      {
        displayName: 'Contact Name',
        name: 'contactName',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendContact'],
          },
        },
        description: 'Name of the contact',
      },
      {
        displayName: 'Contact Phone',
        name: 'contactPhone',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendContact'],
          },
        },
        description: 'Phone number of the contact',
      },

      // Send Poll Fields
      {
        displayName: 'Poll Question',
        name: 'pollMessage',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendPoll'],
          },
        },
        description: 'Question of the poll',
      },
      {
        displayName: 'Poll Options',
        name: 'pollOptions',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendPoll'],
          },
        },
        description: 'Comma-separated poll options (e.g. Blue,Green,Red)',
      },
      {
        displayName: 'Max Options',
        name: 'pollMaxOptions',
        type: 'number',
        default: 1,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendPoll'],
          },
        },
        description: 'Maximum number of options that can be selected',
      },

      // Send Pix Button Fields
      {
        displayName: 'Pix Key',
        name: 'pixKey',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Pix key (email, CPF, CNPJ, phone or random key) or copy-paste code',
      },
      {
        displayName: 'Pix Key Type',
        name: 'pixKeyType',
        type: 'options',
        options: [
          { name: 'CNPJ', value: 'CNPJ' },
          { name: 'CPF', value: 'CPF' },
          { name: 'Email', value: 'EMAIL' },
          { name: 'Phone', value: 'PHONE' },
          { name: 'Random Key (EVP)', value: 'EVP' },
        ],
        default: 'EMAIL',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Type of the Pix key',
      },
      {
        displayName: 'Merchant Name',
        name: 'pixMerchantName',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Business name shown on the payment card',
      },
      {
        displayName: 'Amount',
        name: 'pixTotalAmount',
        type: 'number',
        default: 0,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Amount shown on the payment card (0 lets the payer type the value)',
      },
      {
        displayName: 'Description',
        name: 'pixDescription',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Item/charge description shown on the payment card',
      },
      {
        displayName: 'Document URL',
        name: 'pixDocumentUrl',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonPix'],
          },
        },
        description: 'Optional invoice PDF URL (changes the format to document + copy button)',
      },

      // Send Button List Fields
      {
        displayName: 'Message',
        name: 'buttonListMessage',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonList'],
          },
        },
        description: 'Text of the message shown above the buttons',
      },
      {
        displayName: 'Buttons',
        name: 'buttonListButtons',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonList'],
          },
        },
        description: 'Comma-separated button labels, up to 3 (e.g. "Yes,No,Talk to support")',
      },
      {
        displayName: 'Image URL',
        name: 'buttonListImage',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonList'],
          },
        },
        description: 'Optional image URL shown as header',
      },

      // Send OTP Button Fields
      {
        displayName: 'Message',
        name: 'otpMessage',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonOtp'],
          },
        },
        description: 'Text of the message',
      },
      {
        displayName: 'Code',
        name: 'otpCode',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonOtp'],
          },
        },
        description: 'Code copied when the button is tapped',
      },
      {
        displayName: 'Button Text',
        name: 'otpButtonText',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonOtp'],
          },
        },
        description: 'Label of the copy button (default: "Copy code")',
      },

      // Send Button Actions Fields
      {
        displayName: 'Message',
        name: 'buttonActionsMessage',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonActions'],
          },
        },
        description: 'Text of the message shown above the buttons',
      },
      {
        displayName: 'Buttons (JSON)',
        name: 'buttonActionsJson',
        type: 'json',
        default:
          '[\n  { "id": "1", "type": "URL", "label": "Open site", "url": "https://example.com" },\n  { "id": "2", "type": "REPLY", "label": "Talk to us" }\n]',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonActions'],
          },
        },
        description:
          'Array of buttons. Types: URL (with "URL"), CALL (with "phone"), REPLY, COPY (with "code").',
      },
      {
        displayName: 'Title',
        name: 'buttonActionsTitle',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonActions'],
          },
        },
        description: 'Optional title shown above the message',
      },
      {
        displayName: 'Footer',
        name: 'buttonActionsFooter',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendButtonActions'],
          },
        },
        description: 'Optional footer shown below the message',
      },

      // Send Carousel Fields
      {
        displayName: 'Message',
        name: 'carouselMessage',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendCarousel'],
          },
        },
        description: 'Text of the message shown above the carousel',
      },
      {
        displayName: 'Cards (JSON)',
        name: 'carouselJson',
        type: 'json',
        default:
          '[\n  {\n    "text": "Product 1 - $99",\n    "image": "https://example.com/product1.jpg",\n    "buttons": [ { "id": "buy1", "label": "Buy", "type": "REPLY" } ]\n  }\n]',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendCarousel'],
          },
        },
        description: 'Array of carousel cards, each with text, image and buttons',
      },

      // Send Link Fields
      {
        displayName: 'Link URL',
        name: 'linkUrl',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLink'],
          },
        },
        description: 'URL of the link',
      },
      {
        displayName: 'Link Message',
        name: 'linkMessage',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLink'],
          },
        },
        description: 'Message sent along with the link',
      },
      {
        displayName: 'Title',
        name: 'title',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLink'],
          },
        },
        description: 'Title of the link preview',
      },
      {
        displayName: 'Link Description',
        name: 'linkDescription',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['sendLink'],
          },
        },
        description: 'Description of the link preview',
      },

      // Delete Message Fields
      {
        displayName: 'Message ID',
        name: 'messageId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['message'],
            operation: ['deleteMessage'],
          },
        },
        description: 'ID of the message to delete',
      },

      // =====================================
      // GROUP OPERATIONS
      // =====================================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: {
          show: {
            resource: ['group'],
          },
        },
        options: [
          {
            name: 'Add Participant',
            value: 'addParticipant',
            description: 'Add a participant to the group',
            action: 'Add participant',
          },
          {
            name: 'Approve Participant',
            value: 'approveParticipant',
            description: 'Approve a pending participant',
            action: 'Approve participant',
          },
          {
            name: 'Create Group',
            value: 'createGroup',
            description: 'Create a new group',
            action: 'Create group',
          },
          {
            name: 'Demote Admin',
            value: 'removeAdmin',
            description: 'Demote an admin',
            action: 'Demote admin',
          },
          {
            name: 'Get Invite Link',
            value: 'getInviteLink',
            description: 'Get the group invite link',
            action: 'Get invite link',
          },
          {
            name: 'Get Metadata',
            value: 'getMetadata',
            description: 'Get group information',
            action: 'Get metadata',
          },
          {
            name: 'Leave Group',
            value: 'leaveGroup',
            description: 'Leave the group',
            action: 'Leave group',
          },
          {
            name: 'List Groups',
            value: 'listGroups',
            description: 'List all groups',
            action: 'List groups',
          },
          {
            name: 'Promote to Admin',
            value: 'addAdmin',
            description: 'Promote a participant to admin',
            action: 'Promote to admin',
          },
          {
            name: 'Redefine Invite Link',
            value: 'redefineInviteLink',
            description: 'Reset the group invite link',
            action: 'Redefine invite link',
          },
          {
            name: 'Reject Participant',
            value: 'rejectParticipant',
            description: 'Reject a pending participant',
            action: 'Reject participant',
          },
          {
            name: 'Remove Participant',
            value: 'removeParticipant',
            description: 'Remove a participant from the group',
            action: 'Remove participant',
          },
          {
            name: 'Update Description',
            value: 'updateDescription',
            description: 'Update the group description',
            action: 'Update description',
          },
          {
            name: 'Update Name',
            value: 'updateName',
            description: 'Update the group name',
            action: 'Update name',
          },
          {
            name: 'Update Photo',
            value: 'updatePhoto',
            description: 'Update the group photo',
            action: 'Update photo',
          },
          {
            name: 'Update Settings',
            value: 'updateSettings',
            description: 'Update the group settings',
            action: 'Update settings',
          },
        ],
        default: 'listGroups',
      },

      // Group ID Field
      {
        displayName: 'Group ID',
        name: 'groupId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: [
              'getMetadata',
              'addParticipant',
              'removeParticipant',
              'addAdmin',
              'removeAdmin',
              'leaveGroup',
              'updateName',
              'updateDescription',
              'updatePhoto',
              'approveParticipant',
              'rejectParticipant',
              'getInviteLink',
              'redefineInviteLink',
              'updateSettings',
            ],
          },
        },
        description: 'Group ID (e.g. 5511999999999-1234567890@g.us)',
      },

      // Create Group Fields
      {
        displayName: 'Group Name',
        name: 'groupName',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['createGroup', 'updateName'],
          },
        },
        description: 'Name of the group',
      },
      {
        displayName: 'Participants',
        name: 'phones',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: [
              'createGroup',
              'addParticipant',
              'removeParticipant',
              'addAdmin',
              'removeAdmin',
              'approveParticipant',
              'rejectParticipant',
            ],
          },
        },
        description: 'Comma-separated phone numbers (e.g. 5511999999999,5511888888888)',
      },

      // Update Description Field
      {
        displayName: 'Description',
        name: 'description',
        type: 'string',
        typeOptions: {
          rows: 3,
        },
        default: '',
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updateDescription'],
          },
        },
        description: 'Description of the group',
      },

      {
        displayName: 'Group Photo URL',
        name: 'groupPhoto',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updatePhoto'],
          },
        },
        description: 'URL of the image to use as the group photo',
      },

      {
        displayName: 'Page',
        name: 'page',
        type: 'number',
        default: 0,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['listGroups'],
          },
        },
        description: 'Page number (optional)',
      },
      {
        displayName: 'Page Size',
        name: 'pageSize',
        type: 'number',
        default: 0,
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['listGroups'],
          },
        },
        description: 'Number of groups per page (optional)',
      },

      {
        displayName: 'Admin Only Message',
        name: 'adminOnlyMessage',
        type: 'options',
        options: [
          { name: 'Do Not Change', value: '' },
          { name: 'Yes', value: 'true' },
          { name: 'No', value: 'false' },
        ],
        default: '',
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updateSettings'],
          },
        },
        description: 'Whether only admins can send messages',
      },
      {
        displayName: 'Admin Only Settings',
        name: 'adminOnlySettings',
        type: 'options',
        options: [
          { name: 'Do Not Change', value: '' },
          { name: 'Yes', value: 'true' },
          { name: 'No', value: 'false' },
        ],
        default: '',
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updateSettings'],
          },
        },
        description: 'Whether only admins can change the group settings',
      },
      {
        displayName: 'Require Admin Approval',
        name: 'requireAdminApproval',
        type: 'options',
        options: [
          { name: 'Do Not Change', value: '' },
          { name: 'Yes', value: 'true' },
          { name: 'No', value: 'false' },
        ],
        default: '',
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updateSettings'],
          },
        },
        description: 'Whether joining the group requires admin approval',
      },
      {
        displayName: 'Admin Only Add Member',
        name: 'adminOnlyAddMember',
        type: 'options',
        options: [
          { name: 'Do Not Change', value: '' },
          { name: 'Yes', value: 'true' },
          { name: 'No', value: 'false' },
        ],
        default: '',
        displayOptions: {
          show: {
            resource: ['group'],
            operation: ['updateSettings'],
          },
        },
        description: 'Whether only admins can add members',
      },

      // =====================================
      // WEBHOOK OPERATIONS
      // =====================================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: {
          show: {
            resource: ['webhook'],
          },
        },
        options: [
          {
            name: 'Set Webhook',
            value: 'setWebhook',
            description: 'Set the URL for received-message callbacks',
            action: 'Set webhook',
          },
          {
            name: 'Get Webhook',
            value: 'getWebhook',
            description: 'Get the stored received-message webhook URL',
            action: 'Get webhook',
          },
          {
            name: 'Delete Webhook',
            value: 'deleteWebhook',
            description: 'Clear the received-message webhook URL',
            action: 'Delete webhook',
          },
        ],
        default: 'getWebhook',
      },

      // Webhook URL Field
      {
        displayName: 'Webhook URL',
        name: 'webhookUrl',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['webhook'],
            operation: ['setWebhook'],
          },
        },
        description: 'Production URL that will receive incoming-message callbacks',
      },

      // Check Phones Fields (Instance)
      {
        displayName: 'Phone Numbers',
        name: 'phonesToCheck',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            resource: ['instance'],
            operation: ['checkPhones'],
          },
        },
        description: 'Comma-separated phone numbers (e.g. 5511999999999,5511888888888)',
      },

      // =====================================
      // MESSAGE BUFFER (instance: setMessageBuffer)
      // =====================================
      // Nobody writes a paragraph on WhatsApp — people send "hi", "you there?",
      // "how much is it?" as three messages, and an AI agent answers three times.
      // These fields configure the grouping so it arrives as a single webhook call.
      {
        displayName: 'Window (Seconds)',
        name: 'bufferWindowSeconds',
        type: 'number',
        default: 8,
        typeOptions: { minValue: 1, maxValue: 20 },
        displayOptions: {
          show: { resource: ['instance'], operation: ['setMessageBuffer'] },
        },
        description:
          'Silence window. Restarts on every new message, so delivery happens when the person stops typing.',
      },
      {
        displayName: 'Max Wait (Seconds)',
        name: 'bufferMaxWaitSeconds',
        type: 'number',
        default: 30,
        typeOptions: { minValue: 1, maxValue: 30 },
        displayOptions: {
          show: { resource: ['instance'], operation: ['setMessageBuffer'] },
        },
        description:
          'Hard ceiling from the first message, so someone typing non-stop cannot postpone delivery forever',
      },
      {
        displayName: 'Max Messages',
        name: 'bufferMaxMessages',
        type: 'number',
        default: 10,
        typeOptions: { minValue: 2, maxValue: 50 },
        displayOptions: {
          show: { resource: ['instance'], operation: ['setMessageBuffer'] },
        },
        description: 'Deliver immediately once this many messages pile up',
      },
      {
        displayName: 'Mode',
        name: 'bufferMode',
        type: 'options',
        default: 'concat',
        options: [
          {
            name: 'Concat (Recommended)',
            value: 'concat',
            description: 'Joins the texts into one message, keeping the usual payload shape',
          },
          {
            name: 'Batch',
            value: 'batch',
            description: 'Adds a bufferedMessages array — changes the payload shape',
          },
        ],
        displayOptions: {
          show: { resource: ['instance'], operation: ['setMessageBuffer'] },
        },
        description:
          'Concat keeps your existing flow working untouched; batch requires handling a new array',
      },
      // =====================================
      // AUDIO TRANSCRIPTION (instance: setTranscription)
      // =====================================
      // Half of every WhatsApp conversation in Brazil is voice notes, and an AI
      // agent cannot listen. The key is YOURS: the provider cost lands on your
      // own OpenAI account and Wafly charges nothing for it.
      {
        displayName: 'OpenAI API Key',
        name: 'transcriptionApiKey',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        displayOptions: {
          show: { resource: ['instance'], operation: ['setTranscription'] },
        },
        description:
          'Your own OpenAI key. Stored encrypted and never returned by the API. Leave empty to keep the key already registered.',
      },
      {
        displayName: 'Max Audio (Seconds)',
        name: 'transcriptionMaxAudioSeconds',
        type: 'number',
        default: 300,
        typeOptions: { minValue: 5, maxValue: 1500 },
        displayOptions: {
          show: { resource: ['instance'], operation: ['setTranscription'] },
        },
        description: 'Longer audios are skipped, protecting you from unexpected cost',
      },
      {
        displayName: 'Monthly Cap (Minutes)',
        name: 'transcriptionMonthlyCap',
        type: 'number',
        default: 500,
        typeOptions: { minValue: 1 },
        displayOptions: {
          show: { resource: ['instance'], operation: ['setTranscription'] },
        },
        description: 'Spend limit. Once reached, transcription stops until the month rolls over.',
      },
      {
        displayName: 'Also Send Transcript as Text',
        name: 'transcriptionMirrorToText',
        type: 'boolean',
        default: false,
        displayOptions: {
          show: { resource: ['instance'], operation: ['setTranscription'] },
        },
        description:
          'Adds the successful transcript to text.message while keeping audio and transcription in the same webhook. Useful for existing text-only AI flows.',
      },
      {
        displayName: 'Include Groups',
        name: 'bufferIncludeGroups',
        type: 'boolean',
        default: false,
        displayOptions: {
          show: { resource: ['instance'], operation: ['setMessageBuffer'] },
        },
        description:
          'Whether to group messages in group chats too. Grouping is per participant, so different people never get merged.',
      },
      ...UNIFIED_NODE_PROPERTIES,
      // GENERATED_NODE_PROPERTIES:START
      // Additional operations generated from the central endpoint schema.
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['messageExtra'] } },
        options: [
          { name: 'Pin Message', value: 'pinMessage', action: 'Pin message' },
          { name: 'Send Contacts', value: 'sendContacts', action: 'Send contacts' },
          { name: 'Send Document', value: 'sendDocument', action: 'Send document' },
          { name: 'Send Event', value: 'sendEvent', action: 'Send event' },
          { name: 'Send GIF', value: 'sendGif', action: 'Send GIF' },
          { name: 'Send Option List', value: 'sendOptionList', action: 'Send option list' },
          { name: 'Send Round Video (PTV)', value: 'sendPtv', action: 'Send round video (PTV)' },
        ],
        default: 'pinMessage',
      },
      {
        displayName: 'Type',
        name: 'gp_type',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['messageExtra'], operation: ['sendDocument'] } },
        description: 'Value for {type} in the request path',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['messageExtra'], operation: ['pinMessage', 'sendContacts', 'sendDocument', 'sendEvent', 'sendGif', 'sendOptionList', 'sendPtv'] } },
        description: 'Request body. Fields expected per operation: pinMessage → phone*, messageId*, messageAction*, pinMessageDuration*, sender | sendContacts → phone*, contactPhone, contactName, contacts | sendDocument → phone*, document*, fileName, caption, messageId | sendEvent → phone*, event*, messageId, editMessageId, fromMe, mentioned | sendGif → phone*, gif*, caption, messageId, fromMe, mentioned | sendOptionList → phone*, message*, optionList*, messageId, mentioned | sendPtv → phone*, ptv*, messageId, fromMe, mentioned.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['groupExtra'] } },
        options: [
          { name: 'Get Group Invite Link', value: 'groupInviteLink', action: 'Get group invite link' },
          { name: 'Update Group Photo From URL', value: 'groupPhotoUrl', action: 'Update group photo from URL' },
        ],
        default: 'groupInviteLink',
      },
      {
        displayName: 'Group_id',
        name: 'gq_group_id',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['groupExtra'], operation: ['groupInviteLink'] } },
        description: 'Value for group_id in the request query',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['groupExtra'], operation: ['groupPhotoUrl'] } },
        description: 'Request body. Fields expected per operation: groupPhotoUrl → groupId*, photoUrl, image.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['newsletter'] } },
        options: [
          { name: 'Accept Admin Invite', value: 'newsletterAcceptAdminInvite', action: 'Accept admin invite' },
          { name: 'Create Newsletter', value: 'createNewsletter', action: 'Create newsletter' },
          { name: 'Delete Newsletter', value: 'deleteNewsletter', action: 'Delete newsletter' },
          { name: 'Follow Newsletter', value: 'followNewsletter', action: 'Follow newsletter' },
          { name: 'Get Newsletter Metadata', value: 'newsletterMetadata', action: 'Get newsletter metadata' },
          { name: 'List Newsletters', value: 'listNewsletters', action: 'List newsletters' },
          { name: 'Mute Newsletter', value: 'muteNewsletter', action: 'Mute newsletter' },
          { name: 'Remove Newsletter Admin', value: 'newsletterRemoveAdmin', action: 'Remove newsletter admin' },
          { name: 'Revoke Admin Invite', value: 'newsletterRevokeAdminInvite', action: 'Revoke admin invite' },
          { name: 'Search Newsletters', value: 'searchNewsletter', action: 'Search newsletters' },
          { name: 'Transfer Newsletter Ownership', value: 'newsletterTransferOwnership', action: 'Transfer newsletter ownership' },
          { name: 'Unfollow Newsletter', value: 'unfollowNewsletter', action: 'Unfollow newsletter' },
          { name: 'Unmute Newsletter', value: 'unmuteNewsletter', action: 'Unmute newsletter' },
          { name: 'Update Newsletter Description', value: 'updateNewsletterDescription', action: 'Update newsletter description' },
          { name: 'Update Newsletter Name', value: 'updateNewsletterName', action: 'Update newsletter name' },
          { name: 'Update Newsletter Picture', value: 'updateNewsletterPicture', action: 'Update newsletter picture' },
          { name: 'Update Newsletter Settings', value: 'newsletterSettings', action: 'Update newsletter settings' },
        ],
        default: 'newsletterAcceptAdminInvite',
      },
      {
        displayName: 'Newsletter ID',
        name: 'gp_newsletterId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['newsletter'], operation: ['newsletterAcceptAdminInvite', 'newsletterMetadata', 'newsletterRemoveAdmin', 'newsletterRevokeAdminInvite', 'newsletterTransferOwnership', 'newsletterSettings'] } },
        description: 'Value for {newsletterId} in the request path',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['newsletter'], operation: ['newsletterAcceptAdminInvite', 'createNewsletter', 'followNewsletter', 'muteNewsletter', 'newsletterRemoveAdmin', 'newsletterRevokeAdminInvite', 'searchNewsletter', 'newsletterTransferOwnership', 'unfollowNewsletter', 'unmuteNewsletter', 'updateNewsletterDescription', 'updateNewsletterName', 'updateNewsletterPicture', 'newsletterSettings'] } },
        description: 'Request body. Fields expected per operation: createNewsletter → name*, description | followNewsletter → id* | muteNewsletter → id* | newsletterRemoveAdmin → phone* | newsletterRevokeAdminInvite → phone* | searchNewsletter → limit, view, searchText, filters | newsletterTransferOwnership → phone* | unfollowNewsletter → id* | unmuteNewsletter → id* | updateNewsletterDescription → id*, description* | updateNewsletterName → id*, name* | updateNewsletterPicture → id*, pictureUrl* | newsletterSettings → reactionCodes.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['instanceExtra'] } },
        options: [
          { name: 'Get Pairing Code (GET)', value: 'pairingCode', action: 'Get pairing code (GET)' },
          { name: 'Get Pairing Code (POST)', value: 'pairingCodePost', action: 'Get pairing code (POST)' },
          { name: 'Get Passkey Challenge (WebAuthn)', value: 'passkeyChallenge', action: 'Get passkey challenge webauthn' },
          { name: 'Get QR Code Image', value: 'getQrCode', action: 'Get QR code image' },
          { name: 'Restart With Disconnect', value: 'restartWithDisconnect', action: 'Restart with disconnect' },
          { name: 'Send Passkey Assertion', value: 'passkeyResponse', action: 'Send passkey assertion' },
        ],
        default: 'pairingCode',
      },
      {
        displayName: 'Phone',
        name: 'gq_phone',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['instanceExtra'], operation: ['pairingCode', 'pairingCodePost'] } },
        description: 'WhatsApp phone number in international format, including country code (e.g. 5511999999999)',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['instanceExtra'], operation: ['restartWithDisconnect', 'passkeyResponse'] } },
        description: 'Request body. Fields expected per operation: restartWithDisconnect → connected.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['chat'] } },
        options: [
          { name: 'Get Chat Metadata', value: 'chatMetadata', action: 'Get chat metadata' },
          { name: 'List Chats', value: 'listChats', action: 'List chats' },
          { name: 'Mark Chat Read or Unread', value: 'modifyChat', action: 'Mark chat read or unread' },
        ],
        default: 'chatMetadata',
      },
      {
        displayName: 'Phone',
        name: 'gp_phone',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['chat'], operation: ['chatMetadata'] } },
        description: 'Value for {phone} in the request path',
      },
      {
        displayName: 'Page',
        name: 'gq_page',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['chat'], operation: ['listChats'] } },
        description: 'Value for page in the request query',
      },
      {
        displayName: 'Page Size',
        name: 'gq_pageSize',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['chat'], operation: ['listChats'] } },
        description: 'Value for pageSize in the request query',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['chat'], operation: ['modifyChat'] } },
        description: 'Request body. Fields expected per operation: modifyChat → phone*, action*.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['community'] } },
        options: [
          { name: 'Create Community', value: 'createCommunity', action: 'Create community' },
          { name: 'Deactivate Community', value: 'deleteCommunity', action: 'Deactivate community' },
          { name: 'Get Community Metadata', value: 'communityMetadata', action: 'Get community metadata' },
          { name: 'Link Groups To Community', value: 'linkCommunity', action: 'Link groups to community' },
          { name: 'List Communities', value: 'listCommunities', action: 'List communities' },
          { name: 'Unlink Groups From Community', value: 'unlinkCommunity', action: 'Unlink groups from community' },
          { name: 'Update Community Settings', value: 'communitySettings', action: 'Update community settings' },
        ],
        default: 'createCommunity',
      },
      {
        displayName: 'Community ID',
        name: 'gp_communityId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['community'], operation: ['deleteCommunity', 'communityMetadata'] } },
        description: 'Value for {communityId} in the request path',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['community'], operation: ['createCommunity', 'linkCommunity', 'unlinkCommunity', 'communitySettings'] } },
        description: 'Request body. Fields expected per operation: createCommunity → name*, description, participants | linkCommunity → communityId*, groupsPhones* | unlinkCommunity → communityId*, groupsPhones* | communitySettings → communityId*, whoCanAddNewGroups*.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['partner'] } },
        options: [
          { name: 'Create Instance (Partner)', value: 'partnerCreateInstance', action: 'Create instance partner' },
        ],
        default: 'partnerCreateInstance',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['partner'], operation: ['partnerCreateInstance'] } },
        description: 'Request body. Fields expected per operation: partnerCreateInstance → receivedCallbackUrl, deliveryCallbackUrl, disconnectedCallbackUrl, messageStatusCallbackUrl.',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['call'] } },
        options: [
          { name: 'Accept Call', value: 'callAccept', action: 'Accept call' },
          { name: 'Attach Call Transcript', value: 'callTranscriptPost', action: 'Attach call transcript' },
          { name: 'Download Call Recording', value: 'callRecording', action: 'Download call recording' },
          { name: 'Get Call Handling Config', value: 'callConfigGet', action: 'Get call handling config' },
          { name: 'Get Call Transcript', value: 'callTranscriptGet', action: 'Get call transcript' },
          { name: 'Play Audio on Call', value: 'callPlay', action: 'Play audio on call' },
          { name: 'Reject Call', value: 'callReject', action: 'Reject call' },
          { name: 'Set Incoming Call Handling', value: 'callConfigSet', action: 'Set incoming call handling' },
          { name: 'Speak Text on Call (TTS)', value: 'callSay', action: 'Speak text on call (TTS)' },
          { name: 'Start Call', value: 'callStart', action: 'Start call' },
          { name: 'Start Call Recording', value: 'callRecordStart', action: 'Start call recording' },
          { name: 'Stop Call Recording', value: 'callRecordStop', action: 'Stop call recording' },
          { name: 'Terminate Call', value: 'callTerminate', action: 'Terminate call' },
          { name: 'WebRTC Bridge', value: 'callWebrtc', action: 'Webrtc bridge' },
        ],
        default: 'callAccept',
      },
      {
        displayName: 'Call ID',
        name: 'gp_callId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['call'], operation: ['callTranscriptPost', 'callRecording', 'callTranscriptGet', 'callRecordStart', 'callRecordStop'] } },
        description: 'Value for {callId} in the request path',
      },
      {
        displayName: 'Body (JSON)',
        name: 'gp_body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { resource: ['call'], operation: ['callAccept', 'callTranscriptPost', 'callPlay', 'callReject', 'callConfigSet', 'callSay', 'callStart', 'callRecordStart', 'callRecordStop', 'callTerminate', 'callWebrtc'] } },
        description: 'Request body. Fields expected per operation: callAccept → callId* | callTranscriptPost → segments* | callPlay → callId*, url, base64, hangupAfter | callReject → callId* | callConfigSet → onIncoming*, mp3, ai, human | callSay → callId*, text*, voiceId, hangupAfter | callStart → phone*, video, mp3Url, mp3Base64, hangupAfter | callTerminate → callId* | callWebrtc → callId*, sdpOffer*.',
      },
      // GENERATED_NODE_PROPERTIES:END
    ],
    usableAsTool: true,
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: IDataObject[] = [];
    const credentials = await this.getCredentials('waflyApi');

    const baseUrl = credentials.baseUrl as string;
    const instance = credentials.instance as string;
    const token = credentials.token as string;
    const productApiUrl = String(credentials.productApiUrl ?? '').trim().replace(/\/+$/, '');
    const productApiAccessToken = String(credentials.productApiAccessToken ?? '').trim();

    for (let i = 0; i < items.length; i++) {
      try {
        const resource = this.getNodeParameter('resource', i) as string;
        const operation = this.getNodeParameter('operation', i) as string;

        let endpoint = '';
        let method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET';
        let body: IDataObject = {};
        const query: IDataObject = {};
        const unifiedResource = unifiedResources.has(resource);

        if (unifiedResource && (!productApiUrl || !productApiAccessToken)) {
          throw new NodeOperationError(
            this.getNode(),
            'Contacts, Conversations, and Results require Product API URL and Product API Access Token in the Wafly credential. The current API contract uses a Bearer JWT.',
          );
        }

        const productHeaders = unifiedResource
          ? { Authorization: `Bearer ${productApiAccessToken}` }
          : undefined;

        // =====================================
        // UNIFIED CONTACT OPERATIONS
        // =====================================
        if (resource === 'contact') {
          if (operation === 'listContacts') {
            endpoint = '/v1/contacts';
            query.page = this.getNodeParameter('contactPage', i, 1) as number;
            query.limit = this.getNodeParameter('contactLimit', i, 25) as number;
            const search = String(this.getNodeParameter('contactSearch', i, '') ?? '').trim();
            const listId = String(this.getNodeParameter('contactListId', i, '') ?? '').trim();
            const tag = String(this.getNodeParameter('contactTag', i, '') ?? '').trim();
            const connectionId = String(this.getNodeParameter('contactListConnectionId', i, '') ?? '').trim();
            if (search) query.search = search;
            if (listId) query.listId = listId;
            if (tag) query.tag = tag;
            if (connectionId) query.connectionId = connectionId;
          } else if (operation === 'getContact') {
            const contactId = String(this.getNodeParameter('unifiedContactId', i) ?? '').trim();
            endpoint = `/v1/contacts/${encodeURIComponent(contactId)}`;
          } else if (operation === 'upsertContact') {
            endpoint = '/v1/contacts/upsert';
            method = 'POST';
            const connectionId = String(this.getNodeParameter('contactConnectionId', i) ?? '').trim();
            const phone = String(this.getNodeParameter('contactPhone', i) ?? '').trim();
            const name = String(this.getNodeParameter('contactName', i, '') ?? '').trim();
            const email = String(this.getNodeParameter('contactEmail', i, '') ?? '').trim();
            const tags = compactList(String(this.getNodeParameter('contactTags', i, '') ?? ''));
            const listIds = compactList(String(this.getNodeParameter('contactListIds', i, '') ?? ''));
            const rawCustomFields = this.getNodeParameter('contactCustomFields', i, '{}') as string | object;
            const customFields = typeof rawCustomFields === 'string'
              ? JSON.parse(rawCustomFields || '{}')
              : rawCustomFields;
            if (!customFields || Array.isArray(customFields) || typeof customFields !== 'object') {
              throw new NodeOperationError(this.getNode(), 'Custom Fields must be a JSON object.');
            }
            body = { connectionId, phone };
            if (name) body.name = name;
            if (email) body.email = email;
            if (tags.length) body.tags = tags;
            if (listIds.length) body.listIds = listIds;
            if (Object.keys(customFields).length) body.customFields = customFields as IDataObject;
            const consentStatus = String(this.getNodeParameter('contactConsentStatus', i, 'NONE'));
            if (consentStatus !== 'NONE') {
              body.consent = {
                status: consentStatus,
                purpose: String(this.getNodeParameter('contactConsentPurpose', i) ?? '').trim(),
                source: String(this.getNodeParameter('contactConsentSource', i) ?? '').trim(),
                ...(String(this.getNodeParameter('contactConsentEvidence', i, '') ?? '').trim()
                  ? { evidenceRef: String(this.getNodeParameter('contactConsentEvidence', i, '')).trim() }
                  : {}),
              };
            }
          }
        }

        // =====================================
        // UNIFIED CONVERSATION OPERATIONS
        // =====================================
        else if (resource === 'conversation') {
          if (operation === 'listConversations') {
            endpoint = '/v1/conversations';
            query.page = this.getNodeParameter('conversationPage', i, 1) as number;
            query.limit = this.getNodeParameter('conversationLimit', i, 25) as number;
            const connectionId = String(this.getNodeParameter('conversationInstanceId', i, '') ?? '').trim();
            if (connectionId) query.instanceId = connectionId;
          } else {
            const conversationId = String(this.getNodeParameter('conversationId', i) ?? '').trim();
            const conversationPath = `/v1/conversations/${encodeURIComponent(conversationId)}`;
            if (operation === 'getConversation') {
              endpoint = conversationPath;
            } else if (operation === 'getConversationMessages') {
              endpoint = `${conversationPath}/messages`;
              query.page = this.getNodeParameter('conversationPage', i, 1) as number;
              query.limit = this.getNodeParameter('conversationLimit', i, 25) as number;
            } else if (operation === 'conversationEligibility') {
              endpoint = `${conversationPath}/eligibility`;
              query.messageType = this.getNodeParameter('conversationMessageType', i, 'TEXT') as string;
              const provider = String(this.getNodeParameter('conversationProvider', i, '') ?? '').trim();
              if (provider) query.provider = provider;
            } else if (operation === 'sendConversationText' || operation === 'sendConversationTemplate') {
              const messageType = operation === 'sendConversationText' ? 'TEXT' : 'TEMPLATE';
              const expectedProvider = operation === 'sendConversationTemplate'
                ? 'OFFICIAL'
                : String(this.getNodeParameter('conversationProvider', i, '') ?? '').trim();
              const eligibilityQuery: IDataObject = { messageType };
              if (expectedProvider) eligibilityQuery.provider = expectedProvider;
              const plan = await this.helpers.httpRequestWithAuthentication.call(
                this,
                'waflyApi',
                {
                  method: 'GET',
                  url: `${productApiUrl}${conversationPath}/eligibility`,
                  headers: productHeaders,
                  qs: eligibilityQuery,
                  json: true,
                },
              ) as IDataObject;
              const provider = String(plan?.provider ?? '');
              if (!['OFFICIAL', 'FLEX'].includes(provider)
                  || plan.providerFallback !== false
                  || plan.eligibleByPolicy !== true
                  || plan.dispatchReady !== true) {
                const reason = String(plan?.reasonCode ?? 'UNIFIED_MESSAGE_DISPATCH_UNAVAILABLE');
                throw new NodeOperationError(
                  this.getNode(),
                  eligibilityReason[reason] ?? `Wafly blocked the send during eligibility (${reason}). No message was sent.`,
                );
              }
              const idempotencyKey = String(this.getNodeParameter('conversationIdempotencyKey', i) ?? '').trim();
              if (!/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
                throw new NodeOperationError(
                  this.getNode(),
                  'Idempotency Key must contain 8-200 letters, numbers, dots, underscores, colons, or hyphens.',
                );
              }
              method = 'POST';
              if (operation === 'sendConversationText') {
                const text = String(this.getNodeParameter('conversationText', i) ?? '');
                if (!text.trim()) throw new NodeOperationError(this.getNode(), 'Enter the text to send.');
                endpoint = `${conversationPath}/messages`;
                body = { text, idempotencyKey };
              } else {
                const rawParameters = this.getNodeParameter('conversationTemplateParameters', i, '[]') as string | unknown[];
                const parameters = typeof rawParameters === 'string'
                  ? JSON.parse(rawParameters || '[]')
                  : rawParameters;
                if (!Array.isArray(parameters) || parameters.some((value) => typeof value !== 'string')) {
                  throw new NodeOperationError(this.getNode(), 'Template Parameters must be a JSON array of strings.');
                }
                endpoint = `${conversationPath}/template-messages`;
                body = {
                  templateId: String(this.getNodeParameter('conversationTemplateId', i) ?? '').trim(),
                  revision: this.getNodeParameter('conversationTemplateRevision', i, 1) as number,
                  parameters,
                  idempotencyKey,
                };
              }
            }
          }
        }

        // =====================================
        // UNIFIED RESULTS / EVENT OPERATIONS
        // =====================================
        else if (resource === 'results') {
          if (operation === 'messagingResults') {
            endpoint = '/v1/analytics/messaging';
            const from = String(this.getNodeParameter('resultsFrom', i) ?? '').trim();
            const to = String(this.getNodeParameter('resultsTo', i) ?? '').trim();
            const parsedFrom = parseApiDate(from);
            const parsedTo = parseApiDate(to);
            if (!parsedFrom || !parsedTo) {
              throw new NodeOperationError(this.getNode(), 'From and To must be valid dates.');
            }
            const inclusiveDays = Math.floor((parsedTo.timestamp - parsedFrom.timestamp) / 86_400_000) + 1;
            if (inclusiveDays < 1 || inclusiveDays > 366) {
              throw new NodeOperationError(this.getNode(), 'The results period must contain between 1 and 366 days.');
            }
            query.from = parsedFrom.date;
            query.to = parsedTo.date;
            const filters = {
              instanceId: String(this.getNodeParameter('resultsInstanceId', i, '') ?? '').trim(),
              provider: String(this.getNodeParameter('resultsProvider', i, '') ?? '').trim(),
              campaignId: String(this.getNodeParameter('resultsCampaignFilter', i, '') ?? '').trim(),
              conversationId: String(this.getNodeParameter('resultsConversationId', i, '') ?? '').trim(),
            };
            if (filters.campaignId && filters.conversationId) {
              throw new NodeOperationError(
                this.getNode(),
                'Filter by Campaign ID or Conversation ID, not both in the same results request.',
              );
            }
            for (const [key, value] of Object.entries(filters)) if (value) query[key] = value;
          } else {
            const campaignId = String(this.getNodeParameter('resultsCampaignId', i) ?? '').trim();
            const campaignPath = `/campaigns/${encodeURIComponent(campaignId)}`;
            if (operation === 'campaignOverview') {
              endpoint = `${campaignPath}/overview`;
            } else if (operation === 'campaignDeliveries') {
              endpoint = `${campaignPath}/deliveries`;
              query.status = this.getNodeParameter('resultsDeliveryStatus', i, 'DELIVERED') as string;
              query.limit = this.getNodeParameter('resultsLimit', i, 25) as number;
              const cursor = String(this.getNodeParameter('resultsCursor', i, '') ?? '').trim();
              if (cursor) query.cursor = cursor;
            }
          }
        }

        // =====================================
        // INSTANCE OPERATIONS
        // =====================================
        else if (resource === 'instance') {
          const basePath = `/instances/${instance}/token/${token}`;

          if (operation === 'getQrCode') {
            endpoint = `${basePath}/qr-code`;
            method = 'GET';
          } else if (operation === 'getCapabilities') {
            endpoint = `${basePath}/capabilities`;
            method = 'GET';
          } else if (operation === 'getStatus') {
            endpoint = `${basePath}/status`;
            method = 'GET';
          } else if (operation === 'connect') {
            endpoint = `${basePath}/connect`;
            method = 'POST';
          } else if (operation === 'disconnect') {
            endpoint = `${basePath}/disconnect`;
            method = 'GET';
          } else if (operation === 'restart') {
            endpoint = `${basePath}/restart`;
            method = 'GET';
          } else if (operation === 'getDevice') {
            endpoint = `${basePath}/device`;
            method = 'GET';
          } else if (operation === 'checkPhones') {
            endpoint = `${basePath}/phone-exists-batch`;
            method = 'POST';
            const phonesToCheck = this.getNodeParameter('phonesToCheck', i) as string;
            body = {
              phones: phonesToCheck.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'setMessageBuffer') {
            endpoint = `${basePath}/inbound-config`;
            method = 'PUT';
            // The API works in milliseconds, but seconds is what makes sense to
            // whoever is configuring "how long to wait for the person to finish
            // typing".
            body = {
              buffer: {
                enabled: true,
                window_ms: (this.getNodeParameter('bufferWindowSeconds', i) as number) * 1000,
                max_wait_ms: (this.getNodeParameter('bufferMaxWaitSeconds', i) as number) * 1000,
                max_messages: this.getNodeParameter('bufferMaxMessages', i) as number,
                mode: this.getNodeParameter('bufferMode', i) as string,
                include_groups: this.getNodeParameter('bufferIncludeGroups', i) as boolean,
              },
            };
          } else if (operation === 'getInboundConfig') {
            endpoint = `${basePath}/inbound-config`;
            method = 'GET';
          } else if (operation === 'deleteInboundConfig') {
            endpoint = `${basePath}/inbound-config`;
            method = 'DELETE';
          } else if (operation === 'setTranscription') {
            endpoint = `${basePath}/ai-config`;
            method = 'PUT';
            const key = (this.getNodeParameter('transcriptionApiKey', i, '') as string).trim();
            body = {
              provider: 'openai',
              // Empty key = keep the one already stored, so the cap can be
              // adjusted without pasting the secret into the workflow again.
              ...(key ? { api_key: key } : {}),
              transcription: {
                enabled: true,
                mirror_to_text: this.getNodeParameter('transcriptionMirrorToText', i) as boolean,
                max_audio_seconds: this.getNodeParameter(
                  'transcriptionMaxAudioSeconds',
                  i,
                ) as number,
                monthly_minutes_cap: this.getNodeParameter('transcriptionMonthlyCap', i) as number,
              },
            };
          } else if (operation === 'getAiConfig') {
            endpoint = `${basePath}/ai-config`;
            method = 'GET';
          } else if (operation === 'deleteAiConfig') {
            endpoint = `${basePath}/ai-config`;
            method = 'DELETE';
          }
        }

        // =====================================
        // MESSAGE OPERATIONS
        // =====================================
        else if (resource === 'message') {
          const basePath = `/instances/${instance}/token/${token}`;
          const phone = this.getNodeParameter('phone', i) as string;

          if (operation === 'sendText') {
            endpoint = `${basePath}/send-text`;
            method = 'POST';
            const message = this.getNodeParameter('message', i) as string;
            body = { phone, message };
          } else if (operation === 'sendImage') {
            endpoint = `${basePath}/send-image`;
            method = 'POST';
            const image = this.getNodeParameter('image', i) as string;
            const caption = this.getNodeParameter('caption', i, '') as string;
            body = { phone, image, caption };
          } else if (operation === 'sendVideo') {
            endpoint = `${basePath}/send-video`;
            method = 'POST';
            const video = this.getNodeParameter('video', i) as string;
            const caption = this.getNodeParameter('caption', i, '') as string;
            body = { phone, video, caption };
          } else if (operation === 'sendAudio') {
            endpoint = `${basePath}/send-audio`;
            method = 'POST';
            const audio = this.getNodeParameter('audio', i) as string;
            body = { phone, audio };
          } else if (operation === 'sendDocument') {
            endpoint = `${basePath}/send-document/pdf`;
            method = 'POST';
            const document = this.getNodeParameter('document', i) as string;
            const fileName = this.getNodeParameter('fileName', i, '') as string;
            const caption = this.getNodeParameter('caption', i, '') as string;
            body = { phone, document, fileName, caption };
          } else if (operation === 'sendLocation') {
            endpoint = `${basePath}/send-location`;
            method = 'POST';
            const latitude = this.getNodeParameter('latitude', i) as string;
            const longitude = this.getNodeParameter('longitude', i) as string;
            const address = this.getNodeParameter('address', i, '') as string;
            body = { phone, latitude, longitude, address };
          } else if (operation === 'sendContact') {
            endpoint = `${basePath}/send-contact`;
            method = 'POST';
            const contactName = this.getNodeParameter('contactName', i) as string;
            const contactPhone = this.getNodeParameter('contactPhone', i) as string;
            body = { phone, contactName, contactPhone };
          } else if (operation === 'sendPoll') {
            endpoint = `${basePath}/send-poll`;
            method = 'POST';
            const message = this.getNodeParameter('pollMessage', i) as string;
            const pollOptions = this.getNodeParameter('pollOptions', i) as string;
            const pollMaxOptions = this.getNodeParameter('pollMaxOptions', i) as number;
            const poll = pollOptions.split(',').map((opt) => ({ optionName: opt.trim() }));
            body = { phone, message, poll, pollMaxOptions };
          } else if (operation === 'sendLink') {
            endpoint = `${basePath}/send-link`;
            method = 'POST';
            const linkUrl = this.getNodeParameter('linkUrl', i) as string;
            const message = this.getNodeParameter('linkMessage', i, '') as string;
            const title = this.getNodeParameter('title', i, '') as string;
            const linkDescription = this.getNodeParameter('linkDescription', i, '') as string;
            body = { phone, linkUrl, message, title, linkDescription };
          } else if (operation === 'sendButtonPix') {
            endpoint = `${basePath}/send-button-pix`;
            method = 'POST';
            const pixKey = this.getNodeParameter('pixKey', i) as string;
            const type = this.getNodeParameter('pixKeyType', i) as string;
            const name = this.getNodeParameter('pixMerchantName', i, '') as string;
            const totalAmount = this.getNodeParameter('pixTotalAmount', i, 0) as number;
            const description = this.getNodeParameter('pixDescription', i, '') as string;
            const documentUrl = this.getNodeParameter('pixDocumentUrl', i, '') as string;
            body = { phone, pixKey, type };
            if (name) (body as Record<string, unknown>).name = name;
            if (totalAmount) (body as Record<string, unknown>).totalAmount = totalAmount;
            if (description) (body as Record<string, unknown>).description = description;
            if (documentUrl) (body as Record<string, unknown>).documentUrl = documentUrl;
          } else if (operation === 'sendButtonList') {
            endpoint = `${basePath}/send-button-list`;
            method = 'POST';
            const message = this.getNodeParameter('buttonListMessage', i) as string;
            const labels = this.getNodeParameter('buttonListButtons', i) as string;
            const image = this.getNodeParameter('buttonListImage', i, '') as string;
            const buttons = labels
              .split(',')
              .map((label, idx) => ({ id: String(idx + 1), label: label.trim() }))
              .filter((b) => b.label);
            const buttonList: Record<string, unknown> = { buttons };
            if (image) buttonList.image = image;
            body = { phone, message, buttonList };
          } else if (operation === 'sendButtonOtp') {
            endpoint = `${basePath}/send-button-otp`;
            method = 'POST';
            const message = this.getNodeParameter('otpMessage', i) as string;
            const code = this.getNodeParameter('otpCode', i) as string;
            const buttonText = this.getNodeParameter('otpButtonText', i, '') as string;
            body = { phone, message, code };
            if (buttonText) (body as Record<string, unknown>).buttonText = buttonText;
          } else if (operation === 'sendButtonActions') {
            endpoint = `${basePath}/send-button-actions`;
            method = 'POST';
            const message = this.getNodeParameter('buttonActionsMessage', i) as string;
            const title = this.getNodeParameter('buttonActionsTitle', i, '') as string;
            const footer = this.getNodeParameter('buttonActionsFooter', i, '') as string;
            const rawButtons = this.getNodeParameter('buttonActionsJson', i) as string | object;
            const buttonActions =
              typeof rawButtons === 'string' ? JSON.parse(rawButtons) : rawButtons;
            body = { phone, message, buttonActions };
            if (title) (body as Record<string, unknown>).title = title;
            if (footer) (body as Record<string, unknown>).footer = footer;
          } else if (operation === 'sendCarousel') {
            endpoint = `${basePath}/send-carousel`;
            method = 'POST';
            const message = this.getNodeParameter('carouselMessage', i, '') as string;
            const rawCards = this.getNodeParameter('carouselJson', i) as string | object;
            const carousel = typeof rawCards === 'string' ? JSON.parse(rawCards) : rawCards;
            body = { phone, carousel };
            if (message) (body as Record<string, unknown>).message = message;
          } else if (operation === 'deleteMessage') {
            endpoint = `${basePath}/delete-message`;
            method = 'DELETE';
            const messageId = this.getNodeParameter('messageId', i) as string;
            body = { phone, messageId };
          }
        }

        // =====================================
        // GROUP OPERATIONS
        // =====================================
        else if (resource === 'group') {
          const basePath = `/instances/${instance}/token/${token}`;

          if (operation === 'createGroup') {
            endpoint = `${basePath}/create-group`;
            method = 'POST';
            const groupName = this.getNodeParameter('groupName', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupName,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'listGroups') {
            endpoint = `${basePath}/groups`;
            method = 'GET';
            const page = this.getNodeParameter('page', i, 0) as number;
            const pageSize = this.getNodeParameter('pageSize', i, 0) as number;
            const queryParams: string[] = [];
            if (page > 0) {
              queryParams.push(`page=${page}`);
            }
            if (pageSize > 0) {
              queryParams.push(`pageSize=${pageSize}`);
            }
            if (queryParams.length > 0) {
              endpoint += `?${queryParams.join('&')}`;
            }
          } else if (operation === 'getMetadata') {
            endpoint = `${basePath}/group-metadata/${this.getNodeParameter('groupId', i)}`;
            method = 'GET';
          } else if (operation === 'addParticipant') {
            endpoint = `${basePath}/add-participant`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'removeParticipant') {
            endpoint = `${basePath}/remove-participant`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'addAdmin') {
            endpoint = `${basePath}/add-admin`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'removeAdmin') {
            endpoint = `${basePath}/remove-admin`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'leaveGroup') {
            endpoint = `${basePath}/leave-group`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            body = { groupId };
          } else if (operation === 'updateName') {
            endpoint = `${basePath}/update-group-name`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const groupName = this.getNodeParameter('groupName', i) as string;
            body = { groupId, groupName };
          } else if (operation === 'updateDescription') {
            endpoint = `${basePath}/update-group-description`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const description = this.getNodeParameter('description', i) as string;
            body = { groupId, description };
          } else if (operation === 'updatePhoto') {
            endpoint = `${basePath}/update-group-photo`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const groupPhoto = this.getNodeParameter('groupPhoto', i) as string;
            body = { groupId, groupPhoto };
          } else if (operation === 'approveParticipant') {
            endpoint = `${basePath}/approve-participant`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'rejectParticipant') {
            endpoint = `${basePath}/reject-participant`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            const phones = this.getNodeParameter('phones', i) as string;
            body = {
              groupId,
              phones: phones.split(',').map((p) => p.trim()),
            };
          } else if (operation === 'getInviteLink') {
            const groupId = this.getNodeParameter('groupId', i) as string;
            endpoint = `${basePath}/group/invite-link?group_id=${encodeURIComponent(groupId)}`;
            method = 'GET';
          } else if (operation === 'redefineInviteLink') {
            const groupId = this.getNodeParameter('groupId', i) as string;
            endpoint = `${basePath}/redefine-invitation-link/${encodeURIComponent(groupId)}`;
            method = 'POST';
          } else if (operation === 'updateSettings') {
            endpoint = `${basePath}/update-group-settings`;
            method = 'POST';
            const groupId = this.getNodeParameter('groupId', i) as string;
            // The bridge's UpdateGroupSettingsDTO requires "phone"; "groupId" is sent alongside for API consistency
            body = { phone: groupId, groupId };
            const adminOnlyMessage = this.getNodeParameter('adminOnlyMessage', i, '') as string;
            const adminOnlySettings = this.getNodeParameter('adminOnlySettings', i, '') as string;
            const requireAdminApproval = this.getNodeParameter(
              'requireAdminApproval',
              i,
              '',
            ) as string;
            const adminOnlyAddMember = this.getNodeParameter('adminOnlyAddMember', i, '') as string;
            if (adminOnlyMessage !== '') {
              body.adminOnlyMessage = adminOnlyMessage === 'true';
            }
            if (adminOnlySettings !== '') {
              body.adminOnlySettings = adminOnlySettings === 'true';
            }
            if (requireAdminApproval !== '') {
              body.requireAdminApproval = requireAdminApproval === 'true';
            }
            if (adminOnlyAddMember !== '') {
              body.adminOnlyAddMember = adminOnlyAddMember === 'true';
            }
          }
        }

        // =====================================
        // WEBHOOK OPERATIONS
        // =====================================
        else if (resource === 'webhook') {
          const basePath = `/instances/${instance}/token/${token}`;

          if (operation === 'setWebhook') {
            endpoint = `${basePath}/update-webhook-received`;
            method = 'PUT';
            const webhookUrl = (this.getNodeParameter('webhookUrl', i) as string).trim();
            if (!webhookUrl) {
              throw new NodeOperationError(this.getNode(), 'Enter the production webhook URL. To remove it, use Delete Webhook.');
            }
            body = { value: webhookUrl };
          } else if (operation === 'getWebhook') {
            endpoint = `${basePath}/webhook`;
            method = 'GET';
          } else if (operation === 'deleteWebhook') {
            endpoint = `${basePath}/update-webhook-received`;
            method = 'PUT';
            body = { value: '' };
          }
        }

        // Generated operations: if the resource:operation pair exists in the map
        // and no hand-written operation has set the endpoint, build the call from
        // the schema. This ordering is what gives the manual code precedence.
        const generated = GENERATED_OPERATIONS[`${resource}:${operation}`];
        if (generated && !endpoint) {
          let genPath = generated.path;
          for (const param of generated.pathParams) {
            const value = this.getNodeParameter(`gp_${param}`, i) as string;
            genPath = genPath.replace(`{${param}}`, encodeURIComponent(value));
          }
          // Partner endpoints do not live under /instances/{instance}/token/{token}.
          endpoint = generated.isPartner
            ? genPath
            : `/instances/${instance}/token/${token}${genPath}`;
          method = generated.method;
          for (const param of generated.queryParams) {
            let value = String(this.getNodeParameter(`gq_${param.name}`, i, '') ?? '').trim();
            // Workflows saved before 1.5.5 may still store the pairing phone in
            // gp_body. Keep accepting it, but send it where the bridge expects it.
            if (!value && generated.path === '/pairing-code' && param.name === 'phone') {
              const previousBody = this.getNodeParameter('gp_body', i, '{}');
              const parsed = typeof previousBody === 'string' ? JSON.parse(previousBody || '{}') : previousBody;
              if (parsed && typeof parsed === 'object' && 'phone' in parsed) {
                value = String(parsed.phone ?? '').trim();
              }
            }
            if (!value && param.required) {
              throw new NodeOperationError(this.getNode(), `The ${param.name} field is required for this operation.`);
            }
            if (value) query[param.name] = value;
          }
          if (generated.hasBody) {
            const raw = this.getNodeParameter('gp_body', i, '{}');
            body =
              typeof raw === 'string'
                ? (JSON.parse(raw || '{}') as IDataObject)
                : (raw as IDataObject);
          }
        }

        // Make the API request — the Client-Token header is injected by the credential's authenticate config
        const responseData = await this.helpers.httpRequestWithAuthentication.call(
          this,
          'waflyApi',
          {
            method,
            url: `${unifiedResource ? productApiUrl : baseUrl}${endpoint}`,
            headers: productHeaders,
            body: Object.keys(body).length > 0 ? body : undefined,
            qs: Object.keys(query).length > 0 ? query : undefined,
            json: true,
          },
        );
        // Callback updates return HTTP 204. Keep one valid n8n output item for
        // that successful empty response without inventing an API success flag.
        returnData.push(responseData == null || responseData === '' ? {} : responseData as IDataObject);
      } catch (error) {
        if (this.continueOnFail()) {
          // Do not echo error.message here — it contains the request URL with instance/token
          returnData.push({ error: 'Request failed. Check node credentials and configuration.' });
          continue;
        }
        if (error instanceof NodeOperationError) throw error;
        throw new NodeApiError(this.getNode(), error as JsonObject);
      }
    }

    return [this.helpers.returnJsonArray(returnData)];
  }
}
