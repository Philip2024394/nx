/**
 * Shared Privacy-Policy body.
 *
 * Rendered in two surfaces (owner directive 2026-12-19):
 *   1. `/app/privacy/page.tsx` — standalone legal page, wraps this in a
 *      `<main>` shell for deep-linked / bookmarked access.
 *   2. `src/components/PersonalDestination.tsx` — in-container MenuPage
 *      destination for the burger menu, opens inside the chat-container
 *      rim without leaving the NEX app.
 *
 * Content is owner-drafted (2026-12-18). Placeholders in [brackets] are
 * deliberate — they must be completed by the operating legal entity
 * before public launch. Both render surfaces receive byte-identical
 * text, so there is a single source of truth for the Privacy policy.
 */
import React from 'react';
import Link from 'next/link';

export default function PrivacyContent() {
  return (
    <>
      <nav className="text-xs text-ink-400">
        <Link href="/" className="hover:underline">Home</Link>
        <span className="mx-1">/</span>
        <span>Privacy Policy</span>
      </nav>

      <h1 className="mt-3 text-2xl font-bold text-ink-900">NEX — Privacy Policy</h1>
      <p className="mt-1 text-xs text-ink-400">
        Effective date: <em>[not yet published]</em> · Version: pre-launch draft ·
        Data controller: <em>[insert full legal company name]</em> ·
        Contact: <em>[insert privacy contact email]</em>
      </p>

      <Section n={1} title="Introduction">
        <P>
          NEX respects the privacy of its users and aims to process personal information responsibly,
          securely and transparently. This Privacy Policy explains how NEX may collect, use, store,
          disclose and protect personal information when you use the NEX application, website and
          associated Services.
        </P>
        <P>
          It applies to personal users, business owners, shop operators, visitors and other individuals
          interacting with NEX. NEX aims to collect only information reasonably necessary to operate,
          secure, improve and provide its Services.
        </P>
      </Section>

      <Section n={2} title="Who is responsible for your information?">
        <P className="text-xs text-ink-400">
          <em>[insert full legal company name]</em><br />
          <em>[insert registered address]</em><br />
          <em>[insert privacy contact email]</em>
        </P>
        <P>
          Where NEX uses external service providers to process information on its behalf, those
          providers may act as data processors or independent controllers, depending on their role and
          applicable law.
        </P>
      </Section>

      <Section n={3} title="Information NEX may collect">
        <H3>Account and identity information</H3>
        <UL>
          <li>Name and display name.</li>
          <li>Email address.</li>
          <li>Telephone number, where provided.</li>
          <li>Account identifiers, including a NEX ID and user slug.</li>
          <li>Profile photographs and avatar selections.</li>
          <li>Account security and authentication information.</li>
        </UL>
        <H3>Visitor and session information</H3>
        <P>
          NEX creates a local visitor identity on first use so that discovery and messaging can
          function without forced registration. This identity is stored primarily in session cookies
          and in your device&apos;s local application state. Clearing cookies or application data may
          create a new visitor identity.
        </P>
        <H3>Communication information</H3>
        <UL>
          <li>Messages and associated metadata (sender, recipient, timestamps).</li>
          <li>Conversation identifiers.</li>
          <li>
            Message delivery state: <em>saved on device</em>, <em>sending</em>,
            <em> accepted by server</em>, <em>failed</em> or <em>offline</em>.
            A separate <em>delivered</em> state is reserved for a future
            transport that returns a recipient-side acknowledgement; the
            current build does not auto-promote messages into it.
            A read indicator is recorded separately when the recipient&apos;s
            client actually opens the conversation.
          </li>
          <li>Attachments and photographs, where supported by the feature. Server-side attachment uploads are currently rejected by the message endpoint; device-local attachment storage is being introduced in a separate workstream.</li>
          <li>Status updates, replies and read indicators.</li>
          <li>A short-lived session cookie (HTTP-only, signed) used only to identify your visitor or account session. This is distinct from device-local message storage, which is described separately below.</li>
          <li>Information necessary to prevent abuse and maintain service security (e.g. rate limits).</li>
        </UL>
        <H3>Business information</H3>
        <UL>
          <li>Business name and contact details.</li>
          <li>Shop information.</li>
          <li>Product listings, variant pricing, promotional offers, stock and photographs.</li>
          <li>Business documents and records.</li>
          <li>Subscription and entitlement information.</li>
        </UL>
        <H3>Technical information</H3>
        <UL>
          <li>Device and browser information.</li>
          <li>Application version.</li>
          <li>IP address and network information.</li>
          <li>Diagnostic records.</li>
          <li>Security and access logs.</li>
          <li>Error reports and performance information.</li>
        </UL>
        <H3>Payment information</H3>
        <P>
          Where paid services are offered, payment information may be processed by NEX and/or an
          external payment provider. NEX may receive payment status, transaction references,
          subscription information and billing details necessary to administer the relevant service.
          Full card details may be handled directly by the payment provider rather than stored by NEX.
        </P>
        <P className="text-xs text-ink-400">
          Current build note: no payment provider is engaged. Billing is <strong>not live</strong> in
          this build. Subscription endpoints record intent only. When a payment provider is engaged,
          this section and any linked service terms will be updated accordingly.
        </P>
      </Section>

      <Section n={4} title="How NEX uses information">
        <P>NEX may use personal information to:</P>
        <UL>
          <li>Create and manage accounts.</li>
          <li>Provide messaging and communication services.</li>
          <li>Display profiles, shops and products.</li>
          <li>Operate business services.</li>
          <li>Manage subscriptions and entitlements.</li>
          <li>Provide notifications.</li>
          <li>Maintain security, prevent abuse and enforce rate limits.</li>
          <li>Diagnose errors and improve reliability.</li>
          <li>Respond to support enquiries.</li>
          <li>Meet legal and regulatory obligations.</li>
          <li>Protect NEX, its users and its infrastructure.</li>
        </UL>
        <P>NEX will not use personal information for unrelated purposes without an appropriate lawful basis.</P>
      </Section>

      <Section n={5} title="Free services and device-local data">
        <P>
          NEX intends many free personal features to operate primarily using the user&apos;s own device
          and local storage, where those features support that architecture. Where a feature is
          genuinely device-local:
        </P>
        <UL>
          <li>Content may be stored directly on your device.</li>
          <li>NEX may not hold a permanent cloud copy of that content.</li>
          <li>You are responsible for your device&apos;s security, storage capacity and backups.</li>
          <li>Data may be lost if your device is damaged, reset, replaced or its application data is deleted.</li>
          <li>NEX may be unable to recover content that was stored only on your device.</li>
        </UL>
        <P>
          Some functionality may still involve NEX or third-party infrastructure, such as account
          authentication, service coordination, signalling, notifications, security checks or
          technical diagnostics. The exact processing arrangements depend on the feature and its
          actual technical implementation. NEX will not describe a feature as device-local where its
          actual operation requires permanent server-side storage.
        </P>
      </Section>

      <Section n={6} title="Transitional implementation and honest feature status">
        <P>
          Some NEX free personal features are currently in a transitional implementation state. You
          should read this section before relying on any statement elsewhere in this Policy that
          describes free personal content as device-local. During this transitional period:
        </P>
        <UL>
          <li>
            <strong>Every free personal message you send is currently persisted to NEX server
            storage in addition to being stored on your device.</strong> When you send a message,
            its text and metadata (sender identifier, recipient identifier, conversation identifier,
            timestamp) are written to a JSON data store on the server that hosts NEX, in cleartext,
            and remain there until the account that owns the conversation is deleted. The
            device-local store is an additional layer, not yet a replacement.
          </li>
          <li>
            Legacy messages that were written to NEX server storage before the device-local path
            existed continue to be visible to the sender on first load, so that users do not
            experience a sudden empty conversation. The device absorbs each legacy row once and
            treats it as device-owned thereafter; the server row itself is <strong>not</strong>
            deleted as part of that absorption.
          </li>
          <li>
            The user interface distinguishes between <em>saved on this device</em>, <em>sending</em>,
            <em> accepted by server</em>, <em>failed</em> and <em>offline</em> states. NEX will not
            label a message as <em>delivered</em> merely because the server returned a successful
            response; the <em>delivered</em> state is reserved for a future transport that returns a
            recipient-side acknowledgement.
          </li>
          <li>
            Attachment bytes (photos and other files) are being migrated to device-local storage.
            Until that migration completes, the message endpoint rejects attachment uploads rather
            than silently storing them server-side.
          </li>
          <li>
            NEX will not describe a feature as having a specific storage model until the running
            implementation matches that description. The transition from the current mixed
            device-plus-server model to a genuinely device-local model is a separate workstream and
            will be reflected here when it is actually completed and independently verified.
          </li>
        </UL>
      </Section>

      <Section n={7} title="Paid business services and storage">
        <P>Paid business services may use NEX-managed or third-party infrastructure to store and process business information. This may include:</P>
        <UL>
          <li>Business profile information.</li>
          <li>Product catalogues and images.</li>
          <li>Promotional material, discounts and offers.</li>
          <li>Business documents.</li>
          <li>Customer enquiries and business records, where supported by the relevant feature.</li>
        </UL>
        <P>
          Storage and usage are subject to the relevant subscription allowance and service terms.
          Business storage is not automatically an unlimited personal storage service. NEX may apply
          storage limits, retention periods, security controls and account restrictions to protect
          the stability and security of its Services.
        </P>
      </Section>

      <Section n={8} title="Translation, AI and image-processing features">
        <P>
          When you enable an optional translation or image-processing feature, the relevant content
          may be processed by NEX systems and/or third-party providers to deliver that feature.
          Translations and AI outputs are best-effort and may be inaccurate. You should not rely on
          them for legal, medical, financial or safety-critical decisions.
        </P>
        <P>
          Where third-party translation, OCR, background-removal or inpainting providers are engaged,
          they will be identified here once enabled in production.
        </P>
      </Section>

      <Section n={9} title="Sharing and disclosure">
        <P>NEX may share information where necessary with:</P>
        <UL>
          <li>Hosting and infrastructure providers.</li>
          <li>Storage and backup providers.</li>
          <li>Authentication and security providers.</li>
          <li>Payment processors.</li>
          <li>Notification and communication providers.</li>
          <li>Technical support and service providers.</li>
          <li>Professional advisers.</li>
          <li>Regulators, courts and law-enforcement authorities where legally required.</li>
        </UL>
        <P>
          NEX does not sell personal information to third parties as a general business practice.
          NEX does not give advertisers unrestricted access to private user conversations.
        </P>
        <P>
          Information may also be shared directly between users where the relevant feature is designed
          to display profiles, business listings, messages or other content to them. NEX will take
          reasonable steps to ensure that service providers are subject to appropriate confidentiality
          and security obligations where required.
        </P>
        <P className="text-xs text-ink-400">
          Current build note: the committed NEX codebase does not integrate an external hosting,
          payment, notification or email provider. Runtime data persists to a JSON data store on
          whichever host is running NEX. The operating entity may bind production infrastructure
          (for example a hosting platform, a payment processor or a transactional email provider)
          through environment configuration outside the committed codebase; where any such provider
          is engaged in production, the categories above and the relevant jurisdictions will be
          updated here.
        </P>
      </Section>

      <Section n={10} title="Third-party technology and external services">
        <P>
          NEX may rely on external providers for infrastructure, hosting, communications, security,
          artificial intelligence, payments and other technical functions. These providers may
          process information as necessary to deliver their services.
        </P>
        <P>
          NEX aims to select providers carefully and apply appropriate safeguards. However, NEX does
          not directly control every aspect of external provider infrastructure, availability,
          security or service changes. Where a provider experiences an outage, security incident or
          service discontinuation, NEX will take reasonable steps within its control to investigate,
          accommodate affected users and manage the impact. Where required by law, NEX will provide
          relevant notifications about personal data incidents.
        </P>
      </Section>

      <Section n={11} title="International data transfers">
        <P>
          Some NEX service providers or infrastructure may be located outside your country of
          residence. This may result in personal information being processed internationally. Where
          applicable, NEX will take steps required by relevant data protection law to ensure
          appropriate safeguards for international transfers.
        </P>
      </Section>

      <Section n={12} title="Data retention">
        <P>
          NEX retains information only for as long as reasonably necessary for the relevant purpose,
          subject to legal, security, operational and dispute-resolution requirements. Retention
          periods may differ depending on the type of information and service. Examples include:
        </P>
        <UL>
          <li>Account information retained while an account remains active and for a reasonable period afterwards where necessary.</li>
          <li>Business records retained according to service requirements and legal obligations.</li>
          <li>Security logs retained for appropriate security and investigation periods.</li>
          <li>Device-local content retained on the user&apos;s device until deleted or otherwise removed by the user, or lost through device damage, reset or application-data clearing.</li>
          <li>
            Free personal messages held in server-side JSON storage during the current transitional
            implementation (see section 6) are retained until the account that owns the conversation
            is deleted. Deleting an account triggers a cascade that removes the conversations owned
            by that account and the message rows attached to those conversations. Individual
            messages do not have a separate server-side delete endpoint in the current build.
          </li>
          <li>Temporary content retained according to the relevant feature&apos;s expiry and deletion rules (for example, pending contact invitations expire after a defined period).</li>
        </UL>
        <P>
          Deleting content from a device does not necessarily delete copies already held by
          recipients, other users&apos; devices, or server-side storage described above. NEX may
          retain limited information where necessary to comply with law, prevent fraud, resolve
          disputes or protect its Services.
        </P>
      </Section>

      <Section n={13} title="Security">
        <P>NEX aims to use appropriate technical and organisational safeguards to protect personal information. These may include:</P>
        <UL>
          <li>Access controls.</li>
          <li>Authentication and authorisation.</li>
          <li>Encryption where appropriate.</li>
          <li>Security monitoring.</li>
          <li>Data minimisation.</li>
          <li>Secure development practices.</li>
          <li>Provider security assessments.</li>
          <li>Incident response procedures.</li>
          <li>Per-visitor rate limits to curb automated abuse.</li>
        </UL>
        <P>
          No internet-connected service, storage system or communication method can be guaranteed
          completely secure. NEX cannot promise that unauthorised access, cyberattacks,
          vulnerabilities or data loss will never occur. Where a personal data breach triggers
          notification obligations under applicable law, NEX will take the required steps.
        </P>
      </Section>

      <Section n={14} title="Your privacy rights">
        <P>Depending on your location and applicable law, you may have rights to:</P>
        <UL>
          <li>Request access to personal information.</li>
          <li>Correct inaccurate information.</li>
          <li>Request deletion.</li>
          <li>Restrict or object to certain processing.</li>
          <li>Request a portable copy of certain information.</li>
          <li>Withdraw consent where processing is based on consent.</li>
          <li>Complain to a relevant data protection authority.</li>
        </UL>
        <P>Some rights are subject to legal exceptions and limitations.</P>
        <P className="text-xs text-ink-400">
          Requests can be submitted to: <em>[insert privacy contact email]</em>. NEX may need to
          verify your identity before acting on a request.
        </P>
      </Section>

      <Section n={15} title="Children and age requirements">
        <P>
          NEX is not intended for individuals who are below the minimum age permitted to use the
          Services under applicable law. Where required, NEX may apply age restrictions and parental
          or guardian consent requirements. If NEX becomes aware that information has been collected
          unlawfully from a child, it will take appropriate steps in accordance with applicable law.
        </P>
      </Section>

      <Section n={16} title="Cookies and similar technologies">
        <P>NEX uses a small number of cookies and similar same-origin storage mechanisms to:</P>
        <UL>
          <li>Maintain sessions and visitor identity (an HTTP-only, signed session cookie).</li>
          <li>Remember user-interface preferences (for example, auto-translate state).</li>
          <li>Support basic security checks.</li>
          <li>Analyse service performance where permitted.</li>
        </UL>
        <P>
          Where required by law, NEX will request consent before using non-essential cookies or
          similar technologies. Users may be able to control certain technologies through their
          browser or device settings.
        </P>
      </Section>

      <Section n={17} title="Device storage (IndexedDB) and local application state">
        <P>
          IndexedDB is a browser database that lives on your device. It is not a cookie and is not
          sent automatically with every request. NEX uses IndexedDB where available to support
          features that are intended to behave in a device-local way, for example the device-local
          message store described in section 6.
        </P>
        <UL>
          <li>IndexedDB data is stored on your device under the NEX origin; it is isolated per browser profile and per device.</li>
          <li>Clearing site data, uninstalling a Progressive Web App installation, using private-browsing mode, or switching to a different browser or device will remove or not share this storage.</li>
          <li>IndexedDB storage is not a backup. NEX cannot restore content that existed only in your browser&apos;s IndexedDB if that storage is cleared or lost.</li>
          <li>The current transitional implementation also persists free personal messages server-side (see section 6). The device-local IndexedDB layer is an additional layer, not yet a replacement.</li>
        </UL>
        <P>
          Separately, the server runtime maintains application state in its own data store so that
          business features (such as accounts, product catalogues and business records) can function
          server-side. Section 12 describes retention for that server-side state.
        </P>
      </Section>

      <Section n={18} title="Changes to this Privacy Policy">
        <P>
          NEX may update this Privacy Policy as its technology, services, legal obligations and
          business operations evolve. Where material changes are made, NEX will take reasonable steps
          to notify affected users. The updated version will display its effective date.
        </P>
      </Section>

      <Section n={19} title="Contact and complaints">
        <P>For privacy questions, data requests or complaints, contact:</P>
        <P className="text-xs text-ink-400">
          NEX Privacy Team<br />
          <em>[insert full legal company name]</em><br />
          <em>[insert registered address]</em><br />
          <em>[insert privacy contact email]</em>
        </P>
        <P>You may also have the right to contact the relevant data protection authority in your country.</P>
      </Section>

      <p className="mt-10 text-xs text-ink-400">
        See also: <Link className="underline hover:no-underline" href="/terms">Terms of Service</Link>
      </p>
    </>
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

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-3 text-sm font-semibold text-ink-900">{children}</h3>;
}

function P({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={className}>{children}</p>;
}

function UL({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-5 space-y-1">{children}</ul>;
}
