import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";
import { publicMetadata } from "@/lib/seo";

export const metadata: Metadata = publicMetadata(
  "/privacy",
  "Privacy Policy | LendLoop",
  "How LendLoop handles account, listing, location, lending, and notification information.",
);

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Your information"
      title="Privacy Policy"
      intro="This page explains the information LendLoop uses to run a neighborhood tool-lending board and what the current app does with it."
    >
      <section>
        <h2>Information we handle</h2>
        <p>
          You can browse available tool names and categories without signing in. To lend or borrow,
          you sign in through Clerk. LendLoop stores your Clerk user identifier, name, email address
          when available, account role, and Trusted Lender status in Convex. If you choose Google
          sign-in, Google and Clerk handle that authentication flow; LendLoop receives the account
          information Clerk makes available to the app, not your Google password.
        </p>
        <p>
          When you list a tool, we store its name, category, condition, description, approximate
          neighborhood, owner, and dates of changes. Borrow requests store the tool, borrower,
          lender, requested dates, status, and return date when marked returned. Automation activity
          stores notification and reminder status, timing, and idempotency information.
        </p>
        <p>
          A lender may optionally save a pickup pin with coordinates and a short label. Browser
          geolocation is requested only after choosing the location button; permission can be
          denied.
        </p>
      </section>
      <section>
        <h2>How information is used and shown</h2>
        <p>
          We use account information to authenticate people, enforce ownership and administrator
          permissions, display listings and requests, and route notices. The public catalog shows
          only available tool names and categories. Signed-in members can see listing details,
          approximate neighborhoods, and lender names. People involved in a loan can see the other
          party&apos;s name and request details. Administrators can view users and all loans to
          manage the board.
        </p>
        <p>
          Exact pickup pins are shown only to the listing owner and borrowers with an approved,
          unreturned request. Access ends when the request is returned. Administrators do not gain
          pin access merely from their role. Public and member catalog responses omit coordinates.
        </p>
        <p>
          Clerk processes sign-in and session information. Convex stores the app records described
          above. If native email delivery is configured, Resend receives the recipient address and
          the message needed to send a notice. If the optional n8n provider is enabled, it receives
          the limited request or reminder fields needed for that workflow. In mock mode, activity is
          explicitly labelled as a mock and no email is sent.
        </p>
      </section>
      <section>
        <h2>Location and safe sharing</h2>
        <p>
          Listings ask for an approximate neighborhood, not an exact home address. Please do not
          place residential addresses, phone numbers, or other sensitive information in a public
          listing description. Coordinate any handoff directly with the other person using a method
          you both consider appropriate.
        </p>
        <p>
          Opening a map loads tiles from OpenStreetMap, which receives ordinary web request data
          such as an IP address and the viewed tile area. Choosing Google Maps, Apple Maps, or Share
          Location sends the coordinates to the selected service or recipient. Avoid pinning a home
          address unless you are comfortable sharing it with an approved borrower.
        </p>
      </section>
      <section>
        <h2>Retention and deletion</h2>
        <p>
          Removing a listing hides it from the board but retains its record, including any saved
          pickup pin, so related loan and activity history remains understandable. The app currently
          has no automatic account deletion or fixed retention period for user, loan, and activity
          records. Deleting a Clerk account does not by itself erase related Convex records. To ask
          about access, correction, or deletion, contact support. Requests may require identity
          verification and review of records needed for existing loans or operational history.
          Provider logs or backups may have separate retention periods.
        </p>
      </section>
      <section>
        <h2>Contact and changes</h2>
        <p>
          For questions about this policy or your data, email{" "}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>. This page may be updated as the
          service changes; the date above shows when this version was written.
        </p>
      </section>
    </LegalPage>
  );
}
