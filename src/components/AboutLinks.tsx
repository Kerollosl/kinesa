import { version } from "../../package.json";
import { APP_NAME, SUPPORT_URL, isLink } from "../appInfo.ts";

// Version, privacy and support. Privacy opens in the app, so it is always there.
export default function AboutLinks({
  onPrivacy,
  onSupport,
}: {
  onPrivacy: () => void;
  onSupport: () => void;
}) {
  return (
    <>
      <span>
        {APP_NAME} {version}
      </span>
      <button type="button" onClick={onPrivacy}>
        Privacy
      </button>
      {isLink(SUPPORT_URL) && (
        <button type="button" onClick={onSupport}>
          Contact support
        </button>
      )}
    </>
  );
}
