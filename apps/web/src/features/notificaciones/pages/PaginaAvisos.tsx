import { ListaDeAvisos } from '../components/ListaDeAvisos';

/** /avisos (movil/m-avisos.png): las notificaciones en una pantalla, para el celular. En escritorio las abre la campana. */
export function PaginaAvisos() {
  return (
    <div className="mx-auto max-w-[560px]">
      <ListaDeAvisos variante="pagina" />
    </div>
  );
}
