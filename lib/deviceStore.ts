import { Storage } from "nsh";
import type { RelayDevice, RelayDeviceStore } from "../vendor/ovis/shared/relay-device.ts";
import type { RelayOffer } from "../vendor/ovis/shared/relay-offer.ts";
import { base64url } from "../vendor/ovis/shared/relay-device.ts";

const PREFIX = "ovis:device:";
type Saved = Omit<RelayDevice, "private_key" | "pending_key"> & { private_jwk: JsonWebKey; pending_jwk?: { private_jwk: JsonWebKey; public_spki: string } };

/** App-private NSH storage replaces IndexedDB's CryptoKey structured clone. */
export class NativeDeviceStore implements RelayDeviceStore {
  private readonly devices = new Map<string, RelayDevice>();
  private readonly jwks = new Map<string, JsonWebKey>();
  private writes = Promise.resolve();

  async get(serverId: string): Promise<RelayDevice | undefined> {
    if (this.devices.has(serverId)) return this.devices.get(serverId);
    const text = await Storage.getItem(PREFIX + serverId);
    if (text === null) return undefined;
    const saved = JSON.parse(text) as Saved;
    const { private_jwk, pending_jwk, ...publicData } = saved;
    const private_key = await crypto.subtle.importKey("jwk", private_jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const pending_key = pending_jwk ? {
      private_key: await crypto.subtle.importKey("jwk", pending_jwk.private_jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), public_spki: pending_jwk.public_spki,
    } : undefined;
    const device = { ...publicData, private_key, ...(pending_key ? { pending_key } : {}) };
    this.devices.set(serverId, device);
    this.jwks.set(device.public_spki, private_jwk);
    if (pending_jwk) this.jwks.set(pending_jwk.public_spki, pending_jwk.private_jwk);
    return device;
  }

  async pairingKey(offer: RelayOffer): Promise<{ private_key: CryptoKey; public_spki: string } | undefined> {
    if (await this.get(offer.server_id)) return undefined;
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const public_spki = base64url(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey)));
    this.jwks.set(public_spki, await crypto.subtle.exportKey("jwk", pair.privateKey));
    return { private_key: pair.privateKey, public_spki };
  }

  async update(serverId: string, change: (current: RelayDevice | undefined) => RelayDevice): Promise<RelayDevice> {
    let result!: RelayDevice;
    const task = this.writes.then(async () => {
      const next = change(await this.get(serverId));
      const private_jwk = this.jwks.get(next.public_spki) ?? await crypto.subtle.exportKey("jwk", next.private_key);
      const { private_key, pending_key, ...publicData } = next;
      const pending_jwk = pending_key ? { public_spki: pending_key.public_spki, private_jwk: this.jwks.get(pending_key.public_spki) ?? await crypto.subtle.exportKey("jwk", pending_key.private_key) } : undefined;
      await Storage.setItem(PREFIX + serverId, JSON.stringify({ ...publicData, private_jwk, ...(pending_jwk ? { pending_jwk } : {}) }));
      this.jwks.set(next.public_spki, private_jwk);
      if (pending_jwk) this.jwks.set(pending_jwk.public_spki, pending_jwk.private_jwk);
      this.devices.set(serverId, next);
      result = next;
    });
    this.writes = task.catch(() => {});
    await task;
    return result;
  }

  async list(): Promise<RelayDevice[]> {
    const keys = (await Storage.keys()).filter((key) => key.startsWith(PREFIX));
    const devices = await Promise.all(keys.map((key) => this.get(key.slice(PREFIX.length))));
    return devices.filter((device): device is RelayDevice => device !== undefined);
  }

  async remove(serverId: string): Promise<void> {
    await this.writes;
    const previous = await this.get(serverId);
    await Storage.removeItem(PREFIX + serverId);
    this.devices.delete(serverId);
    if (previous) this.jwks.delete(previous.public_spki);
    if (previous?.pending_key) this.jwks.delete(previous.pending_key.public_spki);
  }
}
