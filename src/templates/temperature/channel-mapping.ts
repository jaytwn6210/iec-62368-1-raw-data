export function fillSequentialChannels(
  pointIds: string[],
  availableChannels: string[],
  previous: Record<string, string>,
  manual: Record<string, string>,
): Record<string, string> {
  const indexByChannel = new Map(availableChannels.map((channel, index) => [channel, index]));
  const pinned = Object.fromEntries(pointIds.map((id) => {
    const channel = Object.hasOwn(manual, id) ? manual[id] : previous[id];
    return [id, channel && indexByChannel.has(channel) ? channel : ""];
  }));
  const reserved = new Set(Object.values(pinned).filter(Boolean));
  const mapping: Record<string, string> = {};
  let nextIndex = -1;

  for (const id of pointIds) {
    if (pinned[id]) {
      mapping[id] = pinned[id];
      nextIndex = indexByChannel.get(pinned[id])!;
      continue;
    }
    if (Object.hasOwn(manual, id) || nextIndex < 0) {
      mapping[id] = "";
      nextIndex = -1;
      continue;
    }
    do { nextIndex += 1; } while (nextIndex < availableChannels.length && reserved.has(availableChannels[nextIndex]));
    mapping[id] = availableChannels[nextIndex] ?? "";
  }
  return mapping;
}
