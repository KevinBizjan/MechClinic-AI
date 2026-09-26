CREATE TYPE "public"."autor_mensaje" AS ENUM('CLIENTE', 'AGENTE', 'SISTEMA');--> statement-breakpoint
CREATE TYPE "public"."criticidad" AS ENUM('ROJO', 'AMARILLO', 'VERDE');--> statement-breakpoint
CREATE TYPE "public"."decision_renglon" AS ENUM('PENDIENTE', 'APROBADO', 'RECHAZADO');--> statement-breakpoint
CREATE TYPE "public"."estado_conversacion" AS ENUM('ACTIVA', 'TRIAJE_COMPLETO', 'RESERVADA', 'DERIVADA', 'ABANDONADA');--> statement-breakpoint
CREATE TYPE "public"."estado_ot" AS ENUM('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO', 'ENTREGADO', 'CANCELADA');--> statement-breakpoint
CREATE TYPE "public"."estado_presupuesto" AS ENUM('BORRADOR', 'EMITIDO', 'APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO', 'VENCIDO', 'ANULADO');--> statement-breakpoint
CREATE TYPE "public"."estado_turno" AS ENUM('PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO');--> statement-breakpoint
CREATE TYPE "public"."origen_turno" AS ENUM('AGENTE_IA', 'WEB_CLIENTE', 'MOSTRADOR');--> statement-breakpoint
CREATE TYPE "public"."rol_usuario" AS ENUM('ADMIN', 'MECANICO', 'CLIENTE');--> statement-breakpoint
CREATE TYPE "public"."severidad_triaje" AS ENUM('BAJA', 'MEDIA', 'ALTA', 'CRITICA');--> statement-breakpoint
CREATE TYPE "public"."tipo_conversacion" AS ENUM('TRIAJE', 'CONSULTA');--> statement-breakpoint
CREATE TYPE "public"."tipo_documento" AS ENUM('DNI', 'CUIT', 'PASAPORTE');--> statement-breakpoint
CREATE TYPE "public"."tipo_item" AS ENUM('REPUESTO', 'MANO_OBRA');--> statement-breakpoint
CREATE TYPE "public"."tipo_puesto" AS ENUM('ELEVADOR', 'BOX', 'FOSA');--> statement-breakpoint
CREATE TABLE "bloqueos_agenda" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bloqueos_agenda_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"puesto_id" smallint,
	"rango" "tstzrange" NOT NULL,
	"motivo" text NOT NULL,
	"creado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_bloqueo_rango" CHECK (NOT isempty("bloqueos_agenda"."rango") AND NOT lower_inf("bloqueos_agenda"."rango") AND NOT upper_inf("bloqueos_agenda"."rango") AND lower_inc("bloqueos_agenda"."rango") AND NOT upper_inc("bloqueos_agenda"."rango"))
);
--> statement-breakpoint
CREATE TABLE "horarios_habiles" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "horarios_habiles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"dia_semana" smallint NOT NULL,
	"hora_desde" time NOT NULL,
	"hora_hasta" time NOT NULL,
	CONSTRAINT "uq_horario" UNIQUE("dia_semana","hora_desde"),
	CONSTRAINT "horarios_habiles_dia_semana_check" CHECK ("horarios_habiles"."dia_semana" BETWEEN 1 AND 7),
	CONSTRAINT "ck_horario_rango" CHECK ("horarios_habiles"."hora_hasta" > "horarios_habiles"."hora_desde")
);
--> statement-breakpoint
CREATE TABLE "puestos_trabajo" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "puestos_trabajo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"tipo" "tipo_puesto" NOT NULL,
	"orden" smallint DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "puestos_trabajo_codigo_key" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "refresh_tokens_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" bigint NOT NULL,
	"token_hash" text NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"revocado_en" timestamp with time zone,
	"reemplazado_por" bigint,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_token_hash_key" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "configuracion_taller" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"nombre_taller" text NOT NULL,
	"telefono_contacto" text NOT NULL,
	"zona_horaria" text DEFAULT 'America/Argentina/Buenos_Aires' NOT NULL,
	"granularidad_turno_min" smallint DEFAULT 30 NOT NULL,
	"anticipacion_minima_min" integer DEFAULT 120 NOT NULL,
	"horizonte_agenda_dias" smallint DEFAULT 30 NOT NULL,
	"horas_expiracion_prereserva" smallint DEFAULT 24 NOT NULL,
	"dias_validez_presupuesto" smallint DEFAULT 7 NOT NULL,
	"tarifa_hora_mano_obra" numeric(14, 2) NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "configuracion_taller_id_check" CHECK ("configuracion_taller"."id" = 1),
	CONSTRAINT "configuracion_taller_granularidad_turno_min_check" CHECK ("configuracion_taller"."granularidad_turno_min" IN (15, 30, 60)),
	CONSTRAINT "configuracion_taller_anticipacion_minima_min_check" CHECK ("configuracion_taller"."anticipacion_minima_min" >= 0),
	CONSTRAINT "configuracion_taller_horizonte_agenda_dias_check" CHECK ("configuracion_taller"."horizonte_agenda_dias" > 0),
	CONSTRAINT "configuracion_taller_horas_expiracion_prereserva_check" CHECK ("configuracion_taller"."horas_expiracion_prereserva" > 0),
	CONSTRAINT "configuracion_taller_dias_validez_presupuesto_check" CHECK ("configuracion_taller"."dias_validez_presupuesto" > 0),
	CONSTRAINT "configuracion_taller_tarifa_hora_mano_obra_check" CHECK ("configuracion_taller"."tarifa_hora_mano_obra" >= 0)
);
--> statement-breakpoint
CREATE TABLE "repuestos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "repuestos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"codigo" text NOT NULL,
	"descripcion" text NOT NULL,
	"marca" text,
	"precio_referencia" numeric(14, 2) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repuestos_codigo_key" UNIQUE("codigo"),
	CONSTRAINT "repuestos_precio_referencia_check" CHECK ("repuestos"."precio_referencia" >= 0)
);
--> statement-breakpoint
CREATE TABLE "subsistemas" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "subsistemas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text NOT NULL,
	"duracion_estimada_min" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "subsistemas_codigo_key" UNIQUE("codigo"),
	CONSTRAINT "subsistemas_codigo_check" CHECK ("subsistemas"."codigo" ~ '^[A-Z_]+$'),
	CONSTRAINT "subsistemas_duracion_estimada_min_check" CHECK ("subsistemas"."duracion_estimada_min" > 0)
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "clientes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" bigint,
	"nombre" text NOT NULL,
	"apellido" text,
	"tipo_documento" "tipo_documento" NOT NULL,
	"nro_documento" text NOT NULL,
	"telefono" text NOT NULL,
	"email" "citext",
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clientes_usuario_id_key" UNIQUE("usuario_id"),
	CONSTRAINT "uq_clientes_documento" UNIQUE("tipo_documento","nro_documento"),
	CONSTRAINT "clientes_nro_documento_check" CHECK ("clientes"."nro_documento" ~ '^[0-9A-Z]{6,13}$')
);
--> statement-breakpoint
CREATE TABLE "titularidades" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "titularidades_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"vehiculo_id" bigint NOT NULL,
	"cliente_id" bigint NOT NULL,
	"desde" date DEFAULT current_date NOT NULL,
	"hasta" date,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_titularidad_rango" CHECK ("titularidades"."hasta" IS NULL OR "titularidades"."hasta" > "titularidades"."desde")
);
--> statement-breakpoint
CREATE TABLE "vehiculos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "vehiculos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"patente" text NOT NULL,
	"vin" text,
	"nro_motor" text,
	"marca" text NOT NULL,
	"modelo" text NOT NULL,
	"anio" smallint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehiculos_patente_key" UNIQUE("patente"),
	CONSTRAINT "vehiculos_vin_key" UNIQUE("vin"),
	CONSTRAINT "vehiculos_patente_check" CHECK ("vehiculos"."patente" ~ '^[A-Z0-9]{6,7}$'),
	CONSTRAINT "vehiculos_vin_check" CHECK ("vehiculos"."vin" ~ '^[A-Z0-9]{8,17}$'),
	CONSTRAINT "vehiculos_anio_check" CHECK ("vehiculos"."anio" >= 1950)
);
--> statement-breakpoint
CREATE TABLE "empleados" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "empleados_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" bigint NOT NULL,
	"nombre" text NOT NULL,
	"apellido" text NOT NULL,
	"telefono" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "empleados_usuario_id_key" UNIQUE("usuario_id")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuarios_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"email" "citext" NOT NULL,
	"password_hash" text NOT NULL,
	"rol" "rol_usuario" NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"ultimo_login_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_key" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "bloqueos_agenda" ADD CONSTRAINT "bloqueos_agenda_puesto_id_puestos_trabajo_id_fk" FOREIGN KEY ("puesto_id") REFERENCES "public"."puestos_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos_agenda" ADD CONSTRAINT "bloqueos_agenda_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_reemplazado_por_refresh_tokens_id_fk" FOREIGN KEY ("reemplazado_por") REFERENCES "public"."refresh_tokens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titularidades" ADD CONSTRAINT "titularidades_vehiculo_id_vehiculos_id_fk" FOREIGN KEY ("vehiculo_id") REFERENCES "public"."vehiculos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titularidades" ADD CONSTRAINT "titularidades_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_bloqueos_rango" ON "bloqueos_agenda" USING gist ("rango");--> statement-breakpoint
CREATE INDEX "ix_bloqueos_puesto" ON "bloqueos_agenda" USING btree ("puesto_id");--> statement-breakpoint
CREATE INDEX "ix_bloqueos_creado_por" ON "bloqueos_agenda" USING btree ("creado_por");--> statement-breakpoint
CREATE INDEX "ix_refresh_tokens_usuario" ON "refresh_tokens" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "ix_refresh_tokens_reemplazado" ON "refresh_tokens" USING btree ("reemplazado_por");--> statement-breakpoint
CREATE INDEX "ix_titularidades_cliente" ON "titularidades" USING btree ("cliente_id");