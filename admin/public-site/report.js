document.querySelector('form').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, say = t => { document.querySelector('[role=status]').textContent = t; };
  try {
    const r = await fetch('/api/public/feedback', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!r.ok) throw Error();
    form.reset(); say('Sent. Thank you.');
  } catch (x) { say('Could not send. Please try again later.'); }
});
