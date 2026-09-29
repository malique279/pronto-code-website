const $ = id => document.getElementById(id);
let token = sessionStorage.getItem('pc_proposals_token') || '';
let current = null;
let list = [];
let packageChoices = [];

function notice(message, error = false) {
  const box = $('notice');
  box.textContent = message;
  box.className = error ? 'message error' : 'message';
  box.hidden = !message;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    cache: 'no-store'
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    token = '';
    sessionStorage.removeItem('pc_proposals_token');
    $('workspace').hidden = true;
    $('login').hidden = false;
    $('login-error').textContent = data.error || 'Access denied.';
    $('login-error').hidden = false;
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const splitLines = value => value.split('\n').map(x => x.trim()).filter(Boolean);
const joinLines = value => (value || []).join('\n');
const formatDate = value => value ? new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

function showInbox() {
  $('inbox-panel').hidden = false;
  $('work-panel').hidden = true;
  renderList();
}

function renderList() {
  $('inbox-count').textContent = `${list.length} proposal${list.length === 1 ? '' : 's'} from your Fathom calls`;
  const root = $('inbox-list');
  root.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = 'New drafts will appear here.';
    root.append(empty);
    return;
  }
  list.forEach(item => {
    const card = document.createElement('article');
    card.className = `inbox-item${current?.id === item.id ? ' active' : ''}`;
    const head = document.createElement('span');
    head.className = 'inbox-item-head';
    const meta = document.createElement('span');
    meta.className = 'inbox-item-source';
    meta.textContent = `FATHOM · ${formatDate(item.createdAt)}`;
    const status = document.createElement('span');
    status.className = 'status-chip';
    status.dataset.status = item.status;
    status.textContent = item.status === 'queued' ? 'Generating' : item.status.replace('_', ' ');
    head.append(meta, status);
    const title = document.createElement('strong');
    title.textContent = item.clientName || item.title || 'New sales call';
    const subtitle = document.createElement('span');
    subtitle.className = 'inbox-item-subtitle';
    subtitle.textContent = item.title && item.title !== item.clientName ? item.title : item.status === 'queued' ? 'Creating proposal from transcript…' : 'Recruitment services proposal';
    const actions = document.createElement('div');
    actions.className = 'inbox-item-actions';
    if (['draft', 'published', 'signed'].includes(item.status)) {
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'button primary';
      open.textContent = 'Open proposal ↗';
      open.addEventListener('click', async () => {
        open.disabled = true;
        try { await openProposal(item.id); }
        catch (error) { notice(error.message, true); open.disabled = false; }
      });
      actions.append(open);
    }
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'button secondary';
    edit.textContent = 'Review & edit';
    edit.addEventListener('click', () => loadProposal(item.id));
    actions.append(edit);
    card.append(head, title, subtitle, actions);
    root.append(card);
  });
}

async function refreshList() {
  list = await api('/api/proposals');
  renderList();
}

async function openProposal(id) {
  const item = await api(`/api/proposals/${encodeURIComponent(id)}`);
  if (!item.accessToken || !['draft', 'published', 'signed'].includes(item.status)) {
    throw new Error('This proposal is not ready to view yet. Use Review & edit to check its status.');
  }
  sessionStorage.setItem(`pc_proposal_token_${item.id}`, item.accessToken);
  location.assign(`/p/${encodeURIComponent(item.id)}.html`);
}

function packageCard(pkg = {}) {
  const card = document.createElement('div');
  card.className = 'package-card';
  card.dataset.id = pkg.id || crypto.randomUUID().replaceAll('-', '');
  card.innerHTML = `<div class="package-card-head"><strong>Investment details</strong></div><div class="form-grid"><label>Package name<input class="pkg-name" maxlength="120"></label><label>Price<input class="pkg-amount" type="number" min="0" step="0.01" inputmode="decimal"></label><label>Currency<input class="pkg-currency" maxlength="3" placeholder="USD"></label><label>Billing<select class="pkg-billing"><option value="review">Select billing</option><option value="one_time">One-time</option><option value="monthly">Monthly</option><option value="per_candidate">Per candidate</option></select></label></div><label class="wide-label">What this package includes<textarea class="pkg-description" rows="2"></textarea></label>`;
  card.querySelector('.pkg-name').value = pkg.name || '';
  card.querySelector('.pkg-amount').value = pkg.amount ?? '';
  card.querySelector('.pkg-currency').value = (pkg.currency || 'usd').toUpperCase();
  card.querySelector('.pkg-billing').value = pkg.billing || 'review';
  card.querySelector('.pkg-description').value = pkg.description || '';
  $('package-editor').append(card);
}

