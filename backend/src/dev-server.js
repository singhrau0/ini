/**
 * Local development server: `npm run dev` → http://localhost:8787
 * In-memory store; WhatsApp sends stay in test mode unless you configure them.
 * Runs due jobs every 30 seconds so reminders can be exercised locally.
 */
import { createServer } from 'node:http'
import { getApp, route } from './handler.js'

const port = Number(process.env.PORT || 8787)
const app = await getApp()

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const url = new URL(req.url, `http://localhost:${port}`)
  const r = await route(app, {
    rawPath: url.pathname,
    headers: req.headers,
    body: Buffer.concat(chunks).toString('utf8'),
    queryStringParameters: Object.fromEntries(url.searchParams),
    requestContext: { http: { method: req.method, sourceIp: req.socket.remoteAddress } },
  })
  res.writeHead(r.statusCode, r.headers)
  res.end(r.body || '')
}).listen(port, () => console.log(`iNikola backend on http://localhost:${port}`))

setInterval(() => app.processDueJobs().catch((e) => console.error(e)), 30000)
