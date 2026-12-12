import PageHeader from '../components/ui/PageHeader'
import { Seo } from '../lib/seo'
import { site } from '../data/site'

const privacy = [
  {
    h: 'What we collect',
    p: [
      'When you submit a form on this site we collect the details you enter — typically your name, work email, company, role, phone number and a description of what you are trying to build — together with any consent choices you tick, a timestamp, the page you submitted from, the page and link that first brought you here, and any campaign parameters in that link (for example utm_source or an ad click identifier).',
      'When you book a meeting through our scheduler we receive the booking details: your name, email, the time you chose, any answers you give on the booking form, and the meeting link.',
      'When you message our WhatsApp Business number we receive your WhatsApp number, profile name and the messages you send, and we record whether our messages to you were delivered and read.',
      'If you accept analytics cookies, Google Analytics records how pages are used (pages viewed, approximate location, device and browser). If you decline, no analytics or advertising cookies are set.',
    ],
  },
  {
    h: 'Why we collect it',
    p: [
      'To respond to your enquiry, arrange and remind you about meetings you book, prepare proposals, and keep a record of our conversation with you. Campaign information tells us which channels bring genuine enquiries so we know where to spend our effort.',
      'With your separate consent only, to tell you occasionally about relevant iNikola services.',
    ],
  },
  {
    h: 'WhatsApp messages',
    p: [
      'We message you on WhatsApp only if you give us a phone number and tick "I agree" on our form, message us first, or reply START. Those messages are about your enquiry or meeting: a receipt for your enquiry, a booking confirmation, a reminder before the meeting and a notice if it is cancelled.',
      'Promotional messages are sent only if you also tick the separate marketing box, at most occasionally, and never between evening and mid-morning India time.',
      'Reply STOP at any time and we stop all automated WhatsApp messages to your number. You can also ask us by email.',
    ],
  },
  {
    h: 'Who processes it for us',
    p: [
      'Amazon Web Services (Mumbai region) hosts this website and our enquiry database. Google Workspace and Google Sheets carry internal notifications to our team. Gupshup, a WhatsApp Business Solution Provider, and Meta (WhatsApp) deliver WhatsApp messages. Cal.com runs our meeting scheduler. Google Tag Manager, Google Analytics and, if we run advertising, Google Ads, Meta and LinkedIn measurement tags run only after you accept cookies.',
      'Each acts on our instructions to provide its service. We do not sell your details or share them with third parties for their own marketing. Access inside iNikola is limited to the people who need it to reply to you.',
    ],
  },
  {
    h: 'How long we keep it',
    p: [
      'Enquiry records are retained for as long as we have an active or reasonably foreseeable business relationship, and are removed on request. Delivery and abuse-prevention records (such as rate-limit counters) expire automatically.',
    ],
  },
  {
    h: 'Your rights',
    p: [
      `You can ask what we hold about you, ask for it to be corrected or erased, withdraw any consent you have given, or raise a grievance, including under India's Digital Personal Data Protection Act, 2023. Email ${site.email} and we will act on it.`,
    ],
  },
  {
    h: 'Client data in engagements',
    p: [
      'Data processed during a client engagement is governed by the contract, non-disclosure agreement and data processing terms for that engagement, not by this website policy. In delivery work we operate inside the client’s own infrastructure and access controls wherever the architecture allows.',
    ],
  },
  {
    id: 'cookies',
    h: 'Cookies and browser storage',
    p: [
      'Analytics and advertising cookies are off until you choose Accept on the cookie bar. You can change your choice at any time with "Cookie settings" in the footer.',
      'Without cookies, this site still uses your own browser’s storage to remember your cookie choice, the page and campaign that first brought you here (for 90 days) so an enquiry can be attributed, and a copy of an enquiry until it has been delivered so it is not lost. This stays on your device until it is sent with an enquiry you choose to submit.',
    ],
  },
]

const terms = [
  {
    h: 'About this site',
    p: [
      `This website is operated by ${site.legalName}. By using it you accept these terms.`,
    ],
  },
  {
    h: 'Information provided here',
    p: [
      'Content on this site describes our services, products and engineering approach in general terms. It is provided for information and does not constitute a contractual commitment, a warranty, or professional advice for any specific situation.',
      'Anything described in the R&D section is under development and is explicitly not available for purchase or deployment.',
    ],
  },
  {
    h: 'Engagements',
    p: [
      'Any work we undertake is governed by a separate written agreement covering scope, deliverables, fees, intellectual property, confidentiality and data processing. Nothing on this website varies or overrides those terms.',
    ],
  },
  {
    h: 'Intellectual property',
    p: [
      'The content, design and code of this website belong to us or our licensors. You may view and share it, but not reproduce it commercially without permission. Product names referenced belong to their respective owners.',
    ],
  },
  {
    h: 'External links',
    p: [
      'Where we link to third-party sites, we are not responsible for their content or their handling of your data.',
    ],
  },
  {
    h: 'Limitation of liability',
    p: [
      'To the extent permitted by law, we are not liable for loss arising from reliance on information published on this website. This does not limit liability that cannot be excluded by law.',
    ],
  },
  {
    h: 'Governing law',
    p: [
      'These terms are governed by the laws of India, and the courts of Hyderabad, Telangana have exclusive jurisdiction.',
    ],
  },
  {
    h: 'Contact',
    p: [`Questions about these terms: ${site.email}.`],
  },
]

export default function Legal({ kind }) {
  const isPrivacy = kind === 'privacy'
  const sections = isPrivacy ? privacy : terms

  return (
    <>
      <Seo />
      <PageHeader
        eyebrow="Legal"
        title={isPrivacy ? 'Privacy policy' : 'Terms of use'}
        sub={
          isPrivacy
            ? 'What we collect through this website, why, and what you can ask us to do about it.'
            : 'The terms governing use of this website.'
        }
      />

      <section className="bg-white">
        <div className="wrap py-16 md:py-24">
          <div className="mx-auto max-w-[46rem]">
            <p className="mb-12 border-b border-ink/[.09] pb-6 font-mono text-2xs uppercase tracking-[.12em] text-ink-40">
              Last updated · December 2026
            </p>
            <div className="prose-inikola">
              {sections.map((s) => (
                <div key={s.h} id={s.id}>
                  <h2>{s.h}</h2>
                  {s.p.map((para, i) => <p key={i}>{para}</p>)}
                </div>
              ))}
            </div>
            <p className="mt-12 rounded-xl border border-ink/[.09] bg-canvas p-6 text-[14px] leading-relaxed text-ink-60">
              This is a plain-language policy written for a corporate website. Have
              your own counsel review it against the regulations that apply to
              your jurisdiction and contracts before relying on it.
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
