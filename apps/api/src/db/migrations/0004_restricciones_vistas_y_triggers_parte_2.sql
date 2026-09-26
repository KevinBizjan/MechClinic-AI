-- Invariante central de RF4: un puesto no tiene dos turnos activos superpuestos (docs/03 I1).
ALTER TABLE turnos ADD CONSTRAINT ex_turno_sin_superposicion
  EXCLUDE USING gist (puesto_id WITH =, rango WITH &&)
  WHERE (estado IN ('PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO'));--> statement-breakpoint
-- docs/03 §4: datos derivados, no almacenados.
CREATE VIEW v_presupuesto_totales AS
SELECT
  r.presupuesto_id,
  COALESCE(SUM(i.subtotal), 0)                                              AS total_general,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'ROJO'), 0)         AS total_rojo,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'AMARILLO'), 0)     AS total_amarillo,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'VERDE'), 0)        AS total_verde,
  COALESCE(SUM(i.subtotal) FILTER (WHERE i.tipo = 'REPUESTO'), 0)           AS total_repuestos,
  COALESCE(SUM(i.subtotal) FILTER (WHERE i.tipo = 'MANO_OBRA'), 0)          AS total_mano_obra,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.decision = 'APROBADO'), 0)       AS total_aprobado
FROM presupuesto_renglones r
LEFT JOIN presupuesto_items i ON i.renglon_id = r.id
GROUP BY r.presupuesto_id;--> statement-breakpoint
CREATE VIEW v_historial_clinico AS
SELECT
  ot.vehiculo_id,
  ot.id               AS ot_id,
  ot.ingresado_en,
  ot.entregado_en,
  ot.km_ingreso,
  ot.diagnostico,
  s.codigo            AS subsistema,
  i.tipo,
  i.descripcion,
  i.cantidad,
  i.repuesto_id,
  i.garantia_meses,
  i.garantia_km,
  (ot.entregado_en + make_interval(months => i.garantia_meses))::date AS garantia_vence_el,
  ot.km_ingreso + i.garantia_km                                       AS garantia_vence_km
FROM ordenes_trabajo ot
JOIN ot_items    i ON i.ot_id = ot.id
JOIN subsistemas s ON s.id = i.subsistema_id
WHERE ot.estado = 'ENTREGADO';--> statement-breakpoint
CREATE TRIGGER trg_conversaciones_ia_actualizado BEFORE UPDATE ON conversaciones_ia FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_turnos_actualizado BEFORE UPDATE ON turnos FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_ordenes_trabajo_actualizado BEFORE UPDATE ON ordenes_trabajo FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_ot_inspecciones_ingreso_actualizado BEFORE UPDATE ON ot_inspecciones_ingreso FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_presupuestos_actualizado BEFORE UPDATE ON presupuestos FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();--> statement-breakpoint
CREATE TRIGGER trg_ot_items_actualizado BEFORE UPDATE ON ot_items FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
