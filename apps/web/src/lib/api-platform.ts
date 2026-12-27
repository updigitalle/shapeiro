import {
  AcademyDetailSchema, CreatedAcademySchema, InviteLinkSchema, PlatformAcademyListSchema, PlatformInvoiceListSchema,
  PlatformOverviewSchema, PlatformPlanListSchema, PlatformSessionSchema,
  type AcademyDetail, type CreateAcademyRequest, type CreatedAcademy, type InviteLink, type ModuleKey, type PlatformAcademy,
  type PlatformInvoiceRow, type PlatformLoginInput, type PlatformOverview, type PlatformPlan, type PlatformSessionResponse, type UpdateAcademyInput,
  type UpdatePlatformPlanInput,
} from '@shapeiro/contracts';
import { API_BASE_URL, ShapeiroApiError, toShapeiroApiError } from './api-client';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT';

/** Sessão do vendedor: separada da sessão das academias, token só na memória. */
let accessToken: string | null = null;
let inflight: Promise<PlatformSessionResponse> | null = null;

async function send(path: string, method: Method, body?: unknown): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw toShapeiroApiError(response.status, payload, path);
  return payload;
}

function keep(payload: unknown): PlatformSessionResponse {
  const session = PlatformSessionSchema.parse(payload);
  accessToken = session.accessToken;
  return session;
}

/** Um refresh por vez, mesmo entre abas: repetir o cookie já gasto encerra a sessão. */
function refresh(): Promise<PlatformSessionResponse> {
  if (inflight) return inflight;
  const locked = navigator.locks.request('shapeiro-platform-refresh', () => send('/platform/auth/refresh', 'POST')) as Promise<unknown>;
  const pending = locked.then(keep).finally(() => { inflight = null; });
  inflight = pending;
  return pending;
}

async function authed(path: string, method: Method = 'GET', body?: unknown): Promise<unknown> {
  if (!accessToken) await refresh();
  try {
    return await send(path, method, body);
  } catch (error) {
    if (!(error instanceof ShapeiroApiError) || error.statusCode !== 401) throw error;
    await refresh();
    return send(path, method, body);
  }
}

export const platformApi = {
  async login(input: PlatformLoginInput): Promise<void> {
    keep(await send('/platform/auth/login', 'POST', input));
  },
  async logout(): Promise<void> {
    await send('/platform/auth/logout', 'POST');
    accessToken = null;
  },
  async overview(): Promise<PlatformOverview> {
    return PlatformOverviewSchema.parse(await authed('/platform/overview'));
  },
  async invoices(): Promise<PlatformInvoiceRow[]> {
    return PlatformInvoiceListSchema.parse(await authed('/platform/invoices')).items;
  },
  async plans(): Promise<PlatformPlan[]> {
    return PlatformPlanListSchema.parse(await authed('/platform/plans')).items;
  },
  async updatePlan(id: string, input: UpdatePlatformPlanInput): Promise<PlatformPlan[]> {
    return PlatformPlanListSchema.parse(await authed(`/platform/plans/${id}`, 'PATCH', input)).items;
  },
  async list(): Promise<PlatformAcademy[]> {
    return PlatformAcademyListSchema.parse(await authed('/platform/academies')).items;
  },
  async detail(id: string): Promise<AcademyDetail> {
    return AcademyDetailSchema.parse(await authed(`/platform/academies/${id}`));
  },
  async create(input: CreateAcademyRequest): Promise<CreatedAcademy> {
    return CreatedAcademySchema.parse(await authed('/platform/academies', 'POST', input));
  },
  async invite(id: string): Promise<InviteLink> {
    return InviteLinkSchema.parse(await authed(`/platform/academies/${id}/invite`, 'POST'));
  },
  async setBlocked(id: string, blocked: boolean): Promise<void> {
    await authed(`/platform/academies/${id}/${blocked ? 'block' : 'unblock'}`, 'POST');
  },
  async update(id: string, input: UpdateAcademyInput): Promise<AcademyDetail> {
    return AcademyDetailSchema.parse(await authed(`/platform/academies/${id}`, 'PATCH', input));
  },
  async setModules(id: string, modules: ModuleKey[]): Promise<AcademyDetail> {
    return AcademyDetailSchema.parse(await authed(`/platform/academies/${id}/modules`, 'PUT', { modules }));
  },
  async setPaid(invoiceId: string, paid: boolean): Promise<void> {
    await authed(`/platform/invoices/${invoiceId}/${paid ? 'pay' : 'unpay'}`, 'POST');
  },
  async resetLink(email: string): Promise<InviteLink> {
    return InviteLinkSchema.parse(await authed('/platform/accounts/reset-link', 'POST', { email }));
  },
};
