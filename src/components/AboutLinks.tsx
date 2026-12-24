import { version } from "../../package.json";
import { APP_NAME, SUPPORT_URL, isLink } from "../appInfo.ts";

// Version, privacy and support. Privacy opens in the app, so it is always there.
export default function AboutLinks({ onPrivacy }: { onPrivacy: () => void }) {
  return (
    <>
      <span>
        {APP_NAME} {version}
      </span>
      <button type="button" onClick={onPrivacy}>
        Privacy
      </button>
      {isLink(SUPPORT_URL) && (
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
          Support
        </a>
      )}
    </>
  );
}
