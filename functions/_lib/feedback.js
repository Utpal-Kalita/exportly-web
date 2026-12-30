/* The contact form: sends the message to the site's address through Resend (README, "Contact form"). Nothing is stored. */
import { CONTACT } from '../../site/config.mjs';
import { HttpError } from './http.js';

const TOPICS = { question: 'Question', problem: 'Problem', feedback: 'Feedback' };
export const MAX_MESSAGE = 2000;

export async function sendFeedback({ topic, message, email, website }, env = {}) {
  if (website) return { sent: true }; // a field people do not see: a script filled it in
  const text = typeof message === 'string' ? message.trim() : '';
  const from = typeof email === 'string' ? email.trim() : '';
  if (!text) throw new HttpError(400, 'Write a message first.');
  if (text.length > MAX_MESSAGE) throw new HttpError(400, `The message can have up to ${MAX_MESSAGE} characters.`);
  if (from && !/^[^\s@<>,;:"]{1,64}@[^\s@<>,;:"]+\.[^\s@<>,;:".]{2,}$/.test(from)) throw new HttpError(400, 'Check the email address.');
  const subject = `Exportly: ${Object.hasOwn(TOPICS, topic) ? TOPICS[topic] : TOPICS.feedback}`;
  if (!env.RESEND_API_KEY) throw new HttpError(503, 'The form cannot send messages at the moment.');
  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'Exportly <onboarding@resend.dev>', to: [CONTACT], subject, text: `${text}\n\nReply to: ${from || 'no address given'}`, ...(from && { reply_to: from }) }),
      signal: AbortSignal.timeout(10000)
    });
  } catch (err) {
    throw new HttpError(502, 'The message could not be sent.');
  }
  if (!response.ok) {
    console.error('Resend answered', response.status); // never the message
    throw new HttpError(502, 'The message could not be sent.');
  }
  return { sent: true };
}
