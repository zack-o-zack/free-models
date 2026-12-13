export interface LegalLink {
  href: string;
  label: string;
}

/** A paragraph: plain text, or text mixed with external links. */
export type LegalParagraph = string | readonly (string | LegalLink)[];

export interface LegalSection {
  id: string;
  title: string;
  content: readonly LegalParagraph[];
}

export function paragraphText(paragraph: LegalParagraph): string {
  if (typeof paragraph === "string") return paragraph;
  return paragraph.map((part) => (typeof part === "string" ? part : part.label)).join("");
}
