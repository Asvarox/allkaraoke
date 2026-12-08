import { LayoutGroup, motion } from 'motion/react';

import { Icon } from '~/modules/elements/akui/icon';
import { cn } from '~/utils/cn';

export interface WizardStepEntry {
  id: number;
  label: string;
}

interface Props {
  completedSteps: WizardStepEntry[];
  activeStep: WizardStepEntry;
  /** Rows kept (invisibly) for the steps still to come, so the checklist doesn't grow and push what's below it */
  upcomingStepsCount?: number;
}

const transition = { duration: 0.4, ease: 'easeOut' as const };
const COMPLETED_ROW_CLASSES = 'text-success flex items-center gap-1.5 text-sm font-medium';

// Replaces a linear progress bar with a checklist: as each step finishes, its header morphs (via a
// shared layoutId) from the big active header into a green checked row above the next step's header.
// Shared by the remote-mic connection wizard and the online-room setup wizard so both read the same.
export default function WizardChecklist({ completedSteps, activeStep, upcomingStepsCount = 0 }: Props) {
  return (
    <LayoutGroup>
      <div className="flex flex-col gap-1.5">
        {completedSteps.map(({ id, label }) => (
          <motion.div
            key={id}
            layoutId={`wizard-step-${id}`}
            layout
            transition={transition}
            className={COMPLETED_ROW_CLASSES}>
            <Icon icon="ic:outline-check-circle" className="text-md" />
            <span>{label}</span>
          </motion.div>
        ))}
        <motion.div
          key={activeStep.id}
          layoutId={`wizard-step-${activeStep.id}`}
          layout
          transition={transition}
          className="text-active text-xl font-bold">
          {activeStep.label}
        </motion.div>
        {Array.from({ length: upcomingStepsCount }, (_, index) => (
          <div key={index} aria-hidden className={cn(COMPLETED_ROW_CLASSES, 'invisible')}>
            <Icon icon="ic:outline-check-circle" className="text-md" />
            <span>&nbsp;</span>
          </div>
        ))}
      </div>
    </LayoutGroup>
  );
}
