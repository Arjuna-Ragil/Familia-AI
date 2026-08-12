'use client';

import dynamic from 'next/dynamic';

const VrmViewer = dynamic(() => import('@/app/charlotte/components/VrmViewer'), {
  ssr: false,
});

export default function Home() {
  return <VrmViewer />;
}
