import { X } from 'lucide-react';
import { createDefaultTariffSchedule } from '../data/defaultTariffs';
import { formatAmount, getBandRangeLabel } from '../lib/calculator';

interface ReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReferenceModal({ open, onClose }: ReferenceModalProps) {
  if (!open) return null;

  const published = createDefaultTariffSchedule();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reference-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[88vh] bg-surface rounded-t-2xl sm:rounded-xl border border-line flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-line">
          <div>
            <h2 id="reference-modal-title" className="text-lg font-bold text-ink">
              Published 1 June 2023 Tariff Reference
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
              Independent reference only — not confirmed current December 2026 rates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tariff reference"
            className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-8">
          <p className="text-sm text-ink-muted leading-relaxed">
            All standard water rates are in USD per cubic metre (m³). Raw water rates are in USD
            per million litres (ML). This independent assistant does not access ZINWA customer
            accounts, does not accept payments, and leaves unverified fixed charges or levies
            disabled by default.
          </p>

          <section>
            <h3 className="text-sm font-semibold text-ink mb-3">
              Standard Water Tariff Bands (USD per m³)
            </h3>
            <div className="divide-y divide-line border-t border-b border-line">
              {published.standardCategories.map((category) => {
                let cursor = 0;
                return (
                  <div key={category.id} className="py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                      <span className="text-sm font-semibold text-ink">{category.name}</span>
                      <span className="text-xs text-ink-subtle">{category.description}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5 text-xs">
                      {category.bands.map((band, index) => {
                        const label = getBandRangeLabel(
                          cursor,
                          band.blockSize,
                          index,
                          category.bands.length
                        );
                        if (band.blockSize !== null) cursor += band.blockSize;
                        return (
                          <div
                            key={band.id}
                            className="flex items-center justify-between gap-2 py-0.5 text-ink-muted"
                          >
                            <span>{label}</span>
                            <span className="font-mono tabular-nums font-medium text-ink">
                              {formatAmount(band.rateUsd, 'USD')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-ink mb-3">
              Raw Water Rates (USD per Million Litres)
            </h3>
            <div className="overflow-x-auto border-t border-b border-line">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs font-medium text-ink-subtle">
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 text-right">Rate (USD / ML)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {published.rawWaterCategories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="py-2.5 pr-4 text-ink">{cat.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-medium text-ink">
                        {formatAmount(cat.rateUsdPerMl, 'USD')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="px-5 sm:px-6 py-3.5 border-t border-line bg-surface-subtle flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-white bg-brand hover:bg-brand-hover rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
