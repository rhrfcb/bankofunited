import { Shield, CheckCircle2 } from 'lucide-react';

interface SecurityOverlayProps {
  active: boolean;
  step: number;
  steps: string[];
}

export default function SecurityOverlay({ active, step, steps }: SecurityOverlayProps) {
  if (!active) return null;

  const progress = ((step + 1) / steps.length) * 100;

  return (
    <div className="fixed inset-0 bg-[#0a1628]/95 z-[100] flex items-center justify-center">
      <div className="max-w-md w-full mx-4">
        <div className="bg-white rounded-sm p-8 text-center">
          <div className="relative w-20 h-20 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-gray-200" />
            <div
              className="absolute inset-0 rounded-full border-4 border-[#1a3a5c] border-t-transparent transition-all duration-500"
              style={{ transform: `rotate(${progress * 3.6}deg)` }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <Shield className="w-8 h-8 text-[#1a3a5c] animate-pulse" />
            </div>
          </div>

          <h3 className="font-bold text-lg text-[#0a1628] mb-2">Security Verification</h3>
          <p className="text-sm text-gray-600 mb-6 min-h-[20px]">{steps[step] || 'Completing...'}</p>

          <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
            <div
              className="bg-[#1a3a5c] h-2 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex justify-center gap-2">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                  i <= step ? 'bg-[#1a3a5c]' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>

          <p className="text-xs text-gray-400 mt-4">Please wait while we verify your transaction securely...</p>
        </div>
      </div>
    </div>
  );
}

export function SecurityCompleteBadge() {
  return (
    <div className="flex items-center gap-1.5 text-green-700 text-sm">
      <CheckCircle2 className="w-4 h-4" />
      Security Verified
    </div>
  );
}
