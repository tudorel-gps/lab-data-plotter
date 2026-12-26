// The "Feedback" link in the footer and the panel it opens. Nothing is sent
// from here: the panel only offers an email link and the address to copy.
// The panel is built here and not in the HTML, because Cloudflare rewrites
// email addresses in HTML and the offline copy could then not show them.

export const FEEDBACK_ADDRESS = 'contact@tefitzco.com';
export const FEEDBACK_QUESTION = 'What were you trying to do, and what got in your way?';

/** Opening a page with this hash opens the panel (the privacy pages link to it). */
const FEEDBACK_HASH = '#feedback';
const BODY_TEMPLATE = 'What I tried:\r\n\r\n\r\nWhat happened:\r\n\r\n\r\nWhat I expected:\r\n\r\n';

/** The email link: a subject with the tool's name and an empty template. */
export function feedbackMailto(toolName: string): string {
  const subject = encodeURIComponent(`Feedback: ${toolName}`);
  return `mailto:${FEEDBACK_ADDRESS}?subject=${subject}&body=${encodeURIComponent(BODY_TEMPLATE)}`;
}

function createPanel(toolName: string): HTMLDialogElement {
  const panel = document.createElement('dialog');
  panel.className = 'feedback';
  panel.lang = 'en';
  panel.setAttribute('aria-labelledby', 'feedback-title');
  panel.setAttribute('aria-describedby', 'feedback-question');
  panel.innerHTML = `
    <h2 id="feedback-title">Feedback</h2>
    <p id="feedback-question">${FEEDBACK_QUESTION}</p>
    <p><a class="button button-primary" data-send>Send email</a></p>
    <p class="feedback-copy">
      <span data-address>${FEEDBACK_ADDRESS}</span>
      <button type="button" class="button button-ghost" data-copy>Copy address</button>
    </p>
    <p class="feedback-status" role="status" data-status></p>
    <p class="feedback-close"><button type="button" class="button button-ghost" data-feedback-close>Close</button></p>`;
  panel.querySelector<HTMLAnchorElement>('[data-send]')!.href = feedbackMailto(toolName);
  return panel;
}

/** Copies the address; if the browser refuses, selects it so the person can copy it. */
async function copyAddress(panel: HTMLDialogElement): Promise<void> {
  const status = panel.querySelector<HTMLElement>('[data-status]')!;
  try {
    await navigator.clipboard.writeText(FEEDBACK_ADDRESS);
    status.textContent = 'Address copied.';
  } catch {
    getSelection()?.selectAllChildren(panel.querySelector('[data-address]')!);
    status.textContent = 'Could not copy. The address is selected, so you can copy it yourself.';
  }
}

/** Makes every [data-feedback] button open the panel, also those rendered later. */
export function initFeedback(toolName: string): void {
  const panel = createPanel(toolName);
  document.body.append(panel);

  const open = (): void => {
    panel.querySelector('[data-status]')!.textContent = '';
    panel.showModal();
  };

  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-feedback]')) open();
  });
  panel.querySelector('[data-copy]')!.addEventListener('click', () => void copyAddress(panel));
  panel.querySelector('[data-feedback-close]')!.addEventListener('click', () => panel.close());
  // Esc closes a dialog by itself; both ways end here.
  panel.addEventListener('close', () => document.querySelector<HTMLElement>('[data-feedback]')?.focus());

  if (location.hash === FEEDBACK_HASH) {
    history.replaceState(history.state, '', location.pathname + location.search);
    open();
  }
}
