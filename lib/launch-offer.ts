export const LAUNCH_OFFER_ENDS_AT_ISO = "2027-01-03T00:00:00+05:30";
export const LAUNCH_OFFER_ENDS_AT_MS = Date.parse(LAUNCH_OFFER_ENDS_AT_ISO);
export const LAUNCH_OFFER_PRICE_INR = 50;
export const DEFAULT_REGULAR_PRICE_INR = 99;
export const LAUNCH_OFFER_POSTER_URL = "/launch-offer-poster.jpg";
export const LAUNCH_OFFER_LABEL = "New Year 2027 Launch Offer (50% OFF)";

export function isLaunchOfferActive(nowMs = Date.now()): boolean {
  return nowMs < LAUNCH_OFFER_ENDS_AT_MS;
}

export function getEffectivePackPrice(
  regularPriceInr = DEFAULT_REGULAR_PRICE_INR,
  nowMs = Date.now(),
) {
  const safeRegular =
    Number.isInteger(regularPriceInr) && regularPriceInr > 0 && regularPriceInr <= 100_000
      ? regularPriceInr
      : DEFAULT_REGULAR_PRICE_INR;
  const isOfferActive = isLaunchOfferActive(nowMs);
  return {
    priceInr: isOfferActive ? LAUNCH_OFFER_PRICE_INR : safeRegular,
    regularPriceInr: safeRegular,
    isOfferActive,
    offerEndsAt: LAUNCH_OFFER_ENDS_AT_ISO,
  };
}

export function formatOfferCountdown(nowMs: number, endsAtMs = LAUNCH_OFFER_ENDS_AT_MS): string {
  const remainingMs = Math.max(0, endsAtMs - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
