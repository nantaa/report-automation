'use client';

import { GapSlot } from '@/lib/types';
import { format } from 'date-fns';
import Link from 'next/link';

interface Props {
  /** Pass gaps from the parent so the banner stays in sync after mutations. */
  gaps: GapSlot[];
}

export default function HourGapBanner({ gaps }: Props) {
  const today     = format(new Date(), 'yyyy-MM-dd');
  const startHour = gaps[0]?.hour ?? 9;
  const endHour   = (gaps[gaps.length - 1]?.hour ?? 16) + 1;

  if (gaps.length === 0) return null;

  return (
    <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-center gap-3 text-sm">
      <span className="text-amber-500 text-lg">⚠️</span>
      <span className="text-amber-800 font-medium">
        You have <strong>{gaps.length} unlogged hour{gaps.length > 1 ? 's' : ''}</strong> today.
      </span>
      <Link
        href={`/log/lagging?date=${today}&start=${String(startHour).padStart(2,'0')}&end=${String(endHour).padStart(2,'0')}`}
        className="ml-auto text-amber-700 font-semibold hover:text-amber-900 underline underline-offset-2 whitespace-nowrap"
      >
        Fill now →
      </Link>
    </div>
  );
}
