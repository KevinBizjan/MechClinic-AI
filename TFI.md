# TFI

## Antecedentes y Descripción del Proyecto

### Enunciado del Problema

El taller enfrenta dos problemáticas operativas críticas en su flujo de trabajo diario:

- **Pérdida de trazabilidad e historial técnico vehicular:** No se dispone de un sistema centralizado y digital que registre las reparaciones históricas asociadas a cada vehículo (por dominio/patente). Esto genera la pérdida sistemática de información sobre repuestos colocados, fechas de servicio, kilometrajes registrados y vencimientos de garantías, dificultando diagnósticos futuros y el seguimiento posventa.
- **Desorganización en la recepción, evaluación y gestión de turnos:** La asignación de turnos y recepción de vehículos se realiza sin una parametrización de la capacidad física real de los puestos de trabajo en piso ni de las horas disponibles. Esto provoca sobreturnos, saturación del espacio físico del taller, demoras imprevistas en las entregas y una recopilación incompleta o ambigua de las fallas manifestadas por los clientes antes del ingreso del rodado. A su vez, el proceso de presupuestación tradicional es manual y desestructurado, careciendo de un criterio claro de prioridades que permita al cliente comprender qué arreglos son de riesgo inmediato y cuáles de carácter preventivo.

### Enunciado de la Solución

Se propone el diseño e implementación de una plataforma web integral complementada con un Agente Conversacional Inteligente (IA), orientada a digitalizar la administración operativa, agilizar la recepción y transparentar la comunicación técnica y presupuestaria con el cliente:

- **Historial Clínico del Vehículo:** Módulo de registro digital unificado por patente que almacena cliente titular, marca, modelo, año, kilometraje de cada ingreso, tareas realizadas, repuestos reemplazados y estado de garantía, con generación y exportación automática de resúmenes técnicos en PDF para el cliente.
- **Agenda y Gestión de Capacidad Operativa:** Calendario interactivo con límites de cupos basados en los puestos de trabajo en piso (elevadores/boxes) y disponibilidad horaria del personal para evitar la saturación física del taller.
- **Agente IA de Auto-agendamiento y Triaje Mecánico:** Asistente virtual impulsado por modelos LLM que guía al cliente de forma conversacional, recopilando datos del rodado y síntomas de la avería en lenguaje natural. El agente categoriza el subsistema afectado (ej. frenos, suspensión, refrigeración) y registra la pre-reserva de turno en la agenda con un informe preliminar estructurado para el mecánico.
- **Presupuestación Asistida con Semáforo de Criticidad:** Módulo técnico-comercial donde el mecánico, tomando como base el triaje inicial de la IA y su inspección física en fosa, carga los repuestos necesarios y mano de obra. El profesional asigna a cada renglón un nivel de prioridad bajo el estándar de semáforo:
  - 🔴 **Rojo (Crítico / Inmediato):** Riesgo de seguridad vial o rotura inminente de componentes mayores (ej. frenos gastados, fuga hidráulica).
  - 🟡 **Amarillo (Preventivo / Mediano Plazo):** Desgaste intermedio a resolver en el corto/mediano plazo (ej. correas al límite de kilometraje, fuelles dañados).
  - 🟢 **Verde (Recomendado / Mantenimiento Programado):** Servicios de confort o mejoras periódicas postergables (ej. filtros de habitáculo, alineación preventiva).

  A partir de estos datos, el sistema compila y calcula automáticamente los subtotales, generando una vista interactiva web y un archivo PDF estructurado para que el cliente revise y apruebe las reparaciones.

### Requerimientos

| Tipo | Código | Nombre del Requerimiento | Descripción |
|---|---|---|---|
| Funcional | RF1 | Gestión de Clientes y Vehículos | Registro, modificación y consulta de propietarios y vehículos identificados por patente y número de chasis/motor. |
| Funcional | RF2 | Gestión de Órdenes de Trabajo (OT) | Creación, actualización de estados (Pendiente, En Reparación, Finalizado, Entregado), carga de repuestos utilizados y mano de obra. |
| Funcional | RF3 | Historial Clínico y Exportación PDF | Visualización de la cronología de servicios de cada dominio y exportación de reportes de servicio en formato PDF. |
| Funcional | RF4 | Gestión de Turnos y Capacidad | Parametrización de puestos de trabajo en piso y horarios hábiles para la reserva y control de turnos. |
| Funcional | RF5 | Agente Inteligente de Triaje y Agendamiento | Interfaz conversacional para captura de datos, análisis sintomático de fallas mecánicas y pre-reserva de turnos con categorización de subsistemas. |
| Funcional | RF6 | Presupuestación Asistida y Semáforo de Criticidad | Panel para el mecánico que permite cargar repuestos, tiempos de mano de obra y clasificar cada ítem por criticidad (Rojo/Amarillo/Verde), automatizando el cálculo de costos y la emisión del informe técnico para el cliente. |
| Funcional | RF7 | Control de Acceso y Roles | Autenticación y autorización diferenciando perfiles: Administrador, Mecánico y Cliente. |
| No Funcional | RNF1 | Usabilidad y Responsividad | Interfaz adaptable a pantallas de computadoras de escritorio y dispositivos móviles (diseño responsive). |
| No Funcional | RNF2 | Rendimiento | Tiempos de respuesta menores a 2 segundos en transacciones y consultas a la base de datos. |
| No Funcional | RNF3 | Seguridad | Encriptación de contraseñas mediante hashing seguro (bcrypt) y comunicación bajo protocolo HTTPS con autenticación vía JSON Web Tokens (JWT). |
| No Funcional | RNF4 | Disponibilidad | Arquitectura orientada a un entorno web accesible en horario comercial bajo contenedores Docker. |

