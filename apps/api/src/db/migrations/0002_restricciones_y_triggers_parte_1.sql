-- Un vehículo nunca tiene dos titulares en fechas superpuestas (docs/03 I2).
ALTER TABLE titularidades ADD CONSTRAINT ex_titularidad_sin_solape
  EXCLUDE USING gist (vehiculo_id WITH =, daterange(desde, hasta, '[)') WITH &&);--> statement-breakpoint
CREATE TRIGGER trg_usuarios_actualizado BEFORE UPDATE ON usuarios FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_empleados_actualizado BEFORE UPDATE ON empleados FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_clientes_actualizado BEFORE UPDATE ON clientes FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_vehiculos_actualizado BEFORE UPDATE ON vehiculos FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_configuracion_taller_actualizado BEFORE UPDATE ON configuracion_taller FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_repuestos_actualizado BEFORE UPDATE ON repuestos FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_puestos_trabajo_actualizado BEFORE UPDATE ON puestos_trabajo FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
