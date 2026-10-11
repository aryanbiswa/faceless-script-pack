import { ContactLine, LegalPage } from '@/components/legal';

export const metadata = { title: 'Refund Policy' };

export default function RefundsPage() {
  return (
    <LegalPage title="Refund Policy">
      <h2>Free sample first</h2>
      <p>Every plan can be tried with 10 free leads before you pay, so you can judge the data quality first.</p>

      <h2>Cancelling</h2>
      <p>
        You can cancel at any time by emailing <ContactLine />. Cancellation stops the next renewal. You keep access to the portal and your delivered leads
        until the end of the period you paid for.
      </p>

      <h2>When we refund</h2>
      <ul>
        <li><strong>First month:</strong> if you are not satisfied, ask within 7 days of your first payment and we will refund it in full.</li>
        <li><strong>No delivery:</strong> if we deliver no leads during a paid month because of a problem on our side, we refund that month.</li>
        <li><strong>Duplicate or mistaken charges:</strong> always refunded in full.</li>
      </ul>

      <h2>When we don&apos;t refund</h2>
      <p>
        Apart from the cases above, we do not give partial refunds for unused days or for months in which leads were delivered. Lead volumes listed on plans
        are maximums and depend on how many qualifying businesses exist in your niches.
      </p>

      <h2>How refunds are paid</h2>
      <p>Refunds go back to the original payment method, usually within 5 to 10 business days of approval. Your bank may take longer to show the credit.</p>

      <h2>Contact</h2>
      <p>Refund requests and questions: <ContactLine />. Please include the email address on your account.</p>
    </LegalPage>
  );
}
