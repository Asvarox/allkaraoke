import { useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import Box from '~/modules/elements/akui/primitives/box';
import { NewYearPreviewSetting, previewNewYearAt, useIsNewYearPreviewed } from '~/modules/new-years-eve/new-year-clock';
import { NEW_YEAR_WINDOW } from '~/modules/new-years-eve/new-year-phase';

const MINUTE = 60_000;

const MOMENTS = [
  { label: '6 hours before', at: -NEW_YEAR_WINDOW },
  { label: '1 minute before', at: -MINUTE },
  { label: 'Last 10 seconds', at: -11_000 },
  { label: '🎆 Fireworks now', at: 0 },
  { label: 'After fireworks', at: 5 * MINUTE },
];

/** Development only: moves the New Year's clock, to see any part of the night on any other day */
export default function PreviewPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const isPreviewed = useIsNewYearPreviewed();

  return (
    <div
      data-test="new-year-preview"
      className="z-toolbar fixed top-1/2 left-0 flex -translate-y-1/2 items-center gap-1"
      // Keeps the focus where it was, so the keyboard still controls the game after a click
      onMouseDown={(event) => event.preventDefault()}>
      {isOpen && (
        <Box className="items-stretch gap-1 rounded-l-none bg-black/75 p-2">
          {MOMENTS.map(({ label, at }) => (
            <Button key={label} size="mini" type="button" tabIndex={-1} onClick={() => previewNewYearAt(at)}>
              {label}
            </Button>
          ))}
          <Button
            size="mini"
            type="button"
            tabIndex={-1}
            disabled={!isPreviewed}
            onClick={() => NewYearPreviewSetting.set(null)}>
            Preview off
          </Button>
        </Box>
      )}
      <Button
        size="mini"
        type="button"
        tabIndex={-1}
        aria-label="New Year preview"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}>
        🎆
      </Button>
    </div>
  );
}
