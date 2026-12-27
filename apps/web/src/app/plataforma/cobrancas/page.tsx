import type { Metadata } from 'next';
import { InvoicesView } from '../../../components/platform/invoices-view';
import { ptBR } from '../../../i18n';

export const metadata: Metadata = { title: `${ptBR.platform.invoices.title} | ${ptBR.brand.name}` };

export default function Page() {
  return <InvoicesView />;
}
