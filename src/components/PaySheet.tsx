import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { formatAmount } from '../lib/calculator';
import { Currency } from '../types';

interface PaySheetProps {
  open: boolean;
  onClose: () => void;
  estimatedAmount?: number;
  currency?: Currency;
  categoryName?: string;
  defaultAccountRef?: string;
}

type SheetMode = 'channels' | 'demo';

/**
 * The demo checkout imitates mobile-money and bank checkout screens. It processes nothing, but a realistic
 * checkout can make customers think a bill was paid. It is OFF unless the build sets VITE_ENABLE_DEMO_CHECKOUT=true
 * (use it only for demonstrations to ZINWA or payment providers).
 */
const DEMO_CHECKOUT_ENABLED = import.meta.env.VITE_ENABLE_DEMO_CHECKOUT === 'true';
type DemoMethod = 'ecocash' | 'onemoney' | 'zipit' | 'bank';
type DemoStep = 'select' | 'details' | 'confirm';

const DEMO_BANKS = ['CBZ Bank', 'Stanbic Bank', 'CABS', 'FBC Bank', 'EcoBank', 'Steward Bank'];

export function PaySheet({
  open,
  onClose,
  estimatedAmount,
  currency = 'USD',
  categoryName = 'Domestic',
  defaultAccountRef = '',
}: PaySheetProps) {
  const [mode, setMode] = useState<SheetMode>('channels');
  const activeMode: SheetMode = DEMO_CHECKOUT_ENABLED ? mode : 'channels';
  const [billerCode, setBillerCode] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  // Clearly labeled interactive demo preview state (no real payments, no PINs, no cards)
  const [demoMethod, setDemoMethod] = useState<DemoMethod>('ecocash');
  const [demoStep, setDemoStep] = useState<DemoStep>('select');
  const [demoAccount, setDemoAccount] = useState(defaultAccountRef);
  const [demoPhone, setDemoPhone] = useState('');
  const [demoBank, setDemoBank] = useState(DEMO_BANKS[0]);
  const [demoError, setDemoError] = useState('');
  const [demoRef, setDemoRef] = useState('');

  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setDemoStep('select');
      setDemoError('');
      if (defaultAccountRef) setDemoAccount(defaultAccountRef);
    }
  }, [open, defaultAccountRef]);

  if (!open) return null;

  const cleanCode = billerCode.replace(/\D/g, '');
  const ussdCode = `*151*2*1*1*${cleanCode || '<biller code>'}#`;

  const handleCopy = async () => {
    if (!cleanCode) {
      setCopyStatus('Enter your biller code first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(ussdCode);
      setCopyStatus('Copied. Paste it into your phone dialler.');
    } catch {
      setCopyStatus('Couldn’t copy automatically. Select the code above and copy it.');
    }
  };

  const handleSelectDemoMethod = (method: DemoMethod) => {
    setDemoMethod(method);
    setDemoError('');
    setDemoStep('details');
  };

  const handleRunDemo = () => {
    if (!demoAccount.trim()) {
      setDemoError('Enter a sample account reference (for example, DEMO-12345).');
      return;
    }
    if ((demoMethod === 'ecocash' || demoMethod === 'onemoney') && demoPhone.replace(/\D/g, '').length < 9) {
      setDemoError('Enter a sample mobile number (e.g. 0770 000 000) to preview the prompt.');
      return;
    }
    setDemoError('');
    const suffix = Math.floor(100000 + Math.random() * 900000);
    setDemoRef(`DEMO-${demoMethod.toUpperCase()}-${suffix}`);
    setDemoStep('confirm');
  };

  const methodLabel =
    demoMethod === 'ecocash'
      ? 'EcoCash'
      : demoMethod === 'onemoney'
        ? 'OneMoney'
        : demoMethod === 'zipit'
          ? 'ZIPIT'
          : 'Bank transfer';

  const displayAmount =
    estimatedAmount !== undefined ? formatAmount(estimatedAmount, currency) : formatAmount(0, currency);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#02101cb3] backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-sheet-title"
      onClick={onClose}
    >
      <div
        className="wbe-sheet-panel bg-surface text-ink w-full max-w-[560px] max-h-[92vh] overflow-y-auto rounded-t-[26px] px-5 pt-5 safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 id="pay-sheet-title" className="text-[22px] font-bold text-ink">
            Pay your actual bill
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-canvas text-ink flex items-center justify-center hover:opacity-80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode switch: Real channel steps vs Prototype demo flow */}
        {DEMO_CHECKOUT_ENABLED && (
        <div className="grid grid-cols-2 gap-1 p-1 bg-canvas border border-line rounded-full mb-3">
          <button
            type="button"
            onClick={() => setMode('channels')}
            className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              mode === 'channels'
                ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.1)]'
                : 'text-ink-muted'
            }`}
          >
            Channel steps
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('demo');
              setDemoStep('select');
              setDemoError('');
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              mode === 'demo'
                ? 'bg-surface text-ink shadow-[0_2px_8px_rgba(0,0,0,0.1)]'
                : 'text-ink-muted'
            }`}
          >
            Demo checkout preview
          </button>
        </div>
        )}

        <div className="rounded-xl bg-notice-bg text-notice-ink px-3.5 py-2.5 text-[13px] leading-relaxed flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong className="font-bold">This app does not take payments.</strong> Never enter your
            EcoCash PIN, OneMoney PIN, or card details here. Always pay the amount printed on your
            official ZINWA bill.
          </span>
        </div>

        {activeMode === 'channels' && (
          <div>
            {/* EcoCash */}
            <div className="border-[1.5px] border-line rounded-[18px] p-3.5 mt-3">
              <h3 className="text-[16px] font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal shrink-0" aria-hidden="true" />
                EcoCash
              </h3>
              <ol className="list-decimal pl-5 my-2 space-y-1 text-sm text-ink-muted">
                <li>Enter your biller code (on your bill, or ask ZINWA).</li>
                <li>Tap Dial, then follow the menu and enter your account number and the bill amount.</li>
              </ol>
              <input
                type="text"
                inputMode="numeric"
                value={billerCode}
                onChange={(e) => {
                  setBillerCode(e.target.value);
                  setCopyStatus('');
                }}
                placeholder="Biller code, e.g. 5 digits"
                aria-label="Biller code"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base font-semibold font-mono tabular-nums bg-transparent border-[1.5px] border-line rounded-[14px] text-ink"
              />
              <div className="font-mono font-bold text-[15px] bg-canvas rounded-[10px] px-3 py-2.5 break-all my-2">
                {ussdCode}
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={cleanCode ? `tel:${encodeURIComponent(ussdCode)}` : '#'}
                  aria-disabled={!cleanCode}
                  onClick={(e) => {
                    if (!cleanCode) e.preventDefault();
                  }}
                  className={`border-[1.5px] border-line rounded-[14px] px-3.5 py-2.5 text-sm font-bold text-ink no-underline transition-opacity ${
                    cleanCode ? 'opacity-100' : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  Dial now
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="border-[1.5px] border-line rounded-[14px] px-3.5 py-2.5 text-sm font-bold text-ink bg-transparent cursor-pointer"
                >
                  Copy code
                </button>
              </div>
              {copyStatus && <p className="text-xs text-ink-muted mt-2">{copyStatus}</p>}
            </div>

            {/* OneMoney */}
            <div className="border-[1.5px] border-line rounded-[18px] p-3.5 mt-3">
              <h3 className="text-[16px] font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal shrink-0" aria-hidden="true" />
                OneMoney
              </h3>
              <ol className="list-decimal pl-5 my-2 space-y-1 text-sm text-ink-muted">
                <li>
                  Dial <strong className="text-ink font-mono">*554#</strong>
                </li>
                <li>Choose ZINWA and follow the prompts.</li>
              </ol>
              <a
                href="tel:*554%23"
                className="inline-block border-[1.5px] border-line rounded-[14px] px-3.5 py-2.5 text-sm font-bold text-ink no-underline"
              >
                Dial *554#
              </a>
            </div>

            {/* CBZ Touch */}
            <div className="border-[1.5px] border-line rounded-[18px] p-3.5 mt-3">
              <h3 className="text-[16px] font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal shrink-0" aria-hidden="true" />
                CBZ Touch
              </h3>
              <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm text-ink-muted">
                <li>Open the CBZ Touch app, choose bill payments, and select ZINWA (postpaid meters).</li>
              </ol>
            </div>

            {/* Bank transfer */}
            <div className="border-[1.5px] border-line rounded-[18px] p-3.5 mt-3">
              <h3 className="text-[16px] font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal shrink-0" aria-hidden="true" />
                Bank transfer
              </h3>
              <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm text-ink-muted">
                <li>Use the bank details and reference printed on your bill.</li>
              </ol>
            </div>

            {/* Unconfirmed */}
            <div className="border-[1.5px] border-line rounded-[18px] p-3.5 mt-3 opacity-75">
              <h3 className="text-[16px] font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#98a6b5] shrink-0" aria-hidden="true" />
                ZIPIT · Visa · Mastercard
              </h3>
              <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm text-ink-muted">
                <li>Not confirmed as a direct ZINWA channel. Ask ZINWA before paying this way.</li>
              </ol>
            </div>

            <p className="text-xs text-ink-muted text-center mt-4 px-2 pb-2">
              Channel steps follow ZINWA’s published payment options and can change. Check your bill
              or ZINWA’s website if a step differs.
            </p>
          </div>
        )}

        {activeMode === 'demo' && (
          <div className="mt-3 space-y-3 pb-2">
            {demoStep === 'select' && (
              <>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Interactive prototype only — previews how mobile money and bank checkout flows
                  will feel once connected to a verified payment provider. No real transaction runs.
                </p>

                <div className="rounded-xl bg-canvas border border-line p-3.5 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="block text-xs text-ink-muted">Simulated amount ({categoryName})</span>
                    <strong className="text-xl font-bold font-mono tabular-nums text-ink">
                      {displayAmount}
                    </strong>
                  </div>
                  <span className="text-xs font-semibold text-ink-muted">Demo only</span>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      { id: 'ecocash', title: 'EcoCash', sub: 'Preview mobile prompt flow' },
                      { id: 'onemoney', title: 'OneMoney', sub: 'Preview mobile prompt flow' },
                      { id: 'zipit', title: 'ZIPIT', sub: 'Preview bank-to-bank reference flow (unconfirmed channel)' },
                      { id: 'bank', title: 'Bank transfer', sub: 'Preview deposit reference slip' },
                    ] as { id: DemoMethod; title: string; sub: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectDemoMethod(item.id)}
                      className="w-full text-left border-[1.5px] border-line hover:border-brand rounded-[16px] p-3.5 bg-surface cursor-pointer transition-colors"
                    >
                      <div className="text-[15px] font-bold text-ink">{item.title}</div>
                      <div className="text-xs text-ink-muted mt-0.5">{item.sub}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {demoStep === 'details' && (
              <div className="border-[1.5px] border-line rounded-[18px] p-4 space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setDemoStep('select');
                    setDemoError('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Choose another method
                </button>

                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-bold text-ink">{methodLabel} (Demo Preview)</h3>
                  <span className="font-mono tabular-nums text-sm font-bold text-ink">
                    {displayAmount}
                  </span>
                </div>

                <div>
                  <label htmlFor="demo-account" className="block text-xs font-semibold text-ink-muted mb-1">
                    Sample account reference (do not enter real sensitive details)
                  </label>
                  <input
                    id="demo-account"
                    type="text"
                    value={demoAccount}
                    onChange={(e) => setDemoAccount(e.target.value)}
                    placeholder="e.g. DEMO-000123"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-transparent border-[1.5px] border-line rounded-[12px] text-ink"
                  />
                </div>

                {(demoMethod === 'ecocash' || demoMethod === 'onemoney') && (
                  <div>
                    <label htmlFor="demo-phone" className="block text-xs font-semibold text-ink-muted mb-1">
                      Sample mobile number (no PIN requested)
                    </label>
                    <input
                      id="demo-phone"
                      type="tel"
                      value={demoPhone}
                      onChange={(e) => setDemoPhone(e.target.value)}
                      placeholder="e.g. 0770 000 000"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-transparent border-[1.5px] border-line rounded-[12px] text-ink"
                    />
                  </div>
                )}

                {demoMethod === 'zipit' && (
                  <div>
                    <label htmlFor="demo-bank" className="block text-xs font-semibold text-ink-muted mb-1">
                      Sending bank (demo selector)
                    </label>
                    <select
                      id="demo-bank"
                      value={demoBank}
                      onChange={(e) => setDemoBank(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-surface border-[1.5px] border-line rounded-[12px] text-ink"
                    >
                      {DEMO_BANKS.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {demoMethod === 'bank' && (
                  <p className="text-xs text-ink-muted leading-relaxed">
                    In a real payment flow, you would see the verified bank account details printed
                    on your official ZINWA bill.
                  </p>
                )}

                {demoError && <p className="text-xs font-medium text-danger">{demoError}</p>}

                <button
                  type="button"
                  onClick={handleRunDemo}
                  className="w-full min-h-[46px] rounded-[14px] text-sm font-extrabold wbe-cta cursor-pointer"
                >
                  Preview {methodLabel} step (no charge)
                </button>
              </div>
            )}

            {demoStep === 'confirm' && (
              <div className="border-[1.5px] border-line rounded-[18px] p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-ok">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-ink">Demo preview completed</h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      No real payment was sent and no money was deducted. This is a prototype
                      preview only.
                    </p>
                  </div>
                </div>

                <dl className="text-sm divide-y divide-line border-t border-b border-line">
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-ink-muted">Method previewed</dt>
                    <dd className="font-semibold text-ink">{methodLabel}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-ink-muted">Simulated amount</dt>
                    <dd className="font-mono tabular-nums font-semibold text-ink">{displayAmount}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-ink-muted">Sample account</dt>
                    <dd className="font-mono text-ink">{demoAccount}</dd>
                  </div>
                  {(demoMethod === 'ecocash' || demoMethod === 'onemoney') && (
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-ink-muted">Sample phone</dt>
                      <dd className="font-mono text-ink">{demoPhone}</dd>
                    </div>
                  )}
                  {demoMethod === 'zipit' && (
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-ink-muted">Sending bank</dt>
                      <dd className="text-ink">{demoBank}</dd>
                    </div>
                  )}
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-ink-muted">Mock reference</dt>
                    <dd className="font-mono text-xs font-bold text-ink-muted">{demoRef}</dd>
                  </div>
                </dl>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('channels')}
                    className="flex-1 min-h-[42px] rounded-[12px] text-sm font-bold text-ink border-[1.5px] border-line cursor-pointer"
                  >
                    See real channel steps
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoStep('select')}
                    className="min-h-[42px] px-4 rounded-[12px] text-sm font-bold text-ink bg-canvas cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
