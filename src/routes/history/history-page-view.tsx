import dayjs from 'dayjs';

import { Icon } from '~/modules/elements/akui/icon';
import { Menu } from '~/modules/elements/akui/menu';
import Typography from '~/modules/elements/akui/primitives/typography';
import { Skeleton } from '~/modules/elements/akui/skeleton';
import { interactiveFocus } from '~/modules/elements/akui/surfaces';
import Logo from '~/modules/elements/logo';
import { NavButton, NavRemoteControl, NavRemoteSelect } from '~/modules/elements/nav-controls';
import PageFrame from '~/modules/elements/page-frame';
import ScoreboardPanel from '~/modules/scoreboard/scoreboard-panel';
import { PerformanceRecording } from '~/modules/songs/stats/performance-recording';
import MenuFooter from '~/routes/welcome/menu-footer';
import { cn } from '~/utils/cn';

import { RunDetails } from './breakdown/run-details';
import { InfoTile } from './breakdown/tiles';
import { entryKey, PlayHistoryEntry, PlayHistoryGroup } from './use-play-history';

interface Props {
  groups: PlayHistoryGroup[];
  loading: boolean;
  selected: PlayHistoryEntry | undefined;
  onSelect: (entry: PlayHistoryEntry) => void;
  /** The selected run's: `undefined` while it loads, `null` when the run kept none */
  recording: PerformanceRecording | null | undefined;
  onBack: () => void;
}

/**
 * The history in the main menu's frame: the selected run broken down where the menu has its tiles,
 * and every run listed in the rail where the menu has its leaderboard. Below `xl` the rail folds
 * under the breakdown.
 */
export function HistoryPageView({ groups, loading, selected, onSelect, recording, onBack }: Props) {
  const isEmpty = !loading && groups.length === 0;
  const firstEntry = groups[0]?.entries[0];

  return (
    <PageFrame>
      {/* Reserves the corner the app's toolbar is fixed to, as the main menu does */}
      <header className="flex shrink-0 items-center justify-between gap-6 pr-32">
        <div className="text-[min(13vw,5.25rem)]">
          <Logo />
        </div>
      </header>

      <div
        className={cn(
          'grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6',
          // Narrower at the widths just above the one that folds it under the breakdown
          'xl:grid-cols-[minmax(0,1fr)_26rem] 2xl:grid-cols-[minmax(0,1fr)_32rem]',
        )}
        data-test="history-page">
        {/* First on the phone, which gets the runs as one menu rather than a button each */}
        {selected && (
          <NavRemoteSelect
            name="history-run"
            label="Run"
            value={entryKey(selected)}
            options={groups.flatMap((group) =>
              group.entries.map((entry) => ({
                value: entryKey(entry),
                label: `${dayjs(entry.date).format('HH:mm')} · ${entry.song?.title ?? '[Deleted song]'}`,
                group: group.label,
              })),
            )}
            onChange={(key) => {
              const entry = groups.flatMap((group) => group.entries).find((entry) => entryKey(entry) === key);
              if (entry) onSelect(entry);
            }}
          />
        )}
        <div className="flex min-h-0 flex-col gap-4 lg:gap-6">
          {selected ? (
            <RunDetails key={entryKey(selected)} entry={selected} recording={recording} onBack={onBack} />
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Back to the main menu"
                  className="text-active flex shrink-0 cursor-pointer items-center">
                  <Icon icon="ic:baseline-arrow-back" className="drop-shadow-legible text-2xl" />
                </button>
                <Typography active className="text-shadow-legible text-xl font-bold">
                  History
                </Typography>
              </div>
              {loading ? (
                <Skeleton className="min-h-56 flex-1 rounded-xl" />
              ) : (
                <InfoTile
                  className="min-h-56 flex-1 items-center justify-center gap-2 text-center"
                  data-test="history-empty-state">
                  <Icon icon="ic:baseline-access-time" width="3rem" height="3rem" className="opacity-60" />
                  <Typography className="text-md">No songs sung yet — go sing something!</Typography>
                  <Typography className="text-sm opacity-70">
                    Every song you sing shows up here, broken down line by line.
                  </Typography>
                </InfoTile>
              )}
            </>
          )}
        </div>

        {/* Fills its cell out of flow from `xl`, as the menu's leaderboard does, so a long history
            scrolls inside the rail instead of making the row as tall as itself */}
        <div className="relative">
          <ScoreboardPanel
            className="p-4 sm:p-6 xl:absolute xl:inset-0"
            listClassName="xl:h-auto xl:min-h-0 xl:flex-1"
            title="History"
            isLoading={loading}
            isEmpty={isEmpty}
            emptyMessage="Your runs will be listed here"
            data-test="history-rail">
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <Menu.SubHeader>{group.label}</Menu.SubHeader>
                {group.entries.map((entry) => (
                  <RunRow
                    key={entryKey(entry)}
                    entry={entry}
                    // By key, as the entries are rebuilt whenever the history is read again
                    selected={!!selected && entryKey(entry) === entryKey(selected)}
                    isDefault={entry === firstEntry}
                    onClick={() => onSelect(entry)}
                  />
                ))}
              </div>
            ))}
          </ScoreboardPanel>
        </div>
      </div>

      <MenuFooter />
      <NavRemoteControl
        name="history-back"
        control={{ type: 'button', label: 'Back to main menu', variant: 'back' }}
        onClick={onBack}
      />
    </PageFrame>
  );
}

function RunRow({
  entry,
  selected,
  isDefault,
  onClick,
}: {
  entry: PlayHistoryEntry;
  selected: boolean;
  isDefault: boolean;
  onClick: () => void;
}) {
  const title = entry.song?.title ?? '[Deleted song]';
  const thumbnail = entry.song?.video ? `https://i3.ytimg.com/vi/${entry.song.video}/hqdefault.jpg` : undefined;
  const topScore = Math.max(0, ...entry.scores.map((score) => score.score));

  return (
    <NavButton
      name={entryKey(entry)}
      size="small"
      hideOnRemote
      isDefault={isDefault}
      onClick={onClick}
      className={cn(
        // Unlike other buttons, keeps its size when focused
        "group h-auto shrink-0 scale-100 justify-start! gap-3 p-2 text-left font-normal normal-case [&[data-focused='true']_[data-hint]]:text-black/60",
        selected && interactiveFocus,
      )}>
      {thumbnail ? (
        <img
          src={thumbnail}
          alt=""
          loading="lazy"
          decoding="async"
          className="aspect-video w-20 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="aspect-video w-20 shrink-0 rounded-lg bg-white/10" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            'text-md truncate font-bold',
            selected && 'text-active group-data-[focused=true]:text-current',
          )}>
          {title}
        </span>
        <span data-hint className="truncate text-sm opacity-80">
          {entry.song?.artist ?? entry.songKey}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end text-sm">
        <strong className="group-data-[focused=true]:text-current">{topScore.toLocaleString()}</strong>
        <span data-hint className="opacity-70">
          {dayjs(entry.date).format('HH:mm')}
        </span>
      </span>
    </NavButton>
  );
}
