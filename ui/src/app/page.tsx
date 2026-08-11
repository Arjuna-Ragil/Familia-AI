'use client';

import dynamic from 'next/dynamic';

const VrmViewer = dynamic(() => import('@/components/VrmViewer'), {
  ssr: false,
});

export default function Home() {
  return <VrmViewer />;
}
