"use client";

import React from 'react';
import { usePathname } from 'next/navigation';
import { PlaygroundCanvas } from './PlaygroundCanvas';
import { PlaygroundToolbar } from './PlaygroundToolbar';
import { PlaygroundButton } from './PlaygroundButton';

export const PlaygroundSystem: React.FC = () => {
  const pathname = usePathname();

  // Only show on the dashboard freelance page
  const isHomePage = pathname === '/client/marketplace';

  if (!isHomePage) {
    return null;
  }

  return (
    <>
      <PlaygroundButton />
      <PlaygroundCanvas />
      <PlaygroundToolbar />
    </>
  );
};