function fillEditor(item) {
  current = item;
  $('empty-state').hidden = true;
  $('editor').hidden = false;
  $('editor-title').textContent = item.clientName || item.title || 'Proposal draft';
  $('editor-status').textContent = item.status.replace('_', ' ');
  $('editor-status').dataset.status = item.status;
  $('editor-help').textContent = item.status === 'queued' ? 'Generating from the transcript. This page will update automatically.'
    : item.status === 'error' ? `Generation failed: ${item.generationError || 'Unknown error'}`
    : item.status === 'draft' ? 'Check the facts, pricing, and terms. Save the draft before publishing.'
    : item.status === 'published' ? 'This client link is live. Unpublish before making changes.'
    : item.status === 'signed' ? 'The client has signed. This proposal is locked.'
    : 'This proposal is signed and locked.';
  for (const key of ['title','clientName','contactName','contactEmail','preparedBy','validUntil','summary','problemHeadline','problem','solutionHeadline','solution','timeline','terms']) $(`f-${key}`).value = item[key] || '';
  for (const key of ['challenges','outcomes','assumptions','exclusions']) $(`f-${key}`).value = joinLines(item[key]);
  $('f-deliverables').value = (item.deliverables || []).map(x => `${x.name} | ${x.description || ''}`).join('\n');
  $('source-transcript').textContent = item.transcript || '';
  const questions = $('review-questions');
  questions.replaceChildren();
  questions.hidden = !(item.reviewQuestions || []).length;
  if (!questions.hidden) {
    const title = document.createElement('strong');
    title.textContent = 'Confirm before sending';
    const ul = document.createElement('ul');
    item.reviewQuestions.forEach(q => { const li = document.createElement('li'); li.textContent = q; ul.append(li); });
    questions.append(title, ul);
  }
  $('package-editor').replaceChildren();
  const model = $('investment-model');
  model.replaceChildren();
  const addChoice = (value, title) => { const option = document.createElement('option'); option.value = value; option.textContent = title; model.append(option); };
  addChoice('', 'Needs confirmation from the call');
  packageChoices.forEach(pkg => addChoice(pkg.id, pkg.name));
  addChoice('custom', 'Create a new package…');
  if (item.packages?.length === 1) {
    const pkg = item.packages[0];
    if (!packageChoices.some(choice => choice.id === pkg.id)) addChoice(pkg.id, pkg.name);
    model.value = pkg.id;
    packageCard(pkg);
  }
  const evidence = $('investment-evidence');
  evidence.hidden = !item.investmentEvidence;
  evidence.textContent = item.investmentEvidence ? `From the call: “${item.investmentEvidence}”` : '';
  const editable = item.status === 'draft';
  $('create-package').hidden = !editable;
  $('save-new-package').hidden = true;
  $('editor').querySelectorAll('input,textarea,select').forEach(input => { input.disabled = !editable; });
  $('save').hidden = !editable;
  $('publish').hidden = !editable;
  $('unpublish').hidden = item.status !== 'published';
  $('retry').hidden = item.status !== 'error';
  const canPreview = !!item.accessToken && ['draft','published','signed'].includes(item.status);
  $('share-box').hidden = !canPreview;
  if (canPreview) {
    $('share-heading').textContent = item.status === 'draft' ? 'Private preview is ready' : 'Client access is ready';
    $('share-help').textContent = item.status === 'draft'
      ? 'Open this unique page with its proposal token to review the draft. Share with the client after publishing.'
      : 'Send the link and this proposal token to the intended client. Both are needed to view it.';
    const url = new URL(`/p/${encodeURIComponent(item.id)}.html`, location.origin);
    $('client-link').href = url.href;
    $('client-link').textContent = url.href;
    $('client-token').textContent = item.accessToken;
  }
  renderList();
}

async function loadProposal(id) {
  try {
    fillEditor(await api(`/api/proposals/${encodeURIComponent(id)}`));
    $('inbox-panel').hidden = true;
    $('work-panel').hidden = false;
    notice('');
  }
  catch (error) { notice(error.message, true); }
}

