const fr_FR = {
  "toolbar": {
    "current_chat": "Conversation en cours",
    "new_chat": "Nouvelle conversation",
    "history": "Historique des conversations",
    "share": "Partager",
    "share_copied": "Lien de partage copié",
    "switch_to_drawer": "Passer en mode tiroir",
    "switch_to_floating": "Passer en mode fenêtre flottante"
  },
  "history": {
    "untitled": "Nouvelle conversation",
    "today": "Aujourd'hui",
    "yesterday": "Hier",
    "earlier": "Plus ancien",
    "unknown_time": "--:--",
    "delete_confirm": "Supprimer cette conversation ?",
    "empty": "Aucune conversation dans l'historique",
    "search_placeholder": "Rechercher une conversation",
    "share": "Partager la conversation",
    "rename": "Renommer",
    "more_actions": "Autres actions sur la conversation"
  },
  "nightingale": {
    "title": "Nightingale AI",
    "new_chat": "Nouvelle conversation",
    "sessions": "Conversation",
    "llm_configs": "Gestion des LLM",
    "skills": "Gestion des skills",
    "mcp_servers": "Gestion MCP",
    "ai_task": "Canal de tâches",
    "collapse_sidebar": "Replier le panneau IA",
    "expand_sidebar": "Déplier le panneau IA",
    "welcome_cards": {
      "overview": {
        "title": "Découvrir Nightingale rapidement",
        "description": "Comprendre en une minute ce que le produit et l'assistant IA savent faire",
        "prompt": "Présente-moi en une minute les fonctions essentielles de Nightingale et ce que tu peux faire pour moi"
      },
      "alerts": {
        "title": "Faire le point sur mes alertes",
        "description": "Quelles règles sont les plus bruyantes et lesquelles ne se sont jamais déclenchées",
        "prompt": "Fais le point sur mes règles d'alerte : lesquelles se sont déclenchées le plus souvent ces 7 derniers jours et lesquelles ne se sont jamais déclenchées"
      },
      "create_alert": {
        "title": "Créer une alerte en une phrase",
        "description": "Décrivez la situation et je génère la PromQL et le seuil",
        "prompt": "Crée une règle d'alerte : déclencher lorsque l'utilisation CPU d'un hôte dépasse 80 % pendant 5 minutes"
      }
    }
  },
  "input": {
    "placeholder": "Saisissez votre question ; Entrée pour envoyer, Maj + Entrée pour aller à la ligne",
    "share_readonly_placeholder": "Mode partage en lecture seule",
    "send": "Envoyer",
    "stop": "Arrêter"
  },
  "query": {
    "title": "Requête",
    "copied": "Requête copiée",
    "copy": "Copier",
    "execute": "Exécuter la requête",
    "execute_disabled": "Aucun callback d'exécution n'a été fourni : seule la copie est possible"
  },
  "action": {
    "query_generator": "Générer la requête"
  },
  "message": {
    "generating": "Réflexion en cours…",
    "processing": "Traitement toujours en cours",
    "hint": "Information",
    "no_llm_title": "Aucune configuration LLM sur cet environnement",
    "no_llm_content": "Ajoutez une configuration LLM depuis la page <a>Gestion des LLM</a>",
    "stopped": "Génération interrompue",
    "request_failed": "La requête a échoué",
    "retry_later": "Réessayez plus tard.",
    "empty_response": "Aucune réponse",
    "thinking": "Raisonnement",
    "unsupported_type": "Type de contenu non pris en charge : {{type}}",
    "retry": "Réessayer"
  },
  "form_select": {
    "title": "Complétez les informations suivantes pour continuer :",
    "approval_title": "Confirmez l'exécution des actions ci-dessus :",
    "busi_group": "Groupe métier",
    "datasource": "Source de données",
    "team": "Équipe",
    "skill_scope": "Visibilité",
    "placeholder_select": "Sélectionnez",
    "confirm": "Valider"
  },
  "alert_rule": {
    "title": "Règle d'alerte",
    "copy": "Copier",
    "copied": "ID de la règle copié",
    "duration_seconds": "Pendant {{seconds}} secondes",
    "field": {
      "id": "ID de la règle",
      "name": "Nom de la règle",
      "group": "Groupe métier",
      "datasource": "Source de données",
      "cate": "Type de source de données",
      "severity": "Gravité de l'alerte",
      "metric": "Métrique surveillée",
      "condition": "Condition de déclenchement",
      "note": "Contenu de l'alerte"
    },
    "severity": {
      "critical": "Critical",
      "warning": "Warning",
      "info": "Info"
    }
  },
  "dashboard": {
    "title": "Tableau de bord",
    "copied": "ID du tableau de bord copié",
    "field": {
      "id": "ID du tableau de bord",
      "name": "Nom",
      "group": "Groupe métier",
      "datasource": "Source de données par défaut",
      "panels_count": "Nombre de panneaux",
      "variables_count": "Nombre de variables",
      "tags": "Étiquettes"
    }
  },
  "input_request": {
    "title": "Une précision est nécessaire"
  },
  "page_action": {
    "title": "Action sur la page",
    "malformed": "Cette action est vide et ne peut pas être exécutée",
    "not_run": "Non exécutée sur cette page",
    "done": "Exécutée",
    "failed": "Échec",
    "declined": "Non appliqué",
    "running": "En cours",
    "done_count": "Résultats : {{count}}",
    "done_empty": "Aucune donnée",
    "time_range": "Période",
    "failed_reason": "Échec : {{message}}"
  },
  "dock": {
    "placeholder_draft": "Rédigez le prochain message, puis envoyez-le une fois terminé",
    "wait_to_send": "Traitement en cours. Le brouillon est conservé ; envoyez-le une fois terminé.",
    "close_and_stop": "Fermer et arrêter",
    "new_conversation": "Nouvelle conversation",
    "try": "Essayez",
    "key_fill": "Remplir",
    "key_send": "Envoyer",
    "prompt_cpu": "CPU de l’hôte",
    "prompt_cpu_query": "Génère une requête sur l’utilisation du CPU de l’hôte",
    "prompt_memory": "Mémoire de l’hôte",
    "prompt_memory_query": "Génère une requête sur l’utilisation de la mémoire de l’hôte",
    "prompt_disk": "Disque de l’hôte",
    "prompt_disk_query": "Génère une requête sur l’utilisation du disque de l’hôte",
    "prompt_sql_tables": "Quelles tables existent",
    "prompt_sql_tables_query": "Liste les tables de cette source de données",
    "prompt_sql_per_minute": "Lignes par minute, dernière heure",
    "prompt_sql_per_minute_query": "Écris une requête comptant les lignes par minute sur la dernière heure",
    "prompt_sql_group": "Compte par statut",
    "prompt_sql_group_query": "Écris une requête comptant les lignes groupées par statut",
    "prompt_log_errors": "Logs d'erreur, dernière heure",
    "prompt_log_errors_query": "Écris un SQL listant les logs d'erreur de la dernière heure",
    "prompt_log_per_minute": "Volume de logs par minute",
    "prompt_log_per_minute_query": "Écris un SQL comptant les logs par minute sur la dernière heure",
    "prompt_log_group": "Compte par service",
    "prompt_log_group_query": "Écris un SQL comptant les logs groupés par service",
    "prompt_search_errors": "Logs d'erreur, dernière heure",
    "prompt_search_errors_query": "Trouve les logs d'erreur de la dernière heure",
    "prompt_search_service": "Logs d'un service",
    "prompt_search_service_query": "Trouve les logs récents d'un service",
    "prompt_search_timeout": "Logs mentionnant timeout",
    "prompt_search_timeout_query": "Trouve les logs qui mentionnent timeout",
    "open": "Demander une requête à l’IA",
    "close": "Fermer",
    "expand": "Afficher",
    "collapse": "Masquer",
    "idle": "Aucune activité",
    "understanding": "Génération de la requête",
    "stopped": "Arrêté",
    "failed": "Échec de la requête",
    "asked": "En attente de réponse",
    "replied": "Réponse reçue",
    "applying": "Saisie de la requête",
    "querying": "Exécution de la requête",
    "success": "Requête terminée",
    "success_count": "{{count}} séries trouvées",
    "success_rows": "{{count}} lignes trouvées",
    "empty": "Aucune donnée trouvée",
    "changed": "La page a changé, requête non appliquée",
    "undone": "Modification annulée",
    "undo": "Annuler cette modification",
    "stopped_unchanged": "Arrêté, aucune modification",
    "stopped_filled": "Arrêté avant exécution",
    "stopped_queried": "Arrêté, requête envoyée",
    "turn_failed": "Échec de la réponse",
    "timeout": "La requête a expiré. Veuillez réessayer",
    "placeholder_first": "Décrivez la requête, ex. « utilisation CPU par hôte »",
    "placeholder_first_sql": "Décrivez la requête voulue, p. ex. « lignes par minute sur la dernière heure »",
    "placeholder_follow_up": "Continuer à ajuster…",
    "placeholder_answer": "Répondez…",
    "reviewing": "Lecture des résultats",
    "view_reply": "Lire la réponse",
    "changed_touched": "Page modifiée, assistant arrêté",
    "reply_failed": "Requête exécutée, réponse indisponible"
  },
  "empty": {
    "greeting_prefix": "Bonjour, je suis"
  }
};

export default fr_FR;
