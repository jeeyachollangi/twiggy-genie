export interface ApiCallResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  code?: string;
}

export class CommerceApiClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
  }

  async request<T = unknown>(
    method: string,
    path: string,
    body?: Record<string, unknown>
  ): Promise<ApiCallResult<T>> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      'Content-Type': 'application/json',
    };

    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json as T,
        error: (json.message as string) || `Request failed with status ${res.status}`,
        code: (json.error as string) || 'API_ERROR',
      };
    }

    return { ok: true, status: res.status, data: json as T };
  }
}
