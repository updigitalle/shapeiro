import type { Metadata } from 'next';
import { AcademiesView } from '../../../components/platform/academies-view';
import { ptBR } from '../../../i18n';

export const metadata: Metadata = { title: `${ptBR.platform.academies} | ${ptBR.brand.name}` };

export default function Page() {
  return <AcademiesView />;
}