### Arquitectura de la Información

La estructura de información del sistema se organiza en módulos jerárquicos interconectados:

- **Módulo de Seguridad y Autenticación:** Gestión de sesiones, credenciales y permisos por rol (Admin / Mecánico / Cliente).
- **Módulo de Clientes y Parque Vehicular:** Entidades Cliente, Vehículo y relación de titularidad con trazabilidad histórica de patentes.
- **Módulo de Inteligencia Artificial y Triaje:** Registro de diálogos, extracción de entidades (falla, subsistema, severidad estimada) y generación del pre-diagnóstico.
- **Módulo de Agenda y Capacidad:** Parametrización de boxes/elevadores, bloques de horas hábiles y turnos programados.
- **Módulo de Presupuestos y Semáforo Técnico:** Ítems de cotización, matriz de repuestos y mano de obra clasificados por nivel de riesgo (🔴/🟡/🟢) y estados de aprobación.
- **Módulo Operativo (Órdenes de Trabajo):** Transición de presupuestos aprobados a OTs activas, registro de consumos reales, cierre de servicio y exportación en PDF.

### Arquitectura de Software

Se implementa una **Arquitectura en Capas (Layered Architecture)** bajo el paradigma **Cliente-Servidor desacoplado**:

- **Capa de Presentación (Frontend):** Single Page Application (SPA) responsiva que consume servicios web RESTful vía JSON.
- **Capa de Controladores / Rutas (Backend API):** Enrutamiento, validación de esquemas (DTOs) y control de acceso mediante middlewares.
- **Capa de Lógica de Negocio / Servicios:** Reglas operativas del taller, cálculo de disponibilidad física de puestos, orquestación del LLM y generación de balances de presupuesto.
- **Capa de Persistencia y Acceso a Datos:** Mapeo y transaccionalidad ACID sobre motor relacional.

### Patrones de Diseño

- **Patrón Facade (Fachada):** Implementado en el subsistema de IA para abstraer la complejidad de la conexión con el LLM, el historial de conversación y el parseo del JSON de triaje hacia el controlador.
- **Patrón Factory Method:** Utilizado en la capa de generación documental para instanciar dinámicamente diferentes estructuras de reportes (Presupuesto con Semáforo, Historial Clínico, Orden de Trabajo).
- **Patrón Observer:** Para la gestión de eventos de cambio de estado (ej. cuando el mecánico emite el presupuesto o finaliza una OT, se disparan notificaciones automáticas y se actualizan cupos en la agenda).
- **Patrón Repository:** Para desacoplar la capa de lógica de negocio del acceso a datos, garantizando modularidad y facilidad de mantenimiento.

### Incorporación de IA

Agente conversacional de triaje automotriz basado en modelos LLM (**Google Gemini API**). Opera analizando las descripciones sintomáticas provistas por el usuario en lenguaje natural, mapeándolas contra una taxonomía técnica de subsistemas automotrices y emitiendo un objeto JSON estructurado con la pre-reserva y el reporte técnico preliminar para el mecánico.

### Tecnologías a Utilizar

| Tecnología | Nombre | Función |
|---|---|---|
| Backend | Node.js / Express.js | Construcción de la API REST, autenticación JWT, lógica de negocio y comunicación con BD. |
| Frontend | React.js + Tailwind CSS | Desarrollo de la SPA interactiva, responsiva, gestión de turnos y renderizado visual del semáforo de prioridades. |
| Base de Datos | PostgreSQL (Supabase) | Persistencia relacional ACID, integridad referencial de dominios, clientes, stock y órdenes. |
| Inteligencia Artificial | Gemini API (SDK oficial) | Procesamiento de lenguaje natural, clasificación de fallas de triaje y extracción de datos en formato JSON. |
| Generación de Reportes | PDFKit | Generación server-side de presupuestos clasificados e historial clínico vehicular en formato PDF. |
| Contenedores | Docker | Containerización de los servicios de la aplicación para asegurar consistencia de despliegue. |
