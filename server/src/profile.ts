// Taiwan v22 client profile, statically proved from CA.exe.c:
// - nation name "taiwan" -> region mask 8 (sub_5CE83C, C export L417993+),
//   loaded from pack resource xml/init (sub_5CF449 L418584, sub_5CF364
//   L418529). Region/features are client-local, not server-supplied.
// - local version for region 8 is 22 (sub_5A9E45 L383070, sub_4B8B1B
//   L166214).
// - region test sub_5CDBD9(a) = (a & mask) != 0, any-bit (L416984);
//   sub_5CDBF2 is a thunk to the same function (objdump 0x5CDBF2).
// - feature test sub_5CEA88(n) looks n up in a map (L418166); missing = 0.
//   sub_5CEE8E case 8 (L418428-418450) enables the set below with value 1.
export const TAIWAN_V22 = {
  name: "taiwan-v22",
  regionMask: 8,
  clientVersion: 22,
  features: new Set([
    0, 1, 2, 7, 9, 10, 11, 14, 15, 16, 17, 19, 20, 21, 22, 24, 29, 30, 31,
    33, 34, 35,
  ]),
} as const;

/** Equivalent of client sub_5CDBD9/sub_5CDBF2 for the Taiwan mask. */
export function regionTest(mask: number): boolean {
  return (mask & TAIWAN_V22.regionMask) !== 0;
}

/** Equivalent of client sub_5CEA88(n) != 0 for the Taiwan feature map. */
export function featureEnabled(id: number): boolean {
  return TAIWAN_V22.features.has(id);
}

export type LobbyStrategy = "normal" | "ladder" | "mission" | "exchange";

/**
 * Lobby strategy is chosen by the selected channel's type byte
 * (sub_59DBD9 reads CChannelInfo+49172, L371943-371952; factory
 * sub_4C0F7B L174080-174110): 128 -> exchange, 43..71 -> ladder
 * (sub_59DC29 L371975-371978), 78 -> mission, otherwise normal.
 */
export function strategyForChannelType(channelType: number): LobbyStrategy {
  if (channelType === 128) return "exchange";
  if (channelType >= 43 && channelType <= 71) return "ladder";
  if (channelType === 78) return "mission";
  return "normal";
}
