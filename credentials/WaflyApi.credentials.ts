import {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  Icon,
  INodeProperties,
} from 'n8n-workflow';

// Kept in sync with package.json by hand. Reading package.json at runtime looks
// tidier but breaks once the file is published: the compiled credential sits in
// dist/credentials/, so the relative path differs between dev and the npm
// tarball. `npm run check-version` fails the build if these drift.
const PACKAGE_VERSION = '1.5.1';

export class WaflyApi implements ICredentialType {
  name = 'waflyApi';
  displayName = 'Wafly API';
  icon: Icon = 'file:wafly.svg';
  documentationUrl = 'https://wafly.com.br/docs';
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
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        'Client-Token': '={{$credentials.clientToken}}',
        // Identifies the caller as this node, the same way any SDK does. It
        // carries no data about the user or the workflow — it is what lets us
        // tell "someone is actually using the node" apart from npm download
        // counts, which are inflated by CI and mirrors.
        'User-Agent': `n8n-nodes-wafly/${PACKAGE_VERSION}`,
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
