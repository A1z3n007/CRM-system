import { useMemo } from "react";

export function Skeleton({ width = "100%", height = 12, radius = 8, className = "" }) {
  return (
    <div
      className={`skeleton ${className}`}
      style={{
        width,
        height,
        borderRadius: radius,
      }}
      aria-hidden="true"
    />
  );
}

export function SkeletonTable({ rows = 6, columns = 4 }) {
  const gridTemplate = useMemo(
    () => `repeat(${columns}, minmax(0, 1fr))`,
    [columns]
  );

  return (
    <div className="skeleton-table" aria-hidden="true">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={`row-${rowIndex}`}
          className="skeleton-row"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {Array.from({ length: columns }).map((__, colIndex) => (
            <Skeleton
              key={`cell-${rowIndex}-${colIndex}`}
              height={12}
              radius={6}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
