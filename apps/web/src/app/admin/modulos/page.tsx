import { redirect } from 'next/navigation';

/** Os módulos são escolhidos no contrato (painel admin); o endereço antigo volta para os dados da academia. */
export default function Page() {
  redirect('/admin/organizacao');
}
