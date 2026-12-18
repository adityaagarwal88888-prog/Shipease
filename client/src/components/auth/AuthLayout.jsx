
import BrandLogo from "../common/BrandLogo";
import RouteMap from "./RouteMap";

function AuthLayout({ children, pageLabel = "ACCOUNT ACCESS" }) {
  return (
    <main className="login-page">
      <section className="login-story">
        <header className="login-topbar">
          <BrandLogo />
          <span className="topbar-label">LOGISTICS / 001</span>
        </header>

        <div className="story-content">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            THE LOGISTICS NETWORK
          </div>

          <h1>
            Moving
            <br />
            things.
            <br />
            <span>Moving</span>
            <br />
            forward.
          </h1>

          <p className="story-description">
            One connected platform for shipments,
            people and everything in between.
          </p>

          <RouteMap />
        </div>

        <footer className="story-footer">
          <span>BUILT FOR MOVEMENT.</span>
          <span>© SHIPEASE 2026</span>
        </footer>
      </section>

      <section className="login-panel">
        <div className="panel-top">
          <span>{pageLabel}</span>

          <span className="live-indicator">
            <i />
            SYSTEM ONLINE
          </span>
        </div>

        {children}

        <footer className="panel-footer">
          <span>SECURE WORKSPACE ACCESS</span>
          <span>VERSION 1.0.0</span>
        </footer>
      </section>
    </main>
  );
}

export default AuthLayout;
