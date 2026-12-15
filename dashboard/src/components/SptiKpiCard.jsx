import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from '@phosphor-icons/react';
import { getDataStatusMeta } from '../utils/sptiFormatters.js';

export function DataStatusBadge({ status, compact = false }) {
  const key = String(status || '').toUpperCase();
  if (key !== 'FORECAST' && key !== 'SYNTHETIC') {
    return null;
  }
  const meta = getDataStatusMeta(key);
  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1 rounded border font-semibold tracking-wide uppercase whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dotColor }}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

export function SptiKpiCard({
  label,
  value,
  subValue,
  deltaLabel,
  deltaDirection = 'neutral',
  dataStatus = 'ACTUAL',
  variant = 'primary',
  accentColor = '#315B91',
}) {
  const isCompact = variant === 'compact';

  const deltaStyle =
    deltaDirection === 'up'
      ? 'text-[#15978C] bg-[#ECFDF5] border-[#A7F3D0]'
      : deltaDirection === 'down'
      ? 'text-[#C65353] bg-[#FEF2F2] border-[#FECACA]'
      : 'text-[#475569] bg-[#F1F5F9] border-[#E2E8F0]';

  const DeltaIcon =
    deltaDirection === 'up'
      ? ArrowUpRight
      : deltaDirection === 'down'
      ? ArrowDownRight
      : Minus;

  return (
    <div
      className={`spti-card flex flex-col justify-between transition-colors ${
        isCompact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span
          className={`font-medium text-[#475569] leading-snug ${
            isCompact ? 'text-xs' : 'text-[13px]'
          }`}
        >
          {label}
        </span>
        <DataStatusBadge status={dataStatus} compact />
      </div>

      <div
        className={`font-bold tracking-tight tabular-nums leading-tight ${
          isCompact ? 'text-lg sm:text-xl' : 'text-[26px] sm:text-[30px]'
        }`}
        style={{ color: accentColor || '#172B46' }}
      >
        {value}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 min-h-[20px]">
        {subValue ? (
          <span className="text-xs text-[#475569] tabular-nums leading-snug">
            {subValue}
          </span>
        ) : (
          <span />
        )}

        {deltaLabel && (
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[11px] font-semibold tabular-nums ${deltaStyle}`}
          >
            <DeltaIcon size={12} weight="bold" aria-hidden="true" />
            <span>{deltaLabel}</span>
          </span>
        )}
      </div>
    </div>
  );
}
