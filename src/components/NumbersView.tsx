import { useEffect, useMemo, useState } from "react";
import { Download, Pencil, PhoneCall, Plus, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import {
  LANGUAGE_LABELS,
  RULE_ACTION_LABELS,
  type LanguageMode,
  type NumberRuleAction,
  type PhoneRule,
} from "../types";
import { NUMBER_PRESET_TEMPLATES, downloadTextFile, maskPhone } from "../lib/storage";
import { ToggleSwitch } from "./ToggleSwitch";

interface NumbersViewProps {
  rules: PhoneRule[];
  maskPhoneNumbers: boolean;
  initialSearch?: string;
  onSaveRule: (rule: PhoneRule) => void;
  onDeleteRule: (id: string) => void;
  onToggleRule: (id: string, enabled: boolean) => void;
  onRequestSmartCall: (rule: PhoneRule) => void;
}

type NumberFilter = "all" | "active" | "bypass" | "custom_script";

interface RuleFormState {
  id: string | null;
  name: string;
  phone: string;
  label: string;
  enabled: boolean;
  rule: NumberRuleAction;
  preferredLanguage: LanguageMode;
  customScript: string;
}

const EMPTY_FORM: RuleFormState = {
  id: null,
  name: "",
  phone: "",
  label: "General",
  enabled: true,
  rule: "auto_handle",
  preferredLanguage: "auto",
  customScript: "",
};

export function NumbersView({
  rules,
  maskPhoneNumbers,
  initialSearch = "",
  onSaveRule,
  onDeleteRule,
  onToggleRule,
  onRequestSmartCall,
}: NumbersViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<NumberFilter>("all");

  useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [form, setForm] = useState<RuleFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [contactNotice, setContactNotice] = useState<string | null>(null);
  const [supportsContactPicker] = useState(
    () => typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window
  );

  async function handleImportFromDevice() {
    setContactNotice(null);
    const navContacts = (navigator as Navigator & {
      contacts?: {
        select: (
          props: string[],
          opts: { multiple?: boolean }
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    }).contacts;
    if (!navContacts?.select) {
      setContactNotice(
        "Direct device contact picker is supported on Android Chrome. Use 'Add Number' to save contacts manually here."
      );
      return;
    }
    try {
      const picked = await navContacts.select(["name", "tel"], { multiple: true });
      let added = 0;
      for (const item of picked) {
        const name = item.name?.[0]?.trim() || "Saved Contact";
        const phone = item.tel?.[0]?.trim() || "";
        if (phone.replace(/\D/g, "").length < 5) continue;
        onSaveRule({
          id: crypto.randomUUID(),
          name,
          phone,
          label: "Device Contact",
          enabled: true,
          rule: "ask_first",
          preferredLanguage: "auto",
          customScript: "",
          createdAt: new Date().toISOString(),
        });
        added += 1;
      }
      setContactNotice(
        added > 0
          ? `Imported ${added} contact${added === 1 ? "" : "s"} locally with 'Ask First' protection.`
          : "No valid phone numbers were selected."
      );
    } catch {
      setContactNotice("Contact import was cancelled.");
    }
  }

  function handleExportContacts() {
    downloadTextFile("mahboob-ai-contacts.json", JSON.stringify(rules, null, 2));
    setContactNotice("Exported contacts backup as mahboob-ai-contacts.json.");
  }

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (filter === "active" && (!r.enabled || r.rule === "bypass")) return false;
      if (filter === "bypass" && r.rule !== "bypass") return false;
      if (filter === "custom_script" && r.rule !== "custom_script") return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q)
      );
    });
  }, [rules, search, filter]);

  function openAddSheet() {
    setForm(EMPTY_FORM);
    setFormError(null);
    setIsSheetOpen(true);
  }

  function openEditSheet(rule: PhoneRule) {
    setForm({
      id: rule.id,
      name: rule.name,
      phone: rule.phone,
      label: rule.label,
      enabled: rule.enabled,
      rule: rule.rule,
      preferredLanguage: rule.preferredLanguage,
      customScript: rule.customScript,
    });
    setFormError(null);
    setIsSheetOpen(true);
  }

  function applyPreset(preset: (typeof NUMBER_PRESET_TEMPLATES)[number]) {
    setForm({
      id: null,
      name: preset.name,
      phone: preset.phone,
      label: preset.label,
      enabled: preset.enabled,
      rule: preset.rule,
      preferredLanguage: preset.preferredLanguage,
      customScript: preset.customScript,
    });
    setFormError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanPhone = form.phone.trim();
    if (!cleanName) {
      setFormError("Please enter a contact name or label.");
      return;
    }
    if (cleanPhone.replace(/\D/g, "").length < 5) {
      setFormError("Please enter a valid phone number (at least 5 digits).");
      return;
    }

    const record: PhoneRule = {
      id: form.id || crypto.randomUUID(),
      name: cleanName,
      phone: cleanPhone,
      label: form.label.trim() || "General",
      enabled: form.enabled,
      rule: form.rule,
      preferredLanguage: form.preferredLanguage,
      customScript: form.customScript.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveRule(record);
    setIsSheetOpen(false);
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Selected Phone Numbers
          </h1>
          <p className="text-sm text-[#9FAAD0] mt-1">
            Pick which numbers the AI should answer, ask first, bypass, or reply to with a custom script.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {supportsContactPicker && (
            <button
              type="button"
              onClick={() => void handleImportFromDevice()}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/20 text-indigo-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-blue-300" />
              <span>Import Phone Contacts</span>
            </button>
          )}
          {rules.length > 0 && (
            <button
              type="button"
              onClick={handleExportContacts}
              className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3.5 rounded-xl bg-[#0D132B] hover:bg-[#151E42] border border-indigo-400/20 text-[#CFD8F2] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-blue-300" />
              <span>Backup</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddSheet}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-sm font-semibold shadow-[0_8px_24px_-6px_rgba(99,102,241,0.6)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Number</span>
          </button>
        </div>
      </div>

      {/* Honest Android contact sync note */}
      <div className="p-4 rounded-2xl bg-[#0D132B] border border-indigo-400/15 text-xs text-[#9FAAD0] leading-relaxed">
        Stored locally on this device for privacy. Reading your full Android SIM contact book automatically in the background requires the native <span className="font-mono text-indigo-200">READ_CONTACTS</span> permission inside an installed Android APK.
        {contactNotice && <p className="mt-2 text-blue-300 font-medium">{contactNotice}</p>}
      </div>

      {/* Search + filter controls */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7D8AB4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone number, or category..."
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0D132B] border border-indigo-400/15 text-sm text-white placeholder:text-[#6E7BA6] focus:outline-none focus:border-blue-400/60"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D132B] border border-indigo-400/15 overflow-x-auto">
          {(
            [
              { id: "all", label: "All" },
              { id: "active", label: "AI Active" },
              { id: "custom_script", label: "Custom" },
              { id: "bypass", label: "Bypass" },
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

      {/* List */}
      {filteredRules.length === 0 ? (
        <div className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 px-6 py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-300 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-white">
            {rules.length === 0 ? "No numbers added yet" : "No matching numbers"}
          </h2>
          <p className="text-sm text-[#9FAAD0] mt-1 max-w-md mx-auto">
            {rules.length === 0
              ? "Add specific phone numbers manually or use a quick example preset inside the Add Number drawer."
              : "Try clearing your search query or switching filters."}
          </p>
          {rules.length === 0 && (
            <button
              type="button"
              onClick={openAddSheet}
              className="mt-5 inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Your First Number</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 divide-y divide-indigo-400/10 overflow-hidden">
          {filteredRules.map((rule) => (
            <div
              key={rule.id}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-indigo-500/[0.04] transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-semibold text-white truncate">{rule.name}</h3>
                  <span className="text-xs text-[#8D99C2]">· {rule.label}</span>
                </div>
                <p className="text-sm font-mono text-blue-200/90 tabular-nums">
                  {maskPhone(rule.phone, maskPhoneNumbers)}
                </p>
                <p className="text-xs text-[#8D99C2]">
                  {RULE_ACTION_LABELS[rule.rule]} · {LANGUAGE_LABELS[rule.preferredLanguage]}
                  {rule.enabled ? " · Active" : " · Paused"}
                </p>
                {rule.customScript && (
                  <p className="text-xs text-[#A5B0D6] pt-1 line-clamp-2">
                    Script: “{rule.customScript}”
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <ToggleSwitch
                  checked={rule.enabled}
                  onChange={(enabled) => onToggleRule(rule.id, enabled)}
                  label={`Toggle AI handling for ${rule.name}`}
                />
                <button
                  type="button"
                  onClick={() => onRequestSmartCall(rule)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditSheet(rule)}
                  aria-label={`Edit ${rule.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white hover:bg-indigo-500/15 transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                {confirmDeleteId === rule.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRule(rule.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[40px] px-3 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-medium hover:bg-rose-500/30 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[40px] px-2.5 rounded-lg text-xs text-[#9FAAD0] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(rule.id)}
                    aria-label={`Delete ${rule.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom sheet (mobile) / centered modal (desktop) for Add/Edit Number */}
      {isSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03050F]/80 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? "Edit phone number rule" : "Add phone number rule"}
        >
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0D132B] border border-indigo-400/20 shadow-2xl">
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-indigo-300/25 mx-auto mt-3" />

            <div className="flex items-center justify-between px-6 py-4 border-b border-indigo-400/10">
              <h2 className="text-lg font-semibold text-white">
                {form.id ? "Edit Number Rule" : "Add Phone Number"}
              </h2>
              <button
                type="button"
                onClick={() => setIsSheetOpen(false)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white hover:bg-indigo-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {!form.id && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#9FAAD0]">Quick fill example template</p>
                  <div className="flex flex-wrap gap-2">
                    {NUMBER_PRESET_TEMPLATES.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/15 text-xs font-medium text-indigo-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#B6C0E0]">Contact Name</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g., Delivery Desk"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#B6C0E0]">Category</span>
                  <input
                    type="text"
                    value={form.label}
                    onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                    placeholder="Work, Family, Delivery"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Phone Number</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm font-mono tabular-nums text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#B6C0E0]">AI Rule</span>
                  <select
                    value={form.rule}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        rule: e.target.value as NumberRuleAction,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                  >
                    <option value="auto_handle">AI Auto-Handle</option>
                    <option value="ask_first">Ask First</option>
                    <option value="custom_script">Custom Script</option>
                    <option value="bypass">Bypass AI</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#B6C0E0]">Preferred Language</span>
                  <select
                    value={form.preferredLanguage}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        preferredLanguage: e.target.value as LanguageMode,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                  >
                    <option value="auto">Auto (EN / HI)</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">
                  Custom Script / Instructions (optional)
                </span>
                <textarea
                  rows={3}
                  value={form.customScript}
                  onChange={(e) => setForm((prev) => ({ ...prev, customScript: e.target.value }))}
                  placeholder="Tell the AI what to say specifically when this number calls..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400 resize-none"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white">Enable this rule</p>
                  <p className="text-xs text-[#8D99C2]">Include when Selected Numbers mode is active</p>
                </div>
                <ToggleSwitch
                  checked={form.enabled}
                  onChange={(enabled) => setForm((prev) => ({ ...prev, enabled }))}
                  label="Enable phone number rule"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSheetOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#151E42] hover:bg-[#1D2856] text-sm font-medium text-[#D5DDF5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-sm font-semibold text-white transition-all cursor-pointer"
                >
                  {form.id ? "Save Changes" : "Save Number"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
