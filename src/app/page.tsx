import { HeroAuthCta } from "@/components/HeroAuthCta";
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
          <HeroAuthCta />
          <p className="hero-note">
            A practical way to share more and buy less, right where you live.
          </p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="tool-shape tool-shape-one">DRILL</span>
          <span className="tool-shape tool-shape-two">SPADE</span>
          <span className="tool-shape tool-shape-three">PAN</span>
        </div>
      </section>
      <section className="section-shell how-section" aria-labelledby="how-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Simple by design</p>
            <h2 id="how-heading">Good tools deserve more than one project.</h2>
          </div>
          <p>Find what you need nearby, agree on the dates, and return it when the work is done.</p>
        </div>
        <ol className="how-grid">
          <li>
            <span>01</span>
            <h3>Find a tool</h3>
            <p>Browse useful gear shared by your neighbors.</p>
          </li>
          <li>
            <span>02</span>
            <h3>Pick your dates</h3>
            <p>Send a request for the days that work for you.</p>
          </li>
          <li>
            <span>03</span>
            <h3>Keep it moving</h3>
            <p>Return the tool so the next project can begin.</p>
          </li>
        </ol>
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
