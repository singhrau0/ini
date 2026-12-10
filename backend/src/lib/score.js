import { isWorkEmail } from './lead-input.js'

/**
 * Transparent rule-based qualification. Not a model: every point is explainable
 * to the sales team, and the reasons are stored with the score.
 * A ≥ 60, B ≥ 35, else C.
 */
const SENIOR = /\b(cto|ceo|cio|ciso|cdo|coo|founder|co-?founder|director|vp|vice president|head|chief|partner|owner|lead|manager)\b/i
const SIZE_POINTS = { 'Under 200': 5, '200 – 1,000': 12, '1,000 – 5,000': 18, '5,000+': 20 }

export function scoreLead(lead) {
  let score = 0
  const reasons = []
  const add = (n, why) => { score += n; reasons.push(`${n > 0 ? '+' : ''}${n} ${why}`) }

  if (lead.email && isWorkEmail(lead.email)) add(20, 'work email')
  if (lead.company) add(8, 'company given')
  if (lead.role && SENIOR.test(lead.role)) add(12, 'senior role')
  if (lead.phone) add(6, 'phone given')
  const sizePts = SIZE_POINTS[lead.companySize]
  if (sizePts) add(sizePts, `size ${lead.companySize}`)
  if (lead.message && lead.message.length >= 120) add(10, 'detailed brief')
  if (lead.budget && !/not sure|unknown|^-$/i.test(lead.budget)) add(6, 'budget stated')
  if (lead.timing && /now|immediate|this month|1 ?-? ?3|weeks/i.test(lead.timing)) add(8, 'near-term timing')
  if (lead.callRequested) add(4, 'asked for a call')
  if (lead.meetingStatus === 'scheduled') add(25, 'meeting booked')

  const grade = score >= 60 ? 'A' : score >= 35 ? 'B' : 'C'
  return { score, grade, reasons }
}
