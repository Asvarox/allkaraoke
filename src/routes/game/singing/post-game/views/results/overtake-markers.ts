export const MARKER_DIAMETER = 6;

interface Marker {
  x: number;
  y: number;
  player: number;
}

export function groupOvertakeMarkers(markers: Marker[]) {
  let groups: Marker[][] = [];
  for (const marker of markers) {
    const overlaps = (group: Marker[]) =>
      group.some(({ x, y }) => Math.hypot(x - marker.x, y - marker.y) < MARKER_DIAMETER);
    const joined = groups.filter(overlaps);
    groups = groups.filter((group) => !joined.includes(group));
    groups.push([...joined.flat(), marker]);
  }
  return groups;
}
