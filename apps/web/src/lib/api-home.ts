/** Início da equipe: um painel por função. */
import { BillingNoticeSchema, HomeSummarySchema, type HomeSummary, type BillingNotice } from '@shapeiro/contracts';
import { apiRequest } from './api-client';

export const homeApi = {
  async billingNotice(signal?: AbortSignal): Promise<BillingNotice> {
    return BillingNoticeSchema.parse(await apiRequest<unknown>('/home/billing-notice', { method: 'GET', signal }));
  },
  async get(signal?: AbortSignal): Promise<HomeSummary> {
    return HomeSummarySchema.parse(await apiRequest<unknown>('/home', { method: 'GET', signal }));
  },
};
