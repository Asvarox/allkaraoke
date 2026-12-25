import { Icon, IconName } from '~/modules/elements/akui/icon';
import { BUY_ME_A_COFFEE_URL, trackCoffeeLinkClick, useCoffeeLinksEnabled } from '~/modules/support/buy-me-a-coffee';
import { cn } from '~/utils/cn';
import { twx } from '~/utils/twx';

const socials: Array<{ name: string; icon: IconName; href: string }> = [
  { name: 'Facebook', icon: 'cib:facebook', href: 'https://www.facebook.com/allkaraoke.party' },
  { name: 'Instagram', icon: 'cib:instagram', href: 'https://www.instagram.com/allkaraoke.party' },
  { name: 'Github', icon: 'cib:github', href: 'https://github.com/Asvarox/allkaraoke' },
];

/**
 * The strip under the menu grid: contact links and the background music's attribution. Nothing here
 * is keyboard-navigable — they're read-only credits and mouse-only links, and putting them in the
 * arrow order would make the tiles harder to reach on a TV.
 *
 * Links stay off the left: the bottom-left corner belongs to the floating keyboard help
 * (`help-view.tsx`), which would otherwise land on top of them.
 */
function MenuFooter() {
  const coffeeLinksEnabled = useCoffeeLinksEnabled();

  return (
    <footer className="typography flex flex-wrap items-end gap-10 border-t border-white/10 pt-3 [-webkit-text-stroke:3px_rgb(0_0_0/0.6)] [paint-order:stroke_fill] max-lg:gap-4">
      {/* Both sides `flex-1` so the coffee link between them sits in the middle of the strip */}
      <BackgroundMusicCredit className="flex-1 max-sm:basis-full" />
      {coffeeLinksEnabled && (
        <div className="flex shrink-0 flex-col items-center gap-2">
          <SectionLabel>Support me</SectionLabel>
          <a
            href={BUY_ME_A_COFFEE_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Buy me a coffee"
            onClick={() => trackCoffeeLinkClick('menu-footer')}
            className="flex items-center gap-2 text-sm font-bold drop-shadow-md drop-shadow-black/60">
            <Icon icon="cib:buy-me-a-coffee" className="text-lg" />
            buymeacoffee
          </a>
        </div>
      )}
      <div className="flex flex-1 justify-end">
        <div className="flex flex-col gap-2">
          <SectionLabel>Get in touch</SectionLabel>
          <div className="flex items-center gap-4 text-lg drop-shadow-md drop-shadow-black/60">
            {socials.map(({ name, icon, href }) => (
              <a key={name} href={href} target="_blank" rel="noreferrer" aria-label={name} className="flex">
                <Icon icon={icon} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Same attribution the menu has always carried, kept as its own view-transition target so it
 * doesn't slide across the screen on the way in and out of the menu. */
export function BackgroundMusicCredit({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'typography text-xs [-webkit-text-stroke:3px_rgb(0_0_0/0.6)] [paint-order:stroke_fill] [view-transition-name:background-music-credit]',
        className,
      )}>
      <Muted>Song:</Muted>{' '}
      <a href="https://youtu.be/FGzzBbYRjFY" target="_blank" rel="noreferrer">
        Funk Cool Groove (Music Today 80)
      </a>{' '}
      <Muted>• Composed &amp; Produced by : Anwar Amr</Muted>
    </div>
  );
}

// Faded with `opacity` rather than a translucent colour, so the glyph covers the inner half of
// its stroke instead of the stroke showing through and darkening it.
const Muted = twx.span`opacity-55`;
const SectionLabel = twx(Muted)`text-xs font-bold tracking-widest uppercase`;

export default MenuFooter;
