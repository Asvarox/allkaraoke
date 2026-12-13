import { QRCodeSVG } from 'qrcode.react';

import Box from '~/modules/elements/akui/primitives/box';
import { BUY_ME_A_COFFEE_URL, trackCoffeeLinkClick } from '~/modules/support/buy-me-a-coffee';

/**
 * Sits next to the Next button, the same height as a regular `Button`. The QR code is for TVs, where
 * the link can't be clicked; both lead to the same page.
 */
function CoffeePrompt() {
  return (
    <Box className="h-20 w-full flex-row gap-3 px-2 max-lg:h-16" data-test="coffee-prompt">
      <a
        href={BUY_ME_A_COFFEE_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Buy me a coffee"
        onClick={() => trackCoffeeLinkClick('results-qr')}
        className="size-16 shrink-0 bg-white max-lg:size-12">
        <QRCodeSVG value={BUY_ME_A_COFFEE_URL} width="100%" height="100%" marginSize={2} />
      </a>
      <span className="typography flex-1 text-left text-xs leading-tight lg:text-sm">
        AllKaraoke is a completely free game. If you&apos;d like to support me, consider{' '}
        <span className="whitespace-nowrap">
          <a
            href={BUY_ME_A_COFFEE_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackCoffeeLinkClick('results-link')}>
            <strong>buying me a coffee</strong>
          </a>
        </span>{' '}
        - it helps a ton!
      </span>
    </Box>
  );
}

export default CoffeePrompt;
