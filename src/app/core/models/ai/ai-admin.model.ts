export interface AiAdminBreakerState {
  open: boolean;
  failures: number;
}

export interface AiAdminSyncRun {
  id: string;
  model_name: string;
  status: string;
  scanned: number;
  embedded: number;
  unchanged: number;
  removed: number;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface AiAdminEvalRun {
  id: string;
  kind: string;
  name: string;
  metrics: Record<string, unknown>;
  dataset_note: string | null;
  created_at: string | null;
}

export interface AiAdminLlmCallStat {
  provider: string;
  status: string;
  count: number;
  avg_latency_ms: number | null;
}

export interface AiAdminMetrics {
  generated_at: string;
  days: number;
  system: {
    status: string;
    db: { core: string; ai: string };
    embedding: {
      model: string;
      loaded_vectors: number;
      stored_vectors: number;
    };
    llm: {
      local: { model: string; base_url: string };
      external: { provider: string; model: string; enabled: boolean };
    };
    breakers: Record<string, AiAdminBreakerState>;
    active_chat_leases: number;
    quotas: {
      chat_daily_limit_per_user: number;
      external_daily_cap: number;
      max_concurrent_per_user: number;
      quota_timezone: string;
    };
  };
  usage: {
    today: {
      requests: number;
      local_calls: number;
      external_calls: number;
      input_tokens: number;
      output_tokens: number;
      est_cost_usd: number;
      external_cap_used: number;
      external_cap_limit: number;
    };
    period: {
      requests: number;
      local_calls: number;
      external_calls: number;
      input_tokens: number;
      output_tokens: number;
      est_cost_usd: number;
    };
    llm_calls: AiAdminLlmCallStat[];
  };
  chatbot: {
    conversations: number;
    total_messages: number;
    user_messages: number;
    assistant_messages: number;
    avg_latency_ms: number | null;
    feedback_up: number;
    feedback_down: number;
    down_reasons: { reason: string; count: number }[];
  };
  recommendations: {
    requests: number;
    cold_start_count: number;
    cold_start_rate: number;
    personalization_count: number;
    avg_latency_ms: number | null;
    events: {
      IMPRESSION: number;
      CLICK: number;
      SAVE: number;
      CONTACT: number;
      ctr_pct: number;
    };
  };
  sync_runs: AiAdminSyncRun[];
  eval_runs: AiAdminEvalRun[];
}

export interface AiEmbeddingSyncResponse {
  id: string;
  status: string;
  model_name: string;
  scanned: number;
  embedded: number;
  unchanged: number;
  removed: number;
  error: string | null;
  loaded_vectors: number;
}
