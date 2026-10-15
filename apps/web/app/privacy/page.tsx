import { ContactLine, LegalPage } from '@/components/legal';
import { BRAND } from '@/lib/brand';

export const metadata = { title: 'Privacy Policy' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what personal information {BRAND} (operated by Aryan Biswa, Guwahati, Assam, India) collects, why, and the choices you have. It covers two
        groups: our customers and visitors, and the businesses that appear in our lead data.
      </p>

      <h2>1. Customers and website visitors</h2>
      <p>We collect:</p>
      <ul>
        <li><strong>Account details:</strong> your email address, name and company, and the niches you choose.</li>
        <li><strong>Sample requests:</strong> the email address and niche you enter in the free sample form.</li>
        <li><strong>Billing records:</strong> plan, payment status and amounts. Payments are processed by Paddle.com, our Merchant of Record, which handles your card details and billing address under its own privacy policy. Card details never reach us.</li>
        <li><strong>Usage and logs:</strong> basic server logs such as IP address, browser type and pages requested, kept for security and debugging. To stop abuse of our public forms we store a one-way, salted hash of your IP address, never the address itself.</li>
      </ul>
      <p>
        We use this information to provide the Service, send your lead lists and login links, handle billing, answer support requests and keep the Service
        secure. Our legal bases are performance of our contract with you and our legitimate interest in running and protecting the Service.
      </p>

      <h2>2. Businesses in our lead data</h2>
      <p>
        Our lead lists describe businesses, not consumers. Records are built from public sources: Meta&apos;s Ad Library and the public pages of each business&apos;s
        website. A record may include the business name, website, ad details, technology detected on the site, and contact details the business published,
        such as a support email or social media account. Where a published contact identifies a person, we process it on the basis of legitimate interest in
        business-to-business communication.
      </p>
      <p>
        If your business appears in our data and you want it removed, use the form at <a href="/remove">daure.in/remove</a> or email <ContactLine /> with
        your website address. The record is deleted at once, and your domain is kept on a do-not-collect list (only the domain, so we can honor the
        request in future scans). Customers are required by our terms to honor opt-outs.
      </p>
      <p>
        We never collect information from logged-in or private areas, never buy personal data, and do not knowingly collect information about
        consumers. Lead data is used only for business-to-business outreach.
      </p>

      <h2>3. Cookies</h2>
      <p>We use only the cookies needed to keep you logged in. We do not use advertising or analytics cookies.</p>

      <h2>4. Service providers</h2>
      <p>We share data only with providers that help us run the Service, under their own data protection terms:</p>
      <ul>
        <li>Supabase: database and login</li>
        <li>Vercel: website hosting</li>
        <li>Apify: running our data collection jobs</li>
        <li>Resend: sending email</li>
        <li>Paddle.com: payments, invoices and sales tax, as our Merchant of Record</li>
        <li>An AI text provider (Google or Anthropic), only when generating opening lines from business data</li>
      </ul>
      <p>We do not sell personal information.</p>

      <h2>5. International transfers</h2>
      <p>Our providers store data in the United States and other countries. Where required, transfers rely on the providers&apos; standard contractual clauses.</p>

      <h2>6. Retention</h2>
      <ul>
        <li>Account and billing records: for as long as you are a customer, then up to 8 years where tax law requires.</li>
        <li>Sample requests: 12 months.</li>
        <li>Lead records: until they become outdated or a removal request is received.</li>
        <li>Server logs: up to 90 days.</li>
      </ul>

      <h2>7. Your rights</h2>
      <p>
        Depending on where you live, including under India&apos;s Digital Personal Data Protection Act, the GDPR or US state laws such as the CCPA, you may have
        the right to access, correct, delete or export your personal information, and to object to or restrict certain processing. To make a request, email{' '}
        <ContactLine />. We respond within 30 days. You may also complain to your local data protection authority.
      </p>
      <p>
        <strong>Do not sell or share my personal information:</strong> California residents and others can opt out of their information appearing in
        our lead data at <a href="/remove">daure.in/remove</a>. We will not treat you differently for using any of these rights.
      </p>

      <h2>8. Security</h2>
      <p>
        Data is encrypted in transit and at rest, access is limited by role, and database rules separate customers so each one sees only their own
        leads. Stored mailbox passwords are encrypted. Login uses one-time email links, so there are no passwords to steal. If we ever learn of a breach
        that affects your personal information, we will tell you and the relevant authorities as the law requires.
      </p>

      <h2>9. Children</h2>
      <p>The Service is for businesses and is not directed at anyone under 18.</p>

      <h2>10. Changes</h2>
      <p>If we change this policy in a material way, we will update the date above and email active customers.</p>

      <h2>11. Contact</h2>
      <p>Privacy questions and requests: <ContactLine />.</p>
    </LegalPage>
  );
}
