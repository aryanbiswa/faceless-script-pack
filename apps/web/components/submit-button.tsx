'use client';

import { useFormStatus } from 'react-dom';

/** Submit button that disables itself and shows a pending label while its server action runs. */
export default function SubmitButton({ children, pending, className, title }: { children: React.ReactNode; pending: string; className?: string; title?: string }) {
  const { pending: isPending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={isPending} aria-busy={isPending} title={title}>
      {isPending ? pending : children}
    </button>
  );
}
