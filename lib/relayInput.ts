import { AppError, t } from "./i18n.ts";
import { decodeOffer, relayEndpoint, type RelayOffer } from "../vendor/ovis/shared/relay-offer.ts";
import { offerFromCode, type TypedCodeOptions } from "../vendor/ovis/shared/relay-code-offer.ts";

export async function pairingOffer(input: string, options: TypedCodeOptions): Promise<{ offer: RelayOffer; typed: boolean }> {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) {
    const offer = decodeOffer(text);
    if (!offer) throw new AppError(() => t("error.badLink"));
    return { offer, typed: false };
  }
  const relay = options.relay?.trim();
  if (relay) { try { relayEndpoint(relay, "wss:"); } catch { throw new AppError(() => t("error.invalidRelay")); } }
  return { offer: await offerFromCode(text, { ...options, ...(relay ? { relay } : {}) }), typed: true };
}
