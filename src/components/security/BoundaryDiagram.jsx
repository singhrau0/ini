/**
 * The data-boundary diagram.
 *
 * Inline SVG on purpose: it scales cleanly, costs no network request, needs no
 * library, and — because scripts/postbuild.mjs prerenders it — is present for
 * crawlers and for visitors without JavaScript.
 *
 * It exists to answer the first question a CISO asks, visually: what stays
 * inside our boundary, what crosses it, and what is stopped at the edge.
 */

const Box = ({ x, y, w, h, title, lines = [], tone = 'default' }) => {
  /* Coerce: JSX string props would make `x + 16` concatenate, not add. */
  const X = Number(x)
  const Y = Number(y)
  const tones = {
    default: { fill: '#FFFFFF', stroke: 'rgba(11,12,14,.14)', title: '#0B0C0E', body: '#65696F' },
    accent: { fill: '#F1F3FF', stroke: 'rgba(27,59,232,.35)', title: '#1B3BE8', body: '#5670F2' },
    ink: { fill: '#0B0C0E', stroke: 'rgba(11,12,14,.9)', title: '#FFFFFF', body: 'rgba(255,255,255,.55)' },
    muted: { fill: '#F2F3F5', stroke: 'rgba(11,12,14,.12)', title: '#65696F', body: '#9BA0A6' },
  }[tone]

  return (
    <g>
      <rect x={X} y={Y} width={w} height={h} rx="10" fill={tones.fill} stroke={tones.stroke} strokeWidth="1.25" />
      <text x={X + 16} y={Y + 26} fill={tones.title} fontSize="13.5" fontWeight="500" letterSpacing="-.02em">
        {title}
      </text>
      {lines.map((l, i) => (
        <text key={l} x={X + 16} y={Y + 46 + i * 16} fill={tones.body} fontSize="11" letterSpacing=".01em">
          {l}
        </text>
      ))}
    </g>
  )
}

/** Arrow between two points, with an optional label above it. */
const Flow = ({ x1, y1, x2, y2, label, dashed = false, tone = 'default' }) => {
  /* Same coercion reason as Box: these are used in arithmetic below. */
  const [X1, Y1, X2] = [Number(x1), Number(y1), Number(x2)]
  const color = tone === 'accent' ? '#1B3BE8' : 'rgba(11,12,14,.28)'
  return (
    <g>
      <line
        x1={X1}
        y1={Y1}
        x2={X2 - 9}
        y2={Number(y2)}
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={dashed ? '5 4' : undefined}
        markerEnd={tone === 'accent' ? 'url(#arrow-accent)' : 'url(#arrow)'}
      />
      {label && (
        <text
          x={(X1 + X2) / 2}
          y={Y1 - 9}
          fill={tone === 'accent' ? '#1B3BE8' : '#9BA0A6'}
          fontSize="10"
          textAnchor="middle"
          fontFamily="'JetBrains Mono', ui-monospace, monospace"
          letterSpacing=".08em"
        >
          {label}
        </text>
      )}
    </g>
  )
}

