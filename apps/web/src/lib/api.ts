import type { ChangeOwnPasswordInput } from '@shapeiro/contracts';
import {
  CreatedUserSchema,
  InviteInfoSchema,
  InviteLinkSchema,
  type CreatedUser,
  type InviteInfo,
  type InviteLink,
  LoginResultSchema,
  MyAcademiesResponseSchema,
  type LoginResult,
  type MyAcademiesResponse,
  type SelectAcademyInput,
} from '@shapeiro/contracts';
import {
  AuditLogListResponseSchema,
  HealthCheckResponseSchema,
  RoleSchema,
  UnitListResponseSchema,
  UserListResponseSchema,
  UserSchema,
  LoginResponseSchema,
  OrganizationModulesResponseSchema,
  OrganizationSchema,
  SessionResponseSchema,
  SessionUserSchema,
  UnitSchema,
} from '@shapeiro/contracts';
import type {
  AuditLogListResponse,
  AuditQuery,
  CreateUserInput,
  Role,
  UpdateUserInput,
  User,
  HealthCheckResponse,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  Organization,
  OrganizationModulesResponse,
  RefreshTokenResponse,
  SessionUser,
  Unit,
  UpdateOrganizationInput,
  UpdateOrganizationModulesInput,
  UpdateUnitInput,
} from '@shapeiro/contracts';
import {
  apiRequest,
  clearClientAuthState,
  performTokenRefresh,
  ShapeiroApiError,
  setAccessToken,
} from './api-client';

function extractSessionUser(payload: unknown): SessionUser {
  const wrapped = SessionResponseSchema.safeParse(payload);
  if (wrapped.success) {
    return wrapped.data.user;
  }
  return SessionUserSchema.parse(payload);
}

export const authApi = {
  /** Troca a própria senha; as outras sessões da pessoa são encerradas. */
  async changePassword(input: ChangeOwnPasswordInput): Promise<void> {
    await apiRequest<void>('/auth/password', { method: 'POST', body: input });
  },

  /** Devolve a sessão, ou a lista de academias quando a conta está em mais de uma. */
  async login(input: LoginRequest): Promise<LoginResult> {
    const raw = await apiRequest<unknown>('/auth/login', {
      method: 'POST',
      body: input,
      skipAuthRefresh: true,
    });
    const parsed = LoginResultSchema.parse(raw);
    if (!('choose' in parsed)) setAccessToken(parsed.tokens.accessToken);
    return parsed;
  },

  async selectAcademy(input: SelectAcademyInput): Promise<LoginResponse> {
    const raw = await apiRequest<unknown>('/auth/select', { method: 'POST', body: input, skipAuthRefresh: true });
    const parsed = LoginResponseSchema.parse(raw);
    setAccessToken(parsed.tokens.accessToken);
    return parsed;
  },

  async myAcademies(signal?: AbortSignal): Promise<MyAcademiesResponse> {
    return MyAcademiesResponseSchema.parse(await apiRequest<unknown>('/auth/organizations', { method: 'GET', signal }));
  },

  async switchAcademy(academyId: string): Promise<void> {
    await apiRequest<unknown>('/auth/switch', { method: 'POST', body: { academyId } });
  },

  async refresh(): Promise<RefreshTokenResponse | null> {
    return performTokenRefresh();
  },

  async getSession(): Promise<SessionUser> {
    try {
      const raw = await apiRequest<unknown>('/auth/me', {
        method: 'GET',
      });
      return extractSessionUser(raw);
    } catch (error) {
      if (error instanceof ShapeiroApiError && error.statusCode === 404) {
        const raw = await apiRequest<unknown>('/auth/session', {
          method: 'GET',
        });
        return extractSessionUser(raw);
      }
      throw error;
    }
  },

  async logout(input?: Partial<LogoutRequest>): Promise<void> {
    await apiRequest<unknown>('/auth/logout', {
      method: 'POST',
      body: { revokeAllSessions: input?.revokeAllSessions ?? false },
      skipAuthRefresh: true,
    });
    clearClientAuthState();
  },
};

