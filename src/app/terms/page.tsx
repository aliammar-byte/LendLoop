import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";
import { publicMetadata } from "@/lib/seo";

export const metadata: Metadata = publicMetadata(
  "/terms",
  "Terms of Service | LendLoop",
  "Guidelines and responsibilities for lending and borrowing tools through LendLoop.",
);

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Community guidelines"
      title="Terms of Service"
      intro="LendLoop helps neighbors find and share tools. These terms describe the current board and the responsibilities that come with using it."
    >
      <section>
        <h2>Using the board</h2>
        <p>
          You may browse the public catalog without an account. You need a Clerk account to list a
          tool, request a loan, respond to a request, or mark a loan returned. If Google sign-in is
          offered and you choose it, Google and Clerk handle the sign-in flow. Keep your account
          access secure and use accurate information when creating a listing or request.
        </p>
      </section>
      <section>
        <h2>Lending and borrowing</h2>
        <p>
          Lenders should describe a tool&apos;s condition honestly, respond to requests they
          receive, and make any handoff arrangements directly with the borrower. Borrowers should
          choose appropriate dates, use a tool safely and lawfully, follow any agreed instructions,
          return it as agreed, and mark the loan returned in the app. Both people should inspect the
          tool and agree on practical details before a handoff. A request is not a confirmed loan
          until the lender approves it.
        </p>
        <p>
          LendLoop is a listing and request board. The current app does not inspect tools, arrange
          handoffs, process payments, provide insurance, or resolve disputes. Availability and
          condition depend on member-provided information and loan status in the app. Contact
          support if a listing or interaction needs review.
        </p>
      </section>
      <section>
        <h2>Listings and community conduct</h2>
        <p>
          List only tools you are willing and able to lend. Use an approximate neighborhood rather
          than an exact residential address. Do not post another person&apos;s private information,
          misleading descriptions, prohibited items, or content that threatens or harasses others.
          Respect other members and applicable laws when sharing or using tools.
        </p>
      </section>
      <section>
        <h2>Moderation and records</h2>
        <p>
          Administrators can remove listings and mark lenders as Trusted Lenders. A Trusted Lender
          label is an app designation, not an inspection or guarantee. Removing a listing hides it
          from the board; related loan and automation records remain stored. See the{" "}
          <Link href="/privacy">Privacy Policy</Link> for the current retention and deletion
          practices.
        </p>
      </section>
      <section>
        <h2>Notifications and contact</h2>
        <p>
          The app records request updates and overdue reminders. When email delivery is configured,
          notices may be sent to the email address on your account. In mock mode, the activity is
          recorded but no email is sent. Do not rely on a notification as the only way to track a
          loan; check your requests in the dashboard.
        </p>
        <p>
          For questions or concerns about these terms, email{" "}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>. This page may be updated as the
          service changes; the date above shows when this version was written.
        </p>
      </section>
    </LegalPage>
  );
}
