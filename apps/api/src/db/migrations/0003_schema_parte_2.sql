CREATE TABLE "turnos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "turnos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"cliente_id" bigint NOT NULL,
	"vehiculo_id" bigint NOT NULL,
	"puesto_id" smallint NOT NULL,
	"subsistema_id" smallint,
	"triaje_id" bigint,
	"rango" "tstzrange" NOT NULL,
	"estado" "estado_turno" NOT NULL,
	"origen" "origen_turno" NOT NULL,
	"motivo" text,
	"expira_en" timestamp with time zone,
	"creado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turnos_triaje_id_key" UNIQUE("triaje_id"),
	CONSTRAINT "ck_turno_rango" CHECK (NOT isempty("turnos"."rango") AND NOT lower_inf("turnos"."rango") AND NOT upper_inf("turnos"."rango") AND lower_inc("turnos"."rango") AND NOT upper_inc("turnos"."rango")),
	CONSTRAINT "ck_turno_expiracion" CHECK ("turnos"."estado" <> 'PRE_RESERVADO' OR "turnos"."expira_en" IS NOT NULL),
	CONSTRAINT "ck_turno_origen_ia" CHECK ("turnos"."origen" <> 'AGENTE_IA' OR "turnos"."triaje_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "conversaciones_ia" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conversaciones_ia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"cliente_id" bigint NOT NULL,
	"tipo" "tipo_conversacion" DEFAULT 'TRIAJE' NOT NULL,
	"estado" "estado_conversacion" DEFAULT 'ACTIVA' NOT NULL,
	"ficha" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"modelo_llm" text NOT NULL,
	"prompt_version" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mensajes_ia" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "mensajes_ia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"conversacion_id" bigint NOT NULL,
	"autor" "autor_mensaje" NOT NULL,
	"contenido" text NOT NULL,
	"salida_llm" jsonb,
	"tokens_entrada" integer,
	"tokens_salida" integer,
	"latencia_ms" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mensajes_ia_contenido_check" CHECK (char_length("mensajes_ia"."contenido") <= 4000)
);
--> statement-breakpoint
CREATE TABLE "triajes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "triajes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"conversacion_id" bigint NOT NULL,
	"vehiculo_id" bigint NOT NULL,
	"subsistema_id" smallint NOT NULL,
	"severidad" "severidad_triaje" NOT NULL,
	"confianza" numeric(3, 2) NOT NULL,
	"sintomas" jsonb NOT NULL,
	"senales_alerta" text[] DEFAULT '{}' NOT NULL,
	"resumen_tecnico" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "triajes_conversacion_id_key" UNIQUE("conversacion_id"),
	CONSTRAINT "triajes_confianza_check" CHECK ("triajes"."confianza" BETWEEN 0 AND 1),
	CONSTRAINT "triajes_sintomas_check" CHECK (jsonb_typeof("triajes"."sintomas") = 'array' AND jsonb_array_length("triajes"."sintomas") > 0)
);
--> statement-breakpoint
CREATE TABLE "intervalos_mantenimiento" (
	"id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "intervalos_mantenimiento_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"subsistema_id" smallint NOT NULL,
	"repuesto_id" bigint,
	"nombre" text NOT NULL,
	"intervalo_km" integer,
	"intervalo_meses" smallint,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "intervalos_mantenimiento_intervalo_km_check" CHECK ("intervalos_mantenimiento"."intervalo_km" > 0),
	CONSTRAINT "intervalos_mantenimiento_intervalo_meses_check" CHECK ("intervalos_mantenimiento"."intervalo_meses" > 0),
	CONSTRAINT "ck_intervalo_al_menos_uno" CHECK ("intervalos_mantenimiento"."intervalo_km" IS NOT NULL OR "intervalos_mantenimiento"."intervalo_meses" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "ot_item_adjuntos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ot_item_adjuntos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_item_id" bigint NOT NULL,
	"tipo" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"tamanio_bytes" integer NOT NULL,
	"descripcion" text,
	"subido_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ot_item_adjuntos_tipo_check" CHECK ("ot_item_adjuntos"."tipo" IN ('FOTO_ANTES', 'FOTO_DESPUES', 'FOTO_PIEZA', 'OTRO')),
	CONSTRAINT "ot_item_adjuntos_content_type_check" CHECK ("ot_item_adjuntos"."content_type" IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "ot_item_adjuntos_tamanio_bytes_check" CHECK ("ot_item_adjuntos"."tamanio_bytes" > 0 AND "ot_item_adjuntos"."tamanio_bytes" <= 5242880)
);
--> statement-breakpoint
CREATE TABLE "ot_notas_correccion" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ot_notas_correccion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_item_id" bigint NOT NULL,
	"texto" text NOT NULL,
	"creado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ot_notas_correccion_texto_check" CHECK (char_length("ot_notas_correccion"."texto") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "notificaciones" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notificaciones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" bigint NOT NULL,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"cuerpo" text NOT NULL,
	"ruta" text,
	"leida_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ordenes_trabajo" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ordenes_trabajo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"vehiculo_id" bigint NOT NULL,
	"cliente_id" bigint NOT NULL,
	"turno_id" bigint,
	"mecanico_id" bigint,
	"estado" "estado_ot" DEFAULT 'PENDIENTE' NOT NULL,
	"km_ingreso" integer NOT NULL,
	"motivo_ingreso" text NOT NULL,
	"diagnostico" text,
	"observaciones" text,
	"ingresado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"finalizado_en" timestamp with time zone,
	"entregado_en" timestamp with time zone,
	"creado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ordenes_trabajo_turno_id_key" UNIQUE("turno_id"),
	CONSTRAINT "ordenes_trabajo_km_ingreso_check" CHECK ("ordenes_trabajo"."km_ingreso" >= 0),
	CONSTRAINT "ck_ot_finalizada" CHECK ("ordenes_trabajo"."estado" NOT IN ('FINALIZADO', 'ENTREGADO') OR "ordenes_trabajo"."finalizado_en" IS NOT NULL),
	CONSTRAINT "ck_ot_entregada" CHECK ("ordenes_trabajo"."estado" <> 'ENTREGADO' OR "ordenes_trabajo"."entregado_en" IS NOT NULL),
	CONSTRAINT "ck_ot_cronologia" CHECK (("ordenes_trabajo"."finalizado_en" IS NULL OR "ordenes_trabajo"."finalizado_en" >= "ordenes_trabajo"."ingresado_en") AND ("ordenes_trabajo"."entregado_en" IS NULL OR "ordenes_trabajo"."finalizado_en" IS NULL OR "ordenes_trabajo"."entregado_en" >= "ordenes_trabajo"."finalizado_en"))
);
--> statement-breakpoint
CREATE TABLE "ot_historial_estados" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ot_historial_estados_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_id" bigint NOT NULL,
	"estado_anterior" "estado_ot",
	"estado_nuevo" "estado_ot" NOT NULL,
	"usuario_id" bigint NOT NULL,
	"nota" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ot_inspecciones_ingreso" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ot_inspecciones_ingreso_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_id" bigint NOT NULL,
	"temperatura_refrigerante_c" smallint NOT NULL,
	"presion_aceite_bar" numeric(3, 1) NOT NULL,
	"voltaje_bateria_v" numeric(3, 1) NOT NULL,
	"codigos_obd" text[] DEFAULT '{}' NOT NULL,
	"registrado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ot_inspecciones_ingreso_ot_id_key" UNIQUE("ot_id"),
	CONSTRAINT "ot_inspecciones_ingreso_temperatura_refrigerante_c_check" CHECK ("ot_inspecciones_ingreso"."temperatura_refrigerante_c" BETWEEN -40 AND 150),
	CONSTRAINT "ot_inspecciones_ingreso_presion_aceite_bar_check" CHECK ("ot_inspecciones_ingreso"."presion_aceite_bar" BETWEEN 0 AND 10),
	CONSTRAINT "ot_inspecciones_ingreso_voltaje_bateria_v_check" CHECK ("ot_inspecciones_ingreso"."voltaje_bateria_v" BETWEEN 0 AND 30),
	CONSTRAINT "ck_inspeccion_codigos_obd" CHECK (cardinality("ot_inspecciones_ingreso"."codigos_obd") <= 20 AND "ot_inspecciones_ingreso"."codigos_obd"::text ~ '^[{]([PCBU][0-3][0-9A-F]{3}(,[PCBU][0-3][0-9A-F]{3})*)?[}]$')
);
--> statement-breakpoint
CREATE TABLE "ot_items" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ot_items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_id" bigint NOT NULL,
	"presupuesto_item_id" bigint,
	"subsistema_id" smallint NOT NULL,
	"tipo" "tipo_item" NOT NULL,
	"repuesto_id" bigint,
	"descripcion" text NOT NULL,
	"cantidad" numeric(10, 2) NOT NULL,
	"precio_unitario" numeric(14, 2) NOT NULL,
	"subtotal" numeric(14, 2) GENERATED ALWAYS AS (round(cantidad * precio_unitario, 2)) STORED,
	"garantia_meses" smallint,
	"garantia_km" integer,
	"registrado_por" bigint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ot_items_presupuesto_item_id_key" UNIQUE("presupuesto_item_id"),
	CONSTRAINT "ot_items_cantidad_check" CHECK ("ot_items"."cantidad" > 0),
	CONSTRAINT "ot_items_precio_unitario_check" CHECK ("ot_items"."precio_unitario" >= 0),
	CONSTRAINT "ot_items_garantia_meses_check" CHECK ("ot_items"."garantia_meses" > 0),
	CONSTRAINT "ot_items_garantia_km_check" CHECK ("ot_items"."garantia_km" > 0),
	CONSTRAINT "ck_ot_item_repuesto" CHECK ("ot_items"."tipo" = 'REPUESTO' OR "ot_items"."repuesto_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "presupuesto_items" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "presupuesto_items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"renglon_id" bigint NOT NULL,
	"tipo" "tipo_item" NOT NULL,
	"repuesto_id" bigint,
	"descripcion" text NOT NULL,
	"cantidad" numeric(10, 2) NOT NULL,
	"precio_unitario" numeric(14, 2) NOT NULL,
	"subtotal" numeric(14, 2) GENERATED ALWAYS AS (round(cantidad * precio_unitario, 2)) STORED,
	CONSTRAINT "presupuesto_items_cantidad_check" CHECK ("presupuesto_items"."cantidad" > 0),
	CONSTRAINT "presupuesto_items_precio_unitario_check" CHECK ("presupuesto_items"."precio_unitario" >= 0),
	CONSTRAINT "ck_item_repuesto" CHECK ("presupuesto_items"."tipo" = 'REPUESTO' OR "presupuesto_items"."repuesto_id" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "presupuesto_renglones" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "presupuesto_renglones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"presupuesto_id" bigint NOT NULL,
	"orden" smallint NOT NULL,
	"descripcion" text NOT NULL,
	"subsistema_id" smallint NOT NULL,
	"criticidad" "criticidad" NOT NULL,
	"decision" "decision_renglon" DEFAULT 'PENDIENTE' NOT NULL,
	CONSTRAINT "uq_renglon_orden" UNIQUE("presupuesto_id","orden")
);
--> statement-breakpoint
CREATE TABLE "presupuestos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "presupuestos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ot_id" bigint NOT NULL,
	"mecanico_id" bigint NOT NULL,
	"estado" "estado_presupuesto" DEFAULT 'BORRADOR' NOT NULL,
	"observaciones" text,
	"emitido_en" timestamp with time zone,
	"valido_hasta" date,
	"respondido_en" timestamp with time zone,
	"respondido_por" bigint,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_presupuesto_emitido" CHECK ("presupuestos"."estado" = 'BORRADOR' OR "presupuestos"."estado" = 'ANULADO' OR ("presupuestos"."emitido_en" IS NOT NULL AND "presupuestos"."valido_hasta" IS NOT NULL)),
	CONSTRAINT "ck_presupuesto_respondido" CHECK ("presupuestos"."estado" NOT IN ('APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO') OR ("presupuestos"."respondido_en" IS NOT NULL AND "presupuestos"."respondido_por" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_vehiculo_id_vehiculos_id_fk" FOREIGN KEY ("vehiculo_id") REFERENCES "public"."vehiculos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_puesto_id_puestos_trabajo_id_fk" FOREIGN KEY ("puesto_id") REFERENCES "public"."puestos_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_subsistema_id_subsistemas_id_fk" FOREIGN KEY ("subsistema_id") REFERENCES "public"."subsistemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_triaje_id_triajes_id_fk" FOREIGN KEY ("triaje_id") REFERENCES "public"."triajes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversaciones_ia" ADD CONSTRAINT "conversaciones_ia_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensajes_ia" ADD CONSTRAINT "mensajes_ia_conversacion_id_conversaciones_ia_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."conversaciones_ia"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triajes" ADD CONSTRAINT "triajes_conversacion_id_conversaciones_ia_id_fk" FOREIGN KEY ("conversacion_id") REFERENCES "public"."conversaciones_ia"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triajes" ADD CONSTRAINT "triajes_vehiculo_id_vehiculos_id_fk" FOREIGN KEY ("vehiculo_id") REFERENCES "public"."vehiculos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triajes" ADD CONSTRAINT "triajes_subsistema_id_subsistemas_id_fk" FOREIGN KEY ("subsistema_id") REFERENCES "public"."subsistemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intervalos_mantenimiento" ADD CONSTRAINT "intervalos_mantenimiento_subsistema_id_subsistemas_id_fk" FOREIGN KEY ("subsistema_id") REFERENCES "public"."subsistemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intervalos_mantenimiento" ADD CONSTRAINT "intervalos_mantenimiento_repuesto_id_repuestos_id_fk" FOREIGN KEY ("repuesto_id") REFERENCES "public"."repuestos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_item_adjuntos" ADD CONSTRAINT "ot_item_adjuntos_ot_item_id_ot_items_id_fk" FOREIGN KEY ("ot_item_id") REFERENCES "public"."ot_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_item_adjuntos" ADD CONSTRAINT "ot_item_adjuntos_subido_por_usuarios_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_notas_correccion" ADD CONSTRAINT "ot_notas_correccion_ot_item_id_ot_items_id_fk" FOREIGN KEY ("ot_item_id") REFERENCES "public"."ot_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_notas_correccion" ADD CONSTRAINT "ot_notas_correccion_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_vehiculo_id_vehiculos_id_fk" FOREIGN KEY ("vehiculo_id") REFERENCES "public"."vehiculos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_turno_id_turnos_id_fk" FOREIGN KEY ("turno_id") REFERENCES "public"."turnos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_mecanico_id_empleados_id_fk" FOREIGN KEY ("mecanico_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_trabajo" ADD CONSTRAINT "ordenes_trabajo_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_historial_estados" ADD CONSTRAINT "ot_historial_estados_ot_id_ordenes_trabajo_id_fk" FOREIGN KEY ("ot_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_historial_estados" ADD CONSTRAINT "ot_historial_estados_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_inspecciones_ingreso" ADD CONSTRAINT "ot_inspecciones_ingreso_ot_id_ordenes_trabajo_id_fk" FOREIGN KEY ("ot_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_inspecciones_ingreso" ADD CONSTRAINT "ot_inspecciones_ingreso_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_items" ADD CONSTRAINT "ot_items_ot_id_ordenes_trabajo_id_fk" FOREIGN KEY ("ot_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_items" ADD CONSTRAINT "ot_items_presupuesto_item_id_presupuesto_items_id_fk" FOREIGN KEY ("presupuesto_item_id") REFERENCES "public"."presupuesto_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_items" ADD CONSTRAINT "ot_items_subsistema_id_subsistemas_id_fk" FOREIGN KEY ("subsistema_id") REFERENCES "public"."subsistemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_items" ADD CONSTRAINT "ot_items_repuesto_id_repuestos_id_fk" FOREIGN KEY ("repuesto_id") REFERENCES "public"."repuestos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ot_items" ADD CONSTRAINT "ot_items_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_items" ADD CONSTRAINT "presupuesto_items_renglon_id_presupuesto_renglones_id_fk" FOREIGN KEY ("renglon_id") REFERENCES "public"."presupuesto_renglones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_items" ADD CONSTRAINT "presupuesto_items_repuesto_id_repuestos_id_fk" FOREIGN KEY ("repuesto_id") REFERENCES "public"."repuestos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_renglones" ADD CONSTRAINT "presupuesto_renglones_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_renglones" ADD CONSTRAINT "presupuesto_renglones_subsistema_id_subsistemas_id_fk" FOREIGN KEY ("subsistema_id") REFERENCES "public"."subsistemas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_ot_id_ordenes_trabajo_id_fk" FOREIGN KEY ("ot_id") REFERENCES "public"."ordenes_trabajo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_mecanico_id_empleados_id_fk" FOREIGN KEY ("mecanico_id") REFERENCES "public"."empleados"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_respondido_por_usuarios_id_fk" FOREIGN KEY ("respondido_por") REFERENCES "public"."usuarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_turnos_rango" ON "turnos" USING gist ("rango");--> statement-breakpoint
CREATE INDEX "ix_turnos_cliente" ON "turnos" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "ix_turnos_vehiculo" ON "turnos" USING btree ("vehiculo_id");--> statement-breakpoint
CREATE INDEX "ix_turnos_subsistema" ON "turnos" USING btree ("subsistema_id");--> statement-breakpoint
CREATE INDEX "ix_turnos_creado_por" ON "turnos" USING btree ("creado_por");--> statement-breakpoint
CREATE INDEX "ix_turnos_prereserva_vence" ON "turnos" USING btree ("expira_en") WHERE "turnos"."estado" = 'PRE_RESERVADO';--> statement-breakpoint
CREATE INDEX "ix_conversaciones_cliente" ON "conversaciones_ia" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "ix_mensajes_conversacion" ON "mensajes_ia" USING btree ("conversacion_id","id");--> statement-breakpoint
CREATE INDEX "ix_triajes_vehiculo" ON "triajes" USING btree ("vehiculo_id");--> statement-breakpoint
CREATE INDEX "ix_triajes_subsistema" ON "triajes" USING btree ("subsistema_id");--> statement-breakpoint
CREATE INDEX "ix_intervalos_subsistema" ON "intervalos_mantenimiento" USING btree ("subsistema_id");--> statement-breakpoint
CREATE INDEX "ix_intervalos_repuesto" ON "intervalos_mantenimiento" USING btree ("repuesto_id");--> statement-breakpoint
CREATE INDEX "ix_ot_item_adjuntos_item" ON "ot_item_adjuntos" USING btree ("ot_item_id");--> statement-breakpoint
CREATE INDEX "ix_ot_item_adjuntos_subido_por" ON "ot_item_adjuntos" USING btree ("subido_por");--> statement-breakpoint
CREATE INDEX "ix_ot_notas_correccion_item" ON "ot_notas_correccion" USING btree ("ot_item_id");--> statement-breakpoint
CREATE INDEX "ix_ot_notas_correccion_creado_por" ON "ot_notas_correccion" USING btree ("creado_por");--> statement-breakpoint
CREATE INDEX "ix_notificaciones_no_leidas" ON "notificaciones" USING btree ("usuario_id","creado_en" DESC NULLS FIRST) WHERE "notificaciones"."leida_en" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_ot_vehiculo_abierta" ON "ordenes_trabajo" USING btree ("vehiculo_id") WHERE "ordenes_trabajo"."estado" IN ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO');--> statement-breakpoint
CREATE INDEX "ix_ot_vehiculo_fecha" ON "ordenes_trabajo" USING btree ("vehiculo_id","ingresado_en" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "ix_ot_cliente" ON "ordenes_trabajo" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "ix_ot_mecanico" ON "ordenes_trabajo" USING btree ("mecanico_id");--> statement-breakpoint
CREATE INDEX "ix_ot_creado_por" ON "ordenes_trabajo" USING btree ("creado_por");--> statement-breakpoint
CREATE INDEX "ix_ot_estado" ON "ordenes_trabajo" USING btree ("estado") WHERE "ordenes_trabajo"."estado" IN ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO');--> statement-breakpoint
CREATE INDEX "ix_ot_historial_ot" ON "ot_historial_estados" USING btree ("ot_id","creado_en");--> statement-breakpoint
CREATE INDEX "ix_ot_historial_usuario" ON "ot_historial_estados" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "ix_ot_inspecciones_registrado_por" ON "ot_inspecciones_ingreso" USING btree ("registrado_por");--> statement-breakpoint
CREATE INDEX "ix_ot_items_ot" ON "ot_items" USING btree ("ot_id");--> statement-breakpoint
CREATE INDEX "ix_ot_items_subsistema" ON "ot_items" USING btree ("subsistema_id");--> statement-breakpoint
CREATE INDEX "ix_ot_items_repuesto" ON "ot_items" USING btree ("repuesto_id");--> statement-breakpoint
CREATE INDEX "ix_ot_items_registrado_por" ON "ot_items" USING btree ("registrado_por");--> statement-breakpoint
CREATE INDEX "ix_presupuesto_items_renglon" ON "presupuesto_items" USING btree ("renglon_id");--> statement-breakpoint
CREATE INDEX "ix_presupuesto_items_repuesto" ON "presupuesto_items" USING btree ("repuesto_id");--> statement-breakpoint
CREATE INDEX "ix_renglones_subsistema" ON "presupuesto_renglones" USING btree ("subsistema_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_presupuesto_en_curso" ON "presupuestos" USING btree ("ot_id") WHERE "presupuestos"."estado" IN ('BORRADOR', 'EMITIDO');--> statement-breakpoint
CREATE INDEX "ix_presupuestos_ot" ON "presupuestos" USING btree ("ot_id");--> statement-breakpoint
CREATE INDEX "ix_presupuestos_mecanico" ON "presupuestos" USING btree ("mecanico_id");--> statement-breakpoint
CREATE INDEX "ix_presupuestos_respondido_por" ON "presupuestos" USING btree ("respondido_por");--> statement-breakpoint
CREATE INDEX "ix_presupuestos_vence" ON "presupuestos" USING btree ("valido_hasta") WHERE "presupuestos"."estado" = 'EMITIDO';