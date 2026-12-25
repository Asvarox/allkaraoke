import { CSSProperties } from 'react';

import styles from '~/modules/game-engine/drawing/styles';
import { cn } from '~/utils/cn';

interface Props {
  /** `empty` is a note still to be sung, `gold` one that counts double */
  kind: 'empty' | 'sung' | 'gold';
  player?: 0 | 1;
  /** A CSS length, as the corners depend on it */
  height: string;
  className?: string;
  style?: CSSProperties;
}

/** A note as the game's canvas paints it (see `drawRawNote` and `drawRawPlayerNote`), for charts made of notes */
export function NoteBar({ kind, player = 0, height, className, style }: Props) {
  const colors = styles.colors.players[player];
  const look = {
    empty: { ...styles.colors.lines.normal, gloss: 0.075, shadow: `0 0 10px ${colors.miss.stroke}` },
    sung: { ...colors.perfect, gloss: 0.15, shadow: '1px 1px 5px rgb(31 31 31 / 0.7)' },
    gold: { ...colors.starPerfect, gloss: 0.15, shadow: '1px 1px 5px rgb(31 31 31 / 0.7)' },
  }[kind];

  return (
    <span
      aria-hidden
      className={cn('block border', className)}
      style={{
        height,
        borderRadius: `calc(${height} * 0.42)`,
        background: `linear-gradient(rgb(255 255 255 / ${look.gloss}) 45%, transparent 45%), ${look.fill}`,
        borderColor: look.stroke,
        boxShadow: look.shadow,
        ...style,
      }}
    />
  );
}

/** A note sung part of the way, to show a share of something */
export function NoteMeter({ share, className, ...note }: { share: number } & Omit<Props, 'style'>) {
  return (
    <span className={cn('relative block', className)}>
      <NoteBar {...note} kind="empty" className="w-full" />
      {share > 0 && (
        <NoteBar
          {...note}
          className="absolute top-0 left-0"
          style={{ width: `${share * 100}%`, minWidth: note.height }}
        />
      )}
    </span>
  );
}
