import { SiteFooter, SiteHeader, contactEmail } from './site';

export const EFFECTIVE_DATE = 'October 12, 2026';

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="container">
        <article className="legal">
          <h1>{title}</h1>
          <p className="muted">Effective {EFFECTIVE_DATE}</p>
          {children}
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

export function ContactLine() {
  const email = contactEmail();
  return email ? <a href={`mailto:${email}`}>{email}</a> : <>the email address listed on our website</>;
}
