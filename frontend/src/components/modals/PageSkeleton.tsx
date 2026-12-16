import React from 'react';

export const PageSkeleton: React.FC = () => (
  <div className="flex flex-col gap-xl animate-pulse" aria-label="Загрузка данных">
    {/* KPI row skeleton */}
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-md lg:gap-lg">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="bg-surface-card border border-border-subtle rounded-xl p-lg flex flex-col gap-md"
        >
          <div className="flex items-center justify-between">
            <div className="h-3 w-24 rounded-md bg-surface-muted" />
            <div className="h-5 w-12 rounded-full bg-border-subtle/70" />
          </div>
          <div className="h-7 w-20 rounded-md bg-border-subtle/70" />
          <div className="h-3 w-28 rounded-md bg-surface-muted" />
        </div>
      ))}
    </div>

    {/* Content list skeleton */}
    <div className="bg-surface-card border border-border-subtle rounded-xl p-xl flex flex-col gap-md">
      <div className="flex items-center justify-between">
        <div className="h-5 w-48 rounded-md bg-border-subtle/70" />
        <div className="h-4 w-28 rounded-md bg-surface-muted" />
      </div>
      {[1, 2, 3].map((row) => (
        <div
          key={row}
          className="p-md rounded-xl bg-background-canvas border border-border-subtle flex items-center justify-between gap-md"
        >
          <div className="flex items-center gap-md flex-1">
            <div className="w-8 h-8 rounded-lg bg-border-subtle/70 shrink-0" />
            <div className="flex flex-col gap-xs flex-1 max-w-[300px]">
              <div className="h-3.5 w-3/4 rounded-md bg-border-subtle/70" />
              <div className="h-2.5 w-full rounded-md bg-surface-muted" />
            </div>
          </div>
          <div className="hidden sm:block h-2 w-36 rounded-full bg-surface-muted" />
          <div className="h-8 w-24 rounded-lg bg-border-subtle/70 shrink-0" />
        </div>
      ))}
    </div>
  </div>
);
