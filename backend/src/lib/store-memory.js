/**
 * In-memory store with the same interface as DynamoStore.
 * Used by tests and `npm run dev`; data is lost on restart.
 */
export class MemoryStore {
  constructor() {
    this.leads = new Map()
    this.lookups = new Map()
    this.activities = new Map()
    this.meetings = new Map()
    this.messages = new Map()
    this.claims = new Map()
    this.counters = new Map()
    this.jobs = new Map()
    this.spend = new Map()
  }

  async getLead(id) { return clone(this.leads.get(id)) }
  async putLead(lead) { this.leads.set(lead.id, clone(lead)) }
  async listLeads({ limit = 50, cursor } = {}) {
    const all = [...this.leads.values()].sort((a, b) => (b.createdAt + b.id).localeCompare(a.createdAt + a.id))
    const start = cursor ? all.findIndex((l) => l.id === cursor) + 1 : 0
    const items = all.slice(start, start + limit)
    const next = start + limit < all.length ? items[items.length - 1]?.id : null
    return { items: clone(items), cursor: next }
  }
  async scanLeadsSince(sinceIso) {
    return clone([...this.leads.values()].filter((l) => l.createdAt >= sinceIso))
  }

  async findLeadId(kind, value) { return this.lookups.get(`${kind}#${value}`) || null }
  async linkLookup(kind, value, leadId) { this.lookups.set(`${kind}#${value}`, leadId) }

  async addActivity(leadId, act) {
    const list = this.activities.get(leadId) || []
    list.push(clone(act))
    this.activities.set(leadId, list)
  }
  async listActivities(leadId) {
    return clone((this.activities.get(leadId) || []).slice().sort((a, b) => a.at.localeCompare(b.at)))
  }

  async getMeeting(uid) { return clone(this.meetings.get(uid)) }
  async putMeeting(m) { this.meetings.set(m.uid, clone(m)) }

  async getMessage(id) { return clone(this.messages.get(id)) }
  async putMessage(m) { this.messages.set(m.id, clone(m)) }
  async findMessageIdByProviderId(pid) { return this.lookups.get(`PMSG#${pid}`) || null }
  async linkProviderMessage(pid, id) { this.lookups.set(`PMSG#${pid}`, id) }

  /** Atomically claim a key once. Returns false if already claimed and unexpired. */
  async claim(key, ttlSeconds = 86400 * 30) {
    const now = Date.now()
    const existing = this.claims.get(key)
    if (existing && existing > now) return false
    this.claims.set(key, now + ttlSeconds * 1000)
    return true
  }
  async release(key) { this.claims.delete(key) }
  async isClaimed(key) { const e = this.claims.get(key); return Boolean(e && e > Date.now()) }

  async increment(key, ttlSeconds) {
    const now = Date.now()
    const c = this.counters.get(key)
    if (!c || c.exp <= now) { this.counters.set(key, { n: 1, exp: now + ttlSeconds * 1000 }); return 1 }
    c.n += 1
    return c.n
  }

  async putJob(job, { onlyIfNew = false } = {}) {
    if (onlyIfNew && this.jobs.has(job.id)) return false
    this.jobs.set(job.id, clone(job))
    return true
  }
  async getJob(id) { return clone(this.jobs.get(id)) }
  async deleteJob(job) { this.jobs.delete(job.id) }
  async dueJobs(nowIso, limit = 25) {
    return clone([...this.jobs.values()].filter((j) => j.dueAt <= nowIso).sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, limit))
  }

  async putSpend(month, channel, amount) { this.spend.set(`${month}#${channel}`, { month, channel, amount }) }
  async listSpend() { return clone([...this.spend.values()]) }
}

const clone = (v) => (v === undefined ? null : structuredClone(v))
