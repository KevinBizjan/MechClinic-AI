-- M9-P2 (RNF2, docs/plan/notas/rendimiento.md): `pg_trgm` para las búsquedas por texto de `clientes` y
-- `repuestos` (ClientesRepository.buscar / RepuestosRepository.listar usan ILIKE '%...%', sin índice de apoyo
-- hasta ahora). No expresable en el builder de índices de Drizzle (sin soporte de opclass en esta versión):
-- migración a mano, igual que el EXCLUDE de 0002_restricciones_y_triggers_parte_1.sql.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX "ix_clientes_nombre_completo_trgm" ON "clientes" USING gin ("nombre_completo" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX "ix_clientes_nro_documento_trgm" ON "clientes" USING gin ("nro_documento" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX "ix_clientes_email_trgm" ON "clientes" USING gin (("email"::text) gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX "ix_repuestos_codigo_trgm" ON "repuestos" USING gin ("codigo" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX "ix_repuestos_descripcion_trgm" ON "repuestos" USING gin ("descripcion" gin_trgm_ops);
