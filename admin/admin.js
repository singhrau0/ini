/* Lead admin dashboard. Talks only to the backend admin API with a bearer token.
   All lead data is visitor-supplied: everything is rendered through esc(). */
const API = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '')
const STATUSES = ['new', 'contacted', 'qualified', 'meeting_scheduled', 'meeting_done', 'proposal', 'won', 'lost', 'spam']
const $ = (s) => document.querySelector(s)
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')
const inr = (n) => (n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`)
const pct = (n) => (n == null ? '—' : `${Math.round(n * 100)}%`)

let token = sessionStorage.getItem('inikola.admin') || ''
let cursor = null

async function api(path, opts = {}) {
  const res = await fetch(API + path, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  if (res.status === 401) { logout('Token rejected.'); throw new Error('unauthorized') }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.text()
}

function logout(msg = '') {
  token = ''
  sessionStorage.removeItem('inikola.admin')
  $('#app').hidden = true
  $('#login').hidden = false
  $('#loginErr').textContent = msg
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  token = $('#token').value.trim()
  try {
    await api('/v1/admin/leads?limit=1')
    sessionStorage.setItem('inikola.admin', token)
    $('#token').value = ''
    start()
  } catch (err) {
    if (err.message !== 'unauthorized') $('#loginErr').textContent = `Could not reach the API (${err.message}).`
  }
})
$('#logout').addEventListener('click', () => logout())

function start() {
  $('#login').hidden = true
  $('#app').hidden = false
  loadMetrics()
  loadLeads(true)
}

async function loadMetrics() {
  const days = Number($('#range').value)
  const from = new Date(Date.now() - days * 86400e3).toISOString()
  const m = await api(`/v1/admin/metrics?from=${encodeURIComponent(from)}`)
  const t = m.totals
  const cards = [
    ['Leads', t.leads, `${t.gradeA} grade A`],
    ['Meetings booked', t.meetings, `${pct(t.leadToMeetingRate)} of leads`],
    ['Won', t.won, ''],
    ['WhatsApp opt-in', pct(t.whatsappConsentRate), 'of leads'],
    ['Spend', inr(t.spend), 'entered below'],
    ['Cost / lead', inr(t.costPerLead), ''],
    ['Cost / meeting', inr(t.costPerMeeting), ''],
  ]
  $('#cards').innerHTML = cards.map(([k, v, s]) => `<div class="card"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('')

  const table = (rows, label) => `<thead><tr><th>${label}</th><th>Leads</th><th>Qualified</th><th>Meetings</th><th>Won</th><th>Spend</th><th>CPL</th><th>Cost/mtg</th></tr></thead><tbody>${
    Object.entries(rows).sort((a, b) => b[1].leads - a[1].leads).map(([k, r]) => `<tr><td>${esc(k)}</td><td>${r.leads}</td><td>${r.qualified}</td><td>${r.meetings}</td><td>${r.won}</td><td>${r.spend ? inr(r.spend) : '—'}</td><td>${inr(r.costPerLead)}</td><td>${inr(r.costPerMeeting)}</td></tr>`).join('')
    || '<tr><td colspan="8" class="muted">No leads in this range yet.</td></tr>'}</tbody>`
  $('#channels').innerHTML = table(m.byChannel, 'Channel')
  $('#campaigns').innerHTML = table(m.byCampaign, 'Campaign')
}
$('#range').addEventListener('change', loadMetrics)

async function loadLeads(reset) {
  if (reset) { cursor = null; $('#leads tbody').innerHTML = '' }
  const params = new URLSearchParams({ limit: '50' })
  if (cursor) params.set('cursor', cursor)
  if ($('#status').value) params.set('status', $('#status').value)
  if ($('#q').value.trim()) params.set('q', $('#q').value.trim())
  const page = await api(`/v1/admin/leads?${params}`)
  cursor = page.cursor
  $('#more').hidden = !cursor
  const rows = page.items.map((l) => `<tr class="row" data-id="${esc(l.id)}">
    <td class="small">${esc(fmt(l.createdAt))}<div class="mono muted small">${esc(l.id)}</div></td>
    <td>${esc(l.name)}<div class="muted small">${esc(l.email)}</div></td>
    <td>${esc(l.company)}<div class="muted small">${esc(l.role)}</div></td>
    <td><span class="pill g-${esc(l.grade)}">${esc(l.grade)} · ${esc(l.score)}</span></td>
    <td><span class="pill">${esc(l.status)}</span></td>
    <td class="small">${esc(l.channel)}<div class="muted">${esc(l.campaign)}</div></td>
    <td class="small">${l.meeting ? `${esc(l.meeting.status)}<div class="muted">${esc(fmt(l.meeting.startTime))}</div>` : '—'}</td>
    <td class="small">${l.whatsappOptOut ? 'opted out' : l.whatsappConsent ? 'yes' : '—'}</td></tr>`).join('')
  $('#leads tbody').insertAdjacentHTML('beforeend', rows || (reset ? '<tr><td colspan="8" class="muted">No leads match.</td></tr>' : ''))
}
$('#more').addEventListener('click', () => loadLeads(false))
$('#status').innerHTML += STATUSES.map((s) => `<option>${s}</option>`).join('')
$('#status').addEventListener('change', () => loadLeads(true))
let qTimer
$('#q').addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => loadLeads(true), 300) })
$('#leads').addEventListener('click', (e) => { const tr = e.target.closest('tr.row'); if (tr) openLead(tr.dataset.id) })

