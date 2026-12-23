import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AgendaView } from '../../../components/agenda/agenda-view';
import { ptBR } from '../../../i18n';

export const metadata: Metadata = {
  title: `${ptBR.admin.nav.agenda} — ${ptBR.brand.name}`,
};

export default function AgendaPage() {
  return (
    <Suspense>
      <AgendaView />
    </Suspense>
  );
}
