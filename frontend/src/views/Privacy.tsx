// Privacy Policy. Placeholders marked [CONFIRM] must be replaced before public launch.
// This draft reflects what Voxorix actually does today; it is not legal advice.

const LAST_UPDATED = '2027-01-01';

export function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-slate-200 sm:px-6 sm:py-16">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-signal">Legal</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
        Privacy Policy
      </h1>
      <p className="mt-2 text-xs text-slate-500">Last updated: {LAST_UPDATED}</p>

      <section className="prose prose-invert mt-8 max-w-none text-sm leading-relaxed text-slate-300">
        <h2 className="mt-8 text-lg font-semibold text-white">1. Who we are</h2>
        <p>
          Voxorix is operated by <strong>[CONFIRM: registered legal entity name]</strong>, a company
          incorporated in <strong>[CONFIRM: country and city]</strong>, with its registered address
          at <strong>[CONFIRM: registered address]</strong>. In this policy, &quot;we&quot;, &quot;us&quot; and &quot;Voxorix&quot;
          all mean that entity. For privacy questions, contact <a href="mailto:[CONFIRM: privacy contact email]" className="underline">[CONFIRM: privacy contact email]</a>.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-white">2. The data we collect</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Account data:</strong> email, name, hashed password, email-verification timestamps.</li>
          <li><strong>Session data:</strong> the role, track, difficulty and settings of each practice session you run.</li>
          <li><strong>Interview content:</strong> transcripts of your spoken answers, delivery metrics (words per minute, filler words, pauses), and the scores and coaching feedback generated for each answer.</li>
          <li><strong>Uploaded context:</strong> resumes, job descriptions or pitch notes you upload to tailor questions. We extract the text and discard the file after extraction.</li>
          <li><strong>Billing data:</strong> if you subscribe, Stripe stores your payment details on our behalf. We store the Stripe customer and subscription identifiers, your plan and renewal date; we do not store card numbers.</li>
          <li><strong>Technical data:</strong> standard server logs (IP address, user agent, request path, timestamp) and error reports.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold text-white">3. Why we use it</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>To run interviews: generate questions, score answers and return coaching.</li>
          <li>To keep your history in your account so you can review past sessions.</li>
          <li>To take payment and manage your subscription (lawful basis: contract).</li>
          <li>To send transactional email such as verification, password reset and magic links (lawful basis: contract / legitimate interests).</li>
          <li>To secure the service, prevent abuse and fix bugs (lawful basis: legitimate interests).</li>
          <li>To comply with legal obligations such as tax, accounting and law-enforcement requests.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold text-white">4. Who we share it with</h2>
        <p>
          We use a small number of trusted service providers to run Voxorix. Each one is bound by a
          data-processing agreement and receives only the data it needs for its task. We share your
          data with the following categories of recipient:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Cloud hosting and database providers</strong> — host the application and store your account, sessions and evaluations.</li>
          <li><strong>Transactional email provider</strong> — sends verification, password-reset and magic-link emails on our behalf.</li>
          <li>
            <strong>Payment provider — Stripe</strong> — handles payment and subscription data on our behalf. Stripe acts as a separate data controller for payment details; its privacy policy is at{' '}
            <a href="https://stripe.com/privacy" className="underline" target="_blank" rel="noreferrer">stripe.com/privacy</a>.
          </li>
          <li><strong>AI model providers</strong> — receive the text of your answers and generated prompts to run the live scoring, coaching and voice generation. They are contractually barred from using your content to train their own models.</li>
          <li><strong>Error-monitoring provider</strong> — receives error messages and stack traces to help us fix bugs. We configure it not to collect personal information (<code>send_default_pii=False</code>).</li>
          <li><strong>Competent authorities</strong> — where we are legally required to share data with them.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold text-white">5. Where data is stored</h2>
        <p>
          Our primary database and application servers are hosted in <strong>[CONFIRM: region, e.g. &quot;Frankfurt (EU)&quot;]</strong>. If a service provider transfers data outside the UK/EEA, it does so under Standard Contractual Clauses or an equivalent transfer mechanism. Transcripts sent to our AI model providers for live scoring are processed in their data centres under their terms.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-white">6. How long we keep it</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Account, sessions and evaluations: for as long as your account exists.</li>
          <li>Transactional email logs: 30 days.</li>
          <li>Billing records: 6 years after the end of the subscription, to meet UK accounting rules.</li>
          <li>Error reports: 30 days.</li>
          <li>When you delete your account, we delete your account record, sessions and evaluations immediately. Billing records are retained for the statutory period above, with your identifiers minimised.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold text-white">7. Your rights</h2>
        <p>
          Under UK GDPR you have the right to access, correct, export and erase your data, to object to or restrict processing, and to lodge a complaint with the Information Commissioner&apos;s Office (<a href="https://ico.org.uk" className="underline" target="_blank" rel="noreferrer">ico.org.uk</a>).
        </p>
        <p>
          You can export your data or delete your account from the <a href="/settings" className="underline">Settings page</a>, without contacting us. Those requests are free and are handled immediately.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-white">8. Cookies</h2>
        <p>
          Voxorix stores a small number of items on your device. None of them track you across other websites.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><code>voxorix_auth_token_v1</code> — your signed-in session token.</li>
          <li><code>voxorix_theme_v1</code> — light or dark mode.</li>
          <li><code>voxorix_cookie_notice_v1</code> — remembers that you&apos;ve seen our cookie notice.</li>
          <li>Short-lived memory used by the browser&apos;s own speech and audio players.</li>
        </ul>
        <p>
          We do not use third-party advertising cookies. Stripe sets its own cookies on the checkout page, under their privacy policy.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-white">9. Children</h2>
        <p>
          Voxorix is a professional tool for adults. It is not designed for or offered to people under 16.
        </p>

        <h2 className="mt-8 text-lg font-semibold text-white">10. Changes to this policy</h2>
        <p>
          If we make a material change we will post the new version here and update the date at the top. Material changes that affect you directly will also be emailed to the address on your account.
        </p>
      </section>
    </main>
  );
}
