import { ContactLine, LegalPage } from '@/components/legal';
import { BRAND } from '@/lib/brand';
import RemoveForm from './remove-form';

export const metadata = { title: 'Remove your business', description: `Ask ${BRAND} to delete your business from its data and never collect it again.` };

export default function RemovePage() {
  return (
    <LegalPage title="Remove your business from our data">
      <p>
        {BRAND} lists Shopify stores that are running Meta ads, using public information such as the Meta Ad Library and the store&apos;s own public pages.
        If your business is in our data and you would rather it wasn&apos;t, enter your website below.
      </p>
      <p>This also works as a request to not sell or share your information, under the CCPA and similar laws. You don&apos;t need an account.</p>
      <div className="card" style={{ padding: 20, margin: '20px 0' }}>
        <RemoveForm />
      </div>
      <h2>What happens</h2>
      <ul>
        <li>Your business is deleted straight away from our lead lists and from every customer&apos;s portal on our side.</li>
        <li>Your domain goes on our do-not-collect list, so future scans skip it.</li>
        <li>If you give an email address at your own domain, we send you a confirmation.</li>
      </ul>
      <p>
        Leads a customer had already downloaded before your request are outside our control, but our terms require customers to honor opt-outs.
        For any other privacy request, email <ContactLine />.
      </p>
    </LegalPage>
  );
}
