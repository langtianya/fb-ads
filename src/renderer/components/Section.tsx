import type { ReactNode } from 'react';

export function Section({
  title,
  headerAction,
  children
}: {
  title: string;
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="form-section">
      {headerAction ? (
        <div className="form-section-heading">
          <h2>{title}</h2>
          {headerAction}
        </div>
      ) : <h2>{title}</h2>}
      <div className="section-body">{children}</div>
    </section>
  );
}
