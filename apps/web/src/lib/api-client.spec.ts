import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, setAccessToken, setSessionOrganization } from './api-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('api-client — sessão trocada em outra aba', () => {
  it('não repete o pedido se o refresh voltar de outra academia', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(new URL(url).pathname.replace('/api/v1', ''));
      return url.endsWith('/auth/refresh')
        ? json(200, { tokens: { accessToken: 'token-b' }, user: { organization: { id: 'org_b' } } })
        : json(401, {});
    }));
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    setAccessToken('token-a');
    setSessionOrganization('org_a');

    await expect(apiRequest('/people', { method: 'POST', body: {} })).rejects.toMatchObject({ statusCode: 401 });

    expect(calls).toEqual(['/people', '/auth/refresh']);
    expect(assign).toHaveBeenCalledWith('/admin');
  });
});