async function openLead(id) {
  const { lead: l, activities } = await api(`/v1/admin/leads/${encodeURIComponent(id)}`)
  const a1 = l.attribution?.first || {}
  const a2 = l.attribution?.last || {}
  const row = (k, v) => (v ? `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>` : '')
  $('#drawer').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center"><span class="mono muted">${esc(l.id)}</span><button class="btn" id="close">Close</button></div>
    <h2 style="margin-top:12px;font-size:20px">${esc(l.name)} <span class="pill g-${esc(l.grade)}">${esc(l.grade)} · ${esc(l.score)}</span></h2>
    <dl>
      ${row('Email', l.email)}${row('Phone', l.phone ? `+${l.phone}` : '')}${row('Company', l.company)}${row('Role', l.role)}
      ${row('Size', l.companySize)}${row('Interest', l.interest)}${row('Budget', l.budget)}${row('Timing', l.timing)}${row('Industry', l.industry)}
      ${row('Requested slot', l.requestedSlot)}${row('Meeting', l.meeting ? `${l.meeting.status} · ${fmt(l.meeting.startTime)}` : '')}
      ${row('Channel', l.channel)}${row('First touch', [a1.utm_source, a1.utm_medium, a1.utm_campaign].filter(Boolean).join(' / ') || a1.referrer)}
      ${row('Landing page', a1.landingPage)}${row('Last touch', [a2.utm_source, a2.utm_medium, a2.utm_campaign].filter(Boolean).join(' / '))}
      ${row('WhatsApp', l.whatsappOptOut ? `opted out ${fmt(l.optOutAt)}` : l.consent?.whatsapp?.granted ? `consented ${fmt(l.consent.whatsapp.at)}` : 'no consent')}
      ${row('Marketing', l.consent?.marketing?.granted ? `consented ${fmt(l.consent.marketing.at)}` : 'no consent')}
      ${row('Why this grade', (l.scoreReasons || []).join(', '))}
    </dl>
    ${l.lastMessage ? `<h2>Latest message</h2><pre>${esc(l.lastMessage)}</pre>` : ''}
    <h2>Update</h2>
    <form id="upd" class="bar" style="align-items:flex-start">
      <select name="status">${STATUSES.map((s) => `<option ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <input name="owner" placeholder="Owner" value="${esc(l.owner || '')}">
      <input name="nextFollowUpAt" type="date" value="${esc((l.nextFollowUpAt || '').slice(0, 10))}">
      <input name="dealValue" type="number" min="0" placeholder="Deal value (INR)" value="${esc(l.dealValue || '')}">
      <textarea name="note" rows="2" placeholder="Add a note" style="flex:1 1 100%"></textarea>
      <button class="btn primary" type="submit">Save</button>
    </form>
    <h2>Timeline</h2>
    <div class="tl">${activities.slice().reverse().map((a) => `<div><div class="t">${esc(fmt(a.at))} · ${esc(a.type)}</div>${a.text || a.message ? `<pre>${esc(a.text || a.message)}</pre>` : ''}${a.kind ? `<span class="muted small">${esc(a.kind)}${a.reason ? ` · ${esc(a.reason)}` : ''}${a.error ? ` · ${esc(a.error)}` : ''}</span>` : ''}</div>`).join('')}</div>`
  $('#drawer').classList.add('open')
  $('#close').onclick = () => $('#drawer').classList.remove('open')
  $('#upd').onsubmit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    if (!f.note) delete f.note
    if (f.dealValue === '') delete f.dealValue
    else f.dealValue = Number(f.dealValue)
    await api(`/v1/admin/leads/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(f) })
    openLead(id)
    loadLeads(true)
  }
}

$('#spendForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = Object.fromEntries(new FormData(e.target))
  try {
    await api('/v1/admin/spend', { method: 'PUT', body: JSON.stringify({ ...f, amount: Number(f.amount) }) })
    $('#spendMsg').textContent = 'Saved.'
    loadMetrics()
  } catch (err) { $('#spendMsg').textContent = `Not saved: ${err.message}` }
})

$('#exportBtn').addEventListener('click', async () => {
  const csv = await api('/v1/admin/export.csv')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `inikola-leads-${new Date().toISOString().slice(0, 10)}.csv` })
  a.click()
  URL.revokeObjectURL(url)
})

if (!API) logout('VITE_API_BASE is not set in this build.')
else if (token) start()
else logout()
