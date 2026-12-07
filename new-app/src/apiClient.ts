export interface DeviceAuthTokens {
  accessToken: string;
  refreshToken: string;
}

export class MobileApiClient {
  constructor(private baseUrl: string, private tokens?: DeviceAuthTokens) {}

  setTokens(tokens: DeviceAuthTokens) {
    this.tokens = tokens;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Type': 'device',
      ...(init.headers as Record<string, string>),
    };
    if (this.tokens?.accessToken) {
      headers['Authorization'] = `Bearer ${this.tokens.accessToken}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'API request failed');
    }
    return json.data as T;
  }
}
