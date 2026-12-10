/**
 * DynamoDB single-table store (on-demand billing; effectively free at our volume).
 *
 *   PK                SK                 what
 *   LEAD#<id>         PROFILE            lead record        (GSI1: LEADS / createdAt#id)
 *   LEAD#<id>         ACT#<at>#<rand>    activity timeline
 *   LOOKUP#<k>#<v>    LOOKUP             email/phone → lead id, provider msg id → msg id
 *   MEETING#<uid>     MEETING            booking
 *   MSG#<id>          MSG                outbound WhatsApp message + delivery status
 *   CLAIM#<key>       CLAIM              idempotency claims (TTL)
 *   COUNT#<key>       COUNT              rate-limit counters (TTL)
 *   JOBS              <dueAt>#<id>       scheduled work (reminders, retries, follow-ups)
 *   JOB#<id>          JOB                pointer to the job's current sort key
 *   SPEND             <month>#<channel>  manually entered marketing spend
 *
 * `ttl` (epoch seconds) is the table's TTL attribute.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import {
  DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, DeleteCommand,
  UpdateCommand, TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb'

export class DynamoStore {
  constructor(tableName, client) {
    if (!tableName) throw new Error('TABLE_NAME is not set')
    this.t = tableName
    this.db = client || DynamoDBDocumentClient.from(new DynamoDBClient({}), {
      marshallOptions: { removeUndefinedValues: true },
    })
  }

  async #get(PK, SK) {
    const r = await this.db.send(new GetCommand({ TableName: this.t, Key: { PK, SK } }))
    return r.Item || null
  }
  async #put(Item, condition) {
    await this.db.send(new PutCommand({ TableName: this.t, Item, ...(condition ? { ConditionExpression: condition } : {}) }))
  }
  #strip(item) {
    if (!item) return null
    const { PK, SK, GSI1PK, GSI1SK, ttl, ...rest } = item
    return rest
  }

  async getLead(id) { return this.#strip(await this.#get(`LEAD#${id}`, 'PROFILE')) }
  async putLead(lead) {
    await this.#put({ PK: `LEAD#${lead.id}`, SK: 'PROFILE', GSI1PK: 'LEADS', GSI1SK: `${lead.createdAt}#${lead.id}`, ...lead })
  }
  async listLeads({ limit = 50, cursor } = {}) {
    const r = await this.db.send(new QueryCommand({
      TableName: this.t, IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p',
      ExpressionAttributeValues: { ':p': 'LEADS' }, ScanIndexForward: false, Limit: limit,
      ...(cursor ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) } : {}),
    }))
    return {
      items: (r.Items || []).map((i) => this.#strip(i)),
      cursor: r.LastEvaluatedKey ? Buffer.from(JSON.stringify(r.LastEvaluatedKey)).toString('base64url') : null,
    }
  }
  async scanLeadsSince(sinceIso) {
    const out = []
    let ExclusiveStartKey
    do {
      const r = await this.db.send(new QueryCommand({
        TableName: this.t, IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :p AND GSI1SK >= :s',
        ExpressionAttributeValues: { ':p': 'LEADS', ':s': sinceIso }, ExclusiveStartKey,
      }))
      out.push(...(r.Items || []).map((i) => this.#strip(i)))
      ExclusiveStartKey = r.LastEvaluatedKey
    } while (ExclusiveStartKey && out.length < 5000)
    return out
  }

  async findLeadId(kind, value) { return (await this.#get(`LOOKUP#${kind}#${value}`, 'LOOKUP'))?.leadId || null }
  async linkLookup(kind, value, leadId) { await this.#put({ PK: `LOOKUP#${kind}#${value}`, SK: 'LOOKUP', leadId }) }

  async addActivity(leadId, act) {
    await this.#put({ PK: `LEAD#${leadId}`, SK: `ACT#${act.at}#${Math.random().toString(36).slice(2, 8)}`, ...act })
  }
  async listActivities(leadId) {
    const r = await this.db.send(new QueryCommand({
      TableName: this.t, KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)',
      ExpressionAttributeValues: { ':p': `LEAD#${leadId}`, ':s': 'ACT#' },
    }))
    return (r.Items || []).map((i) => this.#strip(i))
  }

  async getMeeting(uid) { return this.#strip(await this.#get(`MEETING#${uid}`, 'MEETING')) }
  async putMeeting(m) { await this.#put({ PK: `MEETING#${m.uid}`, SK: 'MEETING', ...m }) }

  async getMessage(id) { return this.#strip(await this.#get(`MSG#${id}`, 'MSG')) }
  async putMessage(m) { await this.#put({ PK: `MSG#${m.id}`, SK: 'MSG', ...m }) }
  async findMessageIdByProviderId(pid) { return (await this.#get(`LOOKUP#PMSG#${pid}`, 'LOOKUP'))?.messageId || null }
  async linkProviderMessage(pid, id) { await this.#put({ PK: `LOOKUP#PMSG#${pid}`, SK: 'LOOKUP', messageId: id }) }

  async claim(key, ttlSeconds = 86400 * 30) {
    const now = Math.floor(Date.now() / 1000)
    try {
      await this.db.send(new PutCommand({
        TableName: this.t,
        Item: { PK: `CLAIM#${key}`, SK: 'CLAIM', ttl: now + ttlSeconds },
        // DynamoDB TTL deletion lags, so an expired claim must also be re-claimable.
        ConditionExpression: 'attribute_not_exists(PK) OR #ttl < :now',
        ExpressionAttributeNames: { '#ttl': 'ttl' },
        ExpressionAttributeValues: { ':now': now },
      }))
      return true
    } catch (err) {
      if (err.name === 'ConditionalCheckFailedException') return false
      throw err
    }
  }
  async release(key) { await this.db.send(new DeleteCommand({ TableName: this.t, Key: { PK: `CLAIM#${key}`, SK: 'CLAIM' } })) }
  async isClaimed(key) {
    const i = await this.#get(`CLAIM#${key}`, 'CLAIM')
    return Boolean(i && i.ttl > Math.floor(Date.now() / 1000))
  }

  async increment(key, ttlSeconds) {
    const now = Math.floor(Date.now() / 1000)
    const r = await this.db.send(new UpdateCommand({
      TableName: this.t, Key: { PK: `COUNT#${key}`, SK: 'COUNT' },
      UpdateExpression: 'ADD n :one SET #ttl = if_not_exists(#ttl, :exp)',
      ExpressionAttributeNames: { '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': 1, ':exp': now + ttlSeconds },
      ReturnValues: 'UPDATED_NEW',
    }))
    return r.Attributes?.n ?? 1
  }

  async getJob(id) {
    const ptr = await this.#get(`JOB#${id}`, 'JOB')
    return ptr ? this.#strip(await this.#get('JOBS', ptr.sk)) : null
  }
  async putJob(job, { onlyIfNew = false } = {}) {
    const sk = `${job.dueAt}#${job.id}`
    const prev = onlyIfNew ? null : await this.#get(`JOB#${job.id}`, 'JOB')
    const items = [
      { Put: { TableName: this.t, Item: { PK: 'JOBS', SK: sk, ...job } } },
      { Put: { TableName: this.t, Item: { PK: `JOB#${job.id}`, SK: 'JOB', sk },
        ...(onlyIfNew ? { ConditionExpression: 'attribute_not_exists(PK)' } : {}) } },
    ]
    if (prev && prev.sk !== sk) items.push({ Delete: { TableName: this.t, Key: { PK: 'JOBS', SK: prev.sk } } })
    try {
      await this.db.send(new TransactWriteCommand({ TransactItems: items }))
      return true
    } catch (err) {
      if (onlyIfNew && err.name === 'TransactionCanceledException') return false
      throw err
    }
  }
  async deleteJob(job) {
    await this.db.send(new TransactWriteCommand({ TransactItems: [
      { Delete: { TableName: this.t, Key: { PK: 'JOBS', SK: `${job.dueAt}#${job.id}` } } },
      { Delete: { TableName: this.t, Key: { PK: `JOB#${job.id}`, SK: 'JOB' } } },
    ] }))
  }
  async dueJobs(nowIso, limit = 25) {
    const r = await this.db.send(new QueryCommand({
      TableName: this.t, KeyConditionExpression: 'PK = :p AND SK <= :s',
      ExpressionAttributeValues: { ':p': 'JOBS', ':s': `${nowIso}#~` }, Limit: limit,
    }))
    return (r.Items || []).map((i) => this.#strip(i))
  }

  async putSpend(month, channel, amount) { await this.#put({ PK: 'SPEND', SK: `${month}#${channel}`, month, channel, amount }) }
  async listSpend() {
    const r = await this.db.send(new QueryCommand({
      TableName: this.t, KeyConditionExpression: 'PK = :p', ExpressionAttributeValues: { ':p': 'SPEND' },
    }))
    return (r.Items || []).map((i) => this.#strip(i))
  }
}
