import { useEffect, useState } from 'react';

import { NewYearPreviewSetting, getNewYearNow } from '~/modules/new-years-eve/new-year-clock';
import { useSettingValue } from '~/routes/settings/settings-state';

const MINUTE = 60_000;
const RADIUS = 27;
const HOURS = Array.from({ length: 12 }, (_, hour) => hour);

/** The player's local time, updated on every full minute */
const useCurrentMinute = () => {
  const [previewOffset] = useSettingValue(NewYearPreviewSetting);
  const [now, setNow] = useState(getNewYearNow);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = getNewYearNow();
      setNow(current);
      timeout = setTimeout(tick, MINUTE - (current.getTime() % MINUTE));
    };
    tick();

    return () => clearTimeout(timeout);
  }, [previewOffset]);

  return now;
};

interface Props {
  x: number;
  y: number;
}

/** A clock face to put in an SVG, with its middle at the given point */
export default function TowerClock({ x, y }: Props) {
  const now = useCurrentMinute();
  const minutes = now.getMinutes();
  const hours = (now.getHours() % 12) + minutes / 60;

  return (
    <g transform={`translate(${x} ${y})`} stroke="#1a1244" strokeLinecap="round">
      <circle r={RADIUS} fill="#fff3cf" stroke="#8a6a35" strokeWidth="3" />
      {HOURS.map((hour) => (
        <line
          key={hour}
          y1={hour % 3 ? -22 : -20}
          y2="-23"
          strokeWidth={hour % 3 ? 1 : 2}
          transform={`rotate(${hour * 30})`}
        />
      ))}
      <line data-test="tower-clock-hours" y1="3" y2="-12" strokeWidth="3.5" transform={`rotate(${hours * 30})`} />
      <line data-test="tower-clock-minutes" y1="4" y2="-18" strokeWidth="2" transform={`rotate(${minutes * 6})`} />
      <circle r="2" fill="#1a1244" stroke="none" />
    </g>
  );
}
