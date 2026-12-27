import type { Metadata } from 'next';
import { OverviewView } from '../../components/platform/overview-view';
import { ptBR } from '../../i18n';

export const metadata: Metadata = { title: `${ptBR.platform.nav.overview} | ${ptBR.brand.name}` };

export default function Page() {
  return <OverviewView />;
}
