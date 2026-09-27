const root = document.getElementById('proposal-root');
const params = new URLSearchParams(location.search);
const id = params.get('id') || '';
let proposal = null;
let clientToken = sessionStorage.getItem(`pc_proposal_token_${id}`) || '';

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function section(number, heading) {
  const wrap = node('section', 'proposal-section');
  wrap.append(node('span', 'section-number', `${String(number).padStart(2, '0')} / PROPOSAL`), node('h2', '', heading));
  return wrap;
}

function money(pkg) {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: pkg.currency.toUpperCase(), maximumFractionDigits: 2 }).format(pkg.amount); }
  catch { return `${pkg.amount} ${pkg.currency.toUpperCase()}`; }
}

function billing(pkg) {
  return { monthly: 'per month', one_time: 'one-time', per_candidate: 'per candidate · invoiced every 2 weeks', review: 'billing to confirm' }[pkg.billing] || 'billing to confirm';
}

function addList(wrap, items) {
  const list = node('ul', 'terms-list');
  items.forEach(value => list.append(node('li', '', value)));
  wrap.append(list);
}

function unavailable(message) {
  root.replaceChildren();
  const box = node('div', 'not-found');
  box.append(node('h1', '', 'Proposal unavailable'), node('p', '', message));
  const link = node('a', '', 'Contact Pronto Code');
  link.href = 'mailto:malique@prontocode.net';
  box.append(link);
  root.append(box);
}

function tokenGate(message = '') {
  root.replaceChildren();
  const box = node('section', 'login-card client-gate');
  box.append(node('div', 'eyebrow', 'PRIVATE CLIENT PROPOSAL'), node('h1', '', 'Enter your access token'), node('p', '', 'Use the token Pronto Code shared with your proposal link.'));
  const form = node('form', 'login-form');
  const label = node('label', '', 'Proposal access token');
  const input = node('input'); input.type = 'password'; input.required = true; input.autocomplete = 'off';
  label.append(input);
  const button = node('button', 'button primary', 'View proposal ↗'); button.type = 'submit';
  const error = node('p', 'message error', message); error.hidden = !message; error.setAttribute('role', 'alert');
  form.append(label, button, error);
  form.addEventListener('submit', event => {
    event.preventDefault();
    clientToken = input.value.trim();
    load();
  });
  box.append(form); root.append(box);
}

