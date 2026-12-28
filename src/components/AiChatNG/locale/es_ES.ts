const es_ES = {
  "toolbar": {
    "current_chat": "Sesión actual",
    "new_chat": "Nueva sesión",
    "history": "Historial de sesiones",
    "share": "Compartir",
    "share_copied": "Enlace para compartir copiado",
    "switch_to_drawer": "Cambiar a modo panel lateral",
    "switch_to_floating": "Cambiar a modo ventana flotante"
  },
  "history": {
    "untitled": "Nueva sesión",
    "today": "Hoy",
    "yesterday": "Ayer",
    "earlier": "Anteriores",
    "unknown_time": "--:--",
    "delete_confirm": "¿Eliminar esta sesión?",
    "empty": "No hay sesiones en el historial",
    "search_placeholder": "Buscar sesiones",
    "share": "Compartir sesión",
    "rename": "Renombrar",
    "more_actions": "Más acciones de la sesión"
  },
  "nightingale": {
    "title": "Nightingale AI",
    "new_chat": "Nueva sesión",
    "sessions": "Sesión",
    "llm_configs": "Gestión de LLM",
    "skills": "Gestión de skills",
    "mcp_servers": "Gestión de MCP",
    "ai_task": "Canal de tareas",
    "collapse_sidebar": "Contraer el panel de IA",
    "expand_sidebar": "Expandir el panel de IA",
    "welcome_cards": {
      "overview": {
        "title": "Conoce Nightingale rápidamente",
        "description": "Entiende en un minuto qué pueden hacer el producto y el asistente de IA",
        "prompt": "Preséntame en un minuto las funciones principales de Nightingale y qué puedes hacer por mí"
      },
      "alerts": {
        "title": "Revisar mis alertas",
        "description": "Qué reglas se disparan demasiado y cuáles no se han disparado nunca",
        "prompt": "Haz un balance de mis reglas de alerta: cuáles se dispararon con más frecuencia en los últimos 7 días y cuáles no se dispararon ninguna vez"
      },
      "create_alert": {
        "title": "Crea una alerta con una frase",
        "description": "Describe el escenario y yo genero la PromQL y el umbral",
        "prompt": "Crea una regla de alerta: que se dispare cuando el uso de CPU del host supere el 80 % durante 5 minutos"
      }
    }
  },
  "input": {
    "placeholder": "Escribe tu pregunta. Enter envía, Shift + Enter añade un salto de línea",
    "share_readonly_placeholder": "Modo de compartición de solo lectura",
    "send": "Send",
    "stop": "Stop"
  },
  "query": {
    "title": "Consulta",
    "copied": "Consulta copiada",
    "copy": "Copiar",
    "execute": "Ejecutar consulta",
    "execute_disabled": "No se proporcionó un callback de ejecución; solo se podrá copiar"
  },
  "action": {
    "query_generator": "Generar consulta"
  },
  "message": {
    "generating": "Pensando...",
    "processing": "Aún procesando",
    "hint": "Aviso",
    "no_llm_title": "No hay ningún modelo de lenguaje configurado en este entorno",
    "no_llm_content": "Ve a la página de <a>gestión de LLM</a> para añadir una configuración de modelo",
    "stopped": "Generación detenida",
    "request_failed": "La solicitud falló",
    "retry_later": "Inténtalo de nuevo más tarde.",
    "empty_response": "No hay respuesta disponible",
    "thinking": "Razonamiento",
    "unsupported_type": "Tipo de contenido no admitido: {{type}}"
  },
  "form_select": {
    "title": "Completa los datos siguientes para continuar:",
    "approval_title": "Confirma si deseas ejecutar la acción anterior:",
    "busi_group": "Grupo de negocio",
    "datasource": "Origen de datos",
    "team": "Equipo",
    "skill_scope": "Visibilidad",
    "placeholder_select": "Selecciona",
    "confirm": "Aceptar"
  },
  "alert_rule": {
    "title": "Regla de alerta",
    "copy": "Copiar",
    "copied": "ID de la regla copiado",
    "duration_seconds": "Durante {{seconds}} segundos",
    "field": {
      "id": "ID de la regla",
      "name": "Nombre de la regla",
      "group": "Grupo de negocio",
      "datasource": "Origen de datos",
      "cate": "Tipo de origen de datos",
      "severity": "Severidad de la alerta",
      "metric": "Métrica monitorizada",
      "condition": "Condición de disparo",
      "note": "Contenido de la alerta"
    },
    "severity": {
      "critical": "Critical",
      "warning": "Warning",
      "info": "Info"
    }
  },
  "dashboard": {
    "title": "Dashboard",
    "copied": "ID del dashboard copiado",
    "field": {
      "id": "ID del dashboard",
      "name": "Nombre",
      "group": "Grupo de negocio",
      "datasource": "Origen de datos predeterminado",
      "panels_count": "Paneles",
      "variables_count": "Variables",
      "tags": "Etiquetas"
    }
  },
  "input_request": {
    "title": "It needs to check something first"
  },
  "page_action": {
    "title": "Acción en la página",
    "malformed": "Esta acción no tiene contenido y no se puede ejecutar",
    "not_run": "No ejecutada en esta página",
    "unsupported": "La página actual no ofrece la acción «{{name}}»",
    "done": "Ejecutada",
    "failed": "Error",
    "declined": "Sin aplicar",
    "running": "En ejecución",
    "done_count": "Resultados: {{count}}",
    "done_empty": "Sin datos"
  },
  "dock": {
    "placeholder_draft": "Escribe el siguiente mensaje y envíalo al terminar",
    "wait_to_send": "Sigue en ejecución. El borrador se conserva; envíalo al terminar.",
    "close_and_stop": "Cerrar y detener",
    "new_conversation": "Nueva conversación",
    "try": "Prueba",
    "key_fill": "Rellenar",
    "key_send": "Enviar",
    "prompt_cpu": "CPU del host",
    "prompt_cpu_query": "Genera una consulta del uso de CPU del host",
    "prompt_memory": "Memoria del host",
    "prompt_memory_query": "Genera una consulta del uso de memoria del host",
    "prompt_disk": "Disco del host",
    "prompt_disk_query": "Genera una consulta del uso de disco del host",
    "prompt_sql_tables": "Qué tablas hay",
    "prompt_sql_tables_query": "Lista las tablas de esta fuente de datos",
    "prompt_sql_per_minute": "Filas por minuto, última hora",
    "prompt_sql_per_minute_query": "Escribe una consulta que cuente filas por minuto en la última hora",
    "prompt_sql_group": "Conteo por estado",
    "prompt_sql_group_query": "Escribe una consulta que cuente filas agrupadas por estado",
    "prompt_log_errors": "Logs de error, última hora",
    "prompt_log_errors_query": "Escribe SQL que liste los logs de error de la última hora",
    "prompt_log_per_minute": "Volumen de logs por minuto",
    "prompt_log_per_minute_query": "Escribe SQL que cuente logs por minuto en la última hora",
    "prompt_log_group": "Conteo por servicio",
    "prompt_log_group_query": "Escribe SQL que cuente logs agrupados por servicio",
    "prompt_search_errors": "Logs de error, última hora",
    "prompt_search_errors_query": "Busca los logs de error de la última hora",
    "prompt_search_service": "Logs de un servicio",
    "prompt_search_service_query": "Busca los logs recientes de un servicio",
    "prompt_search_timeout": "Logs que mencionan timeout",
    "prompt_search_timeout_query": "Busca los logs que mencionan timeout",
    "open": "Ask AI for a query",
    "close": "Close",
    "expand": "Show",
    "collapse": "Hide",
    "idle": "Nothing yet",
    "understanding": "Generando la consulta",
    "stopped": "Stopped",
    "failed": "Error en la consulta",
    "asked": "Se necesita más información",
    "replied": "Replied",
    "applying": "Introduciendo la consulta",
    "querying": "Ejecutando la consulta",
    "success": "Consulta completada",
    "success_count": "{{count}} series encontradas",
    "success_rows": "Se encontraron {{count}} filas",
    "empty": "No se encontraron datos",
    "changed": "La página ha cambiado, consulta sin aplicar",
    "undone": "Cambio deshecho",
    "undo": "Deshacer este cambio",
    "stopped_unchanged": "Detenido, sin cambios",
    "stopped_filled": "Detenido sin ejecutar",
    "stopped_queried": "Detenido; consulta enviada",
    "turn_failed": "Error en la respuesta",
    "timeout": "La consulta ha agotado el tiempo de espera. Inténtalo de nuevo",
    "placeholder_first": "Describe the query you want, e.g. \"CPU usage per host\"",
    "placeholder_first_sql": "Describe la consulta que quieres, p. ej. «filas por minuto en la última hora»",
    "placeholder_follow_up": "Keep going…",
    "placeholder_answer": "Answer it…",
    "reviewing": "Revisando resultados",
    "view_reply": "Ver respuesta",
    "changed_touched": "Editaste la consulta; el asistente se detuvo",
    "reply_failed": "Consulta lista; falló la respuesta"
  },
  "empty": {
    "greeting_prefix": "Hola, soy"
  }
};

export default es_ES;
