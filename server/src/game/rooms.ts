// In-memory room/slot state, mirrored to SQLite by the handlers.
// Wire facts used here (docs/families/02): 8 prepare slots, packed
// slot/state byte = slot<<4 | state, chief owns map/start.
export interface Occupant {
  sessionId: number;
  characterId: number;
  accountId: number;
  name: string;
  grade: number;
}

export type RoomState = "prepare" | "playing";

export class Room {
  mapId = 0;
  state: RoomState = "prepare";
  chiefSlot = 0;
  readonly slots: (Occupant | null)[] = Array.from({ length: 8 }, () => null);
  readonly ready: boolean[] = Array.from({ length: 8 }, () => false);
  readonly slotValue: number[] = Array.from({ length: 8 }, () => 0);
  /** Low-nibble state from send 88/90 packed byte (enum unknown). */
  readonly slotState: number[] = Array.from({ length: 8 }, () => 0);
  /** Sessions that acked game start (send 129/130). */
  readonly startAcks = new Set<number>();

  constructor(
    readonly id: number,
    public title: string,
    public password: string,
    public mode: number,
    readonly maxPlayers = 8,
  ) {}

  /** u16 room_list_index sent on the wire (entry+44; exact meaning inferred). */
  get listIndex(): number {
    return this.id & 0xffff;
  }
  /** u32 session_id sent on the wire (entry+68). */
  get sessionId(): number {
    return this.id >>> 0;
  }
  get currentPlayers(): number {
    return this.slots.filter((s) => s !== null).length;
  }
  get locked(): boolean {
    return this.password.length > 0;
  }
  freeSlot(): number {
    return this.slots.findIndex((s) => s === null);
  }
  slotOf(sessionId: number): number {
    return this.slots.findIndex((s) => s?.sessionId === sessionId);
  }
  add(occupant: Occupant): number {
    const slot = this.freeSlot();
    if (slot < 0) return -1;
    this.slots[slot] = occupant;
    this.ready[slot] = false;
    return slot;
  }
  remove(sessionId: number): number {
    const slot = this.slotOf(sessionId);
    if (slot < 0) return -1;
    this.slots[slot] = null;
    this.ready[slot] = false;
    this.startAcks.delete(sessionId);
    if (slot === this.chiefSlot) {
      const next = this.slots.findIndex((s) => s !== null);
      if (next >= 0) this.chiefSlot = next;
    }
    return slot;
  }
  occupants(): { slot: number; occupant: Occupant }[] {
    const out: { slot: number; occupant: Occupant }[] = [];
    this.slots.forEach((occupant, slot) => {
      if (occupant) out.push({ slot, occupant });
    });
    return out;
  }
}

export class RoomManager {
  private rooms = new Map<number, Room>();

  add(room: Room): void {
    this.rooms.set(room.id, room);
  }
  get(id: number): Room | undefined {
    return this.rooms.get(id);
  }
  remove(id: number): void {
    this.rooms.delete(id);
  }
  list(): Room[] {
    return [...this.rooms.values()].sort((a, b) => a.id - b.id);
  }
  findJoinable(): Room | undefined {
    return this.list().find(
      (r) => r.state === "prepare" && !r.locked && r.currentPlayers < r.maxPlayers,
    );
  }
}