export default function BoundaryDiagram({ className = '' }) {
  return (
    <figure className={className}>
      <div className="overflow-x-auto rounded-2xl border border-ink/[.09] bg-white p-5 md:p-8">
        <svg
          viewBox="0 0 1060 470"
          className="h-auto w-full min-w-[42rem]"
          role="img"
          aria-labelledby="boundary-title boundary-desc"
        >
          <title id="boundary-title">iNikola enterprise AI data boundary</title>
          <desc id="boundary-desc">
            A signed-in employee's request passes through your identity provider into your
            approved boundary, where a policy gateway applies DLP and routing, permission-aware
            retrieval reads only what that user may already open, and a private model generates
            the answer. Every step writes to an immutable audit log. Egress to public AI tools is
            blocked at the boundary edge.
          </desc>

          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9" fill="none" stroke="rgba(11,12,14,.28)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
            <marker id="arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9" fill="none" stroke="#1B3BE8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          </defs>

          {/* ---------------------------------------------- Outside: people */}
          <text x="24" y="30" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            YOUR PEOPLE
          </text>
          <Box x="24" y="168" w="150" h="80" title="Employee" lines={['Signed in via your IdP', 'Groups already assigned']} />
          <Box x="24" y="264" w="150" h="62" title="SSO · MFA" lines={['OIDC / SAML']} tone="muted" />

          <Flow x1="180" y1="200" x2="232" y2="200" tone="accent" />

          {/* -------------------------------------------- Approved boundary */}
          <rect
            x="232" y="48" width="646" height="392" rx="16"
            fill="rgba(27,59,232,.025)" stroke="#1B3BE8" strokeWidth="1.4" strokeDasharray="7 5"
          />
          <text x="252" y="76" fill="#1B3BE8" fontSize="10.5" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            YOUR APPROVED BOUNDARY
          </text>
          <text x="252" y="94" fill="#9BA0A6" fontSize="10.5">
            VPC · private cloud · on-premise · air-gapped
          </text>

          <Box
            x="252" y="118" w="182" h="104"
            title="Policy gateway"
            lines={['Data classification', 'DLP on prompts', 'Model routing rules']}
            tone="accent"
          />

          <Flow x1="440" y1="170" x2="482" y2="170" />

          <Box
            x="482" y="118" w="182" h="104"
            title="Permission-aware RAG"
            lines={['Inherits source ACLs', 'Cannot return a document', 'the asker could not open']}
          />

          <Flow x1="670" y1="170" x2="712" y2="170" />

          <Box
            x="712" y="118" w="148" h="104"
            title="Your systems"
            lines={['SharePoint · files', 'Databases · tickets', 'SOPs · code']}
            tone="muted"
          />

          <Box
            x="482" y="248" w="182" h="86"
            title="Private model"
            lines={['Local SLM, open-weight or', 'VPC-hosted inference']}
            tone="ink"
          />

          {/* retrieval feeds the model, model returns through the gateway */}
          <Flow x1="573" y1="228" x2="573" y2="244" />
          <path d="M 482 291 L 350 291 L 350 230" fill="none" stroke="rgba(11,12,14,.28)" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="358" y="283" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".08em">
            RESPONSE · DLP
          </text>

          {/* Audit rail */}
          <rect x="252" y="356" width="608" height="62" rx="10" fill="#0B0C0E" />
          <text x="270" y="381" fill="#FFFFFF" fontSize="13" fontWeight="500" letterSpacing="-.02em">
            Immutable audit log
          </text>
          <text x="270" y="400" fill="rgba(255,255,255,.5)" fontSize="11">
            Who asked · which model · which documents · what came back
          </text>
          {[330, 480, 630, 780].map((x) => (
            <line key={x} x1={x} y1="342" x2={x} y2="352" stroke="rgba(11,12,14,.22)" strokeWidth="1.4" strokeDasharray="3 3" />
          ))}

          {/* ------------------------------------ Outside: blocked egress */}
          <text x="906" y="30" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            OUTSIDE
          </text>
          <Box x="906" y="140" w="132" h="86" title="Public AI tools" lines={['Unapproved for', 'this data class']} tone="muted" />

          <line x1="878" y1="183" x2="900" y2="183" stroke="#B7791F" strokeWidth="1.5" strokeDasharray="5 4" />
          <g>
            <circle cx="889" cy="183" r="11" fill="#FFFFFF" stroke="#B7791F" strokeWidth="1.4" />
            <path d="M 885 179 L 893 187 M 893 179 L 885 187" stroke="#B7791F" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <text x="972" y="250" fill="#B7791F" fontSize="10" textAnchor="middle" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".08em">
            EGRESS BLOCKED
          </text>
        </svg>
      </div>
      <figcaption className="mt-4 text-[13px] leading-relaxed text-ink-40">
        The same shape applies in every deployment mode. What changes is where the
        boundary is drawn — an approved API, your VPC, your own hardware, or a
        disconnected network.
      </figcaption>
    </figure>
  )
}
