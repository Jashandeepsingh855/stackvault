import { OfficialStudioTemplate } from "./OfficialStudioTemplate";
import { TrifoldAgencyTemplate } from "./TrifoldAgencyTemplate";
import type { InvoiceTemplateDefinition } from "./types";

export const TEMPLATE_REGISTRY: Record<string, InvoiceTemplateDefinition> = {
  "official-studio": {
    id: "official-studio",
    name: "Official Studio (3-Page)",
    description:
      "Minimalist Swiss cover, clean itemized invoice sheet, and obsidian Thank You back page.",
    orientation: "landscape",
    Component: OfficialStudioTemplate,
  },
  "trifold-agency": {
    id: "trifold-agency",
    name: "Tri-Fold Agency (Classic)",
    description:
      "3-panel dark charcoal & off-white studio invoice with cover, itemized sheet, and services back panel.",
    orientation: "landscape",
    Component: TrifoldAgencyTemplate,
  },
};

export const TEMPLATE_LIST = Object.values(TEMPLATE_REGISTRY);

export function getInvoiceTemplate(id: string): InvoiceTemplateDefinition {
  return TEMPLATE_REGISTRY[id] ?? TEMPLATE_REGISTRY["official-studio"];
}
