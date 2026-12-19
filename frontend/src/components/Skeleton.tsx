type SkeletonProps = {
  className: string
}

function Skeleton({ className }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={`motion-safe:animate-pulse bg-blue-100 ${className}`}
    />
  )
}

export default Skeleton
