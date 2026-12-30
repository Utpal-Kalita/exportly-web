/* Which plan the visitor is on. There are no accounts yet, so the page says "free" for everyone.
 * An account system switches Pro on by serving <html data-plan="pro">. PDFs are made in the
 * browser, so this decides what the page offers; it cannot stop someone who edits the page. */
export const isPro = () => document.documentElement.dataset.plan === 'pro';
