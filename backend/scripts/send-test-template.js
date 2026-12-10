/**
 * Send ONE approved template to ONE allow-listed number, to verify the
 * Gupshup credentials, wallet and template end to end.
 *
 *   GUPSHUP_USER_ID=... GUPSHUP_TOKEN=... WHATSAPP_TEST_RECIPIENTS=919305009726 \
 *   node scripts/send-test-template.js <templateId> "var1" "var2" ...
 *
 * Refuses any number not in WHATSAPP_TEST_RECIPIENTS. Never prints the token.
 */
import { GupshupClient } from '../src/lib/gupshup.js'
import { loadConfig } from '../src/config.js'

const [templateId, ...vars] = process.argv.slice(2)
const cfg = loadConfig()
const to = cfg.gupshup.testRecipients[0]
if (!templateId || !to) {
  console.error('usage: WHATSAPP_TEST_RECIPIENTS=91XXXXXXXXXX node scripts/send-test-template.js <templateId> [vars...]')
  process.exit(2)
}
const client = new GupshupClient(cfg.gupshup)
if (!client.configured) {
  console.error('Set GUPSHUP_USER_ID and GUPSHUP_TOKEN in the environment first.')
  process.exit(2)
}
try {
  const r = await client.sendTemplate({ to, templateId, vars, clientMsgId: `test_${Date.now()}` })
  console.log('Accepted by Gupshup. Provider message id:', r.providerId, r.details)
} catch (err) {
  console.error('Send failed:', err.message)
  process.exit(1)
}
