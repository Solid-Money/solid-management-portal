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
 */
export function returnFocusAfterPreview(
  button: HTMLButtonElement | null,
  reloading: boolean,
): void {
  if (!button?.isConnected) return;
  if (!reloading && !button.disabled) {
    button.focus();
    return;
  }
  // The section card: the nearest ancestor with an id (the anchor the admin
  // search links to), outside the editor that is remounted.
  const card = button.parentElement?.closest<HTMLElement>("[id]");
  const heading = card?.querySelector<HTMLElement>("h2, h3");
  if (!heading) return;
  const target = heading.closest<HTMLElement>("button") ?? heading;
  if (target === heading && !heading.hasAttribute("tabindex")) {
    // Focusable from script only, not a new tab stop.
    heading.setAttribute("tabindex", "-1");
  }
  target.focus();
}
