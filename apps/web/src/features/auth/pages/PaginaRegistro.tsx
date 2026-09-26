import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoPassword } from '@/components/formularios/CampoPassword';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useRegistro } from '../api';
import { LayoutAcceso } from '../components/LayoutAcceso';
import { type RegistroForm, registroFormSchema } from '../esquemas';

export function PaginaRegistro() {
  const registro = useRegistro();
  const form = useForm<RegistroForm>({
    resolver: zodResolver(registroFormSchema),
    mode: 'onTouched',
    defaultValues: {
      nombre: '',
      apellido: '',
      nroDocumento: '',
      telefono: '',
      email: '',
      password: '',
      repetirPassword: '',
    },
  });

  const crear = form.handleSubmit(({ repetirPassword: _, ...datos }) => {
    registro.mutate(datos, { onError: (error) => aplicarErroresDeCampo(form, error) });
  });

  // Un 400 va a los campos; el resto (el rechazo genérico de la decisión #3) va como aviso.
  const error = registro.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;
  const aviso = error && !vaALosCampos ? mensajeDeError(error) : null;

  return (
    <LayoutAcceso>
      <div className="w-full max-w-[500px]">
        <h1 className="font-display text-[30px] font-semibold text-ink">Crear cuenta de cliente</h1>
        <p className="mt-2 text-[14.5px] text-ink-2">
          Para pedir turnos, ver tus presupuestos y el historial de tu vehículo.
        </p>
        {aviso && <AvisoSistema className="mt-4">{aviso}</AvisoSistema>}
        <Form {...form}>
          <form onSubmit={crear} noValidate className="mt-4 grid gap-x-3 gap-y-4 sm:grid-cols-2">
            <CampoTexto control={form.control} name="nombre" etiqueta="Nombre" autoComplete="given-name" />
            <CampoTexto
              control={form.control}
              name="apellido"
              etiqueta="Apellido"
              autoComplete="family-name"
            />
            <CampoTexto
              control={form.control}
              name="nroDocumento"
              etiqueta="Documento (DNI)"
              inputMode="numeric"
              placeholder="Sólo números"
            />
            <CampoTexto
              control={form.control}
              name="telefono"
              etiqueta="Teléfono"
              type="tel"
              autoComplete="tel"
            />
            <div className="sm:col-span-2">
              <CampoTexto
                control={form.control}
                name="email"
                etiqueta="Email"
                type="email"
                autoComplete="email"
                placeholder="nombre@correo.ar"
              />
            </div>
            <CampoPassword
              control={form.control}
              name="password"
              etiqueta="Contraseña (mínimo 8)"
              autoComplete="new-password"
            />
            <CampoPassword
              control={form.control}
              name="repetirPassword"
              etiqueta="Repetí la contraseña"
              autoComplete="new-password"
            />
            {/* docs/04 §8: al LLM no se le envían datos personales, sólo el texto de la conversación. */}
            <p className="text-[12.5px] leading-relaxed text-ink-2 sm:col-span-2">
              El texto de tus conversaciones con el asistente se procesa con un proveedor externo. No le
              enviamos tu nombre, documento ni teléfono.
            </p>
            <Button type="submit" size="lg" className="w-full sm:col-span-2" disabled={registro.isPending}>
              {registro.isPending ? 'Creando la cuenta…' : 'Crear cuenta'}
            </Button>
          </form>
        </Form>
        <p className="mt-5 text-center text-[14px] text-ink-2">
          ¿Ya tenés cuenta?{' '}
          <Link to="/login" className="font-semibold text-brand-ink hover:underline">
            Ingresar
          </Link>
        </p>
      </div>
    </LayoutAcceso>
  );
}
