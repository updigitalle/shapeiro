/** Início da equipe: um painel por função. */
import { BillingNoticeSchema, HomeSummarySchema, SetupStatusSchema, type HomeSummary, type BillingNotice, type SetupStatus } from '@shapeiro/contracts';
import { apiRequest } from './api-client';

export const homeApi = {
  async setup(signal?: AbortSignal): Promise<SetupStatus> {
    return SetupStatusSchema.parse(await apiRequest<unknown>('/home/setup', { method: 'GET', signal }));
  },
  async billingNotice(signal?: AbortSignal): Promise<BillingNotice> {
    return BillingNoticeSchema.parse(await apiRequest<unknown>('/home/billing-notice', { method: 'GET', signal }));
  },
  async get(signal?: AbortSignal): Promise<HomeSummary> {
    return HomeSummarySchema.parse(await apiRequest<unknown>('/home', { method: 'GET', signal }));
  },
};
