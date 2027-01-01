'use client';

/**
 * CityCategoryNav — small header nav that lets users jump between the
 * five category lenses on the NEX City index. Purely presentational;
 * does not read business data.
 */
import Link from 'next/link';
import type { EnvironmentCategory } from '@/lib/nex-city/types';

const ORDER: { key: EnvironmentCategory | 'all'; label: string; href: string }[] = [
  { key: 'all', label: 'All', href: '/nex-city' },
  { key: 'city_street', label: 'Streets', href: '/nex-city?category=city_street' },
  { key: 'shopping_district', label: 'Districts', href: '/nex-city?category=shopping_district' },
  { key: 'shopping_mall', label: 'Malls', href: '/nex-city?category=shopping_mall' },
  { key: 'neighbourhood', label: 'Local', href: '/nex-city?category=neighbourhood' },
  { key: 'special_district', label: 'Special', href: '/nex-city?category=special_district' },
];

export default function CityCategoryNav({
  active,
}: {
  active: EnvironmentCategory | 'all';
}) {
  return (
    <nav aria-label="City categories" className="-mx-1 overflow-x-auto pb-1">
      <ul className="flex items-center gap-1 px-1">
        {ORDER.map((item) => {
          const isActive = item.key === active;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                className={
                  'inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition ring-1 ' +
                  (isActive
                    ? 'bg-orange-400/25 text-orange-100 ring-orange-300/40'
                    : 'bg-white/5 text-white/80 ring-white/10 hover:bg-white/10')
                }
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
