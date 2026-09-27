import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginInput, loginSchema } from '@taller/shared';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoPassword } from '@/components/formularios/CampoPassword';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useLogin } from '../api';
import { LayoutAcceso } from '../components/LayoutAcceso';

/** Segundos que faltan para poder reintentar después de un 429 (acceso/login-bloqueado.png). */
function useCuentaRegresiva(): [number, (segundos: number) => void] {
  const [restantes, setRestantes] = useState(0);
  useEffect(() => {
    if (restantes <= 0) return;
    const temporizador = setTimeout(() => setRestantes((antes) => antes - 1), 1000);
    return () => clearTimeout(temporizador);
  }, [restantes]);
  return [restantes, setRestantes];
}

export function PaginaIngreso() {
  const login = useLogin();
  const [bloqueo, iniciarBloqueo] = useCuentaRegresiva();
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });

  // Los errores de la API son siempre genéricos: no revelan si falla el email o la contraseña.
  const error = login.error;
  const bloqueado = bloqueo > 0;
  const terminoElBloqueo = error instanceof ErrorApi && error.status === 429 && !bloqueado;
  const aviso = error && !terminoElBloqueo ? mensajeDeError(error) : null;

  const ingresar = form.handleSubmit((datos) => {
    login.mutate(datos, {
      onError: (e) => {
        if (e instanceof ErrorApi && e.status === 429) iniciarBloqueo(e.reintentarEn ?? 60);
      },
    });
  });

  return (
    <LayoutAcceso>
      <div className="w-full max-w-[420px]">
        <h1 className="font-display text-[30px] font-semibold text-ink">Ingresar</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
          Con tu email y contraseña. Si todavía no tenés cuenta, creala en un minuto.
        </p>
        {aviso && <AvisoSistema className="mt-4">{aviso}</AvisoSistema>}
        <Form {...form}>
          <form onSubmit={ingresar} noValidate className="mt-4 flex flex-col gap-4">
            <CampoTexto
              control={form.control}
              name="email"
              etiqueta="Email"
              type="email"
              autoComplete="email"
              placeholder="nombre@correo.ar"
            />
            <CampoPassword
              control={form.control}
              name="password"
              etiqueta="Contraseña"
              autoComplete="current-password"
            />
            <Button type="submit" size="lg" className="mt-2 w-full" disabled={login.isPending || bloqueado}>
              {bloqueado ? `Bloqueado por ${bloqueo} s` : login.isPending ? 'Ingresando…' : 'Ingresar'}
            </Button>
          </form>
        </Form>
        <p className="mt-5 text-center text-[14px] text-ink-2">
          ¿Sin cuenta?{' '}
          <Link to="/registro" className="font-semibold text-brand-ink hover:underline">
            Crear cuenta
          </Link>
        </p>
      </div>
    </LayoutAcceso>
  );
}
