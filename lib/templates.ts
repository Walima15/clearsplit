import { DEMO_COMMUNITY, DEMO_MERCHANT, DEMO_PARTNER } from "./chains";
import type { InvoiceRecipient } from "./invoice";

export type SplitTemplate = {
  id: string;
  name: string;
  memo: string;
  recipients: InvoiceRecipient[];
  starter?: boolean;
};

const STORAGE_KEY = "clearsplit.templates.v1";

export const STARTER_TEMPLATES: SplitTemplate[] = [
  {
    id: "starter-agency-70-30",
    name: "Agency Project Split (70/30)",
    memo: "Agency project settlement",
    starter: true,
    recipients: [
      { address: DEMO_MERCHANT, bps: 7000, label: "Agency" },
      { address: DEMO_PARTNER, bps: 3000, label: "Delivery partner" },
    ],
  },
  {
    id: "starter-community-50-30-20",
    name: "Community Event Budget (50/30/20)",
    memo: "Community event budget",
    starter: true,
    recipients: [
      { address: DEMO_MERCHANT, bps: 5000, label: "Venue" },
      { address: DEMO_PARTNER, bps: 3000, label: "Production" },
      { address: DEMO_COMMUNITY, bps: 2000, label: "Community fund" },
    ],
  },
  {
    id: "starter-solo-100",
    name: "Solo Creator Invoice (100%)",
    memo: "Creator invoice",
    starter: true,
    recipients: [{ address: DEMO_MERCHANT, bps: 10000, label: "Creator" }],
  },
];

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadTemplates(): SplitTemplate[] {
  if (!canUseStorage()) return STARTER_TEMPLATES;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_TEMPLATES));
    return STARTER_TEMPLATES;
  }
  try {
    const parsed = JSON.parse(raw) as SplitTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return STARTER_TEMPLATES;
    return parsed;
  } catch {
    return STARTER_TEMPLATES;
  }
}

export function saveTemplates(templates: SplitTemplate[]): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

export function upsertTemplate(template: SplitTemplate): SplitTemplate[] {
  const current = loadTemplates();
  const index = current.findIndex((item) => item.id === template.id);
  const next = index >= 0 ? current.map((item, i) => (i === index ? template : item)) : [...current, template];
  saveTemplates(next);
  return next;
}

export function deleteTemplate(id: string): SplitTemplate[] {
  const next = loadTemplates().filter((item) => item.id !== id);
  saveTemplates(next);
  return next;
}

export function newTemplateId(): string {
  return `tpl-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 8)}`;
}
