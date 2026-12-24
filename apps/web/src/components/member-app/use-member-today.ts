'use client';

import { useCallback } from 'react';
import type { MemberToday } from '@shapeiro/contracts';
import { memberApi } from '../../lib/member-api';
import { useApiResource, type ApiResource } from '../../lib/use-api-resource';
import { useMemberSession } from './member-session';

let last: { memberId: string; data: MemberToday } | null = null;

/** Treino do dia: ao trocar entre Hoje e Treino mostra na hora o que já foi baixado e confere com a API por trás. */
export function useMemberToday(): ApiResource<MemberToday> {
  const memberId = useMemberSession().profile?.memberId ?? '';
  const loader = useCallback(async (signal?: AbortSignal) => {
    const data = await memberApi.today(signal);
    last = { memberId, data };
    return data;
  }, [memberId]);
  const resource = useApiResource(loader, [memberId], true);
  return { ...resource, data: resource.data ?? (last && last.memberId === memberId ? last.data : null) };
}
