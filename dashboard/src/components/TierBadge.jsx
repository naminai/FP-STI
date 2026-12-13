import React from 'react';
import { CheckCircle, Warning, WarningCircle } from '@phosphor-icons/react';
import { getTierMeta } from '../utils/formatters.js';

export function TierBadge({ tier, compact = false }) {
  const meta = getTierMeta(tier);

  let Icon = CheckCircle;
  if (tier === 'Prioritas Tinggi') Icon = Warning;
  else if (tier === 'Prioritas Menengah') Icon = WarningCircle;

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      } ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      <Icon size={compact ? 12 : 14} weight="bold" aria-hidden="true" className="shrink-0" />
      <span>{tier}</span>
    </span>
  );
}
