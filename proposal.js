const root = document.getElementById('proposal-root');
const params = new URLSearchParams(location.search);
const id = location.pathname.match(/^\/p\/([a-zA-Z0-9_-]{20,80})\.html$/)?.[1] || params.get('id') || '';
let proposal = null;
let clientToken = sessionStorage.getItem(`pc_proposal_token_${id}`) || '';

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function section(number, heading, label = 'PROPOSAL') {
  const wrap = node('section', 'proposal-section');
  wrap.append(node('span', 'section-number', `${String(number).padStart(2, '0')} / ${label}`), node('h2', '', heading));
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
  box.append(node('div', 'eyebrow', 'PRONTO CODE / PRIVATE PROPOSAL'), node('h1', '', 'Open your proposal'), node('p', '', 'Enter the token for the proposal you want to view.'));
  const form = node('form', 'login-form');
  const label = node('label', '', 'Proposal token');
  const input = node('input'); input.type = 'password'; input.required = true; input.autocomplete = 'off';
  label.append(input);
  const button = node('button', 'button primary', 'View proposal ↗'); button.type = 'submit';
  const error = node('p', 'message error', message); error.hidden = !message; error.setAttribute('role', 'alert');
  form.append(label, button, error);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    clientToken = input.value.trim();
    if (id) return load();
    button.disabled = true;
    error.hidden = true;
    try {
      const res = await fetch('/api/open-proposal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ token: clientToken })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'That token did not open a proposal.');
      sessionStorage.setItem(`pc_proposal_token_${data.id}`, clientToken);
      location.assign(data.url);
    } catch (cause) {
      error.textContent = cause.message;
      error.hidden = false;
      button.disabled = false;
    }
  });
  box.append(form); root.append(box);
}

function signaturePad(canvas, onChange = () => {}) {
  const context = canvas.getContext('2d');
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = '#141414';
  let activePointer = null;
  let hasInk = false;
  const point = event => {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
  };
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary === false || event.button !== 0 || activePointer !== null) return;
    event.preventDefault();
    activePointer = event.pointerId;
    hasInk = true;
    canvas.setPointerCapture(event.pointerId);
    const position = point(event);
    context.beginPath();
    context.moveTo(position.x, position.y);
    context.lineTo(position.x + .01, position.y + .01);
    context.stroke();
    onChange();
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== activePointer) return;
    event.preventDefault();
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      const position = point(sample);
      context.lineTo(position.x, position.y);
    }
    context.stroke();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => {
    if (event.pointerId === activePointer) activePointer = null;
  });
  return {
    clear() { context.clearRect(0, 0, canvas.width, canvas.height); hasInk = false; activePointer = null; onChange(); },
    hasInk() { return hasInk; },
    image() { return canvas.toDataURL('image/png'); }
  };
}

