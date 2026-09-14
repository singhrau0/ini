/**
 * Permission-aware retrieval, drawn.
 *
 * Two people ask the identical question of the identical corpus and get
 * different answers, because retrieval filters by the permissions each
 * document already carries. This is the single hardest thing to convey in
 * prose and the single easiest to show, so it is worth a diagram.
 *
 * Inline SVG: no library, no network request, and present in the prerendered
 * HTML for crawlers and no-JS visitors.
 */

const TILE_W = 46
const TILE_H = 58
const GAP = 8
const STRIP_X = 210

/** One document in the corpus: readable, or locked for this user. */
function DocTile({ i, y, allowed }) {
  const x = STRIP_X + i * (TILE_W + GAP)
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={TILE_W}
        height={TILE_H}
        rx="5"
        fill={allowed ? '#FFFFFF' : '#F2F3F5'}
        stroke={allowed ? 'rgba(27,59,232,.45)' : 'rgba(11,12,14,.12)'}
        strokeWidth="1.2"
        strokeDasharray={allowed ? undefined : '4 3'}
      />
      {allowed ? (
        [0, 1, 2].map((r) => (
          <line
            key={r}
            x1={x + 10}
            y1={y + 18 + r * 11}
            x2={x + TILE_W - 10 - (r === 2 ? 10 : 0)}
            y2={y + 18 + r * 11}
            stroke="rgba(27,59,232,.35)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ))
      ) : (
        <g transform={`translate(${x + TILE_W / 2 - 6}, ${y + TILE_H / 2 - 8})`}>
          <rect x="0" y="6" width="12" height="9" rx="2" fill="#9BA0A6" />
          <path d="M 2.5 6 V 3.8 A 3.5 3.5 0 0 1 9.5 3.8 V 6" fill="none" stroke="#9BA0A6" strokeWidth="1.6" />
        </g>
      )}
    </g>
  )
}

function Lane({ y, name, role, allowedSet, count, answer, tone }) {
  const total = 8
  const stripEnd = STRIP_X + total * (TILE_W + GAP) - GAP
  const accent = tone === 'accent' ? '#1B3BE8' : '#0B0C0E'

  return (
    <g>
      {/* Person */}
      <rect x="20" y={y - 4} width="162" height={TILE_H + 8} rx="9" fill="#FFFFFF" stroke="rgba(11,12,14,.14)" strokeWidth="1.2" />
      <circle cx="46" cy={y + 29} r="13" fill={tone === 'accent' ? '#E4E8FE' : '#F2F3F5'} />
      <path
        d={`M 39 ${y + 34} a 7 7 0 0 1 14 0`}
        fill={accent}
        opacity=".55"
      />
      <circle cx="46" cy={y + 24} r="4.6" fill={accent} opacity=".55" />
      <text x="68" y={y + 25} fill="#0B0C0E" fontSize="12.5" fontWeight="500" letterSpacing="-.015em">{name}</text>
      <text x="68" y={y + 41} fill="#65696F" fontSize="10.5">{role}</text>

      {/* Documents */}
      {Array.from({ length: total }, (_, i) => (
        <DocTile key={i} i={i} y={y} allowed={allowedSet.includes(i)} />
      ))}

      <text
        x={STRIP_X}
        y={y + TILE_H + 20}
        fill={tone === 'accent' ? '#1B3BE8' : '#9BA0A6'}
        fontSize="10"
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        letterSpacing=".1em"
      >
        {count}
      </text>

      {/* Answer */}
      <rect x={stripEnd + 34} y={y - 4} width="268" height={TILE_H + 8} rx="9" fill="#0B0C0E" />
      <text x={stripEnd + 50} y={y + 19} fill="#FFFFFF" fontSize="11.5" fontWeight="500" letterSpacing="-.01em">
        Answer
      </text>
      {answer.map((line, i) => (
        <text key={line} x={stripEnd + 50} y={y + 36 + i * 14} fill="rgba(255,255,255,.55)" fontSize="10.5">
          {line}
        </text>
      ))}
    </g>
  )
}

export default function PermissionGraphic({ className = '' }) {
  const stripEnd = STRIP_X + 8 * (TILE_W + GAP) - GAP

  return (
    <figure className={className}>
      <div className="overflow-x-auto rounded-2xl border border-ink/[.09] bg-white p-5 md:p-8">
        <svg
          viewBox="0 0 1000 330"
          className="h-auto w-full min-w-[44rem]"
          role="img"
          aria-labelledby="perm-title perm-desc"
        >
          <title id="perm-title">Permission-aware retrieval</title>
          <desc id="perm-desc">
            Two colleagues ask the same question of the same eight documents. The analyst can
            retrieve four of them and the answer cites the credit policy and product note. The
            head of credit can retrieve all eight, and the answer additionally cites the board
            exposure memo. Retrieval inherits the permissions each document already carries, so
            neither person can reach a document they could not already open.
          </desc>

          {/* Shared question */}
          <text x="20" y="26" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            THE SAME QUESTION
          </text>
          <text x="20" y="48" fill="#0B0C0E" fontSize="14" fontWeight="500" letterSpacing="-.02em">
            “What is our exposure limit on unsecured lending?”
          </text>

          <text x={STRIP_X} y="86" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            THE SAME EIGHT DOCUMENTS
          </text>
          <text x={stripEnd + 34} y="86" fill="#9BA0A6" fontSize="10" fontFamily="'JetBrains Mono', ui-monospace, monospace" letterSpacing=".14em">
            DIFFERENT ANSWER
          </text>

          <Lane
            y={104}
            name="Priya"
            role="Credit analyst"
            allowedSet={[0, 1, 3, 6]}
            count="4 OF 8 RETRIEVABLE"
            answer={['Cites the public credit policy', 'and the product note.']}
          />

          <Lane
            y={222}
            name="Arun"
            role="Head of credit"
            allowedSet={[0, 1, 2, 3, 4, 5, 6, 7]}
            count="8 OF 8 RETRIEVABLE"
            answer={['Also cites the board exposure memo,', 'which Priya cannot open.']}
            tone="accent"
          />
        </svg>
      </div>
      <figcaption className="mt-4 text-[13px] leading-relaxed text-ink-40">
        No permission cache to drift out of sync: retrieval reads the access
        control the source system already enforces, at query time.
      </figcaption>
    </figure>
  )
}