function collectEditor() {
  const value = {};
  for (const key of ['title','clientName','contactName','contactEmail','preparedBy','validUntil','summary','problemHeadline','problem','solutionHeadline','solution','timeline','terms']) value[key] = $(`f-${key}`).value.trim();
  for (const key of ['challenges','outcomes','assumptions','exclusions']) value[key] = splitLines($(`f-${key}`).value);
  value.deliverables = splitLines($('f-deliverables').value).map(line => {
    const index = line.indexOf('|');
    return index < 0 ? { name: line, description: '' } : { name: line.slice(0, index).trim(), description: line.slice(index + 1).trim() };
  });
  value.packages = [...$('package-editor').children].map(card => ({
    id: card.dataset.id,
    name: card.querySelector('.pkg-name').value.trim(),
    amount: card.querySelector('.pkg-amount').value ? Number(card.querySelector('.pkg-amount').value) : null,
    currency: card.querySelector('.pkg-currency').value.trim().toLowerCase(),
    billing: card.querySelector('.pkg-billing').value,
    description: card.querySelector('.pkg-description').value.trim()
  }));
  value.reviewQuestions = current.reviewQuestions || [];
  return value;
}

async function patch(action, proposal) {
  const data = await api(`/api/proposals/${encodeURIComponent(current.id)}`, {
    method: 'PATCH', body: JSON.stringify({ action, proposal, version: current.version })
  });
  if (data.id) fillEditor(data);
  await refreshList();
  return data;
}

async function save() {
  if (!current || current.status !== 'draft') return;
  const data = await patch('save', collectEditor());
  notice('Draft saved.');
  return data;
}

async function showWorkspace() {
  await Promise.all([refreshList(), api('/api/proposal-packages').then(data => { packageChoices = data; })]);
  $('login').hidden = true;
  $('workspace').hidden = false;
  showInbox();
  $('login-error').hidden = true;
}

$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  token = $('access-token').value.trim();
  try { await showWorkspace(); sessionStorage.setItem('pc_proposals_token', token); }
  catch (error) { $('login-error').textContent = error.message; $('login-error').hidden = false; }
});
$('logout').addEventListener('click', () => { token = ''; sessionStorage.removeItem('pc_proposals_token'); $('workspace').hidden = true; $('login').hidden = false; $('access-token').value = ''; });
$('back-to-inbox').addEventListener('click', showInbox);
$('refresh').addEventListener('click', () => refreshList().catch(error => notice(error.message, true)));
function chooseInvestment() {
  const choice = packageChoices.find(pkg => pkg.id === $('investment-model').value);
  $('package-editor').replaceChildren();
  if (choice) packageCard(choice);
  else if ($('investment-model').value === 'custom') packageCard();
  $('f-terms').value = choice?.terms || '';
  $('investment-evidence').hidden = true;
  $('save-new-package').hidden = $('investment-model').value !== 'custom';
}
$('investment-model').addEventListener('change', chooseInvestment);
$('create-package').addEventListener('click', () => { $('investment-model').value = 'custom'; chooseInvestment(); $('package-editor').querySelector('.pkg-name')?.focus(); });
$('save-new-package').addEventListener('click', async () => {
  const button = $('save-new-package');
  button.disabled = true;
  try {
    const pkg = collectEditor().packages[0];
    const saved = await api('/api/proposal-packages', { method: 'POST', body: JSON.stringify({ package: pkg, terms: $('f-terms').value.trim() }) });
    packageChoices.push(saved);
    const option = document.createElement('option'); option.value = saved.id; option.textContent = saved.name; $('investment-model').append(option);
    $('investment-model').value = saved.id;
    chooseInvestment();
    notice('New package saved to the dropdown. Save changes to apply it to this proposal.');
  } catch (error) { notice(error.message, true); }
  finally { button.disabled = false; }
});
$('save').addEventListener('click', () => save().catch(error => notice(error.message, true)));
$('publish').addEventListener('click', async () => { try { await save(); await patch('publish'); notice('Client link published.'); } catch (error) { notice(error.message, true); } });
$('unpublish').addEventListener('click', async () => { try { await patch('unpublish'); notice('Proposal is back in draft.'); } catch (error) { notice(error.message, true); } });
$('retry').addEventListener('click', async () => { try { await patch('retry'); await loadProposal(current.id); notice('Generation restarted.'); } catch (error) { notice(error.message, true); } });
$('copy-link').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('client-link').href); notice('Client link copied.'); } catch { notice('Copy failed. Select the link and copy it manually.', true); } });
 $('copy-token').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('client-token').textContent); notice('Client token copied.'); } catch { notice('Copy failed. Select the token and copy it manually.', true); } });
setInterval(async () => {
  if (!$('workspace').hidden) {
    try { await refreshList(); if (current?.status === 'queued') await loadProposal(current.id); } catch { /* The owner can refresh manually. */ }
  }
}, 10000);
if (token) showWorkspace().catch(() => { token = ''; sessionStorage.removeItem('pc_proposals_token'); });
