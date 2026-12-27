import type { Metadata } from 'next';
import { PlansView } from '../../../components/platform/plans-view';
import { ptBR } from '../../../i18n';

export const metadata: Metadata = { title: `${ptBR.platform.plans.title} | ${ptBR.brand.name}` };

export default function Page() {
  return <PlansView />;
}
