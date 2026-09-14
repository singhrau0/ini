/* PROOF = things that actually happened.
 *
 * Hard rule for this file, same as src/data/testimonials.js:
 *   - `caseStudies` may only describe engagements we genuinely delivered.
 *   - Client names appear ONLY where we hold written permission to name them.
 *     Everything else is anonymised to sector + workflow, which is still a real
 *     case study — it is not an invitation to invent extra ones to fill the grid.
 *   - Reference architectures we can build but have not yet sold live in
 *     src/data/portfolio.js under kind: 'blueprint', labelled as patterns.
 *
 * A prospect who discovers one fabricated proof point on an AI-governance
 * vendor's site does not raise it with you — they simply stop replying.
 */

export const caseStudies = [
  {
    slug: 'edtech-private-ai-lms',
    /* CraftingBrain — external client, published anonymised by agreement. */
    client: 'Education technology platform',
    sector: 'EdTech · India',
    headline: 'A full learning platform with its own private AI, live in four weeks',
    workflow: 'AI-powered LMS with a natively deployed private model',
    challenge:
      'The platform needed AI woven through the learning experience — content generation, assessment support and learner guidance — without routing student data through a third-party API. Sending learner records to a public model endpoint was not something the business was willing to sign off on.',
    approach:
      'We built the learning platform and its AI layer together rather than bolting a model onto a finished product. Inference runs natively inside the client’s own deployment boundary, so learner data never leaves infrastructure they control. Identity, access control and audit logging were designed in from the first architecture session rather than retrofitted before launch.',
    outcomes: [
      { metric: '4 weeks', label: 'From kickoff to a live, deployed platform' },
      { metric: 'Zero', label: 'Learner data leaving the client’s own boundary' },
      { metric: 'Native', label: 'Private model deployment, no third-party inference API' },
    ],
    highlights: [
      'Private model served inside the client’s own infrastructure',
      'AI capability built into the platform, not attached to it afterwards',
      'Access control and audit logging designed in from the start',
      'Delivered end to end — platform, AI layer and deployment',
    ],
    stack: ['Private model serving', 'Retrieval', 'Role-based access control', 'Audit logging', 'React', 'Python'],
    tag: 'Private AI',
  },
]

/* Drawn from products we have actually built, deployed and run ourselves
   (see src/data/products.js). Self-built is weaker proof than a client
   engagement, so it is labelled honestly as such wherever it is shown. */
export const shippedProof = [
  {
    name: 'Posting Expert',
    what: 'Multi-tenant agentic publishing platform running in production',
    detail: 'A full generate → review → schedule → publish → score loop with tenant isolation at the data layer.',
    to: '/products/posting-expert',
  },
  {
    name: 'EvalSea',
    what: 'Automated evaluation and reporting engine',
    detail: 'The same scoring architecture now underpins the golden-set evaluations we build in governance work.',
    to: '/products/evalsea',
  },
  {
    name: 'HR Bot',
    what: 'Screening and interview workflow automation',
    detail: 'Structured output validated before it reaches a recruiter, with a human decision at every advancement stage.',
    to: '/products/hr-bot',
  },
  {
    name: 'EMS',
    what: 'Enterprise and education management platform',
    detail: 'Operational workflows on one platform with a single view and a reliable audit trail.',
    to: '/products/ems',
  },
]

/* Delivery facts that are true of how we work, not claims about volume.
   Deliberately avoids "50+ clients" style numbers we cannot substantiate. */
export const deliveryFacts = [
  { value: '4', unit: 'weeks', label: 'Kickoff to a live deployment, on our most recent client build' },
  { value: '5', unit: 'modes', label: 'Deployment options — API, VPC, private cloud, on-premise, air-gapped' },
  { value: '0', unit: 'lock-in', label: 'Model routing stays yours to change, by design' },
  { value: '100', unit: '%', label: 'Code, infrastructure and documentation handed over to you' },
]
