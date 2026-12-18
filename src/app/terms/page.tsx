/**
 * NEX — Terms of Service
 *
 * Linked from the kebab HeaderMenu dropdown. Owner-drafted content
 * (2026-12-18) with NEX-specific protective additions that reflect
 * the actual implementation (local JSON store, no live payments, no
 * cloud email, transitional device-local messaging). Placeholder
 * fields in [brackets] are deliberate — they must be completed by
 * the operating legal entity before public launch.
 *
 * Styling idiom follows /plans: max-w container, white/backdrop-blur,
 * Tailwind utilities, no prose plugin. Server component — no client
 * interactivity required.
 */
export const metadata = {
  title: 'Terms of Service — NEX',
  description: 'Terms governing use of the NEX platform.',
};

export const dynamic = 'force-static';

export default function TermsPage() {
  return (
    <main className="min-h-screen max-w-2xl mx-auto bg-white/70 backdrop-blur-sm px-5 py-10">
      <nav className="text-xs text-ink-400">
        <a href="/" className="hover:underline">Home</a>
        <span className="mx-1">/</span>
        <span>Terms of Service</span>
      </nav>

      <h1 className="mt-3 text-2xl font-bold text-ink-900">NEX — Terms of Service</h1>
      <p className="mt-1 text-xs text-ink-400">
        Effective date: <em>[not yet published]</em> · Version: pre-launch draft ·
        Service provider: <em>[insert full legal company name]</em> ·
        Contact: <em>[insert legal contact email]</em>
      </p>

      <Section n={1} title="Introduction and acceptance">
        <P>
          Welcome to NEX. These Terms of Service (&quot;Terms&quot;) govern your access to and use of NEX,
          including its applications, websites, messaging services, business tools, shop services,
          product discovery features, communications facilities, storage facilities and any related
          services (collectively, the &quot;Services&quot;).
        </P>
        <P>
          By registering an account, accessing or using NEX, you agree to these Terms. If you do not
          agree, you must not use the Services.
        </P>
        <P>
          NEX may update these Terms from time to time. Where changes materially affect your rights or
          obligations, we will take reasonable steps to notify you. Continued use after the effective
          date of an update constitutes acceptance where permitted by applicable law.
        </P>
      </Section>

      <Section n={2} title="Nature of the NEX platform">
        <P>
          NEX provides technology that enables individuals, businesses and organisations to communicate,
          discover services, display products, manage business information and interact with other users.
        </P>
        <P>NEX is a technology service provider. Unless expressly stated otherwise:</P>
        <UL>
          <li>NEX is not the seller of products listed by independent businesses.</li>
          <li>NEX does not manufacture, inspect, guarantee or take ownership of products listed by independent sellers.</li>
          <li>NEX does not act as the agent of a seller or buyer.</li>
          <li>NEX does not guarantee that a business, customer, supplier or other user will complete a transaction.</li>
          <li>NEX does not guarantee the accuracy, quality, availability, legality or suitability of third-party products, services or representations.</li>
        </UL>
        <P>
          Users dealing with independent businesses are responsible for making their own enquiries and
          decisions. Where NEX expressly provides a paid service, its specific service description and
          applicable additional terms will also apply.
        </P>
      </Section>

      <Section n={3} title="Accounts, visitors and user responsibilities">
        <P>
          NEX offers a guest-first experience: a local visitor identity may be created automatically on
          first use so that discovery and messaging work without forced registration. A claimed NEX
          identity (a personal URL, a shop, or a business account) is an additional step that creates a
          persistent account.
        </P>
        <P>You are responsible for:</P>
        <UL>
          <li>Providing accurate registration information when you claim an identity.</li>
          <li>Maintaining the security of your login credentials and any device holding your session.</li>
          <li>Protecting access to your devices and accounts.</li>
          <li>Keeping your account information up to date.</li>
          <li>Ensuring that your use of NEX complies with applicable laws.</li>
          <li>Ensuring that content you upload or share does not infringe another person&apos;s rights.</li>
        </UL>
        <P>You must notify NEX promptly if you suspect unauthorised access to your account.</P>
        <P>
          You must not share accounts, impersonate others, bypass security measures, interfere with
          platform operations or use NEX to engage in unlawful, fraudulent, abusive or harmful activity.
        </P>
        <P>
          NEX may restrict, suspend or terminate accounts where reasonably necessary to protect users,
          the platform, its infrastructure, its commercial interests or compliance with applicable law.
        </P>
      </Section>

      <Section n={4} title="Free services and user-controlled data">
        <P>
          NEX may offer free personal services that are designed to operate primarily using the user&apos;s
          own device, local storage, internet connection and available device resources.
        </P>
        <P>Where a feature is expressly identified as device-local:</P>
        <UL>
          <li>The relevant content may be stored on the user&apos;s device rather than in permanent NEX cloud storage.</li>
          <li>The user is responsible for maintaining their device, operating system, available storage and backups.</li>
          <li>Content may be lost if the device is damaged, lost, reset, replaced or becomes inaccessible.</li>
          <li>Uninstalling the application, clearing application data or changing devices may result in loss of locally stored information.</li>
          <li>NEX does not guarantee automatic recovery or synchronisation of device-local content unless the relevant feature expressly provides it.</li>
        </UL>
        <P>
          Free services do not automatically include permanent cloud storage, cross-device
          synchronisation, guaranteed message delivery, automatic backups or unlimited data retention.
        </P>
        <P>
          Some functions may still require NEX infrastructure, including account authentication,
          security checks, service coordination, notifications, signalling, technical diagnostics or
          other operational functions. Accordingly, NEX does not represent that every aspect of a free
          service operates without any NEX infrastructure or third-party processing.
        </P>
        <P>
          The storage and processing arrangements applicable to each feature will depend on its actual
          implementation and the relevant service description.
        </P>
      </Section>

      <Section n={5} title="Transitional implementation and honest feature status">
        <P>
          NEX is under active development. Some features intended to operate device-locally may, during
          their transitional implementation, continue to transit through NEX infrastructure as a
          temporary mediator. Where this is the case:
        </P>
        <UL>
          <li>The feature&apos;s in-app description will identify its actual current behaviour.</li>
          <li>
            NEX will distinguish between &quot;saved on this device&quot;, &quot;sending&quot;,
            &quot;accepted by server&quot;, &quot;failed&quot; and &quot;offline&quot; states. A
            separate &quot;delivered&quot; label is reserved for a future transport that returns a
            recipient-side acknowledgement; the current build does not promote messages into that
            state merely because the server returned a successful response.
          </li>
          <li>
            During the transitional implementation, free personal messages continue to be persisted
            to NEX server storage in addition to any device-local copy. This is disclosed in more
            detail in the Privacy Policy. NEX will not describe a feature as fully device-local
            until its implementation is independently verified to operate without a permanent
            server copy.
          </li>
        </UL>
        <P>
          NEX expressly reserves the right to continue, modify, defer or roll back any transitional
          implementation step as technical, security, legal or operational considerations require.
        </P>
      </Section>

      <Section n={6} title="Paid business services">
        <P>
          NEX may offer paid subscriptions and business services that provide additional functionality,
          including business records, product listings, promotional tools, storage, communications and
          access to business management features.
        </P>
        <P>
          Paid subscriptions are subject to their stated plan limits, usage allowances, eligibility
          requirements and billing conditions.
        </P>
        <P>Unless expressly included in a plan:</P>
        <UL>
          <li>Paid subscriptions do not provide unlimited storage.</li>
          <li>Personal content is not automatically included in business storage allowances.</li>
          <li>Additional storage or usage may require a separate purchase.</li>
          <li>NEX may apply fair-use limits, technical restrictions and reasonable capacity controls.</li>
        </UL>
        <P>
          NEX may change subscription features, allowances and prices with appropriate notice where
          required by applicable law or the relevant subscription agreement.
        </P>
        <P className="text-xs text-ink-400">
          Current build note: billing is <strong>not live</strong>. Subscription endpoints record
          intent only; no charges are taken without separate owner approval. Payment-provider terms
          will apply once a provider is engaged, and will be published at that point.
        </P>
      </Section>

      <Section n={7} title="Data ownership and user content">
        <P>
          You retain ownership of content that you create or upload, subject to any rights belonging to
          other parties. By submitting content to NEX, you grant NEX a limited, non-exclusive, worldwide
          licence to host, store, reproduce, transmit, display and process that content only to the
          extent reasonably necessary to operate, maintain, secure and provide the Services.
        </P>
        <P>
          This licence ends when the content is deleted or your account is closed, except where
          retention is necessary for legal compliance, security, dispute resolution, legitimate
          operational purposes or other lawful grounds.
        </P>
        <P>
          You confirm that you have the necessary rights and permissions to submit your content. NEX
          does not claim ownership of users&apos; products, photographs, messages, documents or other
          submitted material.
        </P>
      </Section>

      <Section n={8} title="Prohibited activities">
        <P>You must not use NEX to:</P>
        <UL>
          <li>Conduct fraud, deception, scams or financial misconduct.</li>
          <li>Distribute unlawful, stolen, counterfeit or prohibited goods.</li>
          <li>Harass, threaten, exploit or abuse other users.</li>
          <li>Upload malicious code or attempt unauthorised access.</li>
          <li>Circumvent platform security, payment or subscription controls.</li>
          <li>Scrape, copy or extract platform data without permission.</li>
          <li>Interfere with NEX infrastructure or other users&apos; access.</li>
          <li>Publish misleading product descriptions, false discounts or fraudulent business information.</li>
          <li>Use NEX for unlawful surveillance, spam or unauthorised marketing.</li>
          <li>Remove, bypass or disable platform-level rate limits or abuse controls.</li>
          <li>Extract or republish third-party rights-protected images or marks without permission, including by using NEX image-editing tools to remove watermarks from material you do not have rights to edit.</li>
        </UL>
        <P>
          NEX reserves the right to investigate suspected violations and take proportionate action,
          including content removal, access restrictions, suspension and account termination.
        </P>
      </Section>

      <Section n={9} title="Pricing, promotions and shop content">
        <P>
          Users and businesses are responsible for ensuring that published prices, discounts,
          promotions and product descriptions are accurate and lawful. This includes accurate stock
          availability, honest condition descriptions, correct minimum-order quantities and truthful
          variant pricing.
        </P>
        <P>
          NEX may remove, suspend or restrict misleading or unsupported promotional content. A
          displayed promotion does not constitute a guarantee that the relevant product remains
          available. Unless explicitly stated, NEX does not guarantee that a displayed offer will
          remain available for any particular period.
        </P>
        <P>
          Platform availability indicators such as &quot;in stock&quot; reflect what the seller has
          declared and NEX&apos;s current rate-of-service, not a NEX-verified physical inventory count.
          Buyers should confirm availability with the seller before relying on it for time-critical
          purchases.
        </P>
      </Section>

      <Section n={10} title="User transactions and independent businesses">
        <P>
          Where users communicate or transact with independent businesses through NEX, the relevant
          parties remain responsible for their own agreements and obligations.
        </P>
        <P>Unless NEX expressly states otherwise, NEX does not:</P>
        <UL>
          <li>Hold customer funds.</li>
          <li>Guarantee payment between users.</li>
          <li>Guarantee delivery or fulfilment.</li>
          <li>Guarantee product quality or conformity.</li>
          <li>Guarantee refunds, warranties or after-sales support.</li>
          <li>Guarantee the conduct or solvency of independent sellers.</li>
        </UL>
        <P>
          Users should verify the identity, terms, pricing, delivery arrangements and reliability of
          the other party before entering a transaction. Nothing in this section removes any legal
          obligation that applies directly to NEX.
        </P>
      </Section>

      <Section n={11} title="Translation, AI and image-processing features">
        <P>
          NEX may offer optional features that use machine translation, optical character recognition,
          background removal, watermark inpainting or other image-processing technology. These features
          are provided on a best-effort basis and may produce inaccurate, incomplete or imperfect
          results.
        </P>
        <UL>
          <li>Translated content may differ from the original meaning and should not be relied upon for legal, medical, financial or safety-critical purposes.</li>
          <li>Image-processing tools must be used only on content you have the right to modify. You are responsible for respecting third-party rights, moral rights and marketplace policies.</li>
          <li>NEX may log, cache or temporarily process content necessary to deliver these features and may route content through third-party processors identified in the Privacy Policy.</li>
          <li>Enabling a translation or AI feature does not change the storage classification of your underlying content unless the feature expressly states that it does.</li>
        </UL>
      </Section>

      <Section n={12} title="Third-party services and advanced technology">
        <P>
          NEX may depend on third-party technology providers and external services, including hosting
          providers, cloud infrastructure, telecommunications networks, internet service providers,
          payment providers, security services, mapping services, artificial intelligence systems,
          notification services and other technical platforms.
        </P>
        <P>
          Although NEX aims to select reliable providers and maintain appropriate safeguards, these
          services are not necessarily owned, controlled or operated by NEX. NEX cannot guarantee the
          uninterrupted availability, performance, accuracy, security or continued operation of
          third-party services. Third-party providers may independently change, restrict, discontinue,
          update or suspend their services.
        </P>
        <P>
          Where a third-party failure or limitation affects NEX, NEX will take reasonable steps within
          its control to investigate, accommodate users and restore affected functionality. However,
          NEX is not responsible for failures caused by third parties or circumstances outside its
          reasonable control, except where applicable law does not permit such exclusion.
        </P>
      </Section>

      <Section n={13} title="Availability, maintenance and technical limitations">
        <P>
          NEX aims to provide reliable and secure Services using modern technology and appropriate
          technical safeguards. However, no software platform, communication network, storage system
          or internet service can be guaranteed to operate without interruption, vulnerability or error.
        </P>
        <P>The Services may experience:</P>
        <UL>
          <li>Scheduled or emergency maintenance.</li>
          <li>Software bugs and compatibility issues.</li>
          <li>Network interruptions and telecommunications failures.</li>
          <li>Hosting or infrastructure outages.</li>
          <li>Data synchronisation delays.</li>
          <li>Device, browser or operating system incompatibility.</li>
          <li>Security incidents or attempted cyberattacks.</li>
          <li>Temporary or permanent restrictions imposed by third-party providers.</li>
        </UL>
        <P>
          NEX may temporarily suspend or limit parts of the Services where reasonably necessary for
          maintenance, security, technical stability, legal compliance or protection of users. NEX
          will make reasonable efforts to minimise disruption, but does not guarantee uninterrupted or
          error-free availability.
        </P>
      </Section>

      <Section n={14} title="Intellectual property">
        <P>
          NEX and its licensors retain ownership of the NEX platform, software, branding, designs,
          logos, interfaces, systems and associated intellectual property. You must not copy, modify,
          distribute, reverse engineer, exploit or commercially reproduce NEX technology without prior
          written permission, except where permitted by law. Users retain ownership of their own
          content, subject to the limited licence described in these Terms.
        </P>
      </Section>

      <Section n={15} title="Suspension and termination">
        <P>NEX may suspend, restrict or terminate access where:</P>
        <UL>
          <li>These Terms are breached.</li>
          <li>An account presents a security or operational risk.</li>
          <li>Fraudulent or unlawful activity is suspected.</li>
          <li>Required subscription payments are not made.</li>
          <li>A third-party provider or legal requirement makes continued service impossible.</li>
          <li>Continued access would threaten the stability, security or integrity of NEX.</li>
        </UL>
        <P>Where reasonably possible, NEX will provide notice and an opportunity to resolve the issue.</P>
        <P>
          Users may stop using NEX and request account closure through the available account process.
          Account closure does not automatically remove content that must lawfully be retained or that
          remains stored on another user&apos;s device.
        </P>
      </Section>

      <Section n={16} title="Disclaimers and limitation of liability">
        <P>
          To the maximum extent permitted by applicable law, NEX provides the Services on an &quot;as
          available&quot; basis and does not guarantee that they will always be uninterrupted,
          error-free, compatible with every device or suitable for every user&apos;s particular purpose.
        </P>
        <P>NEX does not exclude warranties, guarantees or rights that cannot legally be excluded.</P>
        <P>
          To the maximum extent permitted by law, NEX will not be liable for indirect, incidental,
          special or consequential losses, including loss of profits, business opportunities, goodwill
          or anticipated savings.
        </P>
        <P>NEX will not be responsible for loss arising from:</P>
        <UL>
          <li>User device failure or loss.</li>
          <li>User failure to maintain backups of device-local content.</li>
          <li>Internet or telecommunications failures.</li>
          <li>Independent third-party provider failures.</li>
          <li>Unauthorised access caused by compromised user credentials or devices.</li>
          <li>User-generated content or independent business conduct.</li>
          <li>Events outside NEX&apos;s reasonable control.</li>
        </UL>
        <P>
          Nothing in these Terms excludes liability for fraud, wilful misconduct, death or personal
          injury caused by negligence, or any other liability that cannot legally be excluded. Where
          liability may lawfully be limited, it will be limited to the extent permitted by applicable
          law.
        </P>
      </Section>

      <Section n={17} title="Indemnity">
        <P>
          To the extent permitted by law, you agree to indemnify NEX against reasonable losses,
          claims, liabilities and expenses arising directly from your unlawful conduct, infringement
          of third-party rights, fraudulent activity or material breach of these Terms. This does not
          apply to losses caused by NEX&apos;s own unlawful conduct or where such an indemnity is
          prohibited by law.
        </P>
      </Section>

      <Section n={18} title="Changes to NEX">
        <P>
          NEX may develop, improve, replace, modify or discontinue features as technology, security
          requirements, commercial conditions and third-party services evolve. NEX will make
          reasonable efforts to communicate material changes where appropriate. NEX does not guarantee
          that every feature will remain available indefinitely.
        </P>
      </Section>

      <Section n={19} title="Governing law and disputes">
        <P>
          These Terms are subject to the laws of <em>[insert governing jurisdiction]</em>. Any dispute
          will be handled by the courts or dispute-resolution process having jurisdiction under
          applicable law, subject to mandatory consumer protections and other non-excludable legal
          rights.
        </P>
      </Section>

      <Section n={20} title="General provisions">
        <P>
          If any provision of these Terms is found unenforceable, the remaining provisions will
          continue to apply to the extent permitted by law. Failure to enforce a provision does not
          constitute a waiver of that provision. These Terms, together with applicable
          service-specific terms and the <a className="underline hover:no-underline" href="/privacy">NEX Privacy Policy</a>, form the
          agreement governing your use of the Services.
        </P>
      </Section>

      <Section n={21} title="Contact">
        <P>For questions, complaints or legal notices:</P>
        <P className="text-xs text-ink-400">
          NEX Legal and Support<br />
          <em>[insert legal entity name]</em><br />
          <em>[insert registered address]</em><br />
          <em>[insert legal contact email]</em><br />
          <em>[insert website]</em>
        </P>
      </Section>

      <p className="mt-10 text-xs text-ink-400">
        See also: <a className="underline hover:no-underline" href="/privacy">Privacy Policy</a>
      </p>
    </main>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-base font-semibold text-ink-900">{n}. {title}</h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-700">{children}</div>
    </section>
  );
}

function P({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={className}>{children}</p>;
}

function UL({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-5 space-y-1">{children}</ul>;
}
