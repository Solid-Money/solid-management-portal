import { describe, expect, it, vi } from "vitest";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";

/** Just enough of the DOM: an element that knows its ancestors. */
class Node {
  attributes = new Map<string, string>();
  children: Node[] = [];
  parentElement: Node | null = null;
  isConnected = true;
  disabled = false;
  focus = vi.fn();

  constructor(
    readonly tag: string,
    readonly id?: string,
  ) {}

  add(child: Node): Node {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  matches(selector: string): boolean {
    if (selector === "[id]") return this.id !== undefined;
    return selector.split(",").some((s) => s.trim() === this.tag);
  }

  closest(selector: string): Node | null {
    if (this.matches(selector)) return this;
    return this.parentElement?.closest(selector) ?? null;
  }

  querySelector(selector: string): Node | null {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
}

/** A section card (`<section id>` and its h2) around an editor with a Preview button. */
function sectionCard() {
  const card = new Node("section", "deposit-fee-tier-pricing");
  const heading = card.add(new Node("h2"));
  const editor = card.add(new Node("div"));
  const button = editor.add(new Node("button"));
  return { card, heading, editor, button };
}

/** A collapsible card: its h2 is inside the header button. */
function collapsibleCard() {
  const card = new Node("div", "fee-fx-pricing");
  const header = card.add(new Node("button"));
  const heading = header.add(new Node("h2"));
  const editor = card.add(new Node("div"));
  const button = editor.add(new Node("button"));
  return { header, heading, button };
}

const run = (button: Node, reloading: boolean) =>
  returnFocusAfterPreview(button as unknown as HTMLButtonElement, reloading);

describe("returnFocusAfterPreview", () => {
  it("goes back to the Preview button when the dialog is dismissed", () => {
    const { heading, button } = sectionCard();
    run(button, false);
    expect(button.focus).toHaveBeenCalled();
    expect(heading.focus).not.toHaveBeenCalled();
  });

  it("goes to the section heading after a save, as the editor is about to remount", () => {
    const { heading, button } = sectionCard();
    run(button, true);
    expect(heading.focus).toHaveBeenCalled();
    expect(heading.attributes.get("tabindex")).toBe("-1");
    expect(button.focus).not.toHaveBeenCalled();
  });

  it("goes to the section heading when the button cannot take focus", () => {
    const { heading, button } = sectionCard();
    button.disabled = true;
    run(button, false);
    expect(heading.focus).toHaveBeenCalled();
  });

  it("goes to a collapsible card's header button, not the heading inside it", () => {
    const { header, heading, button } = collapsibleCard();
    run(button, true);
    expect(header.focus).toHaveBeenCalled();
    expect(heading.focus).not.toHaveBeenCalled();
    expect(heading.hasAttribute("tabindex")).toBe(false);
  });

  it("goes to the section heading when a reload remounted the editor before focus returned", () => {
    const { card, heading, editor, button } = sectionCard();
    // Taken while the dialog was open.
    const section = previewSection(button as unknown as HTMLElement);
    expect(section).toBe(card);
    // The editor is replaced on the reloaded values; React has nulled the ref.
    card.children.splice(card.children.indexOf(editor), 1);
    editor.isConnected = false;
    button.isConnected = false;
    card.add(new Node("div")).add(new Node("button"));

    returnFocusAfterPreview(null, true, section);

    expect(heading.focus).toHaveBeenCalled();
    expect(button.focus).not.toHaveBeenCalled();
  });

  it("goes to the section heading, not a gone button, even when nothing was saved", () => {
    const { card, heading, button } = sectionCard();
    button.isConnected = false;

    returnFocusAfterPreview(
      button as unknown as HTMLButtonElement,
      false,
      card as unknown as HTMLElement,
    );

    expect(heading.focus).toHaveBeenCalled();
    expect(button.focus).not.toHaveBeenCalled();
  });

  it("does nothing for a button no longer on the page", () => {
    const { heading, button } = sectionCard();
    button.isConnected = false;
    run(button, true);
    expect(heading.focus).not.toHaveBeenCalled();
    expect(button.focus).not.toHaveBeenCalled();
  });
});
