import React from 'react';

function Line({ className = '' }: { className?: string }) {
  return <span className={`skeleton-line ${className}`} aria-hidden="true" />;
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`skeleton-card ${className}`} aria-hidden="true">{children}</div>;
}

export function ParentHomeSkeleton() {
  return (
    <main className="parent-skeleton" aria-busy="true" aria-live="polite" aria-label="Loading your SKIDS space" role="status">
      <div className="skeleton-greeting"><Line className="skeleton-kicker" /><Line className="skeleton-title" /></div>
      <Card className="skeleton-report"><Line className="skeleton-heading" /><Line /><Line className="skeleton-short" /></Card>
      <div className="skeleton-grid">
        <Card><Line className="skeleton-heading" /><Line /><Line className="skeleton-short" /></Card>
        <Card><Line className="skeleton-heading" /><Line /><Line className="skeleton-short" /></Card>
      </div>
      <Card className="skeleton-tall"><Line className="skeleton-heading" /><Line /><Line /><Line className="skeleton-short" /></Card>
    </main>
  );
}
