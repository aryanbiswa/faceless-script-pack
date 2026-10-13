'use client';

import { useActionState, useState } from 'react';
import { connectMailbox, type ConnectState } from './actions';

/** Email + password form. The password is sent once to the server, tested, encrypted, and never shown again. */
export default function MailboxForm({ providers, replacing }: { providers: { key: string; label: string }[]; replacing: boolean }) {
  const [state, action, pending] = useActionState<ConnectState, FormData>(connectMailbox, {});
  const [provider, setProvider] = useState('gmail');

  return (
    <form action={action} className="stack" style={{ gap: 12 }} autoComplete="off">
      <div className="form-grid">
        <div>
          <label className="field" htmlFor="mb-provider">Email provider</label>
          <select id="mb-provider" name="provider" value={provider} onChange={(e) => setProvider(e.target.value)}>
            {providers.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            <option value="other">Other provider (enter server details)</option>
          </select>
        </div>
        <div>
          <label className="field" htmlFor="mb-email">Email address</label>
          <input id="mb-email" name="email" type="email" required placeholder="you@gmail.com" autoComplete="off" />
        </div>
        <div>
          <label className="field" htmlFor="mb-pass">{provider === 'gmail' ? 'Gmail app password (16 letters)' : 'Password or app password'}</label>
          <input id="mb-pass" name="password" type="password" required autoComplete="new-password" placeholder={provider === 'gmail' ? 'abcd efgh ijkl mnop' : ''} />
        </div>
      </div>

      {provider === 'other' && (
        <div className="form-grid">
          <div><label className="field">Sending server (SMTP)</label><input name="smtp_host" placeholder="smtp.example.com" /></div>
          <div><label className="field">SMTP port</label><input name="smtp_port" type="number" defaultValue={465} /></div>
          <div><label className="field">Reading server (IMAP)</label><input name="imap_host" placeholder="imap.example.com" /></div>
          <div><label className="field">IMAP port</label><input name="imap_port" type="number" defaultValue={993} /></div>
        </div>
      )}

      {provider === 'gmail' && (
        <div className="small text-2">
          Gmail needs an <b>app password</b>, not your normal password. In that Gmail account: turn on{' '}
          <a href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noreferrer">2-Step Verification</a>, then open{' '}
          <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">App passwords</a>, type <b>Daure</b>, click Create, and copy the 16 letters here.
        </div>
      )}

      {state.error && <div className="notice error">{state.error}</div>}
      {state.ok && <div className="notice ok">Connected. Daure logged in to send and read mail with it, and saved the password encrypted.</div>}

      <div className="row">
        <button type="submit" disabled={pending}>{pending ? 'Testing the login...' : replacing ? 'Test and switch to this email' : 'Test and connect'}</button>
        <span className="small muted">Daure tests the login first and only saves it if it works. The password is stored encrypted and never shown again.</span>
      </div>
    </form>
  );
}
