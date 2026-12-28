const pt_BR = {
  "toolbar": {
    "current_chat": "Sessão atual",
    "new_chat": "Nova sessão",
    "history": "Histórico de sessões",
    "share": "Compartilhar",
    "share_copied": "Link de compartilhamento copiado",
    "switch_to_drawer": "Alternar para modo gaveta",
    "switch_to_floating": "Alternar para modo flutuante"
  },
  "history": {
    "untitled": "Nova sessão",
    "today": "Hoje",
    "yesterday": "Ontem",
    "earlier": "Mais antigo",
    "unknown_time": "--:--",
    "delete_confirm": "Excluir esta sessão?",
    "empty": "Nenhuma sessão no histórico",
    "search_placeholder": "Buscar sessões",
    "share": "Compartilhar sessão",
    "rename": "Renomear",
    "more_actions": "Mais ações da sessão"
  },
  "nightingale": {
    "title": "Nightingale AI",
    "new_chat": "Nova sessão",
    "sessions": "Sessão",
    "llm_configs": "Gerenciamento de LLM",
    "skills": "Gerenciamento de Skills",
    "mcp_servers": "Gerenciamento de MCP",
    "ai_task": "Canal de tarefas",
    "collapse_sidebar": "Recolher painel de IA",
    "expand_sidebar": "Expandir painel de IA",
    "welcome_cards": {
      "overview": {
        "title": "Conheça o Nightingale rapidamente",
        "description": "Entenda em um minuto o que o produto e o assistente de IA podem fazer",
        "prompt": "Apresente em um minuto os recursos principais do Nightingale e o que você pode fazer por mim"
      },
      "alerts": {
        "title": "Revisar meus alertas",
        "description": "Quais regras disparam demais e quais nunca dispararam",
        "prompt": "Faça um balanço das minhas regras de alerta: quais dispararam com mais frequência nos últimos 7 dias e quais nunca dispararam"
      },
      "create_alert": {
        "title": "Crie um alerta com uma frase",
        "description": "Descreva o cenário e eu gero a PromQL e o limiar",
        "prompt": "Crie uma regra de alerta: disparar quando o uso de CPU do host ficar acima de 80% por 5 minutos"
      }
    }
  },
  "input": {
    "placeholder": "Digite sua pergunta. Enter envia, Shift + Enter quebra a linha",
    "share_readonly_placeholder": "Modo de compartilhamento somente leitura",
    "send": "Enviar",
    "stop": "Parar"
  },
  "query": {
    "title": "Consulta",
    "copied": "Consulta copiada",
    "copy": "Copiar",
    "execute": "Executar consulta",
    "execute_disabled": "Nenhum callback de execução foi fornecido; apenas a cópia estará disponível"
  },
  "action": {
    "query_generator": "Gerar consulta"
  },
  "message": {
    "generating": "Pensando...",
    "processing": "Ainda processando",
    "hint": "Aviso",
    "no_llm_title": "Não há nenhum modelo de linguagem configurado neste ambiente",
    "no_llm_content": "Acesse a página <a>Gerenciamento de LLM</a> para adicionar uma configuração de modelo",
    "stopped": "Geração interrompida",
    "request_failed": "Falha na requisição",
    "retry_later": "Tente novamente mais tarde.",
    "empty_response": "Nenhuma resposta disponível",
    "thinking": "Raciocínio",
    "unsupported_type": "Tipo de conteúdo não suportado: {{type}}",
    "retry": "Tentar novamente"
  },
  "form_select": {
    "title": "Informe os dados abaixo para continuar:",
    "approval_title": "Confirme se deseja executar a ação acima:",
    "busi_group": "Grupo de negócio",
    "datasource": "Fonte de dados",
    "team": "Equipe",
    "skill_scope": "Visibilidade",
    "placeholder_select": "Selecione",
    "confirm": "Confirmar"
  },
  "alert_rule": {
    "title": "Regra de alerta",
    "copy": "Copiar",
    "copied": "ID da regra copiado",
    "duration_seconds": "Por {{seconds}} segundos",
    "field": {
      "id": "ID da regra",
      "name": "Nome da regra",
      "group": "Grupo de negócio",
      "datasource": "Fonte de dados",
      "cate": "Tipo de fonte de dados",
      "severity": "Severidade do alerta",
      "metric": "Métrica monitorada",
      "condition": "Condição de disparo",
      "note": "Conteúdo do alerta"
    },
    "severity": {
      "critical": "Critical",
      "warning": "Warning",
      "info": "Info"
    }
  },
  "dashboard": {
    "title": "Dashboard",
    "copied": "ID do dashboard copiado",
    "field": {
      "id": "ID do dashboard",
      "name": "Nome",
      "group": "Grupo de negócio",
      "datasource": "Fonte de dados padrão",
      "panels_count": "Painéis",
      "variables_count": "Variáveis",
      "tags": "Rótulos"
    }
  },
  "input_request": {
    "title": "Precisa confirmar algo"
  },
  "page_action": {
    "title": "Ação na página",
    "malformed": "Esta ação não tem conteúdo e não pode ser executada",
    "not_run": "Não executada nesta página",
    "done": "Executada",
    "failed": "Falhou",
    "declined": "Não aplicado",
    "running": "Em execução",
    "done_count": "Resultados: {{count}}",
    "done_empty": "Sem dados",
    "time_range": "Período",
    "failed_reason": "Falhou: {{message}}"
  },
  "dock": {
    "placeholder_draft": "Escreva a próxima mensagem e envie ao concluir",
    "wait_to_send": "Ainda em execução. O rascunho foi mantido; envie ao concluir.",
    "close_and_stop": "Fechar e parar",
    "new_conversation": "Nova conversa",
    "try": "Experimente",
    "key_fill": "Preencher",
    "key_send": "Enviar",
    "prompt_cpu": "CPU do host",
    "prompt_cpu_query": "Gere uma consulta sobre o uso de CPU do host",
    "prompt_memory": "Memória do host",
    "prompt_memory_query": "Gere uma consulta sobre o uso de memória do host",
    "prompt_disk": "Disco do host",
    "prompt_disk_query": "Gere uma consulta sobre o uso de disco do host",
    "prompt_sql_tables": "Quais tabelas existem",
    "prompt_sql_tables_query": "Liste as tabelas desta fonte de dados",
    "prompt_sql_per_minute": "Linhas por minuto, última hora",
    "prompt_sql_per_minute_query": "Escreva uma consulta contando linhas por minuto na última hora",
    "prompt_sql_group": "Contagem por status",
    "prompt_sql_group_query": "Escreva uma consulta contando linhas agrupadas por status",
    "prompt_log_errors": "Logs de erro, última hora",
    "prompt_log_errors_query": "Escreva um SQL que liste os logs de erro da última hora",
    "prompt_log_per_minute": "Volume de logs por minuto",
    "prompt_log_per_minute_query": "Escreva um SQL que conte logs por minuto na última hora",
    "prompt_log_group": "Contagem por serviço",
    "prompt_log_group_query": "Escreva um SQL que conte logs agrupados por serviço",
    "prompt_search_errors": "Logs de erro, última hora",
    "prompt_search_errors_query": "Encontre os logs de erro da última hora",
    "prompt_search_service": "Logs de um serviço",
    "prompt_search_service_query": "Encontre os logs recentes de um serviço",
    "prompt_search_timeout": "Logs que mencionam timeout",
    "prompt_search_timeout_query": "Encontre os logs que mencionam timeout",
    "open": "Pedir uma consulta à IA",
    "close": "Fechar",
    "expand": "Mostrar",
    "collapse": "Ocultar",
    "idle": "Sem atividade",
    "understanding": "Gerando a consulta",
    "stopped": "Parado",
    "failed": "Falha na consulta",
    "asked": "Mais informações necessárias",
    "replied": "Respondido",
    "applying": "Preenchendo a consulta",
    "querying": "Executando a consulta",
    "success": "Consulta concluída",
    "success_count": "{{count}} séries encontradas",
    "success_rows": "{{count}} linhas encontradas",
    "empty": "Nenhum dado encontrado",
    "changed": "A página mudou, consulta não aplicada",
    "undone": "Alteração desfeita",
    "undo": "Desfazer esta alteração",
    "stopped_unchanged": "Interrompido, nada foi alterado",
    "stopped_filled": "Parado antes de executar",
    "stopped_queried": "Parado; consulta enviada",
    "turn_failed": "Falha na resposta",
    "timeout": "Tempo esgotado, tente novamente",
    "placeholder_first": "Descreva a consulta, ex.: \"uso de CPU por host\"",
    "placeholder_first_sql": "Descreva a consulta que você quer, ex.: \"linhas por minuto na última hora\"",
    "placeholder_follow_up": "Continue ajustando…",
    "placeholder_answer": "Responda…",
    "reviewing": "Analisando resultados",
    "view_reply": "Ver resposta",
    "changed_touched": "Você alterou a página; o assistente parou",
    "reply_failed": "Consulta concluída; resposta falhou"
  },
  "empty": {
    "greeting_prefix": "Olá, eu sou"
  }
};

export default pt_BR;
