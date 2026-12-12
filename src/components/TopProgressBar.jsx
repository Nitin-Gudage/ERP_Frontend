import React from 'react';
import { useAppSelector } from '../store/hooks';
import { selectIsHttpLoading } from '../store/slices/uiSlice';

export default function TopProgressBar() {
  const isLoading = useAppSelector(selectIsHttpLoading);
  if (!isLoading) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[60] h-0.5 bg-indigo-100 overflow-hidden pointer-events-none">
      <div className="h-full w-1/2 bg-gradient-to-r from-[#673de6] via-[#8c85ff] to-[#fc5185] animate-pulse" />
    </div>
  );
}