function render({ justSigned = false } = {}) {
  if (!proposal) return;
  root.replaceChildren();
  const actionBar = node('div', 'top-actions');
  if (sessionStorage.getItem('pc_proposals_token')) {
    const back = node('a', 'text-button', '← Back to inbox');
    back.href = '/proposals.html';
    actionBar.append(back);
  }
  if (actionBar.childElementCount) root.append(actionBar);

  const hero = node('section', 'proposal-hero');
  hero.append(node('div', 'eyebrow', `PREPARED FOR ${proposal.clientName || 'YOUR TEAM'}`), node('h1', '', proposal.title || 'A focused plan for your hiring goals'));
  if (proposal.summary) hero.append(node('p', '', proposal.summary));
  const meta = node('div', 'proposal-meta');
  [
    ['Prepared for', proposal.contactName || proposal.clientName],
    ['Company', proposal.clientName],
    ['Prepared by', proposal.preparedBy],
    ['Valid until', proposal.validUntil]
  ].filter(item => item[1]).forEach(([label, value]) => {
    const cell = node('div'); cell.append(node('span', '', label), node('strong', '', value)); meta.append(cell);
  });
  hero.append(meta);
  root.append(hero);

  let sectionNumber = 0;
  const nextLabel = label => `${String(++sectionNumber).padStart(2, '0')} / ${label}`;
  for (const [label, headline, body, fallback] of [
    ['THE PROBLEM', proposal.problemHeadline || 'What is slowing you down', proposal.problem, proposal.challenges],
    ['THE SOLUTION', proposal.solutionHeadline || 'How we can help', proposal.solution, proposal.outcomes]
  ]) {
    const narrative = node('section', 'proposal-section proposal-diagnosis');
    const heading = node('div');
    heading.append(node('span', 'section-number', nextLabel(label)), node('h2', '', headline));
    const detail = node('div');
    const paragraphs = body ? body.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean) : fallback || [];
    if (!paragraphs.length) paragraphs.push('Pronto Code is confirming the details discussed in your call.');
    paragraphs.forEach((value, index) => detail.append(node('p', index === 0 ? 'diagnosis-lead' : 'diagnosis-copy', value)));
    narrative.append(heading, detail);
    root.append(narrative);
  }
  if (proposal.deliverables?.length) {
    const program = node('section', 'proposal-section proposal-program');
    const intro = node('div', 'program-intro');
    const title = node('div');
    title.append(node('span', 'section-number', nextLabel('SCOPE OF SERVICES')), node('h2', '', 'Your candidate sourcing system'));
    const copy = node('p', '', proposal.clientName
      ? `Please review the scope of services for ${proposal.clientName}’s candidate sourcing system.`
      : 'Please review the scope of services for your candidate sourcing system.');
    intro.append(title, copy);
    const cards = node('div', 'program-grid');
    proposal.deliverables.forEach((item, index) => {
      const card = node('article', 'program-card');
      card.append(node('span', 'program-index', `${String(index + 1).padStart(2, '0')} / SCOPE`), node('h3', '', item.name));
      if (item.description) card.append(node('p', '', item.description));
      cards.append(card);
    });
    program.append(intro, cards);
    root.append(program);
  }

  if (proposal.assumptions?.length || proposal.exclusions?.length || proposal.terms || proposal.timeline) {
    const wrap = section(++sectionNumber, 'Working terms', 'WORKING TERMS');
    if (proposal.terms) wrap.append(node('p', '', proposal.terms));
    if (proposal.timeline) { wrap.append(node('h3', '', 'Proposed timeline'), node('p', '', proposal.timeline)); }
    if (proposal.assumptions?.length) { wrap.append(node('h3', '', 'Assumptions')); addList(wrap, proposal.assumptions); }
    if (proposal.exclusions?.length) { wrap.append(node('h3', '', 'Outside this scope')); addList(wrap, proposal.exclusions); }
    root.append(wrap);
  }

  const pricing = node('section', 'proposal-section proposal-investment');
  const agreedInvestment = proposal.packages?.length === 1 ? proposal.packages[0] : null;
  pricing.append(node('span', 'section-number', nextLabel('INVESTMENT')), node('h2', '', 'Your investment'), node('p', 'investment-intro', 'The engagement and billing terms for this proposal. Fees are shown in USD.'));
  if (agreedInvestment) {
    const pkg = agreedInvestment;
    const card = node('article', 'investment-card');
    const detail = node('div');
    detail.append(node('strong', '', pkg.name));
    if (pkg.description) detail.append(node('p', '', pkg.description));
    const price = node('div', 'package-price');
    price.append(node('span', '', pkg.amount ? money(pkg) : 'Price to confirm'), node('small', '', billing(pkg)));
    card.append(detail, price);
    pricing.append(card);
  } else {
    pricing.append(node('p', 'investment-pending', 'Investment details are being confirmed by Pronto Code.'));
  }
  root.append(pricing);

  const sign = node('section', 'proposal-section signature-section');
  const signHead = node('div', 'signature-head');
  const signTitle = node('div');
  signTitle.append(node('span', 'section-number', nextLabel('ACCEPTANCE')), node('h2', '', proposal.status === 'signed' ? 'Proposal accepted' : 'Sign to start'));
  signHead.append(signTitle, node('span', 'signature-state', proposal.status === 'signed' ? 'SIGNED' : proposal.status === 'draft' ? 'DRAFT / NOT YET PUBLISHED' : 'AWAITING SIGNATURE'));
  sign.append(signHead);
  if (proposal.status !== 'signed') {
    const canSign = proposal.status === 'published' && !!agreedInvestment;
    sign.append(node('p', '', 'Draw your signature below to accept this proposal and its investment. Your signature is saved with this proposal.'));
    if (!canSign) sign.append(node('p', 'signature-draft-note', proposal.status === 'draft'
      ? 'This is a draft preview. You can try the signature pad; saving is available once Pronto Code publishes the proposal.'
      : 'The investment must be confirmed by Pronto Code before this proposal can be accepted.'));
    const form = node('form', 'sign-form');
    const canvas = node('canvas', 'signature-canvas');
    canvas.width = 900; canvas.height = 220;
    canvas.setAttribute('aria-label', 'Draw your signature using a mouse, trackpad, or touchscreen');
    const pad = signaturePad(canvas, () => updateSubmit());
    const tools = node('div', 'signature-tools');
    const clear = node('button', 'text-button signature-clear', 'Clear signature');
    clear.type = 'button';
    clear.addEventListener('click', () => pad.clear());
    tools.append(clear, node('span', 'signature-hint', 'DRAW WITH A MOUSE, TRACKPAD OR FINGER'));
    const nameLabel = node('label', '', 'Your full name');
    const nameInput = node('input'); nameInput.required = true; nameInput.maxLength = 120; nameInput.autocomplete = 'name';
    nameLabel.append(nameInput);
    const emailLabel = node('label', '', 'Work email');
    const emailInput = node('input'); emailInput.type = 'email'; emailInput.required = true; emailInput.maxLength = 200; emailInput.autocomplete = 'email';
    emailLabel.append(emailInput);
    const consentLabel = node('label', 'consent');
    const consentInput = node('input'); consentInput.type = 'checkbox'; consentInput.required = true;
    consentLabel.append(consentInput, node('span', '', 'I am authorized to accept this proposal and agree to the scope, price, billing frequency, and terms shown.'));
    const submit = node('button', 'button primary signature-submit', 'Save signature ↗'); submit.type = 'submit';
    let saving = false;
    const updateSubmit = () => {
      submit.disabled = saving || !canSign || !pad.hasInk() || !consentInput.checked || nameInput.value.trim().length < 2 || !emailInput.value || !emailInput.validity.valid;
    };
    for (const input of [nameInput, emailInput, consentInput]) input.addEventListener('input', updateSubmit);
    const error = node('p', 'message error'); error.hidden = true; error.setAttribute('role', 'alert');
    form.append(canvas, tools, nameLabel, emailLabel, consentLabel, submit, error);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving || !canSign) return;
      saving = true;
      submit.disabled = true;
      error.hidden = true;
      try {
        if (!agreedInvestment) throw new Error('The investment must be confirmed before acceptance.');
        if (!pad.hasInk()) throw new Error('Draw your signature before accepting.');
        const res = await fetch(`/api/proposal/${encodeURIComponent(id)}/sign`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Proposal-Token': clientToken }, cache: 'no-store',
          body: JSON.stringify({ name: nameInput.value, email: emailInput.value, packageId: agreedInvestment.id, consent: consentInput.checked, signatureData: pad.image() })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not sign proposal.');
        proposal = data; render({ justSigned: true });
        document.querySelector('.signed-download')?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'
        });
      } catch (cause) { error.textContent = cause.message; error.hidden = false; }
      finally { saving = false; updateSubmit(); }
    });
    updateSubmit();
    sign.append(form);
  } else if (proposal.status === 'signed') {
    if (proposal.signature) {
      if (proposal.signature.image) {
        const image = node('img', 'saved-signature');
        image.src = proposal.signature.image;
        image.alt = `Signature of ${proposal.signature.name}`;
        sign.append(image);
      }
      sign.append(node('div', 'signature-name', proposal.signature.name), node('p', '', `Signed ${new Date(proposal.signature.signedAt).toLocaleString()}`));
    }
    sign.append(node('p', '', 'Pronto Code will follow up with billing details for the agreed investment.'));
  }
  root.append(sign);
  if (proposal.status === 'signed') {
    const download = node('div', 'signed-download');
    const print = node('button', `button primary signed-pdf-button${justSigned ? ' signed-download-prompt' : ''}`, 'Save / download PDF ↓');
    print.type = 'button';
    print.addEventListener('click', () => window.print());
    download.append(node('p', '', 'Save a copy of your signed proposal. Choose “Save as PDF” in the print window.'), print);
    root.append(download);
  }
}

async function load() {
  if (!id) return tokenGate();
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