function render() {
  if (!proposal) return;
  root.replaceChildren();
  const actionBar = node('div', 'top-actions');
  const print = node('button', 'print-button', 'Print / save PDF');
  print.type = 'button';
  print.addEventListener('click', () => window.print());
  actionBar.append(print);
  root.append(actionBar);

  const hero = node('section', 'proposal-hero');
  hero.append(node('div', 'eyebrow', 'PRONTO CODE / CLIENT PROPOSAL'), node('h1', '', proposal.title || 'Your proposal'));
  if (proposal.summary) hero.append(node('p', '', proposal.summary));
  const meta = node('div', 'proposal-meta');
  [
    ['Prepared for', proposal.clientName],
    ['Contact', proposal.contactName],
    ['Prepared by', proposal.preparedBy],
    ['Valid until', proposal.validUntil]
  ].filter(item => item[1]).forEach(([label, value]) => {
    const cell = node('div'); cell.append(node('span', '', label), node('strong', '', value)); meta.append(cell);
  });
  hero.append(meta);
  root.append(hero);

  let number = 1;
  if (proposal.challenges?.length) {
    const wrap = section(number++, 'What we heard');
    const grid = node('div', 'bullet-grid');
    proposal.challenges.forEach(value => { const tile = node('div', 'bullet-tile'); tile.append(node('p', '', value)); grid.append(tile); });
    wrap.append(grid); root.append(wrap);
  }
  if (proposal.outcomes?.length) {
    const wrap = section(number++, 'What we are working toward');
    addList(wrap, proposal.outcomes); root.append(wrap);
  }
  if (proposal.deliverables?.length) {
    const wrap = section(number++, 'Scope of work');
    proposal.deliverables.forEach((item, index) => {
      const line = node('div', 'deliverable');
      const content = node('div');
      content.append(node('strong', '', item.name));
      if (item.description) content.append(node('p', '', item.description));
      line.append(node('div', 'deliverable-index', String(index + 1).padStart(2, '0')), content);
      wrap.append(line);
    });
    root.append(wrap);
  }
  if (proposal.timeline) { const wrap = section(number++, 'Timeline'); wrap.append(node('p', '', proposal.timeline)); root.append(wrap); }

  const pricing = section(number++, 'Choose your engagement');
  const options = node('div', 'package-options');
  proposal.packages.forEach((pkg, index) => {
    const label = node('label', 'package-option');
    const radio = node('input');
    radio.type = 'radio'; radio.name = 'package'; radio.value = pkg.id;
    radio.checked = proposal.signature ? pkg.id === proposal.signature.packageId : index === 0;
    radio.disabled = proposal.status !== 'published';
    const detail = node('div');
    detail.append(node('strong', '', pkg.name));
    if (pkg.description) detail.append(node('p', '', pkg.description));
    const price = node('div', 'package-price');
    price.append(node('span', '', pkg.amount ? money(pkg) : 'Price to confirm'), node('small', '', billing(pkg)));
    label.append(radio, detail, price);
    options.append(label);
  });
  pricing.append(options); root.append(pricing);

  if (proposal.assumptions?.length || proposal.exclusions?.length || proposal.terms) {
    const wrap = section(number++, 'Working terms');
    if (proposal.terms) wrap.append(node('p', '', proposal.terms));
    if (proposal.assumptions?.length) { wrap.append(node('h3', '', 'Assumptions')); addList(wrap, proposal.assumptions); }
    if (proposal.exclusions?.length) { wrap.append(node('h3', '', 'Outside this scope')); addList(wrap, proposal.exclusions); }
    root.append(wrap);
  }

  const sign = node('section', 'proposal-section signature-section');
  sign.append(node('span', 'section-number', `${String(number).padStart(2, '0')} / NEXT STEP`));
  if (proposal.status === 'published') {
    sign.append(node('h2', '', 'Ready to move forward?'), node('p', '', 'Choose a package above, then sign to accept the scope, price, billing schedule, and terms shown.'));
    const form = node('form', 'sign-form');
    const nameLabel = node('label', '', 'Your full name');
    const nameInput = node('input'); nameInput.required = true; nameInput.maxLength = 120; nameInput.autocomplete = 'name';
    nameLabel.append(nameInput);
    const emailLabel = node('label', '', 'Work email');
    const emailInput = node('input'); emailInput.type = 'email'; emailInput.required = true; emailInput.maxLength = 200; emailInput.autocomplete = 'email';
    emailLabel.append(emailInput);
    const consentLabel = node('label', 'consent');
    const consentInput = node('input'); consentInput.type = 'checkbox'; consentInput.required = true;
    consentLabel.append(consentInput, node('span', '', 'I am authorized to accept this proposal and agree to the scope, price, billing frequency, and terms shown.'));
    const submit = node('button', 'button primary', 'Sign and accept proposal ↗'); submit.type = 'submit';
    const error = node('p', 'message error'); error.hidden = true; error.setAttribute('role', 'alert');
    form.append(nameLabel, emailLabel, consentLabel, submit, error);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      error.hidden = true;
      try {
        const chosen = root.querySelector('input[name="package"]:checked')?.value;
        const res = await fetch(`/api/proposal/${encodeURIComponent(id)}/sign`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Proposal-Token': clientToken }, cache: 'no-store',
          body: JSON.stringify({ name: nameInput.value, email: emailInput.value, packageId: chosen, consent: consentInput.checked })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not sign proposal.');
        proposal = data; render();
        document.querySelector('.signature-section')?.scrollIntoView({ behavior: 'smooth' });
      } catch (cause) { error.textContent = cause.message; error.hidden = false; submit.disabled = false; }
    });
    sign.append(form);
  } else {
    sign.append(node('h2', '', 'Proposal accepted'));
    if (proposal.signature) {
      sign.append(node('div', 'signature-name', proposal.signature.name), node('p', '', `Signed ${new Date(proposal.signature.signedAt).toLocaleString()}`));
    }
    sign.append(node('p', '', 'Pronto Code will follow up with billing details for your selected package.'));
  }
  root.append(sign);
}

async function load() {
  if (!/^[a-zA-Z0-9_-]{20,80}$/.test(id)) return unavailable('Check the client link or ask Pronto Code for the current proposal.');
  if (!clientToken) return tokenGate();
  try {
    const res = await fetch(`/api/proposal/${encodeURIComponent(id)}`, { headers: { 'X-Proposal-Token': clientToken }, cache: 'no-store' });
    if (res.status === 401) {
      clientToken = '';
      sessionStorage.removeItem(`pc_proposal_token_${id}`);
      return tokenGate('That token did not open this proposal. Check it and try again.');
    }
    if (!res.ok) return unavailable('This proposal is not currently available.');
    proposal = await res.json();
    sessionStorage.setItem(`pc_proposal_token_${id}`, clientToken);
    document.title = `${proposal.clientName || 'Client'} proposal | Pronto Code`;
    render();
  } catch { unavailable('This proposal could not be loaded. Please try again later.'); }
}

load();
