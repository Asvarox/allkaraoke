import { groupOvertakeMarkers } from './overtake-markers';

it('groups coincident and chain-overlapping markers while preserving isolated points', () => {
  const first = { x: 0, y: 0, player: 0 };
  const second = { x: 0, y: 0, player: 1 };
  const third = { x: 8, y: 0, player: 2 };
  const bridge = { x: 4, y: 0, player: 3 };
  const isolated = { x: 0, y: 6, player: 4 };

  expect(groupOvertakeMarkers([first, second, third, bridge, isolated])).toEqual([
    [first, second, third, bridge],
    [isolated],
  ]);
});
