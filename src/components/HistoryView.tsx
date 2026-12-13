import { useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  History,
  MessageCircle,
  PhoneCall,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { AssistantConfig, CallRecord } from "../types";
import {
  buildFallbackWhatsAppReport,
  buildPlainTextTranscript,
  buildWhatsAppDraftUrl,
  downloadTextFile,
  formatDuration,
  formatRelativeDate,
  isValidWhatsAppNumber,
  maskPhone,
} from "../lib/storage";

interface HistoryViewProps {
  records: CallRecord[];
  config: AssistantConfig;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onStartTestCall: () => void;
  onOpenWhatsAppSettings: () => void;
  onRequestSmartCall?: (name: string, phone: string) => void;
}

type HistoryFilter = "all" | "en" | "hi" | "urgent";

export function HistoryView({
  records,
  config,
  onDeleteRecord,
  onClearAll,
  onStartTestCall,
  onOpenWhatsAppSettings,
  onRequestSmartCall,
}: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedReportId, setCopiedReportId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (filter === "urgent" && !rec.urgent) return false;
      if (
        filter === "hi" &&
        !rec.detectedLanguages.some((l) => /hi/i.test(l)) &&
        rec.languageMode !== "hi"
      ) {
        return false;
      }
      if (
        filter === "en" &&
        !rec.detectedLanguages.some((l) => /en/i.test(l)) &&
        rec.languageMode !== "en"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.callerName.toLowerCase().includes(q) ||
        rec.callerPhone.toLowerCase().includes(q) ||
        rec.summary.toLowerCase().includes(q) ||
        rec.callerIntent.toLowerCase().includes(q)
      );
    });
  }, [records, search, filter]);

  const selected = records.find((r) => r.id === selectedId) || null;

  async function copyTranscript(record: CallRecord) {
    const text = buildPlainTextTranscript(record, config.maskPhoneNumbers);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(record.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  async function copyReport(record: CallRecord, reportText: string) {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopiedReportId(record.id);
      window.setTimeout(() => setCopiedReportId(null), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  function downloadRecord(record: CallRecord) {
    const text = buildPlainTextTranscript(record, config.maskPhoneNumbers);
    const safeName = record.callerName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "call";
    downloadTextFile(`${safeName}-transcript.txt`, text);
  }

  function downloadAllHistory() {
    const combined = records
      .map((rec) => buildPlainTextTranscript(rec, config.maskPhoneNumbers))
      .join("\n\n========================================\n\n");
    downloadTextFile("mahboob-ai-call-history.txt", combined);
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Call History
          </h1>
          <p className="text-sm text-[#9FAAD0] mt-1">
            Review complete saved text transcripts, download files, and open pre-filled WhatsApp reports.
          </p>
        </div>

        {records.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClearAll ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setSelectedId(null);
                    setConfirmClearAll(false);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-500/20 text-rose-200 border border-rose-400/30 text-xs font-medium hover:bg-rose-500/30 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[42px] px-3 rounded-xl text-xs text-[#9FAAD0] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={downloadAllHistory}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#0D132B] hover:bg-[#151E42] border border-indigo-400/15 text-xs font-medium text-blue-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export All</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0D132B] hover:bg-rose-500/15 border border-indigo-400/15 text-xs font-medium text-[#B6C0E0] hover:text-rose-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear History
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Search + filter */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7D8AB4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search callers, intent, or summaries..."
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0D132B] border border-indigo-400/15 text-sm text-white placeholder:text-[#6E7BA6] focus:outline-none focus:border-blue-400/60"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D132B] border border-indigo-400/15 overflow-x-auto">
          {(
            [
              { id: "all", label: "All" },
              { id: "hi", label: "Hindi" },
              { id: "en", label: "English" },
              { id: "urgent", label: "Urgent" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? "bg-indigo-500/30 text-white"
                  : "text-[#9FAAD0] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 px-6 py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-violet-500/15 text-violet-300 flex items-center justify-center mx-auto mb-3">
            <History className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-white">
            {records.length === 0 ? "No call records yet" : "No calls match your filter"}
          </h2>
          <p className="text-sm text-[#9FAAD0] mt-1 max-w-md mx-auto">
            {records.length === 0
              ? "Every real test conversation you run in the Live Call Simulator saves the complete text transcript and WhatsApp report here."
              : "Try clearing your search or choosing a different filter."}
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onStartTestCall}
              className="mt-5 inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Start Simulated Call</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* List */}
          <div className="lg:col-span-5 rounded-2xl bg-[#0D132B] border border-indigo-400/15 divide-y divide-indigo-400/10 overflow-hidden">
            {filtered.map((rec) => {
              const isSelected = selected?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedId(rec.id)}
                  className={`w-full text-left px-5 py-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? "bg-indigo-500/15" : "hover:bg-indigo-500/[0.05]"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-white truncate">{rec.callerName}</p>
                      {rec.urgent && (
                        <span className="text-[11px] font-medium text-amber-300 shrink-0">
                          Urgent
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#9FAAD0] truncate">{rec.summary}</p>
                    <p className="text-[11px] text-[#7D8AB4] tabular-nums">
                      {formatRelativeDate(rec.startedAt)} · {formatDuration(rec.durationSec)} ·{" "}
                      {rec.detectedLanguages.join(", ")}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#7D8AB4] shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Detail panel (desktop inline) */}
          <div className="hidden lg:block lg:col-span-7">
            {selected ? (
              <CallDetailCard
                record={selected}
                config={config}
                copied={copiedId === selected.id}
                copiedReport={copiedReportId === selected.id}
                onCopy={() => void copyTranscript(selected)}
                onCopyReport={(report) => void copyReport(selected, report)}
                onDownload={() => downloadRecord(selected)}
                onOpenWhatsAppSettings={onOpenWhatsAppSettings}
                onCallBack={
                  onRequestSmartCall
                    ? () => onRequestSmartCall(selected.callerName, selected.callerPhone)
                    : undefined
                }
                onDelete={() => {
                  onDeleteRecord(selected.id);
                  setSelectedId(null);
                }}
              />
            ) : (
              <div className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-12 text-center text-sm text-[#8D99C2]">
                Select a call record on the left to inspect its summary, WhatsApp report, and complete text transcript.
              </div>
            )}
          </div>

          {/* Mobile detail sheet */}
          {selected && (
            <div
              className="lg:hidden fixed inset-0 z-50 flex items-end bg-[#03050F]/80 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label="Call transcript details"
            >
              <div className="w-full max-h-[90vh] overflow-y-auto rounded-t-3xl bg-[#0D132B] border-t border-indigo-400/20">
                <div className="w-10 h-1.5 rounded-full bg-indigo-300/25 mx-auto mt-3" />
                <div className="flex justify-end px-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Close details"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="px-4 pb-6">
                  <CallDetailCard
                    record={selected}
                    config={config}
                    copied={copiedId === selected.id}
                    copiedReport={copiedReportId === selected.id}
                    onCopy={() => void copyTranscript(selected)}
                    onCopyReport={(report) => void copyReport(selected, report)}
                    onDownload={() => downloadRecord(selected)}
                    onOpenWhatsAppSettings={onOpenWhatsAppSettings}
                    onCallBack={
                      onRequestSmartCall
                        ? () => onRequestSmartCall(selected.callerName, selected.callerPhone)
                        : undefined
                    }
                    onDelete={() => {
                      onDeleteRecord(selected.id);
                      setSelectedId(null);
                    }}
                    embedded
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface CallDetailCardProps {
  record: CallRecord;
  config: AssistantConfig;
  copied: boolean;
  copiedReport: boolean;
  onCopy: () => void;
  onCopyReport: (reportText: string) => void;
  onDownload: () => void;
  onOpenWhatsAppSettings: () => void;
  onCallBack?: () => void;
  onDelete: () => void;
  embedded?: boolean;
}

function CallDetailCard({
  record,
  config,
  copied,
  copiedReport,
  onCopy,
  onCopyReport,
  onDownload,
  onOpenWhatsAppSettings,
  onCallBack,
  onDelete,
  embedded = false,
}: CallDetailCardProps) {
  const reportText =
    record.whatsappReport?.trim() ||
    buildFallbackWhatsAppReport(
      record,
      config.whatsappReportLanguage,
      config.whatsappIncludeTranscript
    );

  const hasValidWhatsApp = isValidWhatsAppNumber(config.whatsappNumber);
  const waUrl = hasValidWhatsApp
    ? buildWhatsAppDraftUrl(config.whatsappNumber, reportText)
    : null;

  return (
    <div
      className={
        embedded
          ? "space-y-5"
          : "rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-6 space-y-5"
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-indigo-400/10 pb-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white truncate">{record.callerName}</h2>
          <p className="text-xs font-mono text-blue-200/90 tabular-nums mt-0.5">
            {maskPhone(record.callerPhone, config.maskPhoneNumbers)}
          </p>
          <p className="text-xs text-[#8D99C2] mt-1 tabular-nums">
            {new Date(record.startedAt).toLocaleString()} · {formatDuration(record.durationSec)} ·{" "}
            {record.callerIntent} · Simulated Call
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {onCallBack && (
            <button
              type="button"
              onClick={onCallBack}
              className="min-h-[40px] px-3 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-xs font-medium text-blue-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call Back</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDownload}
            className="min-h-[40px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-blue-300" />
            <span>.txt</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            className="min-h-[40px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-blue-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Delete call record"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9FAAD0] hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-blue-300">AI Summary</h3>
        <p className="text-sm text-[#E5ECFF] leading-relaxed">{record.summary}</p>
        <p className="text-xs text-[#8D99C2]">
          {record.disclosurePlayed ? "AI disclosure announced" : "No AI disclosure logged"}
          {record.callbackSuggested ? " · Callback suggested" : ""}
        </p>
      </div>

      {record.actionItems.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-violet-300">Action Items</h3>
          <ul className="space-y-1.5 text-sm text-[#D5DDF5]">
            {record.actionItems.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-blue-400 mt-1" aria-hidden="true">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* WhatsApp report box */}
      <div className="rounded-xl bg-[#070B1D] border border-indigo-400/15 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5 text-violet-300" />
            <span>WhatsApp Report Draft</span>
          </h3>
          <button
            type="button"
            onClick={() => onCopyReport(reportText)}
            className="text-[11px] font-medium text-blue-300 hover:text-blue-200 cursor-pointer"
          >
            {copiedReport ? "Copied" : "Copy report"}
          </button>
        </div>

        <pre className="text-xs text-[#D5DDF5] whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto">
          {reportText}
        </pre>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-indigo-400/10">
          <span className="text-[11px] text-[#7D8AB4]">
            Opens pre-filled draft — press Send inside WhatsApp.
          </span>
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-lg bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <span>Open WhatsApp</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenWhatsAppSettings}
              className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-blue-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Set WhatsApp Number
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3 pt-2 border-t border-indigo-400/10">
        <h3 className="text-xs font-semibold text-[#9FAAD0]">Complete Conversation Text</h3>
        {record.messages.length === 0 ? (
          <p className="text-xs text-[#7D8AB4]">
            Transcript saving was turned off in Privacy settings during this call.
          </p>
        ) : (
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {record.messages.map((m) => (
              <div key={m.id} className="space-y-0.5">
                <p className="text-[11px] font-medium text-[#8D99C2]">
                  {m.role === "assistant" ? "AI Assistant" : record.callerName}
                </p>
                <p className="text-sm text-[#E5ECFF] leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
