import {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  Icon,
  INodeProperties,
} from 'n8n-workflow';

export class WaflyApi implements ICredentialType {
  name = 'waflyApi';
  displayName = 'Wafly API';
  icon: Icon = 'file:wafly.svg';
  documentationUrl =
    'https://wafly.io/api-docs?utm_source=n8n&utm_medium=community_node&utm_campaign=n8n_integration&utm_content=credential_help';
  properties: INodeProperties[] = [
    {
      displayName: 'Client Token',
      name: 'clientToken',
      type: 'string',
      typeOptions: {
        password: true,
      },
      default: '',
      required: true,
      description: 'Client-Token provided by Wafly',
    },
    {
      displayName: 'Instance',
      name: 'instance',
      type: 'string',
      default: '',
      required: true,
      description: 'Name of the WhatsApp instance',
    },
    {
      displayName: 'Token',
      name: 'token',
      type: 'string',
      typeOptions: {
        password: true,
      },
      default: '',
      required: true,
      description: 'Token of the instance',
    },
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://wafly.com.br/api-bridge-whats',
      required: true,
      description: 'Base URL of the API',
    },
    {
      displayName: 'Product API URL',
      name: 'productApiUrl',
      type: 'string',
      default: 'https://wafly.com.br/api-managment',
      description:
        'Management API URL used by Contacts, Conversations, and Results. Existing Bridge operations keep using Base URL.',
    },
    {
      displayName: 'Product API Access Token',
      name: 'productApiAccessToken',
      type: 'string',
      typeOptions: {
        password: true,
      },
      default: '',
      description:
        'Bearer JWT from Wafly. Required only for Contacts, Conversations, and Results. JWT is the current contract; API key/service-account support will replace it later.',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        'Client-Token': '={{$credentials.clientToken}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl}}',
      url: '=/instances/{{$credentials.instance}}/token/{{$credentials.token}}/status',
      method: 'GET',
    },
  };
}
