import { version } from "../../package.json";
import { APP_NAME, PRIVACY_URL, SUPPORT_URL, isLink } from "../appInfo.ts";

// Version, privacy policy and support. Required by the App Store; no accounts or tracking to explain.
export default function AboutLinks() {
  return (
    <>
      <span>
        {APP_NAME} {version}
      </span>
      {isLink(PRIVACY_URL) && (
        <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
          Privacy policy
        </a>
      )}
      {isLink(SUPPORT_URL) && (
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
          Support
        </a>
      )}
    </>
  );
}
