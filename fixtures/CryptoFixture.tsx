import { effect, mount, signal, Text } from "nsh";
import { NativeDeviceStore } from "../lib/deviceStore.ts";
import { sign } from "../vendor/ovis/shared/relay-device.ts";

function CryptoFixture() {
  const status = signal("Checking native P-256…");
  effect(() => { void (async () => {
    const store = new NativeDeviceStore();
    const offer = { v: 1 as const, server_id: "0123456789abcdef0123456789abcdef", server_public_key: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", relay: "wss://relay.test" };
    const key = await store.pairingKey(offer);
    if (!key) throw new Error("No pairing key was generated");
    const first = await store.update(offer.server_id, () => ({ ...offer, device_id: "0123456789abcdef", private_key: key.private_key, public_spki: key.public_spki, label: "Native test" }));
    const restored = await new NativeDeviceStore().get(offer.server_id);
    if (!restored || restored.public_spki !== first.public_spki) throw new Error("Restored pairing changed the public key");
    const nonce = crypto.getRandomValues(new Uint8Array(32));
    const signature = await sign(restored, nonce, offer.server_id);
    const publicKey = await crypto.subtle.importKey("spki", Uint8Array.from(atob(restored.public_spki.replace(/-/g, "+").replace(/_/g, "/")), (value) => value.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const message = new TextEncoder().encode("ovis-relay-auth/1"), id = new TextEncoder().encode(offer.server_id);
    const signed = new Uint8Array(message.length + 32 + id.length); signed.set(message); signed.set(nonce, message.length); signed.set(id, message.length + 32);
    const bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (value) => value.charCodeAt(0));
    if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, bytes, signed)) throw new Error("Restored key signature was not verified");
    await store.remove(offer.server_id);
    status.set("Native P-256 persisted and signed successfully");
  })().catch((error) => status.set(String(error))); });
  return <Text>{status()}</Text>;
}
mount(CryptoFixture);
