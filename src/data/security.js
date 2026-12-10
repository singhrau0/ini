/* Content for /security — the page a CISO or compliance officer lands on.
 *
 * Every factual claim here must be true and checkable. The subprocessor table
 * below covers THIS WEBSITE, which is knowable from the repo (static hosting,
 * webfonts, the configured lead endpoint). Engagement subprocessors are
 * contractual and deliberately not invented here.
 *
 * Certification status is NOT hardcoded in this file — it is driven by
 * `site.compliance` in src/data/site.js so there is exactly one place to
 * update when a certificate is actually issued.
 */

/* The path a single question takes. Rendered as an inline SVG diagram. */
export const dataFlow = [
  {
    step: '01',
    title: 'Identity',
    body: 'The request arrives carrying the signed-in user’s identity from your own IdP over SSO. There is no anonymous path into the system.',
    controls: ['OIDC / SAML SSO', 'MFA enforced by your IdP', 'Session binding'],
  },
  {
    step: '02',
    title: 'Policy',
    body: 'Before anything reaches a model, the prompt is checked against policy: data classification, DLP rules, PII handling and which models this data class is permitted to touch.',
    controls: ['DLP on prompts', 'PII detection', 'Data-class routing rules'],
  },
  {
    step: '03',
    title: 'Retrieval',
    body: 'Retrieval filters by the permissions the source document already carries. A user cannot retrieve a document they could not already open in the source system.',
    controls: ['ACL-aware retrieval', 'Per-document permission inheritance', 'No permission cache drift'],
  },
  {
    step: '04',
    title: 'Inference',
    body: 'The model runs inside the boundary approved for that data class — your VPC, your private cloud, on-premise, or fully disconnected. Egress is controlled and enumerable.',
    controls: ['Controlled egress', 'Boundary per data class', 'No training on your data'],
  },
  {
    step: '05',
    title: 'Response',
    body: 'Output passes back through policy on the way out, with citations attached so any answer can be traced to the documents it came from.',
    controls: ['DLP on responses', 'Citation enforcement', 'Grounding checks'],
  },
  {
    step: '06',
    title: 'Audit',
    body: 'Every query is recorded: who asked, of which model, over which documents, and what came back. This is the evidence your auditors ask for.',
    controls: ['Per-user, per-query log', 'Immutable audit trail', 'Exportable evidence'],
  },
]

/* Controls we design into every system we deliver. */
export const controlDomains = [
  {
    domain: 'Identity & access',
    items: [
      'SSO via your existing identity provider (OIDC / SAML)',
      'RBAC and ABAC mapped to your existing groups',
      'Least-privilege tool scoping for every agent',
      'No shared or service-account access paths for end users',
    ],
  },
  {
    domain: 'Data handling',
    items: [
      'Data classification drives which boundary a request is allowed to use',
      'DLP and PII controls applied on both prompts and responses',
      'No client data used to train or fine-tune any shared model',
      'Retention and deletion defined per engagement, not per vendor default',
    ],
  },
  {
    domain: 'Model & agent security',
    items: [
      'Indirect prompt-injection testing through retrieved documents',
      'Tool and MCP boundary review with least-privilege scoping',
      'Human approval gates on consequential actions',
      'Red-team exercises against the deployed system, not a sample app',
    ],
  },
  {
    domain: 'Operations & evidence',
    items: [
      'Immutable audit logging per user, per query, per document',
      'Continuous evaluation against a golden set, with regression alerts',
      'Cost, latency and quality observability from day one',
      'Documented incident response path and named ownership',
    ],
  },
]

/* Subprocessors for THIS WEBSITE only. Kept accurate against the repo:
   hosting from README (S3 + CloudFront), webfonts from index.html, and the
   lead endpoint from .env / src/lib/leads.js. */
export const websiteSubprocessors = [
  {
    name: 'Amazon Web Services',
    purpose: 'Website hosting and delivery (S3, CloudFront); enquiry database and automation (Lambda, DynamoDB)',
    data: 'Web request logs including IP address; enquiry, booking and message records',
    region: 'Mumbai (ap-south-1) and global CDN',
  },
  {
    name: 'Google Workspace',
    purpose: 'Internal enquiry notifications and the team lead sheet',
    data: 'The details you type into a form, plus timestamp and source page',
    region: 'Google data centres',
  },
  {
    name: 'Gupshup and Meta (WhatsApp)',
    purpose: 'WhatsApp Business messaging, only where you opted in or messaged us',
    data: 'WhatsApp number, profile name, message content and delivery status',
    region: 'Per provider',
  },
  {
    name: 'Cal.com',
    purpose: 'Meeting scheduling',
    data: 'Name, email, chosen time and booking answers',
    region: 'Per provider',
  },
  {
    name: 'Google Tag Manager / Google Analytics',
    purpose: 'Site analytics and campaign measurement — only after cookie consent',
    data: 'Pseudonymous browsing and device data; never form contents',
    region: 'Google data centres',
  },
  {
    name: 'Google Fonts',
    purpose: 'Web font delivery',
    data: 'IP address and browser user-agent, on font request',
    region: 'Global CDN',
  },
]

/* What we will and will not do — stated plainly, because a CISO reading this
   page is looking for the exclusions, not the marketing. */
export const commitments = [
  {
    t: 'Your data does not train shared models',
    d: 'Nothing a client provides is used to train, fine-tune or evaluate a model used for anyone else. Where fine-tuning happens, the resulting weights belong to that client.',
  },
  {
    t: 'We work inside your boundary wherever the architecture allows',
    d: 'In most engagements we operate within your infrastructure and access controls, which means we introduce no new subprocessor into your data path at all.',
  },
  {
    t: 'You own what we build',
    d: 'Code, infrastructure definitions and documentation are handed over. A dependency on us should be a choice you keep making, not one you cannot escape.',
  },
  {
    t: 'On-premise is a recommendation, not a default',
    d: 'It is the most expensive option. We recommend it only where policy or regulation genuinely requires it, and say so when a cheaper boundary would pass review.',
  },
]

/* Answers to the questions that arrive in every security questionnaire. */
export const securityFaq = [
  {
    q: 'Where does our data actually go?',
    a: 'That is decided per data class before any build starts, and written down. Options run from an approved enterprise API through your own VPC, private cloud, on-premise, to a fully disconnected environment. The data-flow above applies in all of them; what changes is where step 04 executes.',
  },
  {
    q: 'Can you produce an audit trail per user and per document?',
    a: 'Yes — that is a design requirement, not an add-on. Every query records who asked, which model answered, which documents were retrieved, and what was returned. It is exportable for your auditors.',
  },
  {
    q: 'How do you handle prompt injection?',
    a: 'As an execution path, because that is what it is once a model can call a tool. We threat-model the agent, scope tool access to least privilege, test indirect injection through retrieved documents specifically, and gate consequential actions behind human approval.',
  },
  {
    q: 'Will you sign our DPA and complete our security questionnaire?',
    a: 'Yes to both. Send them over and we will return the questionnaire completed rather than deferring it to a call.',
  },
  {
    q: 'Who at iNikola can access our systems?',
    a: 'Only named engineers assigned to your engagement, through access you grant and can revoke. We do not maintain standing access to client environments between engagements.',
  },
  {
    q: 'What happens to our data when an engagement ends?',
    a: 'Handover and deletion terms are defined in the engagement contract. Where we have operated inside your infrastructure there is typically nothing for us to delete, which is the point of building it that way.',
  },
]
