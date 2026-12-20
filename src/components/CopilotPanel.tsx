import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Send, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CopilotProposalItem, SessionUser } from '../types';
import { formatPkrExact } from '../types';

interface CopilotPanelProps {
  open: boolean;
  onClose: () => void;
  user: SessionUser;
  proposals: CopilotProposalItem[];
  aiConfigured: boolean;
  onRefresh: () => void;
}

const QUICK_PROMPTS = [
  'Draft a polite overdue rent reminder for December balances.',
  'Summarize current occupancy and rental yield priorities.',
  'Propose a landlord payout release for November net rent.',
  'Triage open HVAC and gate maintenance tickets by urgency.',
];

export function CopilotPanel({
  open,
  onClose,
  user,
  proposals,
  aiConfigured,
  onRefresh,
}: CopilotPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<CopilotProposalItem | null>(null);
  const [confirmNote, setConfirmNote] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);

  if (!open) return null;

  const canApprove = user.role === 'SUPER_ADMIN' || user.role === 'AGENCY_OWNER';

  const handleAnalyze = async (text?: string) => {
    const query = (text ?? prompt).trim();
    if (!query) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest<CopilotProposalItem>('/api/copilot/analyze', {
        method: 'POST',
        body: JSON.stringify({ prompt: query }),
      });
      setPrompt('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Copilot analysis.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (decision: 'APPROVE' | 'REJECT') => {
    if (!confirmTarget) return;
    setDecisionBusy(true);
    setError('');
    try {
      await apiRequest(`/api/copilot/proposals/${confirmTarget.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, confirmationNote: confirmNote }),
      });
      setConfirmTarget(null);
      setConfirmNote('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record decision.');
    } finally {
      setDecisionBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-xs" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
        aria-label="Operations Copilot"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Operations Copilot
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Human-in-the-loop · Scoped to {user.agencyName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Copilot"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!aiConfigured && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
              Live AI analysis uses <span className="font-mono">GEMINI_API_KEY</span> from Settings &rarr; Secrets. You can still review and approve existing queued proposals below.
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Quick Operations Prompts</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => handleAnalyze(q)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 hover:border-blue-500 hover:bg-blue-50/60 transition-colors dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-blue-600 dark:hover:bg-blue-950/30 disabled:opacity-60"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Proposals &amp; Drafts ({proposals.length})
            </p>

            {proposals.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{p.kind.replace(/_/g, ' ')}</span>
                  <span className="font-mono font-medium">
                    {p.status}
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {p.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {p.summary}
                </p>
                {p.draftContent && (
                  <p className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    {p.draftContent}
                  </p>
                )}
                {p.amountPkr !== null && (
                  <p className="mt-2 font-mono text-xs font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                    Ledger impact: {formatPkrExact(p.amountPkr)}
                  </p>
                )}

                {p.requiresApproval && p.status === 'PROPOSED' && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Approval required
                    </span>
                    {canApprove ? (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(p)}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                      >
                        Review &amp; Decide
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Owner role required
                      </span>
                    )}
                  </div>
                )}

                {p.status === 'APPROVED' && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approved and logged in audit trail
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAnalyze();
          }}
          className="border-t border-slate-200 p-4 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Copilot to draft, triage, or summarize..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={busy || !prompt.trim()}
            aria-label="Send prompt to Copilot"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>

      {/* Human-in-the-Loop Confirmation Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmTarget(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Confirm sensitive Copilot action"
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-base font-semibold">Confirm Sensitive Action</h3>
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              {confirmTarget.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {confirmTarget.summary}
            </p>
            {confirmTarget.amountPkr !== null && (
              <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                {formatPkrExact(confirmTarget.amountPkr)}
              </p>
            )}
            <label htmlFor="hitl-note" className="mt-4 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Approval Audit Note
            </label>
            <input
              id="hitl-note"
              type="text"
              value={confirmNote}
              onChange={(e) => setConfirmNote(e.target.value)}
              placeholder="e.g. Verified against bank slip and lease terms"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={decisionBusy}
                onClick={() => handleDecision('REJECT')}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={decisionBusy}
                onClick={() => handleDecision('APPROVE')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {decisionBusy ? 'Logging...' : 'Approve & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
