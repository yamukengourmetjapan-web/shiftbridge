import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PUBLIC_BRAND } from '../../config/brand'
import PageMeta from './PageMeta'

function HeroActions() {
  return (
    <div className="hero-actions">
      <Link className="button-primary" to="/login">
        Open the app
      </Link>

      <Link
        className="button-secondary"
        to="/templates/shift-handover-template"
      >
        Get the free template
      </Link>
    </div>
  )
}

export function HomePage() {
  return (
    <>
      <PageMeta
        path="/"
        title={`${PUBLIC_BRAND.name} | Digital Shift Handover & Operational Logbook`}
        description="Structured digital shift handovers, outstanding-action continuity, safety and equipment context, reporting, and multi-workspace visibility for industrial teams."
      />

      <section className="public-hero">
        <div className="public-container hero-grid">
          <div>
            <p className="public-kicker">INDUSTRIAL OPERATIONAL CONTINUITY</p>

            <h1>
              Carry the operational picture
              <span> from one shift to the next.</span>
            </h1>

            <p className="hero-lead">
              {PUBLIC_BRAND.name} connects structured handovers with open
              actions, safety and site conditions, equipment status, reporting,
              and workspace-level operational history.
            </p>

            <HeroActions />

            <p className="hero-note">
              Built for teams that need more structure than a spreadsheet
              without starting an enterprise implementation project.
            </p>
          </div>

          <aside className="continuity-card" aria-label="Operational continuity flow">
            <span className="continuity-label">SHIFT CONTINUITY</span>

            <div className="continuity-step">
              <strong>01</strong>
              <span>
                <b>Capture</b>
                <small>Operating state, priorities and critical context</small>
              </span>
            </div>

            <div className="continuity-step">
              <strong>02</strong>
              <span>
                <b>Carry forward</b>
                <small>Keep unfinished actions visible and owned</small>
              </span>
            </div>

            <div className="continuity-step">
              <strong>03</strong>
              <span>
                <b>Contextualize</b>
                <small>Safety, site and equipment conditions stay connected</small>
              </span>
            </div>

            <div className="continuity-step">
              <strong>04</strong>
              <span>
                <b>Review</b>
                <small>Searchable history and structured reporting</small>
              </span>
            </div>
          </aside>
        </div>
      </section>

      <section className="public-section">
        <div className="public-container">
          <div className="section-heading">
            <p className="public-kicker">ONE OPERATIONAL THREAD</p>
            <h2>A handover should not end when the form is submitted.</h2>
            <p>
              Critical information becomes more useful when the next action,
              current site condition and equipment state remain visible after
              the shift changes.
            </p>
          </div>

          <div className="feature-grid">
            {[
              [
                'Structured handovers',
                'Create a consistent operational record with shift, date, critical status and searchable history.',
              ],
              [
                'Outstanding actions',
                'Keep unfinished work connected to its source handover, owner and status.',
              ],
              [
                'Safety & site',
                'Preserve safety observations and site conditions alongside operational context.',
              ],
              [
                'Equipment',
                'Carry equipment condition and operating-state information between shifts.',
              ],
              [
                'Reporting',
                'Export structured operational records for review, reporting and auditability.',
              ],
              [
                'Multi-workspace',
                'Separate sites or operational workspaces while retaining organization-level control.',
              ],
            ].map(([title, text]) => (
              <article className="feature-card" key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="public-section comparison-section">
        <div className="public-container">
          <div className="section-heading">
            <p className="public-kicker">CHOOSE THE RIGHT LEVEL OF STRUCTURE</p>
            <h2>
              Chat is fast. Spreadsheets are familiar. Neither was designed
              around recurring shift accountability.
            </h2>
            <p>
              The goal is not to replace every system around operations.
              It is to give the shift transition a durable operational thread
              that the next team can understand and act on.
            </p>
          </div>

          <div className="comparison-grid">
            <article className="comparison-card">
              <span className="comparison-type">CHAT / MESSAGING</span>
              <h3>Fast for urgent conversation</h3>
              <p>
                Useful for immediate coordination, but important handover
                context can become buried in a conversation stream.
              </p>
            </article>

            <article className="comparison-card">
              <span className="comparison-type">SPREADSHEET / DOCUMENT</span>
              <h3>Familiar structured recording</h3>
              <p>
                A practical starting point, but open actions, ownership and
                cross-shift history become harder to manage as usage grows.
              </p>
            </article>

            <article className="comparison-card comparison-card-focus">
              <span className="comparison-type">
                STRUCTURED OPERATIONAL CONTINUITY
              </span>
              <h3>Handover plus what happens next</h3>
              <p>
                Keep shift records, outstanding actions, safety and site
                conditions, equipment state and reporting in one workflow.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="public-section section-muted">
        <div className="public-container split-callout">
          <div>
            <p className="public-kicker">START WITH SOMETHING USEFUL</p>
            <h2>Improve the handover before buying software.</h2>
            <p>
              Use the free handover structure and readiness assessment to find
              gaps in ownership, safety context, equipment continuity and
              searchable history.
            </p>
          </div>

          <div className="resource-links">
            <Link to="/templates/shift-handover-template">
              Free shift handover template →
            </Link>
            <Link to="/tools/shift-handover-readiness-score">
              Shift handover readiness score →
            </Link>
            <Link to="/guides/shift-handover-best-practices">
              Shift handover best-practices guide →
            </Link>

            <Link to="/guides/excel-vs-digital-shift-handover">
              Excel vs digital shift handover guide →
            </Link>

            <Link to="/industries/manufacturing">
              Manufacturing shift handover →
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

export function SoftwarePage() {
  return (
    <>
      <PageMeta
        path="/shift-handover-software"
        title={`Shift Handover Software for Industrial Operations | ${PUBLIC_BRAND.name}`}
        description="Digital shift handover software for structured handovers, outstanding actions, safety and equipment context, reporting and operational continuity."
      />

      <PageHero
        kicker="SHIFT HANDOVER SOFTWARE"
        title="Move beyond disconnected notes, spreadsheets and handover messages."
        lead="Create a structured operational record and keep unfinished work visible after the shift changes."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <h2>Built around continuity, not just data entry.</h2>

          <p>
            A handover record is only one part of the transition. Operational
            teams also need to know what remains open, who owns it, what changed
            on site, and whether equipment conditions need attention.
          </p>

          <div className="detail-list">
            <Detail
              title="Structured handover workflow"
              text="Create, edit, complete, reopen, search and filter handover records while preserving historical records."
            />
            <Detail
              title="Open-action continuity"
              text="Track dependent actions with ownership and status instead of losing unfinished work inside old handover notes."
            />
            <Detail
              title="Operational context"
              text="Keep safety/site observations and equipment conditions available alongside the handover process."
            />
            <Detail
              title="Reporting and history"
              text="Export structured records for operational review and longer-term reporting."
            />
          </div>

          <section className="buyer-section">
            <p className="public-kicker">WHAT CHANGES AFTER DIGITIZATION</p>
            <h2>Turn a handover record into an operational continuity loop.</h2>

            <div className="continuity-flow-grid">
              <div>
                <strong>1. Capture the shift state</strong>
                <p>
                  Record what changed, what is abnormal, what is critical and
                  what the incoming team needs to understand.
                </p>
              </div>

              <div>
                <strong>2. Keep unfinished work alive</strong>
                <p>
                  Open actions remain visible with ownership and status instead
                  of disappearing inside an old shift note.
                </p>
              </div>

              <div>
                <strong>3. Preserve operational context</strong>
                <p>
                  Safety, site and equipment conditions remain available beside
                  the handover instead of being split across unrelated records.
                </p>
              </div>

              <div>
                <strong>4. Review the history</strong>
                <p>
                  Search and reporting create a more useful history for
                  operational review than disconnected files and messages.
                </p>
              </div>
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">COMMON BUYER QUESTIONS</p>
            <h2>Before replacing the current handover process.</h2>

            <div className="faq-list">
              <article>
                <h3>Does digital handover replace the verbal conversation?</h3>
                <p>
                  No. A structured electronic record supports the conversation.
                  Safety guidance emphasizes two-way information exchange and
                  cross-checking, not silent form completion.
                </p>
              </article>

              <article>
                <h3>Is a shift handover the same as a shift report?</h3>
                <p>
                  Not exactly. A management report often looks backward at what
                  happened. A handover must also point forward: current state,
                  unresolved work, ownership and what the next shift needs to do.
                </p>
              </article>

              <article>
                <h3>Do we need to replace our maintenance or ERP system?</h3>
                <p>
                  No. The product is intended to manage the human operational
                  continuity around the shift transition. It should not be
                  presented as a replacement for specialist CMMS, ERP, MES or
                  process-control systems.
                </p>
              </article>

              <article>
                <h3>Is this regulatory compliance software?</h3>
                <p>
                  No. It supports structured electronic operational records.
                  Legal, regulatory and site requirements must still be assessed
                  for the applicable jurisdiction and operation.
                </p>
              </article>
            </div>
          </section>

          <div className="commercial-cta">
            <div>
              <p className="public-kicker">START SMALL</p>
              <h2>Test one real handover workflow first.</h2>
              <p>
                A practical rollout begins with one team or workspace, a clear
                handover structure and real open actions before expanding.
              </p>
            </div>

            <HeroActions />
          </div>

          <section className="resource-trail">
            <p className="public-kicker">RELATED RESOURCES</p>

            <div className="resource-trail-grid">
              <Link
                to="/templates/shift-handover-template"
                className="resource-trail-card"
              >
                <span>FREE TEMPLATE</span>
                <strong>Industrial shift handover template</strong>
                <p>
                  Start with the operating structure before adopting software.
                </p>
              </Link>

              <Link
                to="/guides/excel-vs-digital-shift-handover"
                className="resource-trail-card"
              >
                <span>BUYER GUIDE</span>
                <strong>Excel vs digital shift handover</strong>
                <p>
                  Understand when a spreadsheet is enough and when workflow
                  software becomes useful.
                </p>
              </Link>

              <Link
                to="/industries/mining"
                className="resource-trail-card"
              >
                <span>INDUSTRY</span>
                <strong>Mining shift handover workflow</strong>
                <p>
                  See safety, site, equipment and open-action continuity in a
                  mining context.
                </p>
              </Link>
            </div>
          </section>
        </div>
      </section>
    </>
  )
}

export function MiningPage() {
  return (
    <>
      <PageMeta
        path="/industries/mining"
        title={`Mining Shift Handover Software | ${PUBLIC_BRAND.name}`}
        description="Structured digital shift handovers for mining and quarry operations, including open actions, safety and site context, equipment status and reporting."
      />

      <PageHero
        kicker="MINING & QUARRY OPERATIONS"
        title="Keep critical operating context moving across mining shifts."
        lead="Support supervisor handovers with structured records for unfinished work, safety and site conditions, equipment context and action ownership."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <h2>Designed around shift-based operational reality.</h2>

          <p>
            Mining and quarry teams operate across changing crews, equipment
            states, site conditions and priorities. A useful handover should
            preserve enough context for the incoming team to understand what
            changed and what still needs attention.
          </p>

          <div className="feature-grid feature-grid-two">
            <Detail
              title="Supervisor continuity"
              text="Create a structured record of the outgoing shift instead of relying only on verbal recall."
            />
            <Detail
              title="Outstanding work"
              text="Keep unresolved operational actions visible with an owner and status."
            />
            <Detail
              title="Safety and site conditions"
              text="Record relevant observations and critical conditions in the same operational workspace."
            />
            <Detail
              title="Equipment state"
              text="Preserve equipment condition information that may matter to the next shift."
            />
          </div>

          <section className="buyer-section">
            <p className="public-kicker">SOURCE-BACKED HANDOVER PRINCIPLES</p>
            <h2>Why written structure matters in shift-based operations.</h2>

            <div className="evidence-grid">
              <article className="source-panel">
                <span className="source-label">UK HSE</span>
                <h3>Prepare, exchange information and cross-check.</h3>
                <p>
                  HSE describes effective handover as preparation by outgoing
                  personnel, information exchange between outgoing and incoming
                  personnel, and cross-checking by the incoming team.
                </p>
                <a
                  href="https://www.hse.gov.uk/humanfactors/topics/shift-handover.htm"
                  target="_blank"
                  rel="noreferrer"
                >
                  Read HSE shift-handover guidance →
                </a>
              </article>

              <article className="source-panel">
                <span className="source-label">WORKSAFE WESTERN AUSTRALIA</span>
                <h3>Written reporting has specific relevance in mining.</h3>
                <p>
                  WorkSafe WA states that when a statutory supervisor is
                  replaced by another supervisor, regulation 630 requires a
                  written report to the incoming supervisor covering workplace
                  status, ongoing tasks and identified hazards or incidents.
                </p>
                <a
                  href="https://www.worksafe.wa.gov.au/frequently-asked-questions-mines-statutory-positions-and-examinations/statutory-supervisor"
                  target="_blank"
                  rel="noreferrer"
                >
                  Read WorkSafe WA supervisor guidance →
                </a>
              </article>
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">MINING HANDOVER RECORD</p>
            <h2>Useful information should be specific enough to act on.</h2>

            <div className="handover-signal-grid">
              {[
                'Current workplace and operating state',
                'Critical or abnormal conditions',
                'Safety and site observations',
                'Equipment condition or restrictions',
                'Work still in progress',
                'Outstanding actions and ownership',
                'Relevant next-shift instructions',
                'Hazards, incidents or controls where applicable',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">✓</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <div className="evidence-note">
            <strong>Important:</strong> {PUBLIC_BRAND.name} is operational
            software, not a legal certification service. The WorkSafe example
            above is jurisdiction-specific. Regulatory and site requirements
            must be evaluated for each operation.
          </div>
        </div>
      </section>
    </>
  )
}

export function ManufacturingPage() {
  return (
    <>
      <PageMeta
        path="/industries/manufacturing"
        title={`Manufacturing Shift Handover Software | ${PUBLIC_BRAND.name}`}
        description="Digital shift handover for manufacturing teams covering production status, quality issues, equipment and maintenance context, materials, safety and carry-over actions."
      />

      <PageHero
        kicker="MANUFACTURING OPERATIONS"
        title="Carry production, quality and equipment context into the next shift."
        lead="Give incoming supervisors and operators a structured view of current production, unresolved quality issues, equipment condition, material constraints and work that still needs attention."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <h2>
            The incoming shift needs the current operating picture—not only
            yesterday's production total.
          </h2>

          <p>
            Manufacturing handover often sits between several systems and
            conversations: production records, maintenance requests, quality
            holds, material shortages, safety observations and verbal updates.
            The useful handover is the layer that explains what those conditions
            mean for the next team.
          </p>

          <section className="buyer-section">
            <p className="public-kicker">MANUFACTURING HANDOVER SIGNALS</p>

            <div className="handover-signal-grid">
              {[
                'Production target, actual output and remaining WIP',
                'Current order, SKU, batch or line priority',
                'Quality deviation, hold or nonconformance status',
                'Equipment state, fault or operating restriction',
                'Open maintenance work and next step',
                'Changeover or setup status',
                'Material shortage or production constraint',
                'Safety, permit or isolation context where relevant',
                'Outstanding actions with owner and status',
                'Incoming-shift priorities and acknowledgment',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">✓</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">PRODUCTION CONTINUITY</p>
            <h2>Connect what happened with what the next shift must do.</h2>

            <div className="continuity-flow-grid">
              <div>
                <strong>1. Production state</strong>
                <p>
                  Record the current order or product, actual versus target
                  position, WIP and immediate priorities.
                </p>
              </div>

              <div>
                <strong>2. Quality state</strong>
                <p>
                  Carry quality holds, deviations, affected material and open
                  disposition actions into the next shift.
                </p>
              </div>

              <div>
                <strong>3. Equipment state</strong>
                <p>
                  Make faults, restrictions and maintenance carry-over visible
                  without pretending the handover replaces the CMMS.
                </p>
              </div>

              <div>
                <strong>4. Constraints & actions</strong>
                <p>
                  Preserve material shortages, changeovers, safety context and
                  unresolved actions with clear ownership.
                </p>
              </div>
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">WHEN HANDOVER BECOMES FRAGMENTED</p>
            <h2>Look for information that repeatedly escapes the handover.</h2>

            <div className="comparison-grid comparison-grid-two">
              <article className="comparison-card">
                <span className="comparison-type">FRAGMENTED WORKFLOW</span>
                <h3>Production in one place, problems somewhere else.</h3>
                <p>
                  Output lives in a spreadsheet, maintenance in another
                  system, quality in email or forms, and shift priorities in
                  chat or verbal notes.
                </p>
              </article>

              <article className="comparison-card comparison-card-focus">
                <span className="comparison-type">CONTINUITY LAYER</span>
                <h3>One transition view for the incoming shift.</h3>
                <p>
                  The handover does not need to replace specialist systems. It
                  needs enough linked operational context for the next team to
                  know what changed and what still requires action.
                </p>
              </article>
            </div>
          </section>

          <section className="source-panel">
            <span className="source-label">
              INDUSTRIAL COMMUNICATION · WORKSAFE WA
            </span>

            <h3>Standardised written handover plus clarification.</h3>

            <p>
              WorkSafe WA guidance describes a standardised written shift
              handover communication log supported by verbal discussion as
              good industry practice, and notes that maintenance or abnormal
              situations carry higher miscommunication risk.
            </p>

            <a
              href="https://www.worksafe.wa.gov.au/publications/human-factors-safety-critical-communication-information-sheet"
              target="_blank"
              rel="noreferrer"
            >
              Read WorkSafe WA communication guidance →
            </a>
          </section>

          <div className="evidence-note">
            <strong>Important:</strong> {PUBLIC_BRAND.name} is operational
            software, not a quality-management, safety or regulatory
            certification service. Site procedures and applicable requirements
            remain operation-specific.
          </div>

          <section className="resource-trail">
            <p className="public-kicker">MANUFACTURING RESOURCES</p>

            <div className="resource-trail-grid">
              <Link
                to="/templates/manufacturing-shift-handover-checklist"
                className="resource-trail-card"
              >
                <span>FREE CHECKLIST</span>
                <strong>Manufacturing shift handover checklist</strong>
                <p>
                  Download a practical XLSX checklist for production, quality,
                  equipment, materials, safety and carry-over.
                </p>
              </Link>

              <Link
                to="/guides/excel-vs-digital-shift-handover"
                className="resource-trail-card"
              >
                <span>BUYER GUIDE</span>
                <strong>Excel vs digital shift handover</strong>
                <p>
                  Decide when a spreadsheet remains enough and when a live
                  workflow becomes useful.
                </p>
              </Link>

              <Link
                to="/shift-handover-software"
                className="resource-trail-card"
              >
                <span>SOFTWARE</span>
                <strong>Explore the digital workflow</strong>
                <p>
                  See how handovers connect to actions, conditions, equipment
                  state and reporting.
                </p>
              </Link>
            </div>
          </section>
        </div>
      </section>
    </>
  )
}

export function ManufacturingChecklistPage() {
  return (
    <>
      <PageMeta
        path="/templates/manufacturing-shift-handover-checklist"
        title={`Free Manufacturing Shift Handover Checklist | ${PUBLIC_BRAND.name}`}
        description="Download a free manufacturing shift handover checklist for production status, quality holds, equipment faults, maintenance, changeovers, materials, safety and open actions."
      />

      <PageHero
        kicker="FREE MANUFACTURING CHECKLIST"
        title="A shift checklist built around production continuity."
        lead="Use a manufacturing-specific handover structure for production, quality, equipment, maintenance, materials, safety and work that must carry into the next shift."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <div className="asset-download-panel">
            <div>
              <p className="public-kicker">FREE · NO EMAIL REQUIRED</p>
              <h2>Download the manufacturing checklist in Excel.</h2>
              <p>
                Use it as-is for a pilot or adapt the terminology to your plant,
                line, batch, quality and maintenance workflow.
              </p>
            </div>

            <div className="asset-download-actions">
              <a
                className="button-primary"
                href="/downloads/manufacturing-shift-handover-checklist.xlsx"
                download
              >
                Download manufacturing checklist
              </a>

              <Link
                className="text-action-link"
                to="/industries/manufacturing"
              >
                See the manufacturing workflow →
              </Link>

              <Link
                className="text-action-link"
                to="/tools/shift-handover-readiness-score"
              >
                Check your handover readiness →
              </Link>
            </div>
          </div>

          <section className="buyer-section">
            <p className="public-kicker">WHAT THE WORKBOOK COVERS</p>

            <div className="handover-signal-grid">
              {[
                'Production order / SKU and target-versus-actual position',
                'Remaining WIP and next-shift production priority',
                'Quality issue, deviation, hold or NCR reference',
                'Equipment state, faults and maintenance references',
                'Changeover, setup and material constraints',
                'Safety observations, controls, permits or isolations',
                'Carry-over actions with owner, priority and status',
                'Outgoing and incoming acknowledgment',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">✓</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">NOT A GENERIC INSPECTION FORM</p>

            <h2>The checklist is structured around the shift transition.</h2>

            <p>
              Startup checks, quality inspections, maintenance work orders and
              safety inspections may already exist elsewhere. This checklist
              focuses on the information the incoming shift needs to continue
              operations without losing unresolved context between those
              systems.
            </p>
          </section>

          <section className="resource-trail">
            <p className="public-kicker">NEXT STEPS</p>

            <div className="resource-trail-grid">
              <Link
                to="/industries/manufacturing"
                className="resource-trail-card"
              >
                <span>MANUFACTURING</span>
                <strong>Manufacturing shift handover workflow</strong>
                <p>
                  See how production, quality and equipment context fit into
                  the transition.
                </p>
              </Link>

              <Link
                to="/guides/excel-vs-digital-shift-handover"
                className="resource-trail-card"
              >
                <span>BUYER GUIDE</span>
                <strong>When is Excel still enough?</strong>
                <p>
                  Evaluate the signals that justify moving from a template to
                  a live workflow.
                </p>
              </Link>

              <Link
                to="/shift-handover-software"
                className="resource-trail-card"
              >
                <span>SOFTWARE</span>
                <strong>Explore digital shift handover</strong>
                <p>
                  Connect handovers with outstanding work, equipment state and
                  operational history.
                </p>
              </Link>
            </div>
          </section>

          <div className="evidence-note">
            General operational resource only. Adapt it to your plant's quality,
            safety, maintenance, production, sign-off and record-retention
            requirements.
          </div>
        </div>
      </section>
    </>
  )
}

const templateFields = [
  'Site / operational area',
  'Date and shift',
  'Outgoing person / team',
  'Incoming person / team',
  'Critical flag',
  'Current operational state',
  'Safety and site conditions',
  'Equipment condition',
  'Work in progress',
  'Outstanding actions',
  'Action owner / PIC',
  'Priority',
  'Next-shift instruction',
  'Permit or isolation reference where relevant',
  'Incoming acknowledgment',
  'Timestamps',
]

export function TemplatePage() {
  return (
    <>
      <PageMeta
        path="/templates/shift-handover-template"
        title={`Free Industrial Shift Handover Template | ${PUBLIC_BRAND.name}`}
        description="A practical industrial shift handover structure covering operating state, safety, equipment, outstanding actions, ownership, next-shift instructions and acknowledgment."
      />

      <PageHero
        kicker="FREE SHIFT HANDOVER TEMPLATE"
        title="Start with a handover structure that preserves unfinished work."
        lead="Use these fields to create a clearer transition between outgoing and incoming teams before moving to a digital workflow."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <div className="asset-download-panel">
            <div>
              <p className="public-kicker">FREE · NO EMAIL REQUIRED</p>
              <h2>Use the template in Excel or print a blank copy.</h2>
              <p>
                Start with the same operational structure before deciding
                whether a live digital workflow is necessary.
              </p>
            </div>

            <div className="asset-download-actions">
              <a
                className="button-primary"
                href="/downloads/industrial-shift-handover-template.xlsx"
                download
              >
                Download Excel template
              </a>

              <button
                className="button-secondary"
                type="button"
                onClick={() => window.print()}
              >
                Print / Save PDF
              </button>

              <Link
                className="text-action-link"
                to="/tools/shift-handover-readiness-score"
              >
                Check your handover readiness →
              </Link>

              <Link
                className="text-action-link"
                to="/guides/excel-vs-digital-shift-handover"
              >
                Learn when Excel stops being enough →
              </Link>
            </div>
          </div>

          <div className="print-template">
            <div className="print-template-title">
              <strong>INDUSTRIAL SHIFT HANDOVER TEMPLATE</strong>
              <span>
                Structured outgoing → incoming operational handover
              </span>
            </div>

            <div className="print-meta-grid">
              {[
                'Site / Operation',
                'Area / Department',
                'Date',
                'Shift',
                'Outgoing lead',
                'Incoming lead',
                'Handover time',
                'Critical handover?',
              ].map((field) => (
                <div key={field}>
                  <span>{field}</span>
                  <div />
                </div>
              ))}
            </div>

            <PrintSection
              title="1. Current operational state"
              rows={[
                'Current state / production / service position',
                'Important change this shift',
                'Immediate priorities for incoming shift',
              ]}
            />

            <PrintSection
              title="2. Safety & site conditions"
              rows={[
                'Condition / observation',
                'Severity / critical status',
                'Control / action / owner',
              ]}
            />

            <PrintSection
              title="3. Equipment / asset status"
              rows={[
                'Asset / equipment and operating status',
                'Condition / restriction / isolation',
                'Owner / next step / reference',
              ]}
            />

            <PrintSection
              title="4. Outstanding actions / work in progress"
              rows={[
                'Priority / action / source',
                'Owner / status',
                'Next step / due or next shift',
              ]}
            />

            <PrintSection
              title="5. Permits / isolations / special controls"
              rows={[
                'Reference / asset / area',
                'Current state / holder / restriction',
                'Next step / notes',
              ]}
            />

            <PrintSection
              title="6. Handover acknowledgment"
              rows={[
                'Outgoing lead confirmation / signature / time',
                'Incoming lead acknowledgment / signature / time',
                'Questions or clarifications',
              ]}
            />

            <p className="print-template-note">
              General operational template only. Adapt to applicable site,
              statutory, safety, permit, isolation, sign-off and retention
              requirements.
            </p>
          </div>

          <h2>Recommended handover fields</h2>

          <div className="template-grid">
            {templateFields.map((field, index) => (
              <div className="template-field" key={field}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <strong>{field}</strong>
              </div>
            ))}
          </div>

          <section className="buyer-section">
            <p className="public-kicker">HANDOVER VS SHIFT REPORT</p>
            <h2>Write for the incoming shift, not only for management.</h2>

            <div className="comparison-grid comparison-grid-two">
              <article className="comparison-card">
                <span className="comparison-type">SHIFT REPORT</span>
                <h3>Primarily records what happened.</h3>
                <p>
                  Useful for retrospective review, production results and
                  management reporting.
                </p>
              </article>

              <article className="comparison-card comparison-card-focus">
                <span className="comparison-type">SHIFT HANDOVER</span>
                <h3>Also explains what happens next.</h3>
                <p>
                  Prioritize current state, unresolved work, ownership,
                  critical context and instructions the incoming team can act on.
                </p>
              </article>
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">WHEN A TEMPLATE STOPS BEING ENOUGH</p>
            <h2>A spreadsheet is a valid starting point.</h2>
            <p>
              The case for software becomes stronger when multiple people need
              the record at the same time, unresolved items need to remain
              visible across several shifts, historical retrieval becomes
              difficult, or actions and operational context start living in
              separate systems.
            </p>

            <div className="handover-signal-grid">
              {[
                'More than one shift edits or reviews the same record',
                'Open issues repeatedly need to be copied forward',
                'Ownership is difficult to trace',
                'Past handovers take too long to find',
                'Safety or equipment context lives elsewhere',
                'Periodic reporting requires manual consolidation',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">→</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <div className="evidence-note">
            Use this structure as a starting point. Adapt fields, terminology,
            sign-off requirements and procedures to your site, jurisdiction and
            operational risk profile.
          </div>
        </div>
      </section>
    </>
  )
}

export function BestPracticesPage() {
  return (
    <>
      <PageMeta
        path="/guides/shift-handover-best-practices"
        title={`Shift Handover Best Practices for Industrial Teams | ${PUBLIC_BRAND.name}`}
        description="Practical shift handover principles for preparation, information exchange, cross-checking, unfinished-work ownership and operational continuity."
      />

      <PageHero
        kicker="SHIFT HANDOVER GUIDE"
        title="A useful handover is an exchange, not a data dump."
        lead="Structure the transition so important information is prepared, communicated, checked and carried forward."
      />

      <section className="public-section">
        <div className="public-container content-narrow article-content">
          <h2>1. Prepare before the transition</h2>
          <p>
            Update the operational record before the shift changes. Identify
            abnormal conditions, unresolved work and anything that the incoming
            team should prioritize.
          </p>

          <h2>2. Exchange the operational picture</h2>
          <p>
            The incoming team needs more than a list of events. Include the
            current state, what changed, what remains open and what should
            happen next.
          </p>

          <h2>3. Cross-check critical information</h2>
          <p>
            Important information should be confirmed rather than assumed to
            have been understood. Two-way communication helps expose gaps before
            responsibility changes hands.
          </p>

          <h2>4. Give unfinished work an owner</h2>
          <p>
            An unresolved item without ownership is easy to lose. Record the
            responsible person or role, status and next action.
          </p>

          <h2>5. Preserve safety and equipment context</h2>
          <p>
            Safety/site observations and equipment conditions can materially
            change what the next team should do. Keep that context close to the
            handover.
          </p>

          <h2>6. Make history searchable</h2>
          <p>
            A useful operational log should support later review rather than
            disappearing into inboxes or disconnected files.
          </p>

          <section className="buyer-section">
            <p className="public-kicker">FROM PRINCIPLE TO WORKFLOW</p>
            <h2>What a digital system should support.</h2>

            <div className="handover-signal-grid">
              {[
                'Preparation before the transition',
                'Written task-relevant information',
                'Two-way exchange and clarification',
                'Cross-checking by the incoming team',
                'Visibility of abnormal or high-risk conditions',
                'Ownership of unresolved work',
                'A retrievable operational history',
                'A structure designed around incoming-team information needs',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">✓</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <div className="evidence-grid">
            <div className="source-panel">
              <span className="source-label">PRIMARY REFERENCE · UK HSE</span>
              <h3>Shift handover</h3>
              <p>
                HSE guidance discusses preparation, information exchange,
                cross-checking, written and verbal communication, and
                two-way responsibility as important parts of effective
                handover.
              </p>
              <a
                href="https://www.hse.gov.uk/humanfactors/topics/shift-handover.htm"
                target="_blank"
                rel="noreferrer"
              >
                Read the official HSE guidance →
              </a>
            </div>

            <div className="source-panel">
              <span className="source-label">
                INDUSTRIAL COMMUNICATION · WORKSAFE WA
              </span>
              <h3>Safety-critical communication</h3>
              <p>
                WorkSafe WA guidance favors standardized written handover
                communication supported by verbal discussion, particularly
                when abnormal or maintenance situations increase the risk of
                miscommunication.
              </p>
              <a
                href="https://www.worksafe.wa.gov.au/publications/human-factors-safety-critical-communication-information-sheet"
                target="_blank"
                rel="noreferrer"
              >
                Read WorkSafe WA guidance →
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

const readinessQuestions = [
  {
    label: 'We prepare the handover record before responsibility changes.',
    dimension: 'Preparation',
    recommendation:
      'Prepare the operational record before the transition instead of reconstructing it after the outgoing shift leaves.',
  },
  {
    label: 'Critical information is recorded in writing.',
    dimension: 'Documentation',
    recommendation:
      'Create a durable written record for critical or abnormal information rather than relying only on memory or chat.',
  },
  {
    label: 'The incoming shift can ask questions or cross-check information.',
    dimension: 'Cross-check',
    recommendation:
      'Build an explicit clarification or cross-check step into the transition.',
  },
  {
    label: 'Outstanding work has a clear owner or PIC.',
    dimension: 'Ownership',
    recommendation:
      'Assign every unresolved item to a responsible person or operational role.',
  },
  {
    label: 'Outstanding work has a clear next action or status.',
    dimension: 'Ownership',
    recommendation:
      'Give open work a current status and an actionable next step.',
  },
  {
    label: 'Safety and site conditions are included when relevant.',
    dimension: 'Safety context',
    recommendation:
      'Keep relevant safety and site conditions inside the handover context.',
  },
  {
    label: 'Equipment condition is included when relevant.',
    dimension: 'Equipment context',
    recommendation:
      'Record equipment state, restrictions or abnormal conditions that matter to the next shift.',
  },
  {
    label: 'Past handovers are searchable or easy to retrieve.',
    dimension: 'History',
    recommendation:
      'Make previous handovers retrievable without searching across disconnected files or message threads.',
  },
  {
    label: 'Critical items are distinguishable from routine information.',
    dimension: 'Criticality',
    recommendation:
      'Use a visible critical or priority signal so urgent information cannot be buried in routine notes.',
  },
  {
    label: 'The next shift can clearly see what still requires attention.',
    dimension: 'Continuity',
    recommendation:
      'Make unresolved work and next-shift priorities visible after the handover is submitted.',
  },
]

function readinessBand(score) {
  if (score >= 80) {
    return {
      label: 'Strong continuity foundation',
      text: 'Your process already covers most of the core continuity signals in this quick assessment.',
    }
  }

  if (score >= 60) {
    return {
      label: 'Moderate continuity',
      text: 'The process has useful structure, but several gaps could still allow information or ownership to weaken between shifts.',
    }
  }

  if (score >= 40) {
    return {
      label: 'Elevated continuity risk',
      text: 'Several important handover controls are inconsistent or missing.',
    }
  }

  return {
    label: 'High continuity risk',
    text: 'The process relies on too few structured continuity controls. Start with written handover, ownership and cross-checking.',
  }
}

export function ReadinessScorePage() {
  const [answers, setAnswers] = useState(() =>
    readinessQuestions.map(() => false),
  )

  const score = useMemo(() => {
    const positive = answers.filter(Boolean).length
    return Math.round((positive / readinessQuestions.length) * 100)
  }, [answers])

  const band = readinessBand(score)

  const gaps = useMemo(
    () =>
      readinessQuestions
        .map((question, index) => ({
          ...question,
          passed: answers[index],
        }))
        .filter((question) => !question.passed),
    [answers],
  )

  const dimensionSummary = useMemo(() => {
    const dimensions = new Map()

    readinessQuestions.forEach((question, index) => {
      const existing = dimensions.get(question.dimension) || {
        total: 0,
        passed: 0,
      }

      existing.total += 1

      if (answers[index]) {
        existing.passed += 1
      }

      dimensions.set(question.dimension, existing)
    })

    return [...dimensions.entries()]
      .map(([dimension, value]) => ({
        dimension,
        score: Math.round((value.passed / value.total) * 100),
      }))
      .sort((a, b) => a.score - b.score)
  }, [answers])

  function toggle(index) {
    setAnswers((current) =>
      current.map((value, itemIndex) =>
        itemIndex === index ? !value : value,
      ),
    )
  }

  return (
    <>
      <PageMeta
        path="/tools/shift-handover-readiness-score"
        title={`Free Shift Handover Readiness Score | ${PUBLIC_BRAND.name}`}
        description="Assess ten practical shift-handover continuity controls covering written records, cross-checking, outstanding work, ownership, safety, equipment and searchable history."
      />

      <PageHero
        kicker="FREE INTERACTIVE TOOL"
        title="How resilient is your shift-handover process?"
        lead="Check ten practical continuity controls. No signup is required and your answers stay in this browser session."
      />

      <section className="public-section">
        <div className="public-container score-layout">
          <div className="score-questions">
            {readinessQuestions.map((question, index) => (
              <label className="score-question" key={question.label}>
                <input
                  type="checkbox"
                  checked={answers[index]}
                  onChange={() => toggle(index)}
                />

                <span>
                  <strong>{String(index + 1).padStart(2, '0')}</strong>

                  <span className="score-question-copy">
                    <b>{question.dimension}</b>
                    {question.label}
                  </span>
                </span>
              </label>
            ))}
          </div>

          <aside className="score-result">
            <span className="public-kicker">YOUR SCORE</span>
            <strong className="score-number">{score}/100</strong>
            <h2>{band.label}</h2>
            <p>{band.text}</p>

            <div className="readiness-dimensions">
              <strong>Dimension snapshot</strong>

              {dimensionSummary.map((item) => (
                <div className="readiness-dimension" key={item.dimension}>
                  <span>{item.dimension}</span>
                  <b>{item.score}%</b>
                </div>
              ))}
            </div>

            {gaps.length > 0 ? (
              <div className="readiness-gaps">
                <strong>Highest-value improvements</strong>

                {gaps.slice(0, 3).map((gap) => (
                  <article key={`${gap.dimension}-${gap.label}`}>
                    <span>{gap.dimension}</span>
                    <p>{gap.recommendation}</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="readiness-gaps readiness-gaps-success">
                <strong>All ten controls selected</strong>
                <p>
                  Use the result as a starting point for periodic review rather
                  than assuming the process cannot degrade over time.
                </p>
              </div>
            )}

            <Link
              className="button-primary button-block"
              to="/templates/shift-handover-template"
            >
              Use the free template
            </Link>

            <Link
              className="text-action-link readiness-software-link"
              to="/shift-handover-software"
            >
              Explore digital shift handover software →
            </Link>

            <small>
              This diagnostic is an educational workflow assessment. It is not
              a safety audit, legal opinion or regulatory compliance
              certification.
            </small>
          </aside>
        </div>
      </section>
    </>
  )
}

export function ExcelVsDigitalPage() {
  return (
    <>
      <PageMeta
        path="/guides/excel-vs-digital-shift-handover"
        title={`Excel vs Digital Shift Handover Software | ${PUBLIC_BRAND.name}`}
        description="Compare Excel shift handover templates with live digital handover software, including when spreadsheets are enough and when operational continuity needs more structure."
      />

      <PageHero
        kicker="EXCEL VS DIGITAL SHIFT HANDOVER"
        title="Excel is often the right place to start. It is not always the right place to stay."
        lead="Compare the strengths of a static handover template with a live operational workflow before introducing more software than your team actually needs."
      />

      <section className="public-section">
        <div className="public-container content-narrow article-content">
          <h2>When Excel is enough</h2>

          <p>
            A spreadsheet can be a practical handover system when the team is
            small, the workflow is simple, only a few people need simultaneous
            access, and unresolved work can still be managed reliably without
            additional coordination.
          </p>

          <div className="handover-signal-grid">
            {[
              'One team or a small number of regular users',
              'Simple handover fields and predictable operating conditions',
              'Low volume of unresolved actions',
              'Historical retrieval is still easy',
              'Manual ownership tracking is reliable',
              'Reporting does not require repeated consolidation',
            ].map((signal) => (
              <div className="handover-signal" key={signal}>
                <span aria-hidden="true">✓</span>
                <strong>{signal}</strong>
              </div>
            ))}
          </div>

          <section className="buyer-section">
            <p className="public-kicker">WHERE SPREADSHEETS BEGIN TO STRAIN</p>

            <h2>
              The problem is usually not the spreadsheet itself. It is the
              workflow growing around it.
            </h2>

            <p>
              As operations scale, teams often add chat messages, copied-forward
              rows, separate task lists, photo folders and manual reporting
              around the original template. At that point, the handover record
              may still exist, but operational continuity is distributed across
              several places.
            </p>

            <div className="comparison-grid comparison-grid-two">
              <article className="comparison-card">
                <span className="comparison-type">EXCEL / STATIC TEMPLATE</span>
                <h3>Strong for simple structured capture.</h3>
                <p>
                  Familiar, portable and easy to customize. A good first step
                  when the main requirement is creating a consistent written
                  handover.
                </p>
              </article>

              <article className="comparison-card comparison-card-focus">
                <span className="comparison-type">DIGITAL WORKFLOW</span>
                <h3>Stronger when continuity extends beyond the form.</h3>
                <p>
                  Useful when unresolved actions, ownership, operational
                  context, search, workspace separation and reporting must
                  survive across repeated shift transitions.
                </p>
              </article>
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">SEVEN MIGRATION SIGNALS</p>

            <h2>Signs that a live workflow may be worth evaluating.</h2>

            <div className="handover-signal-grid">
              {[
                'Open items are manually copied from one shift to another',
                'Multiple versions of the handover file exist',
                'Teams ask whether an issue was seen or acknowledged',
                'Action ownership is difficult to reconstruct later',
                'Safety or equipment context lives in separate files',
                'Historical handovers take too long to retrieve',
                'Reporting repeatedly requires manual consolidation',
              ].map((signal) => (
                <div className="handover-signal" key={signal}>
                  <span aria-hidden="true">→</span>
                  <strong>{signal}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="buyer-section">
            <p className="public-kicker">A PRACTICAL MIGRATION PATH</p>

            <h2>You do not need to digitize everything at once.</h2>

            <div className="continuity-flow-grid">
              <div>
                <strong>1. Standardize the template</strong>
                <p>
                  Agree on the minimum operational information the incoming
                  shift actually needs.
                </p>
              </div>

              <div>
                <strong>2. Test it in real shifts</strong>
                <p>
                  Find fields that are consistently useful and remove fields
                  that only create administrative noise.
                </p>
              </div>

              <div>
                <strong>3. Identify continuity gaps</strong>
                <p>
                  Look for lost actions, unclear ownership, poor retrieval or
                  context that repeatedly moves outside the handover.
                </p>
              </div>

              <div>
                <strong>4. Digitize the recurring workflow</strong>
                <p>
                  Move to software when the operational process—not the desire
                  for new technology—justifies it.
                </p>
              </div>
            </div>
          </section>

          <section className="resource-trail">
            <p className="public-kicker">CHOOSE YOUR NEXT STEP</p>

            <h2>Start with the level of structure you need today.</h2>

            <div className="resource-trail-grid">
              <Link
                to="/templates/shift-handover-template"
                className="resource-trail-card"
              >
                <span>FREE TEMPLATE</span>
                <strong>Download the industrial shift handover template</strong>
                <p>
                  Start in Excel or print the structured blank handover form.
                </p>
              </Link>

              <Link
                to="/tools/shift-handover-readiness-score"
                className="resource-trail-card"
              >
                <span>FREE ASSESSMENT</span>
                <strong>Check your shift handover readiness</strong>
                <p>
                  Identify documentation, ownership, safety, equipment and
                  continuity gaps.
                </p>
              </Link>

              <Link
                to="/shift-handover-software"
                className="resource-trail-card"
              >
                <span>DIGITAL WORKFLOW</span>
                <strong>Explore shift handover software</strong>
                <p>
                  See how the handover connects with outstanding work and
                  operational history.
                </p>
              </Link>
            </div>
          </section>
        </div>
      </section>
    </>
  )
}

export function SecurityPage() {
  return (
    <>
      <PageMeta
        path="/security"
        title={`Security & Access Controls | ${PUBLIC_BRAND.name}`}
        description="Learn about tenant isolation, role-based access, authenticated invitation acceptance, viewer read-only controls and workspace separation."
      />

      <PageHero
        kicker="SECURITY & ACCESS"
        title="Operational records should stay inside the right organization and workspace."
        lead="The application foundation uses authenticated access, tenant boundaries, role-aware permissions and protected database operations."
      />

      <section className="public-section">
        <div className="public-container content-narrow">
          <div className="detail-list">
            <Detail
              title="Tenant isolation"
              text="Organization-bound data access is enforced through the application and database security model."
            />
            <Detail
              title="Workspace isolation"
              text="Operational records are scoped to the active workspace rather than mixed across sites."
            />
            <Detail
              title="Role-based access"
              text="Owner, Admin, Member and Viewer roles provide different authority levels."
            />
            <Detail
              title="Viewer read-only protection"
              text="Viewer access supports operational visibility while blocking protected writes."
            />
            <Detail
              title="Secure invitation acceptance"
              text="Invitation acceptance is authenticated and bound to the invited email address."
            />
          </div>

          <div className="evidence-note">
            This page describes current product controls. It does not represent
            an external security certification.
          </div>
        </div>
      </section>
    </>
  )
}

export function AboutPage() {
  return (
    <>
      <PageMeta
        path="/about"
        title={`About ${PUBLIC_BRAND.name} | Operational Continuity Software`}
        description={`Learn why ${PUBLIC_BRAND.name} is being built: clearer, more structured industrial shift transitions without enterprise implementation complexity.`}
      />

      <PageHero
        kicker="ABOUT"
        title="Operational continuity without enterprise implementation weight."
        lead="The product is being built around a simple idea: the incoming shift should be able to understand what changed, what matters and what still needs to happen."
      />

      <section className="public-section">
        <div className="public-container content-narrow article-content">
          <h2>The problem</h2>
          <p>
            Shift transitions often spread operational context across verbal
            updates, messages, documents, spreadsheets and separate task lists.
            That fragmentation makes unfinished work harder to carry forward.
          </p>

          <h2>The product direction</h2>
          <p>
            {PUBLIC_BRAND.name} connects the handover record with outstanding
            actions, safety/site context, equipment status, reporting and
            multi-workspace history.
          </p>

          <h2>The adoption philosophy</h2>
          <p>
            The goal is not to imitate the complexity of large industrial
            operations suites. The goal is to provide enough structure for
            operational accountability while remaining practical for teams that
            need to start quickly.
          </p>
        </div>
      </section>
    </>
  )
}

export function NotFoundPage() {
  return (
    <>
      <PageMeta
        title={`Page not found | ${PUBLIC_BRAND.name}`}
        description="The requested page could not be found."
        robots="noindex,nofollow"
      />

      <section className="public-section not-found">
        <div className="public-container content-narrow">
          <p className="public-kicker">404</p>
          <h1>That page does not exist.</h1>
          <p>Return to the product homepage or explore the free resources.</p>
          <Link className="button-primary" to="/">
            Return home
          </Link>
        </div>
      </section>
    </>
  )
}

function PageHero({ kicker, title, lead }) {
  return (
    <section className="page-hero">
      <div className="public-container content-narrow">
        <p className="public-kicker">{kicker}</p>
        <h1>{title}</h1>
        <p>{lead}</p>
      </div>
    </section>
  )
}

function PrintSection({ title, rows }) {
  return (
    <section className="print-template-section">
      <h3>{title}</h3>

      {rows.map((row) => (
        <div className="print-template-row" key={row}>
          <span>{row}</span>
          <div />
        </div>
      ))}
    </section>
  )
}

function Detail({ title, text }) {
  return (
    <article className="detail-item">
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  )
}