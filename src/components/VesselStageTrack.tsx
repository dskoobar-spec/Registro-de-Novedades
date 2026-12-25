import type { VesselStatus } from '../types/iss.ts';
import {
  VESSEL_STAGES,
  getVesselStageIndex,
  getVesselStatusColor,
} from '../utils/maritime.ts';

interface VesselStageTrackProps {
  status: VesselStatus;
  compact?: boolean;
}

export function VesselStageTrack({ status, compact = false }: VesselStageTrackProps) {
  const activeStep = getVesselStageIndex(status);
  const { bar, text } = getVesselStatusColor(status);

  return (
    <div aria-label={`Progreso de escala: ${status}`}>
      <div className="grid grid-cols-6 gap-1">
        {VESSEL_STAGES.map((stageName, idx) => {
          const stepNumber = idx + 1;
          const isReached = stepNumber <= activeStep;
          const isCurrent = stepNumber === activeStep;
          return (
            <div key={stageName} className="flex flex-col items-center">
              <div
                className={`w-full rounded-full transition-colors ${
                  compact ? 'h-1.5' : 'h-1.5'
                } ${isReached ? bar : 'bg-[#e8e8ed]'}`}
              />
              <span
                className={`mt-1.5 block w-full text-center whitespace-nowrap leading-[1.15] ${
                  compact
                    ? 'text-[8.5px] sm:text-[9px] tracking-[-0.025em]'
                    : 'text-[10.5px] tracking-[-0.015em]'
                } ${
                  isCurrent
                    ? `font-semibold ${text}`
                    : isReached
                      ? 'font-medium text-[#424245]'
                      : 'text-[#a1a1a6]'
                }`}
              >
                {stageName}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
