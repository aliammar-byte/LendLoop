import { SignInButton } from "@clerk/nextjs";
import { PublicTools } from "@/components/PublicTools";

export default function HomePage() {
  return (
    <>
      <section className="hero section-shell">
        <div className="hero-copy">
          <p className="eyebrow">Your Neighborhood’s Shared Toolbox</p>
          <h1>Borrow What You Need. Lend What You Don’t.</h1>
          <p className="hero-text">
            Put idle tools to work, finish the weekend project, and meet the people living nearby.
          </p>
          <SignInButton mode="modal">
            <button className="button button-primary button-large" type="button">
              Sign In to Lend or Borrow
            </button>
          </SignInButton>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="tool-shape tool-shape-one">DRILL</span>
          <span className="tool-shape tool-shape-two">SPADE</span>
          <span className="tool-shape tool-shape-three">PAN</span>
        </div>
      </section>
      <section className="section-shell public-section" aria-labelledby="available-tools-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Available Nearby</p>
            <h2 id="available-tools-heading">Tools Ready for Their Next Job</h2>
          </div>
          <p>Owner details stay private until you sign in.</p>
        </div>
        <PublicTools />
      </section>
    </>
  );
}
