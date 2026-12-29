export default function LoadingSkeleton() {
  return (
    <section
      className="skeleton-region"
      role="status"
      aria-busy="true"
      aria-labelledby="loading-heading"
    >
      <h1 id="loading-heading" className="sr-only">
        Loading today&apos;s puzzle
      </h1>
      <div className="skeleton-header" aria-hidden="true">
        <div className="skeleton-block skeleton-block--heading" />
        <div className="skeleton-block skeleton-block--button-sm" />
      </div>
      <div className="skeleton-block skeleton-block--timer" aria-hidden="true" />
      <div className="skeleton-prompt-group" aria-hidden="true">
        <div className="skeleton-block skeleton-block--prompt-line" />
        <div className="skeleton-block skeleton-block--prompt-short" />
      </div>
      <div className="skeleton-form" aria-hidden="true">
        <div className="skeleton-block skeleton-block--label" />
        <div className="skeleton-input-row">
          <div className="skeleton-block skeleton-block--input" />
          <div className="skeleton-block skeleton-block--submit" />
        </div>
      </div>
    </section>
  )
}
