/* Named leadership, shown with photo and LinkedIn on /team and /about.
   A trust-and-governance pitch from an anonymous-feeling site is a
   contradiction — every entry here should have a real face and a real profile
   link. Paste the LinkedIn URL below; the link only renders when it is set. */
export const leadership = [
  {
    name: 'Aman Kasaudhan',
    role: 'Founder & Chief Executive',
    focus: 'Enterprise AI strategy, architecture and delivery',
    bio: 'Leads architecture and delivery on enterprise AI engagements — from the first approval conversation with a CISO through to the system running in production. Works hands-on across retrieval, agent design and the governance layer that gets those systems signed off.',
    image: '/team/founder.jpeg',
    linkedin: '',
  },
]

/* Every entry needs a real photo. Initials-in-a-circle placeholders read as a
   thin team to exactly the enterprise buyer this site is aimed at, so add a
   headshot to /public/team/ before adding someone here. */
export const team = [
  { name: 'Aman Kasaudhan', role: 'Founder & Chief Executive', focus: 'Enterprise AI strategy & architecture', image: '/team/founder.jpeg', linkedin: '' },
  { name: 'Bilal Ahmed', role: 'Product Manager', focus: 'Cloud infrastructure & scalable systems', image: '/team/bilal.jpeg', linkedin: '' },
  { name: 'Vushagoni Rohith', role: 'Product Manager', focus: 'Intelligent automation & predictive systems', image: '/team/rohith.jpg', linkedin: '' },
  { name: 'Vibek Kumar Rana', role: 'Product Engineer', focus: 'Agentic workflows & platform delivery', image: '/team/vibek.jpg', linkedin: 'https://www.linkedin.com/in/vibek-kumar-rana-507463320/' },
  { name: 'Mehnaaz Shaik', role: 'Backend Engineer', focus: 'APIs, orchestration & data pipelines', image: '/team/mehnaaz.jpeg', linkedin: '' },
  { name: 'Trisha Kollabattula', role: 'Automation Architect', focus: 'Workflow automation & integrations', image: '/team/trisha.jpg', linkedin: '' },
  { name: 'Vishakha Pandole', role: 'ML Engineer', focus: 'Machine learning & model evaluation', image: '/team/vishakha.jpeg', linkedin: '' },
  { name: 'Afsheen Sultana', role: 'Full Stack Engineer', focus: 'Enterprise applications & interfaces', image: '/team/afsheen.jpeg', linkedin: '' },
]

export const values = [
  {
    title: 'Approval is part of the engineering',
    body: 'A system that cannot pass security review is not finished, however well it performs in a demo. We design for the review from the first architecture conversation.',
  },
  {
    title: 'The model is the replaceable part',
    body: 'Identity, permissions, integration, governance and evaluation outlive any model generation. We build so that swapping a model is a routing change, not a rebuild.',
  },
  {
    title: 'Least privilege, by default',
    body: 'Every agent gets the narrowest tool access that lets it do its job, every retrieval respects the permissions the document already carries, and every consequential action is logged.',
  },
  {
    title: 'Hand over what we build',
    body: 'You own the code, the infrastructure and the documentation. A dependency on us should be a choice you keep making, not one you cannot escape.',
  },
]

export const capabilities = {
  'AI & ML': ['PyTorch', 'Transformers', 'Embeddings & vector search', 'Fine-tuning & adapters', 'Evaluation harnesses'],
  'GenAI systems': ['RAG & hybrid retrieval', 'Agent orchestration', 'Structured output', 'Guardrails', 'Model routing'],
  Backend: ['Python', 'FastAPI', 'Node.js', 'PostgreSQL', 'Redis', 'Event queues'],
  Frontend: ['React', 'TypeScript', 'Design systems', 'Accessibility'],
  Cloud: ['AWS', 'Azure', 'VPC & private endpoints', 'Terraform', 'Kubernetes'],
  Security: ['OIDC / SAML SSO', 'RBAC & ABAC', 'DLP controls', 'Secrets management', 'Audit logging'],
  Edge: ['Local inference', 'Quantised models', 'MQTT', 'Constrained hardware'],
  Operations: ['Observability', 'Continuous evaluation', 'Cost attribution', 'Incident response'],
}

export const openRoles = [
  {
    title: 'Senior AI Engineer',
    type: 'Full-time · Hyderabad / Remote',
    detail: 'Retrieval systems, agent orchestration and evaluation for enterprise deployments.',
  },
  {
    title: 'Security Engineer, AI Systems',
    type: 'Full-time · Hyderabad / Remote',
    detail: 'Threat modelling, prompt-injection defence and release controls for systems that take actions.',
  },
  {
    title: 'Platform Engineer',
    type: 'Full-time · Hyderabad',
    detail: 'VPC, on-premise and air-gapped deployment automation for the secure AI control plane.',
  },
  {
    title: 'Enterprise Solutions Consultant',
    type: 'Full-time · Hyderabad / Mumbai',
    detail: 'Discovery, architecture framing and approval planning with CIO, CISO and data leaders.',
  },
]
