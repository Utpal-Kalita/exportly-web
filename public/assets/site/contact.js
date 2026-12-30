/* The contact form. If the server cannot send the message, it offers an email with the same text. */
const form = document.getElementById('contact-form');
const status = document.getElementById('contact-status');
const send = form.querySelector('button');
const { topic, message, email, website } = form.elements;

const wanted = new URLSearchParams(location.search).get('topic');
if ([...topic.options].some(({ value }) => value === wanted)) topic.value = wanted;

const say = (kind, ...parts) => { status.dataset.kind = kind; status.replaceChildren(...parts); };

form.onsubmit = async (event) => {
  event.preventDefault();
  if (!message.value.trim()) { say('error', 'Write a message first.'); message.focus(); return; }
  if (!email.checkValidity()) { say('error', 'Check the email address, or leave it empty.'); email.focus(); return; }
  send.disabled = true;
  say('', 'Sending…');
  let problem = 'The message could not be sent. Check your connection.';
  let retry = true;
  try {
    const response = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic: topic.value, message: message.value, email: email.value, website: website.value }) });
    const answer = await response.json();
    if (response.ok && answer.sent) {
      form.reset();
      say('done', 'Thank you. Your message was sent.');
      return;
    }
    problem = answer.error || problem;
    retry = response.status >= 500;
  } catch (err) { /* say so below */ } finally { send.disabled = false; }
  if (!retry) { say('error', problem); return; }
  const link = document.createElement('a');
  link.href = `mailto:${form.dataset.address}?subject=${encodeURIComponent(`Exportly: ${topic.selectedOptions[0].textContent}`)}&body=${encodeURIComponent(message.value)}`;
  link.textContent = 'Send it from your email app';
  say('error', `${problem} `, link, '. Your text is already filled in.');
};
