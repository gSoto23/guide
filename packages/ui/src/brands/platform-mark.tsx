import { Icon } from "../icons/icon.js";
import { house } from "../icons/data.js";
import { PLATFORM_MARKS, platformOf } from "./platform-marks.js";

/**
 * A stay's platform as a small mark (spec 040 item 16): Airbnb's or Booking.com's file from its
 * slot, unchanged, or the neutral house for Vrbo, direct stays and any other channel. It is only
 * decoration: the platform's name is always beside it as text or in the link's name, never the
 * mark alone, so its text alternative is empty.
 */
export function PlatformMark({ channel, size = 16 }: { channel: string; size?: number }) {
  const brand = platformOf(channel);
  const mark = brand ? PLATFORM_MARKS[brand] : null;
  if (!mark)
    return <Icon data={house} size={size} className="platform-mark platform-mark-neutral" />;
  return (
    <img
      src={mark.src}
      alt=""
      width={size}
      height={size}
      decoding="async"
      className="platform-mark"
    />
  );
}
