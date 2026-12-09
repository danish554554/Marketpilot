import { apiClient, API_BASE_URL } from './client';
import {
  AIComplianceReport,
  BrandKit,
  BusinessWorkspace,
  MarketingBudget,
  MarketingStrategy,
  Offer,
  PlannerContentItem,
  Product,
  TrendSignal,
  UserProfile,
  WorkspaceHealthReport,
} from '../types';

export const api = {
  // Auth
  login: async (email: string, password: string) => {
    const res = await apiClient.post('/auth/login', { email, password });
    return res.data;
  },
  register: async (email: string, password: string, businessName: string, fullName?: string, targetCountry: string = 'Pakistan', industry: string = 'E-Commerce & Retail') => {
    const res = await apiClient.post('/auth/register', {
      email,
      password,
      full_name: fullName || businessName,
      business_name: businessName,
      target_country: targetCountry,
      industry,
    });
    return res.data;
  },
  logout: async (accessToken: string, refreshToken?: string) => {
    const res = await apiClient.post('/auth/logout', {
      access_token: accessToken,
      refresh_token: refreshToken || accessToken,
    });
    return res.data;
  },
  verifyOtp: async (email: string, token: string) => {
    const res = await apiClient.post('/auth/verify-otp', { email, token });
    return res.data;
  },
  resendOtp: async (email: string) => {
    const res = await apiClient.post('/auth/resend-otp', { email });
    return res.data;
  },
  requestPasswordReset: async (email: string, redirectUrl?: string) => {
    const defaultRedirect = typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
    const res = await apiClient.post('/auth/password-reset', {
      email,
      redirect_url: redirectUrl || defaultRedirect,
    });
    return res.data;
  },
  updatePassword: async (newPassword: string) => {
    const res = await apiClient.put('/auth/password', { new_password: newPassword });
    return res.data;
  },
  getProfile: async (): Promise<UserProfile> => {
    const res = await apiClient.get('/profile');
    return res.data;
  },

  // Workspace
  getWorkspaceMe: async (): Promise<BusinessWorkspace> => {
    const res = await apiClient.get('/workspaces/me');
    return res.data;
  },
  createWorkspace: async (data: Partial<BusinessWorkspace>): Promise<BusinessWorkspace> => {
    const res = await apiClient.post('/workspaces', data);
    return res.data;
  },
  updateWorkspace: async (data: Partial<BusinessWorkspace>): Promise<BusinessWorkspace> => {
    const res = await apiClient.patch('/workspaces/me', data);
    return res.data;
  },

  // Brand Kit
  getBrandKit: async (): Promise<BrandKit> => {
    const res = await apiClient.get('/brand-kit/me');
    return res.data;
  },
  saveBrandKit: async (data: Partial<BrandKit>): Promise<BrandKit> => {
    try {
      const res = await apiClient.post('/brand-kit', data);
      return res.data;
    } catch {
      const res = await apiClient.patch('/brand-kit/me', data);
      return res.data;
    }
  },

  // Products
  getProducts: async (availableOnly = false): Promise<Product[]> => {
    const endpoint = availableOnly ? '/products/available' : '/products';
    const res = await apiClient.get(endpoint);
    return res.data;
  },
  addProduct: async (data: Partial<Product>): Promise<Product> => {
    const res = await apiClient.post('/products', data);
    return res.data;
  },
  deleteProduct: async (id: string) => {
    await apiClient.delete(`/products/${id}`);
  },
  importProductsCsv: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/products/import/csv', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },
  importProductsSpreadsheet: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/products/import/csv', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },
  downloadProductExcelTemplate: async () => {
    const res = await apiClient.get('/products/import/template/excel', {
      responseType: 'blob',
    });
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'marketpilot_products_template.xlsx';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },
  researchProductFunnel: async (params: {
    product_name: string;
    product_description?: string;
    product_features?: string[];
    product_pain_points?: string[];
    price?: number;
    category?: string;
    industry?: string;
    target_country?: string;
    target_language?: string;
    refresh_seed?: number;
  }) => {
    const res = await apiClient.post('/products/funnel-research', params);
    return res.data;
  },

  // Offers
  getOffers: async (): Promise<Offer[]> => {
    const res = await apiClient.get('/offers');
    return res.data;
  },
  createOffer: async (data: Partial<Offer>): Promise<Offer> => {
    const res = await apiClient.post('/offers', data);
    return res.data;
  },

  // Budget
  getBudget: async (): Promise<MarketingBudget> => {
    const res = await apiClient.get('/budget/me');
    return res.data;
  },
  saveBudget: async (data: Partial<MarketingBudget>): Promise<MarketingBudget> => {
    try {
      const res = await apiClient.post('/budget', data);
      return res.data;
    } catch {
      const res = await apiClient.patch('/budget/me', data);
      return res.data;
    }
  },

  // Trends
  getTrends: async (params?: { scope?: string; country?: string; platform?: string }): Promise<TrendSignal[]> => {
    const searchParams = new URLSearchParams();
    if (params?.scope) searchParams.append('scope', params.scope);
    if (params?.country) searchParams.append('country', params.country);
    if (params?.platform && params.platform !== 'all') searchParams.append('platform', params.platform);
    const qs = searchParams.toString();
    const res = await apiClient.get(`/trends${qs ? '?' + qs : ''}`);
    return res.data;
  },
  getMatchedTrends: async (): Promise<TrendSignal[]> => {
    const res = await apiClient.get('/trends/match');
    return res.data;
  },
  ingestLiveTrends: async (params?: {
    geo?: string;
    category_hint?: string;
    limit_per_source?: number;
  }): Promise<{ ingested_count: number; skipped_count: number; model_used: string; signals: TrendSignal[] }> => {
    const res = await apiClient.post('/trends/ingest', params || {});
    return res.data;
  },

  // Strategy Engine
  generateStrategy: async (params: {
    title?: string;
    timeframe: 'weekly' | 'monthly' | 'quarterly';
    primary_goal?: string;
    include_trends?: boolean;
    custom_instructions?: string;
  }): Promise<MarketingStrategy> => {
    const res = await apiClient.post('/strategy/generate', params);
    return res.data;
  },
  getStrategies: async (): Promise<MarketingStrategy[]> => {
    const res = await apiClient.get('/strategy');
    return res.data.strategies || [];
  },
  getActiveStrategy: async (): Promise<MarketingStrategy> => {
    const res = await apiClient.get('/strategy/active');
    return res.data;
  },
  updateStrategyStatus: async (strategyId: string, status: string): Promise<MarketingStrategy> => {
    const res = await apiClient.patch(`/strategy/${strategyId}`, { status });
    return res.data;
  },

  // Planner
  generateBatchCalendar: async (params: {
    start_date: string;
    end_date: string;
    days_per_week: number;
    strategy_id?: string;
  }): Promise<PlannerContentItem[]> => {
    const res = await apiClient.post('/planner/generate-batch', params);
    return res.data.items || [];
  },
  batchGenerateCalendar: async (params: {
    start_date: string;
    end_date: string;
    days_per_week: number;
    strategy_id?: string;
  }): Promise<PlannerContentItem[]> => {
    const res = await apiClient.post('/planner/generate-batch', params);
    return res.data.items || [];
  },
  getCalendar: async (startDate: string, endDate: string): Promise<PlannerContentItem[]> => {
    const res = await apiClient.get(`/planner/calendar?start_date=${startDate}&end_date=${endDate}`);
    return res.data.items || [];
  },
  getPlannerItems: async (): Promise<PlannerContentItem[]> => {
    const res = await apiClient.get('/planner/items');
    return res.data || [];
  },
  updatePlannerItem: async (itemId: string, data: Partial<PlannerContentItem>): Promise<PlannerContentItem> => {
    const res = await apiClient.patch(`/planner/items/${itemId}`, data);
    return res.data;
  },
  updateCalendarItemStatus: async (itemId: string, status: string): Promise<PlannerContentItem> => {
    const res = await apiClient.patch(`/planner/items/${itemId}/status?status=${status}`);
    return res.data;
  },
  generateStudioCopy: async (params: {
    product_name: string;
    product_description?: string;
    product_features?: string[];
    product_pain_points?: string[];
    channel: string;
    format: string;
    trend_topic?: string;
    hook_idea?: string;
    custom_instructions?: string;
    target_country?: string;
    target_language?: string;
    variation_seed?: number;
  }): Promise<{ hook: string; caption: string; call_to_action: string; hashtags: string; ai_model_used: string }> => {
    const res = await apiClient.post('/planner/generate-copy', params);
    return res.data;
  },
  generateVoiceover: async (params: {
    script: string;
    target_country?: string;
    target_language?: string;
    speaker_style?: string;
  }): Promise<{
    target_country: string;
    target_language: string;
    localized_voiceover_script: string;
    phonetic_or_roman_script?: string;
    cultural_notes?: string;
    suggested_audio_pacing: string;
    word_count: number;
    estimated_duration_seconds: number;
  }> => {
    const res = await apiClient.post('/planner/generate-voiceover', params);
    return res.data;
  },
  validateGuardrails: async (params: {
    text: string;
    prohibited_words: string[];
    product_name?: string;
    product_stock?: number;
  }): Promise<{ passed: boolean; status: string; detected_prohibited_words: string[]; violations: string[]; safety_message: string }> => {
    const res = await apiClient.post('/planner/validate-guardrails', params);
    return res.data;
  },

  // Reporting & Export
  getWorkspaceHealth: async (): Promise<WorkspaceHealthReport> => {
    const res = await apiClient.get('/reporting/workspace-health');
    return res.data;
  },
  getAiCompliance: async (): Promise<AIComplianceReport> => {
    const res = await apiClient.get('/reporting/ai-compliance');
    return res.data;
  },
  exportStrategyUrl: (strategyId: string, format: 'markdown' | 'csv' | 'html' | 'json') => {
    return `${API_BASE_URL}/export/strategy/${strategyId}?format=${format}`;
  },
  exportCalendarUrl: (startDate: string, endDate: string, format: 'csv' | 'markdown' | 'html' | 'json') => {
    return `${API_BASE_URL}/export/calendar?start_date=${startDate}&end_date=${endDate}&format=${format}`;
  },
  downloadWorkspaceBackup: async () => {
    const res = await apiClient.get('/export/workspace-backup');
    return res.data;
  },

  // E-Commerce Closed-Loop Learning & Feedback
  recordLearningFeedback: async (params: {
    signal_type: 'copied' | 'scheduled' | 'approved' | 'regenerated' | 'winner' | 'poor';
    product_name?: string;
    channel?: string;
    funnel_stage?: string;
    hook_text?: string;
    offer_text?: string;
    roas?: number;
    ctr?: number;
    orders_count?: number;
    rto_rate?: number;
    notes?: string;
  }) => {
    const res = await apiClient.post('/learning/feedback', params);
    return res.data;
  },
  getLearningInsights: async (): Promise<{
    total_signals: number;
    winning_hooks: string[];
    avoided_hooks: string[];
    top_channels: string[];
    winning_offers: string[];
    recent_signals: any[];
  }> => {
    const res = await apiClient.get('/learning/insights');
    return res.data;
  },

  // Autonomous Agent Loop (Observe -> Think -> Act -> Learn)
  getAgentState: async () => {
    const res = await apiClient.get('/agent/state');
    return res.data;
  },
  runAgentCycle: async (accessToken?: string) => {
    const res = await apiClient.post('/agent/run-cycle', {
      access_token: accessToken || undefined,
    });
    return res.data;
  },
  logOrganicVideo: async (params: {
    product_name: string;
    platform: string;
    hook_preview: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saved: number;
    permalink?: string;
  }) => {
    const res = await apiClient.post('/agent/log-organic', params);
    return res.data;
  },
  decideAgentAction: async (actionId: string, decision: 'approve' | 'reject') => {
    const res = await apiClient.post(`/agent/actions/${actionId}/decide`, { decision });
    return res.data;
  },

  // Phase 2: Meta Webhooks & Instant Comment-to-DM Sales Bot
  getSalesBotState: async () => {
    const res = await apiClient.get('/sales-bot/state');
    return res.data;
  },
  updateSalesBotSettings: async (params: {
    auto_reply_enabled?: boolean;
    comment_to_dm_enabled?: boolean;
    spam_auto_hide?: boolean;
    order_link?: string;
    whatsapp_number?: string;
  }) => {
    const res = await apiClient.post('/sales-bot/settings', params);
    return res.data;
  },
  simulateSalesBot: async (params: {
    platform: 'instagram' | 'facebook';
    event_type: 'comment' | 'dm';
    text: string;
    sender_name?: string;
    post_caption?: string;
  }) => {
    const res = await apiClient.post('/sales-bot/simulate', params);
    return res.data;
  },

  // Phase 3: Auto-Publish & Auto-Boost with Spend Guardrail
  getExecutionState: async () => {
    const res = await apiClient.get('/agent/execution/state');
    return res.data;
  },
  updateExecutionSettings: async (params: {
    dry_run_mode?: boolean;
    max_daily_budget_pkr?: number;
    auto_publish_enabled?: boolean;
    auto_boost_enabled?: boolean;
  }) => {
    const res = await apiClient.post('/agent/execution/settings', params);
    return res.data;
  },
  executePublish: async (params: {
    platform: 'facebook' | 'instagram';
    caption: string;
    media_url?: string;
    is_video?: boolean;
    product_name?: string;
  }) => {
    const res = await apiClient.post('/agent/execute/publish', params);
    return res.data;
  },
  executeBoost: async (params: {
    product_name: string;
    daily_budget_pkr: number;
    hook_preview?: string;
    permalink?: string;
  }) => {
    const res = await apiClient.post('/agent/execute/boost', params);
    return res.data;
  },
};
