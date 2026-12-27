/**
 * The section card around a fee editor: the nearest ancestor of its Preview
 * button with an id (the anchor the admin search links to), outside the
 * editor that is remounted, so it stays on the page when the editor goes.
 */
export function previewSection(button: HTMLElement | null): HTMLElement | null {
  return button?.parentElement?.closest<HTMLElement>("[id]") ?? null;
}

/**
 * Where keyboard focus goes when a fee editor's preview dialog closes.
 *
 * Radix returns focus to a `DialogTrigger`, and these dialogs are opened by a
 * Preview button that is not one: left to Radix, focus falls to the page.
 * So it goes back to that button while it can take focus. After a save or a
 * conflict the editor is remounted on the reloaded values and the button is
 * about to go, so it goes to the heading of the section card around the
 * editor instead, which stays: the card's header button when the heading is
 * inside one (a collapsible card), else the heading itself.
 *
 * `section` is that card, taken while the dialog was open
 * ({@link previewSection}). A reload can remount the editor before Radix
 * returns focus, and by then the button is gone (its ref is null), so the
 * card can no longer be found from it.
 */
export function returnFocusAfterPreview(
  button: HTMLButtonElement | null,
  reloading: boolean,
  section: HTMLElement | null = null,
): void {
  if (button?.isConnected && !reloading && !button.disabled) {
    button.focus();
    return;
  }
  const card = section?.isConnected
    ? section
    : button?.isConnected
      ? previewSection(button)
      : null;
  const heading = card?.querySelector<HTMLElement>("h2, h3");
  if (!heading) return;
  const target = heading.closest<HTMLElement>("button") ?? heading;
  if (target === heading && !heading.hasAttribute("tabindex")) {
    // Focusable from script only, not a new tab stop.
    heading.setAttribute("tabindex", "-1");
  }
  target.focus();
}
