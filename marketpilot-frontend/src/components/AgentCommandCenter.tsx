import React, { useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Flame,
  PlusCircle,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Zap,
} from 'lucide-react';
import { api } from '../api/endpoints';

export const AgentCommandCenter: React.FC = () => {
  const [agentState, setAgentState] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick Log Organic Video form
  const [showLogForm, setShowLogForm] = useState(false);
  const [prodName, setProdName] = useState('');
  const [platform, setPlatform] = useState<'tiktok' | 'instagram' | 'facebook'>('tiktok');
  const [hookPreview, setHookPreview] = useState('');
  const [views, setViews] = useState('');
  const [comments, setComments] = useState('');
  const [shares, setShares] = useState('');
  const [logging, setLogging] = useState(false);

  const loadState = async () => {
    setRunning(true);
    try {
      const data = await api.getAgentState();
      setAgentState(data);
    } catch {
      // Keep graceful UI if backend is waking up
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

  const meta = agentState?.meta_connection;
  const obs = agentState?.observations;
  const actions = agentState?.actions || [];
  const learnedCount = agentState?.learning_summary?.total_signals || 0;

  return (
    <section className="bg-white border border-brand-line rounded-2xl p-5 sm:p-6 shadow-card space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <Brain size={11} />
            <span>Autonomous Agent Loop · Phase 1</span>
          </span>
          <h2 className="text-lg sm:text-xl font-display font-extrabold text-brand-ink mt-1">
            Observe → Think → Act → Learn Command Center
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitors your organic Reels/TikToks &amp; Meta Ads, detects viral winners ready to boost, and learns from every approval.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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

      {/* Quick Log Organic Video Form */}
      {showLogForm && (
        <form onSubmit={handleLogOrganic} className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-3">
          <div className="flex items-center justify-between">
            <strong className="text-xs font-extrabold text-brand-ink">
              Log a Posted Organic Video (TikTok / Instagram / Facebook)
            </strong>
            <span className="text-[10px] text-emerald-800 font-semibold">
              Videos with 3,000+ views or 10+ comments auto-flag as Ready to Boost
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

                {/* Paid Ad Boost Wrapper shown when Organic Winner Boost is Approved */}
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
    </section>
  );
};
