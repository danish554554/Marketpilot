import React, { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Flame,
  MessageCircle,
  PlusCircle,
  RefreshCw,
  Rocket,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Webhook,
  Zap,
} from 'lucide-react';
import { api } from '../api/endpoints';

export const AgentCommandCenter: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'loop' | 'sales_bot' | 'execution'>('loop');

  // ── Phase 1 State ──────────────────────────────────────────────────────────
  const [agentState, setAgentState] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showLogForm, setShowLogForm] = useState(false);
  const [prodName, setProdName] = useState('');
  const [platform, setPlatform] = useState<'tiktok' | 'instagram' | 'facebook'>('tiktok');
  const [hookPreview, setHookPreview] = useState('');
  const [views, setViews] = useState('');
  const [comments, setComments] = useState('');
  const [shares, setShares] = useState('');
  const [logging, setLogging] = useState(false);

  // ── Phase 2 Sales Bot State ────────────────────────────────────────────────
  const [botState, setBotState] = useState<any>(null);
  const [savingBot, setSavingBot] = useState(false);
  const [simPlatform, setSimPlatform] = useState<'instagram' | 'facebook'>('instagram');
  const [simType, setSimType] = useState<'comment' | 'dm'>('comment');
  const [simText, setSimText] = useState('Price kya hai? COD milegi kya?');
  const [simProductHint, setSimProductHint] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState<'url' | 'token' | null>(null);
  const [orderLinkInput, setOrderLinkInput] = useState('');
  const [waInput, setWaInput] = useState('');

  // ── Phase 3 Execution State ────────────────────────────────────────────────
  const [execState, setExecState] = useState<any>(null);
  const [savingExec, setSavingExec] = useState(false);
  const [capInput, setCapInput] = useState('3000');
  const [pubPlatform, setPubPlatform] = useState<'facebook' | 'instagram'>('facebook');
  const [pubProduct, setPubProduct] = useState('');
  const [pubCaption, setPubCaption] = useState('');
  const [pubMediaUrl, setPubMediaUrl] = useState('');
  const [pubIsVideo, setPubIsVideo] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [boostProd, setBoostProd] = useState('');
  const [boostBudget, setBoostBudget] = useState('1500');
  const [boostHook, setBoostHook] = useState('');
  const [boosting, setBoosting] = useState(false);

  const loadState = async () => {
    setRunning(true);
    try {
      const [aData, bData, eData] = await Promise.allSettled([
        api.getAgentState(),
        api.getSalesBotState(),
        api.getExecutionState(),
      ]);
      if (aData.status === 'fulfilled') setAgentState(aData.value);
      if (bData.status === 'fulfilled') {
        setBotState(bData.value);
        setOrderLinkInput(bData.value?.settings?.order_link || '');
        setWaInput(bData.value?.settings?.whatsapp_number || '');
      }
      if (eData.status === 'fulfilled') {
        setExecState(eData.value);
        setCapInput(String(eData.value?.settings?.max_daily_budget_pkr ?? 3000));
      }
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    loadState();
  }, []);

  const handleRunCycle = async () => {
    setRunning(true);
    try {
      const data = await api.runAgentCycle();
      setAgentState(data);
    } finally {
      setRunning(false);
    }
  };

  const handleDecide = async (actionId: string, decision: 'approve' | 'reject') => {
    setDecidingId(actionId);
    try {
      const res = await api.decideAgentAction(actionId, decision);
      setAgentState((prev: any) => {
        if (!prev) return prev;
        return {
          ...prev,
          learning_summary: res.learning_summary || prev.learning_summary,
          actions: (prev.actions || []).map((a: any) =>
            a.id === actionId
              ? { ...a, status: res.status, boost_wrapper: res.boost_wrapper || a.boost_wrapper }
              : a
          ),
        };
      });
    } finally {
      setDecidingId(null);
    }
  };

  const handleLogOrganic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !hookPreview.trim()) return;
    setLogging(true);
    try {
      const res = await api.logOrganicVideo({
        product_name: prodName.trim(),
        platform,
        hook_preview: hookPreview.trim(),
        views: Number(views) || 0,
        likes: Math.round((Number(views) || 0) * 0.06),
        comments: Number(comments) || 0,
        shares: Number(shares) || 0,
        saved: Math.round((Number(shares) || 0) * 1.2),
      });
      if (res?.agent_state) {
        setAgentState(res.agent_state);
      }
      setProdName('');
      setHookPreview('');
      setViews('');
      setComments('');
      setShares('');
      setShowLogForm(false);
    } finally {
      setLogging(false);
    }
  };

  const handleCopyBoost = (actionId: string, wrapper: any) => {
    const txt = `${wrapper.ad_headline}\n\n${wrapper.primary_text}`;
    navigator.clipboard.writeText(txt);
    setCopiedId(actionId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleBotSetting = async (patch: Record<string, any>) => {
    setSavingBot(true);
    try {
      const res = await api.updateSalesBotSettings(patch);
      setBotState((prev: any) => (prev ? { ...prev, settings: res.settings } : prev));
    } finally {
      setSavingBot(false);
    }
  };

  const handleSaveLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleToggleBotSetting({
      order_link: orderLinkInput.trim(),
      whatsapp_number: waInput.trim(),
    });
  };

  const handleSimulateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simText.trim()) return;
    setSimulating(true);
    try {
      const res = await api.simulateSalesBot({
        platform: simPlatform,
        event_type: simType,
        text: simText.trim(),
        post_caption: simProductHint.trim(),
      });
      setBotState((prev: any) => (prev ? { ...prev, events: res.events } : prev));
    } finally {
      setSimulating(false);
    }
  };

  const copyWebhookItem = (type: 'url' | 'token', val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedWebhook(type);
    setTimeout(() => setCopiedWebhook(null), 2000);
  };

  const handleToggleExecSetting = async (patch: Record<string, any>) => {
    setSavingExec(true);
    try {
      const res = await api.updateExecutionSettings(patch);
      setExecState((prev: any) => (prev ? { ...prev, settings: res.settings } : prev));
    } finally {
      setSavingExec(false);
    }
  };

  const handleSaveCap = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(capInput);
    if (!num || num < 100) return;
    await handleToggleExecSetting({ max_daily_budget_pkr: num });
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubCaption.trim()) return;
    setPublishing(true);
    try {
      const res = await api.executePublish({
        platform: pubPlatform,
        caption: pubCaption.trim(),
        media_url: pubMediaUrl.trim() || undefined,
        is_video: pubIsVideo,
        product_name: pubProduct.trim() || undefined,
      });
      setExecState((prev: any) => (prev ? { ...prev, history: res.history } : prev));
      setPubCaption('');
      setPubMediaUrl('');
    } finally {
      setPublishing(false);
    }
  };

  const handleBoostWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boostProd.trim()) return;
    setBoosting(true);
    try {
      const res = await api.executeBoost({
        product_name: boostProd.trim(),
        daily_budget_pkr: Number(boostBudget) || 1500,
        hook_preview: boostHook.trim(),
      });
      setExecState((prev: any) => (prev ? { ...prev, history: res.history } : prev));
    } finally {
      setBoosting(false);
    }
  };

  const execCfg = execState?.settings || {};
  const execHistory = execState?.history || [];

  const meta = agentState?.meta_connection;
  const obs = agentState?.observations;
  const actions = agentState?.actions || [];
  const learnedCount = agentState?.learning_summary?.total_signals || 0;

  const botCfg = botState?.settings || {};
  const botEvents = botState?.events || [];
  const webhookInfo = botState?.webhook_info || {
    callback_url: 'https://marketpilot-r22y.onrender.com/api/v1/webhooks/meta',
    verify_token: 'marketpilot_meta_verify_2026',
  };

  return (
    <section className="bg-white border border-brand-line rounded-2xl p-5 sm:p-6 shadow-card space-y-5">
      {/* Header + Phase Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <Brain size={11} />
            <span>Autonomous E-Commerce Agent</span>
          </span>
          <h2 className="text-lg sm:text-xl font-display font-extrabold text-brand-ink mt-1">
            {activeTab === 'loop'
              ? 'Observe → Think → Act → Learn Command Center'
              : activeTab === 'sales_bot'
              ? 'Instant Comment-to-DM Sales Bot & Meta Webhooks'
              : 'Auto-Publish & Boost Ads (with Daily Spend Guardrail)'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === 'loop'
              ? 'Monitors your organic Reels/TikToks & Meta Ads, detects viral winners ready to boost, and learns from every approval.'
              : activeTab === 'sales_bot'
              ? 'Automatically replies to Instagram & Facebook "Price?" comments and sends COD order details in DM 24/7.'
              : 'Publishes posts to Facebook/Instagram and boosts winning organic videos within your strict daily spend cap.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('loop')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'loop'
                  ? 'bg-white text-brand-green shadow-2xs'
                  : 'text-slate-600 hover:text-brand-ink'
              }`}
            >
              <Brain size={13} />
              <span>Phase 1: Loop</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sales_bot')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'sales_bot'
                  ? 'bg-white text-brand-green shadow-2xs'
                  : 'text-slate-600 hover:text-brand-ink'
              }`}
            >
              <MessageCircle size={13} />
              <span>Phase 2: Sales Bot</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('execution')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'execution'
                  ? 'bg-white text-brand-green shadow-2xs'
                  : 'text-slate-600 hover:text-brand-ink'
              }`}
            >
              <Rocket size={13} />
              <span>Phase 3: Publish &amp; Boost</span>
            </button>
          </div>
        </div>
      </div>

      {/* ═══════════════════════ TAB 1: PHASE 1 AGENT LOOP ═══════════════════════ */}
      {activeTab === 'loop' && (
        <>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLogForm((v) => !v)}
              className="px-3 py-2 rounded-xl border border-brand-line bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle size={13} className="text-brand-green" />
              <span>Log Organic Video</span>
            </button>
            <button
              type="button"
              onClick={handleRunCycle}
              disabled={running}
              className="px-3.5 py-2 rounded-xl bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
              <span>{running ? 'Running Loop...' : 'Run Agent Cycle'}</span>
            </button>
          </div>

          {/* 4-Stage Visual Loop Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-slate-500">
                <Eye size={12} className="text-blue-600" />
                <span>1. Observe</span>
              </div>
              <p className="text-lg font-display font-extrabold text-brand-ink mt-1">
                {obs?.organic_videos_count ?? 0} Videos
              </p>
              <p className="text-[10px] text-slate-500">
                {meta?.has_ig ? `IG @${meta.ig_username || 'Connected'}` : 'Meta Token + Manual Sync'}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-amber-800">
                <Flame size={12} className="text-amber-600" />
                <span>2. Think (Winners)</span>
              </div>
              <p className="text-lg font-display font-extrabold text-amber-900 mt-1">
                {obs?.organic_winners_count ?? 0} Ready to Boost
              </p>
              <p className="text-[10px] text-amber-800/80">Virality score ≥ 60/100</p>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-emerald-800">
                <Zap size={12} className="text-brand-green" />
                <span>3. Act (Queue)</span>
              </div>
              <p className="text-lg font-display font-extrabold text-emerald-900 mt-1">
                {actions.filter((a: any) => a.status === 'pending').length} Pending
              </p>
              <p className="text-[10px] text-emerald-800/80">Human-approved actions</p>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-indigo-800">
                <Activity size={12} className="text-indigo-600" />
                <span>4. Learn (Memory)</span>
              </div>
              <p className="text-lg font-display font-extrabold text-indigo-900 mt-1">
                {learnedCount} Signals
              </p>
              <p className="text-[10px] text-indigo-800/80">Feeds next AI scripts</p>
            </div>
          </div>

          {showLogForm && (
            <form onSubmit={handleLogOrganic} className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between">
                <strong className="text-xs font-extrabold text-brand-ink">
                  Log a Posted Organic Video (TikTok / Instagram / Facebook)
                </strong>
                <span className="text-[10px] text-emerald-800 font-semibold">
                  3,000+ views or 10+ comments auto-flag as Ready to Boost
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product name (e.g. Electric Shaver)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white font-semibold"
                >
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram Reels</option>
                  <option value="facebook">Facebook Reels</option>
                </select>
                <input
                  type="text"
                  required
                  value={hookPreview}
                  onChange={(e) => setHookPreview(e.target.value)}
                  placeholder="Video hook used (first 3 seconds)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 items-center">
                <input
                  type="number"
                  min="0"
                  value={views}
                  onChange={(e) => setViews(e.target.value)}
                  placeholder="Views (e.g. 8500)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
                <input
                  type="number"
                  min="0"
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Comments (e.g. 24)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
                <input
                  type="number"
                  min="0"
                  value={shares}
                  onChange={(e) => setShares(e.target.value)}
                  placeholder="Shares (e.g. 15)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
                <button
                  type="submit"
                  disabled={logging}
                  className="col-span-3 sm:col-span-1 px-4 py-2 rounded-lg bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {logging ? 'Scoring...' : 'Save & Analyze'}
                </button>
              </div>
            </form>
          )}

          {/* Proposed Agent Actions */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles size={13} className="text-brand-green" />
              <span>Agent Recommended Actions</span>
            </h3>

            {actions.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Click <strong>Run Agent Cycle</strong> to observe your latest metrics and generate actions.
              </div>
            ) : (
              <div className="space-y-3">
                {actions.map((act: any) => (
                  <div
                    key={act.id}
                    className="p-4 rounded-xl border border-slate-200 bg-[#fafcfb] space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                          {act.stage}
                        </span>
                        <h4 className="text-sm font-bold text-brand-ink mt-1">{act.title}</h4>
                      </div>

                      {act.status === 'pending' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={decidingId === act.id}
                            onClick={() => handleDecide(act.id, 'approve')}
                            className="px-3 py-1.5 rounded-lg bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <ThumbsUp size={12} />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={decidingId === act.id}
                            onClick={() => handleDecide(act.id, 'reject')}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <ThumbsDown size={12} />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full inline-flex items-center gap-1 ${
                            act.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          <CheckCircle2 size={11} />
                          <span>{act.status} · Learned</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{act.reason}</p>

                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                      <span>
                        <strong className="text-slate-700">Budget:</strong> {act.recommended_budget}
                      </span>
                      <span>
                        <strong className="text-slate-700">Impact:</strong> {act.expected_impact}
                      </span>
                    </div>

                    {act.boost_wrapper && (
                      <div className="mt-2 p-3.5 rounded-xl bg-slate-900 text-slate-100 space-y-2 border border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold uppercase text-emerald-400">
                            🔥 Ready-to-Boost Paid Ad Wrapper (Keep Organic Social Proof)
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyBoost(act.id, act.boost_wrapper)}
                            className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === act.id ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedId === act.id ? 'Copied!' : 'Copy Ad Copy'}</span>
                          </button>
                        </div>
                        <p className="text-xs font-bold text-white">{act.boost_wrapper.ad_headline}</p>
                        <pre className="whitespace-pre-wrap text-[11px] text-slate-200 font-sans leading-relaxed">
                          {act.boost_wrapper.primary_text}
                        </pre>
                        <p className="text-[10px] text-amber-300">{act.boost_wrapper.targeting_tip}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ═══════════════════════ TAB 2: PHASE 2 SALES BOT ═══════════════════════ */}
      {activeTab === 'sales_bot' && (
        <div className="space-y-5">
          {/* Webhook Setup + Mode Toggles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-brand-ink">
                <Webhook size={14} className="text-brand-green" />
                <span>Meta App Webhook Credentials (Instagram &amp; Facebook)</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Paste these into <strong>Meta App Dashboard → Webhooks</strong> and subscribe to <code>comments</code> &amp; <code>messages</code>.
              </p>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <span className="text-[9px] font-bold uppercase text-slate-400 block">Callback URL</span>
                    <code className="text-[11px] text-brand-ink truncate block">{webhookInfo.callback_url}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyWebhookItem('url', webhookInfo.callback_url)}
                    className="text-[10px] font-bold text-brand-green shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    {copiedWebhook === 'url' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedWebhook === 'url' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <span className="text-[9px] font-bold uppercase text-slate-400 block">Verify Token</span>
                    <code className="text-[11px] text-brand-ink truncate block">{webhookInfo.verify_token}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyWebhookItem('token', webhookInfo.verify_token)}
                    className="text-[10px] font-bold text-brand-green shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    {copiedWebhook === 'token' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedWebhook === 'token' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold text-brand-ink">
                  <Shield size={14} className="text-brand-green" />
                  <span>Automation Controls</span>
                </div>
                <button
                  type="button"
                  disabled={savingBot}
                  onClick={() => handleToggleBotSetting({ auto_reply_enabled: !botCfg.auto_reply_enabled })}
                  className={`px-3 py-1 rounded-full text-[10px] font-extrabold cursor-pointer transition-all ${
                    botCfg.auto_reply_enabled
                      ? 'bg-brand-green text-white'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  {botCfg.auto_reply_enabled ? '● LIVE AUTO-REPLY ON' : '○ DRY-RUN PREVIEW MODE'}
                </button>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(botCfg.comment_to_dm_enabled ?? true)}
                    onChange={(e) => handleToggleBotSetting({ comment_to_dm_enabled: e.target.checked })}
                  />
                  <span>Comment-to-DM Auto Send</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(botCfg.spam_auto_hide ?? true)}
                    onChange={(e) => handleToggleBotSetting({ spam_auto_hide: e.target.checked })}
                  />
                  <span>Auto-Hide Spam Comments</span>
                </label>
              </div>

              <form onSubmit={handleSaveLinks} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={orderLinkInput}
                  onChange={(e) => setOrderLinkInput(e.target.value)}
                  placeholder="Store Order URL"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-brand-line bg-white"
                />
                <input
                  type="text"
                  value={waInput}
                  onChange={(e) => setWaInput(e.target.value)}
                  placeholder="WhatsApp e.g. 0300-1234567"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-brand-line bg-white"
                />
                <button
                  type="submit"
                  disabled={savingBot}
                  className="px-3 py-1.5 rounded-lg bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Order Info
                </button>
              </form>
            </div>
          </div>

          {/* Live Comment / DM Simulator */}
          <form onSubmit={handleSimulateBot} className="p-4 rounded-xl border border-slate-200 bg-[#fafcfb] space-y-3">
            <div className="flex items-center justify-between">
              <strong className="text-xs font-extrabold text-brand-ink flex items-center gap-1.5">
                <Send size={13} className="text-brand-green" />
                <span>Test Sales Bot (Simulate a Buyer Comment or DM)</span>
              </strong>
              <span className="text-[10px] text-slate-500">
                Matches your catalog product &amp; drafts public reply + private COD DM
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={simPlatform}
                onChange={(e) => setSimPlatform(e.target.value as any)}
                className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg border border-brand-line bg-white font-semibold"
              >
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
              </select>
              <select
                value={simType}
                onChange={(e) => setSimType(e.target.value as any)}
                className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg border border-brand-line bg-white font-semibold"
              >
                <option value="comment">Comment</option>
                <option value="dm">Direct DM</option>
              </select>
              <input
                type="text"
                value={simProductHint}
                onChange={(e) => setSimProductHint(e.target.value)}
                placeholder="Post caption / product (optional)"
                className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
              />
              <input
                type="text"
                required
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="Buyer message (e.g. Price kya hai?)"
                className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
              />
              <button
                type="submit"
                disabled={simulating}
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {simulating ? 'Thinking...' : 'Test Bot'}
              </button>
            </div>
          </form>

          {/* Handled Comments & DMs Feed */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Recent Handled Comments &amp; DMs ({botEvents.length})
            </h3>
            {botEvents.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                No webhook events yet. Click <strong>Test Bot</strong> above to preview how your Comment-to-DM Sales Bot responds to buyers!
              </div>
            ) : (
              <div className="space-y-3">
                {botEvents.map((ev: any) => (
                  <div key={ev.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px]">
                          {ev.platform} · {ev.event_type}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold uppercase text-[9px]">
                          {ev.intent?.replace('_', ' ')}
                        </span>
                        <strong className="text-brand-ink">{ev.sender_name}:</strong>
                        <span className="text-slate-700 italic">“{ev.incoming_text}”</span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                        {ev.matched_product} · {ev.execution_status}
                      </span>
                    </div>

                    {ev.comment_reply && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <span className="text-[9px] font-extrabold uppercase text-slate-400 block mb-0.5">
                          Public Comment Reply:
                        </span>
                        <p className="text-slate-800 font-medium">{ev.comment_reply}</p>
                      </div>
                    )}

                    {ev.dm_message && (
                      <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs">
                        <span className="text-[9px] font-extrabold uppercase text-emerald-800 block mb-1">
                          Private DM Sent to Buyer:
                        </span>
                        <pre className="whitespace-pre-wrap font-sans text-slate-800 leading-relaxed">
                          {ev.dm_message}
                        </pre>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* ═══════════════════════ TAB 3: PHASE 3 PUBLISH & BOOST ═══════════════════════ */}
      {activeTab === 'execution' && (
        <div className="space-y-5">
          {/* Spend Guardrail + Safe Dry-Run Control */}
          <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-extrabold text-brand-ink">
                <ShieldCheck size={15} className="text-brand-green" />
                <span>Daily Spend Guardrail &amp; Execution Mode</span>
              </div>
              <p className="text-[11px] text-slate-600">
                Any ad boost above your daily cap is automatically blocked. Meta campaigns are always created <strong>PAUSED</strong> for final review.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSaveCap} className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-600">Max Cap (Rs.):</span>
                <input
                  type="number"
                  min="100"
                  value={capInput}
                  onChange={(e) => setCapInput(e.target.value)}
                  className="w-24 px-2.5 py-1.5 text-xs rounded-lg border border-brand-line bg-white font-bold"
                />
                <button
                  type="submit"
                  disabled={savingExec}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Save
                </button>
              </form>
              <button
                type="button"
                disabled={savingExec}
                onClick={() => handleToggleExecSetting({ dry_run_mode: !execCfg.dry_run_mode })}
                className={`px-3 py-1.5 rounded-full text-[10px] font-extrabold cursor-pointer ${
                  execCfg.dry_run_mode !== false
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-brand-green text-white'
                }`}
              >
                {execCfg.dry_run_mode !== false ? '○ SAFE DRY-RUN MODE' : '● LIVE META EXECUTION ON'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Auto-Publish Form */}
            <form onSubmit={handlePublishPost} className="p-4 rounded-xl border border-slate-200 bg-[#fafcfb] space-y-3">
              <strong className="text-xs font-extrabold text-brand-ink flex items-center gap-1.5">
                <Send size={13} className="text-brand-green" />
                <span>Publish Post / Reel to Facebook or Instagram</span>
              </strong>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pubPlatform}
                  onChange={(e) => setPubPlatform(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white font-semibold"
                >
                  <option value="facebook">Facebook Page</option>
                  <option value="instagram">Instagram Professional</option>
                </select>
                <input
                  type="text"
                  value={pubProduct}
                  onChange={(e) => setPubProduct(e.target.value)}
                  placeholder="Product name (optional)"
                  className="px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
              </div>
              <textarea
                required
                rows={3}
                value={pubCaption}
                onChange={(e) => setPubCaption(e.target.value)}
                placeholder="Paste your ready caption / script from Content Studio..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={pubMediaUrl}
                  onChange={(e) => setPubMediaUrl(e.target.value)}
                  placeholder="Public image/video URL (required for Instagram)"
                  className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
                />
                <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pubIsVideo}
                    onChange={(e) => setPubIsVideo(e.target.checked)}
                  />
                  <span>Reel/Video</span>
                </label>
                <button
                  type="submit"
                  disabled={publishing}
                  className="px-4 py-2 rounded-lg bg-brand-green hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {publishing ? 'Sending...' : execCfg.dry_run_mode !== false ? 'Test Publish (Dry-Run)' : 'Publish Live'}
                </button>
              </div>
            </form>

            {/* Auto-Boost Winning Video Form */}
            <form onSubmit={handleBoostWinner} className="p-4 rounded-xl border border-slate-200 bg-[#fafcfb] space-y-3">
              <strong className="text-xs font-extrabold text-brand-ink flex items-center gap-1.5">
                <Flame size={13} className="text-amber-600" />
                <span>Boost Winning Organic Video (Guardrail Protected)</span>
              </strong>
              <input
                type="text"
                required
                value={boostProd}
                onChange={(e) => setBoostProd(e.target.value)}
                placeholder="Winning product name (e.g. Electric Shaver)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
              />
              <input
                type="text"
                value={boostHook}
                onChange={(e) => setBoostHook(e.target.value)}
                placeholder="Winning organic video hook / URL"
                className="w-full px-3 py-2 text-xs rounded-lg border border-brand-line bg-white"
              />
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 flex-1">
                  <span className="text-[11px] font-bold text-slate-600 shrink-0">Daily Budget (Rs.):</span>
                  <input
                    type="number"
                    min="100"
                    value={boostBudget}
                    onChange={(e) => setBoostBudget(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-brand-line bg-white font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={boosting}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {boosting ? 'Checking Cap...' : 'Boost Winner'}
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                Try entering a budget above Rs. {execCfg.max_daily_budget_pkr ?? 3000} to see the Spend Guardrail block it automatically.
              </p>
            </form>
          </div>

          {/* Execution Log */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Execution History ({execHistory.length})
            </h3>
            {execHistory.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                No executions yet. Test publishing or boosting above, or approve an action in Phase 1.
              </div>
            ) : (
              <div className="space-y-2">
                {execHistory.map((ex: any) => (
                  <div key={ex.id} className="p-3 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 mr-2">
                        {ex.action_type?.replace('_', ' ')} · {ex.platform}
                      </span>
                      <strong className="text-brand-ink">{ex.product_name}</strong>
                      <p className="text-[11px] text-slate-600 mt-1">{ex.detail}</p>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full shrink-0 ${
                        ex.status === 'blocked_guardrail'
                          ? 'bg-rose-100 text-rose-800'
                          : ex.status?.includes('live') || ex.status?.includes('created')
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