export const organizationApi = {
  async get(signal?: AbortSignal): Promise<Organization> {
    const raw = await apiRequest<unknown>('/organization', {
      method: 'GET',
      signal,
    });
    return OrganizationSchema.parse(raw);
  },

  async update(input: UpdateOrganizationInput): Promise<Organization> {
    const raw = await apiRequest<unknown>('/organization', {
      method: 'PATCH',
      body: input,
    });
    return OrganizationSchema.parse(raw);
  },
};

export const unitsApi = {
  async list(signal?: AbortSignal): Promise<Unit[]> {
    const raw = await apiRequest<unknown>('/units', {
      method: 'GET',
      signal,
    });
    return UnitListResponseSchema.parse(raw).items;
  },

  async get(id: string, signal?: AbortSignal): Promise<Unit> {
    const raw = await apiRequest<unknown>(`/units/${encodeURIComponent(id)}`, {
      method: 'GET',
      signal,
    });
    return UnitSchema.parse(raw);
  },

  async update(id: string, input: UpdateUnitInput): Promise<Unit> {
    const raw = await apiRequest<unknown>(`/units/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
    return UnitSchema.parse(raw);
  },
};

export const modulesApi = {
  async list(signal?: AbortSignal): Promise<OrganizationModulesResponse> {
    const raw = await apiRequest<unknown>('/modules', { method: 'GET', signal });
    return OrganizationModulesResponseSchema.parse(raw);
  },

  async update(input: UpdateOrganizationModulesInput): Promise<OrganizationModulesResponse> {
    const raw = await apiRequest<unknown>('/modules', { method: 'PATCH', body: input });
    return OrganizationModulesResponseSchema.parse(raw);
  },
};

export const usersApi = {
  async list(signal?: AbortSignal): Promise<User[]> {
    const raw = await apiRequest<unknown>('/users', { method: 'GET', signal });
    return UserListResponseSchema.parse(raw);
  },

  async create(input: CreateUserInput): Promise<CreatedUser> {
    const raw = await apiRequest<unknown>('/users', { method: 'POST', body: input });
    return CreatedUserSchema.parse(raw);
  },

  /** Link novo para quem ainda não aceitou o convite. */
  async reinvite(id: string): Promise<InviteLink> {
    const raw = await apiRequest<unknown>(`/users/${encodeURIComponent(id)}/invite`, { method: 'POST' });
    return InviteLinkSchema.parse(raw);
  },

  async update(id: string, input: UpdateUserInput): Promise<User> {
    const raw = await apiRequest<unknown>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    });
    return UserSchema.parse(raw);
  },
};

export const invitesApi = {
  async info(token: string, signal?: AbortSignal): Promise<InviteInfo> {
    const raw = await apiRequest<unknown>(`/invites/${encodeURIComponent(token)}`, { method: 'GET', signal, skipAuthRefresh: true });
    return InviteInfoSchema.parse(raw);
  },

  async accept(token: string, password: string): Promise<void> {
    await apiRequest<void>(`/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: { password }, skipAuthRefresh: true });
  },
};

export const rolesApi = {
  async list(signal?: AbortSignal): Promise<Role[]> {
    const raw = await apiRequest<unknown>('/roles', { method: 'GET', signal });
    return RoleSchema.array().parse(raw);
  },
};

export const auditApi = {
  async list(query: Partial<AuditQuery>, signal?: AbortSignal): Promise<AuditLogListResponse> {
    const params = new URLSearchParams();
    if (query.take) params.set('take', String(query.take));
    if (query.cursor) params.set('cursor', query.cursor);
    if (query.action) params.set('action', query.action);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const raw = await apiRequest<unknown>(`/audit-logs${suffix}`, { method: 'GET', signal });
    return AuditLogListResponseSchema.parse(raw);
  },
};

export const healthApi = {
  async check(signal?: AbortSignal): Promise<HealthCheckResponse> {
    const raw = await apiRequest<unknown>('/health', {
      method: 'GET',
      skipAuthRefresh: true,
      unitId: null,
      signal,
    });
    return HealthCheckResponseSchema.parse(raw);
  },
};
