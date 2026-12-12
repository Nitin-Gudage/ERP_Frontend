import React from 'react';

export default function PageHeader({ actions }) {
  if (!actions) return null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
      {actions}
    </div>
  );
}
