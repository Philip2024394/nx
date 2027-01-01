import type { Metadata } from 'next';
import { PrototypeApp } from './_components/PrototypeApp';

export const metadata: Metadata = {
  title: 'NEX City · Prototype street',
  description:
    'Interactive 3D prototype of a NEX City shopping street. All eight shopfronts are demonstration businesses for visual evaluation only.',
  robots: { index: false, follow: false },
};

export default function NexCityPrototypePage() {
  return <PrototypeApp />;
}
